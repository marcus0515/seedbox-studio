import {
  COMPANIONS,
  getMonsterById,
  TOOLS,
} from '../data/rpgCatalog';
import type {
  BattleRewardSummary,
  CompanionDef,
  CompanionId,
  IslandId,
  RpgProfile,
  ToolDef,
  ToolId,
} from '../types';
import { todayIsoDate } from './storage';

const RPG_KEY = 'seedbox_rpg_v1';

const DEFAULT_PROFILE: RpgProfile = {
  level: 1,
  xp: 0,
  coins: 20,
  arcadeTickets: 2,
  totalWins: 0,
  streakDays: 0,
  lastPlayDate: '',
  activeCompanionId: 'fox',
  activeToolId: 'slingshot',
  unlockedCompanions: ['fox'],
  unlockedTools: ['slingshot'],
  collectedMonsters: [],
  clearedDecks: {},
  dailyQuest: {
    date: '',
    battlesWon: 0,
    claimedSlots: [],
  },
  updatedAt: '',
};

/** Gentle kid-friendly XP curve: Level 1 -> 2 happens on the VERY FIRST WIN (instant dopamine hook!) */
export function xpNeededForLevel(level: number): number {
  if (level <= 1) return 40;
  if (level === 2) return 70;
  return 70 + (level - 2) * 35;
}

function normalizeProfile(raw: Partial<RpgProfile> | null | undefined): RpgProfile {
  const today = todayIsoDate();
  const base: RpgProfile = {
    ...DEFAULT_PROFILE,
    ...(raw ?? {}),
    unlockedCompanions:
      Array.isArray(raw?.unlockedCompanions) && raw!.unlockedCompanions.length > 0
        ? (raw!.unlockedCompanions as CompanionId[])
        : ['fox'],
    unlockedTools:
      Array.isArray(raw?.unlockedTools) && raw!.unlockedTools.length > 0
        ? (raw!.unlockedTools as ToolId[])
        : ['slingshot'],
    collectedMonsters: Array.isArray(raw?.collectedMonsters) ? raw!.collectedMonsters : [],
    clearedDecks: raw?.clearedDecks && typeof raw.clearedDecks === 'object' ? raw.clearedDecks : {},
    dailyQuest:
      raw?.dailyQuest && raw.dailyQuest.date === today
        ? raw.dailyQuest
        : { date: today, battlesWon: 0, claimedSlots: [] },
  };
  return base;
}

export function loadRpgProfile(): RpgProfile {
  try {
    const raw = localStorage.getItem(RPG_KEY);
    if (!raw) return normalizeProfile(null);
    return normalizeProfile(JSON.parse(raw) as Partial<RpgProfile>);
  } catch {
    return normalizeProfile(null);
  }
}

export function saveRpgProfile(profile: RpgProfile): RpgProfile {
  const next: RpgProfile = { ...profile, updatedAt: new Date().toISOString() };
  try {
    localStorage.setItem(RPG_KEY, JSON.stringify(next));
  } catch {
    // ignore quota
  }
  fetch('/api/rpg', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(next),
  }).catch(() => {});
  return next;
}

export function mergeServerRpgProfile(server: Partial<RpgProfile> | null | undefined): RpgProfile {
  const local = loadRpgProfile();
  if (!server) return local;
  const parsed = normalizeProfile(server);
  if (!local.updatedAt || (parsed.updatedAt && parsed.updatedAt > local.updatedAt)) {
    try {
      localStorage.setItem(RPG_KEY, JSON.stringify(parsed));
    } catch {
      // ignore
    }
    return parsed;
  }
  return local;
}

