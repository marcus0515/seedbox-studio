import React, { useEffect, useMemo, useRef, useState } from 'react';
import cambridgeRaw from '../data/cambridge.json';
import type { CambridgeWord, P1SpeakingPrompt, PhonicsChunk } from '../types';
import {
  playChimeGood,
  playGentleRetry,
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

const phonemeAudio = (cambridgeRaw as unknown as { phonemeAudio?: Record<string, string> }).phonemeAudio ?? {};

function playChunkSound(chunk: PhonicsChunk) {
  if (chunk.k === 'magic_e') {
    playWoodTap();
    return;
  }
  const soundId = (chunk.sound || chunk.t).toLowerCase();
  const key = phonemeAudio[soundId];
  playVoiceKey(key, { text: soundId, lang: 'en' });
}

interface PhonicsWordBarProps {
  word: CambridgeWord;
  blended: boolean;
  activeIdx: number | null;
  colorPhonics: boolean;
  onTapChunk: (chunk: PhonicsChunk, idx: number) => void;
}

const PhonicsWordBar: React.FC<PhonicsWordBarProps> = ({
  word,
  blended,
  activeIdx,
  colorPhonics,
  onTapChunk,
}) => {
  const hasMagicE = word.chunks.some((c) => c.k === 'magic_e');

  return (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 6 }}>
      <div className={`phonics-row${blended ? ' blended' : ''}`}>
        {word.chunks.map((c, idx) => {
          if (c.k === 'space') {
            return <span key={idx} className="phonics-space-gap" />;
          }
          if (c.k === 'punct') {
            return (
              <span key={idx} className="font-en" style={{ fontSize: '2rem', fontWeight: 700, padding: '0 2px' }}>
                {c.t}
              </span>
            );
          }
          const kindClass = colorPhonics ? `k-${c.k}` : '';
          return (
            <button
              key={idx}
              type="button"
              className={`phonics-tile ${kindClass}${activeIdx === idx ? ' active-sound' : ''}`}
              onClick={(e) => {
                e.stopPropagation();
                onTapChunk(c, idx);
              }}
              aria-label={`發音拆解 ${c.t}`}
            >
              {colorPhonics && c.k === 'magic_e' && <span className="phonics-tile-tag">不發音</span>}
              {colorPhonics && c.k === 'magic_v' && <span className="phonics-tile-tag">長音</span>}
              {c.t}
            </button>
          );
        })}
      </div>

      {colorPhonics && (
        <div className="phonics-legend">
          <span>
            <i className="legend-dot" style={{ background: '#a83c28' }} /> 子音
          </span>
          <span>
            <i className="legend-dot" style={{ background: '#1f4f7a' }} /> 元音
          </span>
          <span>
            <i className="legend-dot" style={{ background: '#b87618' }} /> 組合子音
          </span>
          <span>
            <i className="legend-dot" style={{ background: '#1e593c' }} /> 元音組合
          </span>
          {hasMagicE && (
            <span>
              <i className="legend-dot" style={{ border: '1.5px dashed #6b7c8c' }} /> Magic-e
            </span>
          )}
        </div>
      )}
    </div>
  );
};

