/**
 * Bilingual AI Math Tutor & Authentic Dual-Language Speech Helpers (v26)
 * - Cantonese (Miss Chan · yue-hk-advisor-1) & British English (Miss Emma · en-gb-advisor-1)
 * - Calls /api/math/turn (Gemini 4 Hydrogen strict numeric grading + Socratic scaffolding + inline TTS)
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
let activeMathAudio: HTMLAudioElement | null = null;

export function stopMathSpeech() {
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
 * Fetch & cache authentic HK Cantonese (Miss Chan) or British RP (Miss Emma) TTS blob URL.
 */
export async function fetchMathTtsBlobUrl(text: string, lang: 'zh' | 'en'): Promise<string | null> {
  const clean = text.trim();
  if (!clean) return null;
  const cacheKey = `${lang}:${clean}`;
  const hit = mathTtsCache.get(cacheKey);
  if (hit) return hit;

  const voice = lang === 'en' ? 'en-gb-advisor-1' : 'yue-hk-advisor-1';
  const models = ['gemini-3.8-flash-lite-tts', 'gemini-3.8-flash-tts'];
  for (const model of models) {
    try {
      const resp = await fetchWithTimeout(
        '/api/tutor/tts',
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ text: clean, voice, model }),
        },
        10_000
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
      // try fallback model
    }
  }
  return null;
}

/**
 * Speak a math prompt/term using authentic Cantonese (Miss Chan) or British English (Miss Emma) voice!
 */
export async function speakMathPrompt(
  text: string,
  lang: 'zh' | 'en',
  playbackRate = 1.04
): Promise<void> {
  stopMathSpeech();
  const url = await fetchMathTtsBlobUrl(text, lang);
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

  // Graceful browser fallback only if offline
  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    try {
      const u = new SpeechSynthesisUtterance(text);
      u.lang = lang === 'en' ? 'en-GB' : 'zh-HK';
      u.rate = playbackRate;
      window.speechSynthesis.speak(u);
    } catch {}
  }
}
