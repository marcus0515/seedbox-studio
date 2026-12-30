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

export type LiveTransportMode = 'webrtc' | 'ws-relay';

export interface LiveTeacherCallbacks {
  onConnected?: (transport: LiveTransportMode) => void;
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
  return (await res.json()) as {
    ok: boolean;
    configured?: boolean;
    voice?: string;
    error?: string;
    detail?: string;
  };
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
  return Math.min(1, Math.max(0, (rms - 0.012) * 5.2));
}

function floatTo16kPcmBase64(input: Float32Array, inputSampleRate: number): string {
  const targetRate = 16000;
  const ratio = inputSampleRate / targetRate;
  const outLen = Math.max(1, Math.floor(input.length / ratio));
  const pcm16 = new Int16Array(outLen);
  for (let i = 0; i < outLen; i++) {
    const start = Math.floor(i * ratio);
    const end = Math.min(input.length, Math.max(start + 1, Math.floor((i + 1) * ratio)));
    let acc = 0;
    for (let j = start; j < end; j++) acc += input[j];
    const sample = Math.max(-1, Math.min(1, acc / (end - start)));
    pcm16[i] = sample < 0 ? sample * 0x8000 : sample * 0x7fff;
  }
  const bytes = new Uint8Array(pcm16.buffer);
  let bin = '';
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
  return btoa(bin);
}

function decodePcm24kBase64(b64: string): Float32Array {
  const bin = atob(b64);
  const len = bin.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i++) bytes[i] = bin.charCodeAt(i);
  const view = new DataView(bytes.buffer);
  const samples = Math.floor(len / 2);
  const out = new Float32Array(samples);
  for (let i = 0; i < samples; i++) {
    out[i] = view.getInt16(i * 2, true) / 32768;
  }
  return out;
}

/**
 * Dual-transport Gemini Live client built for Hong Kong / iPad Safari reliability:
 * 1. Primary: Same-origin Tokyo SDP Proxy WebRTC (/api/live/webrtc) — native Opus + hardware AEC
 * 2. Automatic Fallback: Same-origin Tokyo WebSocket Relay (/api/live/ws) — 100% relayed via Tokyo,
 *    zero direct HK→Google requests, immune to geo-blocking & restrictive Wi-Fi/NAT!
 */
export class LiveTeacherClient {
  private mediaStream: MediaStream | null = null;
  private audioEl: HTMLAudioElement | null = null;
  private audioCtx: AudioContext | null = null;
  private micAnalyser: AnalyserNode | null = null;
  private remoteAnalyser: AnalyserNode | null = null;
  private micBuf: Uint8Array<ArrayBuffer> | null = null;
  private remoteBuf: Uint8Array<ArrayBuffer> | null = null;
  private rafId: number | null = null;

  // WebRTC state
  private pc: RTCPeerConnection | null = null;
  private dc: RTCDataChannel | null = null;

  // WebSocket relay state
  private ws: WebSocket | null = null;
  private scriptNode: ScriptProcessorNode | null = null;
  private wsMuteGain: GainNode | null = null;
  private playbackSources: AudioBufferSourceNode[] = [];
  private nextPlayTime = 0;

  private activeMode: LiveTransportMode = 'webrtc';
  private stopped = false;
  private muted = false;
  private smoothTeacher = 0;
  private smoothMic = 0;
  private remoteAttached = false;
  private teacherSpeaking = false;
  private silentFrames = 0;
  private transcripts = new Map<string, { source: 'user' | 'model'; text: string }>();
  private callbacks: LiveTeacherCallbacks = {};

