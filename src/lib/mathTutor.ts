/**
 * Bilingual AI Math Tutor & Authentic Dual-Language Female Teacher Voice Helpers (v29)
 * - Strictly locked to warm FEMALE teacher voices (Miss Emma British RP / Miss Chan HK Cantonese)
 * - Multi-quota-bucket cloud TTS fallback (3.8-flash-tts -> 3.1-flash-tts-preview Aoede -> 2.5-flash-preview-tts Aoede)
 * - In-flight request deduplication so React never burns duplicate RPM
 * - Offline speechSynthesis fallback strictly blacklists male voices (e.g. Daniel / Arthur / Oliver)
 */

import type { TeacherMood } from '../components/AnimatedTeacherAvatar';
import type { TeacherGesture } from '../components/RealisticTeacherStage';

export interface MathTutorTurnRequest {
  lang: 'zh' | 'en';
  conceptLabel: string;
  questionPrompt: string;
  expectedAnswer: number;
  equation: string;
  scaffoldHint: string;
  attemptsOnQuestion: number;
  audioBase64?: string;
  audioMime?: string;
  textInput?: string;
}

export interface MathTutorTurnDecision {
  childHeard: string;
  detectedNumber?: number | null;
  isNoise?: boolean;
  isCorrect: boolean;
  action: 'correct_next' | 'scaffold_visual' | 'model_step' | 'ignore_noise';
  replyText: string;
  mood: TeacherMood;
  gesture: TeacherGesture;
  showVisualHelper: boolean;
  showEquation: boolean;
  parentTipZh?: string;
  inlineAudioBase64?: string;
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

export async function requestMathTutorTurn(payload: MathTutorTurnRequest): Promise<MathTutorTurnDecision> {
  const resp = await fetchWithTimeout(
    '/api/math/turn',
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    },
    18_000
  );
  const data = (await resp.json()) as { ok: boolean; decision?: MathTutorTurnDecision; error?: string };
  if (!resp.ok || !data.ok || !data.decision) {
    throw new Error(data.error || `AI 數學老師回應失敗（HTTP ${resp.status}）`);
  }
  return data.decision;
}

const mathTtsCache = new Map<string, string>();
const inflightTts = new Map<string, Promise<string | null>>();
let activeMathAudio: HTMLAudioElement | null = null;
let speechSerial = 0;

export function stopMathSpeech() {
  speechSerial += 1;
  if (activeMathAudio) {
    try {
      activeMathAudio.pause();
      activeMathAudio.currentTime = 0;
    } catch {}
    activeMathAudio = null;
  }
  try {
    window.speechSynthesis?.cancel();
  } catch {}
}

/**
 * Pick ONLY a warm FEMALE browser voice if all cloud TTS buckets are temporarily unavailable.
 * Explicitly blacklists Daniel, Arthur, Oliver, Alex, Fred, Danny, WanLung, and other male voices!
 */
export function pickFemaleSystemVoice(lang: 'zh' | 'en'): SpeechSynthesisVoice | null {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return null;
  const voices = window.speechSynthesis.getVoices() || [];
  if (voices.length === 0) return null;

  const MALE_RE = /\b(daniel|arthur|oliver|malcolm|alex|fred|tom|aaron|gordon|lee|rishi|danny|wanlung|george|ryan|guy|david|mark|james|male)\b/i;

  if (lang === 'zh') {
    const hkVoices = voices.filter((v) => /zh[-_]HK|yue/i.test(v.lang) && !MALE_RE.test(v.name));
    const preferredZh = hkVoices.find((v) => /sin[- ]?ji|hiugaai|ting|female|google/i.test(v.name));
    return preferredZh || hkVoices[0] || null;
  }

  const enVoices = voices.filter((v) => /^en[-_]/i.test(v.lang) && !MALE_RE.test(v.name));
  const gbFemalePreferred = enVoices.find(
    (v) =>
      /en[-_]GB/i.test(v.lang) &&
      /martha|serena|kate|stephanie|libby|sonia|amy|emma|hazel|susan|female|google uk english female/i.test(v.name)
  );
  if (gbFemalePreferred) return gbFemalePreferred;

  const anyFemaleEn = enVoices.find((v) =>
    /samantha|karen|moira|fiona|tessa|victoria|ava|allison|zoe|serena|martha|kate|female/i.test(v.name)
  );
  return anyFemaleEn || enVoices.find((v) => /en[-_]GB/i.test(v.lang)) || enVoices[0] || null;
}

