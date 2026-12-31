import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  segmentWordSyntheticPhonics,
  type SyntheticSoundItem,
} from '../data/syntheticPhonics';
import {
  playBritishWord,
  playPurePhoneme,
  playSyntheticBlendSequence,
  stopEnglishHtmlAudio,
} from '../lib/englishTutor';
import { playChimeGood, playWoodTap } from '../lib/audio';
import { resolveWordPhotoUrl } from './WordPictureReveal';

export interface EnglishWordEntry {
  word: string;
  meaningZh: string;
  audioKey?: string;
  picUrl?: string | null;
  emoji?: string;
  ipa?: string;
  example?: string;
}

interface EnglishSelfStudyStageProps {
  deckTitle: string;
  subtitle?: string;
  words: EnglishWordEntry[];
  /** Optional Synthetic Phonics sounds belonging to this group (e.g. s, a, t, i, p, n) */
  groupSounds?: SyntheticSoundItem[];
  onSwitchToAiTeacher?: () => void;
  onExit: () => void;
}

/**
 * Clean Montessori English Self-Study Mode:
 * - Whole word displayed cleanly FIRST (never auto-reads on card open!).
 * - On-demand Synthetic Phonics sound buttons (dot / dash / split-arch) + slow Blend sequence.
 * - Real Nano Banana photograph hidden by default until parent/child taps reveal.
 * - Adjustable British English speed (1.0x standard / 1.15x brisk / 0.85x slow).
 * - Zero beads, zero distracting quizzes.
 */