  async start(
    params: {
      deckTitle: string;
      words: LiveSessionWord[];
      childName?: string;
      voice?: string;
      preferRelay?: boolean;
      audioElement: HTMLAudioElement;
    },
    callbacks: LiveTeacherCallbacks
  ): Promise<void> {
    this.stopped = false;
    this.muted = false;
    this.audioEl = params.audioElement;
    this.remoteAttached = false;
    this.transcripts.clear();
    this.callbacks = callbacks;

    // 1. Unlock Web Audio context inside the user click gesture (mandatory on iOS/iPad Safari)
    const AudioCtx =
      window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (AudioCtx) {
      this.audioCtx = new AudioCtx();
      if (this.audioCtx.state === 'suspended') {
        await this.audioCtx.resume().catch(() => {});
      }
    }

    // 2. Request microphone with hardware AEC so speaker voice does not echo back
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
      this.cleanupAll();
      return;
    }

    // Setup local mic analyser for live listening glow
    if (this.audioCtx) {
      try {
        const micSrc = this.audioCtx.createMediaStreamSource(this.mediaStream);
        this.micAnalyser = this.audioCtx.createAnalyser();
        this.micAnalyser.fftSize = 512;
        this.micAnalyser.smoothingTimeConstant = 0.65;
        micSrc.connect(this.micAnalyser);
        this.micBuf = new Uint8Array(new ArrayBuffer(this.micAnalyser.frequencyBinCount));
      } catch {}
    }

