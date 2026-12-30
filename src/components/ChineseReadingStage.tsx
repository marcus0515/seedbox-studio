import React, { useEffect, useMemo, useState } from 'react';
import {
  playChimeGood,
  playGentleRetry,
  playRandomPraise,
  playSoftThud,
  playVoiceKey,
  playWoodTap,
  preloadAudioKeys,
} from '../lib/audio';
import { awardRoundStamp, pickAdaptiveItems, recordPracticeAttempt } from '../lib/storage';
import { FocusStage } from './FocusStage';
import { SpeakerIcon } from './MontessoriIcons';
import { PictureFrameIcon, WordPictureCard } from './WordPictureReveal';
import { useBattleController } from '../lib/useBattleController';
import type { IslandId } from '../types';

export interface ZhWordEntry {
  word: string;
  explain?: string;
  swatch?: string;
  picUrl?: string | null;
  audioKey?: string;
  charAudioKeys?: string[];
  explainAudioKey?: string;
}

interface ChineseReadingStageProps {
  deckId: string;
  deckTitle: string;
  items: ZhWordEntry[];
  mode: 'mix' | 'cards' | 'listen';
  roundSize: number;
  islandId?: IslandId;
  monsterId?: string;
  accent?: string;
  accentLip?: string;
  accentSoft?: string;
  showBreathingBreak?: boolean;
  onRoundFinished?: () => void;
  onExit: () => void;
}

interface StepTask {
  entry: ZhWordEntry;
  kind: 'card' | 'listen';
  choices?: ZhWordEntry[];
}

function buildRound(items: ZhWordEntry[], mode: 'mix' | 'cards' | 'listen', roundSize: number): StepTask[] {
  if (items.length === 0) return [];
  const chosen = pickAdaptiveItems(items, (it) => `zh:${it.word}`, roundSize, true);
  return chosen.map((entry, idx) => {
    const kind: 'card' | 'listen' =
      mode === 'cards'
        ? 'card'
        : mode === 'listen'
        ? 'listen'
        : idx % 2 === 0
        ? 'card'
        : 'listen';

    if (kind === 'listen' && items.length >= 2) {
      const distractors = items
        .filter((x) => x.word !== entry.word)
        .sort(() => Math.random() - 0.5)
        .slice(0, Math.min(3, items.length - 1));
      const choices = [entry, ...distractors].sort(() => Math.random() - 0.5);
      return { entry, kind, choices };
    }
    return { entry, kind: 'card' };
  });
}

