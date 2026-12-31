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
import { SeedboxEmblem } from './components/MontessoriIcons';
import type { ZhWordEntry } from './components/ChineseReadingStage';
import { ChineseSelfStudyStage } from './components/ChineseSelfStudyStage';
import { ChineseWritingStage } from './components/ChineseWritingStage';
import { CambridgeStage, SpeakingStage } from './components/CambridgeStage';
import { PhonicsStage, type PhonicsMode } from './components/PhonicsStage';
import { MathStage, type MathWorldTopic } from './components/MathStage';
import { MathHub } from './components/MathHub';
import { TeacherStage, type TeacherDeckOption } from './components/TeacherStage';
import { AdultZone } from './components/AdultZone';
import { LiveChineseTutorStage, type LiveDeckOption } from './components/LiveChineseTutorStage';
import { TrinityExamStage } from './components/TrinityExamStage';
import { LiveEnglishTutorStage, type EnglishLiveDeck } from './components/LiveEnglishTutorStage';
import { EnglishSelfStudyStage, type EnglishWordEntry } from './components/EnglishSelfStudyStage';
import { SYNTHETIC_PHONICS_GROUPS, type SyntheticSoundItem } from './data/syntheticPhonics';
import { TRINITY_GRADE1_MODULES } from './data/trinityGrade1';

const curriculum = curriculumRaw as unknown as CourseDeck[];
const cambridgeData = cambridgeRaw as unknown as {
  decks: CambridgeDeck[];
  p1Speaking: P1SpeakingPrompt[];
};
const p1Chinese = p1ChineseRaw as unknown as P1ChineseDeck[];

type ShelfRouteName =
  | 'home'
  | 'chinese'
  | 'cambridge'
  | 'english_phonics'
  | 'math'
  | 'tutoring_p1'
  | 'teacher'
  | 'adult';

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
      name: 'zh_week_hub';
      deckId: string;
      deckTitle: string;
      badge: string;
      items: ZhWordEntry[];
      returnTo: 'home' | 'chinese' | 'tutoring_p1' | 'adult';
    }
  | {
      name: 'play_zh_live';
      initialDeckId?: string;
      returnTo: 'home' | 'chinese' | 'tutoring_p1' | 'adult';
    }
  | {
      name: 'play_zh_self';
      deckId: string;
      deckTitle: string;
      badge?: string;
      items: ZhWordEntry[];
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
      name: 'en_deck_hub';
      deck: EnglishLiveDeck;
      badge: string;
      returnTo: 'home' | 'cambridge' | 'english_phonics' | 'adult';
    }
  | {
      name: 'play_en_live';
      deck: EnglishLiveDeck;
      badge: string;
      returnTo: 'home' | 'cambridge' | 'english_phonics' | 'adult';
    }
  | {
      name: 'play_en_self';
      deck: EnglishLiveDeck;
      badge: string;
      returnTo: 'home' | 'cambridge' | 'english_phonics' | 'adult';
    }
  | {
      name: 'play_trinity';
      initialTopicId?: string;
      returnTo: 'home' | 'cambridge' | 'english_phonics';
    }
  | {
      name: 'play_cambridge';
      deckId: string;
      deckTitle: string;
      words: CambridgeWord[];
      mode: 'memory' | 'listen' | 'spell';
      defaultHideHints?: boolean;
      returnTo: 'home' | 'cambridge' | 'english_phonics' | 'adult';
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
      topic: MathWorldTopic;
      config?: CourseDeck['math'];
      returnTo: 'home' | 'math';
    };

