import systemAudioRaw from '../data/systemAudio.json';

const systemAudio = systemAudioRaw as Record<string, string>;

let currentAudio: HTMLAudioElement | null = null;
let audioCtx: AudioContext | null = null;
let soundEnabled = true;
let speechSpeed = 0.8;
let activeSerial = 0;

type SpeedListener = (speed: number) => void;
const speedListeners = new Set<SpeedListener>();

function getAudioCtx(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  if (!audioCtx) {
    const Ctx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (Ctx) audioCtx = new Ctx();
  }
  if (audioCtx && audioCtx.state === 'suspended') {
    audioCtx.resume().catch(() => {});
  }
  return audioCtx;
}

export function configureAudio(opts: { soundEnabled?: boolean; speechSpeed?: number }) {
  if (typeof opts.soundEnabled === 'boolean') soundEnabled = opts.soundEnabled;
  if (typeof opts.speechSpeed === 'number') {
    speechSpeed = opts.speechSpeed;
    speedListeners.forEach((fn) => fn(speechSpeed));
  }
}

export function getSpeechSpeed(): number {
  return speechSpeed;
}

export function setLiveSpeechSpeed(next: 0.65 | 0.8 | 1.0 | 1.15) {
  speechSpeed = next;
  speedListeners.forEach((fn) => fn(next));
  try {
    const raw = localStorage.getItem('seedbox_settings_v1');
    const parsed = raw ? JSON.parse(raw) : {};
    localStorage.setItem('seedbox_settings_v1', JSON.stringify({ ...parsed, speechSpeed: next }));
  } catch {
    // ignore
  }
}

export function subscribeSpeechSpeed(fn: SpeedListener): () => void {
  speedListeners.add(fn);
  return () => speedListeners.delete(fn);
}

export function stopVoice() {
  activeSerial++;
  if (currentAudio) {
    currentAudio.pause();
    currentAudio.currentTime = 0;
    currentAudio = null;
  }
  if (typeof window !== 'undefined' && window.speechSynthesis) {
    window.speechSynthesis.cancel();
  }
}

