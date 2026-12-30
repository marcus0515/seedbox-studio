import React, { useEffect, useState } from 'react';

export type TeacherMood = 'friendly' | 'listening' | 'hinting' | 'praising' | 'celebrating';

type FrameKey = 'idle' | 'blink' | 'talk1' | 'talk2' | 'praise' | 'hint';

const FRAME_URLS: Record<FrameKey, string> = {
  idle: '/assets/teacher/chan_idle.webp',
  blink: '/assets/teacher/chan_blink.webp',
  talk1: '/assets/teacher/chan_talk1.webp',
  talk2: '/assets/teacher/chan_talk2.webp',
  praise: '/assets/teacher/chan_praise.webp',
  hint: '/assets/teacher/chan_hint.webp',
};

const ALL_FRAMES: FrameKey[] = ['idle', 'blink', 'talk1', 'talk2', 'praise', 'hint'];

interface AnimatedTeacherAvatarProps {
  mood: TeacherMood;
  /** 0..1 smoothed remote audio amplitude driving 60fps lip-sync */
  mouthLevel: number;
  /** 0..1 smoothed local child mic amplitude driving listening wave */
  micLevel: number;
  isSpeaking: boolean;
  isListening: boolean;
  isConnected: boolean;
  compact?: boolean;
  statusLabel?: string;
}

/**
 * Pixar-style 3D animated Hong Kong kindergarten teacher ("陳老師 / Miss Chan")
 * rendered with pixel-locked multi-frame 60fps Web Audio lip-sync, natural blinking,
 * gentle video-call head motion, and live listening feedback.
 */
