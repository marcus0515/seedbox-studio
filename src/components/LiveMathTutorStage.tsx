import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  generateAiInterviewDeck,
  MATH_CONCEPT_LABELS,
  recordMathConceptAttempt,
  type AiMathQuestion,
  type MathConceptId,
  type MathLangMode,
} from '../data/bilingualMath';
import { base64ToArrayBuffer, HandsFreeCantoneseEngine } from '../lib/cantoneseTutor';
import { listAudioInputDevices } from '../lib/geminiLive';
import {
  fetchMathTtsBlobUrl,
  requestMathTutorTurn,
  speakMathPrompt,
  stopMathSpeech,
} from '../lib/mathTutor';
import { playChimeGood, playWoodTap } from '../lib/audio';
import { awardRoundStamp, recordPracticeAttempt } from '../lib/storage';
import {
  RealisticTeacherStage,
  type LipSyncFrame,
  type TeacherGesture,
} from './RealisticTeacherStage';
import type { TeacherMood } from './AnimatedTeacherAvatar';

type MicDeviceOption = { deviceId: string; label: string };

interface LiveMathTutorStageProps {
  initialLang?: MathLangMode;
  onLangChange?: (lang: MathLangMode) => void;
  onExit: () => void;
}

export const LiveMathTutorStage: React.FC<LiveMathTutorStageProps> = ({
  initialLang = 'en',
  onLangChange,
  onExit,
}) => {
  const [langMode, setLangMode] = useState<MathLangMode>(initialLang);
  const langModeRef = useRef<MathLangMode>(initialLang);
  useEffect(() => {
    langModeRef.current = langMode;
  }, [langMode]);

  const [deck, setDeck] = useState<AiMathQuestion[]>(() => generateAiInterviewDeck(6));
  const deckRef = useRef<AiMathQuestion[]>(deck);
  useEffect(() => {
    deckRef.current = deck;
  }, [deck]);

  const [phase, setPhase] = useState<'lobby' | 'connecting' | 'live' | 'summary'>('lobby');
  const [qIdx, setQIdx] = useState(0);
  const qIdxRef = useRef(0);
  const attemptsRef = useRef(0);

  const [showVisualHelper, setShowVisualHelper] = useState(false);
  const [showEquation, setShowEquation] = useState(false);
  const [results, setResults] = useState<{ conceptId: MathConceptId; firstTry: boolean }[]>([]);

  const [mood, setMood] = useState<TeacherMood>('friendly');
  const [gesture, setGesture] = useState<TeacherGesture>('idle');
  const [lipSync, setLipSync] = useState<LipSyncFrame>({ rms: 0, lowRatio: 0, highRatio: 0 });
  const [micLevel, setMicLevel] = useState(0);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [isThinking, setIsThinking] = useState(false);
  const [isListening, setIsListening] = useState(false);
  const [isMuted, setIsMuted] = useState(false);
  const [speechRate, setSpeechRate] = useState(1.06);
  const speechRateRef = useRef(1.06);
  useEffect(() => {
    speechRateRef.current = speechRate;
  }, [speechRate]);

  const [teacherCaption, setTeacherCaption] = useState(
    'Ready! Tap Start and Miss Emma will read each maths question aloud right away in clear British English!'
  );
  const [kidCaption, setKidCaption] = useState('');
  const [parentTip, setParentTip] = useState('一開波 Miss Emma 會即刻自動讀題，唔使小朋友自己睇字！答錯第 1 次會打開實物幫手引導數。');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [micDevices, setMicDevices] = useState<MicDeviceOption[]>([]);
  const [selectedMicId, setSelectedMicId] = useState('');
  const [activeMicLabel, setActiveMicLabel] = useState('');

  const engineRef = useRef<HandsFreeCantoneseEngine | null>(null);
  const stoppedRef = useRef(false);
  const turnBusyRef = useRef(false);

  useEffect(() => {
    listAudioInputDevices().then((list) => {
      if (list.length > 0) setMicDevices(list);
    });
  }, []);

  // Determine active language ('zh' | 'en') for a given question index (English FIRST!)
  const getTurnLang = useCallback((index: number, mode: MathLangMode): 'zh' | 'en' => {
    if (mode === 'en') return 'en';
    if (mode === 'zh') return 'zh';
    // Bilingual alternating interview: English FIRST (Miss Emma on even turns, Miss Chan on odd turns)
    return index % 2 === 0 ? 'en' : 'zh';
  }, []);

  const activeTurnLang: 'zh' | 'en' = getTurnLang(qIdx, langMode);
  const activeTeacherId: 'chan' | 'emma' = activeTurnLang === 'en' ? 'emma' : 'chan';
  const currentQ: AiMathQuestion | undefined = deck[qIdx];

  // Warm up Q1 TTS in background while in Lobby for instant start!
  useEffect(() => {
    if (phase !== 'lobby' || !deck[0]) return;
    const firstLang = getTurnLang(0, langMode);
    const firstText = firstLang === 'en' ? deck[0].promptEn : deck[0].promptZh;
    void fetchMathTtsBlobUrl(firstText, firstLang);
  }, [phase, deck, langMode, getTurnLang]);

  const stopSession = useCallback(() => {
    stoppedRef.current = true;
    turnBusyRef.current = false;
    stopMathSpeech();
    engineRef.current?.stop();
    engineRef.current = null;
    setIsSpeaking(false);
    setIsListening(false);
    setIsThinking(false);
    setMicLevel(0);
    setLipSync({ rms: 0, lowRatio: 0, highRatio: 0 });
  }, []);

  useEffect(() => {
    return () => stopSession();
  }, [stopSession]);

  const resumeHandsFreeListening = useCallback(() => {
    if (stoppedRef.current) return;
    window.setTimeout(() => {
      if (stoppedRef.current || turnBusyRef.current) return;
      setMood('listening');
      setGesture('listen');
      setIsListening(true);
      engineRef.current?.beginListening();
    }, 60);
  }, []);

  const speakWithTeacher = useCallback(
    async (text: string, lang: 'zh' | 'en', inlineAudioBase64?: string) => {
      if (stoppedRef.current) return;
      const engine = engineRef.current;
      const rate = speechRateRef.current;

      if (inlineAudioBase64 && engine) {
        try {
          await engine.playAudioBuffer(base64ToArrayBuffer(inlineAudioBase64), rate);
          return;
        } catch {
          // fallback below
        }
      }

      const blobUrl = await fetchMathTtsBlobUrl(text, lang);
      if (blobUrl && engine && !stoppedRef.current) {
        const ok = await engine.playAudioUrl(blobUrl, rate);
        if (ok || stoppedRef.current) return;
      }
      await speakMathPrompt(text, lang, rate);
    },
    []
  );

  const askQuestionAtIndex = useCallback(
    async (nextIndex: number) => {
      const q = deckRef.current[nextIndex];
      if (!q || stoppedRef.current) return;
      const turnLang = getTurnLang(nextIndex, langModeRef.current);
      const promptText = turnLang === 'en' ? q.promptEn : q.promptZh;

      qIdxRef.current = nextIndex;
      attemptsRef.current = 0;
      setQIdx(nextIndex);
      setShowVisualHelper(false);
      setShowEquation(false);
      setKidCaption('');
      setMood('friendly');
      setGesture(nextIndex === 0 ? 'wave' : 'idle');
      setTeacherCaption(promptText);
      setParentTip(
        turnLang === 'en'
          ? `英文數學題（${q.conceptLabelEn}）：可以叫小朋友開口講英文數字，或者直接撳下面數字掣！`
          : `廣東話數學題（${q.conceptLabelZh}）：可以叫小朋友直接開口答，或者撳下面數字掣！`
      );

      // Prefetch NEXT question's audio while speaking current one
      const upcoming = deckRef.current[nextIndex + 1];
      if (upcoming) {
        const upLang = getTurnLang(nextIndex + 1, langModeRef.current);
        void fetchMathTtsBlobUrl(upLang === 'en' ? upcoming.promptEn : upcoming.promptZh, upLang);
      }

      await speakWithTeacher(promptText, turnLang);
    },
    [getTurnLang, speakWithTeacher]
  );

  const submitAnswerTurn = useCallback(
    async (extra: { audioBase64?: string; audioMime?: string; textInput?: string }) => {
      if (stoppedRef.current || turnBusyRef.current) return;
      const idx = qIdxRef.current;
      const q = deckRef.current[idx];
      if (!q) return;

      const turnLang = getTurnLang(idx, langModeRef.current);
      turnBusyRef.current = true;
      setIsListening(false);
      setIsThinking(true);
      setErrorMsg(null);
      engineRef.current?.pauseListening();
      let completedAll = false;

      try {
        const decision = await requestMathTutorTurn({
          lang: turnLang,
          conceptLabel: turnLang === 'en' ? q.conceptLabelEn : q.conceptLabelZh,
          questionPrompt: turnLang === 'en' ? q.promptEn : q.promptZh,
          expectedAnswer: q.answer,
          equation: q.equation,
          scaffoldHint: turnLang === 'en' ? q.scaffoldHintEn : q.scaffoldHintZh,
          attemptsOnQuestion: attemptsRef.current,
          audioBase64: extra.audioBase64,
          audioMime: extra.audioMime,
          textInput: extra.textInput,
        });

        if (stoppedRef.current) return;
        setIsThinking(false);

        if (decision.action === 'ignore_noise' || decision.isNoise) {
          return;
        }

        if (decision.childHeard) {
          setKidCaption(decision.childHeard);
        }

        if (decision.showVisualHelper) setShowVisualHelper(true);
        if (decision.showEquation) setShowEquation(true);
        if (decision.parentTipZh) setParentTip(decision.parentTipZh);

        setMood(decision.mood || 'friendly');
        setGesture(decision.gesture || 'idle');
        if (decision.replyText) setTeacherCaption(decision.replyText);

        if (decision.isCorrect || decision.action === 'correct_next') {
          const firstTry = attemptsRef.current === 0;
          playChimeGood();
          recordMathConceptAttempt(q.conceptId, firstTry);
          recordPracticeAttempt({
            mode: 'math',
            deckId: 'ai-bilingual-math-interview',
            deckTitle: 'AI 雙語數學面試官',
            domain: 'math',
            itemKey: `math:ai:${q.conceptId}:${q.id}`,
            itemLabel: q.conceptLabelZh,
            meaning: q.equation,
            correct: firstTry,
          });
          setResults((prev) => [...prev, { conceptId: q.conceptId, firstTry }]);

          await speakWithTeacher(decision.replyText, turnLang, decision.inlineAudioBase64);
          if (stoppedRef.current) return;

          if (idx + 1 >= deckRef.current.length) {
            completedAll = true;
            awardRoundStamp('ai-bilingual-math-interview', 'math', 'AI 雙語數學面試官');
            setMood('celebrating');
            setGesture('wave');
            window.setTimeout(() => {
              stopSession();
              setPhase('summary');
            }, 600);
          } else {
            await new Promise((r) => window.setTimeout(r, 320));
            if (!stoppedRef.current) {
              await askQuestionAtIndex(idx + 1);
            }
          }
        } else {
          attemptsRef.current += 1;
          recordMathConceptAttempt(q.conceptId, false);
          await speakWithTeacher(decision.replyText, turnLang, decision.inlineAudioBase64);
        }
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        setErrorMsg(msg);
        setTeacherCaption(
          turnLang === 'en'
            ? "Oops! Let's try answering once more!"
            : '咦，收音有少少窒，小朋友再講一次答案啦！'
        );
      } finally {
        setIsThinking(false);
        turnBusyRef.current = false;
        if (!stoppedRef.current && !completedAll) {
          resumeHandsFreeListening();
        }
      }
    },
    [askQuestionAtIndex, getTurnLang, resumeHandsFreeListening, speakWithTeacher, stopSession]
  );

  const startInterview = async () => {
    playWoodTap();
    setErrorMsg(null);
    stoppedRef.current = false;
    turnBusyRef.current = false;
    setResults([]);
    setShowVisualHelper(false);
    setShowEquation(false);
    setIsMuted(false);
    setPhase('connecting');

    const engine = new HandsFreeCantoneseEngine();
    engineRef.current = engine;

    try {
      const micLabel = await engine.start({
        micDeviceId: selectedMicId,
        vadProfile: 'fast',
        onLipSync: setLipSync,
        onMicLevel: setMicLevel,
        onSpeakingChange: setIsSpeaking,
        onUtteranceCaptured: (audioBase64, mimeType) => {
          void submitAnswerTurn({ audioBase64, audioMime: mimeType });
        },
        onIdleTimeout: () => {
          const cur = deckRef.current[qIdxRef.current];
          if (!cur || turnBusyRef.current || stoppedRef.current) return;
          const tl = getTurnLang(qIdxRef.current, langModeRef.current);
          setShowVisualHelper(true);
          const hint = tl === 'en' ? cur.scaffoldHintEn : cur.scaffoldHintZh;
          turnBusyRef.current = true;
          setIsListening(false);
          engineRef.current?.pauseListening();
          setMood('hinting');
          setGesture('hint');
          setTeacherCaption(hint);
          void speakWithTeacher(hint, tl).finally(() => {
            turnBusyRef.current = false;
            if (!stoppedRef.current) resumeHandsFreeListening();
          });
        },
      });

      setActiveMicLabel(micLabel);
      setPhase('live');

      turnBusyRef.current = true;
      await askQuestionAtIndex(0);
      turnBusyRef.current = false;
      if (!stoppedRef.current) resumeHandsFreeListening();
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      setErrorMsg(
        /Permission denied|NotAllowedError/i.test(msg)
          ? '請允許瀏覽器使用麥克風，咁 AI 老師先聽到小朋友答數學呀！'
          : msg
      );
      engine.stop();
      engineRef.current = null;
      setPhase('lobby');
    }
  };

  // Smart quick-tap numeric buttons matching current question's range (for shy kids / iPad hybrid!)
  const quickPadNums = useMemo(() => {
    if (!currentQ) return [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];
    if (currentQ.visualType === 'track_bwd' && currentQ.trackNums) {
      const lo = Math.max(1, Math.min(...currentQ.trackNums) - 2);
      return Array.from({ length: 8 }, (_, i) => lo + i);
    }
    return [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];
  }, [currentQ]);

  const switchLang = (next: MathLangMode) => {
    playWoodTap();
    setLangMode(next);
    onLangChange?.(next);
  };

  const reshuffleDeck = () => {
    playWoodTap();
    setDeck(generateAiInterviewDeck(6));
  };

  // Render the Interactive Visual Math Table on the right side
  const renderMathDeskVisual = (q: AiMathQuestion) => {
    if (q.visualType === 'bond' && q.total && q.partA !== undefined) {
      return (
        <div className="ai-math-visual-box">
          <div className="bond-diagram compact">
            <div className="bond-node total">{q.total}</div>
            <div className="bond-arms" aria-hidden="true">
              <span className="bond-arm left" />
              <span className="bond-arm right" />
            </div>
            <div className="bond-children">
              <div className="bond-node part-a">{q.partA}</div>
              <div className={`bond-node part-b ${showEquation ? '' : 'blank'}`}>
                {showEquation ? q.answer : '?'}
              </div>
            </div>
          </div>
          {showVisualHelper && (
            <div className="ai-bead-helper-row">
              <div className="ai-bead-cluster">
                {Array.from({ length: q.partA }).map((_, i) => (
                  <span key={`a-${i}`} className="wood-bead bowl-a sm" />
                ))}
              </div>
              <span className="eq-op">+</span>
              <div className="ai-bead-cluster helper">
                {Array.from({ length: q.answer }).map((_, i) => (
                  <span key={`b-${i}`} className="wood-bead bowl-b sm" />
                ))}
              </div>
            </div>
          )}
        </div>
      );
    }

    if (q.visualType === 'story_add' && q.objA && q.partA && q.partB) {
      return (
        <div className="ai-math-visual-box">
          <div className="story-groups-row compact">
            <div className="story-photo-group">
              <div className="story-photo-grid">
                {Array.from({ length: q.partA }).map((_, i) => (
                  <div key={`a-${i}`} className="story-photo-tile sm">
                    <img src={q.objA!.photoUrl} alt={q.objA!.enSingular} />
                    {showVisualHelper && <span className="tile-count-badge">{i + 1}</span>}
                  </div>
                ))}
              </div>
            </div>
            <span className="story-plus-sep">＋</span>
            <div className="story-photo-group added">
              <div className="story-photo-grid">
                {Array.from({ length: q.partB }).map((_, j) => (
                  <div key={`b-${j}`} className="story-photo-tile sm">
                    <img src={q.objA!.photoUrl} alt={q.objA!.enSingular} />
                    {showVisualHelper && <span className="tile-count-badge extra">{q.partA! + j + 1}</span>}
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      );
    }

    if (q.visualType === 'story_sub' && q.objA && q.partA && q.partB) {
      return (
        <div className="ai-math-visual-box">
          <div className="story-photo-grid large">
            {Array.from({ length: q.partA }).map((_, i) => {
              const crossed = i >= q.partA! - q.partB!;
              return (
                <div key={i} className={`story-photo-tile sm ${crossed ? 'crossed' : ''}`}>
                  <img src={q.objA!.photoUrl} alt={q.objA!.enSingular} />
                  {crossed && <span className="tile-cross-mark">✕</span>}
                  {showVisualHelper && !crossed && <span className="tile-count-badge">{i + 1}</span>}
                </div>
              );
            })}
          </div>
        </div>
      );
    }

    if (q.visualType === 'story_compare' && q.objA && q.objB && q.partA && q.partB) {
      return (
        <div className="ai-math-visual-box">
          <div className="story-compare-wrap">
            <div className="compare-row">
              <span className="compare-row-label">{q.partA}</span>
              <div className="compare-row-tiles">
                {Array.from({ length: q.partA }).map((_, i) => {
                  const isExtra = i >= q.partB!;
                  return (
                    <div
                      key={i}
                      className={`story-photo-tile xs ${
                        showVisualHelper && isExtra ? 'extra-highlight' : showVisualHelper ? 'matched-pair' : ''
                      }`}
                    >
                      <img src={q.objA!.photoUrl} alt={q.objA!.enSingular} />
                      {showVisualHelper && isExtra && (
                        <span className="tile-count-badge extra">+{i - q.partB! + 1}</span>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
            <div className="compare-row">
              <span className="compare-row-label">{q.partB}</span>
              <div className="compare-row-tiles">
                {Array.from({ length: q.partB }).map((_, i) => (
                  <div key={i} className={`story-photo-tile xs ${showVisualHelper ? 'matched-pair' : ''}`}>
                    <img src={q.objB!.photoUrl} alt={q.objB!.enSingular} />
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      );
    }

    if (q.visualType === 'track_bwd' && q.trackNums) {
      return (
        <div className="ai-math-visual-box">
          <div className="nl-wooden-track compact">
            {q.trackNums.map((num, i) => {
              const isMiss = i === q.missingIdx;
              return (
                <div
                  key={i}
                  className={`nl-tile sm ${isMiss ? (showEquation ? 'solved' : 'missing') : ''} ${
                    num % 10 === 0 ? 'ten-boundary' : ''
                  }`}
                >
                  <span className="nl-tile-num">{isMiss && !showEquation ? '?' : num}</span>
                </div>
              );
            })}
          </div>
        </div>
      );
    }

    return null;
  };

  return (
    <div className="live-tutor-page">
      <div className="stage-topbar">
        <button
          type="button"
          className="back-btn"
          onClick={() => {
            playWoodTap();
            stopSession();
            onExit();
          }}
        >
          ← 返回數學室
        </button>
        <div className="stage-title-wrap">
          <div className="stage-kicker">BILINGUAL AI MATH INTERVIEW · 升小一中英雙語數學對話</div>
          <h2 className="stage-title">
            {langMode === 'zh'
              ? 'AI 陳老師・廣東話數學互動堂'
              : langMode === 'en'
                ? 'Miss Emma · English Math Interview'
                : 'AI 陳老師 ↔ Miss Emma・雙語數學模擬面試'}
          </h2>
        </div>
        <div className="stage-topbar-right">
          <button
            type="button"
            className="speed-pill-btn"
            onClick={() => {
              playWoodTap();
              setSpeechRate((r) => (r >= 1.15 ? 0.92 : r < 1.0 ? 1.06 : 1.16));
            }}
          >
            {speechRate >= 1.15 ? '⚡ 快速流利' : speechRate < 1.0 ? '🐢 慢速清晰' : '🐇 標準活潑'}
          </button>
        </div>
      </div>

      {phase === 'summary' ? (
        <div className="live-summary-card">
          <div className="live-summary-badge">🏆 Bilingual Math Interview Complete</div>
          <h3 className="live-summary-title">好叻呀！完成今輪雙語數學面試挑戰！</h3>
          <p className="live-summary-sub">
            {results.filter((r) => !r.firstTry).length === 0
              ? '全數題目一次答中！無論廣東話定英文數學題都聽得明又計得快！'
              : `建議重溫概念：${Array.from(
                  new Set(results.filter((r) => !r.firstTry).map((r) => MATH_CONCEPT_LABELS[r.conceptId].zh))
                ).join('、')}`}
          </p>
          <div className="live-summary-stats">
            <div className="live-stat">
              <strong>
                {results.filter((r) => r.firstTry).length} / {deck.length}
              </strong>
              <span>一次答中題數</span>
            </div>
            <div className="live-stat">
              <strong>{deck.length}</strong>
              <span>完成題數</span>
            </div>
          </div>
          <div className="live-summary-actions">
            <button
              type="button"
              className="btn-primary-wood"
              onClick={() => {
                setDeck(generateAiInterviewDeck(6));
                setQIdx(0);
                setPhase('lobby');
              }}
            >
              🎲 再開一局全新隨機面試題 →
            </button>
            <button type="button" className="btn-secondary-wood" onClick={onExit}>
              返回數學室
            </button>
          </div>
        </div>
      ) : (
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
                if (phase === 'lobby') {
                  const greet =
                    activeTeacherId === 'emma'
                      ? 'Hello! I am Miss Emma. Ready for fun English maths?'
                      : '哈囉！陳老師陪你玩實物數學傾偈，準備好未呀？';
                  void speakMathPrompt(greet, activeTeacherId === 'emma' ? 'en' : 'zh', speechRate);
                } else if (currentQ && !turnBusyRef.current) {
                  void speakWithTeacher(
                    activeTurnLang === 'en' ? currentQ.promptEn : currentQ.promptZh,
                    activeTurnLang
                  );
                }
              }}
            />
          </div>

          <div className="live-panel-col">
            {phase === 'lobby' || phase === 'connecting' ? (
              <div className="live-lobby-card">
                <div className="live-lobby-eyebrow">🎯 6 題隨機雙語實戰 · 語音 ＋ 觸控雙回應</div>
                <h3 className="live-lobby-title">AI 雙語數學對話＆升小一面試</h3>
                <p className="live-lobby-desc">
                  專門對應香港學校<strong>中文＋英文雙語教數學</strong>！答錯第 1 次老師<strong>絕唔直接開答案</strong>
                  ，而係自動亮起實物幫手引導小朋友自己數出嚟，真正搞懂 Concept！
                </p>

                <div className="live-field">
                  <span>揀今次面試語言模式（預設英文優先）</span>
                  <div className="math-lang-pills full">
                    <button
                      type="button"
                      className={`math-lang-pill ${langMode === 'en' ? 'active' : ''}`}
                      onClick={() => switchLang('en')}
                    >
                      🇬🇧 Full English (Miss Emma)
                    </button>
                    <button
                      type="button"
                      className={`math-lang-pill ${langMode === 'both' ? 'active' : ''}`}
                      onClick={() => switchLang('both')}
                    >
                      🇬🇧🇭🇰 英中交替（Miss Emma ↔ 陳老師）
                    </button>
                    <button
                      type="button"
                      className={`math-lang-pill ${langMode === 'zh' ? 'active' : ''}`}
                      onClick={() => switchLang('zh')}
                    >
                      🇭🇰 全廣東話（陳老師）
                    </button>
                  </div>
                </div>

                {micDevices.length > 1 && (
                  <label className="live-field">
                    <span>麥克風輸入</span>
                    <select value={selectedMicId} onChange={(e) => setSelectedMicId(e.target.value)}>
                      <option value="">系統預設麥克風</option>
                      {micDevices.map((d) => (
                        <option key={d.deviceId} value={d.deviceId}>
                          {d.label}
                        </option>
                      ))}
                    </select>
                  </label>
                )}

                <div className="trinity-table-header">
                  <span>🎲 今局隨機 6 大數學概念：</span>
                  <button type="button" className="pic-toggle-btn" onClick={reshuffleDeck}>
                    🎲 換一批全新題目
                  </button>
                </div>
                <div className="live-word-preview-chips">
                  {deck.map((q, i) => (
                    <span key={q.id} className="live-word-chip">
                      {getTurnLang(i, langMode) === 'en' ? `🇬🇧 ${q.conceptLabelEn}` : `🇭🇰 ${q.conceptLabelZh}`}
                    </span>
                  ))}
                </div>

                {errorMsg && <div className="live-error-banner">{errorMsg}</div>}

                <button
                  type="button"
                  className="btn-primary-wood live-start-btn"
                  disabled={phase === 'connecting'}
                  onClick={() => void startInterview()}
                >
                  {phase === 'connecting' ? 'AI 老師正準備實物教具…' : '開始 1 對 1 雙語數學對話（免撳掣）'}
                </button>
              </div>
            ) : (
              <div className="live-active-card">
                <div className="live-progress-strip">
                  <span>
                    第 <strong>{qIdx + 1}</strong> / {deck.length} 題 ·{' '}
                    {activeTurnLang === 'en'
                      ? `🇬🇧 Miss Emma · ${currentQ?.conceptLabelEn}`
                      : `🇭🇰 陳老師 · ${currentQ?.conceptLabelZh}`}
                  </span>
                  <div className="live-progress-bar">
                    <div
                      className="live-progress-fill"
                      style={{ width: `${Math.round(((qIdx + (showEquation ? 1 : 0)) / deck.length) * 100)}%` }}
                    />
                  </div>
                </div>

                {currentQ && (
                  <div className="live-word-stage">
                    {renderMathDeskVisual(currentQ)}

                    {showEquation && (
                      <div className="cpa-equation-strip solved compact">
                        <span>{currentQ.equation}</span>
                      </div>
                    )}

                    {/* Hybrid iPad Quick Number Pad (Child can speak hands-free OR tap the number!) */}
                    <div className="ai-math-numpad">
                      <div className="ai-numpad-hint">
                        🎙️ 可直接開口講答案，或點下面數字回答：
                      </div>
                      <div className="ai-numpad-grid">
                        {quickPadNums.map((n) => (
                          <button
                            key={n}
                            type="button"
                            className="ai-numpad-btn"
                            disabled={isThinking || isSpeaking}
                            onClick={() => {
                              playWoodTap();
                              void submitAnswerTurn({ textInput: String(n) });
                            }}
                          >
                            {n}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>
                )}

                {kidCaption && (
                  <div className="live-kid-heard">
                    <span>收到小朋友答：</span>
                    <strong>{kidCaption}</strong>
                  </div>
                )}

                <div className="trinity-parent-tip">
                  💡 <strong>家長貼士：</strong>
                  {parentTip}
                </div>

                {errorMsg && <div className="live-error-banner">{errorMsg}</div>}

                <div className="live-controls-bar">
                  <div className="live-mic-meter" title={activeMicLabel || '麥克風'}>
                    <span>
                      {isMuted
                        ? '🔇 已靜音'
                        : isListening
                          ? '🎙️ 免撳掣收音中（開口講數字即答）'
                          : isThinking
                            ? '🧠 AI 老師核對緊…'
                            : '🔊 老師講解中'}
                    </span>
                    <div className="live-mic-track">
                      <div
                        className="live-mic-fill"
                        style={{ width: `${Math.min(100, Math.round(micLevel * 100))}%` }}
                      />
                    </div>
                  </div>
                  <div className="live-action-btns">
                    <button
                      type="button"
                      className="btn-secondary-wood"
                      onClick={() => {
                        playWoodTap();
                        const next = !isMuted;
                        setIsMuted(next);
                        engineRef.current?.setMuted(next);
                      }}
                    >
                      {isMuted ? '開啟咪' : '靜音'}
                    </button>
                    <button
                      type="button"
                      className="btn-secondary-wood"
                      disabled={isThinking || isSpeaking}
                      onClick={() => {
                        playWoodTap();
                        if (currentQ) {
                          void speakWithTeacher(
                            activeTurnLang === 'en' ? currentQ.promptEn : currentQ.promptZh,
                            activeTurnLang
                          );
                        }
                      }}
                    >
                      🔊 重讀題目
                    </button>
                    <button
                      type="button"
                      className="btn-danger-soft"
                      onClick={() => {
                        playWoodTap();
                        stopSession();
                        setPhase('summary');
                      }}
                    >
                      結束
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