interface CambridgeStageProps {
  deckId: string;
  deckTitle: string;
  words: CambridgeWord[];
  mode: 'memory' | 'listen' | 'spell';
  roundSize: number;
  defaultHideHints?: boolean;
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
  defaultHideHints = false,
  showBreathingBreak = false,
  onRoundFinished,
  onExit,
}) => {
  const [seed, setSeed] = useState(0);
  const eligible = useMemo(() => {
    if (mode !== 'spell') return words;
    const filtered = words.filter((w) => w.spellable && w.chunks.filter((c) => c.k !== 'space' && c.k !== 'punct').length <= 6);
    return filtered.length > 0 ? filtered : words.filter((w) => w.spellable);
  }, [words, mode]);

  const [queue, setQueue] = useState<CambridgeWord[]>(() =>
    pickAdaptiveItems(eligible, (w) => `en:${w.word.toLowerCase()}`, roundSize, true)
  );
  const [index, setIndex] = useState(0);
  const [completed, setCompleted] = useState(0);
  const [done, setDone] = useState(false);

  // User requested: ability to hide ALL pictures & Chinese hints for genuine reading memory!
  const [pureReading, setPureReading] = useState(defaultHideHints);
  const [colorPhonics, setColorPhonics] = useState(true);
  const [blended, setBlended] = useState(false);
  const [activeChunkIdx, setActiveChunkIdx] = useState<number | null>(null);

  const [speaking, setSpeaking] = useState(false);
  const [heardOnce, setHeardOnce] = useState(false);
  const [picked, setPicked] = useState<string | null>(null);
  const [wrongPicks, setWrongPicks] = useState<string[]>([]);
  const [whisper, setWhisper] = useState<{ text: string; tone?: 'good' | 'retry' }>({
    text: '逐塊撳木牌聽拆音，再合埋讀一次！',
  });

  // Phonics-chunk spelling builder state (builds using REAL phonics chunks like [sh][ee][p]!)
  const [spellTiles, setSpellTiles] = useState<{ chunk: PhonicsChunk; id: number; used: boolean }[]>([]);
  const [typedChunks, setTypedChunks] = useState<{ chunk: PhonicsChunk; tileId: number }[]>([]);

  const totalBeads = Math.min(roundSize, eligible.length || 1);
  const word = queue[index];

  const spellTargetChunks = useMemo(
    () => (word ? word.chunks.filter((c) => c.k !== 'space' && c.k !== 'punct') : []),
    [word]
  );

  const choices = useMemo(() => {
    if (!word || mode !== 'listen') return [];
    // Smart distractors: prefer words of similar length/starting letter when available
    const others = words.filter((w) => w.word !== word.word);
    const sameStart = others.filter((w) => w.word[0].toLowerCase() === word.word[0].toLowerCase());
    const pool = [...sameStart.sort(() => Math.random() - 0.5).slice(0, 1), ...others.sort(() => Math.random() - 0.5)];
    const unique: CambridgeWord[] = [];
    for (const o of pool) {
      if (!unique.some((u) => u.word === o.word)) unique.push(o);
      if (unique.length === 3) break;
    }
    return [word, ...unique].sort(() => Math.random() - 0.5);
  }, [word, words, mode]);

  useEffect(() => {
    const nextQ = pickAdaptiveItems(eligible, (w) => `en:${w.word.toLowerCase()}`, roundSize, true);
    setQueue(nextQ);
    setIndex(0);
    setCompleted(0);
    setDone(false);
    preloadAudioKeys(nextQ.flatMap((w) => [w.audioKey, w.zhAudioKey]));
  }, [seed, eligible, roundSize]);

  useEffect(() => {
    if (!word || done) return;
    setPicked(null);
    setWrongPicks([]);
    setHeardOnce(mode !== 'listen');
    setBlended(false);
    setActiveChunkIdx(null);
    setTypedChunks([]);

    if (mode === 'spell') {
      const target = word.chunks.filter((c) => c.k !== 'space' && c.k !== 'punct');
      const shuffled = target
        .map((chunk, i) => ({ chunk, id: i, used: false }))
        .sort(() => Math.random() - 0.5);
      setSpellTiles(shuffled);
      setWhisper({ text: '聽一聽發音，用拆音木塊由左至右拼出整個生字！' });
    } else if (mode === 'listen') {
      setWhisper({ text: '先細心聽英國老師讀音，再拍出正確英文木牌！' });
    } else {
      setWhisper({ text: '點每一塊拆音木牌聽發音，再撳「合埋讀」記憶字形！' });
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

  // Animated left-to-right phonics blend sweep + full word playback
  const handleBlendPlay = () => {
    if (!word) return;
    setBlended(false);
    const playableIndices = word.chunks
      .map((c, idx) => ({ c, idx }))
      .filter((x) => x.c.k !== 'space' && x.c.k !== 'punct' && x.c.k !== 'magic_e');

    let step = 0;
    const playNext = () => {
      if (step < playableIndices.length) {
        const cur = playableIndices[step];
        setActiveChunkIdx(cur.idx);
        playChunkSound(cur.c);
        step++;
        setTimeout(playNext, 340);
      } else {
        setActiveChunkIdx(null);
        setBlended(true);
        setTimeout(() => {
          setSpeaking(true);
          playVoiceKey(word.audioKey, { text: word.word, lang: 'en' }, () => setSpeaking(false));
        }, 180);
      }
    };
    playNext();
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
      awardRoundStamp('cambridge', deckTitle, '英');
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
      setWhisper({ text: `答啱喇！${w.word}（${w.meaningZh}）`, tone: 'good' });
      playRandomPraise('en');
      setTimeout(() => advance(wrongPicks.length === 0, wrongPicks.length > 0), 950);
    } else {
      playSoftThud();
      setWrongPicks((prev) => [...prev, w.word]);
      setWhisper({ text: '再聽多次拆音同全字讀音，睇清楚開頭同尾音！', tone: 'retry' });
      playGentleRetry('en').then(() => {
        setTimeout(() => playVoiceKey(word.audioKey, { text: word.word, lang: 'en' }), 240);
      });
    }
  };

  const handleTapSpellChunk = (tileId: number) => {
    if (!word) return;
    const tile = spellTiles.find((t) => t.id === tileId);
    if (!tile || tile.used) return;
    const nextPos = typedChunks.length;
    const expected = spellTargetChunks[nextPos];
    if (!expected) return;

    if (tile.chunk.t === expected.t) {
      playWoodTap();
      playChunkSound(tile.chunk);
      const nextTyped = [...typedChunks, { chunk: tile.chunk, tileId: tile.id }];
      setTypedChunks(nextTyped);
      setSpellTiles((prev) => prev.map((t) => (t.id === tileId ? { ...t, used: true } : t)));
      if (nextTyped.length === spellTargetChunks.length) {
        playChimeGood();
        setWhisper({ text: `拼啱咗！${word.word}（${word.meaningZh}）`, tone: 'good' });
        setTimeout(() => playVoiceKey(word.audioKey, { text: word.word, lang: 'en' }), 280);
        setTimeout(() => advance(true, false), 1150);
      }
    } else {
      playSoftThud();
      setWhisper({
        text: `提示：下一塊發音積木係「${expected.t}」，再試試！`,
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
      stampIcon="英"
      summaryText={`完成 Cambridge ${deckTitle} 拆音記憶訓練！未記熟嘅字會留喺第 1 格下次重溫。`}
      showBreathingBreak={showBreathingBreak}
      onExit={onExit}
      onPlayAgain={() => setSeed((s) => s + 1)}
    >
      {word && mode === 'memory' && (
        <>
          <div className="stage-prompt-row">
            <span className="wood-chip" style={{ background: 'var(--wood-en-soft)', color: 'var(--wood-en-lip)' }}>
              記憶盒第 {memBox} 格 · {word.level === 'starters' ? 'Starters' : 'Movers'}
            </span>
            <button
              className={`wood-btn sm${pureReading ? ' primary' : ''}`}
              onClick={() => {
                playWoodTap();
                setPureReading((v) => !v);
              }}
            >
              {pureReading ? '純文字模式（已收起圖與中文）' : '收起圖片與中文'}
            </button>
            <button
              className={`wood-btn sm${colorPhonics ? ' soft' : ''}`}
              onClick={() => {
                playWoodTap();
                setColorPhonics((v) => !v);
              }}
            >
              {colorPhonics ? '拆音分色：開' : '拆音分色：關'}
            </button>
          </div>

          <div className="phonics-stage-card">
            {/* Show genuine matching drawn picture ONLY when pureReading is OFF AND word has a real drawn illustration */}
            {!pureReading && word.photo && (
              <img
                src={word.photo}
                alt={word.word}
                style={{
                  width: 'clamp(76px, 13vh, 112px)',
                  height: 'clamp(76px, 13vh, 112px)',
                  objectFit: 'contain',
                  background: '#fff',
                  borderRadius: 14,
                  padding: 6,
                  border: '1.5px solid var(--card-edge)',
                }}
              />
            )}

            <PhonicsWordBar
              word={word}
              blended={blended}
              activeIdx={activeChunkIdx}
              colorPhonics={colorPhonics}
              onTapChunk={(c, idx) => {
                setBlended(false);
                setActiveChunkIdx(idx);
                playChunkSound(c);
                setTimeout(() => setActiveChunkIdx((cur) => (cur === idx ? null : cur)), 380);
              }}
            />

            {!pureReading && (
              <div style={{ fontSize: '1.2rem', fontWeight: 800, color: 'var(--wood-en)' }}>
                {word.meaningZh}
              </div>
            )}

            <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', justifyContent: 'center' }}>
              <button className={`speaker-btn${speaking ? ' speaking' : ''}`} onClick={speakEn}>
                <SpeakerIcon /> 英式讀音
              </button>
              <button className="wood-btn soft sm" onClick={handleBlendPlay}>
                逐音拆讀 → 合埋讀
              </button>
              {!pureReading && (
                <button
                  className="wood-btn sm"
                  onClick={() => {
                    playWoodTap();
                    playVoiceKey(word.zhAudioKey, { text: word.meaningZh, lang: 'yue' });
                  }}
                >
                  聽廣東話意思
                </button>
              )}
            </div>
          </div>

          <div className="stage-actions">
            <button
              className="wood-btn lg"
              onClick={() => {
                playWoodTap();
                advance(false, true);
              }}
            >
              未記熟（留第 1 格）
            </button>
            <button
              className="wood-btn primary lg"
              onClick={() => {
                playChimeGood();
                playRandomPraise('en');
                setTimeout(() => advance(true, false), 550);
              }}
            >
              記住咗，下一字
            </button>
          </div>
        </>
      )}

      {word && mode === 'listen' && (
        <>
          <div className="stage-prompt-row">
            <button className={`speaker-btn${speaking ? ' speaking' : ''}`} onClick={speakEn}>
              <SpeakerIcon /> 再聽英式讀音
            </button>
            <button
              className={`wood-btn sm${colorPhonics ? ' soft' : ''}`}
              onClick={() => {
                playWoodTap();
                setColorPhonics((v) => !v);
              }}
            >
              {colorPhonics ? '顯示拆音分色' : '純黑字體'}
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
                  <span className="font-en" style={{ display: 'inline-flex', gap: colorPhonics ? 3 : 0, flexWrap: 'wrap', justifyContent: 'center' }}>
                    {opt.chunks.map((c, ci) =>
                      c.k === 'space' ? (
                        <span key={ci} style={{ width: 10 }} />
                      ) : (
                        <span
                          key={ci}
                          style={{
                            color: !colorPhonics
                              ? 'inherit'
                              : c.k === 'cons'
                              ? '#a83c28'
                              : c.k === 'vowel' || c.k === 'magic_v'
                              ? '#1f4f7a'
                              : c.k === 'digraph'
                              ? '#8f5708'
                              : c.k === 'vowel_team'
                              ? '#1e593c'
                              : '#6b7c8c',
                          }}
                        >
                          {c.t}
                        </span>
                      )
                    )}
                  </span>
                </button>
              );
            })}
          </div>
        </>
      )}

      {word && mode === 'spell' && (
        <>
          <div className="stage-prompt-row">
            <button className={`speaker-btn${speaking ? ' speaking' : ''}`} onClick={speakEn}>
              <SpeakerIcon /> 聽英式發音
            </button>
            <button
              className={`wood-btn sm${pureReading ? ' primary' : ''}`}
              onClick={() => {
                playWoodTap();
                setPureReading((v) => !v);
              }}
            >
              {pureReading ? '已收起中文提示' : `中文：${word.meaningZh}（點收起）`}
            </button>
          </div>

          <div className={`whisper-bar${whisper.tone ? ` ${whisper.tone}` : ''}`}>{whisper.text}</div>

          <div className="spell-slots">
            {spellTargetChunks.map((ch, idx) => (
              <div key={idx} className={`spell-slot${typedChunks[idx] ? ' filled' : ''}`}>
                {typedChunks[idx]?.chunk.t ??
                  (idx === 0 && typedChunks.length === 0 ? <span style={{ opacity: 0.28 }}>{ch.t}</span> : '')}
              </div>
            ))}
          </div>

          <div className="letter-bank">
            {spellTiles.map((t) => (
              <button
                key={t.id}
                disabled={t.used}
                className={`phonics-tile k-${t.chunk.k}`}
                style={{ opacity: t.used ? 0.22 : 1, transform: t.used ? 'translateY(4px)' : undefined }}
                onClick={() => handleTapSpellChunk(t.id)}
              >
                {t.chunk.t}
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
      // Mic permission unavailable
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
        awardRoundStamp('speaking', title, '講');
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
      stampIcon="講"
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
          <div className="hero-word-card" style={{ width: 'min(100%, 640px)' }}>
            <span className="wood-chip" style={{ background: 'var(--wood-p1-soft)', color: 'var(--wood-p1-lip)' }}>
              升小一面試主題 · {item.topicZh}
            </span>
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
                {showSample ? '收起參考句' : '聽參考答法'}
              </button>
              <button
                className={`wood-btn sm${recording ? ' primary' : ''}`}
                onClick={toggleRecord}
              >
                {recording ? '停止錄音' : '錄低自己把聲'}
              </button>
              {recUrl && (
                <button
                  className="wood-btn sm"
                  onClick={() => {
                    new Audio(recUrl).play().catch(() => {});
                  }}
                >
                  聽返自己講
                </button>
              )}
            </div>
            {showSample && (
              <p className="font-en" style={{ margin: '6px 0 0', fontWeight: 700, color: 'var(--wood-p1)' }}>
                “{item.sampleEn}”
              </p>
            )}
            <p style={{ margin: 0, fontSize: '0.88rem', color: 'var(--ink-secondary)' }}>
              家長貼士：{item.tipZh}
            </p>
          </div>

          <div className="stage-actions">
            <button className="wood-btn lg" onClick={() => nextPrompt(false)}>
              提一提講到
            </button>
            <button className="wood-btn primary lg" onClick={() => nextPrompt(true)}>
              自己大聲講到
            </button>
          </div>
        </>
      )}
    </FocusStage>
  );
};
