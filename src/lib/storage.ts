import type {
  AppSettings,
  CustomDeck,
  DailyStamp,
  MemoryRecord,
  PracticeLog,
  RpgProfile,
  TeacherSession,
} from '../types';
import { mergeServerRpgProfile } from './rpgStorage';

const KEYS = {
  settings: 'seedbox_settings_v1',
  memory: 'seedbox_memory_v1',
  stamps: 'seedbox_stamps_v1',
  logs: 'seedbox_logs_v1',
  teacher: 'seedbox_teacher_sessions_v1',
  customDecks: 'seedbox_custom_decks_v1',
};

const DEFAULT_SETTINGS: AppSettings = {
  grade: 'K2',
  roundSize: 5,
  soundEnabled: true,
  speechSpeed: 0.8,
  calmBreakAfterRounds: 3,
};

function readJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function writeJson<T>(key: string, val: T) {
  try {
    localStorage.setItem(key, JSON.stringify(val));
  } catch {
    // ignore storage quota
  }
}

export function todayIsoDate(): string {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function loadSettings(): AppSettings {
  return { ...DEFAULT_SETTINGS, ...readJson<Partial<AppSettings>>(KEYS.settings, {}) };
}

export function saveSettings(next: AppSettings) {
  writeJson(KEYS.settings, next);
}

export function loadMemoryMap(): Record<string, MemoryRecord> {
  return readJson<Record<string, MemoryRecord>>(KEYS.memory, {});
}

export function loadStamps(): DailyStamp[] {
  return readJson<DailyStamp[]>(KEYS.stamps, []);
}

export function loadLogs(): PracticeLog[] {
  return readJson<PracticeLog[]>(KEYS.logs, []);
}

export function loadTeacherSessions(): TeacherSession[] {
  return readJson<TeacherSession[]>(KEYS.teacher, []);
}

export function loadCustomDecks(): CustomDeck[] {
  return readJson<CustomDeck[]>(KEYS.customDecks, []);
}

/**
 * Record an attempt into Leitner 3-box spaced repetition + practice log,
 * persisting locally first and syncing quietly to Cloudflare D1 in background.
 */
export function recordPracticeAttempt(params: {
  mode: string;
  deckId: string;
  deckTitle: string;
  domain: MemoryRecord['domain'];
  itemKey: string;
  itemLabel: string;
  meaning?: string;
  correct: boolean;
}) {
  const now = new Date();
  const nowIso = now.toISOString();

  // 1. Update Leitner Box (1 = review soon, 2 = 2 days, 3 = 7 days)
  const mem = loadMemoryMap();
  const prev = mem[params.itemKey];
  const prevBox: 1 | 2 | 3 = prev?.box ?? 1;
  const nextBox: 1 | 2 | 3 = params.correct ? (prevBox === 1 ? 2 : 3) : 1;
  const dueDays = nextBox === 1 ? 0 : nextBox === 2 ? 2 : 7;
  const nextDue = new Date(now.getTime() + dueDays * 86400_000).toISOString();

  const updated: MemoryRecord = {
    itemKey: params.itemKey,
    domain: params.domain,
    label: params.itemLabel,
    meaning: params.meaning ?? prev?.meaning ?? '',
    box: nextBox,
    seenCount: (prev?.seenCount ?? 0) + 1,
    correctCount: (prev?.correctCount ?? 0) + (params.correct ? 1 : 0),
    lastSeen: nowIso,
    nextDue,
  };
  mem[params.itemKey] = updated;
  writeJson(KEYS.memory, mem);

  // 2. Append log
  const log: PracticeLog = {
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    mode: params.mode,
    deckId: params.deckId,
    deckTitle: params.deckTitle,
    itemKey: params.itemKey,
    itemLabel: params.itemLabel,
    correct: params.correct,
    createdAt: nowIso,
  };
  const logs = [log, ...loadLogs()].slice(0, 400);
  writeJson(KEYS.logs, logs);

  // 3. Quiet background sync to D1 (never blocks or shows 401 errors)
  fetch('/api/progress', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ log, memory: updated }),
  }).catch(() => {});

  return updated;
}

