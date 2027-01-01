import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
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
import { playChimeGood, playSoftThud, playWoodTap } from '../lib/audio';
import { base64ToArrayBuffer, HandsFreeCantoneseEngine } from '../lib/cantoneseTutor';
import {
  fetchMathTtsBlobUrl,
  requestMathTutorTurn,
  speakMathPrompt,
  stopMathSpeech,
} from '../lib/mathTutor';
import { awardRoundStamp, recordPracticeAttempt } from '../lib/storage';
import {
  RealisticTeacherStage,
  type LipSyncFrame,
  type TeacherGesture,
} from './RealisticTeacherStage';
import type { TeacherMood } from './AnimatedTeacherAvatar';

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
    kicker: 'NUMBER TRACK · 順數與倒數',
    titleZh: '順數・倒數數線練習',
    titleEn: 'Count On & Count Back Track',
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
  const langRef = useRef<MathLangMode>(initialLang);
  useEffect(() => {
    langRef.current = lang;
  }, [lang]);

  const [autoRead, setAutoRead] = useState(true);
  const [sessionSeed, setSessionSeed] = useState(0);
  const [idx, setIdx] = useState(0);
  const [solved, setSolved] = useState(false);
  const solvedRef = useRef(false);
  useEffect(() => {
    solvedRef.current = solved;
  }, [solved]);

  const [wrongCount, setWrongCount] = useState(0);
  const wrongCountRef = useRef(0);
  useEffect(() => {
    wrongCountRef.current = wrongCount;
  }, [wrongCount]);

  const [feedbackZh, setFeedbackZh] = useState('');
  const [feedbackEn, setFeedbackEn] = useState('');
  const [showHelper, setShowHelper] = useState(false);
  const [sessionResults, setSessionResults] = useState<{ conceptId: MathConceptId; firstTry: boolean }[]>([]);
  const [finished, setFinished] = useState(false);

  // Live Photorealistic AI Teacher State (Miss Emma in EN/Both, Miss Chan in ZH)
  const [mood, setMood] = useState<TeacherMood>('friendly');
  const [gesture, setGesture] = useState<TeacherGesture>('wave');
  const [lipSync, setLipSync] = useState<LipSyncFrame>({ rms: 0, lowRatio: 0, highRatio: 0 });
  const [micLevel, setMicLevel] = useState(0);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [isThinking, setIsThinking] = useState(false);
  const [isListening, setIsListening] = useState(false);
  const [voiceChatOn, setVoiceChatOn] = useState(false);
  const [voiceError, setVoiceError] = useState<string | null>(null);
  const [teacherCaption, setTeacherCaption] = useState('');
  const [kidHeard, setKidHeard] = useState('');

  const engineRef = useRef<HandsFreeCantoneseEngine | null>(null);
  const voiceChatOnRef = useRef(false);
  const turnBusyRef = useRef(false);
  const unmountedRef = useRef(false);

  // Module 1 (Number Bonds) hands-on bowl state
  const [leftBeads, setLeftBeads] = useState(0);
  const [rightBeads, setRightBeads] = useState(0);

  // Module 2 (Story) interactive counter state
  const [tappedIndices, setTappedIndices] = useState<number[]>([]);
  const [addedExtras, setAddedExtras] = useState(0);
  const [showCompareMatch, setShowCompareMatch] = useState(false);

  const tasks = useMemo(() => {
    if (mode === 'bonds_cpa') return generateBondSession(config);
    if (mode === 'story_cpa') return generateStorySession();
    return generateNumberLineSession(config);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode, config, sessionSeed]);

  const currentTask = tasks[idx];
  const currentTaskRef = useRef(currentTask);
  useEffect(() => {
    currentTaskRef.current = currentTask;
  }, [currentTask]);

  const meta = MODE_META[mode];
  const speakLang: 'en' | 'zh' = lang === 'zh' ? 'zh' : 'en';
  const activeTeacherId: 'emma' | 'chan' = speakLang === 'zh' ? 'chan' : 'emma';

  useEffect(() => {
    unmountedRef.current = false;
    return () => {
      unmountedRef.current = true;
      stopMathSpeech();
      engineRef.current?.stop();
      engineRef.current = null;
    };
  }, []);

  /** Speak text through the teacher (with real lip-sync if live engine is active, or gentle speaking animation!) */
  const speakAsTeacher = useCallback(
    async (
      text: string,
      targetLang: 'en' | 'zh',
      opts?: { mood?: TeacherMood; gesture?: TeacherGesture; inlineAudioBase64?: string }
    ) => {
      if (unmountedRef.current || !text.trim()) return;
      if (opts?.mood) setMood(opts.mood);
      if (opts?.gesture) setGesture(opts.gesture);
      setTeacherCaption(text);

      const engine = engineRef.current;
      if (engine && voiceChatOnRef.current) {
        setIsListening(false);
        engine.pauseListening();
        try {
          if (opts?.inlineAudioBase64) {
            await engine.playAudioBuffer(base64ToArrayBuffer(opts.inlineAudioBase64), 1.04);
          } else {
            const url = await fetchMathTtsBlobUrl(text, targetLang);
            if (url && !unmountedRef.current) {
              const ok = await engine.playAudioUrl(url, 1.04);
              if (!ok) await speakMathPrompt(text, targetLang, 1.04);
            } else {
              await speakMathPrompt(text, targetLang, 1.04);
            }
          }
        } finally {
          if (!unmountedRef.current && voiceChatOnRef.current && !turnBusyRef.current) {
            setMood('listening');
            setGesture('listen');
            setIsListening(true);
            engine.beginListening();
          }
        }
        return;
      }

      // Non-mic mode: still animate teacher speaking gently while Miss Emma / Miss Chan reads aloud!
      setIsSpeaking(true);
      let animTimer = 0;
      animTimer = window.setInterval(() => {
        setLipSync({
          rms: 0.28 + Math.random() * 0.42,
          lowRatio: 0.35 + Math.random() * 0.3,
          highRatio: 0.2 + Math.random() * 0.25,
        });
      }, 110);
      try {
        if (opts?.inlineAudioBase64) {
          const blob = new Blob([base64ToArrayBuffer(opts.inlineAudioBase64)], { type: 'audio/wav' });
          const u = URL.createObjectURL(blob);
          await new Promise<void>((resolve) => {
            const a = new Audio(u);
            a.playbackRate = 1.04;
            a.onended = () => { URL.revokeObjectURL(u); resolve(); };
            a.onerror = () => { URL.revokeObjectURL(u); resolve(); };
            window.setTimeout(() => { URL.revokeObjectURL(u); resolve(); }, 12_000);
            a.play().catch(() => { URL.revokeObjectURL(u); resolve(); });
          });
        } else {
          await speakMathPrompt(text, targetLang, 1.04);
        }
      } finally {
        window.clearInterval(animTimer);
        if (!unmountedRef.current) {
          setIsSpeaking(false);
          setLipSync({ rms: 0, lowRatio: 0, highRatio: 0 });
        }
      }
    },
    []
  );

  // Build concise question metadata for AI teacher conversation ("I don't know / Why? / spoken answer")
  const getTaskContext = useCallback((t: BondCpaTask | StoryCpaTask | NumberLineCpaTask) => {
    if (mode === 'bonds_cpa') {
      const bt = t as BondCpaTask;
      return {
        expectedAnswer: bt.missingPart,
        equation: `${bt.knownPart} and ${bt.missingPart} makes ${bt.total}`,
        conceptLabel: 'Number Bonds (X and Y makes Z)',
      };
    }
    if (mode === 'story_cpa') {
      const st = t as StoryCpaTask;
      return {
        expectedAnswer: st.answer,
        equation: st.equationDisplay,
        conceptLabel: st.stageLabelEn,
      };
    }
    const nt = t as NumberLineCpaTask;
    return {
      expectedAnswer: nt.answer,
      equation: `${nt.answer}`,
      conceptLabel: nt.stageLabelEn,
    };
  }, [mode]);

  const markTaskSuccess = useCallback(
    (conceptId: MathConceptId, successZh: string, successEn: string, skipVoice = false) => {
      const firstTry = wrongCountRef.current === 0;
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
        itemKey: `math:${conceptId}:${currentTaskRef.current?.id || idx}`,
        itemLabel: MATH_CONCEPT_LABELS[conceptId].zh,
        meaning: MATH_CONCEPT_LABELS[conceptId].en,
        correct: firstTry,
      });
      setSessionResults((prev) => [...prev, { conceptId, firstTry }]);

      if (!skipVoice) {
        const activeLang: 'en' | 'zh' = langRef.current === 'zh' ? 'zh' : 'en';
        void speakAsTeacher(activeLang === 'en' ? successEn : successZh, activeLang, {
          mood: 'praising',
          gesture: 'praise',
        });
      }
    },
    [deckId, deckTitle, idx, speakAsTeacher]
  );

  // Handle live child voice (e.g. "I don't know", "Why?", "我唔明", OR speaking the numeric answer!)
  const handleLiveChildSpeech = useCallback(
    async (extra: { audioBase64?: string; audioMime?: string; textInput?: string }) => {
      const t = currentTaskRef.current;
      if (!t || unmountedRef.current || turnBusyRef.current) return;
      turnBusyRef.current = true;
      setIsListening(false);
      setIsThinking(true);
      setVoiceError(null);
      engineRef.current?.pauseListening();

      const activeLang: 'en' | 'zh' = langRef.current === 'zh' ? 'zh' : 'en';
      const ctx = getTaskContext(t);

      try {
        const decision = await requestMathTutorTurn({
          lang: activeLang,
          conceptLabel: ctx.conceptLabel,
          questionPrompt: activeLang === 'en' ? t.promptEn : t.promptZh,
          expectedAnswer: ctx.expectedAnswer,
          equation: ctx.equation,
          scaffoldHint: activeLang === 'en' ? t.hintEn : t.hintZh,
          attemptsOnQuestion: wrongCountRef.current,
          audioBase64: extra.audioBase64,
          audioMime: extra.audioMime,
          textInput: extra.textInput,
        });

        if (unmountedRef.current) return;
        setIsThinking(false);

        if (decision.action === 'ignore_noise' || decision.isNoise) return;

        if (decision.childHeard) {
          setKidHeard(decision.childHeard);
        }
        if (decision.showVisualHelper) {
          setShowHelper(true);
          if (mode === 'story_cpa') setShowCompareMatch(true);
          if (mode === 'bonds_cpa') {
            const bt = t as BondCpaTask;
            if (bt.stage === 'worksheet_missing') {
              setLeftBeads(bt.knownPart);
              setRightBeads(0);
            }
          }
        }

        if (decision.isCorrect && !solvedRef.current) {
          if (mode === 'bonds_cpa') {
            const bt = t as BondCpaTask;
            setLeftBeads(bt.missingSide === 'left' ? bt.missingPart : bt.knownPart);
            setRightBeads(bt.missingSide === 'right' ? bt.missingPart : bt.knownPart);
          }
          markTaskSuccess(
            t.conceptId,
            decision.replyText || `好叻呀！答案係 ${ctx.expectedAnswer}！`,
            decision.replyText || `Well done! The answer is ${ctx.expectedAnswer}!`,
            true
          );
          await speakAsTeacher(decision.replyText, activeLang, {
            mood: 'praising',
            gesture: 'praise',
            inlineAudioBase64: decision.inlineAudioBase64,
          });
        } else {
          if (decision.detectedNumber !== null && decision.detectedNumber !== undefined) {
            setWrongCount((w) => w + 1);
            recordMathConceptAttempt(t.conceptId, false);
          }
          if (activeLang === 'en') {
            setFeedbackEn(decision.replyText);
            setFeedbackZh(decision.parentTipZh || '');
          } else {
            setFeedbackZh(decision.replyText);
            setFeedbackEn('');
          }
          await speakAsTeacher(decision.replyText, activeLang, {
            mood: decision.mood || 'hinting',
            gesture: decision.gesture || 'hint',
            inlineAudioBase64: decision.inlineAudioBase64,
          });
        }
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        setVoiceError(msg);
      } finally {
        setIsThinking(false);
        turnBusyRef.current = false;
        if (!unmountedRef.current && voiceChatOnRef.current) {
          setMood('listening');
          setGesture('listen');
          setIsListening(true);
          engineRef.current?.beginListening();
        }
      }
    },
    [getTaskContext, markTaskSuccess, mode, speakAsTeacher]
  );

  // Toggle live hands-free mic right inside the school weekly math lab!
  const toggleVoiceChat = async () => {
    playWoodTap();
    setVoiceError(null);
    if (voiceChatOnRef.current) {
      voiceChatOnRef.current = false;
      setVoiceChatOn(false);
      setIsListening(false);
      engineRef.current?.stop();
      engineRef.current = null;
      return;
    }

    const engine = new HandsFreeCantoneseEngine();
    engineRef.current = engine;
    try {
      await engine.start({
        vadProfile: 'fast',
        onLipSync: setLipSync,
        onMicLevel: setMicLevel,
        onSpeakingChange: setIsSpeaking,
        onUtteranceCaptured: (audioBase64, mimeType) => {
          void handleLiveChildSpeech({ audioBase64, audioMime: mimeType });
        },
        onIdleTimeout: () => {
          // Stay quietly ready while child works with hands-on manipulatives
          if (!unmountedRef.current && voiceChatOnRef.current) {
            engine.beginListening();
          }
        },
      });
      voiceChatOnRef.current = true;
      setVoiceChatOn(true);
      const greeting =
        speakLang === 'zh'
          ? '陳老師聽緊你講嘢呀！唔明或者想答都可以直接開口講！'
          : "I'm listening! You can tell me your answer, or say 'I don't know' anytime!";
      await speakAsTeacher(greeting, speakLang, { mood: 'friendly', gesture: 'wave' });
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      setVoiceError(
        /Permission denied|NotAllowedError/i.test(msg)
          ? '請允許麥克風權限，咁小朋友就可以直接開口問老師！'
          : msg
      );
      engine.stop();
      engineRef.current = null;
    }
  };

  // Reset per-task interactive manipulatives when task changes
  useEffect(() => {
    stopMathSpeech();
    setSolved(false);
    setWrongCount(0);
    setFeedbackZh('');
    setFeedbackEn('');
    setKidHeard('');
    setShowHelper(false);
    setTappedIndices([]);
    setAddedExtras(0);
    setShowCompareMatch(false);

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
  }, [idx, sessionSeed, mode, currentTask]);

  // AUTO-READ EVERY MATH QUESTION ALOUD IMMEDIATELY (English-first by default!) — single clean TTS call, no concurrent prefetch spam
  useEffect(() => {
    if (!currentTask || finished) return;
    const activeLang: 'en' | 'zh' = lang === 'zh' ? 'zh' : 'en';
    const text = activeLang === 'en' ? currentTask.promptEn : currentTask.promptZh;
    setTeacherCaption(text);

    if (!autoRead) return;

    let cancelled = false;
    const timer = window.setTimeout(() => {
      if (cancelled) return;
      void speakAsTeacher(text, activeLang, { mood: 'friendly', gesture: idx === 0 ? 'wave' : 'idle' });
    }, 140);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
      stopMathSpeech();
    };
  }, [currentTask, idx, lang, autoRead, finished, speakAsTeacher]);

  const switchLang = (next: MathLangMode) => {
    playWoodTap();
    setLang(next);
    onLangChange?.(next);
  };

  /** Wrong answer: NEVER play Cantonese audio in English mode! Play soft wood thud + speak WHY it's wrong! */
  const markTaskWrongWithExplanation = (conceptId: MathConceptId, explainZh: string, explainEn: string) => {
    playSoftThud();
    setWrongCount((w) => w + 1);
    setShowHelper(true);
    if (mode === 'story_cpa') setShowCompareMatch(true);
    setFeedbackZh(explainZh);
    setFeedbackEn(explainEn);
    recordMathConceptAttempt(conceptId, false);

    const activeLang: 'en' | 'zh' = langRef.current === 'zh' ? 'zh' : 'en';
    void speakAsTeacher(activeLang === 'en' ? explainEn : explainZh, activeLang, {
      mood: 'hinting',
      gesture: 'hint',
    });
  };

  /** Instant "I don't understand / 我唔明" button — opens concrete visual helper & explains gently out loud! */
  const handleAskTeacherHelp = () => {
    if (!currentTask) return;
    playWoodTap();
    setShowHelper(true);
    if (mode === 'story_cpa') setShowCompareMatch(true);
    if (mode === 'bonds_cpa') {
      const bt = currentTask as BondCpaTask;
      if (bt.stage === 'worksheet_missing') {
        setLeftBeads(bt.knownPart);
        setRightBeads(0);
      }
    }
    const helpEn = `That's totally okay! Let's work it out together. ${currentTask.hintEn}`;
    const helpZh = `唔緊要呀，老師陪你一齊睇！${currentTask.hintZh}`;
    setFeedbackEn(helpEn);
    setFeedbackZh(helpZh);
    const activeLang: 'en' | 'zh' = lang === 'zh' ? 'zh' : 'en';
    void speakAsTeacher(activeLang === 'en' ? helpEn : helpZh, activeLang, {
      mood: 'friendly',
      gesture: 'hint',
    });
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
          <div className="live-summary-badge">🌟 Well Done · 過關成功！</div>
          <h3 className="live-summary-title">Fantastic job! 完成今輪 {tasks.length} 題數學練習！</h3>
          <p className="live-summary-sub">
            {weakConcepts.length === 0
              ? '全部題目一擊即中，概念非常穩陣！'
              : `建議下次重點重溫：${weakConcepts.map((c) => `${MATH_CONCEPT_LABELS[c].en} (${MATH_CONCEPT_LABELS[c].zh})`).join('、')}`}
          </p>
          <div className="live-summary-stats">
            <div className="live-stat">
              <strong>
                {firstTryCount} / {tasks.length}
              </strong>
              <span>一次過關題數</span>
            </div>
            <div className="live-stat">
              <strong>{tasks.length}</strong>
              <span>完成題數</span>
            </div>
          </div>
          <div className="live-summary-actions">
            <button type="button" className="btn-primary-wood" onClick={restartNewRandomSet}>
              🎲 Play Again (New Random Questions) →
            </button>
            {onOpenAiInterview && (
              <button type="button" className="btn-secondary-wood" onClick={onOpenAiInterview}>
                🎙️ Miss Emma AI 1-on-1 Practice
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
  // MODULE-SPECIFIC WORKBENCH RENDERERS (WITH SPECIFIC "WHY IT'S WRONG" EXPLANATIONS!)
  // =========================================================================
  const renderBondsBody = (t: BondCpaTask) => {
    const remainingInTray = Math.max(0, t.total - leftBeads - rightBeads);
    const isHandsOn = t.stage === 'concrete_split' || t.stage === 'concrete_complete';

    const checkHandsOn = () => {
      if (solved) return;
      if (leftBeads === t.knownPart && rightBeads === t.missingPart) {
        markTaskSuccess(
          t.conceptId,
          `完全正確！${t.knownPart} 同 ${t.missingPart} 合起來係 ${t.total}！`,
          `Well done! ${t.knownPart} and ${t.missingPart} makes ${t.total}!`
        );
      } else {
        const msgZh =
          leftBeads !== t.knownPart
            ? `未啱呀！睇下左邊木碗：題目要放 ${t.knownPart} 粒木珠，但依家放咗 ${leftBeads} 粒，試下調整左邊木碗先！`
            : `仲差少少呀！托盤上面仲有 ${remainingInTray} 粒木珠未放落右邊碗，要將全部 ${t.total} 粒放晒落碗先啱！`;
        const msgEn =
          leftBeads !== t.knownPart
            ? `Not quite! Check the left bowl: we need ${t.knownPart} beads there, not ${leftBeads}. Let's fix the left bowl first!`
            : `Almost! There are still ${remainingInTray} beads left on the tray. Move them into the right bowl to make ${t.total}!`;
        markTaskWrongWithExplanation(t.conceptId, msgZh, msgEn);
      }
    };

    const pickWorksheetChoice = (val: number) => {
      if (solved) return;
      playWoodTap();
      if (val === t.missingPart) {
        setLeftBeads(t.missingSide === 'left' ? val : t.knownPart);
        setRightBeads(t.missingSide === 'right' ? val : t.knownPart);
        const leftFinal = t.missingSide === 'left' ? val : t.knownPart;
        const rightFinal = t.missingSide === 'right' ? val : t.knownPart;
        markTaskSuccess(
          t.conceptId,
          `好棒！${leftFinal} 同 ${rightFinal} 合起來係 ${t.total}！`,
          `Brilliant! ${leftFinal} and ${rightFinal} makes ${t.total}!`
        );
      } else {
        setLeftBeads(t.knownPart);
        setRightBeads(0);
        const sum = t.knownPart + val;
        const leftTry = t.missingSide === 'left' ? val : t.knownPart;
        const rightTry = t.missingSide === 'right' ? val : t.knownPart;
        const whyEn =
          sum > t.total
            ? `Not ${val}! Listen closely: ${leftTry} and ${rightTry} makes ${sum}, which is too big! We want to make ${t.total}. Count on from ${t.knownPart} up to ${t.total}!`
            : `Not ${val}! Listen closely: ${leftTry} and ${rightTry} only makes ${sum}, which is too small! Add beads until it makes ${t.total}!`;
        const whyZh =
          sum > t.total
            ? `唔係 ${val} 呀！點解呢？因為 ${leftTry} 同 ${rightTry} 合起來係 ${sum}，大過 ${t.total} 喇！用木珠由 ${t.knownPart} 數上去到 ${t.total} 試下！`
            : `唔係 ${val} 呀！點解呢？因為 ${leftTry} 同 ${rightTry} 合起來得 ${sum}，未夠 ${t.total} 呀！試下逐粒加木珠數到 ${t.total}！`;
        markTaskWrongWithExplanation(t.conceptId, whyZh, whyEn);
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

    const allPlacedOrSolved = solved || (!isHandsOn && solved) || (isHandsOn && leftBeads + rightBeads === t.total);

    return (
      <div className="cpa-dual-layout">
        {(isHandsOn || showHelper) && (
          <div className="cpa-concrete-panel">
            <div className="cpa-panel-tag">
              🪵 Wooden Beads · {remainingInTray > 0 ? `${remainingInTray} left on tray` : 'All placed!'}
            </div>

            <div className="bead-tray-box" aria-label="Wooden bead tray">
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
                    title="Tap a bead to move it into a bowl"
                  />
                ))
              ) : (
                <span className="bead-tray-empty">✨ All {t.total} beads are in the bowls!</span>
              )}
            </div>

            <div className="bead-bowls-row">
              <div className="wood-bowl-card left">
                <div className="bowl-header">
                  <span>Left Bowl</span>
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
                      +1
                    </button>
                  </div>
                )}
              </div>

              <div className="wood-bowl-card right">
                <div className="bowl-header">
                  <span>Right Bowl</span>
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
                      +1
                    </button>
                  </div>
                )}
              </div>
            </div>

            {isHandsOn && !solved && (
              <button type="button" className="btn-primary-wood cpa-check-btn" onClick={checkHandsOn}>
                ✅ Check My Bowls · 檢查分與合
              </button>
            )}
          </div>
        )}

        <div className="cpa-abstract-panel">
          <div className="cpa-panel-tag">📝 School Chant &amp; Bond · 學校分與合口訣</div>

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

          {/* Exact Hong Kong school Number Bonds chant: "1 and 2 makes 3" */}
          <div className={`cpa-equation-strip bond-chant ${solved ? 'solved' : ''}`}>
            <span>{displayLeft}</span>
            <span className="eq-word">and</span>
            <span>{displayRight}</span>
            {isHandsOn && !allPlacedOrSolved ? (
              <>
                <span className="eq-word">→</span>
                <span className="eq-goal">makes {t.total}</span>
              </>
            ) : (
              <>
                <span className="eq-word">makes</span>
                <span className="eq-total">{t.total}</span>
              </>
            )}
          </div>

          {solved && (
            <button
              type="button"
              className="pic-toggle-btn"
              style={{ alignSelf: 'center' }}
              onClick={() => {
                playWoodTap();
                const chant = `${displayLeft} and ${displayRight} makes ${t.total}!`;
                void speakAsTeacher(chant, 'en', { mood: 'praising', gesture: 'praise' });
              }}
            >
              🔊 Chant together: &ldquo;{displayLeft} and {displayRight} makes {t.total}!&rdquo;
            </button>
          )}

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
                  🪵 Open Bead Helper · 打開木珠幫手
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
          `Fantastic! ${t.equationDisplay} — you worked it out!`
        );
      } else {
        const whyEn =
          t.storyKind === 'add'
            ? `Not ${val}! "Altogether" means we add them up. Tap each picture to count from ${t.numA} and add ${t.numB} more!`
            : t.storyKind === 'sub'
              ? `Not ${val}! Because ${t.numB} went away, we take away instead of adding. Count only the ones without a cross!`
              : t.storyKind === 'compare'
                ? `Not ${val}! Look at the two rows lined up 1-to-1 — count only the extra ones sticking out on top!`
                : `Not ${val}! You have ${t.numA} now and want ${t.numB}. Tap +1 and count how many more you need!`;
        const whyZh =
          t.storyKind === 'add'
            ? `唔係 ${val} 呀！見到「一共」係加數，點住相片由 ${t.numA} 數多 ${t.numB} 個試下！`
            : t.storyKind === 'sub'
              ? `唔係 ${val} 呀！因為走咗 ${t.numB} 個要用減數，數下冇打交叉仲剩幾多個！`
              : t.storyKind === 'compare'
                ? `唔係 ${val} 呀！上下一對一排齊，數下上面多出嚟冇拍檔嗰啲就係答案！`
                : `唔係 ${val} 呀！原本有 ${t.numA} 個想湊夠 ${t.numB}，撳「＋1」數下仲差幾多個！`;
        markTaskWrongWithExplanation(t.conceptId, whyZh, whyEn);
      }
    };

    return (
      <div className="cpa-story-layout">
        <div className={`story-keyword-bar ${showHelper || solved ? 'highlighted' : ''}`}>
          <span>🔑 Clue Word:</span>
          <strong>
            “{t.keywordEn}” / 「{t.keywordZh}」
          </strong>
          {(showHelper || solved) && (
            <span className="story-op-pill">
              {t.op === '+' ? '➕ Plus (+)' : '➖ Minus (−)'}
            </span>
          )}
        </div>

        <div className="story-photo-mat">
          {t.storyKind === 'add' && (
            <div className="story-groups-row">
              <div className="story-photo-group">
                <div className="story-group-cap">Start: {t.numA}</div>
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
                <div className="story-group-cap">Add: {t.numB}</div>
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
                👆 Tap {t.numB} pictures to cross them out ({tappedIndices.length} crossed)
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
                <span className="compare-row-label">{t.numA}</span>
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
                <span className="compare-row-label">{t.numB}</span>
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
                  🔗 1-to-1 Match Helper · 一對一配對幫手
                </button>
              )}
            </div>
          )}

          {t.storyKind === 'missing_add' && (
            <div className="story-missing-wrap">
              <div className="story-group-cap">
                Start {t.numA} + Added <strong>{addedExtras}</strong> = <strong>{t.numA + addedExtras}</strong> (Goal: {t.numB})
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
                    −1
                  </button>
                  <button
                    type="button"
                    className="wood-peg-btn add"
                    disabled={t.numA + addedExtras >= 12}
                    onClick={() => { playWoodTap(); setAddedExtras((n) => n + 1); }}
                  >
                    + Add 1
                  </button>
                </div>
              )}
            </div>
          )}
        </div>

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
        const okEn =
          t.taskKind === 'track_bwd'
            ? `Well done! Counting backwards, ${t.answer} is right!`
            : t.taskKind === 'track_fwd'
              ? `Brilliant! Counting forwards, ${t.answer} comes next!`
              : `Spot on! ${t.answer} is in the exact right place!`;
        const okZh = `完全正確！答案就係 ${t.answer}！`;
        markTaskSuccess(t.conceptId, okZh, okEn);
      } else {
        const prevNum = t.nums && t.missingIdx !== undefined && t.missingIdx > 0 ? t.nums[t.missingIdx - 1] : t.anchorNum;
        let whyEn = `Not ${val}! ${t.hintEn}`;
        let whyZh = `唔係 ${val} 呀！${t.hintZh}`;

        if (t.taskKind === 'track_bwd' && prevNum !== undefined) {
          whyEn =
            val > t.answer
              ? `Not ${val}! We are counting backwards, so the number gets 1 smaller than ${prevNum}, not bigger! Try again!`
              : `Not ${val}! That jumped too far back! Count just 1 step smaller from ${prevNum}.`;
          whyZh =
            val > t.answer
              ? `唔係 ${val} 呀！點解呢？因為我哋係倒數，要細過 ${prevNum} 1 個，唔係大過佢！試多一次！`
              : `唔係 ${val} 呀！跳得太遠喇，由 ${prevNum} 細 1 個係幾多呀？`;
        } else if (t.taskKind === 'track_fwd' && prevNum !== undefined) {
          whyEn =
            val < t.answer
              ? `Not ${val}! We are counting forwards, so the number gets 1 bigger than ${prevNum}! Try again!`
              : `Not ${val}! That jumped too far forward! Count just 1 more than ${prevNum}.`;
          whyZh =
            val < t.answer
              ? `唔係 ${val} 呀！因為係順數，要大過 ${prevNum} 1 個！試多一次！`
              : `唔係 ${val} 呀！跳得太遠喇，比 ${prevNum} 大 1 個係幾多呀？`;
        } else if (t.taskKind === 'before_after' && t.anchorNum !== undefined) {
          if (t.askRelation === 'before') {
            whyEn = `Not ${val}! "Before" means 1 smaller than ${t.anchorNum}. Count back 1 from ${t.anchorNum}!`;
            whyZh = `唔係 ${val} 呀！「前面」係比 ${t.anchorNum} 細 1 個，試下倒數 1 步！`;
          } else if (t.askRelation === 'after') {
            whyEn = `Not ${val}! "After" means 1 bigger than ${t.anchorNum}. Count on 1 from ${t.anchorNum}!`;
            whyZh = `唔係 ${val} 呀！「後面」係比 ${t.anchorNum} 大 1 個，試下順數 1 步！`;
          } else {
            whyEn = `Not ${val}! Look at ${t.anchorNum - 1} and ${t.anchorNum + 1} — count on 1 from ${t.anchorNum - 1}!`;
            whyZh = `唔係 ${val} 呀！睇住 ${t.anchorNum - 1} 同 ${t.anchorNum + 1}，由 ${t.anchorNum - 1} 順數下一個係邊個？`;
          }
        }
        markTaskWrongWithExplanation(t.conceptId, whyZh, whyEn);
      }
    };

    const trackList =
      t.taskKind === 'before_after' && t.anchorNum
        ? t.askRelation === 'before'
          ? [t.anchorNum - 1, t.anchorNum, t.anchorNum + 1]
          : t.askRelation === 'after'
            ? [t.anchorNum - 1, t.anchorNum, t.anchorNum + 1]
            : [t.anchorNum - 1, t.anchorNum, t.anchorNum + 1]
        : t.nums || [];
    const missPos =
      t.taskKind === 'before_after'
        ? t.askRelation === 'before'
          ? 0
          : t.askRelation === 'after'
            ? 2
            : 1
        : t.missingIdx ?? 2;

    return (
      <div className="nl-stage-wrap">
        <div className="nl-direction-badge">
          {t.taskKind === 'track_bwd'
            ? '⬅️ Count Backwards (−1 each step)'
            : t.taskKind === 'track_fwd'
              ? '➡️ Count Forwards (+1 each step)'
              : t.askRelation === 'before'
                ? '◀ What comes BEFORE? (−1)'
                : t.askRelation === 'after'
                  ? '▶ What comes AFTER? (+1)'
                  : '◀▶ What comes BETWEEN?'}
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
                      void speakMathPrompt(String(num), speakLang, 1.02);
                    }
                  }}
                >
                  <span className="nl-tile-num">{isMiss && !solved ? '?' : num}</span>
                  {/* Visual dot helper for numbers <= 10 so a 4yo SEES 1 smaller / 1 bigger! */}
                  {(!isMiss || solved) && num <= 10 && showHelper && (
                    <span className="nl-mini-dots" aria-hidden="true">
                      {'•'.repeat(num)}
                    </span>
                  )}
                  {isTenMark && <span className="nl-ten-tag">10s</span>}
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
            engineRef.current?.stop();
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

      {/* LIVE 2-COLUMN CLASSROOM: Photorealistic Miss Emma / Miss Chan on Left + Montessori Workbench on Right */}
      <div className="live-classroom-grid">
        <div className="live-teacher-col">
          <RealisticTeacherStage
            teacherId={activeTeacherId}
            mood={mood}
            gesture={gesture}
            lipSync={lipSync}
            micLevel={micLevel}
            isSpeaking={isSpeaking}
            isThinking={isThinking}
            isListening={isListening}
            caption={teacherCaption}
            onTapTeacher={() => {
              playWoodTap();
              const text = speakLang === 'en' ? currentTask.promptEn : currentTask.promptZh;
              void speakAsTeacher(text, speakLang, { mood: 'friendly', gesture: 'idle' });
            }}
          />

          {/* Built-in Kid Voice & "I don't understand / 我唔明" Help Bar */}
          <div className="math-teacher-talk-bar">
            <button
              type="button"
              className={`math-talk-btn ${voiceChatOn ? 'active' : ''}`}
              onClick={() => void toggleVoiceChat()}
            >
              {voiceChatOn ? '🎙️ 對話中（講「我唔明」或答案）' : '🎙️ 開咪問老師 / 開口答'}
            </button>
            <button
              type="button"
              className="math-help-btn"
              disabled={isSpeaking || isThinking}
              onClick={handleAskTeacherHelp}
            >
              🙋 I don&apos;t know · 我唔明
            </button>
          </div>
          {kidHeard && (
            <div className="live-kid-heard" style={{ marginTop: 8 }}>
              <span>Heard:</span>
              <strong>{kidHeard}</strong>
            </div>
          )}
          {voiceError && <div className="live-error-banner" style={{ marginTop: 8 }}>{voiceError}</div>}
        </div>

        <div className="live-panel-col">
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

            {/* Prompt Box */}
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
                <button
                  type="button"
                  className="pic-toggle-btn"
                  disabled={isSpeaking}
                  onClick={() => {
                    playWoodTap();
                    const text = speakLang === 'en' ? currentTask.promptEn : currentTask.promptZh;
                    void speakAsTeacher(text, speakLang, { mood: 'friendly', gesture: 'idle' });
                  }}
                >
                  {isSpeaking ? '🔊 Reading…' : speakLang === 'zh' ? '🔊 重讀題目' : '🔊 Listen Again'}
                </button>
              </div>
            </div>

            {/* Interactive Montessori Manipulatives */}
            {mode === 'bonds_cpa' && renderBondsBody(currentTask as BondCpaTask)}
            {mode === 'story_cpa' && renderStoryBody(currentTask as StoryCpaTask)}
            {mode === 'numline_cpa' && renderNumberLineBody(currentTask as NumberLineCpaTask)}

            {/* Spoken + Visual Feedback & Next Button */}
            {(feedbackZh || feedbackEn) && (
              <div className={`cpa-feedback-banner ${solved ? 'ok' : 'hint'}`}>
                <div>
                  {(lang === 'en' || lang === 'both') && feedbackEn && <div>{feedbackEn}</div>}
                  {(lang === 'zh' || lang === 'both') && feedbackZh && (
                    <div className={lang === 'both' ? 'cpa-fb-en' : ''}>{feedbackZh}</div>
                  )}
                </div>
                {solved && (
                  <button type="button" className="btn-primary-wood" onClick={goNext}>
                    {idx + 1 >= tasks.length ? 'See Results →' : 'Next · 下一題 →'}
                  </button>
                )}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
