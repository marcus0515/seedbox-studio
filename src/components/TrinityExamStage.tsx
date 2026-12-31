import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  TRINITY_GRADE1_MODULES,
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
  ENGLISH_VOICE_PRESETS,
  requestTrinityTurn,
  TRINITY_OPENING_PRESET_MAP,
  playBritishWord,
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
  personal_info: '🧒 自我介紹',
  tpr_command: '👆 聽指令做動作',
  vocab: '📚 主題詞彙',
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

  const [phase, setPhase] = useState<'lobby' | 'connecting' | 'live' | 'summary'>('lobby');
  const [speedIdx, setSpeedIdx] = useState(0); // Default 1.08x crisp lively British speed!
  const speechRate = SPEED_PRESETS[speedIdx].rate;
  const speechRateRef = useRef<number>(speechRate);
  useEffect(() => {
    speechRateRef.current = speechRate;
  }, [speechRate]);

  // Strict Full-Sentence Practice Mode (DEFAULT ON!)
  const [requireFullSentence, setRequireFullSentence] = useState(true);
  const requireFullSentenceRef = useRef(true);
  useEffect(() => {
    requireFullSentenceRef.current = requireFullSentence;
  }, [requireFullSentence]);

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
    '準備好就按開始！Miss Emma 會用自然英式語速引導小朋友講完整英文句子。'
  );
  const [kidCaption, setKidCaption] = useState('');
  const [parentTip, setParentTip] = useState(topic.parentTipZh);
  const [highlightItemId, setHighlightItemId] = useState<string>('');
  const [showCardLabels, setShowCardLabels] = useState(false);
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
    setParentTip(topic.parentTipZh);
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

  const speakEnglishAudio = useCallback(async (text: string, inlineAudioBase64?: string, presetUrl?: string) => {
    if (stoppedRef.current) return;
    const engine = engineRef.current;
    const rate = speechRateRef.current;

    if (presetUrl && engine) {
      const ok = await engine.playAudioUrl(presetUrl, rate);
      if (ok || stoppedRef.current) return;
    }

    if (inlineAudioBase64 && engine) {
      try {
        await engine.playAudioBuffer(base64ToArrayBuffer(inlineAudioBase64), rate);
        return;
      } catch {
        // fallback below
      }
    }

    await playBritishWord(text, { playbackRate: rate });
  }, []);

  const executeTrinityTurn = useCallback(
    async (extra: { audioBase64?: string; audioMime?: string; tappedItemLabel?: string; textInput?: string }) => {
      if (stoppedRef.current || turnBusyRef.current) return;
      const activeTopic = topicRef.current;
      turnBusyRef.current = true;
      setIsListening(false);
      setIsThinking(true);
      setErrorMsg(null);
      engineRef.current?.pauseListening();
      let examCompleted = false;

      try {
        const decision = await requestTrinityTurn({
          topicTitleEn: activeTopic.titleEn,
          syllabusFocus: activeTopic.syllabusFocusZh,
          visualItems: activeTopic.visualItems.map((it) => ({
            id: it.id,
            labelEn: it.labelEn,
            count: it.count,
            pluralNote: it.pluralNote,
          })),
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

        const needsFull = Boolean(decision.needsFullSentence);

        if (needsFull) {
          const targetSent = String(decision.targetFullSentence || '').trim();
          targetFullSentenceRef.current = targetSent;
          setTargetFullSentence(targetSent);
        } else {
          // Passed full sentence (or moved forward)! Increment turn & reward star!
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
          (extra.tappedItemLabel ? `👆 點選了 ${extra.tappedItemLabel}` : extra.textInput || '');
        if (heardLabel) {
          const captionText = needsFull
            ? `"${heardLabel}"（差少少！請再試講完整句 👇）`
            : `"${heardLabel}" ✓ 完整句好叻！`;
          setKidCaption(captionText);
          historyRef.current = [...historyRef.current.slice(-8), { role: 'child', text: heardLabel }];
          setHistory([...historyRef.current]);
        }

        const replyEn = decision.replyEnglish || 'Well done! Let us try another one!';
        setTeacherCaption(replyEn);
        historyRef.current = [...historyRef.current.slice(-8), { role: 'teacher', text: replyEn }];
        setHistory([...historyRef.current]);

        if (decision.parentTipZh) {
          setParentTip(decision.parentTipZh);
        }
        if (typeof decision.highlightItemId === 'string') {
          setHighlightItemId(decision.highlightItemId);
        }
        if (Array.isArray(decision.skillsHit) && decision.skillsHit.length > 0) {
          setSkillsHit((prev) => Array.from(new Set([...prev, ...decision.skillsHit!])));
        }

        const nextMood: TeacherMood = ['friendly', 'listening', 'hinting', 'praising', 'celebrating'].includes(
          decision.mood
        )
          ? decision.mood
          : needsFull
            ? 'hinting'
            : 'praising';
        const nextGesture: TeacherGesture = ['idle', 'wave', 'praise', 'hint', 'listen'].includes(decision.gesture)
          ? decision.gesture
          : needsFull
            ? 'hint'
            : 'praise';
        setMood(nextMood);
        setGesture(nextGesture);

        examCompleted = Boolean(decision.examFinished) && !needsFull;

        await speakEnglishAudio(replyEn, decision.inlineAudioBase64);
        if (stoppedRef.current) return;

        if (examCompleted) {
          setMood('celebrating');
          setGesture('wave');
          setSummaryText(
            decision.parentSummaryZh ||
              '小朋友今日表現非常叻！能夠用完整英文句子回應 Miss Emma 嘅提問同指令，多練幾次考 Trinity Grade 1 一定好有信心！'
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

  const startExam = async () => {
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
    setHighlightItemId('');
    setKidCaption('');
    historyRef.current = [];
    setHistory([]);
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

      const openPresetKey = TRINITY_OPENING_PRESET_MAP[topic.id] || 'trinity_mock_open';
      const openPreset = ENGLISH_VOICE_PRESETS[openPresetKey];
      const openingText = topic.openingLine || openPreset.text;

      turnBusyRef.current = true;
      setTeacherCaption(openingText);
      historyRef.current = [{ role: 'teacher', text: openingText }];
      setHistory([...historyRef.current]);
      try {
        await speakEnglishAudio(openingText, undefined, openPreset.url);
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
    setHighlightItemId(item.id);
    if (phase === 'live' && !turnBusyRef.current) {
      void executeTrinityTurn({ tappedItemLabel: item.labelEn });
    } else if (phase === 'lobby') {
      void playBritishWord(item.labelEn, { playbackRate: speechRate });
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
            <button type="button" className="btn-primary-wood" onClick={() => setPhase('lobby')}>
              揀其他 Trinity 主題
            </button>
            <button
              type="button"
              className="btn-secondary-wood"
              onClick={() => {
                playWoodTap();
                void startExam();
              }}
            >
              再模擬考一次
            </button>
          </div>
        </div>
      ) : (
        <div className="live-classroom-grid">
          {/* Left: Miss Emma British Examiner 3:4 sunlit window */}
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
                  void playBritishWord('Hello! I am Miss Emma! Ready to speak full sentences?', {
                    playbackRate: speechRate,
                  });
                }
              }}
            />
          </div>

          {/* Right: Lobby setup OR Live Interactive Trinity Montessori Photo Table */}
          <div className="live-panel-col">
            {phase === 'lobby' || phase === 'connecting' ? (
              <div className="live-lobby-card">
                <div className="live-lobby-eyebrow">
                  {topic.badge} · {topic.durationLabel} · 強制完整句訓練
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
                  <div className="trinity-preview-label">
                    今次面試實景相片圖卡（Nano Banana 真實相片 · 點圖可預聽英式讀音）：
                  </div>
                  <div className="trinity-cards-grid compact">
                    {topic.visualItems.map((it) => (
                      <button
                        key={it.id}
                        type="button"
                        className="trinity-card-btn photo-mode"
                        onClick={() => handleTapVisualItem(it)}
                      >
                        <img
                          src={`/assets/cards/trinity_${it.id}.webp`}
                          alt={it.labelEn}
                          className="trinity-card-photo"
                          loading="eager"
                        />
                        <span className="trinity-card-en">{it.labelEn}</span>
                      </button>
                    ))}
                  </div>
                </div>

                <div className="trinity-parent-tip">
                  <strong>📝 完整句訓練模式已開啟：</strong> 如果小朋友只答單字（例如只答 &quot;Five&quot; / &quot;Red&quot;），Miss Emma 會即刻溫柔要求佢講完整句（例如 &quot;I am five years old.&quot;）先過下一題！
                </div>

                {errorMsg && <div className="live-error-banner">{errorMsg}</div>}

                <button
                  type="button"
                  className="btn-primary-wood live-start-btn"
                  disabled={phase === 'connecting'}
                  onClick={() => void startExam()}
                >
                  {phase === 'connecting'
                    ? 'Miss Emma 正進入考室…'
                    : `開始跟 Miss Emma 模擬面試（免撳掣全英傾偈）`}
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
                    {showCardLabels ? '🙈 隱藏英文字' : '👀 顯示提示字'}
                  </button>
                </div>

                {/* Target Full Sentence Banner when Miss Emma prompts child to speak a complete sentence! */}
                {targetFullSentence && (
                  <div className="full-sentence-coach-banner" role="status">
                    <span className="fsc-label">📝 請跟 Miss Emma 講完整英文句子：</span>
                    <strong className="fsc-sentence font-en">{targetFullSentence}</strong>
                  </div>
                )}

                {/* Interactive Montessori Real Photo Cue Board */}
                <div className="trinity-table-panel">
                  <div className="trinity-table-hint">
                    👆 望住實景相片用完整英文句答 Miss Emma，亦可以按指令輕點相片！
                  </div>
                  <div className="trinity-cards-grid">
                    {topic.visualItems.map((it) => {
                      const isHi = highlightItemId === it.id;
                      return (
                        <button
                          key={it.id}
                          type="button"
                          className={`trinity-card-btn photo-mode ${isHi ? 'highlighted' : ''}`}
                          onClick={() => handleTapVisualItem(it)}
                        >
                          <img
                            src={`/assets/cards/trinity_${it.id}.webp`}
                            alt={it.labelEn}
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

                {/* Live child heard + Parent Cantonese Coach Tip */}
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
                          '模擬練習已結束！多同 Miss Emma 練習講完整英文句子，小朋友好快就會自然流利應對！'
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