    // 3. Create live interaction on our Tokyo-placed Cloudflare Worker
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
      error?: string;
    };

    if (!sessResp.ok || !sessJson.ok || !sessJson.interactionId) {
      this.cleanupAll();
      throw new Error(sessJson.error || `無法建立課堂（HTTP ${sessResp.status}）`);
    }

    if (this.stopped) {
      this.cleanupAll();
      return;
    }

    const interactionId = sessJson.interactionId;
    const firstWord = params.words[0]?.word || '';

    // Start 60fps audio level loop for 3D lip-sync & listening halo
    this.startAudioMeterLoop();

    // 4. Connect via WebRTC (Tokyo SDP proxy) first unless preferRelay is set; auto-fallback to Tokyo WS relay!
    let connected = false;
    let lastError = '';

    if (!params.preferRelay && typeof RTCPeerConnection === 'function') {
      try {
        await this.connectViaProxiedWebRTC(interactionId);
        this.activeMode = 'webrtc';
        connected = true;
      } catch (rtcErr) {
        lastError = rtcErr instanceof Error ? rtcErr.message : String(rtcErr);
        this.teardownWebRTC();
      }
    }

    if (!connected && !this.stopped) {
      try {
        await this.connectViaTokyoWebSocketRelay(interactionId);
        this.activeMode = 'ws-relay';
        connected = true;
      } catch (wsErr) {
        const wsMsg = wsErr instanceof Error ? wsErr.message : String(wsErr);
        this.cleanupAll();
        throw new Error(
          lastError ? `語音連線失敗（WebRTC: ${lastError}；中轉: ${wsMsg}）` : `雲端語音中轉連線失敗：${wsMsg}`
        );
      }
    }

    if (!connected || this.stopped) {
      this.cleanupAll();
      return;
    }

    this.callbacks.onConnected?.(this.activeMode);

    // Kick off Miss Chan's warm opening Cantonese greeting for word #1
    this.sendJsonEvent({
      event_type: 'input',
      content: [
        {
          type: 'text',
          text: `[系統] 課堂正式開始！而家畫面顯示緊第 1 個詞語：「${firstWord}」。請用一句親切地道嘅香港廣東話同小朋友打招呼，然後請佢望住字卡自己試讀呢個詞語（千祈唔好自己讀出答案）。`,
        },
      ],
    });
  }

  private async connectViaProxiedWebRTC(interactionId: string): Promise<void> {
    const pc = new RTCPeerConnection({
      iceServers: [{ urls: 'stun:stun.l.google.com:19302' }],
    });
    this.pc = pc;

    // Attach remote audio track to <audio> + AnalyserNode
    pc.addEventListener('track', (ev) => {
      if (ev.track.kind !== 'audio') return;
      const remoteStream = ev.streams?.[0] || new MediaStream([ev.track]);
      if (this.audioEl) {
        this.audioEl.srcObject = remoteStream;
        void this.audioEl.play().catch(() => {});
      }
      this.attachRemoteStreamAnalyser(remoteStream);
    });

    // Add local mic track
    if (this.mediaStream) {
      for (const track of this.mediaStream.getAudioTracks()) {
        track.enabled = !this.muted;
        pc.addTrack(track, this.mediaStream);
      }
    }

    // Create "events" DataChannel before creating SDP offer
    const dc = pc.createDataChannel('events');
    this.dc = dc;

    const channelOpenPromise = new Promise<void>((resolve, reject) => {
      const timer = window.setTimeout(() => {
        reject(new Error('WebRTC 連線逾時，自動切換東京雲端中轉'));
      }, 4500);

      dc.onopen = () => {
        window.clearTimeout(timer);
        resolve();
      };
      dc.onerror = () => {
        window.clearTimeout(timer);
        reject(new Error('WebRTC 資料通道失敗'));
      };
      pc.oniceconnectionstatechange = () => {
        if (pc.iceConnectionState === 'failed' || pc.iceConnectionState === 'closed') {
          window.clearTimeout(timer);
          reject(new Error(`WebRTC ICE 狀態：${pc.iceConnectionState}`));
        }
      };
    });

    dc.onmessage = (ev) => {
      void this.decodeAndHandleMessage(ev.data);
    };

    const offer = await pc.createOffer();
    await pc.setLocalDescription(offer);

    // Wait briefly for ICE gathering so offer SDP includes candidates (improves iPad Safari success)
    await new Promise<void>((resolve) => {
      if (pc.iceGatheringState === 'complete') {
        resolve();
        return;
      }
      const t = window.setTimeout(resolve, 1000);
      pc.onicegatheringstatechange = () => {
        if (pc.iceGatheringState === 'complete') {
          window.clearTimeout(t);
          resolve();
        }
      };
    });

    const offerSdp = pc.localDescription?.sdp || offer.sdp || '';
    if (!offerSdp) throw new Error('無法產生 WebRTC Offer SDP');

    const rtcResp = await fetch('/api/live/webrtc', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ interactionId, offerSdp }),
    });
    const rtcJson = (await rtcResp.json()) as { ok: boolean; answerSdp?: string; error?: string };
    if (!rtcResp.ok || !rtcJson.ok || !rtcJson.answerSdp) {
      throw new Error(rtcJson.error || `SDP 交換失敗（HTTP ${rtcResp.status}）`);
    }

    await pc.setRemoteDescription({ type: 'answer', sdp: rtcJson.answerSdp });
    await channelOpenPromise;

    // Monitor unexpected close after connected
    dc.onclose = () => {
      if (!this.stopped && this.activeMode === 'webrtc') {
        this.callbacks.onEnded?.('webrtc_closed');
      }
    };
  }

  private async decodePayloadToString(data: unknown): Promise<string> {
    if (typeof data === 'string') return data;
    if (data instanceof Blob) return await data.text();
    if (data instanceof ArrayBuffer) return new TextDecoder().decode(data);
    if (ArrayBuffer.isView(data)) {
      return new TextDecoder().decode(new Uint8Array(data.buffer, data.byteOffset, data.byteLength));
    }
    return '';
  }

  private async decodeAndHandleMessage(data: unknown): Promise<void> {
    const raw = await this.decodePayloadToString(data);
    if (raw) this.handleServerRawMessage(raw);
  }

  private async connectViaTokyoWebSocketRelay(interactionId: string): Promise<void> {
    const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const wsUrl = `${proto}//${window.location.host}/api/live/ws`;

    const ws = new WebSocket(wsUrl);
    ws.binaryType = 'arraybuffer';
    this.ws = ws;

    await new Promise<void>((resolve, reject) => {
      let settled = false;
      const timer = window.setTimeout(() => {
        if (!settled) {
          settled = true;
          reject(new Error('雲端中轉連線逾時'));
        }
      }, 12_000);

      ws.onopen = () => {
        // Attach to the pre-created interaction (Live Interactions API expects "id")
        ws.send(JSON.stringify({ event_type: 'interaction.connect', id: interactionId }));
      };

      ws.onmessage = async (ev) => {
        const raw = await this.decodePayloadToString(ev.data);
        if (!raw) return;
        try {
          const parsed = JSON.parse(raw) as Record<string, unknown>;
          if (!settled && parsed.event_type === 'interaction.connected') {
            settled = true;
            window.clearTimeout(timer);
            resolve();
            return;
          }
          if (!settled && parsed.event_type === 'error') {
            settled = true;
            window.clearTimeout(timer);
            const errObj = parsed.error as { message?: string } | undefined;
            reject(new Error(errObj?.message || 'Live 伺服器回傳錯誤'));
            return;
          }
        } catch {}
        this.handleServerRawMessage(raw);
      };

      ws.onerror = () => {
        if (!settled) {
          settled = true;
          window.clearTimeout(timer);
          reject(new Error('無法連接東京語音中轉伺服器'));
        }
      };

      ws.onclose = (ev) => {
        if (!settled) {
          settled = true;
          window.clearTimeout(timer);
          reject(new Error(`語音中轉中斷（code ${ev.code}）`));
        } else if (!this.stopped) {
          this.callbacks.onEnded?.('ws_closed');
        }
      };
    });

    // Wire ongoing message handler & PCM audio capture + playback
    ws.onmessage = (ev) => {
      void this.decodeAndHandleMessage(ev.data);
    };

    if (this.audioCtx && this.mediaStream) {
      if (this.audioCtx.state === 'suspended') {
        await this.audioCtx.resume().catch(() => {});
      }
      // Create remote analyser for 24kHz PCM playback -> drives 60fps 3D lip-sync!
      this.remoteAnalyser = this.audioCtx.createAnalyser();
      this.remoteAnalyser.fftSize = 512;
      this.remoteAnalyser.smoothingTimeConstant = 0.55;
      this.remoteAnalyser.connect(this.audioCtx.destination);
      this.remoteBuf = new Uint8Array(new ArrayBuffer(this.remoteAnalyser.frequencyBinCount));
      this.remoteAttached = true;
      this.nextPlayTime = this.audioCtx.currentTime;

      // Capture mic -> downsample to 16kHz PCM -> stream via input.audio.append
      const micSource = this.audioCtx.createMediaStreamSource(this.mediaStream);
      const processor = this.audioCtx.createScriptProcessor(4096, 1, 1);
      const muteGain = this.audioCtx.createGain();
      muteGain.gain.value = 0;

      processor.onaudioprocess = (e) => {
        if (this.stopped || this.muted || !this.ws || this.ws.readyState !== WebSocket.OPEN) return;
        const input = e.inputBuffer.getChannelData(0);
        const b64 = floatTo16kPcmBase64(input, this.audioCtx!.sampleRate);
        try {
          this.ws.send(JSON.stringify({ event_type: 'input.audio.append', data: b64 }));
        } catch {}
      };

      micSource.connect(processor);
      processor.connect(muteGain);
      muteGain.connect(this.audioCtx.destination);
      this.scriptNode = processor;
      this.wsMuteGain = muteGain;
    }
  }

  private playPcm24kChunk(b64: string): void {
    if (!this.audioCtx || !this.remoteAnalyser || this.stopped) return;
    if (this.audioCtx.state === 'suspended') {
      void this.audioCtx.resume().catch(() => {});
    }
    try {
      const floatSamples = decodePcm24kBase64(b64);
      if (floatSamples.length === 0) return;
      const buf = this.audioCtx.createBuffer(1, floatSamples.length, 24000);
      buf.getChannelData(0).set(floatSamples);

      const src = this.audioCtx.createBufferSource();
      src.buffer = buf;
      src.connect(this.remoteAnalyser);

      const now = this.audioCtx.currentTime;
      const startAt = Math.max(now + 0.01, this.nextPlayTime);
      src.start(startAt);
      this.nextPlayTime = startAt + buf.duration;
      this.playbackSources.push(src);
      src.onended = () => {
        this.playbackSources = this.playbackSources.filter((s) => s !== src);
      };
    } catch {}
  }

  private flushPlaybackQueue(): void {
    for (const s of this.playbackSources) {
      try {
        s.stop();
      } catch {}
    }
    this.playbackSources = [];
    if (this.audioCtx) {
      this.nextPlayTime = this.audioCtx.currentTime;
    }
  }

  private attachRemoteStreamAnalyser(stream: MediaStream): void {
    if (this.remoteAttached || !this.audioCtx) return;
    try {
      const remoteSrc = this.audioCtx.createMediaStreamSource(stream);
      this.remoteAnalyser = this.audioCtx.createAnalyser();
      this.remoteAnalyser.fftSize = 512;
      this.remoteAnalyser.smoothingTimeConstant = 0.55;
      remoteSrc.connect(this.remoteAnalyser);
      this.remoteBuf = new Uint8Array(new ArrayBuffer(this.remoteAnalyser.frequencyBinCount));
      this.remoteAttached = true;
    } catch {}
  }

  private startAudioMeterLoop(): void {
    if (this.rafId !== null) window.cancelAnimationFrame(this.rafId);
    const tick = () => {
      if (this.stopped) return;
      if (!this.remoteAttached && this.audioEl?.srcObject instanceof MediaStream) {
        this.attachRemoteStreamAnalyser(this.audioEl.srcObject);
      }

      const rawTeacher = readRmsLevel(this.remoteAnalyser, this.remoteBuf);
      const rawMic = this.muted ? 0 : readRmsLevel(this.micAnalyser, this.micBuf);

      this.smoothTeacher = this.smoothTeacher * 0.52 + rawTeacher * 0.48;
      this.smoothMic = this.smoothMic * 0.65 + rawMic * 0.35;

      if (this.smoothTeacher > 0.055) {
        this.silentFrames = 0;
        if (!this.teacherSpeaking) {
          this.teacherSpeaking = true;
          this.callbacks.onTeacherSpeakingChange?.(true);
        }
      } else {
        this.silentFrames += 1;
        if (this.teacherSpeaking && this.silentFrames > 14) {
          this.teacherSpeaking = false;
          this.callbacks.onTeacherSpeakingChange?.(false);
        }
      }

      this.callbacks.onAudioLevels?.({
        teacherLevel: this.smoothTeacher,
        micLevel: this.smoothMic,
      });
      this.rafId = window.requestAnimationFrame(tick);
    };
    this.rafId = window.requestAnimationFrame(tick);
  }

  private sendJsonEvent(payload: Record<string, unknown>): void {
    if (this.stopped) return;
    const raw = JSON.stringify(payload);
    try {
      if (this.activeMode === 'webrtc' && this.dc && this.dc.readyState === 'open') {
        this.dc.send(raw);
      } else if (this.activeMode === 'ws-relay' && this.ws && this.ws.readyState === WebSocket.OPEN) {
        this.ws.send(raw);
      }
    } catch {}
  }

  private handleServerRawMessage(raw: string): void {
    if (this.stopped) return;
    let ev: Record<string, unknown>;
    try {
      ev = JSON.parse(raw) as Record<string, unknown>;
    } catch {
      return;
    }

    // Handle batched events wrapper if ever received
    if (Array.isArray(ev.events)) {
      for (const item of ev.events) {
        if (item && typeof item === 'object') {
          this.handleParsedEvent(item as Record<string, unknown>);
        }
      }
      return;
    }
    this.handleParsedEvent(ev);
  }

  private handleParsedEvent(ev: Record<string, unknown>): void {
    const etype = String(ev.event_type || '');

    if (etype === 'output.audio.append' && typeof ev.data === 'string') {
      this.playPcm24kChunk(ev.data);
    } else if (etype === 'output.interrupted') {
      this.flushPlaybackQueue();
    } else if (etype === 'output.transcript.start') {
      const tid = String(ev.transcript_id || '');
      const src = ev.source === 'user' ? 'user' : 'model';
      this.transcripts.set(tid, { source: src, text: '' });
    } else if (etype === 'output.transcript.delta') {
      const tid = String(ev.transcript_id || '');
      const text = typeof ev.text === 'string' ? ev.text : '';
      const isInterim = ev.transcription_type === 'interim';
      const entry = this.transcripts.get(tid);
      if (entry && text) {
        if (!isInterim) {
          entry.text += text;
          this.callbacks.onTranscript?.({ source: entry.source, text: entry.text, isFinal: false });
        } else {
          this.callbacks.onTranscript?.({ source: entry.source, text: entry.text + text, isFinal: false });
        }
      }
    } else if (etype === 'output.transcript.stop') {
      const tid = String(ev.transcript_id || '');
      const entry = this.transcripts.get(tid);
      if (entry) {
        if (entry.text.trim()) {
          this.callbacks.onTranscript?.({ source: entry.source, text: entry.text.trim(), isFinal: true });
        }
        this.transcripts.delete(tid);
      }
    } else if (etype === 'function_call') {
      const callId = String(ev.call_id || '');
      const name = String(ev.name || '');
      const args =
        ev.arguments && typeof ev.arguments === 'object' ? (ev.arguments as Record<string, unknown>) : {};
      void (async () => {
        try {
          const result = (await this.callbacks.onToolCall?.({ callId, name, arguments: args })) ?? { ok: true };
          if (!this.stopped) {
            this.sendJsonEvent({
              event_type: 'function_result',
              call_id: callId,
              name,
              is_error: false,
              result,
            });
          }
        } catch (toolErr) {
          if (!this.stopped) {
            this.sendJsonEvent({
              event_type: 'function_result',
              call_id: callId,
              name,
              is_error: true,
              result: { error: String(toolErr) },
            });
          }
        }
      })();
    } else if (etype === 'interaction.status_update') {
      this.callbacks.onStatusChange?.(String(ev.status || ''));
    } else if (etype === 'interaction.completed' || etype === 'interaction.cancelled') {
      this.callbacks.onEnded?.(etype);
    } else if (etype === 'error') {
      const errObj = ev.error as { message?: string } | undefined;
      this.callbacks.onError?.(errObj?.message || '即時語音連線發生錯誤');
    }
  }

  setMuted(muted: boolean): void {
    this.muted = muted;
    if (this.mediaStream) {
      for (const t of this.mediaStream.getAudioTracks()) {
        t.enabled = !muted;
      }
    }
    if (this.activeMode === 'ws-relay' && muted) {
      this.sendJsonEvent({ event_type: 'input.audio.stop' });
    }
  }

  async sendSystemNote(text: string): Promise<void> {
    if (this.stopped) return;
    this.sendJsonEvent({
      event_type: 'input',
      content: [{ type: 'text', text }],
    });
  }

  async stop(): Promise<void> {
    if (this.stopped) return;
    this.sendJsonEvent({ event_type: 'interaction.complete' });
    this.stopped = true;
    await new Promise((r) => window.setTimeout(r, 120));
    this.cleanupAll();
  }

  private teardownWebRTC(): void {
    try {
      this.dc?.close();
    } catch {}
    this.dc = null;
    try {
      this.pc?.close();
    } catch {}
    this.pc = null;
  }

  private cleanupAll(): void {
    if (this.rafId !== null) {
      window.cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    this.flushPlaybackQueue();
    this.teardownWebRTC();
    try {
      this.ws?.close(1000, 'done');
    } catch {}
    this.ws = null;
    try {
      this.scriptNode?.disconnect();
      this.wsMuteGain?.disconnect();
    } catch {}
    this.scriptNode = null;
    this.wsMuteGain = null;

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
