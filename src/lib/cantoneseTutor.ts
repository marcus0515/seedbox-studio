import type { TeacherMood } from '../components/AnimatedTeacherAvatar';
import type { LipSyncFrame, TeacherGesture } from '../components/RealisticTeacherStage';

export type TeacherVoicePresetId =
  | 'start_1'
  | 'praise_1'
  | 'praise_2'
  | 'praise_3'
  | 'praise_4'
  | 'praise_last'
  | 'hint_pic_1'
  | 'model_1'
  | 'repeat_1'
  | 'nudge_1'
  | 'skip_1'
  | 'retry_1'
  | 'finish_1';

export const TEACHER_VOICE_PRESETS: Record<TeacherVoicePresetId, { text: string; url: string }> = {
  start_1: {
    text: '哈囉！陳老師嚟陪你讀字呀，睇下第一張字卡，試下自己讀出嚟呀！',
    url: '/assets/teacher/voice/start_1.mp3',
  },
  praise_1: {
    text: '哇，好叻呀！睇下下一個詞語點讀呀？',
    url: '/assets/teacher/voice/praise_1.mp3',
  },
  praise_2: {
    text: '抵你咁叻，自己讀啱咗喇！試下下一個呀！',
    url: '/assets/teacher/voice/praise_2.mp3',
  },
  praise_3: {
    text: '讀得好清楚呀！跟住睇下呢張字卡點讀！',
    url: '/assets/teacher/voice/praise_3.mp3',
  },
  praise_4: {
    text: '好棒呀小朋友！再睇下一個詞語呀！',
    url: '/assets/teacher/voice/praise_4.mp3',
  },
  praise_last: {
    text: '哇，最後一個都自己讀啱埋！你今日讀晒全部詞語，非常叻呀，下次再見，拜拜！',
    url: '/assets/teacher/voice/praise_last.mp3',
  },
  hint_pic_1: {
    text: '唔緊要呀，陳老師幫你打開張圖睇下，再試下讀一次啦！',
    url: '/assets/teacher/voice/hint_pic_1.mp3',
  },
  model_1: {
    text: '唔緊要呀，聽清楚陳老師讀一次，跟住讀啦！',
    url: '/assets/teacher/voice/model_1.mp3',
  },
  repeat_1: {
    text: '跟讀得好好呀！陣間再考你一次，先睇下一個字啦！',
    url: '/assets/teacher/voice/repeat_1.mp3',
  },
  nudge_1: {
    text: '唔使急呀小朋友，望住張字卡，大聲少少試下讀俾陳老師聽啦！',
    url: '/assets/teacher/voice/nudge_1.mp3',
  },
  skip_1: {
    text: '好呀，我哋先睇下一個詞語，陣間再返嚟溫呢張卡呀！',
    url: '/assets/teacher/voice/skip_1.mp3',
  },
  retry_1: {
    text: '差少少咋，再望清楚張字卡，大聲試多一次俾陳老師聽呀！',
    url: '/assets/teacher/voice/retry_1.mp3',
  },
  finish_1: {
    text: '今日上堂辛苦晒你啦，你好專心好叻呀！下次再一齊讀字，拜拜！',
    url: '/assets/teacher/voice/finish_1.mp3',
  },
};

export interface TutorDecision {
  childHeard: string;
  heardRaw?: string;
  isCorrect?: boolean;
  replyCantonese: string;
  voicePresetId?: TeacherVoicePresetId | null;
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
  inlineAudioBase64?: string | null;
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
  voice?: string;
  history: { role: '老師' | '小朋友'; text: string }[];
}

async function fetchWithTimeout(url: string, init: RequestInit, timeoutMs: number): Promise<Response> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } finally {
    window.clearTimeout(timer);
  }
}

export async function requestTutorTurn(payload: TutorTurnRequest): Promise<TutorDecision> {
  const resp = await fetchWithTimeout(
    '/api/tutor/turn',
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    },
    10_000
  );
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

  const attempts = [
    { model: 'gemini-3.8-flash-tts', voice },
    { model: 'gemini-3.8-flash-lite-tts', voice },
    { model: 'gemini-2.5-flash-preview-tts', voice: 'Aoede' },
  ];

  for (const cfg of attempts) {
    try {
      const resp = await fetchWithTimeout(
        '/api/tutor/tts',
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ text: clean, voice: cfg.voice, model: cfg.model }),
        },
        8_000
      );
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

