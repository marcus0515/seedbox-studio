import type { TeacherMood } from '../components/AnimatedTeacherAvatar';
import type { LipSyncFrame, TeacherGesture } from '../components/RealisticTeacherStage';

export interface TutorDecision {
  childHeard: string;
  replyCantonese: string;
  action:
    | 'mark_mastered'
    | 'mark_needs_practice'
    | 'show_picture'
    | 'model_word'
    | 'keep_waiting'
    | 'finish_lesson';
  mood: TeacherMood;
  gesture: TeacherGesture;
  playStudioWord: boolean;
  teacherNote: string;
}

export interface TutorTurnRequest {
  deckTitle: string;
  currentWord: string;
  currentExplain?: string;
  hasPicture: boolean;
  isReview: boolean;
  attemptsOnWord: number;
  remainingCount: number;
  nextWordPreview?: string;
  eventType: 'start' | 'child_audio' | 'idle_nudge' | 'parent_skip' | 'child_text';
  audioBase64?: string;
  audioMime?: string;
  textInput?: string;
  history: { role: '老師' | '小朋友'; text: string }[];
}

export async function requestTutorTurn(payload: TutorTurnRequest): Promise<TutorDecision> {
  const resp = await fetch('/api/tutor/turn', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  const data = (await resp.json()) as { ok: boolean; decision?: TutorDecision; error?: string };
  if (!resp.ok || !data.ok || !data.decision) {
    throw new Error(data.error || `AI 老師回應失敗（HTTP ${resp.status}）`);
  }
  return data.decision;
}

export async function fetchCantoneseTtsBuffer(
  text: string,
  voice = 'yue-hk-advisor-1'
): Promise<ArrayBuffer | null> {
  const clean = text.trim();
  if (!clean) return null;

  // Primary: gemini-3.8-flash-lite-tts with native Hong Kong Cantonese voice (yue-hk-advisor-1)
  const attempts = [
    { model: 'gemini-3.8-flash-lite-tts', voice },
    { model: 'gemini-2.5-flash-preview-tts', voice: 'Aoede' },
  ];

  for (const cfg of attempts) {
    try {
      const resp = await fetch('/api/tutor/tts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text: clean, voice: cfg.voice, model: cfg.model }),
      });
      if (resp.ok && (resp.headers.get('content-type') || '').includes('audio')) {
        const buf = await resp.arrayBuffer();
        if (buf.byteLength > 800) return buf;
      }
    } catch {
      // try fallback
    }
  }
  return null;
}

function arrayBufferToBase64(buf: ArrayBuffer): string {
  const bytes = new Uint8Array(buf);
  let bin = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    bin += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(bin);
}

/**
 * Hands-free Cantonese Voice Session Engine:
 * - Single shared AudioContext (unlocked inside user tap gesture for iPad Safari).
 * - Plays authentic HK Cantonese TTS WAV & verified studio word MP3 with 60fps 3-band lip-sync analysis.
 * - Automatic hands-free VAD (Voice Activity Detection): listens automatically whenever Miss Chan
 *   finishes speaking, detects the child's voice, captures the utterance cleanly after ~850ms silence,
 *   and sends it straight to Gemini 3.5 Flash Lite without any button presses!
 */
export class HandsFreeCantoneseEngine {
  private audioCtx: AudioContext | null = null;
  private playAnalyser: AnalyserNode | null = null;
  private playSource: AudioBufferSourceNode | null = null;

  private micStream: MediaStream | null = null;
  private micSource: MediaStreamAudioSourceNode | null = null;
  private micAnalyser: AnalyserNode | null = null;
  private micTimeBuf: Uint8Array<ArrayBuffer> | null = null;
  private playFreqBuf: Uint8Array<ArrayBuffer> | null = null;
  private playTimeBuf: Uint8Array<ArrayBuffer> | null = null;

  private recorder: MediaRecorder | null = null;
  private recChunks: Blob[] = [];
  private recMime = 'audio/webm';
  private recActive = false;
  private speechStartedAt = 0;
  private lastVoiceAt = 0;
  private listenStartedAt = 0;
  private idleNudgeFired = false;