export const App: React.FC = () => {
  const [settings, setSettings] = useState<AppSettings>(() => loadSettings());
  const [route, setRoute] = useState<ViewRoute>({ name: 'home' });
  const [roundsThisSession, setRoundsThisSession] = useState(0);
  const [stampRefresh, setStampRefresh] = useState(0);

  // Sub-page controls
  const [zhTab, setZhTab] = useState<'reading' | 'writing' | 'p1' | 'custom'>('reading');
  const [enStudioTab, setEnStudioTab] = useState<'trinity' | 'phonics' | 'school' | 'cambridge'>('trinity');
  const [camSubLevel, setCamSubLevel] = useState<'starters' | 'movers'>('starters');
  const [tutorTab, setTutorTab] = useState<'tutoring' | 'p1'>('tutoring');

  // Adult 1.2s long-press lock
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

  const liveChineseDecks: LiveDeckOption[] = useMemo(() => {
    const list: LiveDeckOption[] = [];
    for (const c of schoolZhReading) {
      list.push({
        id: c.id,
        label: c.topic || c.title,
        badge: `${grade} 第 ${c.week ?? '•'} 週`,
        items: c.items,
      });
    }
    for (const c of tutoringZh) {
      list.push({
        id: c.id,
        label: c.topic || c.title,
        badge: `${grade} 補習`,
        items: c.items,
      });
    }
    for (const d of p1Chinese) {
      list.push({
        id: d.id,
        label: d.title,
        badge: '升小一',
        items: d.items,
      });
    }
    const customZh = loadCustomDecks().filter((d) => d.subject === 'chinese');
    for (const d of customZh) {
      list.push({
        id: d.id,
        label: d.title,
        badge: '自訂',
        items: d.items,
      });
    }
    return list;
  }, [grade, schoolZhReading, tutoringZh, stampRefresh]);

  const goShelf = (target: ShelfRouteName) => {
    setRoute({ name: target } as ViewRoute);
  };

  // =========================================================================
  // FULL-SCREEN WORK MAT EXERCISE STAGES
  // =========================================================================
  if (route.name === 'zh_week_hub') {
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
            <button
              className="wood-btn sm"
              onClick={() => {
                playWoodTap();
                goShelf(route.returnTo);
              }}
            >
              ← 返回
            </button>
            <h1>
              {route.badge} · {route.deckTitle}
            </h1>
          </div>
        </div>

        <div className="week-hub-shell">
          <section className="week-hub-header-card">
            <div className="live-setup-kicker">全組 {route.items.length} 個詞語 · 一次過全部讀晒</div>
            <h2>請揀今次訓練模式</h2>
            <div className="live-word-preview-strip">
              {route.items.map((it) => (
                <span key={it.word} className="wood-chip">
                  {it.word}
                </span>
              ))}
            </div>
          </section>

          <div className="week-hub-mode-grid">
            <button
              className="week-mode-card ai-primary"
              onClick={() => {
                playWoodTap();
                setRoute({
                  name: 'play_zh_live',
                  initialDeckId: route.deckId,
                  returnTo: route.returnTo,
                });
              }}
            >
              <div className="week-mode-top">
                <img
                  src="/assets/teacher/chan_a_idle.webp"
                  alt="AI 陳老師"
                  className="week-mode-avatar"
                />
                <div>
                  <span className="live-trial-pill">推薦 · 免撳掣對話</span>
                  <h3>AI 陳老師模式</h3>
                </div>
              </div>
              <p>
                親切香港陳老師用純正廣東話陪小朋友免撳掣一次過讀晒全組 {route.items.length} 個字；先等小朋友自己試讀，唔識會開圖片並用標準錄音室粵音帶讀重溫。
              </p>
              <span className="week-mode-cta">進入 AI 陳老師上堂 →</span>
            </button>

            <button
              className="week-mode-card self-study"
              onClick={() => {
                playWoodTap();
                setRoute({
                  name: 'play_zh_self',
                  deckId: route.deckId,
                  deckTitle: route.deckTitle,
                  badge: route.badge,
                  items: route.items,
                  returnTo: route.returnTo,
                });
              }}
            >
              <div className="week-mode-top">
                <div className="week-mode-icon-box">讀</div>
                <div>
                  <span className="wood-chip">零干擾 · 全組自讀</span>
                  <h3>學生自學模式</h3>
                </div>
              </div>
              <p>
                純字卡一次過讀晒全組 {route.items.length} 個字，唔會自動讀出答案；需要核對先點字卡聽標準香港廣東話全詞讀音，圖片解釋預設隱藏。
              </p>
              <span className="week-mode-cta">開始自己讀全組字 →</span>
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (route.name === 'play_zh_live') {
    return (
      <LiveChineseTutorStage
        decks={liveChineseDecks}
        initialDeckId={route.initialDeckId}
        onSwitchToSelfStudy={(deckId) => {
          const found = liveChineseDecks.find((d) => d.id === deckId);
          if (!found) return;
          setRoute({
            name: 'play_zh_self',
            deckId: found.id,
            deckTitle: found.label,
            badge: found.badge,
            items: found.items,
            returnTo: route.returnTo,
          });
        }}
        onLessonFinished={onRoundFinished}
        onExit={() => goShelf(route.returnTo)}
      />
    );
  }

  if (route.name === 'play_zh_self') {
    const hasAiDeck = liveChineseDecks.some((d) => d.id === route.deckId);
    return (
      <ChineseSelfStudyStage
        deckId={route.deckId}
        deckTitle={route.deckTitle}
        badge={route.badge}
        items={route.items}
        onSwitchToAiTeacher={
          hasAiDeck
            ? () =>
                setRoute({
                  name: 'play_zh_live',
                  initialDeckId: route.deckId,
                  returnTo: route.returnTo,
                })
            : undefined
        }
        onFinished={onRoundFinished}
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

  if (route.name === 'en_deck_hub') {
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
            <button
              className="wood-btn sm"
              onClick={() => {
                playWoodTap();
                goShelf(route.returnTo);
              }}
            >
              ← 返回英文課室
            </button>
            <h1>
              {route.badge} · {route.deck.label}
            </h1>
          </div>
        </div>

        <div className="week-hub-shell">
          <section className="week-hub-header-card">
            <div className="live-setup-kicker">
              Synthetic Phonics 系統 · 全組 {route.deck.words.length} 個英文字一次學晒
            </div>
            <h2>請揀今次英文訓練模式</h2>
            <div className="live-word-preview-strip">
              {route.deck.words.slice(0, 32).map((w) => (
                <span key={w.word} className="wood-chip font-en">
                  {w.word}
                </span>
              ))}
              {route.deck.words.length > 32 && (
                <span className="wood-chip">+{route.deck.words.length - 32} words</span>
              )}
            </div>
          </section>

          <div className="week-hub-mode-grid">
            <button
              className="week-mode-card ai-primary"
              onClick={() => {
                playWoodTap();
                setRoute({
                  name: 'play_en_live',
                  deck: route.deck,
                  badge: route.badge,
                  returnTo: route.returnTo,
                });
              }}
            >
              <div className="week-mode-top">
                <img
                  src="/assets/teacher/emma_a_idle.webp"
                  alt="AI Miss Emma"
                  className="week-mode-avatar"
                />
                <div>
                  <span className="live-trial-pill">推薦 · 免撳掣英式對話</span>
                  <h3>AI Miss Emma 外籍老師模式</h3>
                </div>
              </div>
              <p>
                英國女老師 Miss Emma 用純正英式英語陪小朋友免撳掣讀晒全組 {route.deck.words.length} 個字；先等小朋友自己試讀，唔識會打開實物圖同 Synthetic Phonics 純音拼讀示範。
              </p>
              <span className="week-mode-cta">進入 Miss Emma 英文課室 →</span>
            </button>

            <button
              className="week-mode-card self-study"
              onClick={() => {
                playWoodTap();
                setRoute({
                  name: 'play_en_self',
                  deck: route.deck,
                  badge: route.badge,
                  returnTo: route.returnTo,
                });
              }}
            >
              <div className="week-mode-top">
                <div className="week-mode-icon-box font-en">Aa</div>
                <div>
                  <span className="wood-chip">純音拼讀 · 語速可調</span>
                  <h3>學生自學模式（Synthetic Phonics）</h3>
                </div>
              </div>
              <p>
                先顯示完整英文字（唔會即刻自動讀），需要時先一撳斬開 Synthetic Phonics 英國純音慢慢拼讀（Blend），實物圖片預設收起，並可自由調較慢速／標準英式語速。
              </p>
              <span className="week-mode-cta">開始自己拼讀全組字 →</span>
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (route.name === 'play_en_live') {
    return (
      <LiveEnglishTutorStage
        deck={route.deck}
        onSwitchToSelfStudy={() =>
          setRoute({
            name: 'play_en_self',
            deck: route.deck,
            badge: route.badge,
            returnTo: route.returnTo,
          })
        }
        onExit={() => goShelf(route.returnTo)}
      />
    );
  }

  if (route.name === 'play_en_self') {
    return (
      <EnglishSelfStudyStage
        deckTitle={route.deck.label}
        subtitle={route.badge}
        words={route.deck.words}
        groupSounds={route.deck.groupSounds}
        onSwitchToAiTeacher={() =>
          setRoute({
            name: 'play_en_live',
            deck: route.deck,
            badge: route.badge,
            returnTo: route.returnTo,
          })
        }
        onExit={() => goShelf(route.returnTo)}
      />
    );
  }

  if (route.name === 'play_trinity') {
    return (
      <TrinityExamStage
        initialTopicId={route.initialTopicId}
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
            name: 'play_zh_self',
            deckId: 'review-weak-zh',
            deckTitle: '重溫未熟中文字',
            badge: '大人專區',
            items,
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
  // SUBJECT WORKBENCHES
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
            <h1>中文認讀（AI 陳老師 ＋ 自學）& 寫字（{grade}）</h1>
          </div>
          <span className="wood-chip">撳入任何一週即揀「AI 老師」或「自己讀」</span>
        </div>

        <div className="filter-tabs">
          <button className={`filter-tab${zhTab === 'reading' ? ' active' : ''}`} onClick={() => setZhTab('reading')}>
            學校每週認讀（{schoolZhReading.length} 週）
          </button>
          <button className={`filter-tab${zhTab === 'writing' ? ' active' : ''}`} onClick={() => setZhTab('writing')}>
            逐筆互動寫字（{schoolZhWriting.length}）
          </button>
          <button className={`filter-tab${zhTab === 'p1' ? ' active' : ''}`} onClick={() => setZhTab('p1')}>
            升小一面試必認（{p1Chinese.length}）
          </button>
          {customZhDecks.length > 0 && (
            <button className={`filter-tab${zhTab === 'custom' ? ' active' : ''}`} onClick={() => setZhTab('custom')}>
              自訂字卡（{customZhDecks.length}）
            </button>
          )}
        </div>

        <div className="deck-shelf">
          {zhTab === 'reading' &&
            schoolZhReading.map((c) => (
              <button
                key={c.id}
                className="deck-block"
                onClick={() => {
                  playWoodTap();
                  setRoute({
                    name: 'zh_week_hub',
                    deckId: c.id,
                    deckTitle: c.topic || c.title,
                    badge: `${grade} 第 ${c.week ?? '•'} 週`,
                    items: c.items,
                    returnTo: 'chinese',
                  });
                }}
              >
                <div className="deck-block-top">
                  <span className="deck-badge">第 {c.week ?? '•'} 週</span>
                  <span className="wood-chip">AI 老師 · 自學 · 全組 {c.items.length} 字</span>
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
                    name: 'zh_week_hub',
                    deckId: d.id,
                    deckTitle: d.title,
                    badge: '升小一面試必認',
                    items: d.items,
                    returnTo: 'chinese',
                  });
                }}
              >
                <div className="deck-block-top">
                  <span className="deck-badge">升小一</span>
                  <span className="wood-chip">AI 老師 · 自學 · 全組 {d.items.length} 詞</span>
                </div>
                <h3>{d.title}</h3>
                <p>{d.items.slice(0, 5).map((i) => i.word).join(' · ')}</p>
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
                    name: 'zh_week_hub',
                    deckId: d.id,
                    deckTitle: d.title,
                    badge: '自訂字卡',
                    items: d.items,
                    returnTo: 'chinese',
                  });
                }}
              >
                <div className="deck-block-top">
                  <span className="deck-badge">自訂</span>
                  <span className="wood-chip">AI 老師 · 自學 · 全組 {d.items.length} 字</span>
                </div>
                <h3>{d.title}</h3>
                <p>{d.items.slice(0, 6).map((i) => i.word).join(' · ')}</p>
              </button>
            ))}
        </div>
      </div>
    );
  }

  if (route.name === 'cambridge' || route.name === 'english_phonics') {
    const activeCamDecks = camSubLevel === 'starters' ? startersDecks : moversDecks;

    const openEnglishDeck = (
      id: string,
      label: string,
      badge: string,
      subtitle: string,
      words: EnglishWordEntry[],
      groupSounds?: SyntheticSoundItem[]
    ) => {
      playWoodTap();
      setRoute({
        name: 'en_deck_hub',
        badge,
        deck: { id, label, subtitle, words, groupSounds },
        returnTo: route.name,
      });
    };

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
            <h1>英文課室 · Miss Emma + Trinity Grade 1 + Synthetic Phonics</h1>
          </div>
          <span className="wood-chip">純正英式英語 · 42 純音系統 · 免撳掣傾偈</span>
        </div>

        <div className="filter-tabs">
          <button
            className={`filter-tab${enStudioTab === 'trinity' ? ' active' : ''}`}
            onClick={() => {
              playWoodTap();
              setEnStudioTab('trinity');
            }}
          >
            🏆 Trinity Grade 1 模擬面試（{TRINITY_GRADE1_MODULES.length}）
          </button>
          <button
            className={`filter-tab${enStudioTab === 'phonics' ? ' active' : ''}`}
            onClick={() => {
              playWoodTap();
              setEnStudioTab('phonics');
            }}
          >
            🔤 Synthetic Phonics 42 純音（7 組）
          </button>
          <button
            className={`filter-tab${enStudioTab === 'school' ? ' active' : ''}`}
            onClick={() => {
              playWoodTap();
              setEnStudioTab('school');
            }}
          >
            📖 學校每週英文 & Phonics Fun（{schoolEnglish.length + 1}）
          </button>
          <button
            className={`filter-tab${enStudioTab === 'cambridge' ? ' active' : ''}`}
            onClick={() => {
              playWoodTap();
              setEnStudioTab('cambridge');
            }}
          >
            📚 Cambridge Starters / Movers（{allCambridgeWords.length} 字）
          </button>
        </div>

        {enStudioTab === 'trinity' && (
          <div>
            <section className="trinity-banner-card">
              <img
                src="/assets/teacher/emma_a_idle.webp"
                alt="Miss Emma"
                className="trinity-banner-avatar"
              />
              <div className="trinity-banner-body">
                <div className="live-setup-kicker">
                  TRINITY COLLEGE LONDON · GESE GRADE 1（CEFR PRE-A1）
                </div>
                <h2>跟英國考官 Miss Emma 1 對 1 實景練口語</h2>
                <p>
                  涵蓋官方全部 7 大必考範疇（打招呼、課室指令、五官動作、動物、數字 1–20、顏色是非題、衣物及不規則眾數）。接受 1–2 字短答再溫柔示範靚句，幫小朋友自然開口講英文！
                </p>
                <button
                  className="wood-btn primary"
                  onClick={() => {
                    playWoodTap();
                    setRoute({
                      name: 'play_trinity',
                      initialTopicId: 'trinity-full-mock',
                      returnTo: route.name,
                    });
                  }}
                >
                  🏆 立即開始 5 分鐘全真模擬面試 →
                </button>
              </div>
            </section>

            <div className="deck-shelf" style={{ marginTop: 16 }}>
              {TRINITY_GRADE1_MODULES.map((m) => (
                <button
                  key={m.id}
                  className={`deck-block ${m.isFullMock ? 'trinity-featured' : ''}`}
                  onClick={() => {
                    playWoodTap();
                    setRoute({
                      name: 'play_trinity',
                      initialTopicId: m.id,
                      returnTo: route.name,
                    });
                  }}
                >
                  <div className="deck-block-top">
                    <span className="deck-badge">{m.badge}</span>
                    <span className="wood-chip">{m.durationLabel}</span>
                  </div>
                  <h3>{m.titleZh}</h3>
                  <p className="font-en" style={{ color: 'var(--wood-en)', fontWeight: 700, marginBottom: 4 }}>
                    {m.titleEn}
                  </p>
                  <p>{m.syllabusFocusZh}</p>
                </button>
              ))}
            </div>
          </div>
        )}

        {enStudioTab === 'phonics' && (
          <div className="deck-shelf">
            {SYNTHETIC_PHONICS_GROUPS.map((g) => (
              <button
                key={g.id}
                className="deck-block"
                onClick={() =>
                  openEnglishDeck(
                    g.id,
                    g.titleEn,
                    `Synthetic Phonics 第 ${g.groupNumber} 組`,
                    g.subtitleZh,
                    g.words.map((w) => ({
                      word: w.word,
                      meaningZh: w.meaningZh,
                      emoji: w.emoji,
                      picUrl: w.picUrl,
                      audioKey: w.audioKey,
                    })),
                    g.sounds
                  )
                }
              >
                <div className="deck-block-top">
                  <span className="deck-badge font-en">Group {g.groupNumber}</span>
                  <span className="wood-chip">AI 老師 · 自學 · {g.words.length} 拼讀詞</span>
                </div>
                <h3>{g.titleZh}</h3>
                <p>{g.subtitleZh}</p>
                <p className="font-en" style={{ marginTop: 6, fontWeight: 700, color: 'var(--wood-en)' }}>
                  {g.words.slice(0, 7).map((w) => w.word).join(' · ')}
                </p>
              </button>
            ))}
          </div>
        )}

        {enStudioTab === 'school' && (
          <div className="deck-shelf">
            {phonicsCourse && (
              <button
                className="deck-block"
                onClick={() =>
                  openEnglishDeck(
                    phonicsCourse.id,
                    'Phonics Fun 1（全冊合成拼讀）',
                    '學校 Phonics 課本',
                    `全冊 ${phonicsCourse.items.length} 個英文字，可隨時按需拆音拼讀`,
                    phonicsCourse.items.map((it) => ({
                      word: it.word,
                      meaningZh: it.meaning || it.explain || '',
                      audioKey: it.audioKey,
                      picUrl: it.picUrl || it.photo || null,
                    }))
                  )
                }
              >
                <div className="deck-block-top">
                  <span className="deck-badge">Phonics 課本</span>
                  <span className="wood-chip">AI 老師 · 自學 · {phonicsCourse.items.length} 字</span>
                </div>
                <h3 className="font-en">Phonics Fun 1</h3>
                <p className="font-en">{phonicsCourse.items.slice(0, 7).map((i) => i.word).join(', ')}</p>
              </button>
            )}
            {schoolEnglish.map((c) => (
              <button
                key={c.id}
                className="deck-block"
                onClick={() =>
                  openEnglishDeck(
                    c.id,
                    c.topic || c.title,
                    `${grade} 學校英文 · 第 ${c.week ?? '•'} 週`,
                    `全組 ${c.items.length} 個生字，支援 Synthetic Phonics 按需拆音與實物圖隱藏`,
                    c.items.map((it) => ({
                      word: it.word,
                      meaningZh: it.meaning || it.explain || '',
                      audioKey: it.audioKey,
                      picUrl: it.picUrl || it.photo || null,
                    }))
                  )
                }
              >
                <div className="deck-block-top">
                  <span className="deck-badge">第 {c.week ?? '•'} 週</span>
                  <span className="wood-chip">AI 老師 · 自學 · {c.items.length} 字</span>
                </div>
                <h3 className="font-en">{c.topic || c.title}</h3>
                <p className="font-en">{c.items.slice(0, 6).map((i) => i.word).join(', ')}</p>
              </button>
            ))}
          </div>
        )}

        {enStudioTab === 'cambridge' && (
          <>
            <div className="mode-picker-row">
              <span style={{ fontWeight: 800, fontSize: '0.88rem', color: 'var(--ink-secondary)' }}>
                Cambridge 官方級別：
              </span>
              <button
                className={`wood-btn sm${camSubLevel === 'starters' ? ' primary' : ''}`}
                onClick={() => {
                  playWoodTap();
                  setCamSubLevel('starters');
                }}
              >
                Pre A1 Starters（{startersDecks.length} 主題 · {startersWords.length} 字）
              </button>
              <button
                className={`wood-btn sm${camSubLevel === 'movers' ? ' primary' : ''}`}
                onClick={() => {
                  playWoodTap();
                  setCamSubLevel('movers');
                }}
              >
                A1 Movers（{moversDecks.length} 主題 · {moversWords.length} 字）
              </button>
            </div>

            <div className="deck-shelf">
              {activeCamDecks.map((d) => (
                <button
                  key={d.id}
                  className="deck-block"
                  onClick={() =>
                    openEnglishDeck(
                      d.id,
                      `${d.titleZh} · ${d.titleEn}`,
                      `Cambridge ${d.level === 'starters' ? 'Starters' : 'Movers'}`,
                      `官方完整主題共 ${d.items.length} 個單字 · Synthetic Phonics 拆音＋隱藏實物圖`,
                      d.items.map((it) => ({
                        word: it.word,
                        meaningZh: it.meaningZh,
                        audioKey: it.audioKey,
                        picUrl: it.picUrl || it.photo || null,
                      }))
                    )
                  }
                >
                  <div className="deck-block-top">
                    <span className="deck-badge font-en">
                      {d.level === 'starters' ? 'Starters' : 'Movers'}
                    </span>
                    <span className="wood-chip">AI 老師 · 自學 · {d.items.length} 字</span>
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
      </div>
    );
  }

  if (route.name === 'math') {
    return (
      <MathHub
        grade={grade}
        schoolMath={schoolMath}
        onBack={() => setRoute({ name: 'home' })}
        onStartMath={({ deckId, deckTitle, topic, config }) =>
          setRoute({
            name: 'play_math',
            deckId,
            deckTitle,
            topic,
            config,
            returnTo: 'math',
          })
        }
      />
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
            <h1>補習字卡 & 升小一面試衝刺（{grade}）</h1>
          </div>
          <span className="wood-chip">撳入任何主題即揀「AI 老師」或「自己讀」</span>
        </div>

        <div className="filter-tabs">
          <button
            className={`filter-tab${tutorTab === 'tutoring' ? ' active' : ''}`}
            onClick={() => setTutorTab('tutoring')}
          >
            補習中文主題字卡（{tutoringZh.length} 組）
          </button>
          <button
            className={`filter-tab${tutorTab === 'p1' ? ' active' : ''}`}
            onClick={() => setTutorTab('p1')}
          >
            升小一面試必認詞彙（{p1Chinese.length} 組）
          </button>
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
                      name: 'zh_week_hub',
                      deckId: c.id,
                      deckTitle: c.title,
                      badge: `${grade} 補習字卡`,
                      items: c.items,
                      returnTo: 'tutoring_p1',
                    });
                  }}
                >
                  <div className="deck-block-top">
                    <span className="deck-badge">補習字卡</span>
                    <span className="wood-chip">AI 老師 · 自學 · 全組 {c.items.length} 字</span>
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
                      name: 'zh_week_hub',
                      deckId: d.id,
                      deckTitle: d.title,
                      badge: '升小一面試必認',
                      items: d.items,
                      returnTo: 'tutoring_p1',
                    });
                  }}
                >
                  <div className="deck-block-top">
                    <span className="deck-badge">升小一</span>
                    <span className="wood-chip">AI 老師 · 自學 · 全組 {d.items.length} 詞</span>
                  </div>
                  <h3>{d.title}</h3>
                  <p>{d.items.slice(0, 5).map((i) => i.word).join(' · ')}</p>
                </button>
              ))}
        </div>
      </div>
    );
  }

  // =========================================================================
  // HOME: ARCHITECTURAL BIRCHWOOD MONTESSORI SHELF CABINET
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
            <div className="brand-sub">SEEDBOX STUDIO · MONTESSORI CABINET</div>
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
            {settings.soundEnabled ? '真人語音：開' : '靜音模式'}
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
            <span style={{ position: 'relative', zIndex: 1 }}>大人專區（長按）</span>
          </button>
        </div>
      </header>

      {/* Direct Training Entry Work Mat (Zero Bead-Saving Clutter) */}
      <section className="workmat-hero">
        <div>
          <div className="warmup-kicker">
            升小一中英雙語訓練 · AI 陳老師（廣東話）＋ Miss Emma（英式英語）
          </div>
          <h2 className="warmup-title">直接揀課堂開始練習</h2>
          <p className="warmup-desc">
            中文認讀（純正香港廣東話）同英文 Synthetic Phonics／Trinity Grade 1 模擬面試（純正英式英語）已經全面整合，免撳掣對話、唔儲珠仔、冇多餘干擾。
          </p>
        </div>

        <div className="hero-cta-group">
          <button
            className="wood-btn primary lg"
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
            中文每週訓練（AI 陳老師）→
          </button>
          <button
            className="wood-btn primary lg"
            style={
              {
                '--accent': 'var(--wood-en)',
                '--accent-lip': 'var(--wood-en-lip)',
                '--accent-soft': 'var(--wood-en-soft)',
              } as React.CSSProperties
            }
            onClick={() => {
              playWoodTap();
              setRoute({
                name: 'play_trinity',
                initialTopicId: 'trinity-full-mock',
                returnTo: 'home',
              });
            }}
          >
            🏆 Trinity Grade 1 模擬面試（Miss Emma）→
          </button>
          <button
            className="wood-btn soft"
            style={
              {
                '--accent': 'var(--wood-en)',
                '--accent-lip': 'var(--wood-en-lip)',
                '--accent-soft': 'var(--wood-en-soft)',
              } as React.CSSProperties
            }
            onClick={() => {
              playWoodTap();
              setEnStudioTab('phonics');
              setRoute({ name: 'cambridge' });
            }}
          >
            🔤 Synthetic Phonics & 英文詞庫 →
          </button>
        </div>
      </section>

      {/* SHELF TIER 1: Core Bilingual AI Classrooms */}
      <section className="cabinet-tier">
        <div className="tier-heading">
          <h2>第一層教具架 · 中英雙語 AI 課室</h2>
          <span>已牢記中英 {memoryStats.zhMastered + memoryStats.camMastered} 字</span>
        </div>

        <div className="shelf-row cols-2">
          <button
            className="studio-tray"
            style={{ '--accent': 'var(--wood-zh)' } as React.CSSProperties}
            onClick={() => {
              playWoodTap();
              setRoute({ name: 'chinese' });
            }}
          >
            <div className="tray-photo-frame">
              <img src="/assets/trays/tray_chinese_wood.webp" alt="蒙特梭利中文認讀與筆順教具盤" />
              <span className="tray-count-stamp">
                {schoolZhReading.length} 週認讀 · 26 字寫字
              </span>
            </div>
            <div className="tray-caption">
              <span className="tray-caption-kicker">CHINESE LITERACY · AI 陳老師與自學</span>
              <h3>中文認讀（AI 陳老師 ＋ 自學）& 寫字</h3>
              <p>每個週次直接提供「AI 陳老師對話上堂」同「學生全組自讀」，另保留逐筆互動寫字。</p>
            </div>
          </button>

          <button
            className="studio-tray"
            style={{ '--accent': 'var(--wood-en)' } as React.CSSProperties}
            onClick={() => {
              playWoodTap();
              setEnStudioTab('trinity');
              setRoute({ name: 'cambridge' });
            }}
          >
            <div className="tray-photo-frame">
              <img src="/assets/trays/tray_cambridge_alphabet.webp" alt="蒙特梭利英文 Synthetic Phonics 與 Cambridge 課室" />
              <span className="tray-count-stamp font-en">
                Trinity G1 · 42 Phonics · {allCambridgeWords.length} Words
              </span>
            </div>
            <div className="tray-caption">
              <span className="tray-caption-kicker">ENGLISH STUDIO · MISS EMMA BRITISH RP</span>
              <h3>英文課室（Miss Emma ＋ Synthetic Phonics）</h3>
              <p>
                Trinity Grade 1 模擬考官、英國 42 純音 Synthetic Phonics、學校每週英文同 Cambridge {allCambridgeWords.length} 字全面打通！
              </p>
            </div>
          </button>
        </div>
        <div className="wood-shelf-plank" aria-hidden="true" />
      </section>

      {/* SHELF TIER 2: Trinity Direct Entry, Math Apparatus, Tutoring & P1 */}
      <section className="cabinet-tier">
        <div className="tier-heading">
          <h2>第二層教具架 · Trinity 模擬考室、數棒與升小一衝刺</h2>
          <span>{grade} 學校課程完整同步</span>
        </div>

        <div className="shelf-row">
          <button
            className="studio-tray"
            style={{ '--accent': 'var(--wood-phonics)' } as React.CSSProperties}
            onClick={() => {
              playWoodTap();
              setRoute({
                name: 'play_trinity',
                initialTopicId: 'trinity-full-mock',
                returnTo: 'home',
              });
            }}
          >
            <div className="tray-photo-frame">
              <img
                src="/assets/teacher/emma_a_wave.webp"
                alt="Miss Emma Trinity GESE Grade 1 模擬面試考官"
                style={{ objectPosition: 'center 18%' }}
              />
              <span className="tray-count-stamp">7 大主題 · 5 分鐘模擬考</span>
            </div>
            <div className="tray-caption">
              <span className="tray-caption-kicker">TRINITY GESE GRADE 1 · LIVE EXAMINER</span>
              <h3>Trinity Level 1 外籍考官傾偈</h3>
              <p>英國女老師 Miss Emma 1 對 1 真人感對話，涵蓋打招呼、TPR 動作指令、顏色數字動物同不規則眾數。</p>
            </div>
          </button>

          <button
            className="studio-tray"
            style={{ '--accent': 'var(--wood-math)' } as React.CSSProperties}
            onClick={() => {
              playWoodTap();
              setRoute({ name: 'math' });
            }}
          >
            <div className="tray-photo-frame">
              <img src="/assets/trays/tray_math_rods.webp" alt="蒙特梭利紅藍數棒、金色珠與黃銅天平" />
              <span className="tray-count-stamp">8 大動畫數學世界</span>
            </div>
            <div className="tray-caption">
              <span className="tray-caption-kicker">ANIMATED MATH STUDIO</span>
              <h3>數學動畫樂園</h3>
              <p>火車順倒數、小鳥分與合、青蛙動畫加減數、5 大比較動畫、方位排隊、形狀與規律推理。</p>
            </div>
          </button>

          <button
            className="studio-tray"
            style={{ '--accent': 'var(--wood-p1)' } as React.CSSProperties}
            onClick={() => {
              playWoodTap();
              setRoute({ name: 'tutoring_p1' });
            }}
          >
            <div className="tray-photo-frame">
              <img src="/assets/trays/tray_p1_stamps.webp" alt="蒙特梭利木印仔與補習升小一字卡" />
              <span className="tray-count-stamp">
                {tutoringZh.length} 補習 · 50 面試詞
              </span>
            </div>
            <div className="tray-caption">
              <span className="tray-caption-kicker">TUTORING & P1 PREP</span>
              <h3>補習內容 & 升小一字卡</h3>
              <p>保留全部補習中文主題（顏色篇配蒙特梭利色板）＋ 升小一必認詞。</p>
            </div>
          </button>
        </div>
        <div className="wood-shelf-plank" aria-hidden="true" />
      </section>

      {/* SHELF TIER 3: Classroom Teacher Mode */}
      <section className="cabinet-tier">
        <div className="tier-heading">
          <h2>第三層教具架 · 課堂輪流木棋盤</h2>
          <span>免登入即開 · 自動同步紀錄</span>
        </div>

        <div className="shelf-row cols-1">
          <button
            className="studio-tray horizontal"
            style={{ '--accent': 'var(--wood-teacher)' } as React.CSSProperties}
            onClick={() => {
              playWoodTap();
              setRoute({ name: 'teacher' });
            }}
          >
            <div className="tray-photo-frame">
              <img src="/assets/trays/tray_teacher_pegs.webp" alt="蒙特梭利課堂木人棋與星星木牌" />
              <span className="tray-count-stamp">1–4 位學生</span>
            </div>
            <div className="tray-caption">
              <span className="tray-caption-kicker">CLASSROOM TURN-BASED STUDIO</span>
              <h3>老師輪流模式（免登入即用）</h3>
              <p>
                老師或家長帶領 1–4 位小朋友輪流練習學校中文、補習字卡、升小一必認詞或 Cambridge 770 官方生字，即時記星同步雲端。
              </p>
            </div>
          </button>
        </div>
        <div className="wood-shelf-plank" aria-hidden="true" />
      </section>
    </div>
  );
};