export function getAudioUrl(key: string): string {
  if (!key) return '';
  const isLocal =
    typeof window !== 'undefined' &&
    (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1');
  return isLocal ? `/audio/${key}` : `/api/audio/${key}`;
}

export function preloadAudioKeys(keys: (string | undefined)[]) {
  if (typeof window === 'undefined') return;
  for (const k of keys) {
    if (!k) continue;
    const el = new Audio();
    el.preload = 'auto';
    el.src = getAudioUrl(k);
  }
}

/**
 * Play real Neural Cantonese / British English MP3 with natural pitch-preserved speed control.
 * Returns a Promise that resolves ONLY when audio actually finishes playing (or is cancelled).
 */
export function playVoiceKey(
  key?: string,
  fallback?: { text: string; lang: 'yue' | 'en' },
  onEnd?: () => void
): Promise<boolean> {
  if (!soundEnabled) {
    onEnd?.();
    return Promise.resolve(false);
  }
  stopVoice();
  const serial = activeSerial;

  if (!key) {
    if (fallback?.text) {
      return playFallbackSpeech(fallback.text, fallback.lang, serial, onEnd);
    }
    onEnd?.();
    return Promise.resolve(false);
  }

  return new Promise((resolve) => {
    const audio = new Audio(getAudioUrl(key));
    audio.playbackRate = speechSpeed;
    // Preserve natural warm human voice pitch on iOS Safari & Chrome when slowed down
    const pitched = audio as HTMLAudioElement & {
      preservesPitch?: boolean;
      webkitPreservesPitch?: boolean;
    };
    pitched.preservesPitch = true;
    pitched.webkitPreservesPitch = true;

    currentAudio = audio;
    let settled = false;
    const finish = (completedNaturally: boolean) => {
      if (settled) return;
      settled = true;
      if (currentAudio === audio) currentAudio = null;
      if (serial === activeSerial) onEnd?.();
      resolve(completedNaturally && serial === activeSerial);
    };
    audio.onended = () => finish(true);
    audio.onpause = () => {
      if (serial !== activeSerial) finish(false);
    };
    audio.onerror = () => {
      if (settled) return;
      settled = true;
      if (currentAudio === audio) currentAudio = null;
      if (fallback?.text && serial === activeSerial) {
        playFallbackSpeech(fallback.text, fallback.lang, serial, onEnd).then(resolve);
      } else {
        if (serial === activeSerial) onEnd?.();
        resolve(false);
      }
    };
    audio.play().catch(() => finish(false));
  });
}

function playFallbackSpeech(
  text: string,
  lang: 'yue' | 'en',
  serial: number,
  onEnd?: () => void
): Promise<boolean> {
  return new Promise((resolve) => {
    if (typeof window === 'undefined' || !window.speechSynthesis) {
      onEnd?.();
      resolve(false);
      return;
    }
    const u = new SpeechSynthesisUtterance(text);
    const voices = window.speechSynthesis.getVoices();
    const picked =
      lang === 'yue'
        ? voices.find((v) => /yue|zh[-_]HK/i.test(v.lang))
        : voices.find((v) => /en[-_]GB/i.test(v.lang)) || voices.find((v) => /^en/i.test(v.lang));
    if (picked) u.voice = picked;
    u.lang = lang === 'yue' ? 'zh-HK' : 'en-GB';
    u.rate = Math.max(0.55, speechSpeed * 0.9);
    u.onend = () => {
      if (serial === activeSerial) onEnd?.();
      resolve(serial === activeSerial);
    };
    u.onerror = () => {
      if (serial === activeSerial) onEnd?.();
      resolve(false);
    };
    window.speechSynthesis.speak(u);
  });
}

export function playSystemPrompt(name: string, onEnd?: () => void): Promise<boolean> {
  const key = systemAudio[name];
  return playVoiceKey(key, undefined, onEnd);
}

export function playRandomPraise(lang: 'yue' | 'en' = 'yue') {
  const pool =
    lang === 'en' ? ['en_praise_1', 'en_praise_2'] : ['praise_1', 'praise_2', 'praise_3', 'praise_4'];
  const pick = pool[Math.floor(Math.random() * pool.length)];
  return playSystemPrompt(pick);
}

export function playGentleRetry(lang: 'yue' | 'en' = 'yue') {
  const pick = lang === 'en' ? 'en_retry' : Math.random() < 0.5 ? 'retry_1' : 'retry_2';
  return playSystemPrompt(pick);
}

export function playCantoneseNumber(n: number) {
  if (n >= 1 && n <= 30) {
    return playSystemPrompt(`num_${n}`);
  }
  return Promise.resolve(false);
}

export function playLetterSound(ch: string) {
  const lower = ch.toLowerCase();
  if (/^[a-z]$/.test(lower)) {
    return playSystemPrompt(`letter_${lower}`);
  }
  return Promise.resolve(false);
}

/* ===========================
   Montessori Wooden Acoustic SFX
   =========================== */
export function playWoodTap() {
  if (!soundEnabled) return;
  const ctx = getAudioCtx();
  if (!ctx) return;
  const now = ctx.currentTime;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = 'triangle';
  osc.frequency.setValueAtTime(520, now);
  osc.frequency.exponentialRampToValueAtTime(240, now + 0.045);
  gain.gain.setValueAtTime(0.14, now);
  gain.gain.exponentialRampToValueAtTime(0.001, now + 0.05);
  osc.connect(gain).connect(ctx.destination);
  osc.start(now);
  osc.stop(now + 0.055);
}

export function playBeadSlide() {
  if (!soundEnabled) return;
  const ctx = getAudioCtx();
  if (!ctx) return;
  const now = ctx.currentTime;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = 'sine';
  osc.frequency.setValueAtTime(640, now);
  osc.frequency.exponentialRampToValueAtTime(420, now + 0.07);
  gain.gain.setValueAtTime(0.16, now);
  gain.gain.exponentialRampToValueAtTime(0.001, now + 0.08);
  osc.connect(gain).connect(ctx.destination);
  osc.start(now);
  osc.stop(now + 0.085);
}

export function playChimeGood() {
  if (!soundEnabled) return;
  const ctx = getAudioCtx();
  if (!ctx) return;
  const now = ctx.currentTime;
  [523.25, 659.25, 783.99].forEach((freq, idx) => {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    const t = now + idx * 0.085;
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, t);
    gain.gain.setValueAtTime(0.001, t);
    gain.gain.linearRampToValueAtTime(0.16, t + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.28);
    osc.connect(gain).connect(ctx.destination);
    osc.start(t);
    osc.stop(t + 0.3);
  });
}

export function playSoftThud() {
  if (!soundEnabled) return;
  const ctx = getAudioCtx();
  if (!ctx) return;
  const now = ctx.currentTime;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = 'sine';
  osc.frequency.setValueAtTime(220, now);
  osc.frequency.exponentialRampToValueAtTime(150, now + 0.14);
  gain.gain.setValueAtTime(0.12, now);
  gain.gain.exponentialRampToValueAtTime(0.001, now + 0.15);
  osc.connect(gain).connect(ctx.destination);
  osc.start(now);
  osc.stop(now + 0.16);
}

export function playStampThump() {
  if (!soundEnabled) return;
  const ctx = getAudioCtx();
  if (!ctx) return;
  const now = ctx.currentTime;
  [392, 523.25, 659.25, 1046.5].forEach((freq, idx) => {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    const t = now + idx * 0.09;
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(freq, t);
    gain.gain.setValueAtTime(0.001, t);
    gain.gain.linearRampToValueAtTime(0.15, t + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.42);
    osc.connect(gain).connect(ctx.destination);
    osc.start(t);
    osc.stop(t + 0.45);
  });
}
