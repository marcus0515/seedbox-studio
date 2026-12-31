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

const LEGACY_EXTRA_WORLDS: {
  id: MathWorldTopic;
  kicker: string;
  title: string;
  desc: string;
  badge: string;
}[] = [
  {
    id: 'compare_all',
    kicker: '5 CONCEPTS · LIGHT / LONG / TALL / BIG / MORE',
    title: '輕重・長短・高矮・大小・多少',
    desc: '5 大比較概念（搖搖板輕重、鉛筆長短、積木塔高矮、氣球大小、波子多少）。',
    badge: '第二階段升級預定',
  },
  {
    id: 'patterns',
    kicker: 'LOGIC PATTERNS',
    title: '彩珠規律推理（ABAB / ABC）',
    desc: '順序推理下一粒形狀同顏色，升小一面試邏輯熱身。',
    badge: '升小一邏輯',
  },
  {
    id: 'bus_queue',
    kicker: 'SPATIAL POSITION',
    title: '動物排隊・方位次序',
    desc: '辨認「最前面」、「中間」、「最後面」位置。',
    badge: '空間方位',
  },
  {
    id: 'shapes',
    kicker: 'GEOMETRY',
    title: '形狀建築師',
    desc: '辨認圓形、三角形、正方形、長方形同星形。',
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
  const [tab, setTab] = useState<'core' | 'weeks' | 'more'>('core');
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

  const openSchoolWeekSmart = (c: CourseDeck) => {
    playWoodTap();
    const m = c.math;
    // Route school weeks with Number Bonds or Counting straight into the new Bilingual CPA Lab!
    if (m && ((m.bonds && m.bonds.length > 0) || (m.bond && m.bond >= 3))) {
      onStartCpaLab({
        mode: 'bonds_cpa',
        deckId: c.id,
        deckTitle: `${c.week ? `第 ${c.week} 週 · ` : ''}${c.topic || c.title}`,
        config: m,
      });
      return;
    }
    if (m && (m.direction || m.type === 'ordering' || m.type === 'counting')) {
      onStartCpaLab({
        mode: 'numline_cpa',
        deckId: c.id,
        deckTitle: `${c.week ? `第 ${c.week} 週 · ` : ''}${c.topic || c.title}`,
        config: m,
      });
      return;
    }
    onStartLegacyMath({
      deckId: c.id,
      deckTitle: c.topic || c.title,
      topic: 'week_auto',
      config: c.math,
    });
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
          <h1>雙語蒙特梭利數學室 · Bilingual Math（{grade}）</h1>
        </div>
        <div className="math-lang-pills" role="group" aria-label="數學雙語模式">
          <button
            type="button"
            className={`math-lang-pill ${mathLang === 'zh' ? 'active' : ''}`}
            onClick={() => { playWoodTap(); onChangeMathLang('zh'); }}
          >
            🇭🇰 中文（陳老師）
          </button>
          <button
            type="button"
            className={`math-lang-pill ${mathLang === 'both' ? 'active' : ''}`}
            onClick={() => { playWoodTap(); onChangeMathLang('both'); }}
          >
            🇭🇰🇬🇧 中英雙語
          </button>
          <button
            type="button"
            className={`math-lang-pill ${mathLang === 'en' ? 'active' : ''}`}
            onClick={() => { playWoodTap(); onChangeMathLang('en'); }}
          >
            🇬🇧 EN (Miss Emma)
          </button>
        </div>
      </div>

      <div className="filter-tabs">
        <button
          className={`filter-tab${tab === 'core' ? ' active' : ''}`}
          onClick={() => { playWoodTap(); setTab('core'); }}
        >
          🌟 4 大核心雙語概念（CPA 動手＋AI 面試）
        </button>
        <button
          className={`filter-tab${tab === 'weeks' ? ' active' : ''}`}
          onClick={() => { playWoodTap(); setTab('weeks'); }}
        >
          📅 學校每週進度（{grade} · {schoolMath.length} 單元）
        </button>
        <button
          className={`filter-tab${tab === 'more' ? ' active' : ''}`}
          onClick={() => { playWoodTap(); setTab('more'); }}
        >
          🧩 其他主題（比較・方位・規律・圖形）
        </button>
      </div>

      {tab === 'core' && (
        <div className="math-core-stack">
          {/* HERO: Module 4 — Bilingual AI Math Tutor & HK P1 Interviewer */}
          <button
            type="button"
            className="math-ai-hero-card"
            onClick={() => {
              playWoodTap();
              onStartAiMath();
            }}
          >
            <div className="math-ai-hero-avatars">
              <img src="/assets/teacher/chan_a_idle.webp" alt="AI 陳老師" />
              <img src="/assets/teacher/emma_a_idle.webp" alt="AI Miss Emma" />
            </div>
            <div className="math-ai-hero-body">
              <span className="live-trial-pill">王牌模組 ④ · 廣東話陳老師 ↔ 英文 Miss Emma</span>
              <h3>AI 雙語數學對話＆升小一模擬面試</h3>
              <p>
                專攻香港雙語學校同升小一面試！支援<strong>純廣東話、純英文或雙語交替出題</strong>；答錯唔會直接開答案，而係即時亮起實物幫手引導小朋友自己數出原理！
              </p>
            </div>
            <span className="week-mode-cta">立即開始 AI 數學對話 →</span>
          </button>

          {/* 3 CORE CPA HANDS-ON STUDIOS */}
          <div className="math-cpa-grid">
            <button
              type="button"
              className="math-cpa-card"
              onClick={() => {
                playWoodTap();
                onStartCpaLab({
                  mode: 'bonds_cpa',
                  deckId: 'cpa-bonds-3-10',
                  deckTitle: '動手分與合（3–10）',
                  config: { bonds: [4, 5, 6, 7, 8, 9, 10] },
                });
              }}
            >
              <div className="math-cpa-card-top">
                <span className="deck-badge">核心 ① · CPA 三步</span>
                <span className="wood-chip font-en">Number Bonds 3–10</span>
              </div>
              <h3>🪵 動手分與合（木珠 → 學校工作紙）</h3>
              <p>
                唔靠 4 選 1 撞彩！先親手將蒙特梭利木珠分入左右木碗，同步亮起學校工作紙「分與合框」同橫式（<code>3 + ? = 7</code>），再進入工作紙實戰！
              </p>
              <span className="math-cpa-cta">開始動手分木珠 →</span>
            </button>

            <button
              type="button"
              className="math-cpa-card"
              onClick={() => {
                playWoodTap();
                onStartCpaLab({
                  mode: 'story_cpa',
                  deckId: 'cpa-story-real',
                  deckTitle: '實景加減應用題（一共・仲剩・多幾多）',
                });
              }}
            >
              <div className="math-cpa-card-top">
                <span className="deck-badge">核心 ② · 實景應用</span>
                <span className="wood-chip font-en">Story + / − / Compare</span>
              </div>
              <h3>🍎 實景加減應用題＆逆向思考</h3>
              <p>
                全真生活相片操練「一共 / altogether」、「仲剩 / left」、升小一必考「比一比多幾多 / how many more」同逆向填空，附帶雙語關鍵詞拆解！
              </p>
              <span className="math-cpa-cta">開始拆解應用題 →</span>
            </button>

            <button
              type="button"
              className="math-cpa-card"
              onClick={() => {
                playWoodTap();
                onStartCpaLab({
                  mode: 'numline_cpa',
                  deckId: 'cpa-numline-50',
                  deckTitle: '順數・倒數數線 & 十位個位棒（1–50）',
                  config: { countMax: 40, direction: 'both' },
                });
              }}
            >
              <div className="math-cpa-card-top">
                <span className="deck-badge">核心 ③ · 數感位值</span>
                <span className="wood-chip font-en">1–50 & Tens/Ones</span>
              </div>
              <h3>🚂 順倒數過十位 & 十位個位棒</h3>
              <p>
                專治倒數過十位（<code>21 → 20 → 19</code>）易卡關！配合蒙特梭利「金色十位棒＋個位木珠」親手砌數字，加上升小一快問 <em>before / between</em>！
              </p>
              <span className="math-cpa-cta">開始數線與位值 →</span>
            </button>
          </div>

          {/* BILINGUAL MATH KEYWORD BRIDGE WALL */}
          <section className="math-terms-panel">
            <div className="math-terms-header">
              <div>
                <h4>🇭🇰🇬🇧 中英雙語數學關鍵詞對照牆（解決雙語轉台唔明題目！）</h4>
                <p>點按「中」聽陳老師純正廣東話，點按「EN」聽 Miss Emma 純正英式發音：</p>
              </div>
            </div>
            <div className="math-terms-grid">
              {BILINGUAL_MATH_TERMS.map((term) => (
                <div key={term.id} className="math-term-card">
                  <div className="math-term-top">
                    <span className="math-term-symbol">{term.symbol}</span>
                    <div className="math-term-words">
                      <strong>{term.zh}</strong>
                      <span className="font-en">{term.en}</span>
                    </div>
                  </div>
                  <div className="math-term-tip">{term.tipZh}</div>
                  <div className="math-term-audio-row">
                    <button
                      type="button"
                      className={`term-audio-btn ${speakingTermId === `${term.id}:zh` ? 'speaking' : ''}`}
                      onClick={() => void playTermAudio(term.id, term.zh.split('/')[0].trim(), 'zh')}
                    >
                      🔊 中
                    </button>
                    <button
                      type="button"
                      className={`term-audio-btn en ${speakingTermId === `${term.id}:en` ? 'speaking' : ''}`}
                      onClick={() => void playTermAudio(term.id, term.en.split('/')[0].trim(), 'en')}
                    >
                      🔊 EN
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </section>

          {/* PARENT CONCEPT WEAKNESS RADAR */}
          {radarEntries.length > 0 && (
            <section className="math-radar-panel">
              <h4>📊 家長概念強弱雷達（一眼睇邊個 Concept 最需要重溫）</h4>
              <div className="math-radar-chips">
                {radarEntries.map(({ id, stat }) => {
                  const total = stat.correct + stat.wrong;
                  const pct = Math.round((stat.correct / Math.max(1, total)) * 100);
                  const needsWork = pct < 75;
                  return (
                    <div key={id} className={`math-radar-chip ${needsWork ? 'weak' : 'strong'}`}>
                      <span>{needsWork ? '⚠️ 待加強' : '✅ 已掌握'}</span>
                      <strong>{MATH_CONCEPT_LABELS[id].zh}</strong>
                      <small>{pct}% ({stat.correct}/{total})</small>
                    </div>
                  );
                })}
              </div>
            </section>
          )}
        </div>
      )}

      {tab === 'weeks' && (
        <div className="deck-shelf" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(270px, 1fr))' }}>
          {schoolMath.map((c) => {
            const m = c.math;
            const hasBonds = Boolean(m && ((m.bonds && m.bonds.length > 0) || (m.bond && m.bond >= 3)));
            const hasCount = Boolean(m && (m.direction || m.type === 'ordering' || m.type === 'counting'));
            return (
              <div key={c.id} className="deck-block" style={{ cursor: 'default' }}>
                <div className="deck-block-top">
                  <span className="deck-badge">{c.week ? `第 ${c.week} 週` : `${grade} 單元`}</span>
                  <span className="wood-chip">{hasBonds || hasCount ? '✨ 已接駁 CPA 雙語室' : '學校同步'}</span>
                </div>
                <h3>{c.topic || c.title}</h3>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginTop: 8 }}>
                  {hasBonds && (
                    <button
                      type="button"
                      className="pic-toggle-btn"
                      onClick={() =>
                        onStartCpaLab({
                          mode: 'bonds_cpa',
                          deckId: `${c.id}-bonds`,
                          deckTitle: `${c.week ? `第 ${c.week} 週 · ` : ''}分與合`,
                          config: m,
                        })
                      }
                    >
                      🪵 練本週分與合
                    </button>
                  )}
                  {hasCount && (
                    <button
                      type="button"
                      className="pic-toggle-btn"
                      onClick={() =>
                        onStartCpaLab({
                          mode: 'numline_cpa',
                          deckId: `${c.id}-count`,
                          deckTitle: `${c.week ? `第 ${c.week} 週 · ` : ''}順倒數數線`,
                          config: m,
                        })
                      }
                    >
                      🚂 練本週順／倒數
                    </button>
                  )}
                  {!hasBonds && !hasCount && (
                    <button
                      type="button"
                      className="pic-toggle-btn"
                      onClick={() => openSchoolWeekSmart(c)}
                    >
                      開始本週練習 →
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {tab === 'more' && (
        <div className="deck-shelf" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(260px, 1fr))' }}>
          {LEGACY_EXTRA_WORLDS.map((w) => (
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
      )}
    </div>
  );
};