export function base64ToArrayBuffer(b64: string): ArrayBuffer {
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return bytes.buffer;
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
 * Ultra-fast Hands-Free Cantonese Voice Session Engine (v19):
 * - Preloads all 13 authentic HK Cantonese teacher voice presets into decoded AudioBuffer memory
 *   for 0ms instant reaction playback!
 * - Tightened Auto-VAD (480ms silence cutoff + 24kbps Opus compact capture) cuts ~400ms per turn.
 * - Single shared AudioContext unlocked inside tap gesture (iPad Safari compliant).
 */
export class HandsFreeCantoneseEngine {
  private audioCtx: AudioContext | null = null;
  private playAnalyser: AnalyserNode | null = null;
  private playSource: AudioBufferSourceNode | null = null;
  private playResolve: (() => void) | null = null;
  private playSafetyTimer = 0;
  private decodedCache = new Map<string, AudioBuffer>();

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
    this.playAnalyser.smoothingTimeConstant = 0.42;
    this.playAnalyser.connect(this.audioCtx.destination);
    this.playFreqBuf = new Uint8Array(new ArrayBuffer(this.playAnalyser.frequencyBinCount));
    this.playTimeBuf = new Uint8Array(new ArrayBuffer(this.playAnalyser.fftSize));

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
    this.micAnalyser.smoothingTimeConstant = 0.35;
    this.micSource.connect(this.micAnalyser);
    this.micTimeBuf = new Uint8Array(new ArrayBuffer(this.micAnalyser.fftSize));

    if (typeof MediaRecorder !== 'undefined') {
      const candidates = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg;codecs=opus'];
      this.recMime = candidates.find((m) => MediaRecorder.isTypeSupported(m)) || '';
    }

    // Background-preload all 13 voice presets into decoded AudioBuffer memory for 0ms playback!
    void this.preloadAllPresets();

    this.startMeterLoop();
    return this.activeMicLabel;
  }

  private async preloadUrl(url: string): Promise<AudioBuffer | null> {
    if (!this.audioCtx || this.stopped) return null;
    const hit = this.decodedCache.get(url);
    if (hit) return hit;
    try {
      const resp = await fetchWithTimeout(url, {}, 6_000);
      if (!resp.ok) return null;
      const arr = await resp.arrayBuffer();
      if (!this.audioCtx || this.stopped) return null;
      const decoded = await this.audioCtx.decodeAudioData(arr);
      this.decodedCache.set(url, decoded);
      return decoded;
    } catch {
      return null;
    }
  }

  private async preloadAllPresets() {
    const urls = Object.values(TEACHER_VOICE_PRESETS).map((p) => p.url);
    await Promise.allSettled(urls.map((u) => this.preloadUrl(u)));
  }

  /** Preload word studio MP3 URLs so modeling a polyphone word also has 0ms latency! */
  preloadWordAudioUrls(urls: string[]) {
    for (const u of urls.slice(0, 20)) {
      if (u) void this.preloadUrl(u);
    }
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

  /** Play an already-decoded AudioBuffer with 0ms startup latency and 60fps lip-sync (guaranteed non-hanging). */
  async playDecodedBuffer(decoded: AudioBuffer, playbackRate = 1.0): Promise<void> {
    if (this.stopped || !this.audioCtx || !this.playAnalyser) return;
    this.pauseListening();
    this.stopCurrentPlayback();

    if (this.audioCtx.state === 'suspended') {
      await this.audioCtx.resume().catch(() => {});
    }

    const safeRate = Math.max(0.65, Math.min(1.25, playbackRate));

    return await new Promise<void>((resolve) => {
      if (!this.audioCtx || !this.playAnalyser || this.stopped) {
        resolve();
        return;
      }

      let settled = false;
      const finish = () => {
        if (settled) return;
        settled = true;
        if (this.playSafetyTimer) {
          window.clearTimeout(this.playSafetyTimer);
          this.playSafetyTimer = 0;
        }
        if (this.playResolve === finish) {
          this.playResolve = null;
        }
        if (this.playSource === src) {
          this.playSource = null;
        }
        this.speaking = false;
        this.onSpeakingChange?.(false);
        this.onLipSync?.({ rms: 0, lowRatio: 0, highRatio: 0 });
        resolve();
      };

      const src = this.audioCtx.createBufferSource();
      src.buffer = decoded;
      src.playbackRate.value = safeRate;
      src.connect(this.playAnalyser);
      this.playSource = src;
      this.playResolve = finish;
      this.speaking = true;
      this.onSpeakingChange?.(true);

      src.onended = finish;
      const maxMs = Math.max(1500, Math.round((decoded.duration / safeRate) * 1000) + 1200);
      this.playSafetyTimer = window.setTimeout(finish, maxMs);

      try {
        src.start(0);
      } catch {
        finish();
      }
    });
  }

  async playAudioBuffer(rawBuf: ArrayBuffer, playbackRate = 1.0): Promise<void> {
    if (this.stopped || !this.audioCtx) return;
    const decoded = await this.audioCtx.decodeAudioData(rawBuf.slice(0));
    await this.playDecodedBuffer(decoded, playbackRate);
  }

  async playAudioUrl(url: string, playbackRate = 1.0): Promise<boolean> {
    const decoded = await this.preloadUrl(url);
    if (!decoded) return false;
    await this.playDecodedBuffer(decoded, playbackRate);
    return true;
  }

  async playPreset(id: TeacherVoicePresetId, playbackRate = 1.0): Promise<boolean> {
    const preset = TEACHER_VOICE_PRESETS[id];
    if (!preset) return false;
    return await this.playAudioUrl(preset.url, playbackRate);
  }

  stopCurrentPlayback() {
    if (this.playSafetyTimer) {
      window.clearTimeout(this.playSafetyTimer);
      this.playSafetyTimer = 0;
    }
    if (this.playSource) {
      try {
        this.playSource.onended = null;
        this.playSource.stop();
      } catch {}
      this.playSource = null;
    }
    const pendingResolve = this.playResolve;
    this.playResolve = null;
    if (this.speaking) {
      this.speaking = false;
      this.onSpeakingChange?.(false);
      this.onLipSync?.({ rms: 0, lowRatio: 0, highRatio: 0 });
    }
    if (pendingResolve) {
      pendingResolve();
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
    this.decodedCache.clear();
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
      const mrOpts: MediaRecorderOptions = { audioBitsPerSecond: 24000 };
      if (this.recMime) mrOpts.mimeType = this.recMime;
      const mr = new MediaRecorder(this.micStream, mrOpts);
      this.recorder = mr;
      this.recActive = true;

      mr.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) this.recChunks.push(ev.data);
      };

      mr.onerror = () => {
        this.recActive = false;
        this.recorder = null;
        this.recChunks = [];
        if (!this.stopped && !this.speaking) this.beginListening();
      };

      mr.onstop = async () => {
        this.recActive = false;
        const chunks = this.recChunks;
        this.recChunks = [];
        this.recorder = null;
        if (this.stopped) return;

        // CRITICAL: Never leave listeningEnabled=false if recorder stopped with empty/tiny chunks!
        if (chunks.length === 0) {
          if (!this.speaking) this.beginListening();
          return;
        }

        const mime = mr.mimeType || this.recMime || 'audio/webm';
        const blob = new Blob(chunks, { type: mime });
        if (blob.size < 450) {
          if (!this.speaking && !this.stopped) this.beginListening();
          return;
        }
        try {
          const buf = await blob.arrayBuffer();
          const b64 = arrayBufferToBase64(buf);
          const cleanMime = mime.split(';')[0].trim() || 'audio/webm';
          this.onUtteranceCaptured?.(b64, cleanMime);
        } catch {
          if (!this.speaking && !this.stopped) this.beginListening();
        }
      };

      mr.start(100);
    } catch {
      this.recActive = false;
      this.recorder = null;
      if (!this.stopped && !this.speaking) this.beginListening();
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
        this.recorder.onerror = null;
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

      if (!this.muted && this.micAnalyser && this.micTimeBuf) {
        this.micAnalyser.getByteTimeDomainData(this.micTimeBuf);
        let sum = 0;
        for (let i = 0; i < this.micTimeBuf.length; i++) {
          const c = (this.micTimeBuf[i] - 128) / 128;
          sum += c * c;
        }
        const rawMic = Math.min(1, Math.max(0, (Math.sqrt(sum / this.micTimeBuf.length) - 0.008) * 6.0));
        smoothMic = smoothMic * 0.5 + rawMic * 0.5;
        this.onMicLevel?.(smoothMic);

        if (this.listeningEnabled && !this.speaking) {
          const VOICE_START_THRESH = 0.1;
          const VOICE_CONT_THRESH = 0.065;

          if (!this.recActive) {
            if (smoothMic >= VOICE_START_THRESH) {
              this.speechStartedAt = now;
              this.lastVoiceAt = now;
              this.startUtteranceRecorder();
            } else if (
              !this.idleNudgeFired &&
              this.listenStartedAt > 0 &&
              now - this.listenStartedAt > 11_000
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
            // Ultra-snappy 350ms silence cutoff (after >= 220ms speech) for brisk conversational pace!
            if ((spokeMs >= 220 && silentMs >= 350) || spokeMs >= 5500) {
              if (this.recorder && this.recorder.state === 'recording') {
                this.listeningEnabled = false;
                try {
                  this.recorder.requestData();
                } catch {}
                try {
                  this.recorder.stop();
                } catch {
                  this.recActive = false;
                  this.beginListening();
                }
              } else {
                // Guard against stale recActive state
                this.recActive = false;
                this.recorder = null;
                this.beginListening();
              }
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
