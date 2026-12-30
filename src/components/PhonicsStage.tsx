import React, { useEffect, useMemo, useState } from 'react';
import type { CurriculumItem } from '../types';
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
import { awardRoundStamp, recordPracticeAttempt } from '../lib/storage';
import { FocusStage } from './FocusStage';
import { SpeakerIcon } from './MontessoriIcons';
import { PictureFrameIcon, resolvePicUrl, WordPictureCard } from './WordPictureReveal';
import { useBattleController } from '../lib/useBattleController';

export type PhonicsMode = 'mix' | 'picture' | 'word' | 'beginning';

interface PhonicsStageProps {
  deckTitle: string;
  items: CurriculumItem[];
  mode: PhonicsMode;
  roundSize: number;
  showBreathingBreak?: boolean;
  onRoundFinished?: () => void;
  onExit: () => void;
}

interface PhonicsTask {
  item: CurriculumItem;
  kind: 'picture' | 'word' | 'beginning';
  options: { key: string; label: string; photo?: string | null; audioKey?: string }[];
  answerKey: string;
}

function getItemArt(it: CurriculumItem): string | null {
  return resolvePicUrl(it.picUrl || it.photo || null);
}

function buildPhonicsTasks(items: CurriculumItem[], mode: PhonicsMode, roundSize: number): PhonicsTask[] {
  const pool = [...items].sort(() => Math.random() - 0.5).slice(0, Math.min(roundSize, items.length));
  const allBeginnings = Array.from(new Set(items.map((x) => (x.beginning || x.word[0]).toLowerCase())));

  return pool.map((item, idx) => {
    const canPicture = Boolean(getItemArt(item)) && items.filter((x) => getItemArt(x) && x.word !== item.word).length >= 3;
    const kind: 'picture' | 'word' | 'beginning' =
      mode === 'picture'
        ? canPicture
          ? 'picture'
          : 'word'
        : mode === 'word'
        ? 'word'
        : mode === 'beginning'
        ? 'beginning'
        : idx % 3 === 0 && canPicture
        ? 'picture'
        : idx % 3 === 1
        ? 'beginning'
        : 'word';

    if (kind === 'beginning') {
      const ans = (item.beginning || item.word[0]).toLowerCase();
      const distractors = allBeginnings
        .filter((l) => l !== ans)
        .sort(() => Math.random() - 0.5)
        .slice(0, 3);
      const opts = [ans, ...distractors]
        .sort(() => Math.random() - 0.5)
        .map((ch) => ({ key: ch, label: ch }));
      return { item, kind, options: opts, answerKey: ans };
    }

    const candidates =
      kind === 'picture' ? items.filter((x) => getItemArt(x) && x.word !== item.word) : items.filter((x) => x.word !== item.word);
    const distractors = [...candidates].sort(() => Math.random() - 0.5).slice(0, 3);
    const opts = [item, ...distractors]
      .sort(() => Math.random() - 0.5)
      .map((x) => ({
        key: x.word,
        label: x.word,
        photo: getItemArt(x),
        audioKey: x.audioKey,
      }));
    return { item, kind, options: opts, answerKey: item.word };
  });
}

