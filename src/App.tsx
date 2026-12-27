import React, { useEffect, useMemo, useRef, useState } from 'react';
import curriculumRaw from './data/curriculum.json';
import cambridgeRaw from './data/cambridge.json';
import p1ChineseRaw from './data/p1Chinese.json';
import type {
  AppSettings,
  CambridgeDeck,
  CambridgeWord,
  CourseDeck,
  P1ChineseDeck,
  P1SpeakingPrompt,
} from './types';
import { configureAudio, playWoodTap } from './lib/audio';
import {
  hydrateFromServer,
  loadCustomDecks,
  loadMemoryMap,
  loadSettings,
  loadStamps,
  saveSettings,
  todayIsoDate,
} from './lib/storage';
import {
  SeedboxEmblem,
  TrayIconCambridge,
  TrayIconChinese,
  TrayIconMath,
  TrayIconP1,
  TrayIconPhonics,
  TrayIconTeacher,
} from './components/MontessoriIcons';
import { ChineseReadingStage, type ZhWordEntry } from './components/ChineseReadingStage';
import { ChineseWritingStage } from './components/ChineseWritingStage';
import { CambridgeStage, SpeakingStage } from './components/CambridgeStage';
import { PhonicsStage, type PhonicsMode } from './components/PhonicsStage';
import { MathStage, type MathActivityMode } from './components/MathStage';
import { TeacherStage, type TeacherDeckOption } from './components/TeacherStage';
import { AdultZone } from './components/AdultZone';

const curriculum = curriculumRaw as unknown as CourseDeck[];
const cambridgeData = cambridgeRaw as unknown as { decks: CambridgeDeck[]; p1Speaking: P1SpeakingPrompt[] };
const p1Chinese = p1ChineseRaw as unknown as P1ChineseDeck[];

type ShelfRouteName = 'home' | 'chinese' | 'cambridge' | 'english_phonics' | 'math' | 'tutoring_p1' | 'teacher' | 'adult';

