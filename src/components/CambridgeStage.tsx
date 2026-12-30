import React, { useEffect, useMemo, useRef, useState } from 'react';
import cambridgeRaw from '../data/cambridge.json';
import type { CambridgeWord, P1SpeakingPrompt, PhonicsChunk } from '../types';
import {
  getSpeechSpeed,
  playChimeGood,
  playGentleRetry,
  playRandomPraise,
  playSoftThud,
  playVoiceKey,
  playWoodTap,
  preloadAudioKeys,
  stopVoice,
} from '../lib/audio';
import {
  awardRoundStamp,
  loadMemoryMap,
  pickAdaptiveItems,
  recordPracticeAttempt,
} from '../lib/storage';
import { FocusStage } from './FocusStage';
import { SpeakerIcon } from './MontessoriIcons';
import { PictureFrameIcon, WordPictureCard } from './WordPictureReveal';
import { useBattleController } from '../lib/useBattleController';

const camMeta = cambridgeRaw as unknown as {
  phonemeAudio?: Record<string, string>;
  phonemeMeta?: Record<string, { ipa: string; anchor: string }>;
};
const phonemeAudio = camMeta.phonemeAudio ?? {};
const phonemeMeta = camMeta.phonemeMeta ?? {};

function resolvePhonemeId(chunk: PhonicsChunk): string {
  if (chunk.k === 'magic_v') return `${chunk.t.toLowerCase()}_e`;
  return (chunk.sound || chunk.t).toLowerCase();
}

function playChunkSound(chunk: PhonicsChunk): Promise<boolean> {
  if (chunk.k === 'magic_e') {
    playWoodTap();
    return Promise.resolve(true);
  }
  const soundId = resolvePhonemeId(chunk);
  const key = phonemeAudio[soundId];
  return playVoiceKey(key, { text: soundId, lang: 'en' });
}

interface PhonicsWordBarProps {
  word: CambridgeWord;
  blended: boolean;
  activeIdx: number | null;
  onTapChunk: (chunk: PhonicsChunk, idx: number) => void;
}

