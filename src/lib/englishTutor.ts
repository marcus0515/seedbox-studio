/**
 * Authentic British English & Synthetic Phonics Voice + AI Tutor Client Helpers
 * - Miss Emma 0ms preloaded British English presets (en-gb-advisor-1)
 * - 54 pure UK Synthetic Phonics phoneme MP3s (zero schwa, zero letter-name pollution)
 * - /api/tutor/en-turn (Gemini 4 Hydrogen strict phonics/word grading)
 * - /api/trinity/turn (Gemini 4 Hydrogen Trinity GESE Grade 1 examiner + inline British RP audio)
 */

import type { TeacherMood } from '../components/AnimatedTeacherAvatar';
import type { TeacherGesture } from '../components/RealisticTeacherStage';
import { getAudioUrl } from './audio';

export type EnglishVoicePresetId =
  | 'start_1'
  | 'praise_1'
  | 'praise_2'
  | 'praise_3'
  | 'praise_4'
  | 'praise_last'
  | 'hint_sound_1'
  | 'blend_1'
  | 'hint_pic_1'
  | 'model_1'
  | 'repeat_1'
  | 'nudge_1'
  | 'skip_1'
  | 'retry_1'
  | 'finish_1'
  | 'trinity_mock_open'
  | 'trinity_greetings_open'
  | 'trinity_classroom_open'
  | 'trinity_body_open'
  | 'trinity_animals_open'
  | 'trinity_numbers_open'
  | 'trinity_colours_open'
  | 'trinity_clothes_open';

export const ENGLISH_VOICE_PRESETS: Record<EnglishVoicePresetId, { url: string; text: string }> = {
  start_1: {
    url: '/assets/teacher/voice_en/start_1.mp3',
    text: "Hello! I am Miss Emma. Let's read our English words together! You try first!",
  },
  praise_1: {
    url: '/assets/teacher/voice_en/praise_1.mp3',
    text: "Brilliant! Well done! Let's look at the next word.",
  },
  praise_2: {
    url: '/assets/teacher/voice_en/praise_2.mp3',
    text: 'Fantastic reading! You got it right! Next word!',
  },
  praise_3: {
    url: '/assets/teacher/voice_en/praise_3.mp3',
    text: "Wonderful! Very clear English! Let's try the next one.",
  },
  praise_4: {
    url: '/assets/teacher/voice_en/praise_4.mp3',
    text: 'Super job! That sounded lovely! Here comes the next word.',
  },
  praise_last: {
    url: '/assets/teacher/voice_en/praise_last.mp3',
    text: 'Amazing! You read every single word all by yourself! I am so proud of you!',
  },
  hint_sound_1: {
    url: '/assets/teacher/voice_en/hint_sound_1.mp3',
    text: 'Good try! Listen to the sounds first, then put them together!',
  },
  blend_1: {
    url: '/assets/teacher/voice_en/blend_1.mp3',
    text: 'Great sounding out! Take your time and blend the sounds together!',
  },
  hint_pic_1: {
    url: '/assets/teacher/voice_en/hint_pic_1.mp3',
    text: "Good try! Let's look at the picture and phonics sounds, then have another go!",
  },
  model_1: {
    url: '/assets/teacher/voice_en/model_1.mp3',
    text: 'No worries! Listen carefully and read after Miss Emma.',
  },
  repeat_1: {
    url: '/assets/teacher/voice_en/repeat_1.mp3',
    text: 'Lovely try! We will practise this word again in a moment.',
  },
  nudge_1: {
    url: '/assets/teacher/voice_en/nudge_1.mp3',
    text: 'Take your time! Have a little try reading the word out loud.',
  },
  skip_1: {
    url: '/assets/teacher/voice_en/skip_1.mp3',
    text: "That's alright! Let's save this one for later and try the next word.",
  },
  retry_1: {
    url: '/assets/teacher/voice_en/retry_1.mp3',
    text: "I didn't quite catch that! Could you say it a little louder for Miss Emma?",
  },
  finish_1: {
    url: '/assets/teacher/voice_en/finish_1.mp3',
    text: 'Well done! You finished the whole English lesson today!',
  },
  trinity_mock_open: {
    url: '/assets/teacher/voice_en/trinity_mock_open.mp3',
    text: 'Hello! Welcome! My name is Miss Emma. What is your name?',
  },
  trinity_greetings_open: {
    url: '/assets/teacher/voice_en/trinity_greetings_open.mp3',
    text: "Hello! Good morning! My name is Miss Emma. What's your name?",
  },
  trinity_classroom_open: {
    url: '/assets/teacher/voice_en/trinity_classroom_open.mp3',
    text: 'Hello! Look at our classroom table! Can you point to the book?',
  },
  trinity_body_open: {
    url: '/assets/teacher/voice_en/trinity_body_open.mp3',
    text: "Hello! Let's play a fun game! Can you touch your nose?",
  },
  trinity_animals_open: {
    url: '/assets/teacher/voice_en/trinity_animals_open.mp3',
    text: 'Hello! Look at all these lovely animals! Point to the dog, please!',
  },
  trinity_numbers_open: {
    url: '/assets/teacher/voice_en/trinity_numbers_open.mp3',
    text: "Hello! Let's count together! Look at the apples. How many apples can you see?",
  },
  trinity_colours_open: {
    url: '/assets/teacher/voice_en/trinity_colours_open.mp3',
    text: 'Hello! Look at these lovely colours! What colour is this red balloon?',
  },
  trinity_clothes_open: {
    url: '/assets/teacher/voice_en/trinity_clothes_open.mp3',
    text: 'Hello! Look at these clothes! Point to the shoes, please!',
  },
};

