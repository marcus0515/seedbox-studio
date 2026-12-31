import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { getAudioUrl, playChimeGood, playVoiceKey, playWoodTap } from '../lib/audio';
import {
  fetchLiveStatus,
  listAudioInputDevices,
  LiveTeacherClient,
  saveLiveConfig,
  type AudioInputOption,
  type LiveToolCall,
} from '../lib/geminiLive';
import { awardRoundStamp, recordPracticeAttempt } from '../lib/storage';
import { AnimatedTeacherAvatar, type TeacherMood } from './AnimatedTeacherAvatar';
import {
  Teacher3DStage,
  type Teacher3DStageHandle,
  type TeacherGestureName,
} from './Teacher3DStage';
import type { ZhWordEntry } from './ChineseReadingStage';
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
  { id: 'yue-hk-advisor-1', label: '純正粵語女聲（最標準・推薦）' },
  { id: 'Aoede', label: '溫柔年輕女聲（粵語調校）' },
  { id: 'Leda', label: '親切輕柔女聲（粵語調校）' },
  { id: 'Kore', label: '活潑明亮女聲（粵語調校）' },
  { id: 'yue-hk-concierge-1', label: '純正粵語男聲（標準）' },
];

export const LiveChineseTutorStage: React.FC<LiveChineseTutorStageProps> = ({
  decks,
  initialDeckId,
  onSwitchToSelfStudy,
  onLessonFinished,
  onExit,
}) => {
  const defaultDeckId = useMemo(() => {
    if (initialDeckId && decks.some((d) => d.id === initialDeckId)) return initialDeckId;
    const sunshine = decks.find((d) => d.id === 'k2-school-week3-sunshine-reading' || d.label.includes('陽光校園'));
    return sunshine?.id || decks[0]?.id || '';
  }, [decks, initialDeckId]);

  const [selectedDeckId, setSelectedDeckId] = useState(defaultDeckId);
  const [voice, setVoice] = useState('yue-hk-advisor-1');
  const [micDevices, setMicDevices] = useState<AudioInputOption[]>([]);
  const [selectedMicId, setSelectedMicId] = useState('default');
  const [activeMicLabel, setActiveMicLabel] = useState('');
  const [chunksSent, setChunksSent] = useState(0);

  // Key configuration state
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
  const [queue, setQueue] = useState<string[]>([]);
  const [currentWord, setCurrentWord] = useState<string>('');
  const [highlightedChar, setHighlightedChar] = useState<number>(-1);
  const [showPicture, setShowPicture] = useState(false);

  // Live avatar & audio state
  const [mood, setMood] = useState<TeacherMood>('friendly');
  const [mouthLevel, setMouthLevel] = useState(0);
  const [micLevel, setMicLevel] = useState(0);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [isMuted, setIsMuted] = useState(false);
  const [teacherCaption, setTeacherCaption] = useState('準備好就按下面個掣，陳老師陪你讀晒今組全部字呀！');
  const [kidCaption, setKidCaption] = useState('');
  const [demoRunning, setDemoRunning] = useState(false);

  const clientRef = useRef<LiveTeacherClient | null>(null);
  const audioElRef = useRef<HTMLAudioElement | null>(null);
  const teacher3DRef = useRef<Teacher3DStageHandle | null>(null);
  const queueRef = useRef<string[]>([]);
  const trackersRef = useRef<Record<string, WordTracker>>({});
  const currentWordRef = useRef<string>('');
  const lastActivityRef = useRef<number>(Date.now());
  const idleNudgeSentRef = useRef<boolean>(false);
  const demoTimersRef = useRef<number[]>([]);

  useEffect(() => {
    if (initialDeckId && decks.some((d) => d.id === initialDeckId)) {
      setSelectedDeckId(initialDeckId);
    }
  }, [initialDeckId, decks]);

  const selectedDeck = useMemo(
    () => decks.find((d) => d.id === selectedDeckId) || decks[0],
    [decks, selectedDeckId]
  );

  // Always include EVERY word in the week/topic set (no 5-word cap!)
  const activeWords = useMemo(() => selectedDeck?.items ?? [], [selectedDeck]);

  const activeEntryMap = useMemo(() => {
    const map = new Map<string, ZhWordEntry>();
    for (const w of activeWords) map.set(w.word, w);
    return map;
  }, [activeWords]);

  useEffect(() => {
    let alive = true;
    fetchLiveStatus()
      .then((res) => {
        if (!alive) return;
        setKeyConfigured(Boolean(res.configured));
        if (res.voice) setVoice(res.voice);
      })
      .catch(() => {})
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

  const clearDemoTimers = useCallback(() => {
    for (const id of demoTimersRef.current) window.clearTimeout(id);
    demoTimersRef.current = [];
  }, []);

  // Clean up WebRTC & audio on unmount
  useEffect(() => {
    return () => {
      clearDemoTimers();
      void clientRef.current?.stop();
    };
  }, [clearDemoTimers]);

  // Idle attention nudge (18s) & safe auto-finish (80s) during live lesson
  useEffect(() => {
    if (phase !== 'live') return;
    const interval = window.setInterval(() => {
      if (isSpeaking || isMuted) {
        lastActivityRef.current = Date.now();
        idleNudgeSentRef.current = false;
        return;
      }
      const idleMs = Date.now() - lastActivityRef.current;
      if (idleMs > 18_000 && !idleNudgeSentRef.current) {
        idleNudgeSentRef.current = true;
        void clientRef.current?.sendSystemNote(
          `[系統提示] 小朋友靜咗十幾秒未開口，而家畫面仲係「${currentWordRef.current}」。請用一句非常溫柔簡短嘅廣東話吸引返佢望住張字卡，或者問佢需唔需要睇圖片貼士。`
        );
      } else if (idleMs > 85_000) {
        void finishAndShowSummary('靜止時間較長，已自動安全收咪結束課堂', '今日溫習到呢度先，隨時可以再叫陳老師繼續！');
      }
    }, 2500);
    return () => window.clearInterval(interval);
  }, [phase, isSpeaking, isMuted]);

  const finishAndShowSummary = useCallback(
    async (headline: string, note: string) => {
      await clientRef.current?.stop();
      clientRef.current = null;
      setIsSpeaking(false);
      setMouthLevel(0);
      setMicLevel(0);
      setMood('celebrating');
      setSummaryHeadline(headline);
      setSummaryNote(note);
      setPhase('summary');

      const allTracked = Object.values(trackersRef.current);
      const masteredCount = allTracked.filter((t) => t.state === 'mastered').length;
      if (masteredCount > 0 && selectedDeck) {
        awardRoundStamp('chinese', `AI老師・${selectedDeck.label}`, '師');
        onLessonFinished?.();
      }
    },
    [onLessonFinished, selectedDeck]
  );

  // Offline animated preview (zero API key needed!) so parent immediately sees Miss Chan in action
  const runAvatarPreview = () => {
    if (demoRunning) return;
    playWoodTap();
    clearDemoTimers();
    setDemoRunning(true);
    setMood('friendly');
    setIsSpeaking(true);

    const previewWord = activeWords[0];
    setTeacherCaption(`哈囉！我係陳老師呀！一陣我會望住你，陪你讀晒「${selectedDeck?.label || '呢組字'}」！`);

    // Play a real neural Cantonese sample word if available, while animating realistic lip-sync curve
    if (previewWord?.audioKey) {
      playVoiceKey(previewWord.audioKey, { text: previewWord.word, lang: 'yue' });
    }

    const startMs = Date.now();
    let frameId = 0;
    const animatePreview = () => {
      const elapsed = Date.now() - startMs;
      if (elapsed > 5600) {
        setMouthLevel(0);
        setIsSpeaking(false);
        setMood('friendly');
        setDemoRunning(false);
        return;
      }
      // Natural syllabic speech envelope for preview
      const syllable =
        Math.abs(Math.sin(elapsed * 0.017)) * 0.65 +
        Math.abs(Math.sin(elapsed * 0.043)) * 0.35;
      const pause = elapsed > 2100 && elapsed < 2600 ? 0.05 : elapsed > 4000 && elapsed < 4400 ? 0.05 : 1;
      setMouthLevel(syllable * pause * 0.85);
      frameId = window.requestAnimationFrame(animatePreview);
    };
    frameId = window.requestAnimationFrame(animatePreview);

    demoTimersRef.current.push(
      window.setTimeout(() => {
        setMood('hinting');
        setTeacherCaption(`唔識讀唔緊要，陳老師會幫你打開圖片解釋，再逐隻字帶你讀！`);
      }, 2200),
      window.setTimeout(() => {
        setMood('praising');
        playChimeGood();
        setTeacherCaption(`靠自己讀啱就過關！好叻呀！`);
      }, 4100),
      window.setTimeout(() => {
        window.cancelAnimationFrame(frameId);
        setMouthLevel(0);
        setIsSpeaking(false);
        setMood('friendly');
        setDemoRunning(false);
      }, 5700)
    );
  };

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
        setKeyMessage({ tone: 'ok', text: '驗證成功！API Key 已安全儲存喺你個雲端後端，隨時可以上堂。' });
      } else {
        setKeyMessage({ tone: 'err', text: res.error || '驗證失敗，請檢查 API Key。' });
      }
    } catch {
      setKeyMessage({ tone: 'err', text: '網絡連線異常，請再試一次。' });
    } finally {
      setKeySaving(false);
    }
  };

  const playStandardWholeWord = useCallback(async (entry?: ZhWordEntry) => {
    if (!entry) return false;
    if (entry.audioKey && teacher3DRef.current) {
      const url = getAudioUrl(entry.audioKey);
      const played = await teacher3DRef.current.playStandardAudioUrl(url);
      if (played) return true;
    }
    playVoiceKey(entry.audioKey, { text: entry.word, lang: 'yue' });
    return true;
  }, []);

  const handleToolCall = useCallback(
    async (call: LiveToolCall): Promise<Record<string, unknown>> => {
      lastActivityRef.current = Date.now();
      idleNudgeSentRef.current = false;

      if (call.name === 'set_teacher_mood') {
        const nextMood = String(call.arguments.mood || 'friendly') as TeacherMood;
        if (['friendly', 'listening', 'hinting', 'praising', 'celebrating'].includes(nextMood)) {
          setMood(nextMood);
        }
        return { ok: true, mood: nextMood };
      }

      if (call.name === 'perform_gesture') {
        const g = String(call.arguments.gesture || 'handup') as TeacherGestureName;
        const allowed: TeacherGestureName[] = ['handup', 'thumbup', 'ok', 'index', 'side', 'namaste', 'shrug'];
        if (allowed.includes(g)) {
          teacher3DRef.current?.playGesture(g, 2.5);
        }
        return { ok: true, gesture: g };
      }

      if (call.name === 'play_word_pronunciation') {
        const reqWord = String(call.arguments.word || currentWordRef.current).trim();
        const tracker = trackersRef.current[reqWord] || trackersRef.current[currentWordRef.current];
        if (tracker?.entry) {
          teacher3DRef.current?.lookAtChild();
          await playStandardWholeWord(tracker.entry);
          return { ok: true, playedStandardAudio: true, word: tracker.entry.word };
        }
        return { ok: false, word: reqWord };
      }

      if (call.name === 'show_picture_hint') {
        setShowPicture(true);
        setMood('hinting');
        teacher3DRef.current?.lookAtCard();
        return { ok: true, pictureVisible: true, word: currentWordRef.current };
      }

      if (call.name === 'highlight_character') {
        const idx = typeof call.arguments.char_index === 'number' ? Math.round(call.arguments.char_index) : -1;
        setHighlightedChar(idx);
        if (idx >= 0) {
          setMood('hinting');
          teacher3DRef.current?.lookAtCard();
        }
        return { ok: true, charIndex: idx };
      }

      if (call.name === 'mark_word_result') {
        const rawWord = String(call.arguments.word || currentWordRef.current).trim();
        const result = call.arguments.result === 'mastered' ? 'mastered' : 'needs_practice';
        const note = typeof call.arguments.teacher_note === 'string' ? call.arguments.teacher_note.trim() : undefined;

        // Resolve target word (fallback to current word if model slightly varied punctuation)
        const targetWord = trackersRef.current[rawWord] ? rawWord : currentWordRef.current;
        const currentTracker = trackersRef.current[targetWord];

        if (currentTracker && selectedDeck) {
          const updated: WordTracker = {
            ...currentTracker,
            attempts: currentTracker.attempts + 1,
            state: result === 'mastered' ? 'mastered' : 'reviewing',
            neededHelp: currentTracker.neededHelp || result === 'needs_practice',
            note: note || currentTracker.note,
          };
          trackersRef.current = { ...trackersRef.current, [targetWord]: updated };
          setTrackers({ ...trackersRef.current });

          // Persist into Leitner memory + D1 practice logs
          recordPracticeAttempt({
            mode: 'zh_live_tutor',
            deckId: selectedDeck.id,
            deckTitle: selectedDeck.label,
            domain: 'chinese',
            itemKey: `zh:${targetWord}`,
            itemLabel: targetWord,
            meaning: currentTracker.entry.explain,
            correct: result === 'mastered',
          });
        }

        if (result === 'mastered') {
          playChimeGood();
          setMood('praising');
          teacher3DRef.current?.playGesture('thumbup', 2.6);
        } else {
          setMood('friendly');
          teacher3DRef.current?.lookAtChild();
        }

        // Advance rolling mastery queue
        const remainingQueue = queueRef.current.filter((w, i) => !(i === 0 && w === targetWord));
        let nextQueue = remainingQueue.filter((w) => w !== targetWord);

        if (result === 'needs_practice') {
          // Re-insert 2-3 cards later so the child genuinely retrieves it from memory!
          const insertPos = Math.min(nextQueue.length, 2);
          nextQueue = [...nextQueue.slice(0, insertPos), targetWord, ...nextQueue.slice(insertPos)];
        }

        queueRef.current = nextQueue;
        setQueue([...nextQueue]);

        const nextWord = nextQueue[0] || '';
        currentWordRef.current = nextWord;
        setCurrentWord(nextWord);
        setShowPicture(false);
        setHighlightedChar(-1);

        const allList = Object.values(trackersRef.current);
        const masteredCount = allList.filter((t) => t.state === 'mastered').length;
        const remainingCount = nextQueue.length;
        const nextTracker = nextWord ? trackersRef.current[nextWord] : undefined;

        return {
          ok: true,
          recordedWord: targetWord,
          recordedResult: result,
          masteredCount,
          totalWords: allList.length,
          remainingCount,
          nextWord: nextWord || null,
          nextWordExplain: nextTracker?.entry.explain || null,
          nextWordHasPicture: Boolean(nextTracker?.entry.picUrl || nextTracker?.entry.swatch),
          isReviewWord: Boolean(nextTracker && nextTracker.attempts > 0),
        };
      }

      if (call.name === 'finish_lesson') {
        const reason = String(call.arguments.reason || 'all_mastered');
        const summary = typeof call.arguments.summary === 'string' ? call.arguments.summary : '';
        setMood('celebrating');
        teacher3DRef.current?.playGesture('handup', 3.4);
        // Allow Miss Chan ~3.5s to finish her warm goodbye voice before closing WebRTC
        window.setTimeout(() => {
          void finishAndShowSummary(
            reason === 'all_mastered' ? '全組中文字過關喇！' : '今日上堂完滿結束！',
            summary || '小朋友今日好專心跟陳老師互動認字！'
          );
        }, 3600);
        return { ok: true, closingInSeconds: 3.5 };
      }

      return { ok: true };
    },
    [finishAndShowSummary, playStandardWholeWord, selectedDeck]
  );

  const startLiveLesson = async () => {
    if (!selectedDeck || activeWords.length === 0) return;
    playWoodTap();
    clearDemoTimers();
    setDemoRunning(false);
    setErrorMsg(null);

    // Unlock 3D teacher's Web Audio context right inside the user tap gesture (mandatory on iPad Safari)
    await teacher3DRef.current?.resumeAudio();
    const audioBridge = teacher3DRef.current?.getAudioBridge();

    // Initialize rolling mastery trackers for EVERY word in the selected topic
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
    setTrackers(initialTrackers);
    setQueue(initialQueue);
    setCurrentWord(initialQueue[0] || '');
    setHighlightedChar(-1);
    setShowPicture(false);
    setMood('friendly');
    setIsMuted(false);
    setKidCaption('');
    setTeacherCaption('正在接通陳老師課室，請稍候 2 秒…');
    setPhase('connecting');

    if (!audioElRef.current) {
      setErrorMsg('音訊播放器未就緒，請重新整理頁面。');
      setPhase('lobby');
      return;
    }

    const client = new LiveTeacherClient();
    clientRef.current = client;

    try {
      await client.start(
        {
          deckTitle: selectedDeck.label,
          words: activeWords.map((w) => ({
            word: w.word,
            explain: w.explain,
            hasPicture: Boolean(w.picUrl || w.swatch),
          })),
          voice,
          micDeviceId: selectedMicId,
          transportPreference: 'ws-relay',
          audioElement: audioElRef.current,
          externalAudioCtx: audioBridge?.audioCtx ?? null,
          externalSpeechTap: audioBridge?.speechTapNode ?? null,
        },
        {
          onConnected: (transport, micLabel) => {
            lastActivityRef.current = Date.now();
            idleNudgeSentRef.current = false;
            setActiveMicLabel(micLabel);
            setPhase('live');
            setTeacherCaption(
              transport === 'ws-relay'
                ? '陳老師已接通東京專線入課室喇！'
                : '陳老師入咗課室喇！'
            );
            // Refresh device labels now that mic permission is granted
            listAudioInputDevices().then((list) => {
              if (list.length > 0) setMicDevices(list);
            });
          },
          onTeacherSpeakingChange: (speaking) => {
            setIsSpeaking(speaking);
            if (speaking) {
              lastActivityRef.current = Date.now();
              idleNudgeSentRef.current = false;
            } else {
              setMood((prev) => (prev === 'praising' || prev === 'hinting' ? 'listening' : prev));
            }
          },
          onAudioLevels: ({ teacherLevel, micLevel: nextMic, chunksSent: sent }) => {
            setMouthLevel(teacherLevel);
            setMicLevel(nextMic);
            setChunksSent(sent);
            if (nextMic > 0.14) {
              lastActivityRef.current = Date.now();
              idleNudgeSentRef.current = false;
            }
          },
          onTranscript: (ev) => {
            lastActivityRef.current = Date.now();
            idleNudgeSentRef.current = false;
            if (ev.source === 'model') {
              setTeacherCaption(ev.text);
            } else {
              setKidCaption(ev.text);
            }
          },
          onToolCall: handleToolCall,
          onError: (msg) => {
            setErrorMsg(msg);
            setTeacherCaption('哎呀，啱啱連線遇少少問題，請睇下面提示再試一次！');
            void clientRef.current?.stop();
            clientRef.current = null;
            setPhase('lobby');
          },
          onEnded: () => {
            setPhase((prev) => (prev === 'live' ? 'summary' : prev));
          },
        }
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      const friendly = /Permission denied|NotAllowedError/i.test(msg)
        ? '請允許 Safari / 瀏覽器使用麥克風，咁陳老師先聽到小朋友讀字呀！'
        : msg;
      setErrorMsg(friendly);
      setTeacherCaption('哎呀，暫時未接通課室，睇下下面原因再按一次開始！');
      await client.stop();
      clientRef.current = null;
      setPhase('lobby');
    }
  };

  const toggleMute = () => {
    playWoodTap();
    const next = !isMuted;
    setIsMuted(next);
    clientRef.current?.setMuted(next);
  };

  const handleParentSkipNext = () => {
    if (!currentWord) return;
    playWoodTap();
    void clientRef.current?.sendSystemNote(
      `[家長操作] 家長撳咗「下一個字」，請溫柔講一句「好，我哋睇下一個字先」，並呼叫 mark_word_result("${currentWord}", "needs_practice") 切去下一張卡。`
    );
  };

  const handleParentEndEarly = async () => {
    playWoodTap();
    const masteredCount = Object.values(trackersRef.current).filter((t) => t.state === 'mastered').length;
    await finishAndShowSummary(
      masteredCount > 0 ? `今堂已掌握 ${masteredCount} 個詞語！` : '已結束今次試堂',
      '你可以睇返下面邊啲字已經認得、邊啲字需要下次再重溫。'
    );
  };

  const currentEntry = currentWord ? activeEntryMap.get(currentWord) : undefined;
  const currentTracker = currentWord ? trackers[currentWord] : undefined;
  const chars = currentWord ? Array.from(currentWord) : [];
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
      {/* Hidden WebRTC remote audio element (playsInline is required on iOS/iPad Safari) */}
      <audio ref={audioElRef} autoPlay playsInline style={{ display: 'none' }} />

      {/* TOP BAR */}
      <header className="live-topbar">
        <button
          className="wood-btn sm"
          onClick={async () => {
            playWoodTap();
            await clientRef.current?.stop();
            onExit();
          }}
        >
          ← 返回
        </button>

        <div className="live-topbar-center">
          <span className="live-stage-badge">AI 陳老師模式 · 廣東話免撳掣（全組 {activeWords.length} 字）</span>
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
                onClick={async () => {
                  playWoodTap();
                  await clientRef.current?.stop();
                  onSwitchToSelfStudy(selectedDeck.id);
                }}
              >
                切換學生自學 →
              </button>
            )
          )}
        </div>
      </header>

      {/* PERSISTENT INTERACTIVE 3D CLASSROOM STAGE (Lobby -> Connecting -> Live without reloading 3D rig!) */}
      {phase !== 'summary' && (
        <main className={`live-classroom-main phase-${phase}`}>
          {/* Full Topic Set Mastery Strip (shown during live class) */}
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
            {/* LEFT / TOP: Real Interactive 3D WebGL Miss Chan in Sunlit Montessori Classroom */}
            <aside className="live-teacher-3d-pane">
              <Teacher3DStage
                ref={teacher3DRef}
                mood={mood}
                mouthLevel={mouthLevel}
                micLevel={phase === 'live' && !isMuted ? micLevel : 0}
                isSpeaking={isSpeaking}
                caption={
                  phase === 'connecting'
                    ? '正在接通東京廣東話專線，陳老師即刻入課室…'
                    : demoRunning
                      ? teacherCaption
                      : teacherCaption || '陳老師聽緊你讀呀！'
                }
              />
              {phase === 'live' && kidCaption && (
                <div className="live-kid-heard">
                  <span>小朋友：</span>
                  {kidCaption}
                </div>
              )}
              {phase !== 'live' && errorMsg && (
                <div className="live-alert-box err" role="alert" style={{ width: '100%', textAlign: 'left' }}>
                  {errorMsg}
                </div>
              )}
            </aside>

            {/* RIGHT / BOTTOM: Setup Panel (lobby/connecting) OR Giant Montessori Word Card (live) */}
            {phase !== 'live' ? (
              <section className="live-lobby-setup-card">
                <div className="live-setup-kicker">
                  {selectedDeck?.badge || '中文認讀'} · 全組 {activeWords.length} 個詞語一次讀晒
                </div>
                <h2>{selectedDeck?.label || '跟陳老師上堂'}</h2>
                <p className="live-setup-sub">
                  撳一次開始就全程免撳掣！3D 互動陳老師會望住你、揮手打招呼、聽你讀字點頭，唔識會指去字卡開圖片並用標準香港粵音帶讀。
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
                    <span>老師聲線（粵語）</span>
                    <select
                      className="wood-input"
                      value={voice}
                      onChange={(e) => {
                        const nextV = e.target.value;
                        setVoice(nextV);
                        if (keyConfigured) {
                          void saveLiveConfig({ voice: nextV });
                        }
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

                {errorMsg && (
                  <div className="live-alert-box err" role="alert">
                    {errorMsg}
                  </div>
                )}

                {keyChecking ? (
                  <div className="live-key-box">正在檢查 Gemini Live 連線設定…</div>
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
                        ? '正在叫陳老師入課室…'
                        : `開始跟陳老師上堂（${activeWords.length} 字免撳掣）`}
                    </button>
                    <span className="live-ready-hint">
                      3D 實時互動課室 + 東京粵語專線已就緒 · 輕點陳老師可以互動打招呼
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
                            void playStandardWholeWord(currentEntry);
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
                              if (next) teacher3DRef.current?.lookAtCard();
                            }}
                          >
                            <PictureFrameIcon size={16} />
                            {showPicture ? '收起圖片' : '睇圖片解釋'}
                          </button>
                        )}
                      </div>
                    </div>

                    {/* Unified Whole-Word Montessori Display (strictly whole-word HK Cantonese pronunciation) */}
                    <button
                      type="button"
                      className={`live-whole-word-btn${highlightedChar >= 0 ? ' highlighted' : ''}`}
                      onClick={() => {
                        playWoodTap();
                        void playStandardWholeWord(currentEntry);
                      }}
                      title="點一下由陳老師用標準香港廣東話讀出成個詞語"
                    >
                      <span className="live-whole-word-text">
                        {chars.map((ch, idx) => (
                          <span
                            key={`${currentWord}-${idx}`}
                            className={highlightedChar === idx ? 'live-char-accent' : undefined}
                          >
                            {ch}
                          </span>
                        ))}
                      </span>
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
                    <div className="live-prompt-tag">全部詞語完成！聽埋陳老師總結呀…</div>
                  </div>
                )}
              </section>
            )}
          </div>

          {/* Minimal Bottom Live Mic Meter + Parent Controls (shown during live class) */}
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
                    {micLevel > 0.12
                      ? '聽到你把聲 ✓'
                      : chunksSent > 5
                        ? '收音連線正常'
                        : '準備收音…'}
                  </span>
                )}
              </div>
              <div className="live-parent-actions">
                <button className="wood-btn sm" onClick={handleParentSkipNext}>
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

      {/* PHASE 3: END-OF-LESSON PARENT SUMMARY */}
      {phase === 'summary' && (
        <main className="live-summary-wrap">
          <div className="live-summary-card">
            <AnimatedTeacherAvatar
              mood="celebrating"
              mouthLevel={0}
              micLevel={0}
              isSpeaking={false}
              isListening={false}
              isConnected={false}
              compact
              statusLabel="做得好叻！"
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