export const ChineseReadingStage: React.FC<ChineseReadingStageProps> = ({
  deckId,
  deckTitle,
  items,
  mode,
  roundSize,
  islandId = 'forest_zh',
  monsterId,
  accent = 'var(--wood-zh)',
  accentLip = 'var(--wood-zh-lip)',
  accentSoft = 'var(--wood-zh-soft)',
  showBreathingBreak = false,
  onRoundFinished,
  onExit,
}) => {
  const [seed, setSeed] = useState(0);
  const [queue, setQueue] = useState<StepTask[]>(() => buildRound(items, mode, roundSize));
  const [index, setIndex] = useState(0);
  const [completed, setCompleted] = useState(0);
  const [done, setDone] = useState(false);
  const [speaking, setSpeaking] = useState(false);
  const [heardOnce, setHeardOnce] = useState(false);
  const [pickedWord, setPickedWord] = useState<string | null>(null);
  const [wrongWords, setWrongWords] = useState<string[]>([]);
  const [showHint, setShowHint] = useState(false);
  const [showExplain, setShowExplain] = useState(true);
  const [showPicture, setShowPicture] = useState(false);
  const [whisper, setWhisper] = useState<{ text: string; tone?: 'good' | 'retry' }>({
    text: '逐個中文字木牌點一下可以單字聽讀音，再成個詞讀一次！',
  });
  const [rightCount, setRightCount] = useState(0);
  const battle = useBattleController(islandId, deckId, monsterId);

  const totalBeads = useMemo(() => Math.min(roundSize, items.length), [roundSize, items.length]);
  const task = queue[index];

  useEffect(() => {
    const nextQ = buildRound(items, mode, roundSize);
    setQueue(nextQ);
    setIndex(0);
    setCompleted(0);
    setDone(false);
    setRightCount(0);
    setShowPicture(false);
    battle.resetBattle();
    preloadAudioKeys(
      nextQ.flatMap((t) => [t.entry.audioKey, t.entry.explainAudioKey, ...(t.entry.charAudioKeys ?? [])])
    );
  }, [seed, items, mode, roundSize]);

  useEffect(() => {
    if (!task || done) return;
    setPickedWord(null);
    setWrongWords([]);
    setShowHint(false);
    setShowPicture(false);
    setHeardOnce(task.kind === 'card');
    setWhisper({
      text:
        task.kind === 'listen'
          ? '先撳上面個喇叭聽廣東話讀音，再拍出正確木牌！'
          : '先俾小朋友自己試讀一次，想核對先撳字卡或「睇圖片解釋」！',
    });
  }, [index, task, done]);

  const speakWord = () => {
    if (!task) return;
    playWoodTap();
    setSpeaking(true);
    playVoiceKey(task.entry.audioKey, { text: task.entry.word, lang: 'yue' }, () => {
      setSpeaking(false);
      setHeardOnce(true);
    });
  };

  const speakSingleChar = (ch: string, idx: number) => {
    playWoodTap();
    const key = task?.entry.charAudioKeys?.[idx];
    playVoiceKey(key, { text: ch, lang: 'yue' });
  };

  const speakExplain = () => {
    if (!task?.entry.explain) return;
    playWoodTap();
    setSpeaking(true);
    playVoiceKey(task.entry.explainAudioKey, { text: task.entry.explain, lang: 'yue' }, () => {
      setSpeaking(false);
    });
  };

  const advance = (remembered: boolean, requeue = false) => {
    if (!task) return;
    recordPracticeAttempt({
      mode: `zh_${task.kind}`,
      deckId,
      deckTitle,
      domain: 'chinese',
      itemKey: `zh:${task.entry.word}`,
      itemLabel: task.entry.word,
      meaning: task.entry.explain,
      correct: remembered,
    });

    if (remembered) setRightCount((c) => c + 1);

    let nextQueue = queue;
    if (requeue && queue.length < totalBeads + 2) {
      const distractors = items
        .filter((x) => x.word !== task.entry.word)
        .sort(() => Math.random() - 0.5)
        .slice(0, Math.min(2, items.length - 1));
      nextQueue = [
        ...queue,
        {
          entry: task.entry,
          kind: distractors.length >= 1 ? 'listen' : 'card',
          choices: distractors.length >= 1 ? [task.entry, ...distractors].sort(() => Math.random() - 0.5) : undefined,
        },
      ];
      setQueue(nextQueue);
    }

    const nextCompleted = remembered ? Math.min(totalBeads, completed + 1) : completed;
    setCompleted(nextCompleted);

    if (index + 1 >= nextQueue.length || nextCompleted >= totalBeads) {
      setCompleted(totalBeads);
      setDone(true);
      awardRoundStamp('chinese', deckTitle, '字');
      onRoundFinished?.();
    } else {
      setIndex(index + 1);
    }
  };

  const handleCardRating = (knew: boolean) => {
    if (knew) {
      battle.triggerAttack(true);
      setWhisper({
        text: battle.superReady ? '🌟 必殺大招命中！呢個字升咗去記憶盒下一格！' : '出招命中！呢個字升咗去記憶盒下一格！',
        tone: 'good',
      });
      playRandomPraise('yue');
      setTimeout(() => advance(true, false), 650);
    } else {
      battle.triggerDodge();
      setWhisper({ text: '怪獸閃開咗！已收錄入錯題營，陣間再出場！', tone: 'retry' });
      playVoiceKey(task.entry.audioKey, { text: task.entry.word, lang: 'yue' });
      setTimeout(() => advance(false, true), 900);
    }
  };

  const handleListenPick = (word: string) => {
    if (!task || pickedWord === task.entry.word) return;
    if (word === task.entry.word) {
      setPickedWord(word);
      battle.triggerAttack(wrongWords.length === 0);
      setWhisper({ text: `命中目標！呢個就係「${task.entry.word}」！`, tone: 'good' });
      playRandomPraise('yue');
      setTimeout(() => advance(wrongWords.length === 0, wrongWords.length > 0), 950);
    } else {
      battle.triggerDodge();
      const nextWrongs = [...wrongWords, word];
      setWrongWords(nextWrongs);
      if (nextWrongs.length >= 2) setShowHint(true);
      setWhisper({ text: '怪獸閃開咗！再聽多次睇下邊塊木牌呀？', tone: 'retry' });
      playGentleRetry('yue').then(() => {
        setTimeout(() => {
          playVoiceKey(task.entry.audioKey, { text: task.entry.word, lang: 'yue' });
        }, 250);
      });
    }
  };

  const chars = task ? Array.from(task.entry.word) : [];

  return (
    <FocusStage
      title={deckTitle}
      accent={accent}
      accentLip={accentLip}
      accentSoft={accentSoft}
      totalBeads={totalBeads}
      completedBeads={completed}
      done={done}
      stampIcon="字"
      summaryText={`完成 ${deckTitle}，專心認讀咗 ${rightCount} 個字詞！`}
      showBreathingBreak={showBreathingBreak}
      battle={battle.getBattleProp(showPicture)}
      onExit={onExit}
      onPlayAgain={() => setSeed((s) => s + 1)}
    >
      {task && task.kind === 'card' && (
        <>
          <div className="stage-prompt-row">
            <span className="whisper-bar">{whisper.text}</span>
            {(task.entry.picUrl || task.entry.swatch) && (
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
            {task.entry.explain && (
              <button
                type="button"
                className="wood-btn sm"
                onClick={() => {
                  playWoodTap();
                  setShowExplain((v) => !v);
                }}
              >
                {showExplain ? '收起例句' : '顯示例句'}
              </button>
            )}
          </div>

          <div className="hero-word-card">
            <div className="word-card-body">
              {/* Hidden by default — parent taps 睇圖片解釋 to reveal accurate visual explanation */}
              {showPicture && (
                <WordPictureCard
                  picUrl={task.entry.picUrl}
                  swatch={task.entry.swatch}
                  label={task.entry.word}
                  onHide={() => {
                    playWoodTap();
                    setShowPicture(false);
                  }}
                />
              )}

              {/* Sandpaper Wooden Character Tiles: tap individual characters in compound words! */}
              {chars.length >= 2 && chars.length <= 4 ? (
                <div className="char-tile-row">
                  {chars.map((ch, ci) => (
                    <button
                      key={ci}
                      type="button"
                      className="char-wood-tile"
                      onClick={() => speakSingleChar(ch, ci)}
                      title={`點一下單獨聽「${ch}」`}
                    >
                      {ch}
                    </button>
                  ))}
                </div>
              ) : (
                <button
                  type="button"
                  className="char-wood-tile"
                  style={{ minWidth: showPicture ? 124 : 148, height: showPicture ? 124 : 148 }}
                  onClick={speakWord}
                >
                  {task.entry.word}
                </button>
              )}
            </div>

            <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', justifyContent: 'center' }}>
              <button className={`speaker-btn${speaking ? ' speaking' : ''}`} onClick={speakWord}>
                <SpeakerIcon /> 廣東話成個詞讀
              </button>
              {task.entry.explain && (
                <button className="wood-btn soft sm" onClick={speakExplain}>
                  聽生活解釋
                </button>
              )}
            </div>

            {showExplain && task.entry.explain && (
              <p style={{ margin: '4px 0 0', fontSize: '0.95rem', color: 'var(--ink-secondary)', lineHeight: 1.5 }}>
                {task.entry.explain}
              </p>
            )}
          </div>

          <div className="stage-actions">
            <button className="wood-btn lg" onClick={() => handleCardRating(false)}>
              未熟（陣間再戰）
            </button>
            <button
              className={`wood-btn primary lg${battle.superReady ? ' super-btn-glow' : ''}`}
              onClick={() => handleCardRating(true)}
            >
              {battle.superReady ? '🌟 讀到！發動大招' : '⚔️ 讀到！出招攻擊'}
            </button>
          </div>
        </>
      )}

      {task && task.kind === 'listen' && (
        <>
          <div className="stage-prompt-row">
            <button className={`speaker-btn${speaking ? ' speaking' : ''}`} onClick={speakWord}>
              <SpeakerIcon /> 再聽一次廣東話
            </button>
            {(task.entry.picUrl || task.entry.swatch) && (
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
          </div>

          {showPicture && (
            <WordPictureCard
              picUrl={task.entry.picUrl}
              swatch={task.entry.swatch}
              label={task.entry.word}
              compact
              onHide={() => {
                playWoodTap();
                setShowPicture(false);
              }}
            />
          )}

          <div className={`whisper-bar${whisper.tone ? ` ${whisper.tone}` : ''}`}>{whisper.text}</div>

          <div className={`choice-grid${(task.choices?.length ?? 0) === 3 ? ' cols-3' : ''}`}>
            {(task.choices ?? []).map((opt) => {
              const isCorrect = pickedWord === opt.word;
              const isWrong = wrongWords.includes(opt.word);
              const isHint = showHint && opt.word === task.entry.word && !isCorrect;
              return (
                <button
                  key={opt.word}
                  disabled={!heardOnce || Boolean(pickedWord)}
                  className={`choice-tile${!heardOnce ? ' locked' : ''}${isCorrect ? ' correct' : ''}${
                    isWrong ? ' retry' : ''
                  }${isHint ? ' hint-glow' : ''}`}
                  onClick={() => handleListenPick(opt.word)}
                >
                  <span>{opt.word}</span>
                </button>
              );
            })}
          </div>
        </>
      )}
    </FocusStage>
  );
};