export const TRINITY_OPENING_PRESET_MAP: Record<string, EnglishVoicePresetId> = {
  'trinity-full-mock': 'trinity_mock_open',
  'trinity-greetings': 'trinity_greetings_open',
  'trinity-classroom': 'trinity_classroom_open',
  'trinity-body': 'trinity_body_open',
  'trinity-animals': 'trinity_animals_open',
  'trinity-numbers': 'trinity_numbers_open',
  'trinity-colours': 'trinity_colours_open',
  'trinity-clothes': 'trinity_clothes_open',
};

// Map alternate spellings to our 54 studio-verified British Synthetic Phonics pure phoneme MP3s
const PHONEME_FILE_ALIAS: Record<string, string> = {
  ay: 'ai',
  ea: 'ee',
  ow: 'ou',
  oy: 'oi',
  ew: 'ue',
  au: 'or',
  aw: 'or',
  ey: 'ee',
  ir: 'er',
  ur: 'er',
  ph: 'f',
  wh: 'w',
  kn: 'n',
  wr: 'r',
  tch: 'ch',
  dge: 'j',
  ll: 'l',
  ss: 's',
  ff: 'f',
  zz: 'z',
  tt: 't',
  pp: 'p',
  dd: 'd',
  bb: 'b',
  gg: 'g',
  mm: 'm',
  nn: 'n',
  rr: 'r',
  q: 'qu',
  ure: 'er',
  sion: 'tion',
};

export function getSyntheticPhonicsAudioUrl(soundKey: string): string {
  const clean = soundKey.toLowerCase().trim();
  const mapped = PHONEME_FILE_ALIAS[clean] || clean;
  return `/assets/phonics/${mapped}.mp3`;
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

export interface EnglishTutorDecision {
  childHeard: string;
  isNoise?: boolean;
  isSoundingOut?: boolean;
  isCorrect?: boolean;
  replyEnglish: string;
  action:
    | 'mark_mastered'
    | 'mark_needs_practice'
    | 'hint_phonics'
    | 'encourage_blend'
    | 'ignore_noise'
    | 'show_picture'
    | 'model_word'
    | 'keep_waiting'
    | 'finish_lesson';
  mood: TeacherMood;
  gesture: TeacherGesture;
  playWordAudio: boolean;
  teacherNote: string;
}

export interface EnglishTutorTurnRequest {
  currentWord: string;
  currentExplain?: string;
  phonicsChunks?: string[];
  hasPicture: boolean;
  attemptsOnWord: number;
  remainingCount: number;
  audioBase64?: string;
  audioMime?: string;
  textInput?: string;
}

export async function requestEnglishTutorTurn(payload: EnglishTutorTurnRequest): Promise<EnglishTutorDecision> {
  const resp = await fetchWithTimeout(
    '/api/tutor/en-turn',
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    },
    14_000
  );
  const data = (await resp.json()) as { ok: boolean; decision?: EnglishTutorDecision; error?: string };
  if (!resp.ok || !data.ok || !data.decision) {
    throw new Error(data.error || `Miss Emma 回應失敗（HTTP ${resp.status}）`);
  }
  return data.decision;
}

