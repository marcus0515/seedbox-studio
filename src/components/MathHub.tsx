import React, { useMemo, useState } from 'react';
import type { CourseDeck, Grade } from '../types';
import {
  BILINGUAL_MATH_TERMS,
  loadMathConceptRadar,
  MATH_CONCEPT_LABELS,
  type MathConceptId,
  type MathLangMode,
} from '../data/bilingualMath';
import { playWoodTap } from '../lib/audio';
import { speakMathPrompt } from '../lib/mathTutor';
import type { CpaLabMode } from './BilingualMathLab';
import type { MathWorldTopic } from './MathStage';

interface MathHubProps {
  grade: Grade;
  schoolMath: CourseDeck[];
  mathLang: MathLangMode;
  onChangeMathLang: (lang: MathLangMode) => void;
  onStartCpaLab: (params: {
    mode: CpaLabMode;
    deckId: string;
    deckTitle: string;
    config?: CourseDeck['math'];
  }) => void;
  onStartAiMath: () => void;
  onStartLegacyMath: (params: {
    deckId: string;
    deckTitle: string;
    topic: MathWorldTopic;
    config?: CourseDeck['math'];
  }) => void;
  onBack: () => void;
}

const COMPARE_CONCEPT_META: Record<
  string,
  { topic: MathWorldTopic; label: string }
> = {
  weight: { topic: 'compare_weight', label: '⚖️ Light / Heavy' },
  length: { topic: 'compare_length', label: '📏 Longest / Shortest' },
  height: { topic: 'compare_height', label: '🏗️ Tall / Short' },
  size: { topic: 'compare_size', label: '🎈 Biggest / Smallest' },
  quantity: { topic: 'compare_quantity', label: '🫧 More / Less' },
};

const EXTRA_THEMES: {
  id: MathWorldTopic;
  kicker: string;
  title: string;
  desc: string;
  badge: string;
}[] = [
  {
    id: 'compare_all',
    kicker: 'LIGHT · LONG · TALL · BIG · MORE',
    title: 'Compare: Weight, Length, Height, Size & Quantity',
    desc: '輕重、長短、高矮、大小、多少 5 大概念（英文自動讀題）。',
    badge: '5 大比較',
  },
  {
    id: 'patterns',
    kicker: 'LOGIC PATTERNS',
    title: 'Patterns (ABAB / AAB / ABC)',
    desc: '彩珠規律推理，升小一面試邏輯練習。',
    badge: '規律推理',
  },
  {
    id: 'bus_queue',
    kicker: 'SPATIAL POSITION',
    title: 'Position: Front, Middle & Back',
    desc: '動物排隊辨認前、中、後位置。',
    badge: '空間方位',
  },
  {
    id: 'shapes',
    kicker: 'GEOMETRY',
    title: '2D Shapes Recognition',
    desc: 'Circle, Triangle, Square, Rectangle, Star 圖形辨認。',
    badge: '圖形認知',
  },
];