  private rafId = 0;
  private stopped = false;
  private muted = false;
  private listeningEnabled = false;
  private speaking = false;
  private activeMicLabel = '';

  private onLipSync?: (frame: LipSyncFrame) => void;
  private onMicLevel?: (level: number) => void;
  private onSpeakingChange?: (speaking: boolean) => void;
  private onUtteranceCaptured?: (audioBase64: string, mimeType: string) => void;
  private onIdleTimeout?: () => void;

  async start(opts: {
    micDeviceId?: string;
    onLipSync: (frame: LipSyncFrame) => void;
    onMicLevel: (level: number) => void;
    onSpeakingChange: (speaking: boolean) => void;
    onUtteranceCaptured: (audioBase64: string, mimeType: string) => void;
    onIdleTimeout: () => void;
  }): Promise<string> {
    this.stopped = false;
    this.muted = false;
    this.listeningEnabled = false;
    this.onLipSync = opts.onLipSync;
    this.onMicLevel = opts.onMicLevel;
    this.onSpeakingChange = opts.onSpeakingChange;
    this.onUtteranceCaptured = opts.onUtteranceCaptured;
    this.onIdleTimeout = opts.onIdleTimeout;

    // 1. Unlock AudioContext inside user tap gesture (mandatory for iOS/iPad Safari)
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) {
      throw new Error('瀏覽器唔支援音訊播放，請用 Chrome 或 Safari 開啟。');
    }
    this.audioCtx = new AudioCtx();
    if (this.audioCtx.state === 'suspended') {
      await this.audioCtx.resume().catch(() => {});
    }

    this.playAnalyser = this.audioCtx.createAnalyser();
    this.playAnalyser.fftSize = 256;
    this.playAnalyser.smoothingTimeConstant = 0.45;
    this.playAnalyser.connect(this.audioCtx.destination);
    this.playFreqBuf = new Uint8Array(new ArrayBuffer(this.playAnalyser.frequencyBinCount));
    this.playTimeBuf = new Uint8Array(new ArrayBuffer(this.playAnalyser.fftSize));

