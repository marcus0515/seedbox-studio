import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  buildRandomTrinitySession,
  TRINITY_GRADE1_MODULES,
  type RandomizedTrinitySession,
  type TrinityTopicModule,
  type TrinityVisualItem,
} from '../data/trinityGrade1';
import {
  base64ToArrayBuffer,
  HandsFreeCantoneseEngine,
} from '../lib/cantoneseTutor';
import { listAudioInputDevices } from '../lib/geminiLive';
type MicDeviceOption = { deviceId: string; label: string };
import {
  fetchBritishTtsBlobUrl,
  playBritishWord,
  requestTrinityTurn,
} from '../lib/englishTutor';
import { playChimeGood, playWoodTap } from '../lib/audio';
import {
  RealisticTeacherStage,
  type LipSyncFrame,
  type TeacherGesture,
} from './RealisticTeacherStage';
import type { TeacherMood } from './AnimatedTeacherAvatar';

interface TrinityExamStageProps {
  initialTopicId?: string;
  onExit: () => void;
}

interface ChatLogItem {
  role: 'teacher' | 'child';
  text: string;
}

const SPEED_PRESETS = [
  { rate: 1.08, label: '🐇 標準活潑' },
  { rate: 1.18, label: '⚡ 快速流利' },
  { rate: 0.92, label: '🐢 慢速清晰' },
] as const;

const SKILL_LABELS_ZH: Record<string, string> = {
  greeting: '👋 自然打招呼',
  personal_info: '🧒 開放自我介紹',
  tpr_command: '👆 聽指令做動作',
  vocab: '📚 實景認物',
  numbers: '🔢 數數 1–20',
  colours: '🎨 顏色對答',
  plurals: '✨ 單眾數運用',
  farewell: '🌈 禮貌講 Goodbye',
};

