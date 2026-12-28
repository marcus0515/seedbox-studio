import React, { useState } from 'react';
import type { CourseDeck, Grade } from '../types';
import { playWoodTap } from '../lib/audio';
import type { MathWorldTopic } from './MathStage';

interface MathHubProps {
  grade: Grade;
  schoolMath: CourseDeck[];
  onStartMath: (params: {
    deckId: string;
    deckTitle: string;
    topic: MathWorldTopic;
    config?: CourseDeck['math'];
  }) => void;
  onBack: () => void;
}

const MATH_WORLDS: {
  id: MathWorldTopic;
  kicker: string;
  title: string;
  desc: string;
  badge: string;
  accent: string;
  svg: React.ReactNode;
}[] = [
  {
    id: 'train_seq',
    kicker: 'NUMBER SEQUENCE',
    title: '小火車順數與倒數',
    desc: '動畫蒸氣火車進站，搵出唔見咗嘅車廂號碼（1–50 順數／倒數）。',
    badge: '數感序列',
    accent: '#B84630',
    svg: (
      <svg viewBox="0 0 180 76" style={{ width: '100%', height: 68 }}>
        <line x1="8" y1="64" x2="172" y2="64" stroke="#B89B72" strokeWidth="4" />
        <rect x="14" y="32" width="40" height="24" rx="5" fill="#B84630" />
        <rect x="34" y="18" width="18" height="16" rx="3" fill="#C95E47" />
        <rect x="64" y="28" width="44" height="28" rx="6" fill="#2A5985" />
        <text x="86" y="48" textAnchor="middle" fill="#FFF" fontSize="16" fontWeight="700">12</text>
        <rect x="118" y="28" width="44" height="28" rx="6" fill="#FFFDF8" stroke="#B84630" strokeWidth="2.5" strokeDasharray="4 3" />
        <text x="140" y="48" textAnchor="middle" fill="#B84630" fontSize="16" fontWeight="700">?</text>
      </svg>
    ),
  },
  {
    id: 'birds_bond',
    kicker: 'NUMBER BONDS',
    title: '小鳥飛飛・分與合',
    desc: '動畫小鳥由左樹飛去右樹，睇住實物理解 3–10 嘅分與合。',
    badge: '必考分與合',
    accent: '#357554',
    svg: (
      <svg viewBox="0 0 180 76" style={{ width: '100%', height: 68 }}>
        <ellipse cx="42" cy="40" rx="30" ry="22" fill="#B8D4B8" />
        <ellipse cx="138" cy="40" rx="30" ry="22" fill="#C9DEC2" />
        <circle cx="90" cy="20" r="13" fill="#357554" />
        <text x="90" y="25" textAnchor="middle" fill="#FFF" fontSize="13" fontWeight="700">5</text>
        <line x1="82" y1="30" x2="54" y2="48" stroke="#8C7354" strokeWidth="2.5" />
        <line x1="98" y1="30" x2="126" y2="48" stroke="#8C7354" strokeWidth="2.5" />
        <circle cx="42" cy="42" r="7" fill="#C75138" />
        <circle cx="138" cy="42" r="7" fill="#2A5985" />
      </svg>
    ),
  },
  {
    id: 'pond_story',
    kicker: 'STORY + / −',
    title: '荷葉青蛙・動畫加減數',
    desc: '睇青蛙跳上荷葉（一共）或跳走落水（仲剩），專攻升小一應用題！',
    badge: '升小一應用題',
    accent: '#2E6D4D',
    svg: (
      <svg viewBox="0 0 180 76" style={{ width: '100%', height: 68 }}>
        <ellipse cx="90" cy="48" rx="78" ry="24" fill="#CBE3E8" />
        <ellipse cx="58" cy="48" rx="36" ry="15" fill="#89B98A" />
        <ellipse cx="126" cy="48" rx="34" ry="15" fill="#9BC69B" />
        <circle cx="52" cy="44" r="9" fill="#357554" />
        <circle cx="126" cy="34" r="9" fill="#4F9A6E" />
        <path d="M 86 24 Q 106 8 122 22" fill="none" stroke="#357554" strokeWidth="2.5" strokeDasharray="3 3" />
      </svg>
    ),
  },
  {
    id: 'compare_all',
    kicker: '5 CONCEPTS',
    title: '輕重・長短・高矮・大小・多少',
    desc: '5 個概念各有獨立動畫（公園搖搖板、生長鉛筆、積木塔、氣球、波子樽）。',
    badge: '5 大比較動畫',
    accent: '#C48322',
    svg: (
      <svg viewBox="0 0 180 76" style={{ width: '100%', height: 68 }}>
        <polygon points="90,42 76,66 104,66" fill="#B89B72" />
        <g transform="rotate(-12 90 42)">
          <rect x="24" y="38" width="132" height="8" rx="4" fill="#D5B582" stroke="#7A5E3A" strokeWidth="1.5" />
          <rect x="34" y="20" width="16" height="16" rx="3" fill="#C75138" />
          <rect x="52" y="20" width="16" height="16" rx="3" fill="#C75138" />
          <rect x="132" y="20" width="16" height="16" rx="3" fill="#2A5985" />
        </g>
      </svg>
    ),
  },
  {
    id: 'patterns',
    kicker: 'LOGIC PATTERNS',
    title: '彩珠規律推理（ABAB / ABC）',
    desc: '動畫彩珠順序串起，推理下一粒形狀同顏色，升小一面試必考邏輯！',
    badge: '升小一邏輯',
    accent: '#7A4E65',
    svg: (
      <svg viewBox="0 0 180 76" style={{ width: '100%', height: 68 }}>
        <circle cx="28" cy="38" r="14" fill="#C75138" />
        <rect x="54" y="24" width="28" height="28" rx="4" fill="#2A5985" />
        <circle cx="106" cy="38" r="14" fill="#C75138" />
        <rect x="134" y="24" width="28" height="28" rx="4" fill="#FFFDF8" stroke="#7A4E65" strokeWidth="2.5" strokeDasharray="4 3" />
        <text x="148" y="44" textAnchor="middle" fill="#7A4E65" fontSize="15" fontWeight="700">?</text>
      </svg>
    ),
  },
  {
    id: 'bus_queue',
    kicker: 'SPATIAL POSITION',
    title: '動物排隊・方位次序',
    desc: '可愛小動物排隊等校車，直接拍出「最前面」、「中間」、「最後面」。',
    badge: '空間方位',
    accent: '#267378',
    svg: (
      <svg viewBox="0 0 180 76" style={{ width: '100%', height: 68 }}>
        <rect x="12" y="24" width="54" height="30" rx="7" fill="#E5AE32" stroke="#96690E" strokeWidth="2" />
        <circle cx="26" cy="56" r="6" fill="#2A2017" />
        <circle cx="52" cy="56" r="6" fill="#2A2017" />
        <circle cx="92" cy="42" r="13" fill="#E8B8A8" stroke="#6E5242" strokeWidth="2" />
        <circle cx="124" cy="42" r="13" fill="#E6BC6E" stroke="#6E5242" strokeWidth="2" />
        <circle cx="156" cy="42" r="13" fill="#B88962" stroke="#6E5242" strokeWidth="2" />
      </svg>
    ),
  },
  {
    id: 'shapes',
    kicker: 'GEOMETRY',
    title: '形狀建築師',
    desc: '蒙特梭利幾何木框：辨認圓形、三角形、正方形、長方形同星形。',
    badge: '圖形認知',
    accent: '#2A5985',
    svg: (
      <svg viewBox="0 0 180 76" style={{ width: '100%', height: 68 }}>
        <circle cx="38" cy="38" r="18" fill="#C75138" />
        <polygon points="90,18 112,56 68,56" fill="#C48322" />
        <rect x="124" y="20" width="36" height="36" rx="5" fill="#2A5985" />
      </svg>
    ),
  },
  {
    id: 'garden_count',
    kicker: 'COUNTING 1–20',
    title: '摘士多啤梨點數',
    desc: '逐粒摘落木籃聽廣東話報數，建立一對一點數與數感。',
    badge: '點數報數',
    accent: '#C75138',
    svg: (
      <svg viewBox="0 0 180 76" style={{ width: '100%', height: 68 }}>
        {[34, 72, 110, 146].map((cx, i) => (
          <g key={i}>
            <circle cx={cx} cy="40" r="15" fill={i < 2 ? '#357554' : '#C75138'} />
            {i < 2 && (
              <text x={cx} y="46" textAnchor="middle" fill="#FFF" fontSize="14" fontWeight="700">
                {i + 1}
              </text>
            )}
          </g>
        ))}
      </svg>
    ),
  },
];