    // 2. Open microphone with hardware echo cancellation & noise suppression
    if (!navigator.mediaDevices?.getUserMedia) {
      throw new Error('呢個瀏覽器唔支援麥克風錄音，請用 Chrome 或 Safari 開啟。');
    }
    const audioConstraints: MediaTrackConstraints = {
      echoCancellation: true,
      noiseSuppression: true,
      autoGainControl: true,
      channelCount: 1,
    };
    if (opts.micDeviceId && opts.micDeviceId !== 'default') {
      audioConstraints.deviceId = { exact: opts.micDeviceId };
    }
    try {
      this.micStream = await navigator.mediaDevices.getUserMedia({ audio: audioConstraints, video: false });
    } catch {
      this.micStream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
        video: false,
      });
    }

    const track = this.micStream.getAudioTracks()[0];
    this.activeMicLabel = track?.label || '系統預設麥克風';

    this.micSource = this.audioCtx.createMediaStreamSource(this.micStream);
    this.micAnalyser = this.audioCtx.createAnalyser();
    this.micAnalyser.fftSize = 512;
    this.micAnalyser.smoothingTimeConstant = 0.4;
    this.micSource.connect(this.micAnalyser);
    this.micTimeBuf = new Uint8Array(new ArrayBuffer(this.micAnalyser.fftSize));

    // Pick best supported MediaRecorder MIME (Safari uses audio/mp4, Chrome/Edge uses audio/webm)
    if (typeof MediaRecorder !== 'undefined') {
      const candidates = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg;codecs=opus'];
      this.recMime = candidates.find((m) => MediaRecorder.isTypeSupported(m)) || '';
    }

    this.startMeterLoop();
    return this.activeMicLabel;
  }

  getMicLabel(): string {
    return this.activeMicLabel;
  }

  setMuted(muted: boolean) {
    this.muted = muted;
    if (muted) {
      this.abortCurrentRecording();
      this.onMicLevel?.(0);
    }
  }

  /** Enable hands-free listening for the child's next spoken attempt. */
  beginListening() {
    if (this.stopped || this.speaking) return;
    this.listeningEnabled = true;
    this.speechStartedAt = 0;
    this.lastVoiceAt = 0;
    this.listenStartedAt = Date.now();
    this.idleNudgeFired = false;
  }

  pauseListening() {
    this.listeningEnabled = false;
    this.abortCurrentRecording();
  }

  /** Manually finish capturing right now if the room has background noise. */
  flushRecordingNow() {
    if (this.recActive && this.recorder && this.recorder.state === 'recording') {
      this.listeningEnabled = false;
      try {
        this.recorder.stop();
      } catch {}
    }
  }

  /** Decode and play an audio ArrayBuffer (WAV or MP3) while driving 60fps 3-band lip-sync. */
  async playAudioBuffer(rawBuf: ArrayBuffer): Promise<void> {
    if (this.stopped || !this.audioCtx || !this.playAnalyser) return;
    this.pauseListening();
    this.stopCurrentPlayback();

    if (this.audioCtx.state === 'suspended') {
      await this.audioCtx.resume().catch(() => {});
    }

    const decoded = await this.audioCtx.decodeAudioData(rawBuf.slice(0));
    if (this.stopped) return;

    return await new Promise<void>((resolve) => {
      if (!this.audioCtx || !this.playAnalyser || this.stopped) {
        resolve();
        return;
      }
      const src = this.audioCtx.createBufferSource();
      src.buffer = decoded;
      src.connect(this.playAnalyser);
      this.playSource = src;
      this.speaking = true;
      this.onSpeakingChange?.(true);

      src.onended = () => {
        if (this.playSource === src) {
          this.playSource = null;
          this.speaking = false;
          this.onSpeakingChange?.(false);
          this.onLipSync?.({ rms: 0, lowRatio: 0, highRatio: 0 });
        }
        resolve();
      };
      src.start(0);
    });
  }

  async playAudioUrl(url: string): Promise<boolean> {
    try {
      const resp = await fetch(url);
      if (!resp.ok) return false;
      const arr = await resp.arrayBuffer();
      await this.playAudioBuffer(arr);
      return true;
    } catch {
      return false;
    }
  }

  stopCurrentPlayback() {
    if (this.playSource) {
      try {
        this.playSource.onended = null;
        this.playSource.stop();
      } catch {}
      this.playSource = null;
    }
    if (this.speaking) {
      this.speaking = false;
      this.onSpeakingChange?.(false);
      this.onLipSync?.({ rms: 0, lowRatio: 0, highRatio: 0 });
    }
  }

  stop() {
    this.stopped = true;
    this.listeningEnabled = false;
    if (this.rafId) {
      window.cancelAnimationFrame(this.rafId);
      this.rafId = 0;
    }
    this.stopCurrentPlayback();
    this.abortCurrentRecording();
    try {
      this.micSource?.disconnect();
      this.playAnalyser?.disconnect();
    } catch {}
    if (this.micStream) {
      for (const t of this.micStream.getTracks()) {
        try {
          t.stop();
        } catch {}
      }
      this.micStream = null;
    }
    if (this.audioCtx) {
      try {
        void this.audioCtx.close();
      } catch {}
      this.audioCtx = null;
    }
  }

  private startUtteranceRecorder() {
    if (!this.micStream || this.recActive || typeof MediaRecorder === 'undefined') return;
    try {
      this.recChunks = [];
      const mr = this.recMime
        ? new MediaRecorder(this.micStream, { mimeType: this.recMime })
        : new MediaRecorder(this.micStream);
      this.recorder = mr;
      this.recActive = true;

      mr.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) this.recChunks.push(ev.data);
      };

      mr.onstop = async () => {
        this.recActive = false;
        const chunks = this.recChunks;
        this.recChunks = [];
        this.recorder = null;
        if (this.stopped || chunks.length === 0) return;

        const mime = mr.mimeType || this.recMime || 'audio/webm';
        const blob = new Blob(chunks, { type: mime });
        if (blob.size < 600) {
          // Too tiny / click artifact -> keep listening
          if (!this.speaking && !this.stopped) this.beginListening();
          return;
        }
        try {
          const buf = await blob.arrayBuffer();
          const b64 = arrayBufferToBase64(buf);
          // Normalize MIME without codec suffix for Gemini inlineData
          const cleanMime = mime.split(';')[0].trim() || 'audio/webm';
          this.onUtteranceCaptured?.(b64, cleanMime);
        } catch {
          if (!this.speaking && !this.stopped) this.beginListening();
        }
      };

      mr.start(120);
    } catch {
      this.recActive = false;
    }
  }

  private abortCurrentRecording() {
    this.recActive = false;
    this.speechStartedAt = 0;
    this.lastVoiceAt = 0;
    if (this.recorder) {
      try {
        this.recorder.ondataavailable = null;
        this.recorder.onstop = null;
        if (this.recorder.state !== 'inactive') this.recorder.stop();
      } catch {}
      this.recorder = null;
    }
    this.recChunks = [];
  }

  private startMeterLoop() {
    let smoothMic = 0;
    let smoothRms = 0;

    const tick = () => {
      if (this.stopped) return;
      const now = Date.now();

      // 1. Analyze teacher playback -> 3-band lip-sync
      if (this.speaking && this.playAnalyser && this.playTimeBuf && this.playFreqBuf) {
        this.playAnalyser.getByteTimeDomainData(this.playTimeBuf);
        let sum = 0;
        for (let i = 0; i < this.playTimeBuf.length; i++) {
          const c = (this.playTimeBuf[i] - 128) / 128;
          sum += c * c;
        }
        const rawRms = Math.min(1, Math.max(0, (Math.sqrt(sum / this.playTimeBuf.length) - 0.01) * 5.2));
        smoothRms = smoothRms * 0.45 + rawRms * 0.55;

        this.playAnalyser.getByteFrequencyData(this.playFreqBuf);
        let low = 0;
        let mid = 0;
        let high = 0;
        const bins = this.playFreqBuf.length;
        for (let i = 0; i < bins; i++) {
          const v = this.playFreqBuf[i];
          if (i < 8) low += v;
          else if (i < 30) mid += v;
          else high += v;
        }
        const total = low + mid + high + 1;
        this.onLipSync?.({
          rms: smoothRms,
          lowRatio: low / total,
          highRatio: high / total,
        });
      }

      // 2. Analyze microphone -> live volume meter + Hands-Free Auto-VAD
      if (!this.muted && this.micAnalyser && this.micTimeBuf) {
        this.micAnalyser.getByteTimeDomainData(this.micTimeBuf);
        let sum = 0;
        for (let i = 0; i < this.micTimeBuf.length; i++) {
          const c = (this.micTimeBuf[i] - 128) / 128;
          sum += c * c;
        }
        const rawMic = Math.min(1, Math.max(0, (Math.sqrt(sum / this.micTimeBuf.length) - 0.008) * 6.0));
        smoothMic = smoothMic * 0.55 + rawMic * 0.45;
        this.onMicLevel?.(smoothMic);

        if (this.listeningEnabled && !this.speaking) {
          const VOICE_START_THRESH = 0.11;
          const VOICE_CONT_THRESH = 0.07;

          if (!this.recActive) {
            if (smoothMic >= VOICE_START_THRESH) {
              this.speechStartedAt = now;
              this.lastVoiceAt = now;
              this.startUtteranceRecorder();
            } else if (
              !this.idleNudgeFired &&
              this.listenStartedAt > 0 &&
              now - this.listenStartedAt > 12_500
            ) {
              this.idleNudgeFired = true;
              this.listeningEnabled = false;
              this.onIdleTimeout?.();
            }
          } else {
            if (smoothMic >= VOICE_CONT_THRESH) {
              this.lastVoiceAt = now;
            }
            const spokeMs = now - this.speechStartedAt;
            const silentMs = now - this.lastVoiceAt;
            // End utterance cleanly after 850ms silence (once child spoke >= 320ms), or cap at 6.5s
            if ((spokeMs >= 320 && silentMs >= 850) || spokeMs >= 6500) {
              this.listeningEnabled = false;
              try {
                if (this.recorder && this.recorder.state === 'recording') {
                  this.recorder.stop();
                }
              } catch {}
            }
          }
        }
      } else {
        this.onMicLevel?.(0);
      }

      this.rafId = window.requestAnimationFrame(tick);
    };

    this.rafId = window.requestAnimationFrame(tick);
  }
}
