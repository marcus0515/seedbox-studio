import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { getAudioUrl, playChimeGood, playVoiceKey, playWoodTap } from '../lib/audio';
import {
  base64ToArrayBuffer,
  fetchCantoneseTtsBuffer,
  HandsFreeCantoneseEngine,
  requestTutorTurn,
  TEACHER_VOICE_PRESETS,
  type TeacherVoicePresetId,
  type TutorDecision,
} from '../lib/cantoneseTutor';
import {
  fetchLiveStatus,
  listAudioInputDevices,
  saveLiveConfig,
  type AudioInputOption,
} from '../lib/geminiLive';
import { awardRoundStamp, recordPracticeAttempt } from '../lib/storage';
import type { TeacherMood } from './AnimatedTeacherAvatar';
import type { ZhWordEntry } from './ChineseReadingStage';
import {
  RealisticTeacherStage,
  type LipSyncFrame,
  type TeacherGesture,
} from './RealisticTeacherStage';
import { PictureFrameIcon, WordPictureCard } from './WordPictureReveal';

export interface LiveDeckOption {
  id: string;
  label: string;
  badge: string;
  items: ZhWordEntry[];
}

interface LiveChineseTutorStageProps {
  decks: LiveDeckOption[];
  initialDeckId?: string;
  onSwitchToSelfStudy?: (deckId: string) => void;
  onLessonFinished?: () => void;
  onExit: () => void;
}

type WordState = 'unseen' | 'reviewing' | 'mastered';

interface WordTracker {
  entry: ZhWordEntry;
  state: WordState;
  attempts: number;
  neededHelp: boolean;
  note?: string;
}

const VOICE_OPTIONS: { id: string; label: string }[] = [
  { id: 'yue-hk-advisor-1', label: '純正香港粵語女聲（最標準・推薦）' },
  { id: 'yue-hk-concierge-1', label: '純正香港粵語男聲（標準）' },
];

const PRAISE_POOL: TeacherVoicePresetId[] = ['praise_1', 'praise_2', 'praise_3', 'praise_4'];