export function awardRoundStamp(mode: string, deckTitle: string, stampIcon: string): DailyStamp {
  const stamp: DailyStamp = {
    id: `st-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    stampDate: todayIsoDate(),
    mode,
    deckTitle,
    stampIcon,
    createdAt: new Date().toISOString(),
  };
  const all = [stamp, ...loadStamps()].slice(0, 200);
  writeJson(KEYS.stamps, all);

  fetch('/api/stamps', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(stamp),
  }).catch(() => {});

  return stamp;
}

export function saveTeacherSession(session: TeacherSession) {
  const existing = loadTeacherSessions().filter((s) => s.id !== session.id);
  const next = [session, ...existing].slice(0, 30);
  writeJson(KEYS.teacher, next);

  fetch('/api/teacher/sessions', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(session),
  }).catch(() => {});

  return next;
}

export function deleteTeacherSession(id: string) {
  const next = loadTeacherSessions().filter((s) => s.id !== id);
  writeJson(KEYS.teacher, next);
  fetch(`/api/teacher/sessions/${encodeURIComponent(id)}`, { method: 'DELETE' }).catch(() => {});
  return next;
}

export function saveCustomDeck(deck: CustomDeck) {
  const existing = loadCustomDecks().filter((d) => d.id !== deck.id);
  const next = [deck, ...existing];
  writeJson(KEYS.customDecks, next);
  fetch('/api/custom-decks', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(deck),
  }).catch(() => {});
  return next;
}

export async function hydrateFromServer() {
  try {
    const res = await fetch('/api/state');
    if (!res.ok) return;
    const data = (await res.json()) as {
      memory?: MemoryRecord[];
      stamps?: DailyStamp[];
      logs?: PracticeLog[];
      teacherSessions?: TeacherSession[];
      customDecks?: CustomDeck[];
      rpgProfile?: Partial<RpgProfile> | null;
    };
    if (data.rpgProfile) {
      mergeServerRpgProfile(data.rpgProfile);
    }
    if (Array.isArray(data.memory) && data.memory.length > 0) {
      const local = loadMemoryMap();
      for (const m of data.memory) {
        const cur = local[m.itemKey];
        if (!cur || m.lastSeen > cur.lastSeen) local[m.itemKey] = m;
      }
      writeJson(KEYS.memory, local);
    }
    if (Array.isArray(data.stamps) && data.stamps.length > 0) {
      const local = loadStamps();
      const map = new Map(local.map((s) => [s.id, s]));
      for (const s of data.stamps) map.set(s.id, s);
      writeJson(
        KEYS.stamps,
        [...map.values()].sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, 200)
      );
    }
    if (Array.isArray(data.teacherSessions) && data.teacherSessions.length > 0) {
      const local = loadTeacherSessions();
      const map = new Map(local.map((s) => [s.id, s]));
      for (const s of data.teacherSessions) map.set(s.id, s);
      writeJson(
        KEYS.teacher,
        [...map.values()].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)).slice(0, 30)
      );
    }
    if (Array.isArray(data.customDecks) && data.customDecks.length > 0) {
      const local = loadCustomDecks();
      const map = new Map(local.map((d) => [d.id, d]));
      for (const d of data.customDecks) map.set(d.id, d);
      writeJson(KEYS.customDecks, [...map.values()]);
    }
  } catch {
    // Offline-first: silently use localStorage
  }
}

/**
 * Leitner-aware round picker: puts Box 1 / due items first, fills remaining with unseen items,
 * then shuffles lightly so each 5-bead sprint feels fresh yet builds real long-term memory.
 */
export function pickAdaptiveItems<T>(
  items: T[],
  getKey: (it: T) => string,
  count: number,
  prioritizeReview = true
): T[] {
  const mem = loadMemoryMap();
  const nowIso = new Date().toISOString();

  const shuffle = <X,>(arr: X[]): X[] => {
    const a = [...arr];
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  };

  if (!prioritizeReview) {
    return shuffle(items).slice(0, Math.min(count, items.length));
  }

  const box1: T[] = [];
  const due: T[] = [];
  const fresh: T[] = [];
  const mastered: T[] = [];

  for (const it of items) {
    const r = mem[getKey(it)];
    if (!r) fresh.push(it);
    else if (r.box === 1) box1.push(it);
    else if (r.nextDue <= nowIso) due.push(it);
    else mastered.push(it);
  }

  const combined = [...shuffle(box1), ...shuffle(due), ...shuffle(fresh), ...shuffle(mastered)];
  return shuffle(combined.slice(0, Math.min(count, combined.length)));
}