export function awardBattleReward(params: {
  islandId: IslandId;
  deckId: string;
  monsterId: string;
  rightCount: number;
  totalCount: number;
  maxCombo: number;
}): { profile: RpgProfile; summary: BattleRewardSummary } {
  const cur = loadRpgProfile();
  const today = todayIsoDate();
  const monster = getMonsterById(params.monsterId);

  const ratio = params.totalCount > 0 ? params.rightCount / params.totalCount : 1;
  const starsEarned = ratio >= 0.9 ? 3 : ratio >= 0.65 ? 2 : 1;

  // Generous first-win XP so Lv 1 -> Lv 2 triggers right after the very first victory!
  const xpGained = 45 + params.rightCount * 8 + Math.min(params.maxCombo, 5) * 4;
  const coinsGained = 18 + starsEarned * 6 + Math.min(params.maxCombo, 5) * 2;
  const ticketGained = 1;

  let level = cur.level;
  let xp = cur.xp + xpGained;
  let leveledUp = false;
  while (xp >= xpNeededForLevel(level)) {
    xp -= xpNeededForLevel(level);
    level += 1;
    leveledUp = true;
  }

  // Update streak days
  let streakDays = cur.streakDays;
  if (cur.lastPlayDate !== today) {
    const yesterday = new Date(Date.now() - 86400_000);
    const yStr = `${yesterday.getFullYear()}-${String(yesterday.getMonth() + 1).padStart(2, '0')}-${String(
      yesterday.getDate()
    ).padStart(2, '0')}`;
    streakDays = cur.lastPlayDate === yStr ? Math.max(1, cur.streakDays + 1) : 1;
  }

  const isNewMonster = !cur.collectedMonsters.includes(monster.id);
  const collectedMonsters = isNewMonster
    ? [...cur.collectedMonsters, monster.id]
    : cur.collectedMonsters;

  // Free milestone companion unlocks by exploring islands!
  let unlockedCompanion: CompanionDef | null = null;
  const unlockedCompanions = [...cur.unlockedCompanions];
  const tryUnlockCompanion = (cid: CompanionId) => {
    if (!unlockedCompanions.includes(cid)) {
      unlockedCompanions.push(cid);
      unlockedCompanion = COMPANIONS.find((c) => c.id === cid) ?? null;
    }
  };
  if (params.islandId === 'forest_zh') tryUnlockCompanion('bear');
  else if (params.islandId === 'sky_en') tryUnlockCompanion('bunny');
  else if (params.islandId === 'blocks_math') tryUnlockCompanion('owl');
  else if (params.islandId === 'star_p1' && cur.totalWins >= 2) tryUnlockCompanion('dragon');

  // Bonus surprise tool drop on first win or every 3 wins
  let unlockedTool: ToolDef | null = null;
  const unlockedTools = [...cur.unlockedTools];
  const nextWins = cur.totalWins + 1;
  if (!unlockedCompanion && (nextWins === 1 || nextWins % 3 === 0)) {
    const lockedTools = TOOLS.filter((t) => !unlockedTools.includes(t.id));
    if (lockedTools.length > 0) {
      unlockedTool = lockedTools[0];
      unlockedTools.push(unlockedTool.id);
    }
  }

  const prevDeck = cur.clearedDecks[params.deckId];
  const clearedDecks = {
    ...cur.clearedDecks,
    [params.deckId]: {
      stars: Math.max(prevDeck?.stars ?? 0, starsEarned),
      bestScore: Math.max(prevDeck?.bestScore ?? 0, params.rightCount),
      plays: (prevDeck?.plays ?? 0) + 1,
    },
  };

  const dailyQuest =
    cur.dailyQuest.date === today
      ? { ...cur.dailyQuest, battlesWon: cur.dailyQuest.battlesWon + 1 }
      : { date: today, battlesWon: 1, claimedSlots: [] };

  const nextProfile = saveRpgProfile({
    ...cur,
    level,
    xp,
    coins: cur.coins + coinsGained,
    arcadeTickets: Math.min(10, cur.arcadeTickets + ticketGained),
    totalWins: nextWins,
    streakDays,
    lastPlayDate: today,
    unlockedCompanions,
    unlockedTools,
    collectedMonsters,
    clearedDecks,
    dailyQuest,
  });

  return {
    profile: nextProfile,
    summary: {
      xpGained,
      coinsGained,
      ticketGained,
      leveledUp,
      newLevel: level,
      starsEarned,
      monster,
      isNewMonster,
      unlockedCompanion,
      unlockedTool,
    },
  };
}

export function equipCompanion(id: CompanionId): RpgProfile {
  const cur = loadRpgProfile();
  if (!cur.unlockedCompanions.includes(id)) return cur;
  return saveRpgProfile({ ...cur, activeCompanionId: id });
}

export function buyAndEquipCompanion(id: CompanionId): RpgProfile | null {
  const cur = loadRpgProfile();
  const def = COMPANIONS.find((c) => c.id === id);
  if (!def) return null;
  if (cur.unlockedCompanions.includes(id)) {
    return equipCompanion(id);
  }
  if (cur.coins < def.cost) return null;
  return saveRpgProfile({
    ...cur,
    coins: cur.coins - def.cost,
    unlockedCompanions: [...cur.unlockedCompanions, id],
    activeCompanionId: id,
  });
}

export function equipTool(id: ToolId): RpgProfile {
  const cur = loadRpgProfile();
  if (!cur.unlockedTools.includes(id)) return cur;
  return saveRpgProfile({ ...cur, activeToolId: id });
}

export function buyAndEquipTool(id: ToolId): RpgProfile | null {
  const cur = loadRpgProfile();
  const def = TOOLS.find((t) => t.id === id);
  if (!def) return null;
  if (cur.unlockedTools.includes(id)) {
    return equipTool(id);
  }
  if (cur.coins < def.cost) return null;
  return saveRpgProfile({
    ...cur,
    coins: cur.coins - def.cost,
    unlockedTools: [...cur.unlockedTools, id],
    activeToolId: id,
  });
}

export function claimDailyQuestSlot(slot: 1 | 2 | 3): { profile: RpgProfile; coins: number } | null {
  const cur = loadRpgProfile();
  const today = todayIsoDate();
  const dq = cur.dailyQuest.date === today ? cur.dailyQuest : { date: today, battlesWon: 0, claimedSlots: [] };
  if (dq.claimedSlots.includes(slot)) return null;
  if (dq.battlesWon < slot) return null;
  const rewardCoins = slot === 1 ? 20 : slot === 2 ? 35 : 55;
  const next = saveRpgProfile({
    ...cur,
    coins: cur.coins + rewardCoins,
    arcadeTickets: Math.min(10, cur.arcadeTickets + 1),
    dailyQuest: { ...dq, claimedSlots: [...dq.claimedSlots, slot] },
  });
  return { profile: next, coins: rewardCoins };
}

export function spendArcadeTicket(): RpgProfile | null {
  const cur = loadRpgProfile();
  if (cur.arcadeTickets <= 0) return null;
  return saveRpgProfile({ ...cur, arcadeTickets: cur.arcadeTickets - 1 });
}

export function addArcadeBonusCoins(coins: number): RpgProfile {
  const cur = loadRpgProfile();
  return saveRpgProfile({ ...cur, coins: cur.coins + coins });
}

export function resetRpgProfile(): RpgProfile {
  return saveRpgProfile({ ...DEFAULT_PROFILE, dailyQuest: { date: todayIsoDate(), battlesWon: 0, claimedSlots: [] } });
}
