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

export type MathActivityMode = 'mix' | 'count' | 'bond' | 'compare' | 'sequence';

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

const TOKENS = ['🍎', '🥕', '🍊', '🍓', '🪵', '🌰'];

type MathTask =
  | { kind: 'count'; target: number; token: string; choices: number[] }
  | { kind: 'bond'; total: number; left: number; missing: number; token: string }
  | {
      kind: 'compare';
      subtype: 'weight' | 'size' | 'length' | 'quantity';
      askMore: boolean;
      leftVal: number;
      rightVal: number;
      promptZh: string;
      audioPrompt: string;
      token: string;
    }
  | { kind: 'sequence'; direction: 'forward' | 'backward'; ordered: number[]; shuffled: number[] };

function randInt(lo: number, hi: number): number {
  return lo + Math.floor(Math.random() * (hi - lo + 1));
}

function generateMathRound(config: MathConfig | undefined, mode: MathActivityMode, roundSize: number): MathTask[] {
  const maxCount = Math.min(config?.countMax ?? config?.maxNumber ?? 12, 16);
  const bonds = config?.bonds && config.bonds.length > 0 ? config.bonds : [config?.bond ?? 5];
  const concepts = config?.concepts && config.concepts.length > 0 ? config.concepts : ['weight', 'size', 'length', 'quantity'];
  const dir = config?.direction === 'backward' ? 'backward' : 'forward';

  const kinds: ('count' | 'bond' | 'compare' | 'sequence')[] =
    mode !== 'mix'
      ? Array.from({ length: roundSize }, () => mode)
      : Array.from({ length: roundSize }, (_, i) => {
          const cycle: ('count' | 'bond' | 'compare' | 'sequence')[] = ['count', 'bond', 'compare', 'sequence'];
          return cycle[i % cycle.length];
        });

  return kinds.map((k) => {
    const token = TOKENS[Math.floor(Math.random() * TOKENS.length)];
    if (k === 'count') {
      const target = randInt(3, Math.min(12, Math.max(6, maxCount)));
      const set = new Set<number>([target]);
      while (set.size < 4) {
        set.add(Math.max(1, target + randInt(-3, 3)));
      }
      return { kind: 'count', target, token, choices: [...set].sort(() => Math.random() - 0.5) };
    }
    if (k === 'bond') {
      const total = Math.max(3, bonds[Math.floor(Math.random() * bonds.length)] || 5);
      const left = randInt(1, total - 1);
      return { kind: 'bond', total, left, missing: total - left, token };
    }
    if (k === 'compare') {
      const raw = concepts[Math.floor(Math.random() * concepts.length)];
      const subtype: 'weight' | 'size' | 'length' | 'quantity' =
        raw === 'weight' || raw === 'size' || raw === 'length' || raw === 'quantity' ? raw : 'weight';
      const askMore = Math.random() < 0.55;
      let a = randInt(1, 5);
      let b = randInt(1, 5);
      while (a === b) b = randInt(1, 5);
      const prompts = {
        weight: askMore ? ['邊一邊比較重？直接拍落秤盤！', 'math_heavy'] : ['邊一邊比較輕？直接拍落秤盤！', 'math_light'],
        size: askMore ? ['邊一個比較大？直接拍落去！', 'math_big'] : ['邊一個比較細？直接拍落去！', 'math_small'],
        length: askMore ? ['邊一條木條比較長？拍落去！', 'math_long'] : ['邊一條木條比較短？拍落去！', 'math_short'],
        quantity: askMore ? ['邊一籃比較多？拍落去！', 'math_more'] : ['邊一籃比較少？拍落去！', 'math_less'],
      };
      return {
        kind: 'compare',
        subtype,
        askMore,
        leftVal: a,
        rightVal: b,
        promptZh: prompts[subtype][0],
        audioPrompt: prompts[subtype][1],
        token,
      };
    }
    // sequence connect (4 consecutive numbers, forward or backward)
    const start = randInt(1, Math.min(15, Math.max(5, maxCount - 4)));
    const asc = [start, start + 1, start + 2, start + 3];
    const ordered = dir === 'backward' ? [...asc].reverse() : asc;
    let shuffled = [...ordered].sort(() => Math.random() - 0.5);
    if (shuffled.every((v, i) => v === ordered[i])) shuffled = [...ordered].reverse();
    return { kind: 'sequence', direction: dir, ordered, shuffled };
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

  // Per-task interactive manipulative state
  const [countedOrder, setCountedOrder] = useState<number[]>([]);
  const [bondBasketCount, setBondBasketCount] = useState(0);
  const [seqPicked, setSeqPicked] = useState<number[]>([]);
  const [solved, setSolved] = useState(false);
  const [retrySide, setRetrySide] = useState<string | null>(null);
  const [whisper, setWhisper] = useState<{ text: string; tone?: 'good' | 'retry' }>({
    text: '動手點一點、放一放！',
  });

  const task = tasks[index];

  useEffect(() => {
    setIndex(0);
    setCompleted(0);
    setDone(false);
  }, [seed]);

  useEffect(() => {
    if (!task || done) return;
    setCountedOrder([]);
    setBondBasketCount(0);
    setSeqPicked([]);
    setSolved(false);
    setRetrySide(null);

    if (task.kind === 'count') {
      setWhisper({ text: '逐個點住實物數一數，再拍出正確數字！' });
      playSystemPrompt('math_count');
    } else if (task.kind === 'bond') {
      setWhisper({ text: `左邊有 ${task.left} 個，點右邊木籃放入實物，一齊合成 ${task.total}！` });
      playSystemPrompt('math_bond');
    } else if (task.kind === 'compare') {
      setWhisper({ text: task.promptZh });
      playSystemPrompt(task.audioPrompt);
    } else if (task.kind === 'sequence') {
      setWhisper({
        text: task.direction === 'backward' ? '倒數連連看：由大至細逐粒拍！' : '順數連連看：由細至大逐粒拍！',
      });
      playSystemPrompt('math_seq');
    }
  }, [index, task, done]);

  const finishTask = (label: string) => {
    if (solved) return;
    setSolved(true);
    playChimeGood();
    playRandomPraise('yue');
    recordPracticeAttempt({
      mode: `math_${task?.kind ?? 'mix'}`,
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
        awardRoundStamp('math', deckTitle, '🧮');
        onRoundFinished?.();
      } else {
        setIndex(index + 1);
      }
    }, 1000);
  };

  const handleCountTap = (idx: number) => {
    if (countedOrder.includes(idx) || solved) return;
    const next = [...countedOrder, idx];
    setCountedOrder(next);
    playWoodTap();
    playCantoneseNumber(next.length);
  };

  const handleCountChoice = (num: number) => {
    if (!task || task.kind !== 'count' || solved) return;
    if (num === task.target) {
      setWhisper({ text: `數得好準！總共有 ${task.target} 個！`, tone: 'good' });
      finishTask(`數數 ${task.target}`);
    } else {
      playSoftThud();
      setRetrySide(String(num));
      setWhisper({ text: '再點住實物慢慢數多次呀！', tone: 'retry' });
      playGentleRetry('yue');
    }
  };

  const handleBondAdd = () => {
    if (!task || task.kind !== 'bond' || solved) return;
    const next = bondBasketCount + 1;
    if (next > task.total) {
      playSoftThud();
      setBondBasketCount(0);
      setWhisper({ text: '放多咗少少，清空右籃再放一次啦！', tone: 'retry' });
      return;
    }
    setBondBasketCount(next);
    playWoodTap();
    playCantoneseNumber(next);
  };

  const handleBondCheck = () => {
    if (!task || task.kind !== 'bond' || solved) return;
    if (task.left + bondBasketCount === task.total) {
      setWhisper({ text: `啱晒！${task.left} 和 ${bondBasketCount} 合成 ${task.total}！`, tone: 'good' });
      finishTask(`${task.total}的分與合`);
    } else {
      playSoftThud();
      setWhisper({
        text: `而家加埋係 ${task.left + bondBasketCount}，要合成 ${task.total}，調整右邊木籃試多次！`,
        tone: 'retry',
      });
      playGentleRetry('yue');
    }
  };

  const handleCompareTap = (side: 'left' | 'right') => {
    if (!task || task.kind !== 'compare' || solved) return;
    const leftWins = task.askMore ? task.leftVal > task.rightVal : task.leftVal < task.rightVal;
    const isRight = (side === 'left' && leftWins) || (side === 'right' && !leftWins);
    if (isRight) {
      setWhisper({ text: '觀察力好強！答啱喇！', tone: 'good' });
      finishTask(`概念比較 ${task.subtype}`);
    } else {
      playSoftThud();
      setRetrySide(side);
      setWhisper({ text: '睇清楚兩邊再拍一次呀！', tone: 'retry' });
      playGentleRetry('yue');
      setTimeout(() => setRetrySide(null), 500);
    }
  };

  const handleSeqTap = (num: number) => {
    if (!task || task.kind !== 'sequence' || solved || seqPicked.includes(num)) return;
    const expected = task.ordered[seqPicked.length];
    if (num === expected) {
      const next = [...seqPicked, num];
      setSeqPicked(next);
      playWoodTap();
      playCantoneseNumber(num);
      if (next.length === task.ordered.length) {
        setWhisper({ text: `好叻！${task.ordered.join(' → ')} 連完喇！`, tone: 'good' });
        finishTask(`數列 ${task.ordered[0]}-${task.ordered[task.ordered.length - 1]}`);
      }
    } else {
      playSoftThud();
      setWhisper({
        text: `下一個應該係 ${expected} 呀，拍落 ${expected} 試下！`,
        tone: 'retry',
      });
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
      stampIcon="🧮"
      summaryText={`完成了 ${deckTitle} 蒙特梭利數學操作盤！`}
      showBreathingBreak={showBreathingBreak}
      onExit={onExit}
      onPlayAgain={() => setSeed((s) => s + 1)}
    >
      {task && (
        <div className={`whisper-bar${whisper.tone ? ` ${whisper.tone}` : ''}`}>{whisper.text}</div>
      )}

      {/* 1. Tap-to-Count Glowing Tokens */}
      {task?.kind === 'count' && (
        <>
          <div className="manipulative-tray">
            <div className="count-field">
              {Array.from({ length: task.target }).map((_, i) => {
                const pos = countedOrder.indexOf(i);
                const isCounted = pos !== -1;
                return (
                  <button
                    key={i}
                    className={`count-token${isCounted ? ' counted' : ''}`}
                    onClick={() => handleCountTap(i)}
                  >
                    <span>{task.token}</span>
                    {isCounted && <span className="count-badge-num font-en">{pos + 1}</span>}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="choice-grid cols-4">
            {task.choices.map((n) => (
              <button
                key={n}
                className={`choice-tile font-en${solved && n === task.target ? ' correct' : ''}${
                  retrySide === String(n) ? ' retry' : ''
                }`}
                onClick={() => handleCountChoice(n)}
              >
                {n}
              </button>
            ))}
          </div>
        </>
      )}

      {/* 2. Hands-On Number Bonds Baskets */}
      {task?.kind === 'bond' && (
        <>
          <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
            <div
              className="deck-badge font-en"
              style={{
                width: 66,
                height: 66,
                fontSize: '2rem',
                background: 'var(--wood-math)',
                color: '#fff',
                borderRadius: 20,
              }}
            >
              {task.total}
            </div>
            <div style={{ fontSize: '1.15rem', fontWeight: 800 }}>
              目標合成 <span className="font-en">{task.total}</span>（左籃 {task.left} ＋ 右籃 {bondBasketCount}）
            </div>
          </div>

          <div className="manipulative-tray">
            <div className="bond-baskets">
              <div className="wood-basket">
                <div className="basket-items">
                  {Array.from({ length: task.left }).map((_, i) => (
                    <span key={i}>{task.token}</span>
                  ))}
                </div>
                <strong className="font-en" style={{ fontSize: '1.2rem' }}>{task.left}</strong>
              </div>

              <span className="font-en" style={{ fontSize: '2rem', fontWeight: 900, color: 'var(--wood-math)' }}>
                ＋
              </span>

              <button className="wood-basket interactive" onClick={handleBondAdd}>
                <div className="basket-items">
                  {bondBasketCount === 0 ? (
                    <span style={{ fontSize: '0.95rem', color: 'var(--wood-math)', fontWeight: 700 }}>
                      點呢度放入 {task.token}
                    </span>
                  ) : (
                    Array.from({ length: bondBasketCount }).map((_, i) => <span key={i}>{task.token}</span>)
                  )}
                </div>
                <strong className="font-en" style={{ fontSize: '1.2rem', color: 'var(--wood-math)' }}>
                  {bondBasketCount}（＋1）
                </strong>
              </button>
            </div>
          </div>

          <div className="stage-actions">
            <button
              className="wood-btn"
              disabled={bondBasketCount === 0 || solved}
              onClick={() => {
                playWoodTap();
                setBondBasketCount((c) => Math.max(0, c - 1));
              }}
            >
              ➖ 拎走一個
            </button>
            <button
              className="wood-btn primary lg"
              disabled={bondBasketCount === 0 || solved}
              onClick={handleBondCheck}
            >
              🌟 檢查合成 {task.total}！
            </button>
          </div>
        </>
      )}

      {/* 3. Direct-Touch Balance Scale / Visual Comparison */}
      {task?.kind === 'compare' && (
        <>
          {task.subtype === 'weight' && (
            <svg viewBox="0 0 360 110" style={{ width: 'min(100%, 340px)', height: 'auto', flexShrink: 0 }}>
              <polygon points="180,32 152,104 208,104" fill="#C9B390" stroke="#9B825D" strokeWidth="2.5" />
              <g
                transform={`rotate(${
                  task.leftVal > task.rightVal ? -11 : 11
                } 180 34)`}
              >
                <line x1="56" y1="34" x2="304" y2="34" stroke="#6B5335" strokeWidth="8" strokeLinecap="round" />
                <circle cx="180" cy="34" r="9" fill="#357554" />
                <rect x="34" y="54" width="64" height="10" rx="5" fill="#357554" />
                <line x1="66" y1="34" x2="46" y2="54" stroke="#9B825D" strokeWidth="2.5" />
                <line x1="66" y1="34" x2="86" y2="54" stroke="#9B825D" strokeWidth="2.5" />
                <rect x="262" y="54" width="64" height="10" rx="5" fill="#357554" />
                <line x1="294" y1="34" x2="274" y2="54" stroke="#9B825D" strokeWidth="2.5" />
                <line x1="294" y1="34" x2="314" y2="54" stroke="#9B825D" strokeWidth="2.5" />
              </g>
            </svg>
          )}

          <div className="compare-stage">
            {(['left', 'right'] as const).map((side) => {
              const val = side === 'left' ? task.leftVal : task.rightVal;
              const isCorrectWinner =
                solved &&
                ((task.askMore && val === Math.max(task.leftVal, task.rightVal)) ||
                  (!task.askMore && val === Math.min(task.leftVal, task.rightVal)));

              return (
                <button
                  key={side}
                  className={`compare-pan-btn${isCorrectWinner ? ' correct' : ''}${
                    retrySide === side ? ' retry' : ''
                  }`}
                  onClick={() => handleCompareTap(side)}
                >
                  {task.subtype === 'size' ? (
                    <span style={{ fontSize: `${2.2 + val * 0.72}rem`, lineHeight: 1 }}>{task.token}</span>
                  ) : task.subtype === 'length' ? (
                    <div
                      style={{
                        width: `${34 + val * 13}%`,
                        height: 28,
                        borderRadius: 12,
                        background: 'var(--wood-math)',
                        boxShadow: '0 4px 0 var(--wood-math-lip)',
                      }}
                    />
                  ) : (
                    <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'center', gap: 6, fontSize: '2.1rem' }}>
                      {Array.from({ length: val }).map((_, i) => (
                        <span key={i}>{task.subtype === 'weight' ? '🧱' : task.token}</span>
                      ))}
                    </div>
                  )}
                  <span style={{ fontSize: '0.95rem', fontWeight: 800, color: 'var(--ink-secondary)' }}>
                    {side === 'left' ? '拍左邊' : '拍右邊'}
                  </span>
                </button>
              );
            })}
          </div>
        </>
      )}

      {/* 4. Interactive Sequence Tap-to-Connect */}
      {task?.kind === 'sequence' && (
        <>
          <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap', justifyContent: 'center' }}>
            {task.ordered.map((num, idx) => (
              <React.Fragment key={num}>
                <div className={`spell-slot font-en${seqPicked[idx] !== undefined ? ' filled' : ''}`} style={{ borderColor: 'var(--wood-math)', color: 'var(--wood-math-lip)', background: seqPicked[idx] !== undefined ? 'var(--wood-math-soft)' : undefined }}>
                  {seqPicked[idx] ?? '?'}
                </div>
                {idx < task.ordered.length - 1 && (
                  <span style={{ color: 'var(--ink-muted)', fontWeight: 900 }}>→</span>
                )}
              </React.Fragment>
            ))}
          </div>

          <div className="manipulative-tray">
            <div className="seq-nodes">
              {task.shuffled.map((num) => {
                const picked = seqPicked.includes(num);
                return (
                  <button
                    key={num}
                    disabled={picked || solved}
                    className={`seq-node${picked ? ' picked' : ''}`}
                    onClick={() => handleSeqTap(num)}
                  >
                    {num}
                  </button>
                );
              })}
            </div>
          </div>
        </>
      )}
    </FocusStage>
  );
};