const PhonicsWordBar: React.FC<PhonicsWordBarProps> = ({
  word,
  blended,
  activeIdx,
  onTapChunk,
}) => {
  const hasMagicE = word.chunks.some((c) => c.k === 'magic_e');

  return (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 10 }}>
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
          const pid = resolvePhonemeId(c);
          const meta = phonemeMeta[pid];
          return (
            <div key={idx} style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 4 }}>
              <button
                type="button"
                className={`phonics-tile k-${c.k}${activeIdx === idx ? ' active-sound' : ''}`}
                onClick={(e) => {
                  e.stopPropagation();
                  onTapChunk(c, idx);
                }}
                aria-label={`發音拆解 ${c.t}`}
              >
                {c.k === 'magic_e' && <span className="phonics-tile-tag">不發音</span>}
                {c.k === 'magic_v' && <span className="phonics-tile-tag">長音</span>}
                {c.t}
              </button>
              {!blended && meta && c.k !== 'magic_e' && (
                <span style={{ fontSize: '0.72rem', color: 'var(--ink-secondary)', fontFamily: 'var(--font-en)' }}>
                  {meta.ipa} {meta.anchor}
                </span>
              )}
            </div>
          );
        })}
      </div>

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
    const filtered = words.filter(
      (w) => w.spellable && w.chunks.filter((c) => c.k !== 'space' && c.k !== 'punct').length <= 6
    );
    return filtered.length > 0 ? filtered : words.filter((w) => w.spellable);
  }, [words, mode]);

  const [queue, setQueue] = useState<CambridgeWord[]>(() =>
    pickAdaptiveItems(eligible, (w) => `en:${w.word.toLowerCase()}`, roundSize, true)
  );
  const [index, setIndex] = useState(0);
  const [completed, setCompleted] = useState(0);
  const [done, setDone] = useState(false);

  // User requested:
  // 1. Show COMPLETE WHOLE WORD by default; ONLY split into Phonics chunks when explicitly requested!
  // 2. Do NOT auto-read when the card opens — let the child try reading first!
  // 3. Picture explanation MUST default to HIDDEN on every single word; parents tap '睇圖片解釋' when needed!
  const [pureReading, setPureReading] = useState(defaultHideHints);
  const [showPicture, setShowPicture] = useState(false);
  const [showSplit, setShowSplit] = useState(false);
  const [blended, setBlended] = useState(false);
  const [activeChunkIdx, setActiveChunkIdx] = useState<number | null>(null);
  const blendRunRef = useRef(0);

  const [speaking, setSpeaking] = useState(false);
  const [heardOnce, setHeardOnce] = useState(false);
  const [picked, setPicked] = useState<string | null>(null);
  const [wrongPicks, setWrongPicks] = useState<string[]>([]);
  const [whisper, setWhisper] = useState<{ text: string; tone?: 'good' | 'retry' }>({
    text: '先俾小朋友自己試讀個字，唔識先撳喇叭、拆音幫手或「睇圖片解釋」！',
  });

  const [spellTiles, setSpellTiles] = useState<{ chunk: PhonicsChunk; id: number; used: boolean }[]>([]);
  const [typedChunks, setTypedChunks] = useState<{ chunk: PhonicsChunk; tileId: number }[]>([]);
  const battle = useBattleController('sky_en', deckId);

  const totalBeads = Math.min(roundSize, eligible.length || 1);
  const word = queue[index];

  const spellTargetChunks = useMemo(
    () => (word ? word.chunks.filter((c) => c.k !== 'space' && c.k !== 'punct') : []),
    [word]
  );

  const choices = useMemo(() => {
    if (!word || mode !== 'listen') return [];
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
    setShowPicture(false);
    battle.resetBattle();
    preloadAudioKeys(nextQ.flatMap((w) => [w.audioKey, w.zhAudioKey]));
  }, [seed, eligible, roundSize]);

  // Reset card state WITHOUT auto-playing audio and WITH picture HIDDEN on every word!
  useEffect(() => {
    blendRunRef.current++;
    stopVoice();
    if (!word || done) return;
    setPicked(null);
    setWrongPicks([]);
    setHeardOnce(mode !== 'listen');
    setShowSplit(false);
    setShowPicture(false);
    setBlended(false);
    setActiveChunkIdx(null);
    setSpeaking(false);
    setTypedChunks([]);

    if (mode === 'spell') {
      const target = word.chunks.filter((c) => c.k !== 'space' && c.k !== 'punct');
      const shuffled = target
        .map((chunk, i) => ({ chunk, id: i, used: false }))
        .sort(() => Math.random() - 0.5);
      setSpellTiles(shuffled);
      setWhisper({ text: '先撳「聽英式發音」，再將拆音木塊由左至右拼出整個生字！' });
    } else if (mode === 'listen') {
      setWhisper({ text: '先撳上面「聽英式讀音」，聽清楚再拍出正確英文木牌！' });
    } else {
      setWhisper({ text: '先俾小朋友自己試讀成個字；有需要再撳「拆音幫手」或「睇圖片解釋」' });
    }
  }, [index, word, mode, done]);

  const memBox = word ? loadMemoryMap()[`en:${word.word.toLowerCase()}`]?.box ?? 1 : 1;

  const speakEn = () => {
    if (!word) return;
    blendRunRef.current++;
    playWoodTap();
    setSpeaking(true);
    playVoiceKey(word.audioKey, { text: word.word, lang: 'en' }, () => {
      setSpeaking(false);
      setHeardOnce(true);
    });
  };

  // Slow, calm, easy-to-follow sequential Phonics read: waits for each sound to FINISH + generous pause!
  const handleSlowBlendPlay = async () => {
    if (!word) return;
    const runId = ++blendRunRef.current;
    setShowSplit(true);
    setBlended(false);

    const playable = word.chunks
      .map((c, idx) => ({ c, idx }))
      .filter((x) => x.c.k !== 'space' && x.c.k !== 'punct' && x.c.k !== 'magic_e');

    const pauseMs = Math.round(520 / Math.max(0.65, getSpeechSpeed()));

    for (const step of playable) {
      if (blendRunRef.current !== runId) return;
      setActiveChunkIdx(step.idx);
      const ok = await playChunkSound(step.c);
      if (!ok || blendRunRef.current !== runId) return;
      await new Promise((r) => setTimeout(r, pauseMs));
    }

    if (blendRunRef.current !== runId) return;
    setActiveChunkIdx(null);
    setBlended(true);
    await new Promise((r) => setTimeout(r, 360));
    if (blendRunRef.current !== runId) return;

    setSpeaking(true);
    await playVoiceKey(word.audioKey, { text: word.word, lang: 'en' });
    if (blendRunRef.current === runId) setSpeaking(false);
  };

  const advance = (remembered: boolean, requeue = false) => {
    if (!word) return;
    blendRunRef.current++;
    stopVoice();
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
      battle.triggerAttack(wrongPicks.length === 0);
      setWhisper({ text: `命中目標！${w.word}（${w.meaningZh}）`, tone: 'good' });
      playRandomPraise('en');
      setTimeout(() => advance(wrongPicks.length === 0, wrongPicks.length > 0), 950);
    } else {
      battle.triggerDodge();
      setWrongPicks((prev) => [...prev, w.word]);
      setWhisper({ text: '怪獸閃開咗！再聽多次英式讀音，睇清楚開頭同尾音！', tone: 'retry' });
      playGentleRetry('en');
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
        battle.triggerAttack(true);
        setWhisper({ text: `拼啱出招！${word.word}（${word.meaningZh}）`, tone: 'good' });
        setTimeout(() => playVoiceKey(word.audioKey, { text: word.word, lang: 'en' }), 420);
        setTimeout(() => advance(true, false), 1400);
      }
    } else {
      battle.triggerDodge();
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
      summaryText={`完成 Cambridge ${deckTitle} 冒險訓練！未記熟嘅字會收錄入錯題營。`}
      showBreathingBreak={showBreathingBreak}
      battle={battle.getBattleProp(showPicture || showSplit)}
      onExit={onExit}
      onPlayAgain={() => setSeed((s) => s + 1)}
    >
      {word && mode === 'memory' && (
        <>
          <div className="stage-prompt-row">
            <span className="wood-chip" style={{ background: 'var(--wood-en-soft)', color: 'var(--wood-en-lip)' }}>
              記憶盒第 {memBox} 格 · {word.level === 'starters' ? 'Starters' : 'Movers'}
            </span>
            {(word.picUrl || word.photo || word.swatch) && (
              <button
                type="button"
                className={`wood-btn sm${showPicture ? ' primary' : ' soft'}`}
                onClick={() => {
                  playWoodTap();
                  setShowPicture((v) => !v);
                }}
              >
                <PictureFrameIcon size={16} /> {showPicture ? '收起圖片' : '睇圖片解釋'}
              </button>
            )}
            <button
              type="button"
              className={`wood-btn sm${showSplit ? ' primary' : ' soft'}`}
              onClick={() => {
                playWoodTap();
                blendRunRef.current++;
                setBlended(false);
                setActiveChunkIdx(null);
                setShowSplit((v) => !v);
              }}
            >
              {showSplit ? '合返成個字' : '拆音幫手（Phonics）'}
            </button>
            <button
              type="button"
              className={`wood-btn sm${pureReading ? ' primary' : ''}`}
              onClick={() => {
                playWoodTap();
                setPureReading((v) => !v);
              }}
            >
              {pureReading ? '顯示中文' : '收起中文'}
            </button>
          </div>

          <div className="phonics-stage-card">
            <div className="word-card-body">
              {/* Picture ALWAYS hidden by default; parent taps 睇圖片解釋 when needed! */}
              {showPicture && (
                <WordPictureCard
                  picUrl={word.picUrl || word.photo}
                  swatch={word.swatch}
                  label={word.word}
                  onHide={() => {
                    playWoodTap();
                    setShowPicture(false);
                  }}
                />
              )}

              {/* DEFAULT: Show COMPLETE whole English word cleanly; split ONLY when child/parent taps '拆音幫手'! */}
              {!showSplit ? (
                <button
                  type="button"
                  className="hero-word-en"
                  style={{
                    padding: '10px 24px',
                    borderRadius: 18,
                    background: '#fffdf8',
                    border: '2px solid #e6dac6',
                    letterSpacing: '0.02em',
                  }}
                  onClick={speakEn}
                  title="點一下聽英式讀音"
                >
                  {word.word}
                </button>
              ) : (
                <PhonicsWordBar
                  word={word}
                  blended={blended}
                  activeIdx={activeChunkIdx}
                  onTapChunk={(c, idx) => {
                    blendRunRef.current++;
                    setBlended(false);
                    setActiveChunkIdx(idx);
                    playChunkSound(c).then(() => {
                      setActiveChunkIdx((cur) => (cur === idx ? null : cur));
                    });
                  }}
                />
              )}
            </div>

            {!pureReading && word.meaningZh && (
              <div style={{ fontSize: '1.15rem', fontWeight: 800, color: 'var(--wood-en)' }}>
                {word.meaningZh}
              </div>
            )}

            <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', justifyContent: 'center' }}>
              <button className={`speaker-btn${speaking ? ' speaking' : ''}`} onClick={speakEn}>
                <SpeakerIcon /> 聽英式讀音
              </button>
              <button className="wood-btn soft sm" onClick={handleSlowBlendPlay}>
                慢慢逐音拆讀 → 合讀
              </button>
              {!pureReading && word.meaningZh && (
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
                battle.triggerDodge();
                setTimeout(() => advance(false, true), 420);
              }}
            >
              未熟（陣間再戰）
            </button>
            <button
              className={`wood-btn primary lg${battle.superReady ? ' super-btn-glow' : ''}`}
              onClick={() => {
                battle.triggerAttack(true);
                playRandomPraise('en');
                setTimeout(() => advance(true, false), 550);
              }}
            >
              {battle.superReady ? '🌟 讀到！發動大招' : '⚔️ 讀到！出招攻擊'}
            </button>
          </div>
        </>
      )}

      {word && mode === 'listen' && (
        <>
          <div className="stage-prompt-row">
            <button className={`speaker-btn${speaking ? ' speaking' : ''}`} onClick={speakEn}>
              <SpeakerIcon /> {heardOnce ? '再聽一次讀音' : '撳我聽英式讀音'}
            </button>
            {(word.picUrl || word.photo || word.swatch) && (
              <button
                type="button"
                className={`wood-btn sm${showPicture ? ' primary' : ' soft'}`}
                onClick={() => {
                  playWoodTap();
                  setShowPicture((v) => !v);
                }}
              >
                <PictureFrameIcon size={16} /> {showPicture ? '收起圖片提示' : '睇圖片解釋'}
              </button>
            )}
            <button
              type="button"
              className={`wood-btn sm${showSplit ? ' primary' : ' soft'}`}
              onClick={() => {
                playWoodTap();
                setShowSplit((v) => !v);
              }}
            >
              {showSplit ? '顯示完整黑字' : '開拆音分色提示'}
            </button>
          </div>

          {showPicture && (
            <WordPictureCard
              picUrl={word.picUrl || word.photo}
              swatch={word.swatch}
              label={word.word}
              compact
              onHide={() => {
                playWoodTap();
                setShowPicture(false);
              }}
            />
          )}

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
                  {!showSplit ? (
                    <span className="font-en">{opt.word}</span>
                  ) : (
                    <span className="font-en" style={{ display: 'inline-flex', gap: 3, flexWrap: 'wrap', justifyContent: 'center' }}>
                      {opt.chunks.map((c, ci) =>
                        c.k === 'space' ? (
                          <span key={ci} style={{ width: 10 }} />
                        ) : (
                          <span
                            key={ci}
                            style={{
                              color:
                                c.k === 'cons'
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
                  )}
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
            {(word.picUrl || word.photo || word.swatch) && (
              <button
                type="button"
                className={`wood-btn sm${showPicture ? ' primary' : ' soft'}`}
                onClick={() => {
                  playWoodTap();
                  setShowPicture((v) => !v);
                }}
              >
                <PictureFrameIcon size={16} /> {showPicture ? '收起圖片' : '睇圖片解釋'}
              </button>
            )}
            <button
              type="button"
              className={`wood-btn sm${pureReading ? ' primary' : ''}`}
              onClick={() => {
                playWoodTap();
                setPureReading((v) => !v);
              }}
            >
              {pureReading ? '顯示中文提示' : `中文：${word.meaningZh}（點收起）`}
            </button>
          </div>

          {showPicture && (
            <WordPictureCard
              picUrl={word.picUrl || word.photo}
              swatch={word.swatch}
              label={word.word}
              compact
              onHide={() => {
                playWoodTap();
                setShowPicture(false);
              }}
            />
          )}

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
  const battle = useBattleController('star_p1', 'p1-speaking', 'p1_mic');

  const item = roundPrompts[index];

  useEffect(() => {
    setShowSample(false);
    setRecUrl(null);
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
      battle.triggerAttack(true);
      playRandomPraise('en');
    } else {
      battle.triggerAttack(false);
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
      battle={battle.getBattleProp(showSample)}
      onExit={onExit}
      onPlayAgain={() => {
        setIndex(0);
        setCompleted(0);
        setDone(false);
        battle.resetBattle();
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
