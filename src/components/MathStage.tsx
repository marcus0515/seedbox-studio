import React, { useEffect, useMemo, useState } from 'react';
import type { MathConfig } from '../types';
import {
  playCantoneseNumber,
  playChimeGood,
  playGentleRetry,
  playRandomPraise,
  playSoftThud,
  playSystemPrompt,
  playWoodTap,
} from '../lib/audio';
import { awardRoundStamp, recordPracticeAttempt } from '../lib/storage';
import { FocusStage } from './FocusStage';

export type MathActivityMode = 'mix' | 'rods' | 'tenframe' | 'scale' | 'geoboard';

interface MathStageProps {
  deckId: string;
  deckTitle: string;
  config?: MathConfig;
  mode: MathActivityMode;
  roundSize: number;
  showBreathingBreak?: boolean;
  onRoundFinished?: () => void;
  onExit: () => void;
}

type MathTask =
  | { kind: 'rods'; total: number; left: number; missing: number; choices: number[] }
  | { kind: 'tenframe_count'; target: number; choices: number[] }
  | { kind: 'tenframe_bond'; total: number; given: number; missing: number }
  | { kind: 'scale'; askHeavy: boolean; leftW: number; rightW: number }
  | { kind: 'geoboard'; direction: 'forward' | 'backward'; ordered: number[]; pegs: { num: number; x: number; y: number }[] };

function randInt(lo: number, hi: number): number {
  return lo + Math.floor(Math.random() * (hi - lo + 1));
}

function renderRodSegments(length: number, unitPx = 28) {
  return (
    <div className="rod-bar" style={{ width: length * unitPx }}>
      {Array.from({ length }).map((_, i) => (
        <span key={i} className={`rod-seg ${i % 2 === 0 ? 'red' : 'blue'}`} style={{ width: unitPx }} />
      ))}
    </div>
  );
}

function generateMathRound(config: MathConfig | undefined, mode: MathActivityMode, roundSize: number): MathTask[] {
  const bonds = config?.bonds && config.bonds.length > 0 ? config.bonds : [config?.bond ?? 6];
  const dir = config?.direction === 'backward' ? 'backward' : 'forward';
  const maxNum = Math.min(config?.countMax ?? config?.maxNumber ?? 20, 30);

  const cycle: MathTask['kind'][] =
    mode === 'rods'
      ? ['rods']
      : mode === 'tenframe'
      ? ['tenframe_bond', 'tenframe_count']
      : mode === 'scale'
      ? ['scale']
      : mode === 'geoboard'
      ? ['geoboard']
      : ['rods', 'tenframe_bond', 'scale', 'geoboard', 'tenframe_count'];

  return Array.from({ length: roundSize }, (_, i) => {
    const kind = cycle[i % cycle.length];

    if (kind === 'rods') {
      const total = Math.max(4, Math.min(10, bonds[i % bonds.length] || randInt(5, 9)));
      const left = randInt(1, total - 1);
      const missing = total - left;
      const set = new Set<number>([missing]);
      while (set.size < 4) {
        set.add(randInt(1, Math.min(9, total)));
      }
      return { kind: 'rods', total, left, missing, choices: [...set].sort(() => Math.random() - 0.5) };
    }

    if (kind === 'tenframe_count') {
      const target = randInt(4, 10);
      const set = new Set<number>([target]);
      while (set.size < 4) set.add(randInt(2, 10));
      return { kind: 'tenframe_count', target, choices: [...set].sort(() => Math.random() - 0.5) };
    }

    if (kind === 'tenframe_bond') {
      const total = Math.max(4, Math.min(10, bonds[i % bonds.length] || randInt(5, 10)));
      const given = randInt(1, total - 1);
      return { kind: 'tenframe_bond', total, given, missing: total - given };
    }

    if (kind === 'scale') {
      let leftW = randInt(1, 5);
      let rightW = randInt(1, 5);
      while (leftW === rightW) rightW = randInt(1, 5);
      return { kind: 'scale', askHeavy: Math.random() < 0.6, leftW, rightW };
    }

    // Geoboard 5-peg sequence
    const start = randInt(1, Math.max(6, Math.min(18, maxNum - 4)));
    const asc = [start, start + 1, start + 2, start + 3, start + 4];
    const ordered = dir === 'backward' ? [...asc].reverse() : asc;
    const slots = [
      { x: 14, y: 28 },
      { x: 32, y: 72 },
      { x: 50, y: 25 },
      { x: 69, y: 70 },
      { x: 86, y: 30 },
    ];
    const shuffledNums = [...ordered].sort(() => Math.random() - 0.5);
    const pegs = shuffledNums.map((num, idx) => ({ num, x: slots[idx].x, y: slots[idx].y }));
    return { kind: 'geoboard', direction: dir, ordered, pegs };
  });
}

