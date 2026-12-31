import React, { useCallback, useEffect, useState } from 'react';
import type { TeacherMood } from './AnimatedTeacherAvatar';

export type TeacherGesture = 'idle' | 'wave' | 'praise' | 'hint' | 'listen';

export interface LipSyncFrame {
  rms: number;
  lowRatio: number;
  highRatio: number;
}

interface RealisticTeacherStageProps {
  mood: TeacherMood;
  gesture: TeacherGesture;
  lipSync: LipSyncFrame;
  micLevel: number;
  isSpeaking: boolean;
  isThinking?: boolean;
  isListening?: boolean;
  caption?: string;
  compact?: boolean;
  onTapTeacher?: () => void;
}

const FRAMES = {
  idle: '/assets/teacher/chan_a_idle.webp',
  listen: '/assets/teacher/chan_a_listen.webp',
  blink: '/assets/teacher/chan_a_blink.webp',
  talkSoft: '/assets/teacher/chan_a_talk_soft.webp',
  talkOpen: '/assets/teacher/chan_a_talk_open.webp',
  talkRound: '/assets/teacher/chan_a_talk_round.webp',
  wave: '/assets/teacher/chan_a_wave.webp',
  praise: '/assets/teacher/chan_a_praise.webp',
  hint: '/assets/teacher/chan_a_hint.webp',
} as const;

/**
 * Photorealistic Hong Kong Kindergarten Teacher (Teacher A) in a tall 3:4 sunlit classroom window.
 * - Keeps 100% of Teacher A's exact natural Hong Kong portrait look.
 * - Real interactive gesture poses (wave hello, thumbs-up praise, gesturing toward flashcard,
 *   attentive listening) cross-faded cleanly with identical background & camera framing.
 * - 3-shape frequency-driven lip-sync (closed / soft / open / rounded) + autonomous natural blinking.
 */