function describeWeekScenes(c: CourseDeck): string[] {
  const m = c.math;
  if (!m) return ['點數小花園'];
  if (m.type === 'counting') return ['摘士多啤梨點數'];
  if (m.type === 'compare_size') return ['氣球大小比較'];
  if (m.type === 'compare_height' || m.type === 'higher_lower') return ['積木塔高矮比較'];
  if (m.type === 'compare_length') return ['鉛筆長短比較'];
  if (m.type === 'position') return ['動物排隊方位'];
  if (m.type === 'shapes') return ['形狀建築師'];
  if (m.type === 'ordering') return ['順數小火車'];

  const tags: string[] = [];
  if (m.direction === 'backward') tags.push(`倒數火車 1–${m.countMax ?? 20}`);
  else if (m.direction === 'both') tags.push(`順／倒數火車 1–${m.countMax ?? 40}`);
  else if (m.direction === 'forward') tags.push(`順數火車 1–${m.countMax ?? 20}`);

  if (m.bonds && m.bonds.length > 0) tags.push(`小鳥分與合（${m.bonds.join('·')}）`);
  else if (m.bond && m.bond >= 3) tags.push(`小鳥分與合（${m.bond}）`);

  if (m.concepts?.includes('weight')) tags.push('搖搖板輕重');
  if (m.concepts?.includes('length')) tags.push('鉛筆長短');
  if (m.concepts?.includes('size')) tags.push('氣球大小');
  if (m.concepts?.includes('quantity')) tags.push('波子多少');
  if (m.height) tags.push('積木塔高矮');
  return tags.length > 0 ? tags : ['點數與數感'];
}

