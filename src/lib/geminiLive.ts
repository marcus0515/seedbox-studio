import { GoogleGenAI, InteractionWebRTCTransport } from '@google/genai';

export interface LiveStatusResponse {
  ok: boolean;
  configured: boolean;
  model: string;
  voice: string;
}

export interface LiveSessionWord {
  word: string;
  explain?: string;
  hasPicture?: boolean;
}

export interface LiveToolCall {
  callId: string;
  name: string;
  arguments: Record<string, unknown>;
}

export interface LiveTranscriptEvent {
  source: 'user' | 'model';
  text: string;
  isFinal: boolean;
}

export interface LiveTeacherCallbacks {
  onConnected?: () => void;
  onStatusChange?: (status: string) => void;
  onTeacherSpeakingChange?: (speaking: boolean) => void;
  onAudioLevels?: (levels: { teacherLevel: number; micLevel: number }) => void;
  onTranscript?: (ev: LiveTranscriptEvent) => void;
  onToolCall?: (call: LiveToolCall) => Promise<Record<string, unknown>> | Record<string, unknown>;
  onError?: (message: string) => void;
  onEnded?: (reason: string) => void;
}

export async function fetchLiveStatus(): Promise<LiveStatusResponse> {
  const res = await fetch('/api/live/status', { cache: 'no-store' });
  if (!res.ok) {
    return { ok: false, configured: false, model: 'gemini-live-1', voice: 'Aoede' };
  }
  return (await res.json()) as LiveStatusResponse;
}