export const RealisticTeacherStage: React.FC<RealisticTeacherStageProps> = ({
  mood,
  gesture,
  lipSync,
  micLevel,
  isSpeaking,
  isThinking = false,
  isListening = false,
  caption,
  compact = false,
  onTapTeacher,
}) => {
  const [isBlinking, setIsBlinking] = useState(false);
  const [tapWave, setTapWave] = useState(false);
  const [loaded, setLoaded] = useState(false);

  // Preload all 9 lightweight (~50KB each) WebP frames immediately for zero-flicker transitions
  useEffect(() => {
    let alive = true;
    const urls = Object.values(FRAMES);
    let count = 0;
    urls.forEach((src) => {
      const img = new Image();
      img.onload = img.onerror = () => {
        count += 1;
        if (alive && count >= 3) setLoaded(true);
      };
      img.src = src;
    });
    return () => {
      alive = false;
    };
  }, []);

  // Natural autonomous blinking every 2.9–5.2s
  useEffect(() => {
    let timer = 0;
    let blinkOff = 0;
    const schedule = () => {
      const delay = 2900 + Math.random() * 2300;
      timer = window.setTimeout(() => {
        setIsBlinking(true);
        blinkOff = window.setTimeout(() => {
          setIsBlinking(false);
          schedule();
        }, 135);
      }, delay);
    };
    schedule();
    return () => {
      window.clearTimeout(timer);
      window.clearTimeout(blinkOff);
    };
  }, []);

  const handleTap = useCallback(() => {
    setTapWave(true);
    window.setTimeout(() => setTapWave(false), 1800);
    onTapTeacher?.();
  }, [onTapTeacher]);

  // Decide active body-language pose vs speaking lip-sync stack
  const activePose: TeacherGesture = tapWave
    ? 'wave'
    : gesture !== 'idle'
      ? gesture
      : mood === 'praising' || mood === 'celebrating'
        ? 'praise'
        : mood === 'hinting'
          ? 'hint'
          : isListening
            ? 'listen'
            : 'idle';

  // When actively speaking with voice energy, use the pixel-locked 3-viseme mouth stack
  const rms = isSpeaking ? lipSync.rms : 0;
  const mouthShape: 'closed' | 'soft' | 'open' | 'round' = !isSpeaking || rms < 0.08
    ? 'closed'
    : lipSync.lowRatio > 0.56 && rms > 0.16 && rms < 0.52
      ? 'round'
      : rms > 0.34
        ? 'open'
        : 'soft';

  // Keep gesture poses visible during non-speaking pauses and praise/wave moments;
  // blend seamlessly into pixel-locked lip-sync while she speaks!
  const showPoseOverlay =
    tapWave ||
    ((activePose === 'wave' || activePose === 'praise' || activePose === 'hint') &&
      (!isSpeaking || rms < 0.18));

  const showListenBase = !isSpeaking && activePose === 'listen' && !showPoseOverlay;
  const showBlink = isBlinking && !showPoseOverlay && !showListenBase && mouthShape === 'closed';

  const hearingChild = isListening && !isSpeaking && micLevel > 0.12;
  const eq1 = Math.max(20, Math.min(100, Math.round(20 + rms * 86)));
  const eq2 = Math.max(26, Math.min(100, Math.round(26 + rms * 100)));
  const eq3 = Math.max(18, Math.min(100, Math.round(18 + rms * 78)));
  const eq4 = Math.max(24, Math.min(100, Math.round(24 + rms * 92)));

  const statusText = tapWave
    ? '👋 哈囉呀小朋友！'
    : isThinking
      ? '💭 陳老師聽完諗緊…'
      : mood === 'praising' || mood === 'celebrating'
        ? '👍 好叻呀！'
        : mood === 'hinting'
          ? '👉 睇下隔離張字卡'
          : isSpeaking
            ? '🔊 陳老師講緊廣東話'
            : hearingChild
              ? '🟢 聽到你讀緊啦！'
              : isListening
                ? '👂 陳老師聽緊你讀…'
                : '👋 輕點陳老師打招呼';

  return (
    <div
      className={`real-teacher-stage mood-${mood} ${isSpeaking ? 'is-speaking' : ''} ${
        hearingChild ? 'is-hearing' : ''
      } ${compact ? 'is-compact' : ''} ${loaded ? 'is-ready' : ''}`}
      onClick={handleTap}
      role="button"
      tabIndex={0}
      aria-label="陳老師互動課室"
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') handleTap();
      }}
    >
      {/* Stacked GPU-composited photorealistic frames (zero jarring jumps!) */}
      <div className="real-teacher-frame-stack">
        <img src={FRAMES.idle} alt="陳老師" className="real-teacher-img base" draggable={false} />
        <img
          src={FRAMES.listen}
          alt=""
          aria-hidden="true"
          className={`real-teacher-img pose-layer${showListenBase ? ' active' : ''}`}
          draggable={false}
        />
        <img
          src={FRAMES.blink}
          alt=""
          aria-hidden="true"
          className={`real-teacher-img lip-layer${showBlink ? ' active' : ''}`}
          draggable={false}
        />
        <img
          src={FRAMES.talkSoft}
          alt=""
          aria-hidden="true"
          className={`real-teacher-img lip-layer${!showPoseOverlay && mouthShape === 'soft' ? ' active' : ''}`}
          draggable={false}
        />
        <img
          src={FRAMES.talkOpen}
          alt=""
          aria-hidden="true"
          className={`real-teacher-img lip-layer${!showPoseOverlay && mouthShape === 'open' ? ' active' : ''}`}
          draggable={false}
        />
        <img
          src={FRAMES.talkRound}
          alt=""
          aria-hidden="true"
          className={`real-teacher-img lip-layer${!showPoseOverlay && mouthShape === 'round' ? ' active' : ''}`}
          draggable={false}
        />
        <img
          src={FRAMES.wave}
          alt=""
          aria-hidden="true"
          className={`real-teacher-img pose-layer${showPoseOverlay && activePose === 'wave' ? ' active' : ''}`}
          draggable={false}
        />
        <img
          src={FRAMES.praise}
          alt=""
          aria-hidden="true"
          className={`real-teacher-img pose-layer${showPoseOverlay && activePose === 'praise' ? ' active' : ''}`}
          draggable={false}
        />
        <img
          src={FRAMES.hint}
          alt=""
          aria-hidden="true"
          className={`real-teacher-img pose-layer${showPoseOverlay && activePose === 'hint' ? ' active' : ''}`}
          draggable={false}
        />
      </div>

      {/* Subtle warm vignette at bottom so frosted subtitle stays readable */}
      <div className="real-teacher-vignette" aria-hidden="true" />

      {/* Top-left floating live status chip */}
      <div
        className={`teacher3d-status-chip ${isSpeaking ? 'speaking' : ''} ${
          hearingChild ? 'hearing' : ''
        }`}
      >
        {statusText}
      </div>

      {/* Golden praise sparkles */}
      {(mood === 'praising' || mood === 'celebrating') && (
        <div className="teacher3d-sparkles" aria-hidden="true">
          <span className="t3d-star s1">✦</span>
          <span className="t3d-star s2">★</span>
          <span className="t3d-star s3">✦</span>
          <span className="t3d-star s4">★</span>
        </div>
      )}

      {/* Bottom frosted glass equalizer + live Cantonese subtitle */}
      <div className="teacher3d-hud-bottom">
        {isSpeaking && (
          <div className="teacher3d-eq" aria-hidden="true">
            <span style={{ height: `${eq1}%` }} />
            <span style={{ height: `${eq2}%` }} />
            <span style={{ height: `${eq3}%` }} />
            <span style={{ height: `${eq4}%` }} />
          </div>
        )}
        {caption && (
          <div className="teacher3d-caption" aria-live="polite">
            <span className="teacher3d-caption-name">陳老師</span>
            <span className="teacher3d-caption-text">{caption}</span>
          </div>
        )}
      </div>
    </div>
  );
};
