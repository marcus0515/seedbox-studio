import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  segmentWordSyntheticPhonics,
  type SyntheticSoundItem,
} from '../data/syntheticPhonics';
import { HandsFreeCantoneseEngine } from '../lib/cantoneseTutor';
import { listAudioInputDevices } from '../lib/geminiLive';
type MicDeviceOption = { deviceId: string; label: string };
import {
  ENGLISH_VOICE_PRESETS,
  type EnglishVoicePresetId,
  getSyntheticPhonicsAudioUrl,
  playBritishWord,
  playPurePhoneme,
  requestEnglishTutorTurn,
} from '../lib/englishTutor';
import { getAudioUrl, playChimeGood, playWoodTap } from '../lib/audio';
import { recordPracticeAttempt } from '../lib/storage';
import {
  RealisticTeacherStage,
  type LipSyncFrame,
  type TeacherGesture,
} from './RealisticTeacherStage';
import type { TeacherMood } from './AnimatedTeacherAvatar';
import type { EnglishWordEntry } from './EnglishSelfStudyStage';
import { resolveWordPhotoUrl } from './WordPictureReveal';

export interface EnglishLiveDeck {
  id: string;
  label: string;
  subtitle: string;
  words: EnglishWordEntry[];
  groupSounds?: SyntheticSoundItem[];
}

interface LiveEnglishTutorStageProps {
  deck: EnglishLiveDeck;
  onSwitchToSelfStudy?: () => void;
  onExit: () => void;
}

interface EnWordTracker {
  entry: EnglishWordEntry;
  state: 'unseen' | 'reviewing' | 'mastered';
  attempts: number;
  neededHelp: boolean;
  note?: string;
}

const EN_PRAISE_POOL: EnglishVoicePresetId[] = ['praise_1', 'praise_2', 'praise_3', 'praise_4'];