export interface TrinityTurnRequest {
  topicTitleEn: string;
  syllabusFocus: string;
  visualItems: {
    id: string;
    labelEn: string;
    matchKeywords?: string[];
    count?: number;
    pluralNote?: string;
  }[];
  activeCardId?: string;
  activeCardLabel?: string;
  activeQuestionType?: 'open' | 'factual';
  questionPlan?: string[];
  turnNumber: number;
  targetTurns: number;
  requireFullSentence?: boolean;
  expectedFullSentence?: string;
  history: { role: 'teacher' | 'child'; text: string }[];
  audioBase64?: string;
  audioMime?: string;
  tappedItemLabel?: string;
  textInput?: string;
}

export interface TrinityTurnDecision {
  childHeard: string;
  understood: boolean;
  factualCorrect?: boolean;
  needsFullSentence?: boolean;
  targetFullSentence?: string;
  nextQuestionType?: 'open' | 'factual';
  replyEnglish: string;
  mood: TeacherMood;
  gesture: TeacherGesture;
  highlightItemId?: string;
  skillsHit?: string[];
  parentTipZh?: string;
  examFinished?: boolean;
  parentSummaryZh?: string;
  inlineAudioBase64?: string;
}

export async function requestTrinityTurn(payload: TrinityTurnRequest): Promise<TrinityTurnDecision> {
  const resp = await fetchWithTimeout(
    '/api/trinity/turn',
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    },
    18_000
  );
  const data = (await resp.json()) as { ok: boolean; decision?: TrinityTurnDecision; error?: string };
  if (!resp.ok || !data.ok || !data.decision) {
    throw new Error(data.error || `Trinity 考官回應失敗（HTTP ${resp.status}）`);
  }
  return data.decision;
}

/**
 * Play authentic British English word audio (using existing studio MP3 if present, else R2-cached British TTS).
 * Supports playbackRate (0.75x slow / 1.0x normal) and guaranteed non-hanging timeout!
 */
const enAudioCache = new Map<string, string>();
let activeHtmlAudio: HTMLAudioElement | null = null;

export function stopEnglishHtmlAudio() {
  if (activeHtmlAudio) {
    try {
      activeHtmlAudio.pause();
      activeHtmlAudio.currentTime = 0;
    } catch {}
    activeHtmlAudio = null;
  }
}

export async function playUrlWithRate(url: string, playbackRate = 1.0): Promise<boolean> {
  stopEnglishHtmlAudio();
  return await new Promise<boolean>((resolve) => {
    let settled = false;
    const finish = (ok: boolean) => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      if (activeHtmlAudio === audio) activeHtmlAudio = null;
      resolve(ok);
    };
    const audio = new Audio(url);
    audio.playbackRate = Math.max(0.65, Math.min(1.25, playbackRate));
    activeHtmlAudio = audio;
    const timer = window.setTimeout(() => finish(false), 7500);
    audio.onended = () => finish(true);
    audio.onerror = () => finish(false);
    audio.play().catch(() => finish(false));
  });
}

export async function fetchBritishTtsBlobUrl(text: string): Promise<string | null> {
  const clean = text.trim();
  if (!clean) return null;
  const hit = enAudioCache.get(clean.toLowerCase());
  if (hit) return hit;

  const attempts = [
    { model: 'gemini-3.8-flash-tts', voice: 'en-gb-advisor-1' },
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
        11_000
      );
      if (!resp.ok) continue;
      const blob = await resp.blob();
      if (blob.size < 600) continue;
      const url = URL.createObjectURL(blob);
      enAudioCache.set(clean.toLowerCase(), url);
      return url;
    } catch {
      // try next female bucket
    }
  }
  return null;
}

