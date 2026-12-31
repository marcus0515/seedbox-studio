import React, { useEffect, useMemo, useState } from 'react';
import type { MathConfig } from '../types';
import {
  generateBondSession,
  generateNumberLineSession,
  generateStorySession,
  MATH_CONCEPT_LABELS,
  recordMathConceptAttempt,
  type BondCpaTask,
  type MathConceptId,
  type MathLangMode,
  type NumberLineCpaTask,
  type StoryCpaTask,
} from '../data/bilingualMath';
import { playChimeGood, playGentleRetry, playWoodTap } from '../lib/audio';
import { fetchMathTtsBlobUrl, speakMathPrompt, stopMathSpeech } from '../lib/mathTutor';
import { awardRoundStamp, recordPracticeAttempt } from '../lib/storage';

export type CpaLabMode = 'bonds_cpa' | 'story_cpa' | 'numline_cpa';

interface BilingualMathLabProps {
  mode: CpaLabMode;
  deckId: string;
  deckTitle: string;
  config?: MathConfig;
  initialLang?: MathLangMode;
  onLangChange?: (lang: MathLangMode) => void;
  onOpenAiInterview?: () => void;
  onRoundFinished?: () => void;
  onExit: () => void;
}

const MODE_META: Record<CpaLabMode, { kicker: string; titleZh: string; titleEn: string }> = {
  bonds_cpa: {
    kicker: 'MONTESSORI NUMBER BONDS · 動手分與合',
    titleZh: '動手分與合（木珠 → 工作紙）',
    titleEn: 'Hands-On Number Bonds',
  },
  story_cpa: {
    kicker: 'REAL-LIFE STORY PROBLEMS · 實景加減應用題',
    titleZh: '實景加減應用題（一共・仲剩・多幾多）',
    titleEn: 'Real-Life Story Problems (+ / −)',
  },
  numline_cpa: {
    kicker: 'NUMBER LINE & PLACE VALUE · 順倒數與位值',
    titleZh: '順數・倒數數線 & 十位個位棒',
    titleEn: 'Number Line & Tens/Ones Builder',
  },
};

