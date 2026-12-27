import React, { useEffect, useMemo, useRef, useState } from 'react';
import type { CambridgeWord, P1SpeakingPrompt } from '../types';
import {
  playChimeGood,
  playGentleRetry,
  playLetterSound,
  playRandomPraise,
  playSoftThud,
  playVoiceKey,
  playWoodTap,
  preloadAudioKeys,
} from '../lib/audio';
import {
  awardRoundStamp,
  loadMemoryMap,
  pickAdaptiveItems,
  recordPracticeAttempt,
} from '../lib/storage';
import { FocusStage } from './FocusStage';
import { SpeakerIcon } from './MontessoriIcons';

interface CambridgeStageProps {
  deckId: string;
  deckTitle: string;
  words: CambridgeWord[];
  mode: 'memory' | 'listen' | 'spell';
  roundSize: number;
  showBreathingBreak?: boolean;
  onRoundFinished?: () => void;
  onExit: () => void;
}

export const CambridgeStage: React.FC<CambridgeStageProps> = ({
  deckId,
  deckTitle,
  words,
  mode,
  roundSize,
  showBreathingBreak = false,
  onRoundFinished,
  onExit,
}) => {
  const [seed, setSeed] = useState(0);
  const eligible = useMemo(
    () => (mode === 'spell' ? words.filter((w) => w.spellable) : words),
    [words, mode]
  );

  const [queue, setQueue] = useState<CambridgeWord[]>(() =>
    pickAdaptiveItems(eligible, (w) => `en:${w.word.toLowerCase()}`, roundSize, true)
  );
  const [index, setIndex] = useState(0);
  const [completed, setCompleted] = useState(0);
  const [done, setDone] = useState(false);
  const [showZh, setShowZh] = useState(true);
  const [speaking, setSpeaking] = useState(false);
  const [heardOnce, setHeardOnce] = useState(false);
  const [picked, setPicked] = useState<string | null>(null);
  const [wrongPicks, setWrongPicks] = useState<string[]>([]);
  const [whisper, setWhisper] = useState<{ text: string; tone?: 'good' | 'retry' }>({
    text: '聽一聽英式發音，跟住讀一次！',
  });

  // Letter tile spelling state
  const [tiles, setTiles] = useState<{ ch: string; id: number; used: boolean }[]>([]);
  const [typed, setTyped] = useState<{ ch: string; tileId: number }[]>([]);

  const totalBeads = Math.min(roundSize, eligible.length || 1);
  const word = queue[index];

  const choices = useMemo(() => {
    if (!word || mode !== 'listen') return [];
    const distractors = words
      .filter((w) => w.word !== word.word)
      .sort(() => Math.random() - 0.5)
      .slice(0, 3);
    return [word, ...distractors].sort(() => Math.random() - 0.5);
  }, [word, words, mode]);

  useEffect(() => {
    const nextQ = pickAdaptiveItems(eligible, (w) => `en:${w.word.toLowerCase()}`, roundSize, true);
    setQueue(nextQ);
    setIndex(0);
    setCompleted(0);
    setDone(false);
    preloadAudioKeys(nextQ.flatMap((w) => [w.audioKey, w.zhAudioKey, w.exampleAudioKey]));
  }, [seed, eligible, roundSize]);

  useEffect(() => {
    if (!word || done) return;
    setPicked(null);
    setWrongPicks([]);
    setHeardOnce(mode !== 'listen');
    setTyped([]);

    if (mode === 'spell') {
      const letters = word.word.toLowerCase().split('');
      const shuffled = letters
        .map((ch, i) => ({ ch, id: i, used: false }))
        .sort(() => Math.random() - 0.5);
      setTiles(shuffled);
      setWhisper({ text: `跟住圖案同發音，用木字母積木拼出「${word.meaningZh}」！` });
    } else if (mode === 'listen') {
      setWhisper({ text: '先細心聽英國老師讀音，再拍出正確木牌！' });
    } else {
      setWhisper({ text: '聽英式發音，記住佢嘅樣同意思！' });
    }

    const t = setTimeout(() => {
      setSpeaking(true);
      playVoiceKey(word.audioKey, { text: word.word, lang: 'en' }, () => {
        setSpeaking(false);
        setHeardOnce(true);
      });
    }, 220);
    return () => clearTimeout(t);
  }, [index, word, mode, done]);

  const memBox = word ? loadMemoryMap()[`en:${word.word.toLowerCase()}`]?.box ?? 1 : 1;

  const speakEn = () => {
    if (!word) return;
    playWoodTap();
    setSpeaking(true);
    playVoiceKey(word.audioKey, { text: word.word, lang: 'en' }, () => {
      setSpeaking(false);
      setHeardOnce(true);
    });
  };

  const advance = (remembered: boolean, requeue = false) => {
    if (!word) return;
    recordPracticeAttempt({
      mode: `cambridge_${mode}`,
      deckId,
      deckTitle,
      domain: 'cambridge',
      itemKey: `en:${word.word.toLowerCase()}`,
      itemLabel: word.word,
      meaning: word.meaningZh,
      correct: remembered,
    });

    let nextQ = queue;
    if (requeue && queue.length < totalBeads + 2) {
      nextQ = [...queue, word];
      setQueue(nextQ);
    }

    const nextDone = remembered ? Math.min(totalBeads, completed + 1) : completed;
    setCompleted(nextDone);
    if (index + 1 >= nextQ.length || nextDone >= totalBeads) {
      setCompleted(totalBeads);
      setDone(true);
      awardRoundStamp('cambridge', deckTitle, '📘');
      onRoundFinished?.();
    } else {
      setIndex(index + 1);
    }
  };

  const handleListenPick = (w: CambridgeWord) => {
    if (!word || picked) return;
    if (w.word === word.word) {
      setPicked(w.word);
      playChimeGood();
      setWhisper({ text: `Well done! ${w.word} (${w.meaningZh})`, tone: 'good' });
      playRandomPraise('en');
      setTimeout(() => advance(wrongPicks.length === 0, wrongPicks.length > 0), 950);
    } else {
      playSoftThud();
      setWrongPicks((prev) => [...prev, w.word]);
      setWhisper({ text: '再聽一次英式讀音，睇下邊個圖案啱？', tone: 'retry' });
      playGentleRetry('en').then(() => {
        setTimeout(() => playVoiceKey(word.audioKey, { text: word.word, lang: 'en' }), 240);
      });
    }
  };

  const handleTapTile = (tileId: number) => {
    if (!word) return;
    const tile = tiles.find((t) => t.id === tileId);
    if (!tile || tile.used) return;

    const targetLetters = word.word.toLowerCase().split('');
    const nextPos = typed.length;
    if (tile.ch === targetLetters[nextPos]) {
      playWoodTap();
      playLetterSound(tile.ch);
      const nextTyped = [...typed, { ch: tile.ch, tileId: tile.id }];
      setTyped(nextTyped);
      setTiles((prev) => prev.map((t) => (t.id === tileId ? { ...t, used: true } : t)));
      if (nextTyped.length === targetLetters.length) {
        playChimeGood();
        setWhisper({ text: `拼啱咗！${word.word} (${word.meaningZh})`, tone: 'good' });
        setTimeout(() => {
          playVoiceKey(word.audioKey, { text: word.word, lang: 'en' });
        }, 280);
        setTimeout(() => advance(true, false), 1150);
      }
    } else {
      playSoftThud();
      setWhisper({
        text: `提示：下一個字母係「${targetLetters[nextPos]}」，再試試！`,
        tone: 'retry',
      });
    }
  };

  return (
    <FocusStage
      title={deckTitle}
      accent="var(--wood-en)"
      accentLip="var(--wood-en-lip)"
      accentSoft="var(--wood-en-soft)"
      totalBeads={totalBeads}
      completedBeads={completed}
      done={done}
      stampIcon="📘"
      summaryText={`完成 Cambridge ${deckTitle} 記憶訓練！未記熟嘅字會自動留喺第 1 格下次重溫。`}
      showBreathingBreak={showBreathingBreak}
      onExit={onExit}
      onPlayAgain={() => setSeed((s) => s + 1)}
    >
      {word && mode === 'memory' && (
        <>
          <div className="stage-prompt-row">
            <span className="wood-chip" style={{ background: 'var(--wood-en-soft)', color: 'var(--wood-en-lip)' }}>
              📦 記憶盒第 {memBox} 格 {memBox === 3 ? '（已牢記）' : memBox === 2 ? '（記得少少）' : '（重點重溫）'}
            </span>
            <button
              className="wood-btn sm"
              onClick={() => {
                playWoodTap();
                setShowZh((v) => !v);
              }}
            >
              {showZh ? '🙈 收起中文提示' : '👀 顯示中文意思'}
            </button>
          </div>

          <div className="hero-word-card" onClick={speakEn} role="button" tabIndex={0}>
            <div className="hero-icon-big">{word.icon}</div>
            <div className="hero-word-en">{word.word}</div>
            {showZh && (
              <div style={{ fontSize: '1.25rem', fontWeight: 800, color: 'var(--wood-en)' }}>
                {word.meaningZh}
              </div>
            )}
            <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', justifyContent: 'center' }}>
              <button
                className={`speaker-btn${speaking ? ' speaking' : ''}`}
                onClick={(e) => {
                  e.stopPropagation();
                  speakEn();
                }}
              >
                <SpeakerIcon /> 英式讀音
              </button>
              <button
                className="wood-btn soft sm"
                onClick={(e) => {
                  e.stopPropagation();
                  playWoodTap();
                  playVoiceKey(word.exampleAudioKey, { text: word.exampleEn, lang: 'en' });
                }}
              >
                💬 聽例句
              </button>
              <button
                className="wood-btn sm"
                onClick={(e) => {
                  e.stopPropagation();
                  playWoodTap();
                  playVoiceKey(word.zhAudioKey, { text: word.meaningZh, lang: 'yue' });
                }}
              >
                粵 聽意思
              </button>
            </div>
            <p className="font-en" style={{ margin: '4px 0 0', fontSize: '0.95rem', color: 'var(--ink-secondary)' }}>
              {word.exampleEn}
            </p>
          </div>

          <div className="stage-actions">
            <button
              className="wood-btn lg"
              onClick={() => {
                playWoodTap();
                advance(false, true);
              }}
            >
              🔄 未記熟（留箱 1）
            </button>
            <button
              className="wood-btn primary lg"
              onClick={() => {
                playChimeGood();
                playRandomPraise('en');
                setTimeout(() => advance(true, false), 550);
              }}
            >
              🌟 我記住喇！
            </button>
          </div>
        </>
      )}

      {word && mode === 'listen' && (
        <>
          <div className="stage-prompt-row">
            <button className={`speaker-btn${speaking ? ' speaking' : ''}`} onClick={speakEn}>
              <SpeakerIcon /> Listen Again 聽英式讀音
            </button>
          </div>

          <div className={`whisper-bar${whisper.tone ? ` ${whisper.tone}` : ''}`}>{whisper.text}</div>

          <div className="choice-grid">
            {choices.map((opt) => {
              const isCorrect = picked === opt.word;
              const isWrong = wrongPicks.includes(opt.word);
              const isHint = wrongPicks.length >= 2 && opt.word === word.word && !isCorrect;
              return (
                <button
                  key={opt.id}
                  disabled={!heardOnce || Boolean(picked)}
                  className={`choice-tile${!heardOnce ? ' locked' : ''}${isCorrect ? ' correct' : ''}${
                    isWrong ? ' retry' : ''
                  }${isHint ? ' hint-glow' : ''}`}
                  onClick={() => handleListenPick(opt)}
                >
                  <span style={{ fontSize: '2.2rem', lineHeight: 1 }}>{opt.icon}</span>
                  <span className="font-en">{opt.word}</span>
                </button>
              );
            })}
          </div>
        </>
      )}

      {word && mode === 'spell' && (
        <>
          <div className="stage-prompt-row">
            <span style={{ fontSize: '2.6rem' }}>{word.icon}</span>
            <div style={{ textAlign: 'left' }}>
              <div style={{ fontSize: '1.25rem', fontWeight: 900 }}>{word.meaningZh}</div>
              <button className="wood-btn soft sm" style={{ marginTop: 4 }} onClick={speakEn}>
                <SpeakerIcon size={18} /> 聽英式發音
              </button>
            </div>
          </div>

          <div className={`whisper-bar${whisper.tone ? ` ${whisper.tone}` : ''}`}>{whisper.text}</div>

          <div className="spell-slots">
            {word.word
              .toLowerCase()
              .split('')
              .map((ch, idx) => (
                <div key={idx} className={`spell-slot${typed[idx] ? ' filled' : ''}`}>
                  {typed[idx]?.ch ?? (idx === 0 && typed.length === 0 ? <span style={{ opacity: 0.25 }}>{ch}</span> : '')}
                </div>
              ))}
          </div>

          <div className="letter-bank">
            {tiles.map((t) => (
              <button
                key={t.id}
                disabled={t.used}
                className="letter-tile"
                onClick={() => handleTapTile(t.id)}
              >
                {t.ch}
              </button>
            ))}
          </div>
        </>
      )}
    </FocusStage>
  );
};