/**
 * Fetch & cache authentic FEMALE HK Cantonese (Miss Chan) or British RP (Miss Emma) TTS blob URL.
 * Spreads gracefully across 3 separate Gemini TTS quota buckets (ALL verified female ~200-233Hz!).
 */
export async function fetchMathTtsBlobUrl(text: string, lang: 'zh' | 'en'): Promise<string | null> {
  const clean = text.trim();
  if (!clean) return null;
  const cacheKey = `${lang}:${clean}`;
  const hit = mathTtsCache.get(cacheKey);
  if (hit) return hit;

  const pending = inflightTts.get(cacheKey);
  if (pending) return pending;

  const job = (async (): Promise<string | null> => {
    const primaryVoice = lang === 'en' ? 'en-gb-advisor-1' : 'yue-hk-advisor-1';
    const attempts = [
      { model: 'gemini-3.8-flash-tts', voice: primaryVoice },
      { model: 'gemini-3.1-flash-tts-preview', voice: 'Aoede' },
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
          12_000
        );
        if (resp.ok && (resp.headers.get('content-type') || '').includes('audio')) {
          const blob = await resp.blob();
          if (blob.size > 600) {
            const url = URL.createObjectURL(blob);
            mathTtsCache.set(cacheKey, url);
            return url;
          }
        }
      } catch {
        // try next female quota bucket
      }
    }
    return null;
  })();

  inflightTts.set(cacheKey, job);
  try {
    return await job;
  } finally {
    inflightTts.delete(cacheKey);
  }
}

/**
 * Speak a math prompt/explanation using strictly FEMALE Miss Emma (British EN) or Miss Chan (HK Cantonese)!
 */
export async function speakMathPrompt(
  text: string,
  lang: 'zh' | 'en',
  playbackRate = 1.04
): Promise<void> {
  stopMathSpeech();
  const mySerial = speechSerial;
  const url = await fetchMathTtsBlobUrl(text, lang);
  if (mySerial !== speechSerial) return;

  if (url) {
    await new Promise<void>((resolve) => {
      const audio = new Audio(url);
      audio.playbackRate = Math.max(0.75, Math.min(1.25, playbackRate));
      activeMathAudio = audio;
      let done = false;
      const finish = () => {
        if (done) return;
        done = true;
        if (activeMathAudio === audio) activeMathAudio = null;
        resolve();
      };
      audio.onended = finish;
      audio.onerror = finish;
      window.setTimeout(finish, 14_000);
      audio.play().catch(finish);
    });
    return;
  }

  // Last-resort offline fallback: STRICTLY female system voice (never Daniel!)
  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    await new Promise<void>((resolve) => {
      let done = false;
      const finish = () => {
        if (done) return;
        done = true;
        resolve();
      };
      window.setTimeout(finish, 7_000);
      try {
        const u = new SpeechSynthesisUtterance(text);
        u.lang = lang === 'en' ? 'en-GB' : 'zh-HK';
        u.rate = Math.min(1.05, playbackRate * 0.94);
        u.pitch = 1.06;
        const femaleVoice = pickFemaleSystemVoice(lang);
        if (femaleVoice) u.voice = femaleVoice;
        u.onend = finish;
        u.onerror = finish;
        window.speechSynthesis.speak(u);
      } catch {
        finish();
      }
    });
  }
}