export const MathHub: React.FC<MathHubProps> = ({
  grade,
  schoolMath,
  mathLang,
  onChangeMathLang,
  onStartCpaLab,
  onStartAiMath,
  onStartLegacyMath,
  onBack,
}) => {
  // DEFAULT TAB: School Weekly Progress FIRST!
  const [tab, setTab] = useState<'weeks' | 'extra'>('weeks');
  const [speakingTermId, setSpeakingTermId] = useState<string | null>(null);

  const radarEntries = useMemo(() => {
    const raw = loadMathConceptRadar();
    return (Object.keys(raw) as MathConceptId[])
      .map((id) => ({ id, stat: raw[id]! }))
      .filter((x) => x.stat && x.stat.correct + x.stat.wrong > 0)
      .sort((a, b) => b.stat.wrong - a.stat.wrong);
  }, []);

  const playTermAudio = async (id: string, text: string, lang: 'zh' | 'en') => {
    playWoodTap();
    setSpeakingTermId(`${id}:${lang}`);
    try {
      await speakMathPrompt(text, lang, 1.0);
    } finally {
      setSpeakingTermId(null);
    }
  };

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
          <button className="wood-btn sm" onClick={() => { playWoodTap(); onBack(); }}>
            ← 返回教具架
          </button>
          <h1>英文優先數學室 · Montessori Math（{grade}）</h1>
        </div>
        <div className="math-lang-pills" role="group" aria-label="數學教學語言">
          <button
            type="button"
            className={`math-lang-pill ${mathLang === 'en' ? 'active' : ''}`}
            onClick={() => { playWoodTap(); onChangeMathLang('en'); }}
          >
            🇬🇧 English（預設）
          </button>
          <button
            type="button"
            className={`math-lang-pill ${mathLang === 'both' ? 'active' : ''}`}
            onClick={() => { playWoodTap(); onChangeMathLang('both'); }}
          >
            🇬🇧🇭🇰 英中對照
          </button>
          <button
            type="button"
            className={`math-lang-pill ${mathLang === 'zh' ? 'active' : ''}`}
            onClick={() => { playWoodTap(); onChangeMathLang('zh'); }}
          >
            🇭🇰 廣東話
          </button>
        </div>
      </div>

      <div className="filter-tabs">
        <button
          className={`filter-tab${tab === 'weeks' ? ' active' : ''}`}
          onClick={() => { playWoodTap(); setTab('weeks'); }}
        >
          📅 學校每週進度（{grade} · {schoolMath.length} 單元）
        </button>
        <button
          className={`filter-tab${tab === 'extra' ? ' active' : ''}`}
          onClick={() => { playWoodTap(); setTab('extra'); }}
        >
          🌟 其他延伸主題 & 升小一面試
        </button>
      </div>

      {/* TAB 1 (DEFAULT): SCHOOL WEEKLY PROGRESS FIRST */}
      {tab === 'weeks' && (
        <div className="math-core-stack">
          <div className="deck-shelf" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(290px, 1fr))' }}>
            {schoolMath.map((c) => {
              const m = c.math;
              const weekMatch = c.id.match(/week(\d+)/i);
              const weekNum = typeof c.week === 'number' ? c.week : weekMatch ? Number(weekMatch[1]) : null;
              const weekPrefix = weekNum ? `Week ${weekNum}` : c.title;
              const hasBonds = Boolean(m && ((m.bonds && m.bonds.length > 0) || (m.bond && m.bond >= 3)));
              const hasCount = Boolean(m && (m.direction || m.type === 'ordering' || m.type === 'counting'));
              const compareKeys = (m?.concepts || []).filter((k) => k in COMPARE_CONCEPT_META);
              if (m?.height && !compareKeys.includes('height')) compareKeys.push('height');

              const bondLabel =
                m?.bonds && m.bonds.length > 1
                  ? `${m.bonds[0]}–${m.bonds[m.bonds.length - 1]}`
                  : String(m?.bond || m?.bonds?.[0] || '');

              const countDirLabel =
                m?.direction === 'backward'
                  ? `Count Back 1–${m.countMax ?? 20}`
                  : m?.direction === 'both'
                    ? `Count On/Back 1–${m.countMax ?? 40}`
                    : `Count On 1–${m?.countMax ?? m?.maxNumber ?? 20}`;

              return (
                <div key={c.id} className="deck-block" style={{ cursor: 'default', gap: 10 }}>
                  <div className="deck-block-top">
                    <span className="deck-badge">
                      {weekNum ? `Week ${weekNum} · 第 ${weekNum} 週` : `${grade} 單元`}
                    </span>
                    <span className="wood-chip">🔊 Miss Emma 陪學</span>
                  </div>
                  <h3>{c.topic || c.title}</h3>

                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginTop: 4 }}>
                    {hasBonds && (
                      <button
                        type="button"
                        className="school-week-action-btn primary"
                        onClick={() => {
                          playWoodTap();
                          onStartCpaLab({
                            mode: 'bonds_cpa',
                            deckId: `${c.id}-bonds`,
                            deckTitle: `${weekPrefix} · Number Bonds (${bondLabel})`,
                            config: m,
                          });
                        }}
                      >
                        🪵 Number Bonds ({bondLabel})
                      </button>
                    )}

                    {hasCount && (
                      <button
                        type="button"
                        className="school-week-action-btn"
                        onClick={() => {
                          playWoodTap();
                          onStartCpaLab({
                            mode: 'numline_cpa',
                            deckId: `${c.id}-count`,
                            deckTitle: `${weekPrefix} · ${countDirLabel}`,
                            config: m,
                          });
                        }}
                      >
                        🚂 {countDirLabel}
                      </button>
                    )}

                    {compareKeys.map((ck) => {
                      const cm = COMPARE_CONCEPT_META[ck];
                      return (
                        <button
                          key={ck}
                          type="button"
                          className="school-week-action-btn"
                          onClick={() => {
                            playWoodTap();
                            onStartLegacyMath({
                              deckId: `${c.id}-${ck}`,
                              deckTitle: `${weekPrefix} · ${cm.label}`,
                              topic: cm.topic,
                              config: m,
                            });
                          }}
                        >
                          {cm.label}
                        </button>
                      );
                    })}

                    {!hasBonds && !hasCount && compareKeys.length === 0 && (
                      <button
                        type="button"
                        className="school-week-action-btn primary"
                        onClick={() => {
                          playWoodTap();
                          onStartLegacyMath({
                            deckId: c.id,
                            deckTitle: c.topic || c.title,
                            topic: 'week_auto',
                            config: c.math,
                          });
                        }}
                      >
                        ▶ Start Practice · 開始本週練習
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          {/* Compact AI Miss Emma English Math Tutor entry below School Weeks */}
          <button
            type="button"
            className="math-ai-hero-card"
            onClick={() => {
              playWoodTap();
              onStartAiMath();
            }}
          >
            <div className="math-ai-hero-avatars">
              <img src="/assets/teacher/emma_a_idle.webp" alt="AI Miss Emma" />
              <img src="/assets/teacher/chan_a_idle.webp" alt="AI 陳老師" />
            </div>
            <div className="math-ai-hero-body">
              <span className="live-trial-pill">🎙️ 英文優先 · Miss Emma 自動出題講解</span>
              <h3>AI Miss Emma 1-on-1 English Math Practice</h3>
              <p>
                一入去 Miss Emma 即刻用純正英式英語讀出數學題目（亦支援切換中英雙語或廣東話），答錯會打開實物教具一步步帶小朋友數！
              </p>
            </div>
            <span className="week-mode-cta">Start with Miss Emma →</span>
          </button>

          {radarEntries.length > 0 && (
            <section className="math-radar-panel">
              <h4>📊 家長概念強弱雷達（一眼睇邊個學校 Concept 最需要重溫）</h4>
              <div className="math-radar-chips">
                {radarEntries.map(({ id, stat }) => {
                  const total = stat.correct + stat.wrong;
                  const pct = Math.round((stat.correct / Math.max(1, total)) * 100);
                  const needsWork = pct < 75;
                  return (
                    <div key={id} className={`math-radar-chip ${needsWork ? 'weak' : 'strong'}`}>
                      <span>{needsWork ? '⚠️ 待加強' : '✅ 已掌握'}</span>
                      <strong>
                        {MATH_CONCEPT_LABELS[id].en} · {MATH_CONCEPT_LABELS[id].zh}
                      </strong>
                      <small>
                        {pct}% ({stat.correct}/{total})
                      </small>
                    </div>
                  );
                })}
              </div>
            </section>
          )}
        </div>
      )}

      {/* TAB 2: EXTRA THEMES, WORD PROBLEMS & P1 INTERVIEW */}
      {tab === 'extra' && (
        <div className="math-core-stack">
          <div className="math-cpa-grid">
            <button
              type="button"
              className="math-cpa-card"
              onClick={() => {
                playWoodTap();
                onStartCpaLab({
                  mode: 'story_cpa',
                  deckId: 'cpa-story-real',
                  deckTitle: 'Real-Life Story Problems (+ / − / How Many More)',
                });
              }}
            >
              <div className="math-cpa-card-top">
                <span className="deck-badge">實景應用題</span>
                <span className="wood-chip font-en">🔊 Auto-Read EN</span>
              </div>
              <h3>🍎 Story Problems (+ / − / How Many More)</h3>
              <p>
                全真生活相片操練 <em>altogether</em>、<em>left</em>、<em>how many more</em> 同逆向填空，自動讀題！
              </p>
              <span className="math-cpa-cta">Start Story Problems →</span>
            </button>

            <button
              type="button"
              className="math-cpa-card"
              onClick={() => {
                playWoodTap();
                onStartCpaLab({
                  mode: 'bonds_cpa',
                  deckId: 'cpa-bonds-3-10',
                  deckTitle: 'Hands-On Number Bonds (3–10)',
                  config: { bonds: [4, 5, 6, 7, 8, 9, 10] },
                });
              }}
            >
              <div className="math-cpa-card-top">
                <span className="deck-badge">綜合分與合</span>
                <span className="wood-chip font-en">3–10 Mixed</span>
              </div>
              <h3>🪵 Number Bonds 3–10 (Beads → Worksheet)</h3>
              <p>親手撥動木珠同步連結學校工作紙分與合框，鞏固 3–10 全部組合。</p>
              <span className="math-cpa-cta">Start Number Bonds →</span>
            </button>

            <button
              type="button"
              className="math-cpa-card"
              onClick={() => {
                playWoodTap();
                onStartCpaLab({
                  mode: 'numline_cpa',
                  deckId: 'cpa-numline-50',
                  deckTitle: 'Number Line 1–50 & Tens/Ones',
                  config: { countMax: 50, direction: 'both' },
                });
              }}
            >
              <div className="math-cpa-card-top">
                <span className="deck-badge">順倒數與位值</span>
                <span className="wood-chip font-en">1–50 & Tens/Ones</span>
              </div>
              <h3>🚂 Count On / Back & Tens/Ones Builder</h3>
              <p>專練過十位倒數（21 → 20 → 19）、<em>before / between</em> 同金色十位棒位值。</p>
              <span className="math-cpa-cta">Start Number Line →</span>
            </button>
          </div>

          <div className="deck-shelf" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(260px, 1fr))' }}>
            {EXTRA_THEMES.map((w) => (
              <button
                key={w.id}
                className="deck-block"
                style={{ gap: 10, padding: '16px 18px' }}
                onClick={() => {
                  playWoodTap();
                  onStartLegacyMath({
                    deckId: `world-${w.id}`,
                    deckTitle: w.title,
                    topic: w.id,
                    config: { countMax: 20, bonds: [4, 5, 6, 7, 8, 10], direction: 'both' },
                  });
                }}
              >
                <div className="deck-block-top">
                  <span className="tray-caption-kicker">{w.kicker}</span>
                  <span className="wood-chip">{w.badge}</span>
                </div>
                <h3>{w.title}</h3>
                <p>{w.desc}</p>
              </button>
            ))}
          </div>

          {/* Bilingual Math Vocabulary Wall */}
          <section className="math-terms-panel">
            <div className="math-terms-header">
              <div>
                <h4>🇬🇧🇭🇰 英中數學關鍵詞對照牆（點按即播 Miss Emma 英文／陳老師廣東話）</h4>
                <p>幫小朋友打通學校英文數學字眼同中文意思：</p>
              </div>
            </div>
            <div className="math-terms-grid">
              {BILINGUAL_MATH_TERMS.map((term) => (
                <div key={term.id} className="math-term-card">
                  <div className="math-term-top">
                    <span className="math-term-symbol">{term.symbol}</span>
                    <div className="math-term-words">
                      <strong className="font-en">{term.en}</strong>
                      <span>{term.zh}</span>
                    </div>
                  </div>
                  <div className="math-term-tip">{term.tipZh}</div>
                  <div className="math-term-audio-row">
                    <button
                      type="button"
                      className={`term-audio-btn en ${speakingTermId === `${term.id}:en` ? 'speaking' : ''}`}
                      onClick={() => void playTermAudio(term.id, term.en.split('/')[0].trim(), 'en')}
                    >
                      🔊 EN
                    </button>
                    <button
                      type="button"
                      className={`term-audio-btn ${speakingTermId === `${term.id}:zh` ? 'speaking' : ''}`}
                      onClick={() => void playTermAudio(term.id, term.zh.split('/')[0].trim(), 'zh')}
                    >
                      🔊 中
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </section>
        </div>
      )}
    </div>
  );
};