export const AnimatedTeacherAvatar: React.FC<AnimatedTeacherAvatarProps> = ({
  mood,
  mouthLevel,
  micLevel,
  isSpeaking,
  isListening,
  isConnected,
  compact = false,
  statusLabel,
}) => {
  const [blinking, setBlinking] = useState(false);

  // Natural autonomous blinking every 2.8s - 5.2s
  useEffect(() => {
    let blinkTimeout: number | undefined;
    let nextTimer: number | undefined;
    let cancelled = false;

    const scheduleBlink = () => {
      if (cancelled) return;
      const delay = 2700 + Math.random() * 2500;
      nextTimer = window.setTimeout(() => {
        if (cancelled) return;
        setBlinking(true);
        blinkTimeout = window.setTimeout(() => {
          if (!cancelled) {
            setBlinking(false);
            scheduleBlink();
          }
        }, 140);
      }, delay);
    };

    scheduleBlink();
    return () => {
      cancelled = true;
      if (nextTimer) window.clearTimeout(nextTimer);
      if (blinkTimeout) window.clearTimeout(blinkTimeout);
    };
  }, []);

  const clampedMouth = Math.max(0, Math.min(1, mouthLevel));
  const clampedMic = Math.max(0, Math.min(1, micLevel));

  // Determine active pixel-locked 3D expression / viseme frame
  let activeFrame: FrameKey = 'idle';
  if (mood === 'celebrating') {
    activeFrame = isSpeaking && clampedMouth > 0.32 ? 'talk2' : 'praise';
  } else if (mood === 'praising') {
    if (isSpeaking) {
      activeFrame = clampedMouth > 0.38 ? 'praise' : clampedMouth > 0.12 ? 'talk1' : 'praise';
    } else {
      activeFrame = 'praise';
    }
  } else if (isSpeaking || clampedMouth > 0.09) {
    if (clampedMouth >= 0.32) {
      activeFrame = 'talk2';
    } else if (clampedMouth >= 0.1) {
      activeFrame = 'talk1';
    } else {
      activeFrame = blinking ? 'blink' : mood === 'hinting' ? 'hint' : 'idle';
    }
  } else if (blinking) {
    activeFrame = 'blink';
  } else if (mood === 'hinting') {
    activeFrame = 'hint';
  } else {
    activeFrame = 'idle';
  }

  // Natural live video-call micro-motion driven by audio + mood
  const speakScale = isSpeaking ? 1.035 + clampedMouth * 0.018 : isListening && clampedMic > 0.1 ? 1.045 : 1.025;
  const speakTilt = isSpeaking
    ? (clampedMouth - 0.35) * 1.9
    : mood === 'hinting'
    ? 1.5
    : mood === 'praising' || mood === 'celebrating'
    ? -1.2
    : isListening && clampedMic > 0.1
    ? -0.9
    : 0;
  const speakLift = isSpeaking ? -clampedMouth * 2.8 : mood === 'praising' ? -2 : 0;

  const auraScale = isSpeaking
    ? 1 + clampedMouth * 0.06
    : isListening
    ? 1 + clampedMic * 0.08
    : 1;

  const badgeText =
    statusLabel ||
    (!isConnected
      ? '陳老師（3D 廣東話）'
      : mood === 'celebrating'
      ? '太叻喇！全組通關！'
      : mood === 'praising'
      ? '好叻呀！'
      : isSpeaking
      ? '陳老師講緊嘢…'
      : mood === 'hinting'
      ? '陳老師俾個貼士你'
      : isListening && clampedMic > 0.12
      ? '聽到你把聲喇！'
      : '細心聽緊你讀…');

  const activeWave = isSpeaking ? clampedMouth : isListening && isConnected ? clampedMic : 0;

  return (
    <div className={`teacher-avatar-wrap${compact ? ' compact' : ''} mood-${mood}`}>
      <div className="teacher-video-shell">
        {/* Soft reactive glow behind video frame */}
        <div
          className={`teacher-video-glow${isSpeaking ? ' speaking' : isListening && isConnected ? ' listening' : ''}`}
          style={{
            transform: `scale(${auraScale.toFixed(3)})`,
            opacity: isConnected ? (isSpeaking ? 0.65 + clampedMouth * 0.35 : 0.3 + clampedMic * 0.6) : 0.22,
          }}
          aria-hidden="true"
        />

        {/* Video-call rounded portrait window */}
        <div
          className={`teacher-video-frame${isSpeaking ? ' speaking' : isListening && isConnected ? ' listening' : ''}`}
          role="img"
          aria-label="木籽學堂 3D 動畫陳老師"
        >
          <div
            className="teacher-3d-motion-layer"
            style={{
              transform: `scale(${speakScale.toFixed(4)}) translateY(${speakLift.toFixed(2)}px) rotate(${speakTilt.toFixed(2)}deg)`,
            }}
          >
            {/* Base layer always visible underneath so transitions never flicker */}
            <img
              src={FRAME_URLS.idle}
              alt="陳老師"
              className="teacher-3d-frame base"
              loading="eager"
              decoding="sync"
              draggable={false}
            />
            {ALL_FRAMES.filter((k) => k !== 'idle').map((key) => (
              <img
                key={key}
                src={FRAME_URLS[key]}
                alt=""
                aria-hidden="true"
                className={`teacher-3d-frame overlay${activeFrame === key ? ' active' : ''}`}
                loading="eager"
                decoding="sync"
                draggable={false}
              />
            ))}
          </div>

          {/* Live "ON AIR" subtle indicator when in live classroom */}
          {isConnected && (
            <div className={`teacher-live-tag${isSpeaking ? ' speaking' : ''}`}>
              <span className="teacher-live-dot" />
              <span>LIVE</span>
            </div>
          )}

          {/* Subtle golden Montessori sparkles when praising or celebrating */}
          {(mood === 'praising' || mood === 'celebrating') && (
            <div className="teacher-praise-sparkles" aria-hidden="true">
              <span className="spark s1">✦</span>
              <span className="spark s2">✦</span>
              <span className="spark s3">✦</span>
            </div>
          )}

          {/* Frosted FaceTime-style bottom status & live voice equalizer pill */}
          <div className={`teacher-glass-bar${isSpeaking ? ' speaking' : isListening && isConnected ? ' listening' : ''}`}>
            <span className="teacher-eq" aria-hidden="true">
              <i style={{ height: `${Math.round(5 + activeWave * 11)}px` }} />
              <i style={{ height: `${Math.round(7 + activeWave * 14)}px` }} />
              <i style={{ height: `${Math.round(5 + activeWave * 10)}px` }} />
            </span>
            <span className="teacher-glass-label">{badgeText}</span>
          </div>
        </div>
      </div>
    </div>
  );
};