export async function playBritishWord(
  word: string,
  opts?: { audioKey?: string; playbackRate?: number }
): Promise<void> {
  const rate = opts?.playbackRate ?? 1.0;
  // Prefer crisp British en-gb-advisor-1 TTS (R2-cached!) or verified studio MP3
  if (opts?.audioKey) {
    const ok = await playUrlWithRate(getAudioUrl(opts.audioKey), rate);
    if (ok) return;
  }
  const blobUrl = await fetchBritishTtsBlobUrl(word);
  if (blobUrl) {
    const ok = await playUrlWithRate(blobUrl, rate);
    if (ok) return;
  }
  // Safe British FEMALE Web Speech fallback (strictly blacklist Daniel / male voices!)
  if (typeof window !== 'undefined' && window.speechSynthesis) {
    await new Promise<void>((resolve) => {
      let done = false;
      const finish = () => {
        if (done) return;
        done = true;
        window.clearTimeout(timer);
        resolve();
      };
      const timer = window.setTimeout(finish, 4000);
      try {
        const u = new SpeechSynthesisUtterance(word);
        u.lang = 'en-GB';
        u.rate = rate * 0.92;
        u.pitch = 1.06;
        const voices = window.speechSynthesis.getVoices();
        const MALE_RE = /\b(daniel|arthur|oliver|malcolm|alex|fred|tom|aaron|gordon|lee|rishi|george|ryan|guy|david|mark|james|male)\b/i;
        const femaleEn = voices.filter((v) => /^en[-_]/i.test(v.lang) && !MALE_RE.test(v.name));
        const gbFemale =
          femaleEn.find(
            (v) =>
              /en[-_]GB/i.test(v.lang) &&
              /martha|serena|kate|stephanie|libby|sonia|amy|emma|hazel|susan|female|google uk english female/i.test(v.name)
          ) ||
          femaleEn.find((v) => /samantha|karen|moira|fiona|tessa|victoria|female/i.test(v.name)) ||
          femaleEn[0];
        if (gbFemale) u.voice = gbFemale;
        u.onend = finish;
        u.onerror = finish;
        window.speechSynthesis.speak(u);
      } catch {
        finish();
      }
    });
  }
}

/** Play a single pure UK Synthetic Phonics phoneme MP3 (e.g. /s/, /æ/, /sh/) */
export async function playPurePhoneme(soundKey: string, playbackRate = 1.0): Promise<void> {
  const url = getSyntheticPhonicsAudioUrl(soundKey);
  await playUrlWithRate(url, playbackRate);
}

/** Slowly blend each pure Synthetic Phonics phoneme one by one, then speak the whole word clearly! */
export async function playSyntheticBlendSequence(
  word: string,
  soundKeys: string[],
  opts?: {
    audioKey?: string;
    playbackRate?: number;
    onHighlightIndex?: (idx: number | null) => void;
    shouldAbort?: () => boolean;
  }
): Promise<void> {
  const rate = opts?.playbackRate ?? 0.9;
  const gapMs = rate < 0.85 ? 260 : 160;

  for (let i = 0; i < soundKeys.length; i++) {
    if (opts?.shouldAbort?.()) {
      opts?.onHighlightIndex?.(null);
      return;
    }
    opts?.onHighlightIndex?.(i);
    await playPurePhoneme(soundKeys[i], Math.min(1.0, rate + 0.08));
    await new Promise((r) => window.setTimeout(r, gapMs));
  }

  if (opts?.shouldAbort?.()) {
    opts?.onHighlightIndex?.(null);
    return;
  }
  opts?.onHighlightIndex?.(-1); // highlight whole blended word
  await new Promise((r) => window.setTimeout(r, 150));
  await playBritishWord(word, { audioKey: opts?.audioKey, playbackRate: rate });
  opts?.onHighlightIndex?.(null);
}