export const EnglishSelfStudyStage: React.FC<EnglishSelfStudyStageProps> = ({
  deckTitle,
  subtitle,
  words,
  groupSounds,
  onSwitchToAiTeacher,
  onExit,
}) => {
  const [idx, setIdx] = useState(0);
  const [showPhonicsSplit, setShowPhonicsSplit] = useState(false);
  const [showPicture, setShowPicture] = useState(false);
  const [speechRate, setSpeechRate] = useState<number>(1.0);
  const [activeChunkIdx, setActiveChunkIdx] = useState<number | null>(null);
  const [activeSoundKey, setActiveSoundKey] = useState<string | null>(null);
  const [isBlending, setIsBlending] = useState(false);
  const [done, setDone] = useState(false);
  const abortBlendRef = useRef(false);

  const entry = words[idx];
  const chunks = useMemo(
    () => (entry ? segmentWordSyntheticPhonics(entry.word) : []),
    [entry]
  );

  useEffect(() => {
    abortBlendRef.current = true;
    stopEnglishHtmlAudio();
    setShowPhonicsSplit(false);
    setShowPicture(false);
    setActiveChunkIdx(null);
    setIsBlending(false);
  }, [idx, deckTitle]);

  useEffect(() => {
    return () => {
      abortBlendRef.current = true;
      stopEnglishHtmlAudio();
    };
  }, []);

  if (!entry) return null;

  const picSrc = resolveWordPhotoUrl(entry.word, {
    meaning: entry.meaningZh,
    lang: 'en',
    existingPicUrl: entry.picUrl,
  });

  const handleSpeakWhole = async () => {
    abortBlendRef.current = true;
    setIsBlending(false);
    setActiveChunkIdx(-1);
    await playBritishWord(entry.word, { audioKey: entry.audioKey, playbackRate: speechRate });
    setActiveChunkIdx(null);
  };

  const handleBlend = async () => {
    setShowPhonicsSplit(true);
    abortBlendRef.current = false;
    setIsBlending(true);
    await playSyntheticBlendSequence(
      entry.word,
      chunks.map((c) => c.sound),
      {
        audioKey: entry.audioKey,
        playbackRate: speechRate,
        onHighlightIndex: setActiveChunkIdx,
        shouldAbort: () => abortBlendRef.current,
      }
    );
    setIsBlending(false);
  };

  const handleTapSoundButton = async (soundKey: string, chunkIdx: number) => {
    abortBlendRef.current = true;
    setIsBlending(false);
    setActiveChunkIdx(chunkIdx);
    await playPurePhoneme(soundKey, Math.min(1.08, speechRate + 0.05));
    setActiveChunkIdx(null);
  };

  const handleNext = () => {
    playWoodTap();
    if (idx + 1 >= words.length) {
      playChimeGood();
      setDone(true);
    } else {
      setIdx((i) => i + 1);
    }
  };

  const handlePrev = () => {
    playWoodTap();
    if (idx > 0) setIdx((i) => i - 1);
  };

  return (
    <div className="self-study-page">
      <div className="stage-topbar">
        <button
          type="button"
          className="back-btn"
          onClick={() => {
            playWoodTap();
            stopEnglishHtmlAudio();
            onExit();
          }}
        >
          ← 返回
        </button>
        <div className="stage-title-wrap">
          <div className="stage-kicker">
            學生自學模式 · Synthetic Phonics 純音拼讀（全組 {words.length} 字）
          </div>
          <h2 className="stage-title">{deckTitle}</h2>
        </div>
        <div className="stage-topbar-right">
          <button
            type="button"
            className="speed-pill-btn"
            onClick={() => {
              playWoodTap();
              setSpeechRate((r) => (r >= 1.1 ? 0.85 : r < 0.95 ? 1.0 : 1.15));
            }}
          >
            {speechRate >= 1.1 ? '⚡ 快速 (1.15×)' : speechRate < 0.95 ? '🐢 慢速 (0.85×)' : '🐇 標準英式'}
          </button>
          {onSwitchToAiTeacher && (
            <button
              type="button"
              className="mode-switch-btn"
              onClick={() => {
                playWoodTap();
                stopEnglishHtmlAudio();
                onSwitchToAiTeacher();
              }}
            >
              切換 AI Miss Emma →
            </button>
          )}
        </div>
      </div>

      {/* Optional Synthetic Phonics Pure Sound Strip (for the 7 UK Groups!) */}
      {groupSounds && groupSounds.length > 0 && !done && (
        <div className="sp-sound-strip-card">
          <div className="sp-sound-strip-head">
            <span>🔊 本組 Synthetic Phonics 純音（輕點聽純正英國純音＋動作口訣）</span>
          </div>
          <div className="sp-sound-buttons-row">
            {groupSounds.map((s) => (
              <button
                key={s.key}
                type="button"
                className={`sp-sound-tile kind-${s.kind} ${activeSoundKey === s.key ? 'active' : ''}`}
                onClick={async () => {
                  setActiveSoundKey(s.key);
                  await playPurePhoneme(s.key, Math.min(1.0, speechRate + 0.05));
                  setActiveSoundKey(null);
                }}
              >
                <span className="sp-grapheme">{s.grapheme}</span>
                <span className="sp-ipa">{s.ipa}</span>
                <span className="sp-action-mini">{s.actionZh}</span>
              </button>
            ))}
          </div>
        </div>
      )}

      {done ? (
        <div className="live-summary-card">
          <div className="live-summary-badge">🎉 英文自學完成！</div>
          <h3 className="live-summary-title">全組 {words.length} 個英文字溫完晒喇！</h3>
          <p className="live-summary-sub">
            依家可以切換去「AI Miss Emma 模式」，由外籍老師免撳掣聽小朋友自己讀一次！
          </p>
          <div className="live-summary-actions">
            {onSwitchToAiTeacher && (
              <button type="button" className="btn-primary-wood" onClick={onSwitchToAiTeacher}>
                跟 Miss Emma 讀一次 →
              </button>
            )}
            <button
              type="button"
              className="btn-secondary-wood"
              onClick={() => {
                playWoodTap();
                setIdx(0);
                setDone(false);
              }}
            >
              由頭再溫一次
            </button>
          </div>
        </div>
      ) : (
        <div className="self-study-card en-study-card">
          <div className="self-study-progress">
            <span>
              第 <strong>{idx + 1}</strong> / {words.length} 字
            </span>
            {subtitle && <span className="self-study-sub">{subtitle}</span>}
          </div>

          <div className="self-study-tip">
            先等小朋友自己試讀成個字；有需要時先撳「✂️ Phonics 拆音」或「🔊 讀全字」！
          </div>

          {/* Whole word shown cleanly FIRST (no auto-read!) */}
          <button
            type="button"
            className={`en-whole-word-display ${activeChunkIdx === -1 ? 'speaking' : ''}`}
            onClick={() => void handleSpeakWhole()}
            title="點一下聽標準英式英語讀音"
          >
            {entry.word}
          </button>

          {/* On-Demand Synthetic Phonics Sound Buttons (hidden until user taps Split!) */}
          {showPhonicsSplit && (
            <div className="sp-segment-tray">
              <div className="sp-chunks-row">
                {chunks.map((c, ci) => (
                  <button
                    key={`${c.t}-${ci}`}
                    type="button"
                    className={`sp-chunk-btn kind-${c.k} ${activeChunkIdx === ci ? 'speaking' : ''}`}
                    onClick={() => void handleTapSoundButton(c.sound, ci)}
                    title={c.pureHint}
                  >
                    <span className="sp-chunk-text">{c.t}</span>
                    <span className="sp-sound-button-mark" aria-hidden="true">
                      {c.k === 'split' ? '⌒' : c.t.length > 1 ? '━━' : '●'}
                    </span>
                    <span className="sp-chunk-ipa">{c.ipa}</span>
                  </button>
                ))}
              </div>
              <div className="sp-chunks-caption">
                點任何一粒音塊聽英國純音，或者撳「🔗 慢慢拼讀」由頭拼到尾！
              </div>
            </div>
          )}

          {/* Hidden Real Picture Clue (revealed ONLY when tapped!) */}
          {showPicture && (
            <div className="en-picture-reveal-box">
              {picSrc ? (
                <img src={picSrc} alt={entry.word} className="en-reveal-img" />
              ) : entry.emoji ? (
                <div className="en-reveal-emoji">{entry.emoji}</div>
              ) : null}
              <div className="en-reveal-meaning">
                <strong>{entry.meaningZh}</strong>
                {entry.example && <p>{entry.example}</p>}
              </div>
            </div>
          )}

          {/* Action Toolbar */}
          <div className="en-study-actions">
            <button type="button" className="btn-primary-wood" onClick={() => void handleSpeakWhole()}>
              🔊 讀全字（英式）
            </button>
            <button
              type="button"
              className="btn-secondary-wood"
              onClick={() => {
                playWoodTap();
                setShowPhonicsSplit((s) => !s);
              }}
            >
              {showPhonicsSplit ? '收起 Phonics 拆音' : '✂️ Phonics 拆音'}
            </button>
            <button
              type="button"
              className="btn-secondary-wood"
              disabled={isBlending}
              onClick={() => void handleBlend()}
            >
              {isBlending ? '🔗 拼讀中…' : '🔗 慢慢拼讀 Blend'}
            </button>
            <button
              type="button"
              className="btn-secondary-wood"
              onClick={() => {
                playWoodTap();
                setShowPicture((s) => !s);
              }}
            >
              {showPicture ? '🙈 收起圖片意思' : '🖼️ 睇圖片意思'}
            </button>
          </div>

          {/* Prev / Next navigation */}
          <div className="self-study-nav">
            <button
              type="button"
              className="btn-secondary-wood"
              disabled={idx === 0}
              onClick={handlePrev}
            >
              ← 上一個字
            </button>
            <button type="button" className="btn-primary-wood" onClick={handleNext}>
              {idx + 1 >= words.length ? '完成本組 ✓' : '下一個字 →'}
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
