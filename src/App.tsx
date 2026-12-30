import React, { useEffect, useMemo, useRef, useState } from 'react';
import curriculumRaw from './data/curriculum.json';
import cambridgeRaw from './data/cambridge.json';
import p1ChineseRaw from './data/p1Chinese.json';
import type {
  AppSettings,
  CambridgeDeck,
  CambridgeWord,
  CourseDeck,
  IslandId,
  P1ChineseDeck,
  P1SpeakingPrompt,
  RpgProfile,
} from './types';
import { configureAudio, playWoodTap } from './lib/audio';
import {
  hydrateFromServer,
  loadCustomDecks,
  loadMemoryMap,
  loadSettings,
  saveSettings,
} from './lib/storage';
import { loadRpgProfile, resetRpgProfile } from './lib/rpgStorage';
import { SeedboxEmblem } from './components/MontessoriIcons';
import { ChineseReadingStage, type ZhWordEntry } from './components/ChineseReadingStage';
import { ChineseWritingStage } from './components/ChineseWritingStage';
import { CambridgeStage, SpeakingStage } from './components/CambridgeStage';
import { PhonicsStage, type PhonicsMode } from './components/PhonicsStage';
import { MathStage, type MathWorldTopic } from './components/MathStage';
import { MathHub } from './components/MathHub';
import { TeacherStage, type TeacherDeckOption } from './components/TeacherStage';
import { AdultZone } from './components/AdultZone';
import { IslandWorldMap } from './components/IslandWorldMap';
import { CompanionCamp } from './components/CompanionCamp';
import { MonsterAlbum } from './components/MonsterAlbum';
import { RewardArcade, type MemoryGameWord } from './components/RewardArcade';

const curriculum = curriculumRaw as unknown as CourseDeck[];
const cambridgeData = cambridgeRaw as unknown as {
  decks: CambridgeDeck[];
  p1Speaking: P1SpeakingPrompt[];
};
const p1Chinese = p1ChineseRaw as unknown as P1ChineseDeck[];

type HomeDockTab = 'map' | 'camp' | 'album' | 'arcade';
type ShelfRouteName = 'home' | 'forest_zh' | 'sky_en' | 'blocks_math' | 'star_p1' | 'teacher' | 'adult';

type ViewRoute =
  | { name: 'home' }
  | { name: 'forest_zh' }
  | { name: 'sky_en' }
  | { name: 'blocks_math' }
  | { name: 'star_p1' }
  | { name: 'teacher' }
  | { name: 'adult' }
  | {
      name: 'play_zh_read';
      deckId: string;
      deckTitle: string;
      items: ZhWordEntry[];
      mode: 'mix' | 'cards' | 'listen';
      islandId?: IslandId;
      monsterId?: string;
      accent?: string;
      accentLip?: string;
      accentSoft?: string;
      returnTo: 'home' | 'forest_zh' | 'star_p1' | 'adult';
    }
  | {
      name: 'play_zh_write';
      deckId: string;
      deckTitle: string;
      items: CourseDeck['items'];
      returnTo: 'forest_zh';
    }
  | {
      name: 'play_cambridge';
      deckId: string;
      deckTitle: string;
      words: CambridgeWord[];
      mode: 'memory' | 'listen' | 'spell';
      defaultHideHints?: boolean;
      returnTo: 'home' | 'sky_en' | 'adult';
    }
  | {
      name: 'play_speaking';
      title: string;
      prompts: P1SpeakingPrompt[];
      returnTo: 'star_p1' | 'sky_en';
    }
  | {
      name: 'play_phonics';
      deckTitle: string;
      items: CourseDeck['items'];
      mode: PhonicsMode;
      returnTo: 'sky_en';
    }
  | {
      name: 'play_math';
      deckId: string;
      deckTitle: string;
      topic: MathWorldTopic;
      config?: CourseDeck['math'];
      returnTo: 'home' | 'blocks_math';
    };

const PHONICS_SECTIONS: { id: string; label: string }[] = [
  { id: 'all', label: '全部課本內容' },
  { id: 'vowels', label: 'a·e·i·o·u' },
  { id: 'sat', label: 's·a·t' },
  { id: 'pin', label: 'p·i·n' },
  { id: 'md', label: 'm·d' },
  { id: 'go', label: 'g·o' },
  { id: 'blend', label: '短字拼讀' },
  { id: 'review', label: '起首音溫習' },
];

function renderDeckStars(stars?: number) {
  if (!stars || stars <= 0) return null;
  return (
    <span className="deck-stars-pill" aria-label={`獲得 ${stars} 星`}>
      {'★'.repeat(stars)}
      {'☆'.repeat(3 - stars)}
    </span>
  );
}

