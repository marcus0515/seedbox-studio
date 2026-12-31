import React, { useEffect, useMemo, useState } from 'react';
import {
  getSpeechSpeed,
  playChimeGood,
  playVoiceKey,
  playWoodTap,
  preloadAudioKeys,
  setLiveSpeechSpeed,
} from '../lib/audio';
import { recordPracticeAttempt } from '../lib/storage';
import type { ZhWordEntry } from './ChineseReadingStage';
import { SpeakerIcon } from './MontessoriIcons';
import { PictureFrameIcon, WordPictureCard } from './WordPictureReveal';

interface ChineseSelfStudyStageProps {
  deckId: string;
  deckTitle: string;
  badge?: string;
  items: ZhWordEntry[];
  onSwitchToAiTeacher?: () => void;
  onFinished?: () => void;
  onExit: () => void;
}

type SelfWordState = 'unseen' | 'review' | 'done';
type SpeedVal = 0.65 | 0.8 | 1.0 | 1.15;

const SPEED_OPTIONS: { val: SpeedVal; label: string }[] = [
  { val: 0.65, label: '0.65×' },
  { val: 0.8, label: '0.8×' },
  { val: 1.0, label: '1.0×' },
  { val: 1.15, label: '1.15×' },
];

/**
 * Ultra-clean, distraction-free full-set Chinese self-reading stage.
 * - Shows ALL words in the chosen week/topic (no 5-word cap, no wooden beads, no quizzes).
 * - Never auto-speaks on load so the child attempts reading first.
 * - Always plays whole-word HK Cantonese studio pronunciation (avoids polyphone single-char errors like 操場).
 * - Picture explanations default to hidden on every new word.
 */
