export type Grade = 'K2' | 'K1';

export interface CurriculumItem {
  word: string;
  jyut?: string;
  meaning?: string;
  explain?: string;
  example?: string;
  group?: string;
  icon?: string;
  swatch?: string;
  photo?: string;
  beginning?: string;
  lessons?: string[];
  soundGroup?: string;
  paths?: string[];
  audioKey?: string;
  explainAudioKey?: string;
  meaningAudioKey?: string;
}

export interface ConversationPrompt {
  question: string;
  questionAudioKey?: string;
  sample?: string;
  sampleAudioKey?: string;
  hintZh?: string;
}

export interface MathConfig {
  countMax?: number;
  direction?: 'forward' | 'backward' | 'both';
  bond?: number;
  bonds?: number[];
  concepts?: string[];
  description?: string;
  schoolPlan?: boolean;
  height?: boolean;
  type?: string;
  maxNumber?: number;
  examples?: unknown[];
}

export interface CourseDeck {
  id: string;
  grade: Grade;
  source: 'school' | 'tutoring';
  subject: 'chinese' | 'english' | 'math';
  kind: 'reading' | 'writing' | 'phonics' | 'math';
  title: string;
  week?: number | null;
  topic: string;
  topicEn?: string | null;
  dates?: string;
  items: CurriculumItem[];
  math?: MathConfig | null;
  conversations?: ConversationPrompt[];
}

export interface CambridgeWord {
  id: string;
  word: string;
  meaningZh: string;
  exampleEn: string;
  icon: string;
  level: 'starters' | 'movers';
  spellable: boolean;
  audioKey: string;
  exampleAudioKey: string;
  zhAudioKey: string;
}

export interface CambridgeDeck {
  id: string;
  level: 'starters' | 'movers';
  titleEn: string;
  titleZh: string;
  icon: string;
  items: CambridgeWord[];
}

export interface P1SpeakingPrompt {
  id: string;
  topicZh: string;
  icon: string;
  questionEn: string;
  sampleEn: string;
  tipZh: string;
  questionAudioKey: string;
  sampleAudioKey: string;
  tipAudioKey: string;
}

export interface P1ChineseDeck {
  id: string;
  title: string;
  subtitle: string;
  icon: string;
  items: {
    word: string;
    explain: string;
    icon: string;
    audioKey: string;
    explainAudioKey: string;
  }[];
}

export interface MemoryRecord {
  itemKey: string;
  domain: 'chinese' | 'cambridge' | 'phonics' | 'english';
  label: string;
  meaning?: string;
  box: 1 | 2 | 3;
  seenCount: number;
  correctCount: number;
  lastSeen: string;
  nextDue: string;
}

export interface DailyStamp {
  id: string;
  stampDate: string;
  mode: string;
  deckTitle: string;
  stampIcon: string;
  createdAt: string;
}

export interface PracticeLog {
  id: string;
  mode: string;
  deckId: string;
  deckTitle: string;
  itemKey: string;
  itemLabel: string;
  correct: boolean;
  createdAt: string;
}

export interface TeacherStudent {
  id: string;
  name: string;
  avatar: string;
  stars: number;
  tries: number;
}

export interface TeacherSession {
  id: string;
  title: string;
  deckId: string;
  students: TeacherStudent[];
  createdAt: string;
  updatedAt: string;
}

export interface CustomDeck {
  id: string;
  grade: Grade;
  subject: 'chinese' | 'english';
  title: string;
  items: { word: string; meaning?: string }[];
  createdAt: string;
}

export interface AppSettings {
  grade: Grade;
  roundSize: 5 | 8 | 10;
  soundEnabled: boolean;
  speechSpeed: 0.85 | 1.0;
  calmBreakAfterRounds: number;
}