export const App: React.FC = () => {
  const [settings, setSettings] = useState<AppSettings>(() => loadSettings());
  const [rpgProfile, setRpgProfile] = useState<RpgProfile>(() => loadRpgProfile());
  const [route, setRoute] = useState<ViewRoute>({ name: 'home' });
  const [homeTab, setHomeTab] = useState<HomeDockTab>('map');
  const [roundsThisSession, setRoundsThisSession] = useState(0);
  const [refreshTick, setRefreshTick] = useState(0);

  // Island Workbench Sub-tabs
  const [zhTab, setZhTab] = useState<'reading' | 'writing' | 'tutoring' | 'custom'>('reading');
  const [zhPlayMode, setZhPlayMode] = useState<'mix' | 'cards' | 'listen'>('mix');
  const [skyTab, setSkyTab] = useState<'starters' | 'movers' | 'phonics' | 'school_en'>('starters');
  const [camPlayMode, setCamPlayMode] = useState<'memory' | 'listen' | 'spell'>('memory');
  const [camPureReading, setCamPureReading] = useState(false);
  const [phonicsLesson, setPhonicsLesson] = useState<string>('all');
  const [phonicsMode, setPhonicsMode] = useState<PhonicsMode>('mix');
  const [p1Tab, setP1Tab] = useState<'zh50' | 'speaking'>('zh50');

  // Adult 1.2s long-press lock
  const [holdPct, setHoldPct] = useState(0);
  const holdTimerRef = useRef<number | null>(null);

  useEffect(() => {
    configureAudio({ soundEnabled: settings.soundEnabled, speechSpeed: settings.speechSpeed });
  }, [settings]);

  useEffect(() => {
    hydrateFromServer().then(() => {
      setRpgProfile(loadRpgProfile());
      setRefreshTick((x) => x + 1);
    });
  }, []);

  const syncRpgUi = () => {
    setRpgProfile(loadRpgProfile());
    setRefreshTick((x) => x + 1);
  };

  const updateSettings = (next: AppSettings) => {
    setSettings(next);
    saveSettings(next);
  };

  const onRoundFinished = () => {
    setRoundsThisSession((r) => r + 1);
    window.setTimeout(syncRpgUi, 120);
  };

  const showBreathingBreak =
    roundsThisSession > 0 && roundsThisSession % settings.calmBreakAfterRounds === 0;

  const grade = settings.grade;
  const schoolZhReading = useMemo(
    () =>
      curriculum
        .filter((c) => c.grade === grade && c.source === 'school' && c.subject === 'chinese' && c.kind === 'reading')
        .sort((a, b) => (a.week ?? 99) - (b.week ?? 99)),
    [grade]
  );
  const schoolZhWriting = useMemo(
    () =>
      curriculum
        .filter((c) => c.grade === grade && c.source === 'school' && c.subject === 'chinese' && c.kind === 'writing')
        .sort((a, b) => (a.week ?? 99) - (b.week ?? 99)),
    [grade]
  );
  const tutoringZh = useMemo(
    () => curriculum.filter((c) => c.grade === grade && c.source === 'tutoring' && c.subject === 'chinese'),
    [grade]
  );
  const schoolEnglish = useMemo(
    () =>
      curriculum
        .filter((c) => c.grade === grade && c.source === 'school' && c.subject === 'english' && c.kind !== 'phonics')
        .sort((a, b) => (a.week ?? 99) - (b.week ?? 99)),
    [grade]
  );
  const phonicsCourse = useMemo(() => curriculum.find((c) => c.id === 'k2-school-phonics-fun-1')!, []);
  const schoolMath = useMemo(() => {
    const getWeekNum = (c: CourseDeck) => {
      if (typeof c.week === 'number') return c.week;
      const m = c.id.match(/week(\d+)/i);
      return m ? Number(m[1]) : 99;
    };
    return curriculum
      .filter((c) => c.grade === grade && c.source === 'school' && c.subject === 'math')
      .sort((a, b) => getWeekNum(a) - getWeekNum(b));
  }, [grade]);

  const startersDecks = useMemo(() => cambridgeData.decks.filter((d) => d.level === 'starters'), []);
  const moversDecks = useMemo(() => cambridgeData.decks.filter((d) => d.level === 'movers'), []);
  const startersWords = useMemo(() => startersDecks.flatMap((d) => d.items), [startersDecks]);
  const moversWords = useMemo(() => moversDecks.flatMap((d) => d.items), [moversDecks]);
  const allCambridgeWords = useMemo(() => [...startersWords, ...moversWords], [startersWords, moversWords]);

  // Memory stats & weak words for Redo Camp
  const memoryInfo = useMemo(() => {
    const all = Object.values(loadMemoryMap());
    const weakZh = all.filter((m) => m.domain === 'chinese' && m.box === 1).map((m) => m.label);
    const weakCam = all.filter((m) => m.domain === 'cambridge' && m.box === 1).map((m) => m.label);
    return {
      weakZh,
      weakCam,
      zhMastered: all.filter((m) => m.domain === 'chinese' && m.box === 3).length,
      camMastered: all.filter((m) => m.domain === 'cambridge' && m.box === 3).length,
    };
  }, [refreshTick]);

  // Arcade word-picture memory pool
  const arcadeWordPool = useMemo<MemoryGameWord[]>(() => {
    const list: MemoryGameWord[] = [];
    for (const d of p1Chinese) {
      for (const it of d.items) {
        if (it.picUrl) list.push({ word: it.word, picUrl: it.picUrl, lang: 'yue', audioKey: it.audioKey });
      }
    }
    for (const w of startersWords.slice(0, 60)) {
      const pic = w.picUrl || w.photo;
      if (pic) list.push({ word: w.word, picUrl: pic, lang: 'en', audioKey: w.audioKey });
    }
    return list;
  }, [startersWords]);

  // Island progress summaries for World Map
  const islandCounts = useMemo(() => {
    const cleared = rpgProfile.clearedDecks;
    const summarize = (ids: string[]) => {
      let c = 0;
      let s = 0;
      for (const id of ids) {
        if (cleared[id]) {
          c++;
          s += cleared[id].stars;
        }
      }
      return { totalDecks: ids.length, cleared: c, stars: s };
    };
    return {
      forest_zh: summarize([
        ...schoolZhReading.map((d) => d.id),
        ...schoolZhWriting.map((d) => d.id),
        ...tutoringZh.map((d) => d.id),
      ]),
      sky_en: summarize([
        ...cambridgeData.decks.map((d) => d.id),
        'phonics-fun-1',
        ...schoolEnglish.map((d) => d.id),
      ]),
      blocks_math: summarize([
        'world-train_seq',
        'world-birds_bond',
        'world-pond_story',
        'world-compare_all',
        'world-patterns',
        'world-bus_queue',
        'world-shapes',
        'world-garden_count',
        ...schoolMath.map((d) => d.id),
      ]),
      star_p1: summarize([...p1Chinese.map((d) => d.id), 'p1-speaking']),
    };
  }, [rpgProfile.clearedDecks, schoolZhReading, schoolZhWriting, tutoringZh, schoolEnglish, schoolMath]);

  const teacherDecks: TeacherDeckOption[] = useMemo(() => {
    const list: TeacherDeckOption[] = [];
    for (const d of p1Chinese) {
      list.push({
        id: d.id,
        label: `【升小一】${d.title}`,
        lang: 'yue',
        items: d.items.map((it) => ({
          word: it.word,
          sub: it.explain,
          picUrl: it.picUrl,
          swatch: it.swatch,
          audioKey: it.audioKey,
        })),
      });
    }
    for (const c of tutoringZh) {
      list.push({
        id: c.id,
        label: `【${grade} 補習】${c.title}`,
        lang: 'yue',
        items: c.items.map((it) => ({
          word: it.word,
          swatch: it.swatch,
          picUrl: it.picUrl,
          audioKey: it.audioKey,
        })),
      });
    }
    for (const c of schoolZhReading) {
      list.push({
        id: c.id,
        label: `【${grade} 學校】${c.title}`,
        lang: 'yue',
        items: c.items.map((it) => ({
          word: it.word,
          sub: it.explain,
          picUrl: it.picUrl,
          swatch: it.swatch,
          audioKey: it.audioKey,
        })),
      });
    }
    for (const d of cambridgeData.decks) {
      list.push({
        id: d.id,
        label: `【Cambridge ${d.level === 'starters' ? 'Starters' : 'Movers'}】${d.titleZh} (${d.titleEn})`,
        lang: 'en',
        items: d.items.map((it) => ({
          word: it.word,
          sub: it.meaningZh,
          picUrl: it.picUrl || it.photo,
          swatch: it.swatch,
          audioKey: it.audioKey,
        })),
      });
    }
    return list;
  }, [grade, tutoringZh, schoolZhReading]);

  const startAdultHold = () => {
    if (holdTimerRef.current) window.clearInterval(holdTimerRef.current);
    const start = Date.now();
    const duration = 1200;
    holdTimerRef.current = window.setInterval(() => {
      const pct = Math.min(100, ((Date.now() - start) / duration) * 100);
      setHoldPct(pct);
      if (pct >= 100) {
        if (holdTimerRef.current) window.clearInterval(holdTimerRef.current);
        holdTimerRef.current = null;
        setHoldPct(0);
        playWoodTap();
        setRoute({ name: 'adult' });
      }
    }, 35);
  };

  const cancelAdultHold = () => {
    if (holdTimerRef.current) {
      window.clearInterval(holdTimerRef.current);
      holdTimerRef.current = null;
    }
    setHoldPct(0);
  };

  const startDailyAdventure = () => {
    const cycle = rpgProfile.dailyQuest.battlesWon % 3;
    if (cycle === 0) {
      setRoute({
        name: 'play_zh_read',
        deckId: 'warmup-p1-zh',
        deckTitle: '今日冒險・升小一認字試煉',
        items: p1Chinese.flatMap((d) => d.items),
        mode: 'mix',
        islandId: 'star_p1',
        accent: 'var(--wood-p1)',
        accentLip: 'var(--wood-p1-lip)',
        accentSoft: 'var(--wood-p1-soft)',
        returnTo: 'home',
      });
    } else if (cycle === 1) {
      setRoute({
        name: 'play_cambridge',
        deckId: 'warmup-cambridge',
        deckTitle: '今日冒險・Cambridge 英語天空島',
        words: startersWords,
        mode: 'memory',
        defaultHideHints: false,
        returnTo: 'home',
      });
    } else {
      setRoute({
        name: 'play_math',
        deckId: 'warmup-math',
        deckTitle: '今日冒險・青蛙荷葉動畫加減數',
        topic: 'pond_story',
        config: { countMax: 15, bonds: [4, 5, 6, 8] },
        returnTo: 'home',
      });
    }
  };

  const startRedoCamp = () => {
    if (memoryInfo.weakZh.length > 0) {
      const allZh = [
        ...p1Chinese.flatMap((d) => d.items),
        ...curriculum.filter((c) => c.subject === 'chinese').flatMap((c) => c.items),
      ];
      const map = new Map(allZh.map((it) => [it.word, it]));
      const items: ZhWordEntry[] = memoryInfo.weakZh.map((w) => map.get(w) ?? { word: w });
      setRoute({
        name: 'play_zh_read',
        deckId: 'redo-camp-zh',
        deckTitle: '錯題重溫營・收服未熟中文字',
        items,
        mode: 'mix',
        islandId: 'forest_zh',
        returnTo: 'home',
      });
      return;
    }
    if (memoryInfo.weakCam.length > 0) {
      const map = new Map(allCambridgeWords.map((w) => [w.word.toLowerCase(), w]));
      const words = memoryInfo.weakCam
        .map((w) => map.get(w.toLowerCase()))
        .filter((x): x is CambridgeWord => Boolean(x));
      if (words.length > 0) {
        setRoute({
          name: 'play_cambridge',
          deckId: 'redo-camp-en',
          deckTitle: '錯題重溫營・收服未熟英文字',
          words,
          mode: 'memory',
          returnTo: 'home',
        });
      }
    }
  };

  const goShelf = (target: ShelfRouteName) => {
    syncRpgUi();
    setRoute({ name: target } as ViewRoute);
  };

  // =========================================================================
  // FULL-SCREEN RPG BATTLE STAGES (100dvh ZERO SCROLL)
  // =========================================================================
  if (route.name === 'play_zh_read') {
    return (
      <ChineseReadingStage
        deckId={route.deckId}
        deckTitle={route.deckTitle}
        items={route.items}
        mode={route.mode}
        roundSize={settings.roundSize}
        islandId={route.islandId}
        monsterId={route.monsterId}
        accent={route.accent}
        accentLip={route.accentLip}
        accentSoft={route.accentSoft}
        showBreathingBreak={showBreathingBreak}
        onRoundFinished={onRoundFinished}
        onExit={() => goShelf(route.returnTo)}
      />
    );
  }

  if (route.name === 'play_zh_write') {
    return (
      <ChineseWritingStage
        deckId={route.deckId}
        deckTitle={route.deckTitle}
        items={route.items}
        showBreathingBreak={showBreathingBreak}
        onRoundFinished={onRoundFinished}
        onExit={() => goShelf(route.returnTo)}
      />
    );
  }

  if (route.name === 'play_cambridge') {
    return (
      <CambridgeStage
        deckId={route.deckId}
        deckTitle={route.deckTitle}
        words={route.words}
        mode={route.mode}
        roundSize={settings.roundSize}
        defaultHideHints={route.defaultHideHints}
        showBreathingBreak={showBreathingBreak}
        onRoundFinished={onRoundFinished}
        onExit={() => goShelf(route.returnTo)}
      />
    );
  }

  if (route.name === 'play_speaking') {
    return (
      <SpeakingStage
        title={route.title}
        prompts={route.prompts}
        onRoundFinished={onRoundFinished}
        onExit={() => goShelf(route.returnTo)}
      />
    );
  }

  if (route.name === 'play_phonics') {
    return (
      <PhonicsStage
        deckTitle={route.deckTitle}
        items={route.items}
        mode={route.mode}
        roundSize={settings.roundSize}
        showBreathingBreak={showBreathingBreak}
        onRoundFinished={onRoundFinished}
        onExit={() => goShelf(route.returnTo)}
      />
    );
  }

  if (route.name === 'play_math') {
    return (
      <MathStage
        deckId={route.deckId}
        deckTitle={route.deckTitle}
        topic={route.topic}
        config={route.config ?? undefined}
        roundSize={settings.roundSize}
        showBreathingBreak={showBreathingBreak}
        onRoundFinished={onRoundFinished}
        onExit={() => goShelf(route.returnTo)}
      />
    );
  }

  if (route.name === 'teacher') {
    return <TeacherStage decks={teacherDecks} onBack={() => goShelf('home')} />;
  }

  if (route.name === 'adult') {
    return (
      <AdultZone
        settings={settings}
        onUpdateSettings={updateSettings}
        onResetRpg={() => {
          setRpgProfile(resetRpgProfile());
          setRefreshTick((x) => x + 1);
        }}
        onBack={() => goShelf('home')}
        onReviewWeakChinese={(weakWords) => {
          const allZh = [
            ...p1Chinese.flatMap((d) => d.items),
            ...curriculum.filter((c) => c.subject === 'chinese').flatMap((c) => c.items),
          ];
          const map = new Map(allZh.map((it) => [it.word, it]));
          const items: ZhWordEntry[] = weakWords.map((w) => map.get(w) ?? { word: w });
          setRoute({
            name: 'play_zh_read',
            deckId: 'review-weak-zh',
            deckTitle: '重溫未熟中文字',
            items,
            mode: 'mix',
            islandId: 'forest_zh',
            returnTo: 'adult',
          });
        }}
        onReviewWeakCambridge={(weakWords) => {
          const map = new Map(allCambridgeWords.map((w) => [w.word.toLowerCase(), w]));
          const words = weakWords
            .map((w) => map.get(w.toLowerCase()))
            .filter((x): x is CambridgeWord => Boolean(x));
          if (words.length === 0) return;
          setRoute({
            name: 'play_cambridge',
            deckId: 'review-weak-cam',
            deckTitle: '重溫未熟 Cambridge 單字',
            words,
            mode: 'memory',
            returnTo: 'adult',
          });
        }}
      />
    );
  }

  // =========================================================================
  // ISLAND 1: 字詞森林島 (學校認讀 · 逐筆寫字 · 補習 16 主題 · 自訂字卡)
  // =========================================================================
  if (route.name === 'forest_zh') {
    const customZhDecks = loadCustomDecks().filter((d) => d.subject === 'chinese');
    return (
      <div
        className="shelf-page"
        style={
          {
            '--accent': 'var(--wood-zh)',
            '--accent-lip': 'var(--wood-zh-lip)',
            '--accent-soft': 'var(--wood-zh-soft)',
          } as React.CSSProperties
        }
      >
        <div className="subpage-bar">
          <div className="subpage-heading">
            <button className="wood-btn sm" onClick={() => goShelf('home')}>
              ← 返回冒險地圖
            </button>
            <h1>🌲 字詞森林島（{grade}）</h1>
          </div>
          <span className="wood-chip">🌰 {rpgProfile.coins} · 已牢記 {memoryInfo.zhMastered} 字</span>
        </div>

        <div className="filter-tabs">
          <button className={`filter-tab${zhTab === 'reading' ? ' active' : ''}`} onClick={() => setZhTab('reading')}>
            學校每週認讀（{schoolZhReading.length}）
          </button>
          <button className={`filter-tab${zhTab === 'writing' ? ' active' : ''}`} onClick={() => setZhTab('writing')}>
            逐筆互動寫字（{schoolZhWriting.length}）
          </button>
          <button className={`filter-tab${zhTab === 'tutoring' ? ' active' : ''}`} onClick={() => setZhTab('tutoring')}>
            補習主題字卡（{tutoringZh.length}）
          </button>
          {customZhDecks.length > 0 && (
            <button className={`filter-tab${zhTab === 'custom' ? ' active' : ''}`} onClick={() => setZhTab('custom')}>
              自訂字卡（{customZhDecks.length}）
            </button>
          )}
        </div>

        {zhTab !== 'writing' && (
          <div className="mode-picker-row">
            <span style={{ fontWeight: 800, fontSize: '0.88rem', color: 'var(--ink-secondary)' }}>戰鬥方式：</span>
            {([
              ['mix', '⚔️ 綜合交替（護專注力）'],
              ['cards', '📖 砂紙字卡・先試讀後出招'],
              ['listen', '🔊 純聽廣東話拍木牌'],
            ] as const).map(([m, lbl]) => (
              <button
                key={m}
                className={`wood-btn sm${zhPlayMode === m ? ' primary' : ''}`}
                onClick={() => {
                  playWoodTap();
                  setZhPlayMode(m);
                }}
              >
                {lbl}
              </button>
            ))}
          </div>
        )}

        <div className="deck-shelf">
          {zhTab === 'reading' &&
            schoolZhReading.map((c) => (
              <button
                key={c.id}
                className="deck-block"
                onClick={() => {
                  playWoodTap();
                  setRoute({
                    name: 'play_zh_read',
                    deckId: c.id,
                    deckTitle: c.topic || c.title,
                    items: c.items,
                    mode: zhPlayMode,
                    islandId: 'forest_zh',
                    returnTo: 'forest_zh',
                  });
                }}
              >
                <div className="deck-block-top">
                  <span className="deck-badge">第 {c.week ?? '•'} 週</span>
                  {renderDeckStars(rpgProfile.clearedDecks[c.id]?.stars) ?? (
                    <span className="wood-chip">{c.items.length} 字</span>
                  )}
                </div>
                <h3>{c.topic || c.title}</h3>
                <p>{c.items.slice(0, 6).map((i) => i.word).join(' · ')}</p>
              </button>
            ))}

          {zhTab === 'writing' &&
            schoolZhWriting.map((c) => (
              <button
                key={c.id}
                className="deck-block"
                onClick={() => {
                  playWoodTap();
                  setRoute({
                    name: 'play_zh_write',
                    deckId: c.id,
                    deckTitle: c.topic || c.title,
                    items: c.items,
                    returnTo: 'forest_zh',
                  });
                }}
              >
                <div className="deck-block-top">
                  <span className="deck-badge">第 {c.week ?? '•'} 週</span>
                  {renderDeckStars(rpgProfile.clearedDecks[c.id]?.stars) ?? (
                    <span className="wood-chip">逐筆引導</span>
                  )}
                </div>
                <h3>{c.items.map((i) => i.word).join('  ')}</h3>
                <p>{c.topic}</p>
              </button>
            ))}

          {zhTab === 'tutoring' &&
            tutoringZh.map((c) => (
              <button
                key={c.id}
                className="deck-block"
                onClick={() => {
                  playWoodTap();
                  setRoute({
                    name: 'play_zh_read',
                    deckId: c.id,
                    deckTitle: c.title,
                    items: c.items,
                    mode: zhPlayMode,
                    islandId: 'forest_zh',
                    returnTo: 'forest_zh',
                  });
                }}
              >
                <div className="deck-block-top">
                  <span className="deck-badge">補習關卡</span>
                  {renderDeckStars(rpgProfile.clearedDecks[c.id]?.stars) ?? (
                    <span className="wood-chip">{c.items.length} 字</span>
                  )}
                </div>
                <h3>{c.title}</h3>
                <p>{c.items.slice(0, 6).map((i) => i.word).join(' · ')}</p>
              </button>
            ))}

          {zhTab === 'custom' &&
            customZhDecks.map((d) => (
              <button
                key={d.id}
                className="deck-block"
                onClick={() => {
                  playWoodTap();
                  setRoute({
                    name: 'play_zh_read',
                    deckId: d.id,
                    deckTitle: d.title,
                    items: d.items,
                    mode: zhPlayMode,
                    islandId: 'forest_zh',
                    returnTo: 'forest_zh',
                  });
                }}
              >
                <div className="deck-block-top">
                  <span className="deck-badge">自訂</span>
                  <span className="wood-chip">{d.items.length} 字</span>
                </div>
                <h3>{d.title}</h3>
                <p>{d.items.slice(0, 6).map((i) => i.word).join(' · ')}</p>
              </button>
            ))}
        </div>
      </div>
    );
  }

  // =========================================================================
  // ISLAND 2: 英語天空島 (Cambridge Starters/Movers 770 字 · Phonics · 學校英文)
  // =========================================================================
  if (route.name === 'sky_en') {
    const activeDecks = skyTab === 'starters' ? startersDecks : moversDecks;
    const levelAllWords = skyTab === 'starters' ? startersWords : moversWords;
    const phonicsItems =
      phonicsLesson === 'all'
        ? phonicsCourse.items
        : phonicsCourse.items.filter((it) => it.lessons?.includes(phonicsLesson));

    return (
      <div
        className="shelf-page"
        style={
          {
            '--accent': 'var(--wood-en)',
            '--accent-lip': 'var(--wood-en-lip)',
            '--accent-soft': 'var(--wood-en-soft)',
          } as React.CSSProperties
        }
      >
        <div className="subpage-bar">
          <div className="subpage-heading">
            <button className="wood-btn sm" onClick={() => goShelf('home')}>
              ← 返回冒險地圖
            </button>
            <h1>☁️ 英語天空島 · Cambridge 770 字 & Phonics</h1>
          </div>
          <span className="wood-chip">🌰 {rpgProfile.coins} · 已牢記 {memoryInfo.camMastered} 字</span>
        </div>

        <div className="filter-tabs">
          <button className={`filter-tab${skyTab === 'starters' ? ' active' : ''}`} onClick={() => setSkyTab('starters')}>
            Starters（{startersDecks.length} 島 · {startersWords.length} 字）
          </button>
          <button className={`filter-tab${skyTab === 'movers' ? ' active' : ''}`} onClick={() => setSkyTab('movers')}>
            Movers（{moversDecks.length} 島 · {moversWords.length} 字）
          </button>
          <button className={`filter-tab${skyTab === 'phonics' ? ' active' : ''}`} onClick={() => setSkyTab('phonics')}>
            Phonics Fun 1（94 字）
          </button>
          <button className={`filter-tab${skyTab === 'school_en' ? ' active' : ''}`} onClick={() => setSkyTab('school_en')}>
            學校每週英文（{schoolEnglish.length} 週）
          </button>
        </div>

        {(skyTab === 'starters' || skyTab === 'movers') && (
          <>
            <div className="mode-picker-row">
              <span style={{ fontWeight: 800, fontSize: '0.88rem', color: 'var(--ink-secondary)' }}>戰鬥模式：</span>
              {([
                ['memory', '⚔️ 認字打怪（按需拆音＋藏圖）'],
                ['listen', '🔊 聽英式讀音認純字'],
                ['spell', '🧩 拆音木塊拼字'],
              ] as const).map(([m, lbl]) => (
                <button
                  key={m}
                  className={`wood-btn sm${camPlayMode === m ? ' primary' : ''}`}
                  onClick={() => {
                    playWoodTap();
                    setCamPlayMode(m);
                  }}
                >
                  {lbl}
                </button>
              ))}

              <button
                className={`wood-btn sm${camPureReading ? ' primary' : ''}`}
                onClick={() => {
                  playWoodTap();
                  setCamPureReading((v) => !v);
                }}
              >
                {camPureReading ? '同時隱藏中文：開' : '同時隱藏中文：關'}
              </button>

              <button
                className="wood-btn soft sm"
                style={{ marginLeft: 'auto' }}
                onClick={() => {
                  playWoodTap();
                  setRoute({
                    name: 'play_cambridge',
                    deckId: `all-${skyTab}`,
                    deckTitle: skyTab === 'starters' ? 'Starters 全島隨機試煉' : 'Movers 全島隨機試煉',
                    words: levelAllWords,
                    mode: camPlayMode,
                    defaultHideHints: camPureReading,
                    returnTo: 'sky_en',
                  });
                }}
              >
                全級隨機 {settings.roundSize} 題 →
              </button>
            </div>

            <div className="deck-shelf">
              {activeDecks.map((d) => (
                <button
                  key={d.id}
                  className="deck-block"
                  onClick={() => {
                    playWoodTap();
                    setRoute({
                      name: 'play_cambridge',
                      deckId: d.id,
                      deckTitle: `${d.titleZh} · ${d.titleEn}`,
                      words: d.items,
                      mode: camPlayMode,
                      defaultHideHints: camPureReading,
                      returnTo: 'sky_en',
                    });
                  }}
                >
                  <div className="deck-block-top">
                    <span className="deck-badge font-en">{d.level === 'starters' ? 'Starters' : 'Movers'}</span>
                    {renderDeckStars(rpgProfile.clearedDecks[d.id]?.stars) ?? (
                      <span className="wood-chip font-en">{d.items.length} words</span>
                    )}
                  </div>
                  <h3>
                    {d.titleZh}{' '}
                    <span className="font-en" style={{ color: 'var(--wood-en)', fontSize: '0.96rem' }}>
                      {d.titleEn}
                    </span>
                  </h3>
                  <p className="font-en">{d.items.slice(0, 6).map((i) => i.word).join(', ')}</p>
                </button>
              ))}
            </div>
          </>
        )}

        {skyTab === 'phonics' && (
          <div className="wood-panel">
            <h2 className="font-serif" style={{ margin: '0 0 10px', fontSize: '1.2rem' }}>
              Phonics Fun 1 聽音筒戰鬥工坊（對戰字母小蝙蝠）
            </h2>
            <div className="filter-tabs" style={{ marginBottom: 12 }}>
              {PHONICS_SECTIONS.map((s) => (
                <button
                  key={s.id}
                  className={`filter-tab${phonicsLesson === s.id ? ' active' : ''}`}
                  onClick={() => {
                    playWoodTap();
                    setPhonicsLesson(s.id);
                  }}
                >
                  {s.label}
                </button>
              ))}
            </div>
            <div className="mode-picker-row" style={{ marginBottom: 0 }}>
              {([
                ['mix', '混合挑戰'],
                ['picture', '聽音揀圖'],
                ['word', '聽音揀字'],
                ['beginning', '搵起首字母'],
              ] as const).map(([m, lbl]) => (
                <button
                  key={m}
                  className={`wood-btn sm${phonicsMode === m ? ' primary' : ''}`}
                  onClick={() => {
                    playWoodTap();
                    setPhonicsMode(m);
                  }}
                >
                  {lbl}
                </button>
              ))}
              <button
                className="wood-btn primary"
                style={{ marginLeft: 'auto' }}
                onClick={() => {
                  playWoodTap();
                  setRoute({
                    name: 'play_phonics',
                    deckTitle: `Phonics Fun 1（${PHONICS_SECTIONS.find((s) => s.id === phonicsLesson)?.label}）`,
                    items: phonicsItems,
                    mode: phonicsMode,
                    returnTo: 'sky_en',
                  });
                }}
              >
                ⚔️ 開始 {settings.roundSize} 題拼讀（{phonicsItems.length} 字）
              </button>
            </div>
          </div>
        )}

        {skyTab === 'school_en' && (
          <div className="deck-shelf">
            {schoolEnglish.map((c) => (
              <button
                key={c.id}
                className="deck-block"
                onClick={() => {
                  playWoodTap();
                  const words: CambridgeWord[] = c.items.map((it, idx) => ({
                    id: `${c.id}-${idx}`,
                    word: it.word,
                    meaningZh: it.meaning || it.explain || '',
                    level: 'starters',
                    photo: it.photo ?? null,
                    picUrl: it.picUrl ?? null,
                    swatch: it.swatch,
                    chunks: it.chunks && it.chunks.length > 0 ? it.chunks : [{ t: it.word, k: 'cons' }],
                    spellable: !it.word.includes(' ') && it.word.length >= 2 && it.word.length <= 8,
                    audioKey: it.audioKey || '',
                    zhAudioKey: it.meaningAudioKey || '',
                  }));
                  setRoute({
                    name: 'play_cambridge',
                    deckId: c.id,
                    deckTitle: c.topic || c.title,
                    words,
                    mode: camPlayMode,
                    defaultHideHints: camPureReading,
                    returnTo: 'sky_en',
                  });
                }}
              >
                <div className="deck-block-top">
                  <span className="deck-badge">第 {c.week ?? '•'} 週</span>
                  {renderDeckStars(rpgProfile.clearedDecks[c.id]?.stars) ?? (
                    <span className="wood-chip font-en">{c.items.length} words</span>
                  )}
                </div>
                <h3 className="font-en">{c.topic || c.title}</h3>
                <p className="font-en">{c.items.slice(0, 5).map((i) => i.word).join(', ')}</p>
              </button>
            ))}
          </div>
        )}
      </div>
    );
  }

  // =========================================================================
  // ISLAND 3: 數學積木島 (8 大動畫數學世界 + 學校每週數學)
  // =========================================================================
  if (route.name === 'blocks_math') {
    return (
      <MathHub
        grade={grade}
        schoolMath={schoolMath}
        onBack={() => goShelf('home')}
        onStartMath={({ deckId, deckTitle, topic, config }) =>
          setRoute({
            name: 'play_math',
            deckId,
            deckTitle,
            topic,
            config,
            returnTo: 'blocks_math',
          })
        }
      />
    );
  }

  // =========================================================================
  // ISLAND 4: 升小一星耀塔 (必認 50 詞 + 英文面試口語錄音)
  // =========================================================================
  if (route.name === 'star_p1') {
    return (
      <div
        className="shelf-page"
        style={
          {
            '--accent': 'var(--wood-p1)',
            '--accent-lip': 'var(--wood-p1-lip)',
            '--accent-soft': 'var(--wood-p1-soft)',
          } as React.CSSProperties
        }
      >
        <div className="subpage-bar">
          <div className="subpage-heading">
            <button className="wood-btn sm" onClick={() => goShelf('home')}>
              ← 返回冒險地圖
            </button>
            <h1>🏰 升小一星耀塔 · 面試衝刺試煉</h1>
          </div>
          <span className="wood-chip">🌰 {rpgProfile.coins} · 50 必認詞 ＋ 10 題口語</span>
        </div>

        <div className="filter-tabs">
          <button className={`filter-tab${p1Tab === 'zh50' ? ' active' : ''}`} onClick={() => setP1Tab('zh50')}>
            升小一必認中文詞彙（{p1Chinese.length} 層塔）
          </button>
          <button className={`filter-tab${p1Tab === 'speaking' ? ' active' : ''}`} onClick={() => setP1Tab('speaking')}>
            英文面試口語錄音（10 題）
          </button>
        </div>

        {p1Tab === 'zh50' ? (
          <>
            <div className="mode-picker-row">
              {([
                ['mix', '⚔️ 綜合交替'],
                ['cards', '📖 砂紙字卡・先試讀後出招'],
                ['listen', '🔊 純聽廣東話拍木牌'],
              ] as const).map(([m, lbl]) => (
                <button
                  key={m}
                  className={`wood-btn sm${zhPlayMode === m ? ' primary' : ''}`}
                  onClick={() => {
                    playWoodTap();
                    setZhPlayMode(m);
                  }}
                >
                  {lbl}
                </button>
              ))}
              <button
                className="wood-btn soft sm"
                style={{ marginLeft: 'auto' }}
                onClick={() => {
                  playWoodTap();
                  setRoute({
                    name: 'play_zh_read',
                    deckId: 'p1-boss-trial',
                    deckTitle: '升小一終極試煉（對戰星耀守護龍）',
                    items: p1Chinese.flatMap((d) => d.items),
                    mode: zhPlayMode,
                    islandId: 'star_p1',
                    monsterId: 'p1_boss_dragon',
                    accent: 'var(--wood-p1)',
                    accentLip: 'var(--wood-p1-lip)',
                    accentSoft: 'var(--wood-p1-soft)',
                    returnTo: 'star_p1',
                  });
                }}
              >
                🐉 挑戰終極 Boss（全 50 詞隨機）
              </button>
            </div>

            <div className="deck-shelf">
              {p1Chinese.map((d, idx) => (
                <button
                  key={d.id}
                  className="deck-block"
                  onClick={() => {
                    playWoodTap();
                    setRoute({
                      name: 'play_zh_read',
                      deckId: d.id,
                      deckTitle: d.title,
                      items: d.items,
                      mode: zhPlayMode,
                      islandId: 'star_p1',
                      accent: 'var(--wood-p1)',
                      accentLip: 'var(--wood-p1-lip)',
                      accentSoft: 'var(--wood-p1-soft)',
                      returnTo: 'star_p1',
                    });
                  }}
                >
                  <div className="deck-block-top">
                    <span className="deck-badge">第 {idx + 1} 層試煉</span>
                    {renderDeckStars(rpgProfile.clearedDecks[d.id]?.stars) ?? (
                      <span className="wood-chip">{d.items.length} 詞</span>
                    )}
                  </div>
                  <h3>{d.title}</h3>
                  <p>{d.items.slice(0, 5).map((i) => i.word).join(' · ')}</p>
                </button>
              ))}
            </div>
          </>
        ) : (
          <div className="wood-panel" style={{ textAlign: 'center', padding: 28 }}>
            <h2 className="font-serif" style={{ margin: '0 0 8px' }}>
              升小一英文面試：實景口語錄音試煉（對戰悄悄話精靈）
            </h2>
            <p style={{ margin: '0 auto 18px', maxWidth: 520, color: 'var(--ink-secondary)' }}>
              涵蓋自我介紹、屋企人、動物、書包、公園、幫忙做家務等必問英文題，支援 iPad 真實錄音回放。
            </p>
            <button
              className="wood-btn primary lg"
              onClick={() => {
                playWoodTap();
                setRoute({
                  name: 'play_speaking',
                  title: '升小一面試英文口語',
                  prompts: cambridgeData.p1Speaking,
                  returnTo: 'star_p1',
                });
              }}
            >
              ⚔️ 開始 5 題英文口語試煉
            </button>
          </div>
        )}
      </div>
    );
  }

  // =========================================================================
  // HOME: 木籽冒險島 RPG ADVENTURE WORLD SHELL + BOTTOM 4-TAB DOCK
  // =========================================================================
  return (
    <div className="rpg-shell">
      <header className="rpg-top-hud">
        <div className="brand-mark">
          <div className="brand-emblem">
            <SeedboxEmblem />
          </div>
          <div>
            <h1 className="brand-title">木籽冒險島</h1>
            <div className="brand-sub">SEEDBOX ISLAND · 寓遊戲於學習</div>
          </div>
        </div>

        <div className="rpg-hud-tools">
          <span className="hud-coin-pill" title="金松果：可去小夥伴營地換新夥伴同法寶">
            🌰 <strong>{rpgProfile.coins}</strong>
          </span>
          <span className="hud-ticket-pill" title="獎勵屋遊戲券">
            🎟️ <strong>{rpgProfile.arcadeTickets}</strong>
          </span>

          <div className="grade-pill" role="group" aria-label="年級選擇">
            {(['K2', 'K1'] as const).map((g) => (
              <button
                key={g}
                className={grade === g ? 'active' : ''}
                onClick={() => {
                  playWoodTap();
                  updateSettings({ ...settings, grade: g });
                }}
              >
                {g}
              </button>
            ))}
          </div>

          <button
            className="wood-btn sm"
            onClick={() => {
              playWoodTap();
              setRoute({ name: 'teacher' });
            }}
            title="老師輪流課堂模式（免登入）"
          >
            👨‍🏫 老師模式
          </button>

          <button
            className="adult-gate-btn"
            onPointerDown={startAdultHold}
            onPointerUp={cancelAdultHold}
            onPointerLeave={cancelAdultHold}
            onPointerCancel={cancelAdultHold}
            title="長按 1.2 秒進入大人專區（設定語速、題數、自訂字卡）"
          >
            <span className="adult-gate-fill" style={{ width: `${holdPct}%` }} />
            <span style={{ position: 'relative', zIndex: 1 }}>大人專區（長按）</span>
          </button>
        </div>
      </header>

      <main className="rpg-main-body">
        {homeTab === 'map' && (
          <IslandWorldMap
            profile={rpgProfile}
            grade={grade}
            roundSize={settings.roundSize}
            weakZhCount={memoryInfo.weakZh.length}
            weakCamCount={memoryInfo.weakCam.length}
            islandCounts={islandCounts}
            onSelectIsland={(id) => goShelf(id)}
            onStartDailyAdventure={startDailyAdventure}
            onStartRedoCamp={startRedoCamp}
            onOpenCamp={() => setHomeTab('camp')}
          />
        )}

        {homeTab === 'camp' && (
          <CompanionCamp profile={rpgProfile} onProfileChange={(next) => setRpgProfile(next)} />
        )}

        {homeTab === 'album' && (
          <MonsterAlbum
            profile={rpgProfile}
            onGoIsland={(id) => goShelf(id)}
          />
        )}

        {homeTab === 'arcade' && (
          <RewardArcade
            profile={rpgProfile}
            wordPool={arcadeWordPool}
            onProfileChange={(next) => setRpgProfile(next)}
          />
        )}
      </main>

      {/* Bottom 4-Tab Kid-Friendly RPG Navigation Dock */}
      <nav className="rpg-bottom-dock" aria-label="冒險導覽列">
        {([
          ['map', '🗺️', '冒險地圖'],
          ['camp', '🦊', '小夥伴'],
          ['album', '👾', '怪獸圖鑑'],
          ['arcade', '🎁', '獎勵屋'],
        ] as const).map(([id, icon, label]) => (
          <button
            key={id}
            type="button"
            className={`dock-tab${homeTab === id ? ' active' : ''}`}
            onClick={() => {
              playWoodTap();
              setHomeTab(id);
            }}
          >
            <span className="dock-icon">{icon}</span>
            <span className="dock-label">{label}</span>
          </button>
        ))}
      </nav>
    </div>
  );
};
