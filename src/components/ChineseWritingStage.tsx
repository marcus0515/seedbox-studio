import React, { useEffect, useRef, useState } from 'react';
import {
  playChimeGood,
  playSoftThud,
  playSystemPrompt,
  playVoiceKey,
  playWoodTap,
} from '../lib/audio';
import { awardRoundStamp, recordPracticeAttempt } from '../lib/storage';
import { FocusStage } from './FocusStage';
import { SpeakerIcon } from './MontessoriIcons';
import { PictureFrameIcon, WordPictureCard } from './WordPictureReveal';
import { useBattleController } from '../lib/useBattleController';

export interface WritingCharEntry {
  word: string;
  jyut?: string;
  meaning?: string;
  example?: string;
  picUrl?: string | null;
  swatch?: string;
  paths?: string[];
  audioKey?: string;
  explainAudioKey?: string;
}

interface ChineseWritingStageProps {
  deckId: string;
  deckTitle: string;
  items: WritingCharEntry[];
  showBreathingBreak?: boolean;
  onRoundFinished?: () => void;
  onExit: () => void;
}

interface Pt {
  x: number;
  y: number;
}

/** Sample SVG path in 200x200 coordinate space using browser SVGPathElement */
function samplePathPoints(d: string, count = 24): Pt[] {
  if (typeof document === 'undefined') return [];
  const ns = 'http://www.w3.org/2000/svg';
  const path = document.createElementNS(ns, 'path');
  path.setAttribute('d', d);
  const len = path.getTotalLength();
  const pts: Pt[] = [];
  for (let i = 0; i < count; i++) {
    const p = path.getPointAtLength((len * i) / Math.max(1, count - 1));
    pts.push({ x: p.x, y: p.y });
  }
  return pts;
}

function evaluateTrace(drawn: Pt[], guide: Pt[]): boolean {
  if (drawn.length < 4 || guide.length < 2) return false;
  // Measure how many guide points are within generous child-friendly radius (34 units in 200x200 box)
  let covered = 0;
  for (const g of guide) {
    const near = drawn.some((p) => Math.hypot(p.x - g.x, p.y - g.y) <= 36);
    if (near) covered++;
  }
  const coverage = covered / guide.length;
  // Also make sure user didn't draw completely outside everywhere
  let inCorridor = 0;
  for (const p of drawn) {
    const near = guide.some((g) => Math.hypot(p.x - g.x, p.y - g.y) <= 46);
    if (near) inCorridor++;
  }
  const accuracy = inCorridor / drawn.length;
  return coverage >= 0.6 && accuracy >= 0.55;
}