/* ================================================================
   P1 Interview Speaking Warmup Stage (with real iPad Mic Playback!)
   ================================================================ */
interface SpeakingStageProps {
  title: string;
  prompts: P1SpeakingPrompt[];
  onRoundFinished?: () => void;
  onExit: () => void;
}

export const SpeakingStage: React.FC<SpeakingStageProps> = ({
  title,
  prompts,
  onRoundFinished,
  onExit,
}) => {
  const roundPrompts = useMemo(() => prompts.slice(0, Math.min(5, prompts.length)), [prompts]);
  const [index, setIndex] = useState(0);
  const [completed, setCompleted] = useState(0);
  const [done, setDone] = useState(false);
  const [showSample, setShowSample] = useState(false);
  const [recording, setRecording] = useState(false);
  const [recUrl, setRecUrl] = useState<string | null>(null);
  const mediaRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);

  const item = roundPrompts[index];

  useEffect(() => {
    if (!item || done) return;
    setShowSample(false);
    setRecUrl(null);
    const t = setTimeout(() => {
      playVoiceKey(item.questionAudioKey, { text: item.questionEn, lang: 'en' });
    }, 250);
    return () => clearTimeout(t);
  }, [index, item, done]);

  const toggleRecord = async () => {
    if (recording && mediaRef.current) {
      mediaRef.current.stop();
      setRecording(false);
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mr = new MediaRecorder(stream);
      chunksRef.current = [];
      mr.ondataavailable = (ev) => {
        if (ev.data.size > 0) chunksRef.current.push(ev.data);
      };
      mr.onstop = () => {
        const blob = new Blob(chunksRef.current, { type: 'audio/webm' });
        setRecUrl(URL.createObjectURL(blob));
        stream.getTracks().forEach((tr) => tr.stop());
      };
      mediaRef.current = mr;
      mr.start();
      setRecording(true);
    } catch {
      // Mic permission unavailable — parent can still score verbally
    }
  };

  const nextPrompt = (great: boolean) => {
    if (!item) return;
    recordPracticeAttempt({
      mode: 'p1_speaking',
      deckId: 'p1-speaking',
      deckTitle: title,
      domain: 'english',
      itemKey: `speak:${item.id}`,
      itemLabel: item.topicZh,
      meaning: item.questionEn,
      correct: great,
    });
    if (great) {
      playChimeGood();
      playRandomPraise('en');
    } else {
      playWoodTap();
    }
    const nextC = completed + 1;
    setCompleted(nextC);
    setTimeout(() => {
      if (index + 1 >= roundPrompts.length) {
        setDone(true);
        awardRoundStamp('speaking', title, '🎤');
        onRoundFinished?.();
      } else {
        setIndex(index + 1);
      }
    }, 600);
  };

  return (
    <FocusStage
      title={title}
      accent="var(--wood-p1)"
      accentLip="var(--wood-p1-lip)"
      accentSoft="var(--wood-p1-soft)"
      totalBeads={roundPrompts.length}
      completedBeads={completed}
      done={done}
      stampIcon="🎤"
      summaryText="升小一英文面試口語熱身完成！越講越有自信！"
      onExit={onExit}
      onPlayAgain={() => {
        setIndex(0);
        setCompleted(0);
        setDone(false);
      }}
    >
      {item && (
        <>
          <div className="hero-word-card" style={{ width: 'min(100%, 620px)' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <span style={{ fontSize: '2.4rem' }}>{item.icon}</span>
              <span className="wood-chip" style={{ background: 'var(--wood-p1-soft)', color: 'var(--wood-p1-lip)' }}>
                升小一面試主題 · {item.topicZh}
              </span>
            </div>
            <div
              className="font-en"
              style={{ fontSize: 'clamp(1.35rem, 3.2vh, 1.95rem)', fontWeight: 700, lineHeight: 1.3 }}
            >
              {item.questionEn}
            </div>
            <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', justifyContent: 'center' }}>
              <button
                className="speaker-btn"
                onClick={() => playVoiceKey(item.questionAudioKey, { text: item.questionEn, lang: 'en' })}
              >
                <SpeakerIcon /> 聽問題
              </button>
              <button
                className="wood-btn soft sm"
                onClick={() => {
                  playWoodTap();
                  setShowSample((v) => !v);
                  if (!showSample) playVoiceKey(item.sampleAudioKey, { text: item.sampleEn, lang: 'en' });
                }}
              >
                💬 {showSample ? '收起參考句' : '聽參考答法'}
              </button>
              <button
                className={`wood-btn sm${recording ? ' primary' : ''}`}
                onClick={toggleRecord}
              >
                {recording ? '⏹ 停止錄音' : '🎙️ 錄低自己把聲'}
              </button>
              {recUrl && (
                <button
                  className="wood-btn sm"
                  onClick={() => {
                    new Audio(recUrl).play().catch(() => {});
                  }}
                >
                  ▶️ 聽返自己講
                </button>
              )}
            </div>
            {showSample && (
              <p className="font-en" style={{ margin: '6px 0 0', fontWeight: 700, color: 'var(--wood-p1)' }}>
                “{item.sampleEn}”
              </p>
            )}
            <p style={{ margin: 0, fontSize: '0.88rem', color: 'var(--ink-secondary)' }}>
              💡 家長貼士：{item.tipZh}
            </p>
          </div>

          <div className="stage-actions">
            <button className="wood-btn lg" onClick={() => nextPrompt(false)}>
              🔄 提一提講到
            </button>
            <button className="wood-btn primary lg" onClick={() => nextPrompt(true)}>
              🌟 自己大聲講到！
            </button>
          </div>
        </>
      )}
    </FocusStage>
  );
};