export const ChineseSelfStudyStage: React.FC<ChineseSelfStudyStageProps> = ({
  deckId,
  deckTitle,
  badge,
  items,
  onSwitchToAiTeacher,
  onFinished,
  onExit,
}) => {
  const [queue, setQueue] = useState<string[]>(() => items.map((i) => i.word));
  const [index, setIndex] = useState(0);
  const [statusMap, setStatusMap] = useState<Record<string, SelfWordState>>(() => {
    const m: Record<string, SelfWordState> = {};
    for (const it of items) m[it.word] = 'unseen';
    return m;
  });
  const [showPicture, setShowPicture] = useState(false);
  const [speaking, setSpeaking] = useState(false);
  const [speed, setSpeed] = useState<number>(() => getSpeechSpeed());
  const [completed, setCompleted] = useState(false);

  const entryMap = useMemo(() => {
    const map = new Map<string, ZhWordEntry>();
    for (const it of items) map.set(it.word, it);
    return map;
  }, [items]);

  // Reset cleanly if deck changes
  useEffect(() => {
    setQueue(items.map((i) => i.word));
    setIndex(0);
    const m: Record<string, SelfWordState> = {};
    for (const it of items) m[it.word] = 'unseen';
    setStatusMap(m);
    setShowPicture(false);
    setCompleted(false);
    preloadAudioKeys(items.map((it) => it.audioKey));
  }, [deckId, items]);

  const currentWord = queue[index] || '';
  const currentEntry = currentWord ? entryMap.get(currentWord) : undefined;

  // Auto-hide picture on every word transition (never auto-speak!)
  useEffect(() => {
    setShowPicture(false);
    setSpeaking(false);
  }, [index, currentWord]);

  const masteredCount = useMemo(
    () => items.filter((it) => statusMap[it.word] === 'done').length,
    [items, statusMap]
  );

  const reviewWords = useMemo(
    () => items.filter((it) => statusMap[it.word] === 'review'),
    [items, statusMap]
  );

  const playWholeWord = () => {
    if (!currentEntry) return;
    playWoodTap();
    setSpeaking(true);
    playVoiceKey(currentEntry.audioKey, { text: currentEntry.word, lang: 'yue' }, () => {
      setSpeaking(false);
    });
  };

  const handleSpeedChange = (nextSpeed: SpeedVal) => {
    playWoodTap();
    setSpeed(nextSpeed);
    setLiveSpeechSpeed(nextSpeed);
  };

  const handleMark = (knew: boolean) => {
    if (!currentEntry) return;

    recordPracticeAttempt({
      mode: 'zh_self_read',
      deckId,
      deckTitle,
      domain: 'chinese',
      itemKey: `zh:${currentEntry.word}`,
      itemLabel: currentEntry.word,
      meaning: currentEntry.explain,
      correct: knew,
    });

    if (knew) {
      playChimeGood();
    } else {
      playWoodTap();
      // Play whole compound word pronunciation so child hears the accurate context reading
      playVoiceKey(currentEntry.audioKey, { text: currentEntry.word, lang: 'yue' });
    }

    const nextStatus: Record<string, SelfWordState> = {
      ...statusMap,
      [currentEntry.word]: knew ? 'done' : 'review',
    };
    setStatusMap(nextStatus);

    let nextQueue = queue;
    if (!knew) {
      // Re-insert 2-3 cards later if not already queued ahead
      const remainingAhead = queue.slice(index + 1);
      if (!remainingAhead.includes(currentEntry.word)) {
        const insertOffset = Math.min(remainingAhead.length, 3);
        const before = queue.slice(0, index + 1 + insertOffset);
        const after = queue.slice(index + 1 + insertOffset);
        nextQueue = [...before, currentEntry.word, ...after];
        setQueue(nextQueue);
      }
    }

    if (index + 1 >= nextQueue.length) {
      setCompleted(true);
      onFinished?.();
    } else {
      setIndex(index + 1);
    }
  };

  const handleJumpToWord = (word: string) => {
    playWoodTap();
    setCompleted(false);
    const existingIdx = queue.indexOf(word, index);
    if (existingIdx >= 0) {
      setIndex(existingIdx);
      return;
    }
    const anyIdx = queue.indexOf(word);
    if (anyIdx >= 0) {
      setIndex(anyIdx);
    }
  };

  const handleRestart = () => {
    playWoodTap();
    setQueue(items.map((i) => i.word));
    setIndex(0);
    const m: Record<string, SelfWordState> = {};
    for (const it of items) m[it.word] = 'unseen';
    setStatusMap(m);
    setShowPicture(false);
    setCompleted(false);
  };

  return (
    <div
      className="live-stage-shell self-study-shell"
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
            onExit();
          }}
        >
          ← 返回
        </button>

        <div className="live-topbar-center">
          <span className="live-stage-badge">
            {badge ? `${badge} · ` : ''}學生自學模式（全組 {items.length} 字）
          </span>
          <strong className="live-stage-title">{deckTitle}</strong>
        </div>

        <div className="live-topbar-right">
          <span className="live-progress-pill">
            已讀 {masteredCount} / {items.length}
          </span>
          {onSwitchToAiTeacher && (
            <button
              className="wood-btn sm soft"
              onClick={() => {
                playWoodTap();
                onSwitchToAiTeacher();
              }}
            >
              切換 AI 陳老師 →
            </button>
          )}
        </div>
      </header>

      {/* FULL TOPIC WORD RIBBON */}
      <div className="live-word-ribbon" aria-label="全組字詞進度">
        {items.map((it) => {
          const st = statusMap[it.word] || 'unseen';
          const isCurrent = !completed && it.word === currentWord;
          return (
            <button
              key={it.word}
              type="button"
              className={`live-ribbon-chip state-${st === 'done' ? 'mastered' : st === 'review' ? 'reviewing' : 'unseen'}${isCurrent ? ' current' : ''}`}
              onClick={() => handleJumpToWord(it.word)}
            >
              {st === 'done' ? '✓ ' : st === 'review' ? '↻ ' : ''}
              {it.word}
            </button>
          );
        })}
      </div>

      {/* MAIN BODY */}
      {!completed && currentEntry ? (
        <main className="self-study-main">
          <div className="self-word-card">
            <div className="live-card-meta">
              {statusMap[currentEntry.word] === 'review' ? (
                <span className="live-review-tag">重溫字詞 · 再試一次自己讀！</span>
              ) : (
                <span className="live-prompt-tag">
                  第 {Math.min(index + 1, queue.length)} 張 · 先試自己讀，需要核對先撳字卡聽讀音
                </span>
              )}

              <div className="live-card-meta-actions">
                {(currentEntry.picUrl || currentEntry.swatch) && (
                  <button
                    className={`pic-toggle-btn${showPicture ? ' open' : ''}`}
                    onClick={() => {
                      playWoodTap();
                      setShowPicture((v) => !v);
                    }}
                  >
                    <PictureFrameIcon size={16} />
                    {showPicture ? '收起圖片' : '睇圖片解釋'}
                  </button>
                )}
              </div>
            </div>

            {/* Unified Whole-Word Button (always plays whole compound HK Cantonese pronunciation!) */}
            <button
              type="button"
              className={`self-big-word-btn${speaking ? ' speaking' : ''}`}
              onClick={playWholeWord}
              title="點一下聽標準香港廣東話全詞讀音"
            >
              <span className="self-big-word-text">{currentEntry.word}</span>
              <span className="self-big-word-audio-hint">
                <SpeakerIcon size={18} />
                {speaking ? '播緊標準香港廣東話…' : '點字卡聽標準香港讀音'}
              </span>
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

            {/* Speech Speed Bar */}
            <div className="self-speed-row">
              <span className="self-speed-label">語速：</span>
              {SPEED_OPTIONS.map((opt) => (
                <button
                  key={opt.val}
                  type="button"
                  className={`filter-tab sm${Math.abs(speed - opt.val) < 0.02 ? ' active' : ''}`}
                  onClick={() => handleSpeedChange(opt.val)}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          {/* BOTTOM CONTROLS */}
          <footer className="self-actions-bar">
            <button
              className="wood-btn"
              disabled={index === 0}
              onClick={() => {
                playWoodTap();
                setIndex((i) => Math.max(0, i - 1));
              }}
            >
              ← 上一個
            </button>
            <button className="wood-btn soft lg" onClick={() => handleMark(false)}>
              未熟，陣間再讀
            </button>
            <button className="wood-btn primary lg" onClick={() => handleMark(true)}>
              識讀！下一個 →
            </button>
          </footer>
        </main>
      ) : (
        <main className="live-summary-wrap">
          <div className="live-summary-card">
            <h2>{deckTitle} · 全組 {items.length} 個字讀完喇！</h2>
            <p className="live-summary-note">
              小朋友自己讀啱咗 {masteredCount} 個詞語{reviewWords.length > 0 ? `，仲有 ${reviewWords.length} 個建議再重溫` : '，全部過關做得好好！'}
            </p>

            <div className="live-summary-columns">
              <div className="live-summary-col good">
                <strong>已經識讀（{masteredCount} 字）</strong>
                <div className="live-summary-chips">
                  {items
                    .filter((it) => statusMap[it.word] === 'done')
                    .map((it) => (
                      <span key={it.word} className="wood-chip" style={{ background: '#fff' }}>
                        ✓ {it.word}
                      </span>
                    ))}
                </div>
              </div>
              <div className="live-summary-col review">
                <strong>建議再重溫（{reviewWords.length} 字）</strong>
                <div className="live-summary-chips">
                  {reviewWords.length === 0 ? (
                    <span style={{ fontSize: '0.88rem', color: 'var(--ink-secondary)' }}>全部掌握晒！</span>
                  ) : (
                    reviewWords.map((it) => (
                      <span key={it.word} className="wood-chip" style={{ background: '#fff' }}>
                        {it.word}
                      </span>
                    ))
                  )}
                </div>
              </div>
            </div>

            <div className="live-summary-actions">
              {onSwitchToAiTeacher && (
                <button className="wood-btn primary" onClick={onSwitchToAiTeacher}>
                  立即跟 AI 陳老師對話溫一次 →
                </button>
              )}
              <button className="wood-btn soft" onClick={handleRestart}>
                全組再自己讀一次
              </button>
              <button className="wood-btn" onClick={onExit}>
                返回主題清單
              </button>
            </div>
          </div>
        </main>
      )}
    </div>
  );
};