export const BilingualMathLab: React.FC<BilingualMathLabProps> = ({
  mode,
  deckId,
  deckTitle,
  config,
  initialLang = 'en',
  onLangChange,
  onOpenAiInterview,
  onRoundFinished,
  onExit,
}) => {
  const [lang, setLang] = useState<MathLangMode>(initialLang);
  const [autoRead, setAutoRead] = useState(true);
  const [sessionSeed, setSessionSeed] = useState(0);
  const [idx, setIdx] = useState(0);
  const [solved, setSolved] = useState(false);
  const [wrongCount, setWrongCount] = useState(0);
  const [feedbackZh, setFeedbackZh] = useState('');
  const [feedbackEn, setFeedbackEn] = useState('');
  const [showHelper, setShowHelper] = useState(false);
  const [isSpeakingPrompt, setIsSpeakingPrompt] = useState(false);
  const [sessionResults, setSessionResults] = useState<{ conceptId: MathConceptId; firstTry: boolean }[]>([]);
  const [finished, setFinished] = useState(false);

  // Module 1 (Number Bonds) hands-on bowl state
  const [leftBeads, setLeftBeads] = useState(0);
  const [rightBeads, setRightBeads] = useState(0);

  // Module 2 (Story) interactive counter state
  const [tappedIndices, setTappedIndices] = useState<number[]>([]);
  const [addedExtras, setAddedExtras] = useState(0);
  const [showCompareMatch, setShowCompareMatch] = useState(false);

  // Module 3 (Place Value) hands-on ten-bars & unit-beads state
  const [builtTens, setBuiltTens] = useState(0);
  const [builtOnes, setBuiltOnes] = useState(0);

  const tasks = useMemo(() => {
    if (mode === 'bonds_cpa') return generateBondSession(config);
    if (mode === 'story_cpa') return generateStorySession();
    return generateNumberLineSession(config);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode, config, sessionSeed]);

  const currentTask = tasks[idx];
  const meta = MODE_META[mode];

  // Reset per-task interactive manipulatives when task changes
  useEffect(() => {
    stopMathSpeech();
    setSolved(false);
    setWrongCount(0);
    setFeedbackZh('');
    setFeedbackEn('');
    setShowHelper(false);
    setTappedIndices([]);
    setAddedExtras(0);
    setShowCompareMatch(false);
    setBuiltTens(0);
    setBuiltOnes(0);

    if (mode === 'bonds_cpa' && currentTask) {
      const bt = currentTask as BondCpaTask;
      if (bt.stage === 'concrete_complete') {
        setLeftBeads(bt.knownPart);
        setRightBeads(0);
      } else {
        setLeftBeads(0);
        setRightBeads(0);
      }
    }
    return () => stopMathSpeech();
  }, [idx, sessionSeed, mode, currentTask]);

  // AUTO-READ EVERY MATH QUESTION ALOUD IMMEDIATELY (English-first by default!) + prefetch next question for 0ms
  useEffect(() => {
    if (!currentTask || finished || !autoRead) return;
    let cancelled = false;
    const speakLang: 'en' | 'zh' = lang === 'zh' ? 'zh' : 'en';
    const text = speakLang === 'en' ? currentTask.promptEn : currentTask.promptZh;

    // Prefetch next question audio in background so clicking Next speaks in 0ms!
    const nextTask = tasks[idx + 1];
    if (nextTask) {
      const nextText = speakLang === 'en' ? nextTask.promptEn : nextTask.promptZh;
      void fetchMathTtsBlobUrl(nextText, speakLang);
    }

    const timer = window.setTimeout(() => {
      if (cancelled) return;
      setIsSpeakingPrompt(true);
      void speakMathPrompt(text, speakLang, 1.04).finally(() => {
        if (!cancelled) setIsSpeakingPrompt(false);
      });
    }, 120);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
      stopMathSpeech();
    };
  }, [currentTask, idx, lang, autoRead, finished, tasks]);

  const switchLang = (next: MathLangMode) => {
    playWoodTap();
    setLang(next);
    onLangChange?.(next);
  };

  const speakCurrent = async (speakLang: 'zh' | 'en') => {
    if (!currentTask) return;
    playWoodTap();
    setIsSpeakingPrompt(true);
    try {
      const txt = speakLang === 'en' ? currentTask.promptEn : currentTask.promptZh;
      await speakMathPrompt(txt, speakLang, 1.04);
    } finally {
      setIsSpeakingPrompt(false);
    }
  };

  const markTaskSuccess = (conceptId: MathConceptId, successZh: string, successEn: string) => {
    const firstTry = wrongCount === 0;
    playChimeGood();
    setSolved(true);
    setFeedbackZh(successZh);
    setFeedbackEn(successEn);
    recordMathConceptAttempt(conceptId, firstTry);
    recordPracticeAttempt({
      mode: 'math',
      deckId,
      deckTitle,
      domain: 'math',
      itemKey: `math:${conceptId}:${currentTask?.id || idx}`,
      itemLabel: MATH_CONCEPT_LABELS[conceptId].zh,
      meaning: MATH_CONCEPT_LABELS[conceptId].en,
      correct: firstTry,
    });
    setSessionResults((prev) => [...prev, { conceptId, firstTry }]);
  };

  const markTaskWrong = (conceptId: MathConceptId, hintZh: string, hintEn: string) => {
    playGentleRetry();
    setWrongCount((w) => w + 1);
    setShowHelper(true);
    if (mode === 'story_cpa') setShowCompareMatch(true);
    setFeedbackZh(hintZh);
    setFeedbackEn(hintEn);
    recordMathConceptAttempt(conceptId, false);
  };

  const goNext = () => {
    playWoodTap();
    stopMathSpeech();
    if (idx + 1 >= tasks.length) {
      awardRoundStamp(deckId, 'math', deckTitle);
      onRoundFinished?.();
      setFinished(true);
    } else {
      setIdx((i) => i + 1);
    }
  };

  const restartNewRandomSet = () => {
    playWoodTap();
    setFinished(false);
    setIdx(0);
    setSessionResults([]);
    setSessionSeed((s) => s + 1);
  };

  // =========================================================================
  // RENDER SUMMARY SCREEN
  // =========================================================================
  if (finished) {
    const firstTryCount = sessionResults.filter((r) => r.firstTry).length;
    const weakConcepts = Array.from(
      new Set(sessionResults.filter((r) => !r.firstTry).map((r) => r.conceptId))
    );

    return (
      <div className="live-tutor-page">
        <div className="stage-topbar">
          <button type="button" className="back-btn" onClick={() => { playWoodTap(); onExit(); }}>
            ← 返回數學室
          </button>
          <div className="stage-title-wrap">
            <div className="stage-kicker">{meta.kicker}</div>
            <h2 className="stage-title">{deckTitle}</h2>
          </div>
          <div />
        </div>

        <div className="live-summary-card">
          <div className="live-summary-badge">🌟 CPA Math Complete · 過關成功！</div>
          <h3 className="live-summary-title">好叻呀！完成今輪 5 題蒙特梭利數學挑戰！</h3>
          <p className="live-summary-sub">
            {weakConcepts.length === 0
              ? '全部概念一擊即中！小朋友由實物操作去到算式應用都好穩陣！'
              : `建議下次重點重溫：${weakConcepts.map((c) => `${MATH_CONCEPT_LABELS[c].zh} (${MATH_CONCEPT_LABELS[c].en})`).join('、')}`}
          </p>
          <div className="live-summary-stats">
            <div className="live-stat">
              <strong>{firstTryCount} / {tasks.length}</strong>
              <span>一次過關題數</span>
            </div>
            <div className="live-stat">
              <strong>{tasks.length}</strong>
              <span>完成題數</span>
            </div>
          </div>
          <div className="live-summary-actions">
            <button type="button" className="btn-primary-wood" onClick={restartNewRandomSet}>
              🎲 再開一組全新隨機題目 →
            </button>
            {onOpenAiInterview && (
              <button type="button" className="btn-secondary-wood" onClick={onOpenAiInterview}>
                🎙️ 挑戰 AI 雙語面試官
              </button>
            )}
            <button type="button" className="btn-secondary-wood" onClick={onExit}>
              返回數學室
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (!currentTask) return null;

  // =========================================================================
  // MODULE-SPECIFIC WORKBENCH RENDERERS
  // =========================================================================
  const renderBondsBody = (t: BondCpaTask) => {
    const remainingInTray = Math.max(0, t.total - leftBeads - rightBeads);
    const isHandsOn = t.stage === 'concrete_split' || t.stage === 'concrete_complete';

    const checkHandsOn = () => {
      if (solved) return;
      if (leftBeads === t.knownPart && rightBeads === t.missingPart) {
        markTaskSuccess(
          t.conceptId,
          `完全正確！${t.knownPart} 同 ${t.missingPart} 合起來就係 ${t.total}（${t.knownPart} + ${t.missingPart} = ${t.total}）！`,
          `Spot on! ${t.knownPart} and ${t.missingPart} make ${t.total} (${t.knownPart} + ${t.missingPart} = ${t.total})!`
        );
      } else {
        const msgZh =
          leftBeads !== t.knownPart
            ? `先睇睇左邊木碗：要放 ${t.knownPart} 粒木珠（依家有 ${leftBeads} 粒）呀！`
            : `差少少！左邊有 ${leftBeads} 粒，右邊依家有 ${rightBeads} 粒，仲有 ${remainingInTray} 粒喺托盤未放落碗呀！`;
        const msgEn =
          leftBeads !== t.knownPart
            ? `Check the left bowl: put ${t.knownPart} beads there first (now ${leftBeads})!`
            : `Almost! Left has ${leftBeads}, right has ${rightBeads}. Put all ${t.total} beads into the bowls!`;
        markTaskWrong(t.conceptId, msgZh, msgEn);
      }
    };

    const pickWorksheetChoice = (val: number) => {
      if (solved) return;
      playWoodTap();
      if (val === t.missingPart) {
        setLeftBeads(t.missingSide === 'left' ? val : t.knownPart);
        setRightBeads(t.missingSide === 'right' ? val : t.knownPart);
        markTaskSuccess(
          t.conceptId,
          `好棒！${t.total} 可以分成 ${t.knownPart} 同 ${t.missingPart}！`,
          `Brilliant! ${t.knownPart} and ${t.missingPart} make ${t.total}!`
        );
      } else {
        // Slide open wooden beads automatically on mistake so child sees WHY!
        setLeftBeads(t.knownPart);
        setRightBeads(0);
        markTaskWrong(t.conceptId, t.hintZh, t.hintEn);
      }
    };

    const displayLeft = isHandsOn
      ? leftBeads
      : t.missingSide === 'left'
        ? solved
          ? t.missingPart
          : '?'
        : t.knownPart;
    const displayRight = isHandsOn
      ? rightBeads
      : t.missingSide === 'right'
        ? solved
          ? t.missingPart
          : '?'
        : t.knownPart;

    return (
      <div className="cpa-dual-layout">
        {/* LEFT: Hands-On Montessori Wooden Beads & Bowls (always on in Steps 1-2, helper-toggled in Step 3) */}
        {(isHandsOn || showHelper) && (
          <div className="cpa-concrete-panel">
            <div className="cpa-panel-tag">
              🪵 蒙特梭利木珠盤 · {remainingInTray > 0 ? `托盤仲剩 ${remainingInTray} 粒` : '全部木珠已放好！'}
            </div>

            <div className="bead-tray-box" aria-label="木珠托盤">
              {remainingInTray > 0 ? (
                Array.from({ length: remainingInTray }).map((_, i) => (
                  <button
                    key={i}
                    type="button"
                    className="wood-bead tray-bead"
                    disabled={solved}
                    onClick={() => {
                      playWoodTap();
                      if (t.stage === 'concrete_split' && leftBeads < t.knownPart) {
                        setLeftBeads((n) => n + 1);
                      } else {
                        setRightBeads((n) => n + 1);
                      }
                    }}
                    title="點一粒木珠放入木碗"
                  />
                ))
              ) : (
                <span className="bead-tray-empty">✨ {t.total} 粒木珠全部放入碗喇！</span>
              )}
            </div>

            <div className="bead-bowls-row">
              <div className="wood-bowl-card left">
                <div className="bowl-header">
                  <span>左邊木碗 · Left</span>
                  <strong>{leftBeads}</strong>
                </div>
                <div className="bowl-beads-area">
                  {Array.from({ length: leftBeads }).map((_, i) => (
                    <span key={i} className="wood-bead bowl-a" />
                  ))}
                </div>
                {t.stage === 'concrete_split' && !solved && (
                  <div className="bowl-step-btns">
                    <button
                      type="button"
                      className="wood-peg-btn"
                      disabled={leftBeads <= 0}
                      onClick={() => { playWoodTap(); setLeftBeads((n) => Math.max(0, n - 1)); }}
                    >
                      −1
                    </button>
                    <button
                      type="button"
                      className="wood-peg-btn add"
                      disabled={remainingInTray <= 0}
                      onClick={() => { playWoodTap(); setLeftBeads((n) => n + 1); }}
                    >
                      ＋1 粒
                    </button>
                  </div>
                )}
              </div>

              <div className="wood-bowl-card right">
                <div className="bowl-header">
                  <span>右邊木碗 · Right</span>
                  <strong>{rightBeads}</strong>
                </div>
                <div className="bowl-beads-area">
                  {Array.from({ length: rightBeads }).map((_, i) => (
                    <span key={i} className="wood-bead bowl-b" />
                  ))}
                </div>
                {!solved && (
                  <div className="bowl-step-btns">
                    <button
                      type="button"
                      className="wood-peg-btn"
                      disabled={rightBeads <= 0}
                      onClick={() => { playWoodTap(); setRightBeads((n) => Math.max(0, n - 1)); }}
                    >
                      −1
                    </button>
                    <button
                      type="button"
                      className="wood-peg-btn add"
                      disabled={remainingInTray <= 0}
                      onClick={() => { playWoodTap(); setRightBeads((n) => n + 1); }}
                    >
                      ＋1 粒
                    </button>
                  </div>
                )}
              </div>
            </div>

            {isHandsOn && !solved && (
              <button type="button" className="btn-primary-wood cpa-check-btn" onClick={checkHandsOn}>
                ✅ 檢查分與合 / Check My Bowls
              </button>
            )}
          </div>
        )}

        {/* RIGHT: Live Synced School Worksheet Number Bond + Horizontal Equation */}
        <div className="cpa-abstract-panel">
          <div className="cpa-panel-tag">📝 學校工作紙同步連結 · Worksheet Link</div>

          <div className="bond-diagram">
            <div className="bond-node total">{t.total}</div>
            <div className="bond-arms" aria-hidden="true">
              <span className="bond-arm left" />
              <span className="bond-arm right" />
            </div>
            <div className="bond-children">
              <div className={`bond-node part-a ${displayLeft === '?' ? 'blank' : ''}`}>{displayLeft}</div>
              <div className={`bond-node part-b ${displayRight === '?' ? 'blank' : ''}`}>{displayRight}</div>
            </div>
          </div>

          <div className={`cpa-equation-strip ${solved ? 'solved' : ''}`}>
            <span>{displayLeft}</span>
            <span className="eq-op">+</span>
            <span>{displayRight}</span>
            {isHandsOn && leftBeads + rightBeads !== t.total ? (
              <>
                <span className="eq-op">→</span>
                <span className="eq-goal">Goal: {t.total}</span>
              </>
            ) : (
              <>
                <span className="eq-op">=</span>
                <span className="eq-total">{t.total}</span>
              </>
            )}
          </div>

          {!isHandsOn && !solved && (
            <>
              <div className="cpa-choices-grid">
                {t.choices.map((c) => (
                  <button
                    key={c}
                    type="button"
                    className="cpa-num-choice"
                    onClick={() => pickWorksheetChoice(c)}
                  >
                    {c}
                  </button>
                ))}
              </div>
              {!showHelper && (
                <button
                  type="button"
                  className="pic-toggle-btn"
                  style={{ alignSelf: 'center', marginTop: 8 }}
                  onClick={() => {
                    playWoodTap();
                    setLeftBeads(t.knownPart);
                    setRightBeads(0);
                    setShowHelper(true);
                  }}
                >
                  🪵 打開木珠幫手 / Open Bead Helper
                </button>
              )}
            </>
          )}
        </div>
      </div>
    );
  };

  const renderStoryBody = (t: StoryCpaTask) => {
    const toggleTap = (i: number) => {
      if (solved) return;
      playWoodTap();
      setTappedIndices((prev) => (prev.includes(i) ? prev.filter((x) => x !== i) : [...prev, i]));
    };

    const pickStoryAnswer = (val: number) => {
      if (solved) return;
      playWoodTap();
      if (val === t.answer) {
        markTaskSuccess(
          t.conceptId,
          `好醒目！算式係 ${t.equationDisplay}，完全正確！`,
          `Fantastic! ${t.equationDisplay} — you got it!`
        );
      } else {
        markTaskWrong(t.conceptId, t.hintZh, t.hintEn);
      }
    };

    return (
      <div className="cpa-story-layout">
        {/* Magic Bilingual Keyword Clue Strip (always visible after 1st mistake or solve, or as subtle pill) */}
        <div className={`story-keyword-bar ${showHelper || solved ? 'highlighted' : ''}`}>
          <span>🔑 考試關鍵詞：</span>
          <strong>
            「{t.keywordZh}」 / “{t.keywordEn}”
          </strong>
          {(showHelper || solved) && (
            <span className="story-op-pill">
              {t.op === '+' ? '➕ 加法 Plus' : '➖ 減法 Minus'}
            </span>
          )}
        </div>

        {/* Real Nano Banana Photo Interactive Mat */}
        <div className="story-photo-mat">
          {t.storyKind === 'add' && (
            <div className="story-groups-row">
              <div className="story-photo-group">
                <div className="story-group-cap">原本有 {t.numA}</div>
                <div className="story-photo-grid">
                  {Array.from({ length: t.numA }).map((_, i) => {
                    const order = tappedIndices.indexOf(i);
                    return (
                      <button
                        key={i}
                        type="button"
                        className={`story-photo-tile ${order >= 0 ? 'counted' : ''}`}
                        onClick={() => toggleTap(i)}
                      >
                        <img src={t.objA.photoUrl} alt={t.objA.enSingular} />
                        {order >= 0 && <span className="tile-count-badge">{order + 1}</span>}
                      </button>
                    );
                  })}
                </div>
              </div>
              <div className="story-plus-sep">＋</div>
              <div className="story-photo-group added">
                <div className="story-group-cap">再加 {t.numB}</div>
                <div className="story-photo-grid">
                  {Array.from({ length: t.numB }).map((_, j) => {
                    const keyIdx = 100 + j;
                    const order = tappedIndices.indexOf(keyIdx);
                    return (
                      <button
                        key={keyIdx}
                        type="button"
                        className={`story-photo-tile ${order >= 0 ? 'counted' : ''}`}
                        onClick={() => toggleTap(keyIdx)}
                      >
                        <img src={t.objA.photoUrl} alt={t.objA.enSingular} />
                        {order >= 0 && <span className="tile-count-badge">{order + 1}</span>}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {t.storyKind === 'sub' && (
            <div className="story-sub-wrap">
              <div className="story-group-cap">
                👆 小朋友可以親手點相片劃走 {t.numB} {t.objA.zhMeasure}（已劃走 {tappedIndices.length}）
              </div>
              <div className="story-photo-grid large">
                {Array.from({ length: t.numA }).map((_, i) => {
                  const autoCrossed = (showHelper || solved) && tappedIndices.length === 0 && i >= t.numA - t.numB;
                  const crossed = tappedIndices.includes(i) || autoCrossed;
                  return (
                    <button
                      key={i}
                      type="button"
                      className={`story-photo-tile ${crossed ? 'crossed' : ''}`}
                      onClick={() => toggleTap(i)}
                    >
                      <img src={t.objA.photoUrl} alt={t.objA.enSingular} />
                      {crossed && <span className="tile-cross-mark">✕</span>}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {t.storyKind === 'compare' && t.objB && (
            <div className="story-compare-wrap">
              <div className="compare-row">
                <span className="compare-row-label">{t.objA.zhName} ({t.numA})</span>
                <div className="compare-row-tiles">
                  {Array.from({ length: t.numA }).map((_, i) => {
                    const isExtra = i >= t.numB;
                    return (
                      <div
                        key={i}
                        className={`story-photo-tile sm ${
                          showCompareMatch && isExtra ? 'extra-highlight' : showCompareMatch ? 'matched-pair' : ''
                        }`}
                      >
                        <img src={t.objA.photoUrl} alt={t.objA.enSingular} />
                        {showCompareMatch && isExtra && (
                          <span className="tile-count-badge extra">+{i - t.numB + 1}</span>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
              <div className="compare-row">
                <span className="compare-row-label">{t.objB.zhName} ({t.numB})</span>
                <div className="compare-row-tiles">
                  {Array.from({ length: t.numB }).map((_, i) => (
                    <div
                      key={i}
                      className={`story-photo-tile sm ${showCompareMatch ? 'matched-pair' : ''}`}
                    >
                      <img src={t.objB!.photoUrl} alt={t.objB!.enSingular} />
                    </div>
                  ))}
                </div>
              </div>
              {!showCompareMatch && !solved && (
                <button
                  type="button"
                  className="pic-toggle-btn"
                  style={{ alignSelf: 'center', marginTop: 6 }}
                  onClick={() => {
                    playWoodTap();
                    setShowCompareMatch(true);
                  }}
                >
                  🔗 打開「一對一配對」幫手 / 1-to-1 Match Helper
                </button>
              )}
            </div>
          )}

          {t.storyKind === 'missing_add' && (
            <div className="story-missing-wrap">
              <div className="story-group-cap">
                已有 {t.numA} {t.objA.zhMeasure} ＋ 你加咗 <strong>{addedExtras}</strong> {t.objA.zhMeasure} ＝{' '}
                <strong>{t.numA + addedExtras}</strong>（目標：{t.numB}）
              </div>
              <div className="story-photo-grid large">
                {Array.from({ length: t.numA }).map((_, i) => (
                  <div key={`orig-${i}`} className="story-photo-tile">
                    <img src={t.objA.photoUrl} alt={t.objA.enSingular} />
                  </div>
                ))}
                {Array.from({ length: addedExtras }).map((_, j) => (
                  <div key={`add-${j}`} className="story-photo-tile extra-highlight">
                    <img src={t.objA.photoUrl} alt={t.objA.enSingular} />
                    <span className="tile-count-badge extra">+{j + 1}</span>
                  </div>
                ))}
              </div>
              {!solved && (
                <div className="bowl-step-btns" style={{ justifyContent: 'center', marginTop: 8 }}>
                  <button
                    type="button"
                    className="wood-peg-btn"
                    disabled={addedExtras <= 0}
                    onClick={() => { playWoodTap(); setAddedExtras((n) => Math.max(0, n - 1)); }}
                  >
                    − 減一個
                  </button>
                  <button
                    type="button"
                    className="wood-peg-btn add"
                    disabled={t.numA + addedExtras >= 12}
                    onClick={() => { playWoodTap(); setAddedExtras((n) => n + 1); }}
                  >
                    ＋ 加多一個 (+1)
                  </button>
                </div>
              )}
            </div>
          )}
        </div>

        {/* School Exam Equation Bridge + Answer Choices */}
        <div className={`cpa-equation-strip ${solved ? 'solved' : ''}`}>
          <span>{t.equationParts.left}</span>
          <span className="eq-op">{t.equationParts.op}</span>
          <span className={t.equationParts.blank === 'right' && !solved ? 'eq-blank' : ''}>
            {t.equationParts.blank === 'right' ? (solved ? t.answer : '?') : t.equationParts.right}
          </span>
          <span className="eq-op">=</span>
          <span className={t.equationParts.blank === 'result' && !solved ? 'eq-blank' : 'eq-total'}>
            {t.equationParts.blank === 'result' ? (solved ? t.answer : '?') : t.equationParts.total}
          </span>
        </div>

        {!solved && (
          <div className="cpa-choices-grid">
            {t.choices.map((c) => (
              <button key={c} type="button" className="cpa-num-choice" onClick={() => pickStoryAnswer(c)}>
                {c}
              </button>
            ))}
          </div>
        )}
      </div>
    );
  };

  const renderNumberLineBody = (t: NumberLineCpaTask) => {
    const pickNlChoice = (val: number) => {
      if (solved) return;
      playWoodTap();
      if (val === t.answer) {
        markTaskSuccess(
          t.conceptId,
          `完全正確！答案就係 ${t.answer}！`,
          `Spot on! The number is ${t.answer}!`
        );
      } else {
        markTaskWrong(t.conceptId, t.hintZh, t.hintEn);
      }
    };

    if (t.taskKind === 'place_value') {
      const builtTotal = builtTens * 10 + builtOnes;
      const checkPlaceValue = () => {
        if (solved) return;
        if (builtTotal === t.targetNumber) {
          markTaskSuccess(
            t.conceptId,
            `好叻呀！${builtTens} 條十位棒（${builtTens * 10}）＋ ${builtOnes} 粒個位珠 ＝ ${t.targetNumber}！`,
            `Awesome! ${builtTens} ten-bars (${builtTens * 10}) + ${builtOnes} ones = ${t.targetNumber}!`
          );
        } else {
          markTaskWrong(
            t.conceptId,
            `依家砌到 ${builtTotal}，距離 ${t.targetNumber} 仲差少少！${t.hintZh}`,
            `You built ${builtTotal}. Try again! ${t.hintEn}`
          );
        }
      };

      return (
        <div className="pv-builder-wrap">
          <div className="pv-target-banner">
            <div className="pv-target-num">{t.targetNumber}</div>
            <div className="pv-live-readout">
              目前砌出：<strong>{builtTotal}</strong>（{builtTens} 個十 ＋ {builtOnes} 個一）
            </div>
          </div>

          <div className="pv-mats-row">
            <div className="pv-mat-col tens">
              <div className="bowl-header">
                <span>十位棒 · Tens (10)</span>
                <strong>{builtTens * 10}</strong>
              </div>
              <div className="ten-bars-stage">
                {Array.from({ length: builtTens }).map((_, i) => (
                  <div key={i} className="montessori-ten-bar" title="10">
                    {Array.from({ length: 10 }).map((__, b) => (
                      <span key={b} className="ten-bar-bead" />
                    ))}
                  </div>
                ))}
                {builtTens === 0 && <span className="bead-tray-empty">未放十位棒</span>}
              </div>
              {!solved && (
                <div className="bowl-step-btns">
                  <button
                    type="button"
                    className="wood-peg-btn"
                    disabled={builtTens <= 0}
                    onClick={() => { playWoodTap(); setBuiltTens((n) => Math.max(0, n - 1)); }}
                  >
                    −10
                  </button>
                  <button
                    type="button"
                    className="wood-peg-btn add"
                    disabled={builtTens >= 5}
                    onClick={() => { playWoodTap(); setBuiltTens((n) => n + 1); }}
                  >
                    ＋1 條十位棒
                  </button>
                </div>
              )}
            </div>

            <div className="pv-mat-col ones">
              <div className="bowl-header">
                <span>個位珠 · Ones (1)</span>
                <strong>{builtOnes}</strong>
              </div>
              <div className="bowl-beads-area">
                {Array.from({ length: builtOnes }).map((_, i) => (
                  <span key={i} className="wood-bead bowl-b" />
                ))}
                {builtOnes === 0 && <span className="bead-tray-empty">未放個位珠</span>}
              </div>
              {!solved && (
                <div className="bowl-step-btns">
                  <button
                    type="button"
                    className="wood-peg-btn"
                    disabled={builtOnes <= 0}
                    onClick={() => { playWoodTap(); setBuiltOnes((n) => Math.max(0, n - 1)); }}
                  >
                    −1
                  </button>
                  <button
                    type="button"
                    className="wood-peg-btn add"
                    disabled={builtOnes >= 9}
                    onClick={() => { playWoodTap(); setBuiltOnes((n) => n + 1); }}
                  >
                    ＋1 粒個位珠
                  </button>
                </div>
              )}
            </div>
          </div>

          {!solved && (
            <button type="button" className="btn-primary-wood cpa-check-btn" onClick={checkPlaceValue}>
              ✅ 檢查砌啱 {t.targetNumber} 未 / Check My Number
            </button>
          )}
        </div>
      );
    }

    // Track Forward / Backward OR Before / Between
    const trackList =
      t.taskKind === 'before_after' && t.anchorNum
        ? t.askRelation === 'before'
          ? [t.anchorNum - 1, t.anchorNum, t.anchorNum + 1]
          : [t.anchorNum - 1, t.anchorNum, t.anchorNum + 1]
        : t.nums || [];
    const missPos =
      t.taskKind === 'before_after'
        ? t.askRelation === 'before'
          ? 0
          : 1
        : t.missingIdx ?? 2;

    return (
      <div className="nl-stage-wrap">
        <div className="nl-direction-badge">
          {t.taskKind === 'track_bwd'
            ? '⬅️ 倒數（每次減 1 · Count Backwards −1）'
            : t.taskKind === 'track_fwd'
              ? '➡️ 順數（每次加 1 · Count Forwards +1）'
              : t.askRelation === 'before'
                ? '◀ 搵「前面一個」 · What comes BEFORE?'
                : '◀▶ 搵「正中間」 · What comes BETWEEN?'}
        </div>

        <div className="nl-wooden-track">
          {trackList.map((num, ti) => {
            const isMiss = ti === missPos;
            const isTenMark = num % 10 === 0;
            return (
              <React.Fragment key={ti}>
                <button
                  type="button"
                  className={`nl-tile ${isMiss ? (solved ? 'solved' : 'missing') : ''} ${isTenMark ? 'ten-boundary' : ''}`}
                  onClick={() => {
                    playWoodTap();
                    if (!isMiss || solved) {
                      void speakMathPrompt(String(num), lang === 'en' ? 'en' : 'zh', 1.0);
                    }
                  }}
                >
                  <span className="nl-tile-num">{isMiss && !solved ? '?' : num}</span>
                  {isTenMark && <span className="nl-ten-tag">十位界</span>}
                </button>
                {ti < trackList.length - 1 && (
                  <span className="nl-hop-arrow">{t.taskKind === 'track_bwd' ? '−1→' : '+1→'}</span>
                )}
              </React.Fragment>
            );
          })}
        </div>

        {!solved && (
          <div className="cpa-choices-grid">
            {t.choices.map((c) => (
              <button key={c} type="button" className="cpa-num-choice" onClick={() => pickNlChoice(c)}>
                {c}
              </button>
            ))}
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="live-tutor-page">
      <div className="stage-topbar">
        <button
          type="button"
          className="back-btn"
          onClick={() => {
            playWoodTap();
            stopMathSpeech();
            onExit();
          }}
        >
          ← 返回數學室
        </button>

        <div className="stage-title-wrap">
          <div className="stage-kicker">{meta.kicker}</div>
          <h2 className="stage-title">
            {deckTitle || (lang === 'zh' ? meta.titleZh : meta.titleEn)}
          </h2>
        </div>

        <div className="stage-topbar-right">
          <button
            type="button"
            className="speed-pill-btn"
            onClick={() => {
              playWoodTap();
              setAutoRead((a) => !a);
            }}
            title="開題時自動讀出題目"
          >
            {autoRead ? '🔊 自動讀題：開' : '🔇 自動讀題：關'}
          </button>
          <div className="math-lang-pills" role="group" aria-label="數學教學語言切換">
            <button
              type="button"
              className={`math-lang-pill ${lang === 'en' ? 'active' : ''}`}
              onClick={() => switchLang('en')}
            >
              🇬🇧 English
            </button>
            <button
              type="button"
              className={`math-lang-pill ${lang === 'both' ? 'active' : ''}`}
              onClick={() => switchLang('both')}
            >
              🇬🇧🇭🇰 英中
            </button>
            <button
              type="button"
              className={`math-lang-pill ${lang === 'zh' ? 'active' : ''}`}
              onClick={() => switchLang('zh')}
            >
              🇭🇰 中文
            </button>
          </div>
        </div>
      </div>

      <div className="cpa-main-card">
        <div className="live-progress-strip">
          <span>
            Q <strong>{idx + 1}</strong> / {tasks.length} ·{' '}
            <em>{lang === 'zh' ? currentTask.stageLabelZh : currentTask.stageLabelEn}</em>
          </span>
          <div className="live-progress-bar">
            <div
              className="live-progress-fill"
              style={{ width: `${Math.round(((idx + (solved ? 1 : 0)) / tasks.length) * 100)}%` }}
            />
          </div>
        </div>

        {/* English-First Prompt Header — Auto-Read Aloud Immediately on Every Question! */}
        <div className="cpa-prompt-box">
          <div className="cpa-prompt-texts">
            {(lang === 'en' || lang === 'both') && (
              <p className="cpa-prompt-zh">{currentTask.promptEn}</p>
            )}
            {(lang === 'zh' || lang === 'both') && (
              <p className={`cpa-prompt-en ${lang === 'both' ? 'sub' : ''}`}>{currentTask.promptZh}</p>
            )}
          </div>
          <div className="cpa-voice-btns">
            {(lang === 'en' || lang === 'both') && (
              <button
                type="button"
                className="pic-toggle-btn"
                disabled={isSpeakingPrompt}
                onClick={() => void speakCurrent('en')}
              >
                {isSpeakingPrompt ? '🔊 Reading…' : '🔊 Listen Again (Miss Emma)'}
              </button>
            )}
            {(lang === 'zh' || lang === 'both') && (
              <button
                type="button"
                className="pic-toggle-btn"
                disabled={isSpeakingPrompt}
                onClick={() => void speakCurrent('zh')}
              >
                🔊 陳老師讀題
              </button>
            )}
          </div>
        </div>

        {/* Interactive CPA Body */}
        {mode === 'bonds_cpa' && renderBondsBody(currentTask as BondCpaTask)}
        {mode === 'story_cpa' && renderStoryBody(currentTask as StoryCpaTask)}
        {mode === 'numline_cpa' && renderNumberLineBody(currentTask as NumberLineCpaTask)}

        {/* Warm Feedback & Next Button */}
        {(feedbackZh || feedbackEn) && (
          <div className={`cpa-feedback-banner ${solved ? 'ok' : 'hint'}`}>
            <div>
              {(lang === 'en' || lang === 'both') && <div>{feedbackEn}</div>}
              {(lang === 'zh' || lang === 'both') && (
                <div className={lang === 'both' ? 'cpa-fb-en' : ''}>{feedbackZh}</div>
              )}
            </div>
            {solved && (
              <button type="button" className="btn-primary-wood" onClick={goNext}>
                {idx + 1 >= tasks.length ? 'See Results · 睇成績 →' : 'Next · 下一題 →'}
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