export const LiveEnglishTutorStage: React.FC<LiveEnglishTutorStageProps> = ({
  deck,
  onSwitchToSelfStudy,
  onExit,
}) => {
  const [phase, setPhase] = useState<'lobby' | 'connecting' | 'live' | 'summary'>('lobby');
  const [speechRate, setSpeechRate] = useState<number>(1.08);
  const speechRateRef = useRef(1.08);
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
  const [isCapturingVoice, setIsCapturingVoice] = useState(false);
  const [isMuted, setIsMuted] = useState(false);

  const [currentWord, setCurrentWord] = useState('');
  const [showPicture, setShowPicture] = useState(false);
  const [showPhonicsSplit, setShowPhonicsSplit] = useState(false);
  const [hintStage, setHintStage] = useState<0 | 1 | 2 | 3>(0);
  const [activeChunkIdx, setActiveChunkIdx] = useState<number | null>(null);
  const [trackers, setTrackers] = useState<Record<string, EnWordTracker>>({});
  const [teacherCaption, setTeacherCaption] = useState(
    '準備好就按開始！Miss Emma 會耐心等小朋友慢慢逐粒音拼讀，唔識先出純音提示，再唔識先開實景相片！'
  );
  const [kidCaption, setKidCaption] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [summaryInfo, setSummaryInfo] = useState<{ title: string; subtitle: string } | null>(null);

  const [micDevices, setMicDevices] = useState<MicDeviceOption[]>([]);
  const [selectedMicId, setSelectedMicId] = useState('');
  const [activeMicLabel, setActiveMicLabel] = useState('');

  const engineRef = useRef<HandsFreeCantoneseEngine | null>(null);
  const stoppedRef = useRef(false);
  const turnBusyRef = useRef(false);
  const trackersRef = useRef<Record<string, EnWordTracker>>({});
  const queueRef = useRef<string[]>([]);
  const currentWordRef = useRef('');
  const attemptsOnCurrentRef = useRef(0);
  const modeledCurrentRef = useRef(false);
  const praiseIdxRef = useRef(0);

  useEffect(() => {
    listAudioInputDevices().then((list) => {
      if (list.length > 0) setMicDevices(list);
    });
  }, []);

  const stopSession = useCallback(() => {
    stoppedRef.current = true;
    turnBusyRef.current = false;
    engineRef.current?.stop();
    engineRef.current = null;
    setIsSpeaking(false);
    setIsListening(false);
    setIsCapturingVoice(false);
    setIsThinking(false);
    setMicLevel(0);
    setLipSync({ rms: 0, lowRatio: 0, highRatio: 0 });
  }, []);

  useEffect(() => {
    return () => stopSession();
  }, [stopSession]);

  const currentEntry = useMemo(
    () => (currentWord ? trackers[currentWord]?.entry : undefined),
    [currentWord, trackers]
  );

  const currentChunks = useMemo(
    () => (currentEntry ? segmentWordSyntheticPhonics(currentEntry.word) : []),
    [currentEntry]
  );

  const masteredCount = useMemo(
    () => Object.values(trackers).filter((t) => t.state === 'mastered').length,
    [trackers]
  );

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

  const speakPreset = useCallback(async (presetId: EnglishVoicePresetId) => {
    if (stoppedRef.current) return;
    const preset = ENGLISH_VOICE_PRESETS[presetId];
    if (!preset) return;
    const engine = engineRef.current;
    if (engine) {
      const ok = await engine.playAudioUrl(preset.url, speechRateRef.current);
      if (ok || stoppedRef.current) return;
    }
    await playBritishWord(preset.text, { playbackRate: speechRateRef.current });
  }, []);

  /**
   * Play ONLY pure Synthetic Phonics individual sounds (e.g. /s/ - /ɒ/ - /k/ - /s/)
   * WITHOUT giving away the blended whole word, so the child gets to blend it themselves!
   */
  const playPhonicsSoundsOnly = useCallback(async (entry?: EnglishWordEntry) => {
    if (!entry || stoppedRef.current) return;
    const engine = engineRef.current;
    const rate = speechRateRef.current;
    setShowPhonicsSplit(true);
    const chunks = segmentWordSyntheticPhonics(entry.word);
    for (let i = 0; i < chunks.length; i++) {
      if (stoppedRef.current) break;
      setActiveChunkIdx(i);
      const pUrl = getSyntheticPhonicsAudioUrl(chunks[i].sound);
      if (engine) {
        const ok = await engine.playAudioUrl(pUrl, Math.min(1.0, rate + 0.05));
        if (!ok) await playPurePhoneme(chunks[i].sound, Math.min(1.0, rate + 0.05));
      } else {
        await playPurePhoneme(chunks[i].sound, Math.min(1.0, rate + 0.05));
      }
      await new Promise((r) => window.setTimeout(r, 170));
    }
    setActiveChunkIdx(null);
  }, []);

  /** Play Synthetic Phonics pure sound blend + whole British word through Miss Emma's lip-sync engine! */
  const modelWordWithPhonics = useCallback(
    async (entry?: EnglishWordEntry, withPhonics = true) => {
      if (!entry || stoppedRef.current) return;
      const engine = engineRef.current;
      const rate = speechRateRef.current;

      if (withPhonics) {
        await playPhonicsSoundsOnly(entry);
        if (stoppedRef.current) return;
        setActiveChunkIdx(-1);
        await new Promise((r) => window.setTimeout(r, 160));
      }

      if (!stoppedRef.current) {
        if (entry.audioKey && engine) {
          const ok = await engine.playAudioUrl(getAudioUrl(entry.audioKey), rate);
          if (ok) {
            setActiveChunkIdx(null);
            return;
          }
        }
        await playBritishWord(entry.word, { audioKey: entry.audioKey, playbackRate: rate });
      }
      setActiveChunkIdx(null);
    },
    [playPhonicsSoundsOnly]
  );

  const playInstantPresetTurn = useCallback(
    async (
      presetId: EnglishVoicePresetId,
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
        setTeacherCaption(ENGLISH_VOICE_PRESETS[presetId].text);
        onBeforeSpeak?.();
        await speakPreset(presetId);
      } finally {
        turnBusyRef.current = false;
        if (!stoppedRef.current) resumeHandsFreeListening();
      }
    },
    [resumeHandsFreeListening, speakPreset]
  );

  const handleManualWordOrPhonics = useCallback(
    async (entry?: EnglishWordEntry, withPhonics = false) => {
      if (!entry || stoppedRef.current || turnBusyRef.current) return;
      turnBusyRef.current = true;
      setIsListening(false);
      engineRef.current?.pauseListening();
      try {
        await modelWordWithPhonics(entry, withPhonics);
      } finally {
        turnBusyRef.current = false;
        if (!stoppedRef.current) resumeHandsFreeListening();
      }
    },
    [modelWordWithPhonics, resumeHandsFreeListening]
  );

  const handleManualSoundsOnly = useCallback(
    async (entry?: EnglishWordEntry) => {
      if (!entry || stoppedRef.current || turnBusyRef.current) return;
      turnBusyRef.current = true;
      setIsListening(false);
      engineRef.current?.pauseListening();
      try {
        await playPhonicsSoundsOnly(entry);
      } finally {
        turnBusyRef.current = false;
        if (!stoppedRef.current) resumeHandsFreeListening();
      }
    },
    [playPhonicsSoundsOnly, resumeHandsFreeListening]
  );

  const handleTapSinglePhoneme = useCallback(
    async (soundKey: string, chunkIdx: number) => {
      if (stoppedRef.current || turnBusyRef.current) return;
      turnBusyRef.current = true;
      setIsListening(false);
      engineRef.current?.pauseListening();
      setActiveChunkIdx(chunkIdx);
      try {
        const engine = engineRef.current;
        const url = getSyntheticPhonicsAudioUrl(soundKey);
        if (engine) {
          const ok = await engine.playAudioUrl(url, Math.min(1.0, speechRateRef.current + 0.05));
          if (!ok) await playPurePhoneme(soundKey);
        } else {
          await playPurePhoneme(soundKey);
        }
      } finally {
        setActiveChunkIdx(null);
        turnBusyRef.current = false;
        if (!stoppedRef.current) resumeHandsFreeListening();
      }
    },
    [resumeHandsFreeListening]
  );

  const executeEnglishTurn = useCallback(
    async (
      eventType: 'start' | 'child_audio' | 'idle_nudge',
      extra?: { audioBase64?: string; audioMime?: string }
    ) => {
      if (stoppedRef.current || turnBusyRef.current) return;
      const word = currentWordRef.current;
      const tracker = word ? trackersRef.current[word] : undefined;
      if (!word || !tracker) return;

      if (eventType === 'start') {
        await playInstantPresetTurn('start_1', 'friendly', 'wave');
        return;
      }

      // Gentle staged idle nudge: after 14s silence, give PURE SOUND hint FIRST (NO picture!), then picture on next silence
      if (eventType === 'idle_nudge') {
        turnBusyRef.current = true;
        setIsListening(false);
        engineRef.current?.pauseListening();
        try {
          if (attemptsOnCurrentRef.current <= 0) {
            setShowPicture(false);
            setShowPhonicsSplit(true);
            setHintStage(1);
            attemptsOnCurrentRef.current = 1;
            setMood('hinting');
            setGesture('hint');
            setTeacherCaption(ENGLISH_VOICE_PRESETS.hint_sound_1.text);
            await speakPreset('hint_sound_1');
            if (!stoppedRef.current) {
              await new Promise((r) => window.setTimeout(r, 120));
              await playPhonicsSoundsOnly(tracker.entry);
            }
          } else {
            setShowPicture(true);
            setShowPhonicsSplit(true);
            setHintStage(2);
            attemptsOnCurrentRef.current = Math.max(2, attemptsOnCurrentRef.current + 1);
            setMood('hinting');
            setGesture('hint');
            setTeacherCaption(ENGLISH_VOICE_PRESETS.hint_pic_1.text);
            await speakPreset('hint_pic_1');
            if (!stoppedRef.current) {
              await new Promise((r) => window.setTimeout(r, 120));
              await playPhonicsSoundsOnly(tracker.entry);
            }
          }
        } finally {
          turnBusyRef.current = false;
          if (!stoppedRef.current) resumeHandsFreeListening();
        }
        return;
      }

      turnBusyRef.current = true;
      setIsListening(false);
      setIsThinking(true);
      setErrorMsg(null);
      engineRef.current?.pauseListening();
      let lessonCompleted = false;

      try {
        const chunks = segmentWordSyntheticPhonics(word);
        const decision = await requestEnglishTutorTurn({
          currentWord: word,
          currentExplain: tracker.entry.meaningZh,
          phonicsChunks: chunks.map((c) => c.t),
          hasPicture: Boolean(tracker.entry.picUrl || tracker.entry.emoji),
          attemptsOnWord: attemptsOnCurrentRef.current,
          remainingCount: queueRef.current.length,
          audioBase64: extra?.audioBase64,
          audioMime: extra?.audioMime,
        });

        if (stoppedRef.current) return;
        setIsThinking(false);

        // 0. IGNORE NOISE / ACCIDENTAL SOUND: stay completely silent & resume listening immediately (zero interruption!)
        if (decision.action === 'ignore_noise' || decision.isNoise) {
          return;
        }

        // 1. SOUNDING OUT IN PROGRESS (e.g. "s... o... ck... s"): cheer warmly, do NOT mark wrong, do NOT show picture or spoil answer!
        if (decision.action === 'encourage_blend' || decision.isSoundingOut) {
          if (decision.childHeard) {
            setKidCaption(`"${decision.childHeard}"（拼得好！試下將啲音連埋一齊讀出嚟 ✨）`);
          }
          setShowPhonicsSplit(true);
          setMood('friendly');
          setGesture('listen');
          setTeacherCaption(ENGLISH_VOICE_PRESETS.blend_1.text);
          await speakPreset('blend_1');
          return;
        }

        if (decision.childHeard) {
          const heardDisplay =
            decision.isCorrect === false
              ? decision.action === 'hint_phonics'
                ? `"${decision.childHeard}"（先聽 Phonics 純音拆解，唔開圖自己拼一次！）`
                : decision.action === 'show_picture'
                  ? `"${decision.childHeard}"（開埋實景相片提示，再試下拼讀！）`
                  : `"${decision.childHeard}"（聽 Miss Emma 示範一次再跟讀！）`
              : `"${decision.childHeard}"`;
          setKidCaption(heardDisplay);
        }

        let effectiveAction = decision.action;
        if (effectiveAction === 'mark_mastered' && modeledCurrentRef.current) {
          effectiveAction = 'mark_needs_practice';
        }

        let chosenPreset: EnglishVoicePresetId = 'retry_1';
        lessonCompleted = effectiveAction === 'finish_lesson';

        if (effectiveAction === 'mark_mastered') {
          if (queueRef.current.length <= 1) {
            chosenPreset = 'praise_last';
          } else {
            chosenPreset = EN_PRAISE_POOL[praiseIdxRef.current % EN_PRAISE_POOL.length];
            praiseIdxRef.current += 1;
          }
        } else if (effectiveAction === 'mark_needs_practice') {
          chosenPreset = 'repeat_1';
        } else if (effectiveAction === 'hint_phonics') {
          chosenPreset = 'hint_sound_1';
        } else if (effectiveAction === 'show_picture') {
          chosenPreset = 'hint_pic_1';
        } else if (effectiveAction === 'model_word') {
          chosenPreset = 'model_1';
        } else if (effectiveAction === 'finish_lesson') {
          chosenPreset = 'finish_1';
        }

        setTeacherCaption(ENGLISH_VOICE_PRESETS[chosenPreset].text);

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

        // Strict 3-Stage Montessori Scaffolding:
        // Stage 1 (hint_phonics): PURE SOUND ONLY — picture stays strictly HIDDEN!
        // Stage 2 (show_picture): NOW reveal real Nano Banana photo + pure sounds!
        // Stage 3 (model_word): Full sounds + whole British word model!
        if (effectiveAction === 'hint_phonics') {
          setShowPicture(false);
          setShowPhonicsSplit(true);
          setHintStage(1);
          attemptsOnCurrentRef.current = Math.max(1, attemptsOnCurrentRef.current + 1);
        } else if (effectiveAction === 'show_picture') {
          setShowPicture(true);
          setShowPhonicsSplit(true);
          setHintStage(2);
          attemptsOnCurrentRef.current = Math.max(2, attemptsOnCurrentRef.current + 1);
        } else if (effectiveAction === 'model_word') {
          setShowPicture(true);
          setShowPhonicsSplit(true);
          setHintStage(3);
          attemptsOnCurrentRef.current += 1;
          modeledCurrentRef.current = true;
        } else if (effectiveAction === 'keep_waiting') {
          // Do not penalize unclear audio
        }

        if (effectiveAction === 'mark_mastered' || effectiveAction === 'mark_needs_practice') {
          const isMastered = effectiveAction === 'mark_mastered';
          const updated: EnWordTracker = {
            ...tracker,
            attempts: tracker.attempts + 1,
            state: isMastered ? 'mastered' : 'reviewing',
            neededHelp: tracker.neededHelp || !isMastered,
            note: decision.teacherNote || tracker.note,
          };
          trackersRef.current = { ...trackersRef.current, [word]: updated };
          setTrackers({ ...trackersRef.current });

          recordPracticeAttempt({
            mode: 'en_live_tutor',
            deckId: deck.id,
            deckTitle: deck.label,
            domain: 'english',
            itemKey: `en:${word.toLowerCase()}`,
            itemLabel: word,
            meaning: tracker.entry.meaningZh,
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
                setShowPhonicsSplit(false);
                setHintStage(0);
                setKidCaption('');
              }
            }, isMastered ? 700 : 400);
          }
        }

        // Play 0ms British English preset response
        await speakPreset(chosenPreset);

        // Stage 1 (hint_phonics) & Stage 2 (show_picture): play ONLY pure individual sounds so child blends it themselves!
        if (!stoppedRef.current && (effectiveAction === 'hint_phonics' || effectiveAction === 'show_picture')) {
          await new Promise((r) => window.setTimeout(r, 120));
          await playPhonicsSoundsOnly(tracker.entry);
        } else if (!stoppedRef.current && (decision.playWordAudio || effectiveAction === 'model_word')) {
          // Stage 3 (model_word): play pure sounds + whole British word!
          await new Promise((r) => window.setTimeout(r, 120));
          await modelWordWithPhonics(tracker.entry, true);
        }

        if (stoppedRef.current) return;

        if (lessonCompleted) {
          setMood('celebrating');
          setGesture('wave');
          window.setTimeout(() => {
            stopSession();
            setSummaryInfo({
              title: 'Well done! 全組英文字過關喇！',
              subtitle: `小朋友跟 Miss Emma 用 Synthetic Phonics 讀晒 ${deck.words.length} 個英文字，非常棒！`,
            });
            setPhase('summary');
          }, 700);
        }
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        setErrorMsg(msg);
        setTeacherCaption("Oops! There was a tiny mic hiccup. Let's try reading it once more!");
      } finally {
        setIsThinking(false);
        turnBusyRef.current = false;
        if (!stoppedRef.current && !lessonCompleted) {
          resumeHandsFreeListening();
        }
      }
    },
    [
      deck,
      modelWordWithPhonics,
      playInstantPresetTurn,
      playPhonicsSoundsOnly,
      resumeHandsFreeListening,
      speakPreset,
      stopSession,
    ]
  );

  const startLesson = async () => {
    if (deck.words.length === 0) return;
    playWoodTap();
    setErrorMsg(null);
    stoppedRef.current = false;
    turnBusyRef.current = false;

    const initialTrackers: Record<string, EnWordTracker> = {};
    const initialQueue: string[] = [];
    for (const entry of deck.words) {
      if (!initialTrackers[entry.word]) {
        initialTrackers[entry.word] = {
          entry,
          state: 'unseen',
          attempts: 0,
          neededHelp: false,
        };
        initialQueue.push(entry.word);
      }
    }

    trackersRef.current = initialTrackers;
    queueRef.current = initialQueue;
    currentWordRef.current = initialQueue[0] || '';
    attemptsOnCurrentRef.current = 0;
    modeledCurrentRef.current = false;

    setTrackers(initialTrackers);
    setCurrentWord(initialQueue[0] || '');
    setShowPicture(false);
    setShowPhonicsSplit(false);
    setHintStage(0);
    setMood('friendly');
    setGesture('wave');
    setIsMuted(false);
    setIsCapturingVoice(false);
    setKidCaption('');
    setTeacherCaption('Miss Emma is getting ready…');
    setPhase('connecting');

    const engine = new HandsFreeCantoneseEngine();
    engineRef.current = engine;

    try {
      const micLabel = await engine.start({
        micDeviceId: selectedMicId,
        vadProfile: 'phonics', // Sensitive + 1.65s patient decoding window so s-o-ck-s is NEVER interrupted!
        onLipSync: setLipSync,
        onMicLevel: setMicLevel,
        onSpeakingChange: setIsSpeaking,
        onRecordingChange: setIsCapturingVoice,
        onUtteranceCaptured: (audioBase64, mimeType) => {
          void executeEnglishTurn('child_audio', { audioBase64, audioMime: mimeType });
        },
        onIdleTimeout: () => {
          void executeEnglishTurn('idle_nudge');
        },
      });

      setActiveMicLabel(micLabel);
      setPhase('live');

      // Preload all 15 British English lesson voice presets into RAM for 0ms reaction!
      const lessonPresetIds: EnglishVoicePresetId[] = [
        'start_1',
        'praise_1',
        'praise_2',
        'praise_3',
        'praise_4',
        'praise_last',
        'hint_sound_1',
        'blend_1',
        'hint_pic_1',
        'model_1',
        'repeat_1',
        'nudge_1',
        'skip_1',
        'retry_1',
        'finish_1',
      ];
      engine.preloadWordAudioUrls([
        ...lessonPresetIds.map((id) => ENGLISH_VOICE_PRESETS[id].url),
        ...deck.words.slice(0, 15).map((w) => (w.audioKey ? getAudioUrl(w.audioKey) : '')).filter(Boolean),
      ]);

      void executeEnglishTurn('start');
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      setErrorMsg(
        /Permission denied|NotAllowedError/i.test(msg)
          ? '請允許瀏覽器使用麥克風，咁 Miss Emma 先聽到小朋友讀英文呀！'
          : msg
      );
      engine.stop();
      engineRef.current = null;
      setPhase('lobby');
    }
  };

  const handleParentSkip = () => {
    if (!currentWord || turnBusyRef.current) return;
    playWoodTap();
    const word = currentWordRef.current;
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
      setShowPhonicsSplit(false);
      setHintStage(0);
      setKidCaption('');
    });
  };

  const picSrc = currentEntry
    ? resolveWordPhotoUrl(currentEntry.word, {
        meaning: currentEntry.meaningZh,
        lang: 'en',
        existingPicUrl: currentEntry.picUrl,
      })
    : null;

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
          ← 返回
        </button>
        <div className="stage-title-wrap">
          <div className="stage-kicker">
            AI Miss Emma 模式 · 純正英式 Synthetic Phonics（全組 {deck.words.length} 字）
          </div>
          <h2 className="stage-title">{deck.label}</h2>
        </div>
        <div className="stage-topbar-right">
          <button
            type="button"
            className="speed-pill-btn"
            onClick={() => {
              playWoodTap();
              setSpeechRate((r) => (r >= 1.15 ? 0.92 : r < 1.0 ? 1.08 : 1.18));
            }}
          >
            {speechRate >= 1.15 ? '⚡ 快速流利' : speechRate < 1.0 ? '🐢 慢速清晰' : '🐇 標準活潑'}
          </button>
          {onSwitchToSelfStudy && (
            <button
              type="button"
              className="mode-switch-btn"
              onClick={() => {
                playWoodTap();
                stopSession();
                onSwitchToSelfStudy();
              }}
            >
              切換學生自學 →
            </button>
          )}
        </div>
      </div>

      {phase === 'summary' && summaryInfo ? (
        <div className="live-summary-card">
          <div className="live-summary-badge">🌟 English Lesson Complete</div>
          <h3 className="live-summary-title">{summaryInfo.title}</h3>
          <p className="live-summary-sub">{summaryInfo.subtitle}</p>
          <div className="live-summary-stats">
            <div className="live-stat">
              <strong>{masteredCount}</strong>
              <span>獨立讀啱字數</span>
            </div>
            <div className="live-stat">
              <strong>{deck.words.length}</strong>
              <span>本組總字數</span>
            </div>
          </div>
          <div className="live-summary-actions">
            <button type="button" className="btn-primary-wood" onClick={onExit}>
              返回英文課室
            </button>
            <button type="button" className="btn-secondary-wood" onClick={() => setPhase('lobby')}>
              再跟 Miss Emma 讀一次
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
                  void playBritishWord('Hello! I am Miss Emma! Ready to read together?', {
                    playbackRate: speechRate,
                  });
                }
              }}
            />
          </div>

          <div className="live-panel-col">
            {phase === 'lobby' || phase === 'connecting' ? (
              <div className="live-lobby-card">
                <div className="live-lobby-eyebrow">{deck.subtitle}</div>
                <h3 className="live-lobby-title">{deck.label}</h3>
                <p className="live-lobby-desc">
                  開字卡時唔會自動讀答案，先等小朋友自己慢慢逐粒音拼讀（支援高靈敏防插嘴收音，拼緊{' '}
                  <code>s-o-ck-s</code> 唔會中途打斷！）。讀唔到時會<strong>① 先出純拼音音（暫唔出圖）</strong>，再讀唔到先
                  <strong>② 開實景圖片提示</strong>，最後先由 Miss Emma 帶讀！
                </p>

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

                <div className="live-word-preview-chips">
                  {deck.words.slice(0, 30).map((w) => (
                    <span key={w.word} className="live-word-chip">
                      {w.word}
                    </span>
                  ))}
                  {deck.words.length > 30 && (
                    <span className="live-word-chip muted">+{deck.words.length - 30} 字</span>
                  )}
                </div>

                {errorMsg && <div className="live-error-banner">{errorMsg}</div>}

                <button
                  type="button"
                  className="btn-primary-wood live-start-btn"
                  disabled={phase === 'connecting'}
                  onClick={() => void startLesson()}
                >
                  {phase === 'connecting'
                    ? 'Miss Emma 正進入課室…'
                    : `開始跟 Miss Emma 上堂（${deck.words.length} 字防插嘴拼音模式）`}
                </button>
              </div>
            ) : (
              <div className="live-active-card">
                <div className="live-progress-strip">
                  <span>
                    已掌握 <strong>{masteredCount}</strong> / {deck.words.length}
                  </span>
                  <div className="live-progress-bar">
                    <div
                      className="live-progress-fill"
                      style={{ width: `${Math.round((masteredCount / Math.max(1, deck.words.length)) * 100)}%` }}
                    />
                  </div>
                </div>

                {currentEntry && (
                  <div className="live-word-stage">
                    <div className="ph-ladder-strip" aria-label="循序提示步驟">
                      <span className={`ph-ladder-step ${hintStage === 0 ? 'active' : 'done'}`}>① 自己拼讀</span>
                      <span className="ph-ladder-arrow">→</span>
                      <span className={`ph-ladder-step ${hintStage === 1 ? 'active' : hintStage > 1 ? 'done' : ''}`}>
                        ② 純音提示（唔出圖）
                      </span>
                      <span className="ph-ladder-arrow">→</span>
                      <span className={`ph-ladder-step ${hintStage >= 2 ? 'active' : ''}`}>③ 實景相片</span>
                    </div>

                    <div className="live-word-stage-top">
                      <span className="live-stage-hint">
                        {isCapturingVoice
                          ? '🎧 Miss Emma 專心聽緊你逐個音拼讀…（慢慢拼完先停）'
                          : '小朋友慢慢逐個音拼出嚟，再連埋讀俾 Miss Emma 聽：'}
                      </span>
                      <div className="en-inline-toggles">
                        <button
                          type="button"
                          className="pic-toggle-btn"
                          onClick={() => {
                            playWoodTap();
                            setShowPhonicsSplit((s) => !s);
                          }}
                        >
                          {showPhonicsSplit ? '收起拆音' : '✂️ Phonics 拆音'}
                        </button>
                        <button
                          type="button"
                          className="pic-toggle-btn"
                          onClick={() => {
                            playWoodTap();
                            setShowPicture((s) => !s);
                          }}
                        >
                          {showPicture ? '🙈 隱藏圖片' : '🖼️ 顯示圖片'}
                        </button>
                      </div>
                    </div>

                    {/* Whole English word shown cleanly FIRST (tap for British audio) */}
                    <button
                      type="button"
                      className={`live-whole-word-btn en-word ${activeChunkIdx === -1 ? 'speaking' : ''}`}
                      onClick={() => {
                        playWoodTap();
                        void handleManualWordOrPhonics(currentEntry, false);
                      }}
                      title="點一下聽標準英式發音"
                    >
                      {currentEntry.word}
                    </button>

                    {/* On-demand Synthetic Phonics sound buttons */}
                    {showPhonicsSplit && (
                      <div className="sp-segment-tray compact">
                        <div className="sp-chunks-row">
                          {currentChunks.map((c, ci) => (
                            <button
                              key={`${c.t}-${ci}`}
                              type="button"
                              className={`sp-chunk-btn kind-${c.k} ${activeChunkIdx === ci ? 'speaking' : ''}`}
                              onClick={() => void handleTapSinglePhoneme(c.sound, ci)}
                              title={c.pureHint}
                            >
                              <span className="sp-chunk-text">{c.t}</span>
                              <span className="sp-sound-button-mark" aria-hidden="true">
                                {c.k === 'split' ? '⌒' : c.t.length > 1 ? '━━' : '●'}
                              </span>
                            </button>
                          ))}
                        </div>
                        <div className="en-inline-toggles">
                          <button
                            type="button"
                            className="pic-toggle-btn"
                            onClick={() => {
                              playWoodTap();
                              void handleManualSoundsOnly(currentEntry);
                            }}
                          >
                            🔊 只聽純音（唔講答案）
                          </button>
                          <button
                            type="button"
                            className="pic-toggle-btn"
                            onClick={() => {
                              playWoodTap();
                              void handleManualWordOrPhonics(currentEntry, true);
                            }}
                          >
                            🔗 Miss Emma 完整拼讀
                          </button>
                        </div>
                      </div>
                    )}

                    {showPicture && (
                      <div className="en-picture-reveal-box compact">
                        {picSrc ? (
                          <img src={picSrc} alt={currentEntry.word} className="en-reveal-img" />
                        ) : currentEntry.emoji ? (
                          <div className="en-reveal-emoji">{currentEntry.emoji}</div>
                        ) : null}
                        <div className="en-reveal-meaning">
                          <strong>{currentEntry.meaningZh}</strong>
                        </div>
                      </div>
                    )}
                  </div>
                )}

                {kidCaption && (
                  <div className="live-kid-heard">
                    <span>聽到小朋友讀：</span>
                    <strong>{kidCaption}</strong>
                  </div>
                )}

                {errorMsg && <div className="live-error-banner">{errorMsg}</div>}

                <div className="live-controls-bar">
                  <div className="live-mic-meter" title={activeMicLabel || '麥克風'}>
                    <span>
                      {isMuted
                        ? '🔇 已靜音'
                        : isCapturingVoice
                          ? '🎧 收緊拼音（停頓 1.6 秒先送出）'
                          : isListening
                            ? '🎙️ 高靈敏防插嘴收音中'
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
                    {isCapturingVoice && (
                      <button
                        type="button"
                        className="btn-primary-wood live-commit-btn"
                        onClick={() => {
                          playWoodTap();
                          engineRef.current?.commitCurrentRecording();
                        }}
                      >
                        ✅ 讀完即時評分
                      </button>
                    )}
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
                      disabled={turnBusyRef.current}
                      onClick={() => void handleManualSoundsOnly(currentEntry)}
                    >
                      🔊 純音提示
                    </button>
                    <button
                      type="button"
                      className="btn-secondary-wood"
                      disabled={turnBusyRef.current}
                      onClick={handleParentSkip}
                    >
                      遲啲再讀 →
                    </button>
                    <button
                      type="button"
                      className="btn-danger-soft"
                      onClick={() => {
                        playWoodTap();
                        stopSession();
                        setSummaryInfo({
                          title: '今日英文練習完成！',
                          subtitle: `已成功掌握 ${masteredCount} / ${deck.words.length} 個英文字！`,
                        });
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