export const ChineseWritingStage: React.FC<ChineseWritingStageProps> = ({
  deckId,
  deckTitle,
  items,
  showBreathingBreak = false,
  onRoundFinished,
  onExit,
}) => {
  const [index, setIndex] = useState(0);
  const [completed, setCompleted] = useState(0);
  const [done, setDone] = useState(false);
  const [mode, setMode] = useState<'guided' | 'free'>('guided');
  const [strokeIdx, setStrokeIdx] = useState(0);
  const [activePts, setActivePts] = useState<Pt[]>([]);
  const [freeStrokes, setFreeStrokes] = useState<Pt[][]>([]);
  const [demoStep, setDemoStep] = useState<number | null>(null);
  const [showPicture, setShowPicture] = useState(false);
  const [whisper, setWhisper] = useState('跟住發光嘅紅線，由圓點開始一筆一筆劃！');
  const drawingRef = useRef(false);
  const svgRef = useRef<SVGSVGElement | null>(null);
  const battle = useBattleController('forest_zh', deckId, 'zh_inkblob');

  const entry = items[index];
  const paths = entry?.paths ?? [];
  const totalBeads = items.length;

  useEffect(() => {
    if (!entry || done) return;
    setStrokeIdx(0);
    setActivePts([]);
    setFreeStrokes([]);
    setDemoStep(null);
    setShowPicture(false);
    setWhisper(
      mode === 'guided' && paths.length > 0
        ? `先試讀「${entry.word}」，再由紅點順住第 1 / ${paths.length} 筆寫`
        : '先試讀個字，再喺田字格寫一次！'
    );
  }, [index, mode, done, entry?.word]);

  const toSvgPoint = (e: React.PointerEvent<SVGSVGElement>): Pt => {
    const rect = svgRef.current!.getBoundingClientRect();
    return {
      x: ((e.clientX - rect.left) / rect.width) * 200,
      y: ((e.clientY - rect.top) / rect.height) * 200,
    };
  };

  const handlePointerDown = (e: React.PointerEvent<SVGSVGElement>) => {
    if (done || demoStep !== null) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    drawingRef.current = true;
    const pt = toSvgPoint(e);
    setActivePts([pt]);
  };

  const handlePointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    if (!drawingRef.current) return;
    const pt = toSvgPoint(e);
    setActivePts((prev) => {
      const last = prev[prev.length - 1];
      if (last && Math.hypot(pt.x - last.x, pt.y - last.y) < 3) return prev;
      return [...prev, pt];
    });
  };

  const completeCharacter = () => {
    if (!entry) return;
    recordPracticeAttempt({
      mode: 'zh_writing',
      deckId,
      deckTitle,
      domain: 'chinese',
      itemKey: `zh:${entry.word}`,
      itemLabel: entry.word,
      meaning: entry.meaning,
      correct: true,
    });
    battle.triggerAttack(true);
    playSystemPrompt('write_done');
    setWhisper(`出招命中！「${entry.word}」寫得超靚！`);

    const nextDone = completed + 1;
    setCompleted(nextDone);

    setTimeout(() => {
      if (index + 1 >= items.length) {
        setDone(true);
        awardRoundStamp('writing', deckTitle, '✍️');
        onRoundFinished?.();
      } else {
        setIndex((i) => i + 1);
      }
    }, 1050);
  };

  const handlePointerUp = () => {
    if (!drawingRef.current) return;
    drawingRef.current = false;

    if (mode === 'free' || paths.length === 0) {
      if (activePts.length >= 2) {
        setFreeStrokes((prev) => [...prev, activePts]);
      }
      setActivePts([]);
      return;
    }

    // Guided stroke evaluation
    const targetPath = paths[strokeIdx];
    const guidePts = samplePathPoints(targetPath, 26);
    const ok = evaluateTrace(activePts, guidePts);
    setActivePts([]);

    if (ok) {
      playWoodTap();
      const nextStroke = strokeIdx + 1;
      if (nextStroke >= paths.length) {
        setStrokeIdx(nextStroke);
        completeCharacter();
      } else {
        setStrokeIdx(nextStroke);
        setWhisper(`好叻！繼續第 ${nextStroke + 1} / ${paths.length} 筆`);
      }
    } else {
      battle.triggerDodge();
      setWhisper('慢慢沿住發光紅線由圓點劃去尾端，再試一次！');
    }
  };

  const playStrokeDemo = () => {
    if (paths.length === 0) return;
    playWoodTap();
    setDemoStep(0);
    let step = 0;
    const iv = setInterval(() => {
      step++;
      if (step >= paths.length) {
        clearInterval(iv);
        setTimeout(() => setDemoStep(null), 500);
      } else {
        setDemoStep(step);
      }
    }, 650);
  };

  const pointsToD = (pts: Pt[]) =>
    pts.map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(' ');

  const currentGuideStart =
    mode === 'guided' && paths[strokeIdx] ? samplePathPoints(paths[strokeIdx], 2)[0] : null;

  return (
    <FocusStage
      title={deckTitle}
      accent="var(--wood-zh)"
      accentLip="var(--wood-zh-lip)"
      accentSoft="var(--wood-zh-soft)"
      totalBeads={totalBeads}
      completedBeads={completed}
      done={done}
      stampIcon="✍️"
      summaryText={`完成了 ${deckTitle} 全部 ${totalBeads} 個生字書寫！`}
      showBreathingBreak={showBreathingBreak}
      battle={battle.getBattleProp(showPicture || demoStep !== null)}
      onExit={onExit}
      onPlayAgain={() => {
        setIndex(0);
        setCompleted(0);
        setDone(false);
        battle.resetBattle();
      }}
    >
      {entry && (
        <>
          <div className="stage-prompt-row">
            <h2 className="stage-prompt-text">寫一寫：「{entry.word}」</h2>
            <span className="whisper-bar">{whisper}</span>
          </div>

          <div className="writing-layout">
            <div className="hanzi-grid-box">
              <svg
                ref={svgRef}
                viewBox="0 0 200 200"
                style={{ width: '100%', height: '100%', display: 'block', touchAction: 'none' }}
                onPointerDown={handlePointerDown}
                onPointerMove={handlePointerMove}
                onPointerUp={handlePointerUp}
                onPointerCancel={handlePointerUp}
              >
                {/* Classic Hong Kong 米字格 / 田字格 */}
                <line x1="100" y1="0" x2="100" y2="200" stroke="#E5C8BF" strokeWidth="1.5" strokeDasharray="5 5" />
                <line x1="0" y1="100" x2="200" y2="100" stroke="#E5C8BF" strokeWidth="1.5" strokeDasharray="5 5" />
                <line x1="0" y1="0" x2="200" y2="200" stroke="#F1DED8" strokeWidth="1" strokeDasharray="4 6" />
                <line x1="200" y1="0" x2="0" y2="200" stroke="#F1DED8" strokeWidth="1" strokeDasharray="4 6" />

                {/* Faint full character blueprint in guided mode */}
                {mode === 'guided' &&
                  paths.map((d, i) => (
                    <path
                      key={`bg-${i}`}
                      d={d}
                      fill="none"
                      stroke="#E9DDD2"
                      strokeWidth="15"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  ))}

                {/* Completed strokes in deep espresso ink */}
                {mode === 'guided' &&
                  paths.slice(0, strokeIdx).map((d, i) => (
                    <path
                      key={`done-${i}`}
                      d={d}
                      fill="none"
                      stroke="#2D241C"
                      strokeWidth="15"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  ))}

                {/* Demo animation strokes */}
                {demoStep !== null &&
                  paths.slice(0, demoStep + 1).map((d, i) => (
                    <path
                      key={`demo-${i}`}
                      d={d}
                      fill="none"
                      stroke={i === demoStep ? '#C75138' : '#2D241C'}
                      strokeWidth="15"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  ))}

                {/* Current highlighted stroke guide */}
                {mode === 'guided' && demoStep === null && paths[strokeIdx] && (
                  <>
                    <path
                      d={paths[strokeIdx]}
                      fill="none"
                      stroke="#C75138"
                      strokeWidth="10"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeDasharray="10 8"
                      opacity="0.85"
                    />
                    {currentGuideStart && (
                      <circle
                        cx={currentGuideStart.x}
                        cy={currentGuideStart.y}
                        r="11"
                        fill="#C75138"
                        stroke="#FFFDF8"
                        strokeWidth="3"
                      />
                    )}
                  </>
                )}

                {/* Free-write strokes */}
                {mode === 'free' &&
                  freeStrokes.map((pts, i) => (
                    <path
                      key={`free-${i}`}
                      d={pointsToD(pts)}
                      fill="none"
                      stroke="#2D241C"
                      strokeWidth="14"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  ))}

                {/* Live finger / Apple Pencil trace */}
                {activePts.length > 1 && (
                  <path
                    d={pointsToD(activePts)}
                    fill="none"
                    stroke="#C75138"
                    strokeWidth="14"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    opacity="0.85"
                  />
                )}
              </svg>
            </div>

            <div className="writing-controls">
              {showPicture && (entry.picUrl || entry.swatch) && (
                <WordPictureCard
                  picUrl={entry.picUrl}
                  swatch={entry.swatch}
                  label={entry.word}
                  compact
                  onHide={() => {
                    playWoodTap();
                    setShowPicture(false);
                  }}
                />
              )}

              <button
                className="wood-btn soft"
                onClick={() => {
                  playWoodTap();
                  playVoiceKey(entry.audioKey, { text: entry.word, lang: 'yue' });
                }}
              >
                <SpeakerIcon size={20} /> 聽讀音
              </button>

              {(entry.picUrl || entry.swatch) && (
                <button
                  type="button"
                  className={`wood-btn${showPicture ? ' primary' : ' soft'}`}
                  onClick={() => {
                    playWoodTap();
                    setShowPicture((v) => !v);
                  }}
                >
                  <PictureFrameIcon size={18} /> {showPicture ? '收起圖片' : '睇圖片解釋'}
                </button>
              )}

              {paths.length > 0 && (
                <button className="wood-btn" onClick={playStrokeDemo}>
                  ▶️ 睇筆順示範
                </button>
              )}

              <button
                className="wood-btn"
                onClick={() => {
                  playWoodTap();
                  setMode((m) => (m === 'guided' ? 'free' : 'guided'));
                }}
              >
                {mode === 'guided' ? '✏️ 轉自己默寫' : '🔴 開返筆順引導'}
              </button>

              <button
                className="wood-btn"
                onClick={() => {
                  playWoodTap();
                  setStrokeIdx(0);
                  setFreeStrokes([]);
                }}
              >
                🧽 清除重寫
              </button>

              {mode === 'free' && (
                <button
                  className="wood-btn primary"
                  disabled={freeStrokes.length === 0}
                  onClick={completeCharacter}
                >
                  🌟 我寫好喇！
                </button>
              )}
            </div>
          </div>
        </>
      )}
    </FocusStage>
  );
};