export const LiveChineseTutorStage: React.FC<LiveChineseTutorStageProps> = ({
  decks,
  initialDeckId,
  onSwitchToSelfStudy,
  onLessonFinished,
  onExit,
}) => {
  const defaultDeckId = useMemo(() => {
    if (initialDeckId && decks.some((d) => d.id === initialDeckId)) return initialDeckId;
    const sunshine = decks.find(
      (d) => d.id === 'k2-school-week3-sunshine-reading' || d.label.includes('陽光校園')
    );
    return sunshine?.id || decks[0]?.id || '';
  }, [decks, initialDeckId]);

  const [selectedDeckId, setSelectedDeckId] = useState(defaultDeckId);
  const [voice, setVoice] = useState('yue-hk-advisor-1');
  const [micDevices, setMicDevices] = useState<AudioInputOption[]>([]);
  const [selectedMicId, setSelectedMicId] = useState('default');
  const [activeMicLabel, setActiveMicLabel] = useState('');

  // API key configuration state
  const [keyChecking, setKeyChecking] = useState(true);
  const [keyConfigured, setKeyConfigured] = useState(false);
  const [apiKeyDraft, setApiKeyDraft] = useState('');
  const [keySaving, setKeySaving] = useState(false);
  const [keyMessage, setKeyMessage] = useState<{ tone: 'ok' | 'err'; text: string } | null>(null);

  // Stage phase
  const [phase, setPhase] = useState<'lobby' | 'connecting' | 'live' | 'summary'>('lobby');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [summaryHeadline, setSummaryHeadline] = useState('');
  const [summaryNote, setSummaryNote] = useState('');

  // Rolling mastery queue state
  const [trackers, setTrackers] = useState<Record<string, WordTracker>>({});
  const [currentWord, setCurrentWord] = useState<string>('');
  const [showPicture, setShowPicture] = useState(false);

  // Realistic Teacher A state
  const [mood, setMood] = useState<TeacherMood>('friendly');
  const [gesture, setGesture] = useState<TeacherGesture>('wave');
  const [lipSync, setLipSync] = useState<LipSyncFrame>({ rms: 0, lowRatio: 0, highRatio: 0 });
  const [micLevel, setMicLevel] = useState(0);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [isThinking, setIsThinking] = useState(false);
  const [isListening, setIsListening] = useState(false);
  const [isMuted, setIsMuted] = useState(false);
  const [teacherCaption, setTeacherCaption] = useState(
    '準備好就按下面個掣，陳老師用純正香港廣東話陪你讀晒全組字呀！'
  );
  const [kidCaption, setKidCaption] = useState('');

  const engineRef = useRef<HandsFreeCantoneseEngine | null>(null);
  const queueRef = useRef<string[]>([]);
  const trackersRef = useRef<Record<string, WordTracker>>({});
  const currentWordRef = useRef<string>('');
  const attemptsOnCurrentRef = useRef<number>(0);
  const modeledCurrentRef = useRef<boolean>(false);
  const praiseIdxRef = useRef<number>(0);
  const historyRef = useRef<{ role: '老師' | '小朋友'; text: string }[]>([]);
  const turnBusyRef = useRef<boolean>(false);
  const stoppedRef = useRef<boolean>(false);
  const voiceRef = useRef<string>(voice);
  voiceRef.current = voice;

  useEffect(() => {
    if (initialDeckId && decks.some((d) => d.id === initialDeckId)) {
      setSelectedDeckId(initialDeckId);
    }
  }, [initialDeckId, decks]);

  const selectedDeck = useMemo(
    () => decks.find((d) => d.id === selectedDeckId) || decks[0],
    [decks, selectedDeckId]
  );

  const activeWords = useMemo(() => selectedDeck?.items ?? [], [selectedDeck]);

  const activeEntryMap = useMemo(() => {
    const map = new Map<string, ZhWordEntry>();
    for (const w of activeWords) map.set(w.word, w);
    return map;
  }, [activeWords]);

  useEffect(() => {
    let alive = true;
    fetchLiveStatus()
      .then((st) => {
        if (!alive) return;
        setKeyConfigured(st.configured);
        if (st.voice && VOICE_OPTIONS.some((v) => v.id === st.voice)) {
          setVoice(st.voice);
        }
      })
      .finally(() => {
        if (alive) setKeyChecking(false);
      });
    listAudioInputDevices().then((list) => {
      if (alive && list.length > 0) setMicDevices(list);
    });
    return () => {
      alive = false;
    };
  }, []);

  useEffect(() => {
    if (phase !== 'lobby') return;
    setGesture('wave');
    const t = window.setTimeout(() => setGesture('idle'), 2200);
    return () => window.clearTimeout(t);
  }, [phase]);

  useEffect(() => {
    return () => {
      stoppedRef.current = true;
      engineRef.current?.stop();
      engineRef.current = null;
    };
  }, []);

  const finishAndShowSummary = useCallback(
    (headline: string, note: string) => {
      stoppedRef.current = true;
      engineRef.current?.stop();
      engineRef.current = null;
      setIsSpeaking(false);
      setIsThinking(false);
      setIsListening(false);
      setMood('celebrating');
      setGesture('wave');
      setSummaryHeadline(headline);
      setSummaryNote(note);
      setPhase('summary');

      const all = Object.values(trackersRef.current);
      const mastered = all.filter((t) => t.state === 'mastered').length;
      if (selectedDeck && mastered > 0) {
        awardRoundStamp('zh_live_tutor', `${selectedDeck.label}（AI 陳老師）`, 'leaf');
      }
      onLessonFinished?.();
    },
    [onLessonFinished, selectedDeck]
  );

  /** Play text via 0ms preloaded preset -> single-trip inline WAV -> cloud TTS -> browser fallback. */
  const speakCantoneseLine = useCallback(
    async (
      text: string,
      opts?: { presetId?: TeacherVoicePresetId | null; inlineAudioBase64?: string | null }
    ) => {
      if (stoppedRef.current) return;
      const engine = engineRef.current;

      // 1. Instant 0ms preloaded voice preset (female default voice)
      if (
        opts?.presetId &&
        voiceRef.current === 'yue-hk-advisor-1' &&
        engine &&
        TEACHER_VOICE_PRESETS[opts.presetId]
      ) {
        const played = await engine.playPreset(opts.presetId);
        if (played || stoppedRef.current) return;
      }

      // 2. Single-trip inline WAV returned inside /api/tutor/turn
      if (opts?.inlineAudioBase64 && engine) {
        try {
          await engine.playAudioBuffer(base64ToArrayBuffer(opts.inlineAudioBase64));
          return;
        } catch {
          // fall through
        }
      }

      // 3. Dynamic cloud TTS fallback
      const clean = text.trim();
      if (!clean || stoppedRef.current) return;
      const wavBuf = await fetchCantoneseTtsBuffer(clean, voiceRef.current);
      if (stoppedRef.current) return;

      if (wavBuf && engine) {
        try {
          await engine.playAudioBuffer(wavBuf);
          return;
        } catch {
          // fall through
        }
      }

      if (typeof window !== 'undefined' && window.speechSynthesis) {
        await new Promise<void>((resolve) => {
          let done = false;
          const finish = () => {
            if (done) return;
            done = true;
            window.clearTimeout(timer);
            setIsSpeaking(false);
            resolve();
          };
          const timer = window.setTimeout(finish, 5000);
          try {
            const u = new SpeechSynthesisUtterance(clean);
            const voices = window.speechSynthesis.getVoices();
            const picked = voices.find((v) => /yue|zh[-_]HK/i.test(v.lang));
            if (picked) u.voice = picked;
            u.lang = 'zh-HK';
            u.rate = 0.92;
            setIsSpeaking(true);
            u.onend = finish;
            u.onerror = finish;
            window.speechSynthesis.speak(u);
          } catch {
            finish();
          }
        });
      }
    },
    []
  );

  /** Play 100% verified whole-word HK Cantonese studio MP3 through Teacher A's lip-sync engine. */
  const playVerifiedWordAudio = useCallback(async (entry?: ZhWordEntry) => {
    if (!entry || stoppedRef.current) return;
    const engine = engineRef.current;
    if (entry.audioKey && engine) {
      const ok = await engine.playAudioUrl(getAudioUrl(entry.audioKey));
      if (ok) return;
    }
    await new Promise<void>((resolve) => {
      let done = false;
      const finish = () => {
        if (done) return;
        done = true;
        window.clearTimeout(timer);
        resolve();
      };
      const timer = window.setTimeout(finish, 4000);
      try {
        playVoiceKey(entry.audioKey, { text: entry.word, lang: 'yue' }, finish);
      } catch {
        finish();
      }
    });
  }, []);

  const resumeHandsFreeListening = useCallback(() => {
    if (stoppedRef.current) return;
    window.setTimeout(() => {
      if (stoppedRef.current || turnBusyRef.current) return;
      setMood('listening');
      setGesture('listen');
      setIsListening(true);
      engineRef.current?.beginListening();
    }, 180);
  }, []);

  const playInstantPresetTurn = useCallback(
    async (
      presetId: TeacherVoicePresetId,
      nextMood: TeacherMood,
      nextGesture: TeacherGesture,
      onBeforeSpeak?: () => void
    ) => {
      if (stoppedRef.current || turnBusyRef.current) return;
      turnBusyRef.current = true;
      setIsListening(false);
      engineRef.current?.pauseListening();
      try {
        setMood(nextMood);
        setGesture(nextGesture);
        const txt = TEACHER_VOICE_PRESETS[presetId].text;
        setTeacherCaption(txt);
        onBeforeSpeak?.();
        await speakCantoneseLine(txt, { presetId });
      } finally {
        turnBusyRef.current = false;
        if (!stoppedRef.current) resumeHandsFreeListening();
      }
    },
    [resumeHandsFreeListening, speakCantoneseLine]
  );

  const handleManualWordAudio = useCallback(
    async (entry?: ZhWordEntry) => {
      if (!entry || stoppedRef.current || turnBusyRef.current) return;
      turnBusyRef.current = true;
      setIsListening(false);
      engineRef.current?.pauseListening();
      try {
        await playVerifiedWordAudio(entry);
      } finally {
        turnBusyRef.current = false;
        if (!stoppedRef.current) resumeHandsFreeListening();
      }
    },
    [playVerifiedWordAudio, resumeHandsFreeListening]
  );

  const executeTutorTurn = useCallback(
    async (
      eventType: 'start' | 'child_audio' | 'idle_nudge' | 'parent_skip' | 'child_text',
      extra?: { audioBase64?: string; audioMime?: string; textInput?: string }
    ) => {
      if (stoppedRef.current || turnBusyRef.current || !selectedDeck) return;
      const word = currentWordRef.current;
      const tracker = word ? trackersRef.current[word] : undefined;
      if (!word || !tracker) return;

      // Instant 0ms local turns (zero network wait!)
      if (eventType === 'start') {
        await playInstantPresetTurn('start_1', 'friendly', 'wave');
        return;
      }

      if (eventType === 'idle_nudge') {
        const canShowPic = Boolean(tracker.entry.picUrl || tracker.entry.swatch);
        await playInstantPresetTurn(
          canShowPic ? 'hint_pic_1' : 'nudge_1',
          canShowPic ? 'hinting' : 'friendly',
          canShowPic ? 'hint' : 'listen',
          () => {
            if (canShowPic) setShowPicture(true);
          }
        );
        return;
      }

      turnBusyRef.current = true;
      setIsListening(false);
      setIsThinking(true);
      engineRef.current?.pauseListening();
      let lessonCompleted = false;

      try {
        const nextPreview = queueRef.current[1] || '';
        const decision: TutorDecision = await requestTutorTurn({
          deckTitle: selectedDeck.label,
          currentWord: word,
          currentExplain: tracker.entry.explain,
          hasPicture: Boolean(tracker.entry.picUrl || tracker.entry.swatch),
          isReview: tracker.attempts > 0,
          attemptsOnWord: attemptsOnCurrentRef.current,
          remainingCount: queueRef.current.length,
          nextWordPreview: nextPreview,
          eventType,
          audioBase64: extra?.audioBase64,
          audioMime: extra?.audioMime,
          textInput: extra?.textInput,
          voice: voiceRef.current,
          history: historyRef.current,
        });

        if (stoppedRef.current) return;
        setIsThinking(false);

        if (decision.childHeard && eventType === 'child_audio') {
          const heardDisplay =
            decision.isCorrect === false
              ? `「${decision.childHeard}」（未係「${word}」，睇下提示再試！）`
              : decision.childHeard;
          setKidCaption(heardDisplay);
          historyRef.current = [
            ...historyRef.current.slice(-4),
            { role: '小朋友', text: decision.childHeard },
          ];
        }

        // Enforce rolling mastery fairness
        let effectiveAction = decision.action;
        if (effectiveAction === 'mark_mastered' && modeledCurrentRef.current) {
          effectiveAction = 'mark_needs_practice';
        }

        // Pick instant 0ms voice preset whenever action matches a standard reaction!
        let chosenPreset: TeacherVoicePresetId | null = decision.voicePresetId ?? null;
        lessonCompleted = effectiveAction === 'finish_lesson';

        if (effectiveAction === 'mark_mastered') {
          if (queueRef.current.length <= 1) {
            chosenPreset = 'praise_last';
          } else if (!chosenPreset || !TEACHER_VOICE_PRESETS[chosenPreset]) {
            chosenPreset = PRAISE_POOL[praiseIdxRef.current % PRAISE_POOL.length];
            praiseIdxRef.current += 1;
          }
        } else if (effectiveAction === 'mark_needs_practice' && !chosenPreset) {
          chosenPreset = 'repeat_1';
        } else if (effectiveAction === 'model_word') {
          chosenPreset = 'model_1';
        } else if (effectiveAction === 'show_picture' && !decision.inlineAudioBase64) {
          chosenPreset = 'hint_pic_1';
        } else if (effectiveAction === 'keep_waiting' && !decision.inlineAudioBase64 && !chosenPreset) {
          chosenPreset = 'retry_1';
        } else if (effectiveAction === 'finish_lesson') {
          chosenPreset = 'finish_1';
        }

        const displayReply =
          chosenPreset && voiceRef.current === 'yue-hk-advisor-1' && !decision.inlineAudioBase64
            ? TEACHER_VOICE_PRESETS[chosenPreset].text
            : (decision.replyCantonese || '').trim() ||
              (chosenPreset ? TEACHER_VOICE_PRESETS[chosenPreset].text : '');

        if (displayReply) {
          setTeacherCaption(displayReply);
          historyRef.current = [
            ...historyRef.current.slice(-4),
            { role: '老師', text: displayReply },
          ];
        }

        const nextMood: TeacherMood = [
          'friendly',
          'listening',
          'hinting',
          'praising',
          'celebrating',
        ].includes(decision.mood)
          ? decision.mood
          : 'friendly';
        const nextGesture: TeacherGesture = ['idle', 'wave', 'praise', 'hint', 'listen'].includes(
          decision.gesture
        )
          ? decision.gesture
          : 'idle';
        setMood(nextMood);
        setGesture(nextGesture);

        if (effectiveAction === 'show_picture') {
          setShowPicture(true);
          attemptsOnCurrentRef.current += 1;
        } else if (effectiveAction === 'model_word') {
          setShowPicture(Boolean(tracker.entry.picUrl || tracker.entry.swatch));
          attemptsOnCurrentRef.current += 1;
          modeledCurrentRef.current = true;
        } else if (eventType === 'child_audio' && effectiveAction === 'keep_waiting') {
          attemptsOnCurrentRef.current += 1;
        }

        if (effectiveAction === 'mark_mastered' || effectiveAction === 'mark_needs_practice') {
          const isMastered = effectiveAction === 'mark_mastered';
          const updated: WordTracker = {
            ...tracker,
            attempts: tracker.attempts + 1,
            state: isMastered ? 'mastered' : 'reviewing',
            neededHelp: tracker.neededHelp || !isMastered,
            note: decision.teacherNote || tracker.note,
          };
          trackersRef.current = { ...trackersRef.current, [word]: updated };
          setTrackers({ ...trackersRef.current });

          recordPracticeAttempt({
            mode: 'zh_live_tutor',
            deckId: selectedDeck.id,
            deckTitle: selectedDeck.label,
            domain: 'chinese',
            itemKey: `zh:${word}`,
            itemLabel: word,
            meaning: tracker.entry.explain,
            correct: isMastered,
          });

          if (isMastered) {
            playChimeGood();
            setMood('praising');
            setGesture('praise');
          }

          const rest = queueRef.current.slice(1).filter((w) => w !== word);
          let nextQueue = rest;
          if (!isMastered) {
            const insertPos = Math.min(nextQueue.length, 2);
            nextQueue = [...nextQueue.slice(0, insertPos), word, ...nextQueue.slice(insertPos)];
          }
          queueRef.current = nextQueue;

          if (nextQueue.length === 0) {
            lessonCompleted = true;
            currentWordRef.current = '';
            setCurrentWord('');
          } else {
            const nextW = nextQueue[0];
            currentWordRef.current = nextW;
            attemptsOnCurrentRef.current = 0;
            modeledCurrentRef.current = false;
            window.setTimeout(() => {
              if (!stoppedRef.current) {
                setCurrentWord(nextW);
                setShowPicture(false);
                setKidCaption('');
              }
            }, isMastered ? 750 : 400);
          }
        }

        // Play audio immediately (0ms for presets, 0ms extra RTT for inlineAudioBase64!)
        if (displayReply) {
          await speakCantoneseLine(displayReply, {
            presetId: chosenPreset,
            inlineAudioBase64: decision.inlineAudioBase64,
          });
        }

        // Model verified studio MP3 word pronunciation (0ms preloaded!)
        if (
          !stoppedRef.current &&
          (decision.playStudioWord || effectiveAction === 'model_word') &&
          tracker.entry
        ) {
          await new Promise((r) => window.setTimeout(r, 120));
          await playVerifiedWordAudio(tracker.entry);
        }

        if (stoppedRef.current) return;

        if (lessonCompleted) {
          setMood('celebrating');
          setGesture('wave');
          window.setTimeout(() => {
            finishAndShowSummary(
              '全組中文字過關喇！',
              '小朋友今日靠自己讀晒成組詞語，非常專心好叻呀！'
            );
          }, 700);
        }
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        setErrorMsg(msg);
        setIsThinking(false);
        setTeacherCaption('哎呀，啱啱收音有少少干擾，可以再試讀一次呀！');
      } finally {
        setIsThinking(false);
        turnBusyRef.current = false;
        if (!stoppedRef.current && !lessonCompleted) {
          resumeHandsFreeListening();
        }
      }
    },
    [
      finishAndShowSummary,
      playInstantPresetTurn,
      playVerifiedWordAudio,
      resumeHandsFreeListening,
      selectedDeck,
      speakCantoneseLine,
    ]
  );

  const handleSaveApiKey = async () => {
    const trimmed = apiKeyDraft.trim();
    if (!trimmed) return;
    playWoodTap();
    setKeySaving(true);
    setKeyMessage(null);
    try {
      const res = await saveLiveConfig({ apiKey: trimmed, voice });
      if (res.ok && res.configured) {
        setKeyConfigured(true);
        setApiKeyDraft('');
        setKeyMessage({ tone: 'ok', text: '驗證成功！API Key 已安全儲存，隨時可以上堂。' });
      } else {
        setKeyMessage({ tone: 'err', text: res.error || '驗證失敗，請檢查 API Key。' });
      }
    } catch {
      setKeyMessage({ tone: 'err', text: '網絡連線異常，請再試一次。' });
    } finally {
      setKeySaving(false);
    }
  };

  const startLiveLesson = async () => {
    if (!selectedDeck || activeWords.length === 0) return;
    playWoodTap();
    setErrorMsg(null);
    stoppedRef.current = false;
    turnBusyRef.current = false;

    const initialTrackers: Record<string, WordTracker> = {};
    const initialQueue: string[] = [];
    for (const entry of activeWords) {
      initialTrackers[entry.word] = {
        entry,
        state: 'unseen',
        attempts: 0,
        neededHelp: false,
      };
      initialQueue.push(entry.word);
    }

    trackersRef.current = initialTrackers;
    queueRef.current = initialQueue;
    currentWordRef.current = initialQueue[0] || '';
    attemptsOnCurrentRef.current = 0;
    modeledCurrentRef.current = false;
    historyRef.current = [];

    setTrackers(initialTrackers);
    setCurrentWord(initialQueue[0] || '');
    setShowPicture(false);
    setMood('friendly');
    setGesture('wave');
    setIsMuted(false);
    setKidCaption('');
    setTeacherCaption('陳老師正準備入課室，請稍候 1 秒…');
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
          void executeTutorTurn('child_audio', { audioBase64, audioMime: mimeType });
        },
        onIdleTimeout: () => {
          void executeTutorTurn('idle_nudge');
        },
      });

      setActiveMicLabel(micLabel);
      setPhase('live');

      // Background-preload all studio HK Cantonese word MP3s for 0ms modeling latency!
      engine.preloadWordAudioUrls(
        activeWords.map((w) => (w.audioKey ? getAudioUrl(w.audioKey) : '')).filter(Boolean)
      );

      listAudioInputDevices().then((list) => {
        if (list.length > 0) setMicDevices(list);
      });

      // Instant 0ms warm Cantonese opening greeting!
      void executeTutorTurn('start');
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      const friendly = /Permission denied|NotAllowedError/i.test(msg)
        ? '請允許 Safari / 瀏覽器使用麥克風，咁陳老師先聽到小朋友讀字呀！'
        : msg;
      setErrorMsg(friendly);
      setTeacherCaption('請允許使用麥克風，再按一次開始上堂！');
      engine.stop();
      engineRef.current = null;
      setPhase('lobby');
    }
  };

  const toggleMute = () => {
    playWoodTap();
    const next = !isMuted;
    setIsMuted(next);
    engineRef.current?.setMuted(next);
  };

  const handleParentSkipNext = () => {
    if (!currentWord || turnBusyRef.current) return;
    playWoodTap();
    const word = currentWordRef.current;
    const tracker = trackersRef.current[word];
    if (!tracker) return;

    const rest = queueRef.current.slice(1).filter((w) => w !== word);
    const insertPos = Math.min(rest.length, 2);
    const nextQueue = [...rest.slice(0, insertPos), word, ...rest.slice(insertPos)];
    queueRef.current = nextQueue;
    const nextW = nextQueue[0] || '';
    currentWordRef.current = nextW;
    attemptsOnCurrentRef.current = 0;
    modeledCurrentRef.current = false;

    void playInstantPresetTurn('skip_1', 'friendly', 'idle', () => {
      setCurrentWord(nextW);
      setShowPicture(false);
      setKidCaption('');
    });
  };

  const handleParentEndEarly = () => {
    playWoodTap();
    const masteredCount = Object.values(trackersRef.current).filter(
      (t) => t.state === 'mastered'
    ).length;
    finishAndShowSummary(
      masteredCount > 0 ? `今堂已掌握 ${masteredCount} 個詞語！` : '已結束今次上堂',
      '你可以睇返下面邊啲字已經認得、邊啲字需要下次再重溫。'
    );
  };

  const currentEntry = currentWord ? activeEntryMap.get(currentWord) : undefined;
  const currentTracker = currentWord ? trackers[currentWord] : undefined;
  const allTrackedList = Object.values(trackers);
  const masteredCount = allTrackedList.filter((t) => t.state === 'mastered').length;
  const totalCount = allTrackedList.length || activeWords.length;

  return (
    <div
      className="live-stage-shell"
      style={
        {
          '--accent': 'var(--wood-zh)',
          '--accent-lip': 'var(--wood-zh-lip)',
          '--accent-soft': 'var(--wood-zh-soft)',
        } as React.CSSProperties
      }
    >
      {/* TOP BAR */}
      <header className="live-topbar">
        <button
          className="wood-btn sm"
          onClick={() => {
            playWoodTap();
            stoppedRef.current = true;
            engineRef.current?.stop();
            engineRef.current = null;
            onExit();
          }}
        >
          ← 返回
        </button>

        <div className="live-topbar-center">
          <span className="live-stage-badge">
            AI 陳老師模式 · 純正香港廣東話（全組 {activeWords.length} 字）
          </span>
          <strong className="live-stage-title">{selectedDeck?.label || '中文認讀'}</strong>
        </div>

        <div className="live-topbar-right">
          {phase === 'live' ? (
            <>
              <span className="live-progress-pill">
                已掌握 {masteredCount} / {totalCount}
              </span>
              <button className={`wood-btn sm${isMuted ? '' : ' soft'}`} onClick={toggleMute}>
                {isMuted ? '🔇 已收咪' : '🎙️ 收音中'}
              </button>
            </>
          ) : (
            onSwitchToSelfStudy &&
            selectedDeck && (
              <button
                className="wood-btn sm soft"
                onClick={() => {
                  playWoodTap();
                  stoppedRef.current = true;
                  engineRef.current?.stop();
                  engineRef.current = null;
                  onSwitchToSelfStudy(selectedDeck.id);
                }}
              >
                切換學生自學 →
              </button>
            )
          )}
        </div>
      </header>

      {/* PERSISTENT REALISTIC TEACHER A CLASSROOM STAGE (Lobby -> Connecting -> Live) */}
      {phase !== 'summary' && (
        <main className={`live-classroom-main phase-${phase}`}>
          {phase === 'live' && (
            <div className="live-word-ribbon" aria-label="全組字詞掌握進度">
              {activeWords.map((w) => {
                const st = trackers[w.word]?.state || 'unseen';
                const isCurrent = w.word === currentWord;
                return (
                  <span
                    key={w.word}
                    className={`live-ribbon-chip state-${st}${isCurrent ? ' current' : ''}`}
                  >
                    {st === 'mastered' ? '✓ ' : st === 'reviewing' ? '↻ ' : ''}
                    {w.word}
                  </span>
                );
              })}
            </div>
          )}

          <div className={`live-split-board ${phase === 'live' ? 'is-live' : 'is-lobby'}`}>
            {/* LEFT / TOP: Photorealistic Hong Kong Miss Chan (Teacher A) */}
            <aside className="live-teacher-3d-pane">
              <RealisticTeacherStage
                mood={mood}
                gesture={gesture}
                lipSync={lipSync}
                micLevel={phase === 'live' && !isMuted ? micLevel : 0}
                isSpeaking={isSpeaking}
                isThinking={isThinking}
                isListening={phase === 'live' && isListening && !isMuted}
                caption={
                  phase === 'connecting'
                    ? '陳老師正準備入課室，請稍候 1 秒…'
                    : teacherCaption || '望住張字卡，試下讀俾陳老師聽呀！'
                }
              />
              {phase === 'live' && kidCaption && (
                <div className="live-kid-heard">
                  <span>小朋友：</span>
                  {kidCaption}
                </div>
              )}
              {errorMsg && (
                <div className="live-alert-box err" role="alert" style={{ width: '100%', textAlign: 'left' }}>
                  {errorMsg}
                </div>
              )}
            </aside>

            {/* RIGHT / BOTTOM: Setup Panel OR Montessori Full-Word Card */}
            {phase !== 'live' ? (
              <section className="live-lobby-setup-card">
                <div className="live-setup-kicker">
                  {selectedDeck?.badge || '中文認讀'} · 全組 {activeWords.length} 個詞語一次讀晒
                </div>
                <h2>{selectedDeck?.label || '跟陳老師上堂'}</h2>
                <p className="live-setup-sub">
                  全新雙引擎香港廣東話：撳一次開始就全程免撳掣！小朋友讀完自動收音識別，陳老師用標準香港粵語互動回應；遇到多音詞（例如「玩耍」「操場」）會自動播放錄音室標準發音示範。
                </p>

                <div className="live-config-row">
                  <label className="live-field">
                    <span>選擇週次／主題</span>
                    <select
                      className="wood-input"
                      value={selectedDeckId}
                      onChange={(e) => setSelectedDeckId(e.target.value)}
                      disabled={phase === 'connecting'}
                    >
                      {decks.map((d) => (
                        <option key={d.id} value={d.id}>
                          [{d.badge}] {d.label}（{d.items.length} 字）
                        </option>
                      ))}
                    </select>
                  </label>

                  <label className="live-field">
                    <span>香港廣東話聲線</span>
                    <select
                      className="wood-input"
                      value={voice}
                      onChange={(e) => {
                        const nextV = e.target.value;
                        setVoice(nextV);
                        if (keyConfigured) void saveLiveConfig({ voice: nextV });
                      }}
                      disabled={phase === 'connecting'}
                    >
                      {VOICE_OPTIONS.map((v) => (
                        <option key={v.id} value={v.id}>
                          {v.label}
                        </option>
                      ))}
                    </select>
                  </label>
                </div>

                {micDevices.length > 0 && (
                  <label className="live-field">
                    <span>收音麥克風（電腦有多個咪時請揀啱你講緊嘢嗰個）</span>
                    <select
                      className="wood-input"
                      value={selectedMicId}
                      onChange={(e) => setSelectedMicId(e.target.value)}
                      disabled={phase === 'connecting'}
                    >
                      <option value="default">系統預設麥克風</option>
                      {micDevices
                        .filter((d) => d.deviceId && d.deviceId !== 'default')
                        .map((d) => (
                          <option key={d.deviceId} value={d.deviceId}>
                            {d.label}
                          </option>
                        ))}
                    </select>
                  </label>
                )}

                <div className="live-word-preview-strip">
                  {activeWords.map((w) => (
                    <span key={w.word} className="wood-chip">
                      {w.word}
                    </span>
                  ))}
                </div>

                {keyChecking ? (
                  <div className="live-key-box">正在檢查廣東話語音引擎設定…</div>
                ) : !keyConfigured ? (
                  <div className="live-key-box">
                    <div className="live-key-header">
                      <strong>第一步：貼上 Gemini API Key（只寫唔讀，安全存於你嘅雲端後端）</strong>
                      <a
                        href="https://aistudio.google.com/apikey"
                        target="_blank"
                        rel="noreferrer"
                        className="live-key-link"
                      >
                        去 Google AI Studio 免費拎 Key ↗
                      </a>
                    </div>
                    <div className="live-key-input-row">
                      <input
                        type="password"
                        className="wood-input"
                        placeholder="貼上 Gemini API Key（AQ. 或 AIza 開頭）"
                        value={apiKeyDraft}
                        onChange={(e) => setApiKeyDraft(e.target.value)}
                        autoComplete="off"
                      />
                      <button
                        className="wood-btn primary sm"
                        disabled={keySaving || apiKeyDraft.trim().length < 20}
                        onClick={handleSaveApiKey}
                      >
                        {keySaving ? '驗證中…' : '測試並儲存'}
                      </button>
                    </div>
                    {keyMessage && (
                      <div className={`live-alert-box ${keyMessage.tone}`}>{keyMessage.text}</div>
                    )}
                  </div>
                ) : (
                  <div className="live-start-cta-row">
                    <button
                      className="wood-btn primary lg"
                      disabled={phase === 'connecting'}
                      onClick={startLiveLesson}
                    >
                      {phase === 'connecting'
                        ? '正在請陳老師入課室…'
                        : `開始跟陳老師上堂（${activeWords.length} 字免撳掣）`}
                    </button>
                    <span className="live-ready-hint">
                      純正香港粵語雙引擎已就緒 · 輕點陳老師可以揮手打招呼
                    </span>
                  </div>
                )}
              </section>
            ) : (
              <section className="live-card-pane">
                {currentEntry ? (
                  <div className="live-word-card">
                    <div className="live-card-meta">
                      {currentTracker && currentTracker.attempts > 0 ? (
                        <span className="live-review-tag">重溫考驗 · 靠自己再讀一次！</span>
                      ) : (
                        <span className="live-prompt-tag">望住字卡，讀俾陳老師聽呀！</span>
                      )}
                      <div className="live-card-meta-actions">
                        <button
                          className="pic-toggle-btn"
                          onClick={() => {
                            playWoodTap();
                            void handleManualWordAudio(currentEntry);
                          }}
                          title="播放錄音室標準香港廣東話全詞示範"
                        >
                          🔊 標準香港讀音
                        </button>
                        {(currentEntry.picUrl || currentEntry.swatch) && (
                          <button
                            className={`pic-toggle-btn${showPicture ? ' open' : ''}`}
                            onClick={() => {
                              playWoodTap();
                              const next = !showPicture;
                              setShowPicture(next);
                              if (next) setGesture('hint');
                            }}
                          >
                            <PictureFrameIcon size={16} />
                            {showPicture ? '收起圖片' : '睇圖片解釋'}
                          </button>
                        )}
                      </div>
                    </div>

                    {/* Unified Whole-Word Montessori Display */}
                    <button
                      type="button"
                      className="live-whole-word-btn"
                      onClick={() => {
                        playWoodTap();
                        void handleManualWordAudio(currentEntry);
                      }}
                      title="點一下聽標準香港廣東話全詞讀音"
                    >
                      <span className="live-whole-word-text">{currentEntry.word}</span>
                      <span className="live-whole-word-hint">點字卡聽標準香港全詞讀音</span>
                    </button>

                    {/* Hidden-by-default Picture Explanation */}
                    {showPicture && (currentEntry.picUrl || currentEntry.swatch) && (
                      <WordPictureCard
                        picUrl={currentEntry.picUrl}
                        swatch={currentEntry.swatch}
                        label={currentEntry.word}
                        caption={currentEntry.explain}
                        compact
                        onHide={() => setShowPicture(false)}
                      />
                    )}
                  </div>
                ) : (
                  <div className="live-word-card">
                    <div className="live-prompt-tag">全部詞語完成！聽埋陳老師讚美呀…</div>
                  </div>
                )}
              </section>
            )}
          </div>

          {/* Minimal Bottom Live Mic Meter + Parent Controls */}
          {phase === 'live' && (
            <footer className="live-bottom-bar">
              <div className="live-mic-meter-box" title={`使用中麥克風：${activeMicLabel || '系統預設'}`}>
                <span className="live-mic-label">
                  {isMuted ? '🔇 已靜音' : `🎙️ ${activeMicLabel || '收音中'}`}
                </span>
                <div className="live-mic-track" aria-label="即時麥克風音量">
                  <div
                    className="live-mic-fill"
                    style={{ width: `${isMuted ? 0 : Math.min(100, Math.round(micLevel * 100))}%` }}
                  />
                </div>
                {!isMuted && (
                  <span className="live-mic-pill">
                    {isThinking
                      ? '陳老師諗緊…'
                      : isSpeaking
                        ? '陳老師講緊嘢'
                        : micLevel > 0.11
                          ? '聽到你讀緊 ✓'
                          : '自動收音中'}
                  </span>
                )}
              </div>
              <div className="live-parent-actions">
                <button
                  className="wood-btn sm"
                  disabled={isThinking || isSpeaking}
                  onClick={handleParentSkipNext}
                >
                  下一個字 →
                </button>
                <button className="wood-btn sm primary" onClick={handleParentEndEarly}>
                  結束今堂並睇報告
                </button>
              </div>
            </footer>
          )}
        </main>
      )}

      {/* END-OF-LESSON PARENT SUMMARY */}
      {phase === 'summary' && (
        <main className="live-summary-wrap">
          <div className="live-summary-card">
            <img
              src="/assets/teacher/chan_a_praise.webp"
              alt="陳老師讚美"
              className="summary-teacher-portrait"
            />
            <h2>{summaryHeadline || '今堂完結喇！'}</h2>
            <p className="live-summary-note">{summaryNote}</p>

            <div className="live-summary-columns">
              <div className="live-summary-col good">
                <strong>
                  靠自己讀啱（{allTrackedList.filter((t) => t.state === 'mastered').length} 字）
                </strong>
                <div className="live-summary-chips">
                  {allTrackedList
                    .filter((t) => t.state === 'mastered')
                    .map((t) => (
                      <span key={t.entry.word} className="wood-chip" style={{ background: '#fff' }}>
                        ✓ {t.entry.word}
                        {t.neededHelp ? '（重溫後記實）' : ''}
                      </span>
                    ))}
                  {allTrackedList.filter((t) => t.state === 'mastered').length === 0 && (
                    <span style={{ fontSize: '0.88rem', color: 'var(--ink-secondary)' }}>暫無</span>
                  )}
                </div>
              </div>

              <div className="live-summary-col review">
                <strong>
                  建議下次再重溫（{allTrackedList.filter((t) => t.state !== 'mastered').length} 字）
                </strong>
                <div className="live-summary-chips">
                  {allTrackedList
                    .filter((t) => t.state !== 'mastered')
                    .map((t) => (
                      <span key={t.entry.word} className="wood-chip" style={{ background: '#fff' }}>
                        {t.entry.word}
                      </span>
                    ))}
                  {allTrackedList.filter((t) => t.state !== 'mastered').length === 0 && (
                    <span style={{ fontSize: '0.88rem', color: 'var(--ink-secondary)' }}>
                      全部字都靠自己讀過關，非常叻！
                    </span>
                  )}
                </div>
              </div>
            </div>

            {allTrackedList.some((t) => t.note) && (
              <div className="live-notes-box">
                <strong>陳老師觀察紀錄：</strong>
                <ul>
                  {allTrackedList
                    .filter((t) => t.note)
                    .map((t) => (
                      <li key={t.entry.word}>
                        <b>{t.entry.word}</b>：{t.note}
                      </li>
                    ))}
                </ul>
              </div>
            )}

            <div className="live-summary-actions">
              <button className="wood-btn primary" onClick={() => setPhase('lobby')}>
                再試一堂 / 換主題
              </button>
              <button className="wood-btn" onClick={onExit}>
                返回中文教具架
              </button>
            </div>
          </div>
        </main>
      )}
    </div>
  );
};