type ViewRoute =
  | { name: 'home' }
  | { name: 'chinese' }
  | { name: 'cambridge' }
  | { name: 'english_phonics' }
  | { name: 'math' }
  | { name: 'tutoring_p1' }
  | { name: 'teacher' }
  | { name: 'adult' }
  | {
      name: 'play_zh_read';
      deckId: string;
      deckTitle: string;
      items: ZhWordEntry[];
      mode: 'mix' | 'cards' | 'listen';
      accent?: string;
      accentLip?: string;
      accentSoft?: string;
      returnTo: 'home' | 'chinese' | 'tutoring_p1' | 'adult';
    }
  | {
      name: 'play_zh_write';
      deckId: string;
      deckTitle: string;
      items: CourseDeck['items'];
      returnTo: 'chinese';
    }
  | {
      name: 'play_cambridge';
      deckId: string;
      deckTitle: string;
      words: CambridgeWord[];
      mode: 'memory' | 'listen' | 'spell';
      returnTo: 'home' | 'cambridge' | 'adult';
    }
  | {
      name: 'play_speaking';
      title: string;
      prompts: P1SpeakingPrompt[];
      returnTo: 'cambridge' | 'english_phonics' | 'tutoring_p1';
    }
  | {
      name: 'play_phonics';
      deckTitle: string;
      items: CourseDeck['items'];
      mode: PhonicsMode;
      returnTo: 'english_phonics';
    }
  | {
      name: 'play_math';
      deckId: string;
      deckTitle: string;
      config?: CourseDeck['math'];
      mode: MathActivityMode;
      returnTo: 'home' | 'math';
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

export const App: React.FC = () => {
  const [settings, setSettings] = useState<AppSettings>(() => loadSettings());
  const [route, setRoute] = useState<ViewRoute>({ name: 'home' });
  const [roundsThisSession, setRoundsThisSession] = useState(0);
  const [stampRefresh, setStampRefresh] = useState(0);

  // Sub-page interactive filters
  const [zhTab, setZhTab] = useState<'reading' | 'writing' | 'p1' | 'custom'>('reading');
  const [zhPlayMode, setZhPlayMode] = useState<'mix' | 'cards' | 'listen'>('mix');
  const [camLevel, setCamLevel] = useState<'starters' | 'movers' | 'speaking'>('starters');
  const [camPlayMode, setCamPlayMode] = useState<'memory' | 'listen' | 'spell'>('memory');
  const [phonicsLesson, setPhonicsLesson] = useState<string>('all');
  const [phonicsMode, setPhonicsMode] = useState<PhonicsMode>('mix');
  const [mathMode, setMathMode] = useState<MathActivityMode>('mix');
  const [tutorTab, setTutorTab] = useState<'tutoring' | 'p1'>('tutoring');

  // Long-press 2s adult lock state
  const [holdPct, setHoldPct] = useState(0);
  const holdTimerRef = useRef<number | null>(null);

  useEffect(() => {
    configureAudio({ soundEnabled: settings.soundEnabled, speechSpeed: settings.speechSpeed });
  }, [settings]);

  useEffect(() => {
    hydrateFromServer().then(() => setStampRefresh((x) => x + 1));
  }, []);

  const updateSettings = (next: AppSettings) => {
    setSettings(next);
    saveSettings(next);
  };

  const onRoundFinished = () => {
    setRoundsThisSession((r) => r + 1);
    setStampRefresh((x) => x + 1);
  };

  const showBreathingBreak =
    roundsThisSession > 0 && roundsThisSession % settings.calmBreakAfterRounds === 0;

  // Derived datasets for current grade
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
  const phonicsCourse = useMemo(
    () => curriculum.find((c) => c.id === 'k2-school-phonics-fun-1')!,
    []
  );
  const schoolMath = useMemo(
    () =>
      curriculum
        .filter((c) => c.grade === grade && c.source === 'school' && c.subject === 'math')
        .sort((a, b) => (a.week ?? 99) - (b.week ?? 99)),
    [grade]
  );

  const allCambridgeWords = useMemo(
    () => cambridgeData.decks.flatMap((d) => d.items),
    []
  );

  const todayStamps = useMemo(() => {
    const t = todayIsoDate();
    return loadStamps().filter((s) => s.stampDate === t);
  }, [stampRefresh]);

  const memoryStats = useMemo(() => {
    const all = Object.values(loadMemoryMap());
    return {
      zhMastered: all.filter((m) => m.domain === 'chinese' && m.box === 3).length,
      camMastered: all.filter((m) => m.domain === 'cambridge' && m.box === 3).length,
      camReview: all.filter((m) => m.domain === 'cambridge' && m.box === 1).length,
    };
  }, [stampRefresh]);

  // Teacher mode selectable decks (all Chinese + Tutoring + P1 + Cambridge!)
  const teacherDecks: TeacherDeckOption[] = useMemo(() => {
    const list: TeacherDeckOption[] = [];
    for (const d of p1Chinese) {
      list.push({
        id: d.id,
        label: `【升小一】${d.title}`,
        lang: 'yue',
        items: d.items.map((it) => ({ word: it.word, sub: it.explain, icon: it.icon, audioKey: it.audioKey })),
      });
    }
    for (const c of tutoringZh) {
      list.push({
        id: c.id,
        label: `【${grade} 補習】${c.title}`,
        lang: 'yue',
        items: c.items.map((it) => ({ word: it.word, icon: it.icon, swatch: it.swatch, audioKey: it.audioKey })),
      });
    }
    for (const c of schoolZhReading) {
      list.push({
        id: c.id,
        label: `【${grade} 學校】${c.title}`,
        lang: 'yue',
        items: c.items.map((it) => ({ word: it.word, sub: it.explain, icon: it.icon, audioKey: it.audioKey })),
      });
    }
    for (const d of cambridgeData.decks) {
      list.push({
        id: d.id,
        label: `【Cambridge ${d.level === 'starters' ? 'Starters' : 'Movers'}】${d.titleZh} (${d.titleEn})`,
        lang: 'en',
        items: d.items.map((it) => ({ word: it.word, sub: it.meaningZh, icon: it.icon, audioKey: it.audioKey })),
      });
    }
    return list;
  }, [grade, tutoringZh, schoolZhReading]);

  // Adult long-press handlers (1.5s hold to open Adult Zone cleanly on touch & mouse)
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

  // Start 1-Tap Daily P1 Focus Warmup (5-bead sprint rotating P1 Chinese / Cambridge Starters / Maths!)
  const startDailyWarmup = () => {
    playWoodTap();
    const cycle = todayStamps.length % 3;
    if (cycle === 0) {
      const pool = p1Chinese.flatMap((d) => d.items);
      setRoute({
        name: 'play_zh_read',
        deckId: 'warmup-p1-zh',
        deckTitle: '今日熱身・升小一認字',
        items: pool,
        mode: 'mix',
        accent: 'var(--wood-zh)',
        accentLip: 'var(--wood-zh-lip)',
        accentSoft: 'var(--wood-zh-soft)',
        returnTo: 'home',
      });
    } else if (cycle === 1) {
      const startersPool = cambridgeData.decks
        .filter((d) => d.level === 'starters')
        .flatMap((d) => d.items);
      setRoute({
        name: 'play_cambridge',
        deckId: 'warmup-cambridge',
        deckTitle: '今日熱身・Cambridge 記憶',
        words: startersPool,
        mode: 'listen',
        returnTo: 'home',
      });
    } else {
      setRoute({
        name: 'play_math',
        deckId: 'warmup-math',
        deckTitle: '今日熱身・數學操作盤',
        config: { countMax: 15, bonds: [4, 5, 6], concepts: ['weight', 'size', 'length', 'quantity'] },
        mode: 'mix',
        returnTo: 'home',
      });
    }
  };

  const goShelf = (target: ShelfRouteName) => {
    setRoute({ name: target } as ViewRoute);
  };

  // =========================================================================
  // FULL-SCREEN ZERO-SCROLL EXERCISE STAGES
  // =========================================================================
  if (route.name === 'play_zh_read') {
    return (
      <ChineseReadingStage
        deckId={route.deckId}
        deckTitle={route.deckTitle}
        items={route.items}
        mode={route.mode}
        roundSize={settings.roundSize}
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
        config={route.config ?? undefined}
        mode={route.mode}
        roundSize={settings.roundSize}
        showBreathingBreak={showBreathingBreak}
        onRoundFinished={onRoundFinished}
        onExit={() => goShelf(route.returnTo)}
      />
    );
  }

  if (route.name === 'teacher') {
    return <TeacherStage decks={teacherDecks} onBack={() => setRoute({ name: 'home' })} />;
  }

  if (route.name === 'adult') {
    return (
      <AdultZone
        settings={settings}
        onUpdateSettings={updateSettings}
        onBack={() => setRoute({ name: 'home' })}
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
  // SUBJECT SHELVES
  // =========================================================================
  if (route.name === 'chinese') {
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
            <button className="wood-btn sm" onClick={() => setRoute({ name: 'home' })}>
              ← 返回教具架
            </button>
            <h1>中文認讀 & 筆順寫字（{grade}）</h1>
          </div>
        </div>

        <div className="filter-tabs">
          <button className={`filter-tab${zhTab === 'reading' ? ' active' : ''}`} onClick={() => setZhTab('reading')}>
            📖 學校認讀字卡（{schoolZhReading.length}）
          </button>
          <button className={`filter-tab${zhTab === 'writing' ? ' active' : ''}`} onClick={() => setZhTab('writing')}>
            ✍️ 逐筆互動寫字（{schoolZhWriting.length}）
          </button>
          <button className={`filter-tab${zhTab === 'p1' ? ' active' : ''}`} onClick={() => setZhTab('p1')}>
            ⭐ 升小一面試必認（{p1Chinese.length}）
          </button>
          {customZhDecks.length > 0 && (
            <button className={`filter-tab${zhTab === 'custom' ? ' active' : ''}`} onClick={() => setZhTab('custom')}>
              🏷️ 自訂字卡（{customZhDecks.length}）
            </button>
          )}
        </div>

        {zhTab !== 'writing' && (
          <div className="mode-picker-row">
            <span style={{ alignSelf: 'center', fontWeight: 800, fontSize: '0.9rem', color: 'var(--ink-secondary)' }}>
              練習玩法：
            </span>
            {([
              ['mix', '🎯 綜合交替（最護專注力）'],
              ['cards', '🪵 真人廣東話認字卡'],
              ['listen', '👂 聽聲拍木牌'],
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
                    returnTo: 'chinese',
                  });
                }}
              >
                <div className="deck-block-top">
                  <span className="deck-badge">第 {c.week ?? '•'} 週</span>
                  <span className="wood-chip">{c.items.length} 字</span>
                </div>
                <h3>{c.topic || c.title}</h3>
                <p>{c.items.slice(0, 5).map((i) => i.word).join(' · ')}</p>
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
                    returnTo: 'chinese',
                  });
                }}
              >
                <div className="deck-block-top">
                  <span className="deck-badge">第 {c.week ?? '•'} 週</span>
                  <span className="wood-chip">逐筆引導</span>
                </div>
                <h3>{c.items.map((i) => i.word).join('  ')}</h3>
                <p>{c.topic}</p>
              </button>
            ))}

          {zhTab === 'p1' &&
            p1Chinese.map((d) => (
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
                    returnTo: 'chinese',
                  });
                }}
              >
                <div className="deck-block-top">
                  <span className="deck-badge" style={{ fontSize: '1.25rem' }}>{d.icon}</span>
                  <span className="wood-chip">{d.items.length} 個必認詞</span>
                </div>
                <h3>{d.title}</h3>
                <p>{d.subtitle}</p>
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
                    returnTo: 'chinese',
                  });
                }}
              >
                <div className="deck-block-top">
                  <span className="deck-badge">🏷️</span>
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

  if (route.name === 'cambridge') {
    const decks = cambridgeData.decks.filter((d) => d.level === camLevel);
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
            <button className="wood-btn sm" onClick={() => setRoute({ name: 'home' })}>
              ← 返回教具架
            </button>
            <h1>Cambridge 英文記憶盒</h1>
          </div>
          <span className="wood-chip">
            已牢記 {memoryStats.camMastered} 字 · 待重溫 {memoryStats.camReview} 字
          </span>
        </div>

        <div className="filter-tabs">
          <button
            className={`filter-tab${camLevel === 'starters' ? ' active' : ''}`}
            onClick={() => setCamLevel('starters')}
          >
            🌱 Pre A1 Starters（9 主題）
          </button>
          <button
            className={`filter-tab${camLevel === 'movers' ? ' active' : ''}`}
            onClick={() => setCamLevel('movers')}
          >
            🚀 A1 Movers（6 主題）
          </button>
          <button
            className={`filter-tab${camLevel === 'speaking' ? ' active' : ''}`}
            onClick={() => setCamLevel('speaking')}
          >
            🎤 升小一面試：睇圖講英文
          </button>
        </div>

        {camLevel !== 'speaking' ? (
          <>
            <div className="mode-picker-row">
              <span style={{ alignSelf: 'center', fontWeight: 800, fontSize: '0.9rem', color: 'var(--ink-secondary)' }}>
                記憶訓練模式：
              </span>
              {([
                ['memory', '📦 記憶盒翻卡（間隔重複）'],
                ['listen', '👂 聽英式讀音拍木牌'],
                ['spell', '🧱 木字母積木拼字'],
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
            </div>

            <div className="deck-shelf">
              {decks.map((d) => (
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
                      returnTo: 'cambridge',
                    });
                  }}
                >
                  <div className="deck-block-top">
                    <span className="deck-badge" style={{ fontSize: '1.35rem' }}>{d.icon}</span>
                    <span className="wood-chip font-en">{d.items.length} words</span>
                  </div>
                  <h3>
                    {d.titleZh} <span className="font-en" style={{ color: 'var(--wood-en)' }}>{d.titleEn}</span>
                  </h3>
                  <p className="font-en">{d.items.slice(0, 5).map((i) => i.word).join(', ')}</p>
                </button>
              ))}
            </div>
          </>
        ) : (
          <div className="wood-panel" style={{ textAlign: 'center', padding: 28 }}>
            <div style={{ fontSize: '3.2rem', marginBottom: 8 }}>🎤</div>
            <h2 style={{ margin: '0 0 8px' }}>升小一英文面試：實景口語熱身（10 題）</h2>
            <p style={{ margin: '0 auto 18px', maxWidth: 520, color: 'var(--ink-secondary)' }}>
              結合自我介紹、屋企人、動物、書包、公園、幫忙做家務等升小一面試必問英文題，支援真實錄音播返俾小朋友聽！
            </p>
            <button
              className="wood-btn primary lg"
              onClick={() => {
                playWoodTap();
                setRoute({
                  name: 'play_speaking',
                  title: '升小一面試英文口語',
                  prompts: cambridgeData.p1Speaking,
                  returnTo: 'cambridge',
                });
              }}
            >
              ▶️ 開始 5 題面試口語熱身
            </button>
          </div>
        )}
      </div>
    );
  }

  if (route.name === 'english_phonics') {
    const phonicsItems =
      phonicsLesson === 'all'
        ? phonicsCourse.items
        : phonicsCourse.items.filter((it) => it.lessons?.includes(phonicsLesson));

    return (
      <div
        className="shelf-page"
        style={
          {
            '--accent': 'var(--wood-phonics)',
            '--accent-lip': 'var(--wood-phonics-lip)',
            '--accent-soft': 'var(--wood-phonics-soft)',
          } as React.CSSProperties
        }
      >
        <div className="subpage-bar">
          <div className="subpage-heading">
            <button className="wood-btn sm" onClick={() => setRoute({ name: 'home' })}>
              ← 返回教具架
            </button>
            <h1>Phonics Fun 1 & 學校英文（{grade}）</h1>
          </div>
        </div>

        {/* Phonics Fun 1 Featured Workbench */}
        <div className="wood-panel">
          <h2 style={{ margin: '0 0 10px', fontSize: '1.2rem' }}>
            🔤 Phonics Fun 1 拼讀工坊（先聽英式讀音，再解鎖選項）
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
          <div className="mode-picker-row">
            {([
              ['mix', '🎯 混合挑戰'],
              ['picture', '🖼️ 聽音揀圖'],
              ['word', '🔤 聽音揀字'],
              ['beginning', '🅰️ 搵起首字母'],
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
                  returnTo: 'english_phonics',
                });
              }}
            >
              ▶️ 開始 {settings.roundSize} 粒珠拼讀（{phonicsItems.length} 字庫）
            </button>
          </div>
        </div>

        <div className="shelf-section-label">
          <span>學校每週英文教材（{grade} · {schoolEnglish.length} 週）</span>
        </div>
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
                  exampleEn: it.explain || it.word,
                  icon: '📘',
                  level: 'starters',
                  spellable: !it.word.includes(' ') && it.word.length >= 3 && it.word.length <= 7,
                  audioKey: it.audioKey || '',
                  exampleAudioKey: it.audioKey || '',
                  zhAudioKey: it.meaningAudioKey || '',
                }));
                setRoute({
                  name: 'play_cambridge',
                  deckId: c.id,
                  deckTitle: c.topic || c.title,
                  words,
                  mode: 'memory',
                  returnTo: 'cambridge',
                });
              }}
            >
              <div className="deck-block-top">
                <span className="deck-badge">第 {c.week ?? '•'} 週</span>
                <span className="wood-chip font-en">{c.items.length} words</span>
              </div>
              <h3 className="font-en">{c.topic || c.title}</h3>
              <p className="font-en">{c.items.slice(0, 5).map((i) => i.word).join(', ')}</p>
            </button>
          ))}
        </div>
      </div>
    );
  }

  if (route.name === 'math') {
    return (
      <div
        className="shelf-page"
        style={
          {
            '--accent': 'var(--wood-math)',
            '--accent-lip': 'var(--wood-math-lip)',
            '--accent-soft': 'var(--wood-math-soft)',
          } as React.CSSProperties
        }
      >
        <div className="subpage-bar">
          <div className="subpage-heading">
            <button className="wood-btn sm" onClick={() => setRoute({ name: 'home' })}>
              ← 返回教具架
            </button>
            <h1>蒙特梭利數學操作盤（{grade}）</h1>
          </div>
        </div>

        <div className="mode-picker-row">
          <span style={{ alignSelf: 'center', fontWeight: 800, fontSize: '0.9rem', color: 'var(--ink-secondary)' }}>
            選擇操作教具：
          </span>
          {([
            ['mix', '🎯 綜合四合一'],
            ['count', '🍎 點住發光數數'],
            ['bond', '🧺 互動木籃分與合'],
            ['compare', '⚖️ 實物天平／大小比較'],
            ['sequence', '🔗 順倒數連連看'],
          ] as const).map(([m, lbl]) => (
            <button
              key={m}
              className={`wood-btn sm${mathMode === m ? ' primary' : ''}`}
              onClick={() => {
                playWoodTap();
                setMathMode(m);
              }}
            >
              {lbl}
            </button>
          ))}
        </div>

        <div className="deck-shelf">
          {schoolMath.map((c) => (
            <button
              key={c.id}
              className="deck-block"
              onClick={() => {
                playWoodTap();
                setRoute({
                  name: 'play_math',
                  deckId: c.id,
                  deckTitle: c.topic || c.title,
                  config: c.math,
                  mode: mathMode,
                  returnTo: 'math',
                });
              }}
            >
              <div className="deck-block-top">
                <span className="deck-badge">{c.week ? `第 ${c.week} 週` : '🧮'}</span>
                <span className="wood-chip">動手操作</span>
              </div>
              <h3>{c.topic || c.title}</h3>
              <p>{c.math?.description || c.title}</p>
            </button>
          ))}
        </div>
      </div>
    );
  }

  if (route.name === 'tutoring_p1') {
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
            <button className="wood-btn sm" onClick={() => setRoute({ name: 'home' })}>
              ← 返回教具架
            </button>
            <h1>補習字卡 & 升小一衝刺箱（{grade}）</h1>
          </div>
        </div>

        <div className="filter-tabs">
          <button
            className={`filter-tab${tutorTab === 'tutoring' ? ' active' : ''}`}
            onClick={() => setTutorTab('tutoring')}
          >
            📚 補習中文主題字卡（{tutoringZh.length} 組）
          </button>
          <button
            className={`filter-tab${tutorTab === 'p1' ? ' active' : ''}`}
            onClick={() => setTutorTab('p1')}
          >
            ⭐ 升小一面試必認詞彙（{p1Chinese.length} 組）
          </button>
        </div>

        <div className="mode-picker-row">
          {([
            ['mix', '🎯 綜合交替'],
            ['cards', '🪵 真人廣東話認字卡'],
            ['listen', '👂 聽聲拍木牌'],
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

        <div className="deck-shelf">
          {tutorTab === 'tutoring'
            ? tutoringZh.map((c) => (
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
                      accent: 'var(--wood-p1)',
                      accentLip: 'var(--wood-p1-lip)',
                      accentSoft: 'var(--wood-p1-soft)',
                      returnTo: 'tutoring_p1',
                    });
                  }}
                >
                  <div className="deck-block-top">
                    <span className="deck-badge">補習</span>
                    <span className="wood-chip">{c.items.length} 字</span>
                  </div>
                  <h3>{c.title}</h3>
                  <p>{c.items.slice(0, 6).map((i) => i.word).join(' · ')}</p>
                </button>
              ))
            : p1Chinese.map((d) => (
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
                      accent: 'var(--wood-p1)',
                      accentLip: 'var(--wood-p1-lip)',
                      accentSoft: 'var(--wood-p1-soft)',
                      returnTo: 'tutoring_p1',
                    });
                  }}
                >
                  <div className="deck-block-top">
                    <span className="deck-badge" style={{ fontSize: '1.3rem' }}>{d.icon}</span>
                    <span className="wood-chip">{d.items.length} 詞</span>
                  </div>
                  <h3>{d.title}</h3>
                  <p>{d.subtitle}</p>
                </button>
              ))}
        </div>
      </div>
    );
  }

  // =========================================================================
  // HOME: MONTESSORI WOODEN LEARNING SHELF
  // =========================================================================
  return (
    <div className="shelf-page">
      <header className="shelf-header">
        <div className="brand-mark">
          <div className="brand-emblem">
            <SeedboxEmblem />
          </div>
          <div>
            <h1 className="brand-title">木籽學堂</h1>
            <div className="brand-sub">SEEDBOX STUDIO · 蒙特梭利教具室</div>
          </div>
        </div>

        <div className="header-tools">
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
            aria-label="聲音開關"
            onClick={() => updateSettings({ ...settings, soundEnabled: !settings.soundEnabled })}
          >
            {settings.soundEnabled ? '🔊 真人語音' : '🔇 靜音'}
          </button>

          <button
            className="adult-gate-btn"
            onPointerDown={startAdultHold}
            onPointerUp={cancelAdultHold}
            onPointerLeave={cancelAdultHold}
            onPointerCancel={cancelAdultHold}
            title="長按 1.2 秒進入大人專區（防小朋友誤觸）"
          >
            <span className="adult-gate-fill" style={{ width: `${holdPct}%` }} />
            <span style={{ position: 'relative', zIndex: 1 }}>🔒 大人專區（長按）</span>
          </button>
        </div>
      </header>

      {/* Focus-First Daily 5-Bead Warmup Wooden Tray */}
      <section className="warmup-tray">
        <div>
          <div className="warmup-kicker">
            <span>🌱 升小一專注力微節奏</span>
            <span>·</span>
            <span>每次只需 {settings.roundSize} 粒木珠（約 2 分鐘）</span>
          </div>
          <h2 className="warmup-title">今日拎一粒木籽印仔！</h2>
          <p className="warmup-desc">
            真人廣東話與英國英語發音，一屏專心動手玩，無須捲頁、無雜亂干擾。
          </p>
          <div className="stamp-strip" aria-label="今日印仔進度">
            {[0, 1, 2, 3, 4].map((slot) => {
              const st = todayStamps[slot];
              return (
                <div key={slot} className={`stamp-slot${st ? ' earned' : ''}`} title={st?.deckTitle || '待收集印仔'}>
                  {st ? st.stampIcon : '·'}
                </div>
              );
            })}
            <span style={{ fontSize: '0.86rem', color: 'var(--ink-secondary)', fontWeight: 700, marginLeft: 4 }}>
              今日已儲 {todayStamps.length} 粒印仔
            </span>
          </div>
        </div>

        <button className="wood-btn primary lg" onClick={startDailyWarmup}>
          ▶️ 開始今日熱身（{settings.roundSize} 粒珠）
        </button>
      </section>

      <div className="shelf-section-label">
        <span>揀一個蒙特梭利教具箱</span>
        <span>{grade} 教材 · 已牢記中英 {memoryStats.zhMastered + memoryStats.camMastered} 字</span>
      </div>

      <main className="tray-grid">
        {/* 1. Chinese Reading & Writing */}
        <button
          className="activity-tray featured"
          style={
            {
              '--accent': 'var(--wood-zh)',
              '--accent-lip': 'var(--wood-zh-lip)',
              '--accent-soft': 'var(--wood-zh-soft)',
            } as React.CSSProperties
          }
          onClick={() => {
            playWoodTap();
            setRoute({ name: 'chinese' });
          }}
        >
          <div className="tray-well">
            <TrayIconChinese />
          </div>
          <div className="tray-meta">
            <h2>中文認讀 & 筆順寫字</h2>
            <p>真人廣東話語音認字、聽聲拍木牌、26 字逐筆發光寫字板。</p>
            <div className="tray-chips">
              <span className="wood-chip">{schoolZhReading.length} 週認讀</span>
              <span className="wood-chip">{schoolZhWriting.length} 週寫字</span>
              <span className="wood-chip">升小一必認</span>
            </div>
          </div>
        </button>

        {/* 2. Cambridge Starters & Movers Memory Studio */}
        <button
          className="activity-tray featured"
          style={
            {
              '--accent': 'var(--wood-en)',
              '--accent-lip': 'var(--wood-en-lip)',
              '--accent-soft': 'var(--wood-en-soft)',
            } as React.CSSProperties
          }
          onClick={() => {
            playWoodTap();
            setRoute({ name: 'cambridge' });
          }}
        >
          <div className="tray-well">
            <TrayIconCambridge />
          </div>
          <div className="tray-meta">
            <h2>Cambridge 英文記憶盒</h2>
            <p>Pre A1 Starters & A1 Movers 214 個生字，間隔記憶盒＋積木拼字＋面試錄音。</p>
            <div className="tray-chips">
              <span className="wood-chip font-en">Starters</span>
              <span className="wood-chip font-en">Movers</span>
              <span className="wood-chip">睇圖講英文</span>
            </div>
          </div>
        </button>

        {/* 3. Phonics Fun 1 & School English */}
        <button
          className="activity-tray wide"
          style={
            {
              '--accent': 'var(--wood-phonics)',
              '--accent-lip': 'var(--wood-phonics-lip)',
              '--accent-soft': 'var(--wood-phonics-soft)',
            } as React.CSSProperties
          }
          onClick={() => {
            playWoodTap();
            setRoute({ name: 'english_phonics' });
          }}
        >
          <div className="tray-well">
            <TrayIconPhonics />
          </div>
          <div className="tray-meta">
            <h2>Phonics & 學校英文</h2>
            <p>Phonics Fun 1 先聽音後揀、配實繪插畫與學校每週英文。</p>
            <div className="tray-chips">
              <span className="wood-chip">94 Phonics 字</span>
              <span className="wood-chip">{schoolEnglish.length} 週英文</span>
            </div>
          </div>
        </button>

        {/* 4. Montessori Math Manipulatives */}
        <button
          className="activity-tray wide"
          style={
            {
              '--accent': 'var(--wood-math)',
              '--accent-lip': 'var(--wood-math-lip)',
              '--accent-soft': 'var(--wood-math-soft)',
            } as React.CSSProperties
          }
          onClick={() => {
            playWoodTap();
            setRoute({ name: 'math' });
          }}
        >
          <div className="tray-well">
            <TrayIconMath />
          </div>
          <div className="tray-meta">
            <h2>蒙特梭利數學盤</h2>
            <p>點數發光報數、互動木籃分與合、實物天平輕重、連連看。</p>
            <div className="tray-chips">
              <span className="wood-chip">{schoolMath.length} 週概念</span>
              <span className="wood-chip">動手操作</span>
            </div>
          </div>
        </button>

        {/* 5. Tutoring + P1 Sprint */}
        <button
          className="activity-tray wide"
          style={
            {
              '--accent': 'var(--wood-p1)',
              '--accent-lip': 'var(--wood-p1-lip)',
              '--accent-soft': 'var(--wood-p1-soft)',
            } as React.CSSProperties
          }
          onClick={() => {
            playWoodTap();
            setRoute({ name: 'tutoring_p1' });
          }}
        >
          <div className="tray-well">
            <TrayIconP1 />
          </div>
          <div className="tray-meta">
            <h2>補習內容 & 升小一</h2>
            <p>完整保留全部 {tutoringZh.length} 組補習主題字卡（含顏色色板）與面試詞彙。</p>
            <div className="tray-chips">
              <span className="wood-chip">{tutoringZh.length} 組補習</span>
              <span className="wood-chip">50 面試詞</span>
            </div>
          </div>
        </button>

        {/* 6. Teacher Turn-Based Studio (Full-width cedar workbench strip) */}
        <button
          className="activity-tray"
          style={
            {
              gridColumn: 'span 12',
              '--accent': 'var(--wood-teacher)',
              '--accent-lip': 'var(--wood-teacher-lip)',
              '--accent-soft': 'var(--wood-teacher-soft)',
            } as React.CSSProperties
          }
          onClick={() => {
            playWoodTap();
            setRoute({ name: 'teacher' });
          }}
        >
          <div className="tray-well">
            <TrayIconTeacher />
          </div>
          <div className="tray-meta">
            <h2>老師輪流模式（1–4 位小朋友 · 免登入即開）</h2>
            <p>老師或家長帶領多位小朋友輪流認讀中文、補習字卡或 Cambridge 英文生字，即時記星同自動儲存紀錄。</p>
          </div>
        </button>
      </main>
    </div>
  );
};