export const PhonicsStage: React.FC<PhonicsStageProps> = ({
  deckTitle,
  items,
  mode,
  roundSize,
  showBreathingBreak = false,
  onRoundFinished,
  onExit,
}) => {
  const [seed, setSeed] = useState(0);
  const tasks = useMemo(() => buildPhonicsTasks(items, mode, roundSize), [items, mode, roundSize, seed]);
  const [index, setIndex] = useState(0);
  const [completed, setCompleted] = useState(0);
  const [done, setDone] = useState(false);
  const [heard, setHeard] = useState(false);
  const [speaking, setSpeaking] = useState(false);
  const [picked, setPicked] = useState<string | null>(null);
  const [wrongs, setWrongs] = useState<string[]>([]);
  const [showPicture, setShowPicture] = useState(false);
  const [whisper, setWhisper] = useState<{ text: string; tone?: 'good' | 'retry' }>({
    text: '先撳喇叭聽英文發音，再拍出答案！',
  });
  const battle = useBattleController('sky_en', 'phonics-fun-1', 'en_bat');

  const task = tasks[index];

  useEffect(() => {
    setIndex(0);
    setCompleted(0);
    setDone(false);
    setShowPicture(false);
    battle.resetBattle();
    preloadAudioKeys(tasks.map((t) => t.item.audioKey));
  }, [seed, tasks]);

  useEffect(() => {
    if (!task || done) return;
    setHeard(false);
    setPicked(null);
    setWrongs([]);
    setShowPicture(false);
    setWhisper({
      text:
        task.kind === 'beginning'
          ? '先撳「撳我聽生字」，聽下開頭係邊個 Phonics 音！'
          : task.kind === 'picture'
          ? '先撳「撳我聽生字」，聽完再拍出啱嘅圖畫！'
          : '先撳「撳我聽生字」，聽完再拍出啱嘅英文木牌！',
    });
  }, [index, task, done]);

  const speakTarget = () => {
    if (!task) return;
    playWoodTap();
    setSpeaking(true);
    playVoiceKey(task.item.audioKey, { text: task.item.word, lang: 'en' }, () => {
      setSpeaking(false);
      setHeard(true);
    });
  };

  const handlePick = (key: string) => {
    if (!task || !heard || picked) return;
    if (key === task.answerKey) {
      setPicked(key);
      battle.triggerAttack(wrongs.length === 0);
      if (task.kind === 'beginning') {
        setWhisper({ text: `出招命中！${task.item.word} → ${task.answerKey}`, tone: 'good' });
      } else {
        setWhisper({ text: `Hit! Well done, ${task.item.word}!`, tone: 'good' });
      }
      playRandomPraise('en');
      recordPracticeAttempt({
        mode: `phonics_${task.kind}`,
        deckId: 'phonics-fun-1',
        deckTitle,
        domain: 'phonics',
        itemKey: `ph:${task.item.word.toLowerCase()}`,
        itemLabel: task.item.word,
        correct: wrongs.length === 0,
      });

      const nextDone = completed + 1;
      setCompleted(nextDone);
      setTimeout(() => {
        if (index + 1 >= tasks.length) {
          setDone(true);
          awardRoundStamp('phonics', deckTitle, '🔤');
          onRoundFinished?.();
        } else {
          setIndex(index + 1);
        }
      }, 920);
    } else {
      battle.triggerDodge();
      setWrongs((prev) => [...prev, key]);
      setWhisper({ text: '怪獸閃開咗！再細心聽多次開頭讀音！', tone: 'retry' });
      if (task.kind === 'beginning') {
        playLetterSound(key);
      } else {
        playGentleRetry('en').then(() => {
          setTimeout(() => playVoiceKey(task.item.audioKey, { text: task.item.word, lang: 'en' }), 220);
        });
      }
    }
  };

  const taskPic = task ? getItemArt(task.item) : null;

  return (
    <FocusStage
      title={deckTitle}
      accent="var(--wood-phonics)"
      accentLip="var(--wood-phonics-lip)"
      accentSoft="var(--wood-phonics-soft)"
      totalBeads={tasks.length}
      completedBeads={completed}
      done={done}
      stampIcon="🔤"
      summaryText={`Phonics 拼讀大捷！聽音辨字越嚟越準！`}
      showBreathingBreak={showBreathingBreak}
      battle={battle.getBattleProp(showPicture)}
      onExit={onExit}
      onPlayAgain={() => setSeed((s) => s + 1)}
    >
      {task && (
        <>
          <div className="stage-prompt-row">
            <button className={`speaker-btn${speaking ? ' speaking' : ''}`} onClick={speakTarget}>
              <SpeakerIcon /> {heard ? '再聽一次生字' : '撳我聽生字'}
            </button>
            {task.kind !== 'picture' && (taskPic || task.item.swatch) && (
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
          </div>

          {task.kind !== 'picture' && showPicture && (
            <WordPictureCard
              picUrl={task.item.picUrl || task.item.photo}
              swatch={task.item.swatch}
              label={task.item.word}
              compact
              onHide={() => {
                playWoodTap();
                setShowPicture(false);
              }}
            />
          )}

          <div className={`whisper-bar${whisper.tone ? ` ${whisper.tone}` : ''}`}>{whisper.text}</div>

          <div className={`choice-grid${task.kind === 'beginning' ? ' cols-4' : ''}`}>
            {task.options.map((opt) => {
              const isCorrect = picked === opt.key;
              const isWrong = wrongs.includes(opt.key);
              const isHint = wrongs.length >= 2 && opt.key === task.answerKey && !isCorrect;
              return (
                <button
                  key={opt.key}
                  disabled={!heard || Boolean(picked)}
                  className={`choice-tile${!heard ? ' locked' : ''}${isCorrect ? ' correct' : ''}${
                    isWrong ? ' retry' : ''
                  }${isHint ? ' hint-glow' : ''}`}
                  onClick={() => handlePick(opt.key)}
                >
                  {task.kind === 'picture' && opt.photo ? (
                    <img
                      src={opt.photo}
                      alt={opt.label}
                      style={{
                        width: 'clamp(64px, 11vh, 96px)',
                        height: 'clamp(64px, 11vh, 96px)',
                        objectFit: 'contain',
                      }}
                    />
                  ) : (
                    <span className="font-en" style={{ fontSize: task.kind === 'beginning' ? '2.5rem' : undefined }}>
                      {opt.label}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </>
      )}
    </FocusStage>
  );
};
