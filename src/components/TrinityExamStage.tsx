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
  const [speechRate, setSpeechRate] = useState<number>(0.88);
  const speechRateRef = useRef<number>(0.88);
  useEffect(() => {
    speechRateRef.current = speechRate;
  }, [speechRate]);

  const [mood, setMood] = useState<TeacherMood>('friendly');
  const [gesture, setGesture] = useState<TeacherGesture>('idle');
  const [lipSync, setLipSync] = useState<LipSyncFrame>({ rms: 0, lowRatio: 0, highRatio: 0 });
  const [micLevel, setMicLevel] = useState(0);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [isThinking, setIsThinking] = useState(false);
  const [isListening, setIsListening] = useState(false);
  const [isMuted, setIsMuted] = useState(false);

  const [teacherCaption, setTeacherCaption] = useState(
    '準備好就按開始！Miss Emma 會用純正英式英語同小朋友輕鬆傾偈。'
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
    }, 220);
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

    // Fallback to /api/tutor/tts or British speechSynthesis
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
        const nextTurn = turnNumRef.current + 1;
        turnNumRef.current = nextTurn;
        setTurnNumber(nextTurn);

        const decision = await requestTrinityTurn({
          topicTitleEn: activeTopic.titleEn,
          syllabusFocus: activeTopic.syllabusFocusZh,
          visualItems: activeTopic.visualItems.map((it) => ({
            id: it.id,
            labelEn: it.labelEn,
            count: it.count,
            pluralNote: it.pluralNote,
          })),
          turnNumber: nextTurn,
          targetTurns: activeTopic.targetTurns,
          history: historyRef.current,
          audioBase64: extra.audioBase64,
          audioMime: extra.audioMime,
          tappedItemLabel: extra.tappedItemLabel,
          textInput: extra.textInput,
        });

        if (stoppedRef.current) return;
        setIsThinking(false);

        const heardLabel =
          decision.childHeard ||
          (extra.tappedItemLabel ? `👆 點選了 ${extra.tappedItemLabel}` : extra.textInput || '');
        if (heardLabel) {
          setKidCaption(heardLabel);
          historyRef.current = [...historyRef.current.slice(-10), { role: 'child', text: heardLabel }];
          setHistory([...historyRef.current]);
        }

        const replyEn = decision.replyEnglish || 'Well done! Let us try another one!';
        setTeacherCaption(replyEn);
        historyRef.current = [...historyRef.current.slice(-10), { role: 'teacher', text: replyEn }];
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
          : 'friendly';
        const nextGesture: TeacherGesture = ['idle', 'wave', 'praise', 'hint', 'listen'].includes(decision.gesture)
          ? decision.gesture
          : 'idle';
        setMood(nextMood);
        setGesture(nextGesture);

        if (decision.understood) {
          playChimeGood();
        }

        examCompleted = Boolean(decision.examFinished);

        await speakEnglishAudio(replyEn, decision.inlineAudioBase64);
        if (stoppedRef.current) return;

        if (examCompleted) {
          setMood('celebrating');
          setGesture('wave');
          setSummaryText(
            decision.parentSummaryZh ||
              '小朋友今日表現好有自信！能夠用英語回應 Miss Emma 嘅提問同指令，多練幾次考 Trinity Grade 1 一定得心應手！'
          );
          window.setTimeout(() => {
            stopSession();
            setPhase('summary');
          }, 900);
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
            className="speed-pill-btn"
            onClick={() => {
              playWoodTap();
              setSpeechRate((r) => (r < 0.95 ? 1.0 : 0.85));
            }}
            title="切換 Miss Emma 語速"
          >
            {speechRate < 0.95 ? '🐢 慢速清晰' : '🐇 標準英式'}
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
              <strong>{turnNumber}</strong>
              <span>互動輪數</span>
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
                  void playBritishWord('Hello! I am Miss Emma! Nice to meet you!', {
                    playbackRate: speechRate,
                  });
                }
              }}
            />
          </div>

          {/* Right: Lobby setup OR Live Interactive Trinity Montessori Table */}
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
                  <div className="trinity-preview-label">今次面試互動圖卡（點圖可預聽英式發音）：</div>
                  <div className="trinity-cards-grid compact">
                    {topic.visualItems.map((it) => (
                      <button
                        key={it.id}
                        type="button"
                        className="trinity-card-btn"
                        onClick={() => handleTapVisualItem(it)}
                      >
                        <span className="trinity-card-emoji">{it.emoji}</span>
                        <span className="trinity-card-en">{it.labelEn}</span>
                      </button>
                    ))}
                  </div>
                </div>

                <div className="trinity-parent-tip">
                  <strong>💡 家長備試小貼士：</strong> {topic.parentTipZh}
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
                    💬 第 {Math.max(1, turnNumber)} / {topic.targetTurns} 輪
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

                {/* Interactive Montessori Table Visual Cue Board (Supports TPR Point/Tap!) */}
                <div className="trinity-table-panel">
                  <div className="trinity-table-hint">
                    👆 小朋友可以直接講英文，亦可以按 Miss Emma 指令輕點物件！
                  </div>
                  <div className="trinity-cards-grid">
                    {topic.visualItems.map((it) => {
                      const isHi = highlightItemId === it.id;
                      return (
                        <button
                          key={it.id}
                          type="button"
                          className={`trinity-card-btn ${isHi ? 'highlighted' : ''}`}
                          onClick={() => handleTapVisualItem(it)}
                        >
                          <span className="trinity-card-emoji">{it.emoji}</span>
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

                {/* Hands-free mic bar + gentle helper buttons */}
                <div className="live-controls-bar">
                  <div className="live-mic-meter" title={activeMicLabel || '麥克風'}>
                    <span>{isMuted ? '🔇 已靜音' : isListening ? '🎙️ 免撳掣收音中' : '🔊 Miss Emma 講緊'}</span>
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
                        void executeTrinityTurn({ textInput: '(Child needs a gentle hint / easier choice)' });
                      }}
                    >
                      💡 俾提示
                    </button>
                    <button
                      type="button"
                      className="btn-danger-soft"
                      onClick={() => {
                        playWoodTap();
                        stopSession();
                        setPhase('summary');
                        setSummaryText(
                          '模擬練習已結束！多同 Miss Emma 輕鬆傾幾分鐘，小朋友好快就會慣咗用英文自然應對！'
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