export const MathStage: React.FC<MathStageProps> = ({
  deckId,
  deckTitle,
  config,
  mode,
  roundSize,
  showBreathingBreak = false,
  onRoundFinished,
  onExit,
}) => {
  const [seed, setSeed] = useState(0);
  const tasks = useMemo(() => generateMathRound(config, mode, roundSize), [config, mode, roundSize, seed]);
  const [index, setIndex] = useState(0);
  const [completed, setCompleted] = useState(0);
  const [done, setDone] = useState(false);

  const [solved, setSolved] = useState(false);
  const [retryKey, setRetryKey] = useState<string | null>(null);
  const [placedRod, setPlacedRod] = useState<number | null>(null);
  const [countedWells, setCountedWells] = useState<number[]>([]);
  const [addedWells, setAddedWells] = useState<number[]>([]);
  const [pegChain, setPegChain] = useState<number[]>([]);
  const [whisper, setWhisper] = useState<{ text: string; tone?: 'good' | 'retry' }>({
    text: '動手操作蒙特梭利數學教具！',
  });

  const task = tasks[index];

  useEffect(() => {
    setIndex(0);
    setCompleted(0);
    setDone(false);
  }, [seed]);

  useEffect(() => {
    if (!task || done) return;
    setSolved(false);
    setRetryKey(null);
    setPlacedRod(null);
    setCountedWells([]);
    setAddedWells([]);
    setPegChain([]);

    if (task.kind === 'rods') {
      setWhisper({ text: `紅藍數棒：已經放咗長度 ${task.left}，揀一條數棒拼成總長度 ${task.total}！` });
      playSystemPrompt('math_rods');
    } else if (task.kind === 'tenframe_count') {
      setWhisper({ text: '十格木盤：逐粒點金色木珠報數，再拍出正確數字！' });
      playSystemPrompt('math_count');
    } else if (task.kind === 'tenframe_bond') {
      setWhisper({ text: `十格木盤分與合：已有 ${task.given} 粒紅珠，點空格放入金珠合成 ${task.total}！` });
      playSystemPrompt('math_tenframe');
    } else if (task.kind === 'scale') {
      setWhisper({
        text: task.askHeavy
          ? '黃銅木天平：直接拍落比較重嗰邊個銅秤盤！'
          : '黃銅木天平：直接拍落比較輕嗰邊個銅秤盤！',
      });
      playSystemPrompt(task.askHeavy ? 'math_heavy' : 'math_light');
    } else if (task.kind === 'geoboard') {
      setWhisper({
        text:
          task.direction === 'backward'
            ? '木釘連線板（倒數）：由大至細逐粒點木釘拉線！'
            : '木釘連線板（順數）：由細至大逐粒點木釘拉線！',
      });
      playSystemPrompt('math_geoboard');
    }
  }, [index, task, done]);

  const completeTask = (label: string) => {
    if (solved) return;
    setSolved(true);
    playChimeGood();
    playRandomPraise('yue');
    recordPracticeAttempt({
      mode: `math_${task?.kind}`,
      deckId,
      deckTitle,
      domain: 'chinese',
      itemKey: `math:${deckId}:${label}`,
      itemLabel: label,
      correct: true,
    });

    const nextDone = completed + 1;
    setCompleted(nextDone);
    setTimeout(() => {
      if (index + 1 >= tasks.length) {
        setDone(true);
        awardRoundStamp('math', deckTitle, '數');
        onRoundFinished?.();
      } else {
        setIndex(index + 1);
      }
    }, 1050);
  };

  // 1. Montessori Number Rods handler
  const handlePickRod = (len: number) => {
    if (!task || task.kind !== 'rods' || solved) return;
    if (len === task.missing) {
      setPlacedRod(len);
      setWhisper({ text: `拼得好準！${task.left} ＋ ${len} ＝ ${task.total}！`, tone: 'good' });
      completeTask(`數棒 ${task.left}+${len}=${task.total}`);
    } else {
      playSoftThud();
      setRetryKey(`rod-${len}`);
      setWhisper({ text: `呢條係長度 ${len}，數下仲差幾多格先夠 ${task.total}！`, tone: 'retry' });
      playGentleRetry('yue');
      setTimeout(() => setRetryKey(null), 500);
    }
  };

  // 2a. Ten-Frame Tap-to-Count handler
  const handleTenFrameCountWell = (wellIdx: number) => {
    if (!task || task.kind !== 'tenframe_count' || solved || wellIdx >= task.target) return;
    if (countedWells.includes(wellIdx)) return;
    const next = [...countedWells, wellIdx];
    setCountedWells(next);
    playWoodTap();
    playCantoneseNumber(next.length);
  };

  const handleTenFrameCountAnswer = (n: number) => {
    if (!task || task.kind !== 'tenframe_count' || solved) return;
    if (n === task.target) {
      setWhisper({ text: `數得好準！十格木盤入面有 ${task.target} 粒金珠！`, tone: 'good' });
      completeTask(`十格盤數數 ${task.target}`);
    } else {
      playSoftThud();
      setRetryKey(`cnt-${n}`);
      setWhisper({ text: '再點金色木珠慢慢數多次，上面一排係 5 粒呀！', tone: 'retry' });
      playGentleRetry('yue');
      setTimeout(() => setRetryKey(null), 500);
    }
  };

  // 2b. Ten-Frame Number Bond Drop Beads handler
  const handleToggleBondWell = (wellIdx: number) => {
    if (!task || task.kind !== 'tenframe_bond' || solved || wellIdx < task.given) return;
    let next: number[];
    if (addedWells.includes(wellIdx)) {
      next = addedWells.filter((x) => x !== wellIdx);
      playWoodTap();
    } else {
      next = [...addedWells, wellIdx];
      playWoodTap();
      playCantoneseNumber(task.given + next.length);
    }
    setAddedWells(next);
    if (task.given + next.length === task.total) {
      setWhisper({
        text: `啱晒！${task.given} 粒紅珠 ＋ ${next.length} 粒金珠 ＝ ${task.total}！`,
        tone: 'good',
      });
      completeTask(`十格盤分與合 ${task.total}`);
    }
  };

  // 3. Brass & Oak Balance Scale direct pan click
  const handlePanClick = (side: 'left' | 'right') => {
    if (!task || task.kind !== 'scale' || solved) return;
    const leftWins = task.askHeavy ? task.leftW > task.rightW : task.leftW < task.rightW;
    const isRight = (side === 'left' && leftWins) || (side === 'right' && !leftWins);
    if (isRight) {
      setWhisper({
        text: `觀察得好好！左邊 ${task.leftW} 塊，右邊 ${task.rightW} 塊！`,
        tone: 'good',
      });
      completeTask('黃銅天平輕重');
    } else {
      playSoftThud();
      setRetryKey(side);
      setWhisper({ text: '望下天平邊一邊壓低咗落去，再拍秤盤試一次！', tone: 'retry' });
      playGentleRetry('yue');
      setTimeout(() => setRetryKey(null), 500);
    }
  };

  // 4. Geoboard Peg Sequence handler
  const handlePegTap = (num: number) => {
    if (!task || task.kind !== 'geoboard' || solved || pegChain.includes(num)) return;
    const expected = task.ordered[pegChain.length];
    if (num === expected) {
      const next = [...pegChain, num];
      setPegChain(next);
      playWoodTap();
      playCantoneseNumber(num);
      if (next.length === task.ordered.length) {
        setWhisper({ text: `靚呀！完成連線：${task.ordered.join(' → ')}`, tone: 'good' });
        completeTask(`木釘板數列 ${task.ordered[0]}-${task.ordered[task.ordered.length - 1]}`);
      }
    } else {
      playSoftThud();
      setWhisper({ text: `下一粒木釘應該係 ${expected}，搵下 ${expected} 喺邊！`, tone: 'retry' });
    }
  };

  return (
    <FocusStage
      title={deckTitle}
      accent="var(--wood-math)"
      accentLip="var(--wood-math-lip)"
      accentSoft="var(--wood-math-soft)"
      totalBeads={tasks.length}
      completedBeads={completed}
      done={done}
      stampIcon="數"
      summaryText={`完成 ${deckTitle} 蒙特梭利實物數學操作！`}
      showBreathingBreak={showBreathingBreak}
      onExit={onExit}
      onPlayAgain={() => setSeed((s) => s + 1)}
    >
      {task && (
        <div className={`whisper-bar${whisper.tone ? ` ${whisper.tone}` : ''}`}>{whisper.text}</div>
      )}

      {/* 1. MONTESSORI RED & BLUE NUMBER RODS */}
      {task?.kind === 'rods' && (
        <>
          <div className="rod-track-board">
            <div className="rod-row-label">
              <span>目標數棒（長度 {task.total}）</span>
              <span className="font-en">{task.total}</span>
            </div>
            <div className="rod-groove" style={{ width: 'fit-content', maxWidth: '100%' }}>
              {renderRodSegments(task.total, 26)}
            </div>

            <div className="rod-row-label">
              <span>
                你嘅拼合軌道（{task.left} ＋ {placedRod ?? '?'} ＝ {task.total}）
              </span>
            </div>
            <div className="rod-groove" style={{ width: 'fit-content', maxWidth: '100%' }}>
              {renderRodSegments(task.left, 26)}
              {placedRod ? (
                renderRodSegments(placedRod, 26)
              ) : (
                <div className="rod-missing-slot" style={{ width: task.missing * 26 }}>
                  ?
                </div>
              )}
            </div>
          </div>

          <div className="rod-choice-rack">
            {task.choices.map((len) => (
              <button
                key={len}
                className={`rod-choice-btn${solved && len === task.missing ? ' correct' : ''}${
                  retryKey === `rod-${len}` ? ' retry' : ''
                }`}
                onClick={() => handlePickRod(len)}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', width: '100%', fontSize: '0.86rem', fontWeight: 800, color: 'var(--ink-secondary)' }}>
                  <span>紅藍數棒</span>
                  <span className="font-en">長度 {len}</span>
                </div>
                <div style={{ height: 32, display: 'flex', alignItems: 'center' }}>
                  {renderRodSegments(len, 22)}
                </div>
              </button>
            ))}
          </div>
        </>
      )}

      {/* 2a. TEN-FRAME TAP-TO-COUNT GOLDEN BEADS */}
      {task?.kind === 'tenframe_count' && (
        <>
          <div className="tenframe-wood">
            {Array.from({ length: 10 }).map((_, idx) => {
              const hasBead = idx < task.target;
              const order = countedWells.indexOf(idx);
              return (
                <button
                  key={idx}
                  type="button"
                  className={`tenframe-well${hasBead ? ' clickable' : ''}`}
                  onClick={() => handleTenFrameCountWell(idx)}
                >
                  {hasBead && (
                    <span className={`montessori-bead gold${order !== -1 ? ' counted' : ''}`}>
                      {order !== -1 ? order + 1 : ''}
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          <div className="choice-grid cols-4">
            {task.choices.map((n) => (
              <button
                key={n}
                className={`choice-tile font-en${solved && n === task.target ? ' correct' : ''}${
                  retryKey === `cnt-${n}` ? ' retry' : ''
                }`}
                onClick={() => handleTenFrameCountAnswer(n)}
              >
                {n}
              </button>
            ))}
          </div>
        </>
      )}

      {/* 2b. TEN-FRAME INTERACTIVE NUMBER BOND BEAD DROP */}
      {task?.kind === 'tenframe_bond' && (
        <>
          <div style={{ display: 'flex', alignItems: 'center', gap: 14, flexWrap: 'wrap', justifyContent: 'center' }}>
            <span className="wood-chip" style={{ fontSize: '1.05rem', padding: '7px 16px' }}>
              目標合成 <strong className="font-en" style={{ fontSize: '1.35rem', marginLeft: 4 }}>{task.total}</strong>
            </span>
            <span style={{ fontWeight: 800, color: 'var(--ink-secondary)' }}>
              紅珠 <span className="font-en">{task.given}</span> ＋ 金珠{' '}
              <span className="font-en" style={{ color: 'var(--wood-gold-lip)' }}>{addedWells.length}</span> ＝{' '}
              <span className="font-en">{task.given + addedWells.length}</span>
            </span>
          </div>

          <div className="tenframe-wood">
            {Array.from({ length: 10 }).map((_, idx) => {
              const isGiven = idx < task.given;
              const isAdded = addedWells.includes(idx);
              return (
                <button
                  key={idx}
                  type="button"
                  className={`tenframe-well${!isGiven ? ' clickable' : ''}`}
                  onClick={() => handleToggleBondWell(idx)}
                  aria-label={isGiven ? '已有紅珠' : isAdded ? '拎走金珠' : '放入金珠'}
                >
                  {isGiven && <span className="montessori-bead terracotta" />}
                  {isAdded && <span className="montessori-bead gold counted" />}
                </button>
              );
            })}
          </div>

          <div className="stage-actions">
            <button
              className="wood-btn sm"
              disabled={addedWells.length === 0 || solved}
              onClick={() => {
                playWoodTap();
                setAddedWells([]);
              }}
            >
              清空金珠重擺
            </button>
          </div>
        </>
      )}

      {/* 3. BRASS & OAK DIRECT-TOUCH BALANCE SCALE (weights sit ON the actual pans!) */}
      {task?.kind === 'scale' && (
        <div style={{ width: 'min(100%, 660px)', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 10 }}>
          <svg viewBox="0 0 520 310" style={{ width: '100%', maxHeight: '50vh', overflow: 'visible' }}>
            {/* Oak base & vertical pillar */}
            <rect x="176" y="274" width="168" height="22" rx="8" fill="#C4A578" stroke="#8C6E44" strokeWidth="2.5" />
            <rect x="248" y="84" width="24" height="192" rx="6" fill="#D5BA90" stroke="#8C6E44" strokeWidth="2.5" />

            {/* Tilted Brass Beam + Hanging Pans */}
            <g
              style={{
                transformOrigin: '260px 92px',
                transform: `rotate(${task.leftW > task.rightW ? -12 : 12}deg)`,
                transition: 'transform 0.65s cubic-bezier(0.34, 1.56, 0.64, 1)',
              }}
            >
              <rect x="78" y="86" width="364" height="12" rx="6" fill="#B58932" stroke="#7E5D1A" strokeWidth="2" />
              <circle cx="260" cy="92" r="13" fill="#D6A94A" stroke="#7E5D1A" strokeWidth="2.5" />

              {/* LEFT HANGING PAN (Direct clickable!) */}
              <g
                onClick={() => handlePanClick('left')}
                style={{ cursor: 'pointer' }}
                role="button"
                aria-label="拍左邊秤盤"
              >
                <line x1="108" y1="98" x2="62" y2="194" stroke="#9C7A3C" strokeWidth="2.5" />
                <line x1="108" y1="98" x2="154" y2="194" stroke="#9C7A3C" strokeWidth="2.5" />
                {/* Brass weights sitting physically ON the pan */}
                {Array.from({ length: task.leftW }).map((_, wi) => {
                  const col = wi % 3;
                  const row = Math.floor(wi / 3);
                  const wx = 72 + col * 26 + (row > 0 ? 12 : 0);
                  const wy = 166 - row * 28;
                  return (
                    <g key={wi}>
                      <rect x={wx} y={wy} width="22" height="26" rx="4" fill="#B84630" stroke="#7E2A1A" strokeWidth="2" />
                      <rect x={wx + 5} y={wy - 5} width="12" height="6" rx="2" fill="#D8A748" />
                    </g>
                  );
                })}
                {/* Brass Pan Dish */}
                <path
                  d="M 48 194 Q 108 224 168 194 Z"
                  fill={retryKey === 'left' ? '#E49B54' : '#D8A748'}
                  stroke="#7E5D1A"
                  strokeWidth="3"
                />
                <rect x="46" y="190" width="124" height="8" rx="4" fill="#E6BC65" stroke="#7E5D1A" strokeWidth="2" />
                <text x="108" y="242" textAnchor="middle" fill="#4A3A28" fontSize="16" fontWeight="800">
                  點拍左盤
                </text>
              </g>

              {/* RIGHT HANGING PAN (Direct clickable!) */}
              <g
                onClick={() => handlePanClick('right')}
                style={{ cursor: 'pointer' }}
                role="button"
                aria-label="拍右邊秤盤"
              >
                <line x1="412" y1="98" x2="366" y2="194" stroke="#9C7A3C" strokeWidth="2.5" />
                <line x1="412" y1="98" x2="458" y2="194" stroke="#9C7A3C" strokeWidth="2.5" />
                {Array.from({ length: task.rightW }).map((_, wi) => {
                  const col = wi % 3;
                  const row = Math.floor(wi / 3);
                  const wx = 376 + col * 26 + (row > 0 ? 12 : 0);
                  const wy = 166 - row * 28;
                  return (
                    <g key={wi}>
                      <rect x={wx} y={wy} width="22" height="26" rx="4" fill="#255582" stroke="#163756" strokeWidth="2" />
                      <rect x={wx + 5} y={wy - 5} width="12" height="6" rx="2" fill="#D8A748" />
                    </g>
                  );
                })}
                <path
                  d="M 352 194 Q 412 224 472 194 Z"
                  fill={retryKey === 'right' ? '#E49B54' : '#D8A748'}
                  stroke="#7E5D1A"
                  strokeWidth="3"
                />
                <rect x="350" y="190" width="124" height="8" rx="4" fill="#E6BC65" stroke="#7E5D1A" strokeWidth="2" />
                <text x="412" y="242" textAnchor="middle" fill="#4A3A28" fontSize="16" fontWeight="800">
                  點拍右盤
                </text>
              </g>
            </g>
          </svg>
        </div>
      )}

      {/* 4. WOODEN PEGBOARD / GEOBOARD STRING CONNECT */}
      {task?.kind === 'geoboard' && (
        <>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', justifyContent: 'center', alignItems: 'center' }}>
            {task.ordered.map((num, idx) => (
              <React.Fragment key={num}>
                <div
                  className={`spell-slot font-en${pegChain[idx] !== undefined ? ' filled' : ''}`}
                  style={{
                    minWidth: 46,
                    height: 46,
                    fontSize: '1.3rem',
                    borderColor: 'var(--wood-math)',
                    color: 'var(--wood-math-lip)',
                    background: pegChain[idx] !== undefined ? 'var(--wood-math-soft)' : undefined,
                  }}
                >
                  {pegChain[idx] ?? '?'}
                </div>
                {idx < task.ordered.length - 1 && <span style={{ color: 'var(--ink-muted)', fontWeight: 900 }}>→</span>}
              </React.Fragment>
            ))}
          </div>

          <div className="geoboard-frame">
            <svg viewBox="0 0 100 54" style={{ width: '100%', height: '100%', display: 'block' }}>
              {/* Subtle recessed peg grid holes */}
              {[18, 36].map((gy) =>
                [10, 22, 34, 46, 58, 70, 82, 92].map((gx) => (
                  <circle key={`${gx}-${gy}`} cx={gx} cy={gy} r="0.8" fill="rgba(90,64,32,0.22)" />
                ))
              )}

              {/* Taut terracotta rubber band connecting picked pegs */}
              {pegChain.length >= 2 &&
                pegChain.slice(1).map((num, i) => {
                  const p1 = task.pegs.find((p) => p.num === pegChain[i])!;
                  const p2 = task.pegs.find((p) => p.num === num)!;
                  return (
                    <line
                      key={`${p1.num}-${p2.num}`}
                      x1={p1.x}
                      y1={(p1.y / 100) * 54}
                      x2={p2.x}
                      y2={(p2.y / 100) * 54}
                      stroke="#B84630"
                      strokeWidth="1.6"
                      strokeLinecap="round"
                    />
                  );
                })}

              {/* Turned wooden pegs */}
              {task.pegs.map((peg) => {
                const isPicked = pegChain.includes(peg.num);
                const cy = (peg.y / 100) * 54;
                return (
                  <g
                    key={peg.num}
                    onClick={() => handlePegTap(peg.num)}
                    style={{ cursor: 'pointer' }}
                    role="button"
                    aria-label={`木釘 ${peg.num}`}
                  >
                    <circle cx={peg.x} cy={cy + 0.9} r="6.8" fill="rgba(54,36,14,0.2)" />
                    <circle
                      cx={peg.x}
                      cy={cy}
                      r="6.5"
                      fill={isPicked ? '#2E6D4D' : '#FFFDF8'}
                      stroke={isPicked ? '#1D4B33' : '#A98E66'}
                      strokeWidth="1.2"
                    />
                    <text
                      x={peg.x}
                      y={cy + 2.1}
                      textAnchor="middle"
                      fontSize="5.8"
                      fontWeight="700"
                      fontFamily="Andika, sans-serif"
                      fill={isPicked ? '#FFFDF8' : '#2A2017'}
                    >
                      {peg.num}
                    </text>
                  </g>
                );
              })}
            </svg>
          </div>
        </>
      )}
    </FocusStage>
  );
};