export const MathHub: React.FC<MathHubProps> = ({ grade, schoolMath, onStartMath, onBack }) => {
  const [tab, setTab] = useState<'worlds' | 'weeks'>('worlds');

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
          <button className="wood-btn sm" onClick={onBack}>
            ← 返回教具架
          </button>
          <h1>數學動畫樂園 · Math Studio（{grade}）</h1>
        </div>
      </div>

      <div className="filter-tabs">
        <button
          className={`filter-tab${tab === 'worlds' ? ' active' : ''}`}
          onClick={() => {
            playWoodTap();
            setTab('worlds');
          }}
        >
          8 大動畫數學主題（升小一能力）
        </button>
        <button
          className={`filter-tab${tab === 'weeks' ? ' active' : ''}`}
          onClick={() => {
            playWoodTap();
            setTab('weeks');
          }}
        >
          按學校每週進度（{grade} · {schoolMath.length} 單元）
        </button>
      </div>

      {tab === 'worlds' ? (
        <div className="deck-shelf" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(245px, 1fr))' }}>
          {MATH_WORLDS.map((w) => (
            <button
              key={w.id}
              className="deck-block"
              style={{ gap: 10, padding: '16px 18px' }}
              onClick={() => {
                playWoodTap();
                onStartMath({
                  deckId: `world-${w.id}`,
                  deckTitle: w.title,
                  topic: w.id,
                  config: { countMax: 20, bonds: [4, 5, 6, 7, 8, 10], direction: 'both' },
                });
              }}
            >
              <div
                style={{
                  width: '100%',
                  background: '#F5EFE4',
                  borderRadius: 12,
                  padding: '8px 6px',
                  border: '1.5px solid #E5D8C2',
                }}
              >
                {w.svg}
              </div>
              <div className="deck-block-top">
                <span className="tray-caption-kicker" style={{ color: w.accent }}>
                  {w.kicker}
                </span>
                <span className="wood-chip">{w.badge}</span>
              </div>
              <h3>{w.title}</h3>
              <p>{w.desc}</p>
            </button>
          ))}
        </div>
      ) : (
        <div className="deck-shelf" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(260px, 1fr))' }}>
          {schoolMath.map((c) => {
            const sceneTags = describeWeekScenes(c);
            return (
              <button
                key={c.id}
                className="deck-block"
                onClick={() => {
                  playWoodTap();
                  onStartMath({
                    deckId: c.id,
                    deckTitle: c.topic || c.title,
                    topic: 'week_auto',
                    config: c.math,
                  });
                }}
              >
                <div className="deck-block-top">
                  <span className="deck-badge">{c.week ? `第 ${c.week} 週` : `${grade} 單元`}</span>
                  <span className="wood-chip">精準對應本週</span>
                </div>
                <h3>{c.topic || c.title}</h3>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginTop: 2 }}>
                  {sceneTags.map((tag) => (
                    <span
                      key={tag}
                      style={{
                        fontSize: '0.78rem',
                        fontWeight: 700,
                        padding: '3px 8px',
                        borderRadius: 8,
                        background: '#F4EDE0',
                        color: 'var(--ink-secondary)',
                      }}
                    >
                      {tag}
                    </span>
                  ))}
                </div>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
};