export async function saveLiveConfig(payload: {
  apiKey?: string;
  voice?: string;
  clear?: boolean;
}): Promise<{ ok: boolean; configured?: boolean; voice?: string; error?: string; detail?: string }> {
  const res = await fetch('/api/live/key', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  const data = (await res.json()) as {
    ok: boolean;
    configured?: boolean;
    voice?: string;
    error?: string;
    detail?: string;
  };
  return data;
}

function readRmsLevel(analyser: AnalyserNode | null, buf: Uint8Array<ArrayBuffer> | null): number {
  if (!analyser || !buf) return 0;
  analyser.getByteTimeDomainData(buf);
  let sum = 0;
  for (let i = 0; i < buf.length; i++) {
    const centered = (buf[i] - 128) / 128;
    sum += centered * centered;
  }
  const rms = Math.sqrt(sum / buf.length);
  // Boost human voice RMS (~0.02 - 0.25) into smooth 0..1 curve
  return Math.min(1, Math.max(0, (rms - 0.012) * 5.2));
}

export class LiveTeacherClient {
  private session: Awaited<ReturnType<GoogleGenAI['interactions']['connect']>> | null = null;
  private transport: InteractionWebRTCTransport | null = null;
  private mediaStream: MediaStream | null = null;
  private audioEl: HTMLAudioElement | null = null;
  private audioCtx: AudioContext | null = null;
  private micAnalyser: AnalyserNode | null = null;
  private remoteAnalyser: AnalyserNode | null = null;
  private micBuf: Uint8Array<ArrayBuffer> | null = null;
  private remoteBuf: Uint8Array<ArrayBuffer> | null = null;
  private rafId: number | null = null;
  private stopped = false;
  private smoothTeacher = 0;
  private smoothMic = 0;
  private remoteAttached = false;
  private teacherSpeaking = false;
  private silentFrames = 0;

  async start(
    params: {
      deckTitle: string;
      words: LiveSessionWord[];
      childName?: string;
      voice?: string;
      audioElement: HTMLAudioElement;
    },
    callbacks: LiveTeacherCallbacks
  ): Promise<void> {
    this.stopped = false;
    this.audioEl = params.audioElement;
    this.remoteAttached = false;

    // 1. Unlock Web Audio context immediately inside the user click gesture (critical for iPad Safari)
    const AudioCtx =
      window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (AudioCtx) {
      this.audioCtx = new AudioCtx();
      if (this.audioCtx.state === 'suspended') {
        await this.audioCtx.resume().catch(() => {});
      }
    }

    // 2. Request microphone with hardware AEC so iPad speaker doesn't echo back into Gemini
    if (!navigator.mediaDevices?.getUserMedia) {
      throw new Error('呢個瀏覽器唔支援麥克風錄音，請用 iPad Safari 或 Chrome 開啟。');
    }
    this.mediaStream = await navigator.mediaDevices.getUserMedia({
      audio: {
        echoCancellation: true,
        noiseSuppression: true,
        autoGainControl: true,
      },
      video: false,
    });

    if (this.stopped) {
      this.cleanupMedia();
      return;
    }

    // Attach local mic analyser for live listening rings
    if (this.audioCtx) {
      try {
        const micSrc = this.audioCtx.createMediaStreamSource(this.mediaStream);
        this.micAnalyser = this.audioCtx.createAnalyser();
        this.micAnalyser.fftSize = 512;
        this.micAnalyser.smoothingTimeConstant = 0.65;
        micSrc.connect(this.micAnalyser);
        this.micBuf = new Uint8Array(new ArrayBuffer(this.micAnalyser.frequencyBinCount));
      } catch {
        // Non-fatal
      }
    }

    // 3. Mint ephemeral session token from Cloudflare Worker (API key never touches browser)
    const sessResp = await fetch('/api/live/session', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        deckTitle: params.deckTitle,
        words: params.words,
        childName: params.childName,
        voice: params.voice,
      }),
    });

    const sessJson = (await sessResp.json()) as {
      ok: boolean;
      interactionId?: string;
      authToken?: string;
      error?: string;
    };

    if (!sessResp.ok || !sessJson.ok || !sessJson.interactionId || !sessJson.authToken) {
      this.cleanupMedia();
      throw new Error(sessJson.error || '無法建立 Gemini Live 課堂連線');
    }

    if (this.stopped) {
      this.cleanupMedia();
      return;
    }

    const { interactionId, authToken } = sessJson;
    const clientAi = new GoogleGenAI({ apiKey: authToken, apiVersion: 'v1beta' });

    const attachRemoteStream = (stream: MediaStream) => {
      if (this.remoteAttached || !this.audioCtx) return;
      try {
        const remoteSrc = this.audioCtx.createMediaStreamSource(stream);
        this.remoteAnalyser = this.audioCtx.createAnalyser();
        this.remoteAnalyser.fftSize = 512;
        this.remoteAnalyser.smoothingTimeConstant = 0.55;
        remoteSrc.connect(this.remoteAnalyser);
        this.remoteBuf = new Uint8Array(new ArrayBuffer(this.remoteAnalyser.frequencyBinCount));
        this.remoteAttached = true;
      } catch {
        // Non-fatal
      }
    };

    this.transport = new InteractionWebRTCTransport({
      mediaStream: this.mediaStream,
      audioElement: params.audioElement,
      onPeerConnection: (pc) => {
        pc.addEventListener('track', (ev) => {
          if (ev.track.kind === 'audio') {
            const remoteStream = ev.streams?.[0] || new MediaStream([ev.track]);
            attachRemoteStream(remoteStream);
          }
        });
      },
    });

    // Start 60fps audio level meter loop for lip-sync + mic waves
    const tickAudio = () => {
      if (this.stopped) return;
      if (!this.remoteAttached && this.audioEl?.srcObject instanceof MediaStream) {
        attachRemoteStream(this.audioEl.srcObject);
      }

      const rawTeacher = readRmsLevel(this.remoteAnalyser, this.remoteBuf);
      const rawMic = readRmsLevel(this.micAnalyser, this.micBuf);

      this.smoothTeacher = this.smoothTeacher * 0.52 + rawTeacher * 0.48;
      this.smoothMic = this.smoothMic * 0.65 + rawMic * 0.35;

      if (this.smoothTeacher > 0.06) {
        this.silentFrames = 0;
        if (!this.teacherSpeaking) {
          this.teacherSpeaking = true;
          callbacks.onTeacherSpeakingChange?.(true);
        }
      } else {
        this.silentFrames += 1;
        if (this.teacherSpeaking && this.silentFrames > 14) {
          this.teacherSpeaking = false;
          callbacks.onTeacherSpeakingChange?.(false);
        }
      }

      callbacks.onAudioLevels?.({
        teacherLevel: this.smoothTeacher,
        micLevel: this.smoothMic,
      });
      this.rafId = window.requestAnimationFrame(tickAudio);
    };
    this.rafId = window.requestAnimationFrame(tickAudio);

    // 4. Connect WebRTC session and run event loop (with automatic reconnect support)
    const runLoop = async () => {
      const transcripts = new Map<string, { source: 'user' | 'model'; text: string }>();

      while (!this.stopped) {
        let shouldReconnect = false;
        try {
          const session = await clientAi.interactions.connect(
            interactionId,
            {
              transport: this.transport!,
              api_version: 'v1beta',
            },
            { timeout_ms: 30_000 }
          );
          this.session = session;
          callbacks.onConnected?.();

          // Trigger Chen Lo-si's warm opening greeting for word #1
          const firstWord = params.words[0]?.word || '';
          await session.send(
            `[系統] 課堂正式開始！而家畫面顯示緊第 1 個詞語：「${firstWord}」。請用一句親切地道嘅香港廣東話同小朋友打招呼，然後請佢望住字卡自己試讀呢個詞語（千祈唔好自己讀出答案）。`
          );

          for await (const rawEvent of session.receive()) {
            if (this.stopped) break;
            const ev = rawEvent as unknown as Record<string, unknown>;
            const etype = String(ev.event_type || '');

            if (etype === 'output.transcript.start') {
              const tid = String(ev.transcript_id || '');
              const src = ev.source === 'user' ? 'user' : 'model';
              transcripts.set(tid, { source: src, text: '' });
            } else if (etype === 'output.transcript.delta') {
              const tid = String(ev.transcript_id || '');
              const text = typeof ev.text === 'string' ? ev.text : '';
              const isInterim = ev.transcription_type === 'interim';
              const entry = transcripts.get(tid);
              if (entry && text) {
                if (!isInterim) {
                  entry.text += text;
                  callbacks.onTranscript?.({ source: entry.source, text: entry.text, isFinal: false });
                } else {
                  callbacks.onTranscript?.({ source: entry.source, text: entry.text + text, isFinal: false });
                }
              }
            } else if (etype === 'output.transcript.stop') {
              const tid = String(ev.transcript_id || '');
              const entry = transcripts.get(tid);
              if (entry) {
                if (entry.text.trim()) {
                  callbacks.onTranscript?.({ source: entry.source, text: entry.text.trim(), isFinal: true });
                }
                transcripts.delete(tid);
              }
            } else if (etype === 'function_call') {
              const callId = String(ev.call_id || '');
              const name = String(ev.name || '');
              const args =
                ev.arguments && typeof ev.arguments === 'object'
                  ? (ev.arguments as Record<string, unknown>)
                  : {};
              try {
                const result = (await callbacks.onToolCall?.({ callId, name, arguments: args })) ?? { ok: true };
                if (!this.stopped) {
                  await session.send({
                    event_type: 'function_result',
                    call_id: callId,
                    name,
                    is_error: false,
                    result,
                  } as unknown as string);
                }
              } catch (toolErr) {
                if (!this.stopped) {
                  await session.send({
                    event_type: 'function_result',
                    call_id: callId,
                    name,
                    is_error: true,
                    result: { error: String(toolErr) },
                  } as unknown as string);
                }
              }
            } else if (etype === 'interaction.status_update') {
              const st = String(ev.status || '');
              callbacks.onStatusChange?.(st);
            } else if (etype === 'interaction.requires_reconnection') {
              shouldReconnect = true;
              try {
                session.detach();
              } catch {}
              break;
            } else if (etype === 'interaction.completed' || etype === 'interaction.cancelled') {
              callbacks.onEnded?.(etype);
              return;
            } else if (etype === 'error') {
              const errObj = ev.error as { message?: string } | undefined;
              callbacks.onError?.(errObj?.message || '即時語音連線發生錯誤');
              return;
            }
          }
        } catch (err) {
          if (!this.stopped) {
            callbacks.onError?.(err instanceof Error ? err.message : String(err));
          }
          return;
        }

        if (!shouldReconnect) break;
      }
    };

    void runLoop();
  }

  setMuted(muted: boolean): void {
    try {
      this.transport?.setAudioEnabled(!muted);
    } catch {}
  }

  async sendSystemNote(text: string): Promise<void> {
    if (!this.session || this.stopped) return;
    try {
      await this.session.send(text);
    } catch {}
  }

  async stop(): Promise<void> {
    if (this.stopped) return;
    this.stopped = true;
    try {
      if (this.session) {
        await Promise.race([
          this.session.complete().catch(() => {}),
          new Promise((r) => window.setTimeout(r, 1200)),
        ]);
      }
    } catch {}
    this.session = null;
    this.cleanupMedia();
  }

  private cleanupMedia(): void {
    if (this.rafId !== null) {
      window.cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    try {
      this.transport?.close();
    } catch {}
    this.transport = null;
    if (this.mediaStream) {
      for (const t of this.mediaStream.getTracks()) {
        try {
          t.stop();
        } catch {}
      }
      this.mediaStream = null;
    }
    if (this.audioEl) {
      try {
        this.audioEl.pause();
        this.audioEl.srcObject = null;
      } catch {}
    }
    if (this.audioCtx) {
      try {
        void this.audioCtx.close();
      } catch {}
      this.audioCtx = null;
    }
    this.micAnalyser = null;
    this.remoteAnalyser = null;
    this.remoteAttached = false;
  }
}
