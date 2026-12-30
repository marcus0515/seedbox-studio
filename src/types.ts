export type Grade = 'K2' | 'K1';

export interface PhonicsChunk {
  t: string;
  k: 'cons' | 'vowel' | 'digraph' | 'vowel_team' | 'magic_v' | 'magic_e' | 'space' | 'punct';
  sound?: string;
}

export interface CurriculumItem {
  word: string;
  jyut?: string;
  meaning?: string;
  explain?: string;
  example?: string;
  group?: string;
  swatch?: string;
  photo?: string | null;
  picUrl?: string | null;
  beginning?: string;
  lessons?: string[];
  soundGroup?: string;
  paths?: string[];
  chunks?: PhonicsChunk[];
  audioKey?: string;
  charAudioKeys?: string[];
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
  level: 'starters' | 'movers';
  photo?: string | null;
  picUrl?: string | null;
  swatch?: string;
  chunks: PhonicsChunk[];
  spellable: boolean;
  audioKey: string;
  zhAudioKey: string;
}

export interface CambridgeDeck {
  id: string;
  level: 'starters' | 'movers';
  titleEn: string;
  titleZh: string;
  items: CambridgeWord[];
}

export interface P1SpeakingPrompt {
  id: string;
  topicZh: string;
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
  items: {
    word: string;
    explain: string;
    picUrl?: string | null;
    swatch?: string;
    audioKey: string;
    charAudioKeys?: string[];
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
  speechSpeed: 0.65 | 0.8 | 1.0 | 1.15;
  calmBreakAfterRounds: number;
}

/* =====================================================================
   木籽冒險島 (Seedbox Island) RPG Game-Based Learning Types
   ===================================================================== */
export type IslandId = 'forest_zh' | 'sky_en' | 'blocks_math' | 'star_p1';

export type CompanionId =
  | 'fox'
  | 'bear'
  | 'bunny'
  | 'owl'
  | 'hedgehog'
  | 'squirrel'
  | 'deer'
  | 'dragon';

export type ToolId =
  | 'slingshot'
  | 'giant_pencil'
  | 'number_rod'
  | 'cantonese_horn'
  | 'phonics_fork'
  | 'ruler_sword'
  | 'star_lens'
  | 'abacus_shield'
  | 'leaf_wand'
  | 'rainbow_crown';

export interface CompanionDef {
  id: CompanionId;
  name: string;
  species: string;
  title: string;
  superName: string;
  superDesc: string;
  cost: number;
  unlockHint: string;
  accent: string;
  bg: string;
}

export interface ToolDef {
  id: ToolId;
  name: string;
  desc: string;
  cost: number;
  element: 'leaf' | 'sky' | 'wood' | 'star';
  accent: string;
}

export interface MonsterDef {
  id: string;
  islandId: IslandId;
  name: string;
  title: string;
  isBoss?: boolean;
  color: string;
  accent: string;
  shape: 'tanuki' | 'inkblob' | 'shroom' | 'cloud' | 'bat' | 'bubble' | 'gear' | 'scale' | 'trainling' | 'snowman' | 'heartling' | 'boss_dragon' | 'boss_eagle' | 'boss_golem' | 'boss_king';
  quote: string;
}

export interface BattleEvent {
  type: 'hit' | 'crit' | 'super' | 'dodge';
  damage?: number;
  seq: number;
}

export interface BattleStateProp {
  islandId: IslandId;
  monsterId?: string;
  deckId: string;
  combo: number;
  superCharge: number; // 0..3
  hintPaused: boolean;
  lastEvent: BattleEvent | null;
  rightCount: number;
}

export interface DailyQuestProgress {
  date: string;
  battlesWon: number;
  claimedSlots: number[]; // e.g., [1, 2, 3]
}

export interface RpgProfile {
  level: number;
  xp: number;
  coins: number;
  arcadeTickets: number;
  totalWins: number;
  streakDays: number;
  lastPlayDate: string;
  activeCompanionId: CompanionId;
  activeToolId: ToolId;
  unlockedCompanions: CompanionId[];
  unlockedTools: ToolId[];
  collectedMonsters: string[];
  clearedDecks: Record<string, { stars: number; bestScore: number; plays: number }>;
  dailyQuest: DailyQuestProgress;
  updatedAt: string;
}

export interface BattleRewardSummary {
  xpGained: number;
  coinsGained: number;
  ticketGained: number;
  leveledUp: boolean;
  newLevel: number;
  starsEarned: number;
  monster: MonsterDef;
  isNewMonster: boolean;
  unlockedCompanion?: CompanionDef | null;
  unlockedTool?: ToolDef | null;
}