export const TrinityExamStage: React.FC<TrinityExamStageProps> = ({
  initialTopicId,
  onExit,
}) => {
  const [selectedTopicId, setSelectedTopicId] = useState<string>(
    initialTopicId || TRINITY_GRADE1_MODULES[0].id
  );
  const topic: TrinityTopicModule =
    TRINITY_GRADE1_MODULES.find((m) => m.id === selectedTopicId) || TRINITY_GRADE1_MODULES[0];

  // Fresh randomized visual cards + random opening question + random question plan per session!
  const lastOpeningRef = useRef<string>('');
  const [sessionPlan, setSessionPlan] = useState<RandomizedTrinitySession>(() =>
    buildRandomTrinitySession(topic)
  );
  const sessionPlanRef = useRef<RandomizedTrinitySession>(sessionPlan);
  useEffect(() => {
    sessionPlanRef.current = sessionPlan;
  }, [sessionPlan]);

  // Re-randomize whenever user picks another topic
  useEffect(() => {
    const next = buildRandomTrinitySession(topic, lastOpeningRef.current);
    lastOpeningRef.current = next.openingLine;
    setSessionPlan(next);
    setParentTip(topic.parentTipZh);
    // Warm up opening line British TTS in background so clicking Start plays in 0ms!
    void fetchBritishTtsBlobUrl(next.openingLine);
  }, [topic]);

  const [phase, setPhase] = useState<'lobby' | 'connecting' | 'live' | 'summary'>('lobby');
  const [speedIdx, setSpeedIdx] = useState(0); // Default 1.08x lively British speed
  const speechRate = SPEED_PRESETS[speedIdx].rate;
  const speechRateRef = useRef<number>(speechRate);
  useEffect(() => {
    speechRateRef.current = speechRate;
  }, [speechRate]);

  // Strict Full-Sentence Practice Mode (DEFAULT ON)
  const [requireFullSentence, setRequireFullSentence] = useState(true);
  const requireFullSentenceRef = useRef(true);
  useEffect(() => {
    requireFullSentenceRef.current = requireFullSentence;
  }, [requireFullSentence]);

  // Parent-only answer label peek (STRICTLY OFF by default in BOTH Lobby & Live Exam!)
  const [showCardLabels, setShowCardLabels] = useState(false);

  const [targetFullSentence, setTargetFullSentence] = useState<string>('');
  const targetFullSentenceRef = useRef<string>('');
  const [fullSentenceCount, setFullSentenceCount] = useState(0);

  const [mood, setMood] = useState<TeacherMood>('friendly');
  const [gesture, setGesture] = useState<TeacherGesture>('idle');
  const [lipSync, setLipSync] = useState<LipSyncFrame>({ rms: 0, lowRatio: 0, highRatio: 0 });
  const [micLevel, setMicLevel] = useState(0);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [isThinking, setIsThinking] = useState(false);
  const [isListening, setIsListening] = useState(false);
  const [isMuted, setIsMuted] = useState(false);

  const [teacherCaption, setTeacherCaption] = useState(
    '準備好就按開始！每次題目同實景相片都會隨機變化，Miss Emma 會按小朋友真實回答互動！'
  );
  const [kidCaption, setKidCaption] = useState('');
  const [parentTip, setParentTip] = useState(topic.parentTipZh);
  const [highlightItemId, setHighlightItemId] = useState<string>('');
  const highlightItemIdRef = useRef<string>('');
  const activeQuestionTypeRef = useRef<'open' | 'factual'>('open');

  const [turnNumber, setTurnNumber] = useState(0);
  const [skillsHit, setSkillsHit] = useState<string[]>([]);
  const [history, setHistory] = useState<ChatLogItem[]>([]);
  const [summaryText, setSummaryText] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [micDevices, setMicDevices] = useState<MicDeviceOption[]>([]);
  const [selectedMicId, setSelectedMicId] = useState<string>('');
  const [activeMicLabel, setActiveMicLabel] = useState<string>('');
  const [elapsedSec, setElapsedSec] = useState(0);

  const engineRef = useRef<HandsFreeCantoneseEngine | null>(null);
  const stoppedRef = useRef(false);
  const turnBusyRef = useRef(false);
  const turnNumRef = useRef(0);
  const historyRef = useRef<ChatLogItem[]>([]);
  const topicRef = useRef<TrinityTopicModule>(topic);
  useEffect(() => {
    topicRef.current = topic;
  }, [topic]);

  useEffect(() => {
    listAudioInputDevices().then((list) => {
      if (list.length > 0) setMicDevices(list);
    });
  }, []);

  useEffect(() => {
    if (phase !== 'live') return;
    const id = window.setInterval(() => setElapsedSec((s) => s + 1), 1000);
    return () => window.clearInterval(id);
  }, [phase]);

  const stopSession = useCallback(() => {
    stoppedRef.current = true;
    turnBusyRef.current = false;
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

  const speakEnglishAudio = useCallback(async (text: string, inlineAudioBase64?: string) => {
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

    // Play cached/fetched British TTS through Miss Emma's lip-sync engine!
    const blobUrl = await fetchBritishTtsBlobUrl(text);
    if (blobUrl && engine && !stoppedRef.current) {
      const ok = await engine.playAudioUrl(blobUrl, rate);
      if (ok || stoppedRef.current) return;
    }

    await playBritishWord(text, { playbackRate: rate });
  }, []);

  const reshuffleSession = () => {
    playWoodTap();
    const next = buildRandomTrinitySession(topic, lastOpeningRef.current);
    lastOpeningRef.current = next.openingLine;
    setSessionPlan(next);
    void fetchBritishTtsBlobUrl(next.openingLine);
  };

  const executeTrinityTurn = useCallback(
    async (extra: { audioBase64?: string; audioMime?: string; tappedItemLabel?: string; textInput?: string }) => {
      if (stoppedRef.current || turnBusyRef.current) return;
      const activeTopic = topicRef.current;
      const currentPlan = sessionPlanRef.current;
      turnBusyRef.current = true;
      setIsListening(false);
      setIsThinking(true);
      setErrorMsg(null);
      engineRef.current?.pauseListening();
      let examCompleted = false;

      try {
        const activeCardObj = currentPlan.visualItems.find((v) => v.id === highlightItemIdRef.current);

        const decision = await requestTrinityTurn({
          topicTitleEn: activeTopic.titleEn,
          syllabusFocus: activeTopic.syllabusFocusZh,
          visualItems: currentPlan.visualItems.map((it) => ({
            id: it.id,
            labelEn: it.labelEn,
            matchKeywords: it.matchKeywords,
            count: it.count,
            pluralNote: it.pluralNote,
          })),
          activeCardId: highlightItemIdRef.current || '',
          activeCardLabel: activeCardObj?.labelEn || '',
          activeQuestionType: activeQuestionTypeRef.current,
          questionPlan: currentPlan.questionPlan,
          turnNumber: Math.max(1, turnNumRef.current + 1),
          targetTurns: activeTopic.targetTurns,
          requireFullSentence: requireFullSentenceRef.current,
          expectedFullSentence: targetFullSentenceRef.current,
          history: historyRef.current,
          audioBase64: extra.audioBase64,
          audioMime: extra.audioMime,
          tappedItemLabel: extra.tappedItemLabel,
          textInput: extra.textInput,
        });

        if (stoppedRef.current) return;
        setIsThinking(false);

        const factualWrong = decision.factualCorrect === false;
        const needsFull = !factualWrong && Boolean(decision.needsFullSentence);

        if (factualWrong) {
          // Stay on the SAME factual photo until child identifies it accurately!
          targetFullSentenceRef.current = String(decision.targetFullSentence || '').trim();
          setTargetFullSentence(targetFullSentenceRef.current);
        } else if (needsFull) {
          // Right idea (open or factual), now repeat in a full sentence!
          const targetSent = String(decision.targetFullSentence || '').trim();
          targetFullSentenceRef.current = targetSent;
          setTargetFullSentence(targetSent);
        } else {
          // Passed accurately + full sentence! Increment turn & award star!
          targetFullSentenceRef.current = '';
          setTargetFullSentence('');
          const nextTurn = turnNumRef.current + 1;
          turnNumRef.current = nextTurn;
          setTurnNumber(nextTurn);
          if (decision.understood) {
            setFullSentenceCount((c) => c + 1);
            playChimeGood();
          }
        }

        const heardLabel =
          decision.childHeard ||
          (extra.tappedItemLabel ? `👆 點選了圖卡` : extra.textInput || '');
        if (heardLabel) {
          const captionText = factualWrong
            ? `"${heardLabel}"（唔係呢樣喎，望真啲相片再試！）`
            : needsFull
              ? `"${heardLabel}"（答啱意思！再講一次完整英文句 👇）`
              : `"${heardLabel}" ✓ 完整句好叻！`;
          setKidCaption(captionText);
          historyRef.current = [...historyRef.current.slice(-8), { role: 'child', text: heardLabel }];
          setHistory([...historyRef.current]);
        }

        const replyEn = decision.replyEnglish || 'Well done! Look at the next picture!';
        setTeacherCaption(replyEn);
        historyRef.current = [...historyRef.current.slice(-8), { role: 'teacher', text: replyEn }];
        setHistory([...historyRef.current]);

        if (decision.parentTipZh) {
          setParentTip(decision.parentTipZh);
        }

        // Update active highlight card & next question type ('open' vs 'factual')
        if (!factualWrong && !needsFull) {
          const nextHi = typeof decision.highlightItemId === 'string' ? decision.highlightItemId : '';
          highlightItemIdRef.current = nextHi;
          setHighlightItemId(nextHi);
          activeQuestionTypeRef.current =
            decision.nextQuestionType === 'open' || decision.nextQuestionType === 'factual'
              ? decision.nextQuestionType
              : nextHi
                ? 'factual'
                : 'open';
        } else if (typeof decision.highlightItemId === 'string' && decision.highlightItemId) {
          highlightItemIdRef.current = decision.highlightItemId;
          setHighlightItemId(decision.highlightItemId);
        }

        if (Array.isArray(decision.skillsHit) && decision.skillsHit.length > 0) {
          setSkillsHit((prev) => Array.from(new Set([...prev, ...decision.skillsHit!])));
        }

        const nextMood: TeacherMood = ['friendly', 'listening', 'hinting', 'praising', 'celebrating'].includes(
          decision.mood
        )
          ? decision.mood
          : factualWrong || needsFull
            ? 'hinting'
            : 'praising';
        const nextGesture: TeacherGesture = ['idle', 'wave', 'praise', 'hint', 'listen'].includes(decision.gesture)
          ? decision.gesture
          : factualWrong || needsFull
            ? 'hint'
            : 'praise';
        setMood(nextMood);
        setGesture(nextGesture);

        examCompleted = Boolean(decision.examFinished) && !factualWrong && !needsFull;

        await speakEnglishAudio(replyEn, decision.inlineAudioBase64);
        if (stoppedRef.current) return;

        if (examCompleted) {
          setMood('celebrating');
          setGesture('wave');
          setSummaryText(
            decision.parentSummaryZh ||
              '小朋友今日表現好自然又有自信！能夠用完整英文句子回答 Miss Emma 嘅開放問題同實景圖卡題！'
          );
          window.setTimeout(() => {
            stopSession();
            setPhase('summary');
          }, 800);
        }
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        setErrorMsg(msg);
        setTeacherCaption("Oops, I didn't quite catch that! Let's try again!");
      } finally {
        setIsThinking(false);
        turnBusyRef.current = false;
        if (!stoppedRef.current && !examCompleted) {
          resumeHandsFreeListening();
        }
      }
    },
    [resumeHandsFreeListening, speakEnglishAudio, stopSession]
  );

  const startExam = async (forceNewRandom = false) => {
    playWoodTap();
    setErrorMsg(null);
    stoppedRef.current = false;
    turnBusyRef.current = false;
    turnNumRef.current = 0;
    targetFullSentenceRef.current = '';
    setTargetFullSentence('');
    setFullSentenceCount(0);
    setTurnNumber(0);
    setElapsedSec(0);
    setSkillsHit([]);
    setKidCaption('');
    historyRef.current = [];
    setHistory([]);

    // Always ensure a fresh randomized session when restarting from summary
    let activePlan = sessionPlanRef.current;
    if (forceNewRandom) {
      activePlan = buildRandomTrinitySession(topic, lastOpeningRef.current);
      lastOpeningRef.current = activePlan.openingLine;
      setSessionPlan(activePlan);
      sessionPlanRef.current = activePlan;
    }

    highlightItemIdRef.current = activePlan.openingHighlightId;
    setHighlightItemId(activePlan.openingHighlightId);
    activeQuestionTypeRef.current = activePlan.openingQuestionType;

    setMood('friendly');
    setGesture('wave');
    setTeacherCaption('Miss Emma is entering the classroom…');
    setPhase('connecting');

    const engine = new HandsFreeCantoneseEngine();
    engineRef.current = engine;

    try {
      const micLabel = await engine.start({
        micDeviceId: selectedMicId,
        onLipSync: setLipSync,
        onMicLevel: setMicLevel,
        onSpeakingChange: setIsSpeaking,
        onUtteranceCaptured: (audioBase64, mimeType) => {
          void executeTrinityTurn({ audioBase64, audioMime: mimeType });
        },
        onIdleTimeout: () => {
          void executeTrinityTurn({ textInput: '' });
        },
      });

      setActiveMicLabel(micLabel);
      setPhase('live');

      const openingText = activePlan.openingLine;
      turnBusyRef.current = true;
      setTeacherCaption(openingText);
      historyRef.current = [{ role: 'teacher', text: openingText }];
      setHistory([...historyRef.current]);
      try {
        await speakEnglishAudio(openingText);
      } finally {
        turnBusyRef.current = false;
        if (!stoppedRef.current) resumeHandsFreeListening();
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      setErrorMsg(
        /Permission denied|NotAllowedError/i.test(msg)
          ? '請允許瀏覽器使用麥克風，咁 Miss Emma 先聽到小朋友講英文呀！'
          : msg
      );
      engine.stop();
      engineRef.current = null;
      setPhase('lobby');
    }
  };

  const handleTapVisualItem = (item: TrinityVisualItem) => {
    playWoodTap();
    if (phase === 'live' && !turnBusyRef.current) {
      highlightItemIdRef.current = item.id;
      setHighlightItemId(item.id);
      void executeTrinityTurn({ tappedItemLabel: item.labelEn });
    }
  };

  const toggleMute = () => {
    playWoodTap();
    const next = !isMuted;
    setIsMuted(next);
    engineRef.current?.setMuted(next);
  };

  const mins = String(Math.floor(elapsedSec / 60)).padStart(2, '0');
  const secs = String(elapsedSec % 60).padStart(2, '0');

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
          ← 返回英文課室
        </button>
        <div className="stage-title-wrap">
          <div className="stage-kicker">Trinity College London · GESE Grade 1 模擬考官</div>
          <h2 className="stage-title">{topic.titleZh}</h2>
        </div>
        <div className="stage-topbar-right">
          <button
            type="button"
            className={`speed-pill-btn ${requireFullSentence ? 'active-pill' : ''}`}
            onClick={() => {
              playWoodTap();
              setRequireFullSentence((v) => !v);
            }}
            title="要求小朋友必須講完整英文句子先過下一題"
          >
            {requireFullSentence ? '📝 強制完整句：開' : '📝 強制完整句：關'}
          </button>
          <button
            type="button"
            className="speed-pill-btn"
            onClick={() => {
              playWoodTap();
              setSpeedIdx((i) => (i + 1) % SPEED_PRESETS.length);
            }}
            title="切換 Miss Emma 語速"
          >
            {SPEED_PRESETS[speedIdx].label}
          </button>
        </div>
      </div>

      {phase === 'summary' ? (
        <div className="live-summary-card">
          <div className="live-summary-badge">🏆 Trinity GESE Grade 1 模擬面試完成！</div>
          <h3 className="live-summary-title">Brilliant job talking with Miss Emma!</h3>
          <p className="live-summary-sub">{summaryText}</p>
          <div className="live-summary-stats">
            <div className="live-stat">
              <strong>{fullSentenceCount}</strong>
              <span>⭐ 完整英文句達標</span>
            </div>
            <div className="live-stat">
              <strong>
                {mins}:{secs}
              </strong>
              <span>模擬時間</span>
            </div>
            <div className="live-stat">
              <strong>{skillsHit.length || 3}</strong>
              <span>達標考點</span>
            </div>
          </div>
          {skillsHit.length > 0 && (
            <div className="trinity-skills-row">
              {skillsHit.map((sk) => (
                <span key={sk} className="trinity-skill-pill">
                  {SKILL_LABELS_ZH[sk] || sk}
                </span>
              ))}
            </div>
          )}
          <div className="live-summary-actions">
            <button
              type="button"
              className="btn-primary-wood"
              onClick={() => {
                playWoodTap();
                void startExam(true);
              }}
            >
              🎲 再開一局全新隨機題目 →
            </button>
            <button
              type="button"
              className="btn-secondary-wood"
              onClick={() => {
                reshuffleSession();
                setPhase('lobby');
              }}
            >
              揀其他 Trinity 主題
            </button>
          </div>
        </div>
      ) : (
        <div className="live-classroom-grid">
          <div className="live-teacher-col">
            <RealisticTeacherStage
              teacherId="emma"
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
                  void playBritishWord('Hello! I am Miss Emma! Ready for some random questions?', {
                    playbackRate: speechRate,
                  });
                }
              }}
            />
          </div>

          <div className="live-panel-col">
            {phase === 'lobby' || phase === 'connecting' ? (
              <div className="live-lobby-card">
                <div className="live-lobby-eyebrow">
                  {topic.badge} · {topic.durationLabel}
                </div>
                <h3 className="live-lobby-title">{topic.titleEn}</h3>
                <p className="live-lobby-desc">{topic.syllabusFocusZh}</p>

                <div className="live-lobby-row">
                  <label className="live-field">
                    <span>選擇 Trinity Grade 1 必考範疇 / 全真模擬</span>
                    <select
                      value={selectedTopicId}
                      onChange={(e) => {
                        playWoodTap();
                        setSelectedTopicId(e.target.value);
                      }}
                    >
                      {TRINITY_GRADE1_MODULES.map((m) => (
                        <option key={m.id} value={m.id}>
                          [{m.badge}] {m.titleZh}
                        </option>
                      ))}
                    </select>
                  </label>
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

                <div className="trinity-preview-table">
                  <div className="trinity-live-header" style={{ marginBottom: 8 }}>
                    <span className="trinity-preview-label" style={{ marginBottom: 0 }}>
                      🎲 今局隨機實景考桌（隱藏英文答案）：
                    </span>
                    <div className="en-inline-toggles">
                      <button
                        type="button"
                        className="pic-toggle-btn"
                        onClick={reshuffleSession}
                      >
                        🎲 換一組隨機圖卡
                      </button>
                      <button
                        type="button"
                        className="pic-toggle-btn"
                        onClick={() => {
                          playWoodTap();
                          setShowCardLabels((s) => !s);
                        }}
                      >
                        {showCardLabels ? '🙈 隱藏家長提示' : '👀 家長睇答案詞'}
                      </button>
                    </div>
                  </div>
                  <div className="trinity-cards-grid compact">
                    {sessionPlan.visualItems.map((it) => (
                      <button
                        key={it.id}
                        type="button"
                        className="trinity-card-btn photo-mode pure-photo"
                        onClick={() => {
                          playWoodTap();
                          if (showCardLabels) {
                            void playBritishWord(it.labelEn, { playbackRate: speechRate });
                          }
                        }}
                      >
                        <img
                          src={`/assets/cards/trinity_${it.id}.webp`}
                          alt="Trinity 實景相片"
                          className="trinity-card-photo"
                          loading="eager"
                        />
                        {showCardLabels && (
                          <span className="trinity-card-en">{it.labelEn}</span>
                        )}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="trinity-parent-tip">
                  <strong>💡 智能彈性對答：</strong> 開放個人題（名字、真實年齡、喜好）絕唔設死答案；實景圖卡題（例如相片係狗但答咗貓）會即刻捉錯並引導講啱完整句！
                </div>

                {errorMsg && <div className="live-error-banner">{errorMsg}</div>}

                <button
                  type="button"
                  className="btn-primary-wood live-start-btn"
                  disabled={phase === 'connecting'}
                  onClick={() => void startExam(false)}
                >
                  {phase === 'connecting'
                    ? 'Miss Emma 正進入考室…'
                    : `開始跟 Miss Emma 模擬面試（免撳掣隨機出題）`}
                </button>
              </div>
            ) : (
              <div className="live-active-card">
                <div className="trinity-live-header">
                  <span className="trinity-turn-pill">
                    💬 第 {Math.min(topic.targetTurns, turnNumber + 1)} / {topic.targetTurns} 題
                  </span>
                  <span className="trinity-turn-pill star-pill">
                    ⭐ 完整句：{fullSentenceCount}
                  </span>
                  <span className="trinity-timer-pill">
                    ⏱️ {mins}:{secs}
                  </span>
                  <button
                    type="button"
                    className="pic-toggle-btn"
                    onClick={() => {
                      playWoodTap();
                      setShowCardLabels((s) => !s);
                    }}
                  >
                    {showCardLabels ? '🙈 隱藏答案詞' : '👀 家長睇答案'}
                  </button>
                </div>

                {targetFullSentence && (
                  <div className="full-sentence-coach-banner" role="status">
                    <span className="fsc-label">📝 請跟 Miss Emma 講完整英文句子：</span>
                    <strong className="fsc-sentence font-en">{targetFullSentence}</strong>
                  </div>
                )}

                <div className="trinity-table-panel">
                  <div className="trinity-table-hint">
                    👆 望住實景相片用完整英文句答 Miss Emma（答案已隱藏，避免直接讀字）
                  </div>
                  <div className="trinity-cards-grid">
                    {sessionPlan.visualItems.map((it) => {
                      const isHi = highlightItemId === it.id;
                      return (
                        <button
                          key={it.id}
                          type="button"
                          className={`trinity-card-btn photo-mode pure-photo ${isHi ? 'highlighted' : ''}`}
                          onClick={() => handleTapVisualItem(it)}
                        >
                          <img
                            src={`/assets/cards/trinity_${it.id}.webp`}
                            alt="Trinity 實景考桌圖卡"
                            className="trinity-card-photo"
                            loading="eager"
                          />
                          {showCardLabels && (
                            <span className="trinity-card-en">
                              {it.labelEn}
                              <small>{it.labelZh}</small>
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="trinity-feedback-box">
                  {kidCaption && (
                    <div className="live-kid-heard">
                      <span>小朋友回應：</span>
                      <strong>{kidCaption}</strong>
                    </div>
                  )}
                  <div className="trinity-parent-tip compact">
                    <strong>💡 家長引導提示：</strong> {parentTip}
                  </div>
                </div>

                {errorMsg && <div className="live-error-banner">{errorMsg}</div>}

                <div className="live-controls-bar">
                  <div className="live-mic-meter" title={activeMicLabel || '麥克風'}>
                    <span>
                      {isMuted
                        ? '🔇 已靜音'
                        : isThinking
                          ? '⚡ Miss Emma 回應緊…'
                          : isListening
                            ? '🎙️ 免撳掣收音中'
                            : '🔊 Miss Emma 講緊'}
                    </span>
                    <div className="live-mic-track">
                      <div
                        className="live-mic-fill"
                        style={{ width: `${Math.min(100, Math.round(micLevel * 100))}%` }}
                      />
                    </div>
                  </div>
                  <div className="live-action-btns">
                    <button type="button" className="btn-secondary-wood" onClick={toggleMute}>
                      {isMuted ? '開啟咪' : '靜音'}
                    </button>
                    <button
                      type="button"
                      className="btn-secondary-wood"
                      disabled={turnBusyRef.current}
                      onClick={() => {
                        playWoodTap();
                        const lastTeacher = [...history].reverse().find((h) => h.role === 'teacher');
                        if (lastTeacher) {
                          void playBritishWord(lastTeacher.text, { playbackRate: speechRate });
                        }
                      }}
                    >
                      🔊 再聽一次
                    </button>
                    <button
                      type="button"
                      className="btn-secondary-wood"
                      disabled={turnBusyRef.current}
                      onClick={() => {
                        playWoodTap();
                        void executeTrinityTurn({ textInput: '(Child needs a gentle hint / full sentence model)' });
                      }}
                    >
                      💡 俾示範句
                    </button>
                    <button
                      type="button"
                      className="btn-danger-soft"
                      onClick={() => {
                        playWoodTap();
                        stopSession();
                        setPhase('summary');
                        setSummaryText(
                          '模擬練習已結束！下次再入去會有全新一組隨機相片同問題！'
                        );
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
