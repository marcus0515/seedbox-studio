import React, { useEffect, useState } from 'react';

export type TeacherMood = 'friendly' | 'listening' | 'hinting' | 'praising' | 'celebrating';

interface AnimatedTeacherAvatarProps {
  mood: TeacherMood;
  /** 0..1 smoothed remote audio amplitude driving 60fps lip-sync */
  mouthLevel: number;
  /** 0..1 smoothed local child mic amplitude driving listening halo */
  micLevel: number;
  isSpeaking: boolean;
  isListening: boolean;
  isConnected: boolean;
  compact?: boolean;
  statusLabel?: string;
}

/**
 * Montessori storybook-style Hong Kong kindergarten teacher ("陳老師 / Miss Chan")
 * with real-time 60fps Web Audio lip-sync, natural blinking, attentive listening halo,
 * and gentle pedagogical hand gestures (pointing to card / clapping praise).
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
      const delay = 2800 + Math.random() * 2400;
      nextTimer = window.setTimeout(() => {
        if (cancelled) return;
        setBlinking(true);
        blinkTimeout = window.setTimeout(() => {
          if (!cancelled) {
            setBlinking(false);
            scheduleBlink();
          }
        }, 145);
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
  const happyEyes = mood === 'praising' || mood === 'celebrating';
  const mouthOpen = isSpeaking ? Math.max(0.08, clampedMouth) : clampedMouth * 0.4;

  // Smooth SVG mouth geometry driven by audio amplitude
  const mouthHeight = 2.5 + mouthOpen * 15.5;
  const mouthWidth = 11.5 + mouthOpen * 4.5;
  const isClosedSmile = mouthOpen < 0.08;

  // Gentle head tilt depending on state
  const headTransform =
    mood === 'hinting'
      ? 'rotate(3 110 112) translate(2 0)'
      : mood === 'praising' || mood === 'celebrating'
      ? 'rotate(-2 110 112) translate(0 -2)'
      : isListening && clampedMic > 0.08
      ? 'rotate(-1.8 110 112) translate(0 1)'
      : isSpeaking
      ? `rotate(${(clampedMouth - 0.35) * 3.2} 110 112) translate(0 ${-clampedMouth * 1.6})`
      : 'rotate(0 110 112)';

  // Outer listening / speaking aura scale
  const auraScale = isSpeaking
    ? 1 + clampedMouth * 0.09
    : isListening
    ? 1 + clampedMic * 0.12
    : 1;

  const badgeText =
    statusLabel ||
    (!isConnected
      ? '陳老師準備好喇'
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

  return (
    <div className={`teacher-avatar-wrap${compact ? ' compact' : ''} mood-${mood}`}>
      <div className="teacher-portrait-stage">
        {/* Reactive organic voice / listening rings */}
        <div
          className={`teacher-aura${isSpeaking ? ' speaking' : isListening ? ' listening' : ''}`}
          style={{
            transform: `scale(${auraScale.toFixed(3)})`,
            opacity: isConnected ? (isSpeaking ? 0.55 + clampedMouth * 0.4 : 0.32 + clampedMic * 0.55) : 0.18,
          }}
          aria-hidden="true"
        />

        <svg
          className="teacher-avatar-svg"
          viewBox="0 0 220 220"
          role="img"
          aria-label="木籽學堂陳老師動畫角色"
        >
          <defs>
            <radialGradient id="teacherBgGlow" cx="50%" cy="42%" r="58%">
              <stop offset="0%" stopColor="#fffdf7" />
              <stop offset="68%" stopColor="#f3ead9" />
              <stop offset="100%" stopColor="#e5d8c1" />
            </radialGradient>
            <radialGradient id="teacherSkin" cx="48%" cy="38%" r="60%">
              <stop offset="0%" stopColor="#ffebd8" />
              <stop offset="75%" stopColor="#f6d5b8" />
              <stop offset="100%" stopColor="#eabfa0" />
            </radialGradient>
            <linearGradient id="teacherHair" x1="0%" y1="0%" x2="0%" y2="100%">
              <stop offset="0%" stopColor="#4c3527" />
              <stop offset="100%" stopColor="#2f1f16" />
            </linearGradient>
            <linearGradient id="teacherCardigan" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#4f7c66" />
              <stop offset="100%" stopColor="#355e4a" />
            </linearGradient>
            <clipPath id="portraitCircle">
              <circle cx="110" cy="110" r="98" />
            </clipPath>
          </defs>

          {/* Soft circular Montessori linen frame */}
          <circle cx="110" cy="110" r="102" fill="#e6d8c0" />
          <circle cx="110" cy="110" r="98" fill="url(#teacherBgGlow)" />

          <g clipPath="url(#portraitCircle)">
            {/* Subtle warm sunlit window rays in background */}
            <circle cx="174" cy="46" r="38" fill="#fff5df" opacity="0.7" />
            <circle cx="48" cy="168" r="34" fill="#e5f1ea" opacity="0.55" />

            {/* Back hair volume */}
            <g className="teacher-breath">
              <path
                d="M58 104 C54 62, 76 34, 110 34 C144 34, 166 62, 162 104 C162 132, 157 148, 151 156 L69 156 C63 148, 58 132, 58 104 Z"
                fill="url(#teacherHair)"
              />

              {/* Shoulders & Montessori Sage Cardigan + Cream Collar */}
              <path
                d="M42 216 C44 176, 68 158, 110 158 C152 158, 176 176, 178 216 Z"
                fill="url(#teacherCardigan)"
              />
              {/* Cream inner shirt */}
              <path
                d="M90 159 L110 184 L130 159 Z"
                fill="#fffaf0"
              />
              {/* Soft Peter Pan collar */}
              <path
                d="M84 159 C87 171, 98 176, 108 171 C103 163, 94 158, 84 159 Z"
                fill="#fffdf8"
                stroke="#e3d5be"
                strokeWidth="1.2"
              />
              <path
                d="M136 159 C133 171, 122 176, 112 171 C117 163, 126 158, 136 159 Z"
                fill="#fffdf8"
                stroke="#e3d5be"
                strokeWidth="1.2"
              />
              {/* Tiny wooden button detail */}
              <circle cx="110" cy="193" r="3.4" fill="#d4b383" />
              <circle cx="110" cy="206" r="3.4" fill="#d4b383" />

              {/* Neck */}
              <rect x="98" y="138" width="24" height="25" rx="10" fill="#f0c8a8" />
              <path d="M98 145 Q110 152 122 145" fill="none" stroke="#dfb290" strokeWidth="2.5" opacity="0.65" />

              {/* Animated Head Group */}
              <g transform={headTransform} style={{ transition: 'transform 130ms ease-out' }}>
                {/* Ears */}
                <ellipse cx="67" cy="108" rx="8" ry="11" fill="#f4cfa9" />
                <ellipse cx="153" cy="108" rx="8" ry="11" fill="#f4cfa9" />

                {/* Face */}
                <path
                  d="M70 98 C70 66, 86 52, 110 52 C134 52, 150 66, 150 98 C150 128, 134 148, 110 148 C86 148, 70 128, 70 98 Z"
                  fill="url(#teacherSkin)"
                />

                {/* Soft rosy cheeks */}
                <ellipse
                  cx="84"
                  cy="115"
                  rx={happyEyes ? 11.5 : 9.5}
                  ry={happyEyes ? 6.5 : 5.2}
                  fill="#ef9587"
                  opacity={happyEyes ? 0.45 : 0.28}
                />
                <ellipse
                  cx="136"
                  cy="115"
                  rx={happyEyes ? 11.5 : 9.5}
                  ry={happyEyes ? 6.5 : 5.2}
                  fill="#ef9587"
                  opacity={happyEyes ? 0.45 : 0.28}
                />

                {/* Eyebrows */}
                <path
                  d={
                    mood === 'hinting'
                      ? 'M82 86 Q91 80 100 84'
                      : happyEyes
                      ? 'M82 85 Q91 79 100 84'
                      : 'M82 87 Q91 83 100 86'
                  }
                  fill="none"
                  stroke="#4a3325"
                  strokeWidth="2.8"
                  strokeLinecap="round"
                />
                <path
                  d={
                    mood === 'hinting'
                      ? 'M120 82 Q129 77 138 82'
                      : happyEyes
                      ? 'M120 84 Q129 79 138 85'
                      : 'M120 86 Q129 83 138 87'
                  }
                  fill="none"
                  stroke="#4a3325"
                  strokeWidth="2.8"
                  strokeLinecap="round"
                />

                {/* Eyes (happy arcs, blinking, or warm sparkling eyes) */}
                {happyEyes ? (
                  <>
                    <path
                      d="M83 102 Q91 93 99 102"
                      fill="none"
                      stroke="#2f1f16"
                      strokeWidth="3.4"
                      strokeLinecap="round"
                    />
                    <path
                      d="M121 102 Q129 93 137 102"
                      fill="none"
                      stroke="#2f1f16"
                      strokeWidth="3.4"
                      strokeLinecap="round"
                    />
                  </>
                ) : blinking ? (
                  <>
                    <path
                      d="M83 101 Q91 105 99 101"
                      fill="none"
                      stroke="#2f1f16"
                      strokeWidth="3"
                      strokeLinecap="round"
                    />
                    <path
                      d="M121 101 Q129 105 137 101"
                      fill="none"
                      stroke="#2f1f16"
                      strokeWidth="3"
                      strokeLinecap="round"
                    />
                  </>
                ) : (
                  <>
                    <ellipse cx="91" cy="100" rx="6.2" ry="6.8" fill="#2d1e16" />
                    <circle cx="93.2" cy="97.8" r="2.2" fill="#ffffff" />
                    <circle cx="89.4" cy="102.3" r="1.1" fill="#ffffff" opacity="0.7" />

                    <ellipse cx="129" cy="100" rx="6.2" ry="6.8" fill="#2d1e16" />
                    <circle cx="131.2" cy="97.8" r="2.2" fill="#ffffff" />
                    <circle cx="127.4" cy="102.3" r="1.1" fill="#ffffff" opacity="0.7" />
                  </>
                )}

                {/* Gentle small nose */}
                <path
                  d="M108.5 107 Q110 112 112 110.5"
                  fill="none"
                  stroke="#cf9f7c"
                  strokeWidth="2.1"
                  strokeLinecap="round"
                />

                {/* 60fps Audio-Driven Lip-Sync Mouth */}
                {isClosedSmile ? (
                  <path
                    d={
                      happyEyes
                        ? 'M97 123 Q110 135 123 123'
                        : 'M99 124 Q110 132 121 124'
                    }
                    fill="none"
                    stroke="#a95245"
                    strokeWidth="3.2"
                    strokeLinecap="round"
                  />
                ) : (
                  <g>
                    {/* Open mouth cavity */}
                    <ellipse
                      cx="110"
                      cy={124 + mouthOpen * 2.5}
                      rx={mouthWidth}
                      ry={mouthHeight * 0.56}
                      fill="#8f3632"
                    />
                    {/* Subtle upper teeth line when speaking openly */}
                    {mouthOpen > 0.25 && (
                      <rect
                        x={110 - mouthWidth * 0.62}
                        y={124 + mouthOpen * 2.5 - mouthHeight * 0.48}
                        width={mouthWidth * 1.24}
                        height={Math.min(3.5, mouthHeight * 0.24)}
                        rx="1.5"
                        fill="#fff8f0"
                        opacity="0.9"
                      />
                    )}
                    {/* Warm tongue arc */}
                    <ellipse
                      cx="110"
                      cy={124 + mouthOpen * 2.5 + mouthHeight * 0.34}
                      rx={mouthWidth * 0.62}
                      ry={Math.max(2, mouthHeight * 0.24)}
                      fill="#df7a74"
                    />
                    {/* Soft lip outline */}
                    <ellipse
                      cx="110"
                      cy={124 + mouthOpen * 2.5}
                      rx={mouthWidth}
                      ry={mouthHeight * 0.56}
                      fill="none"
                      stroke="#a95245"
                      strokeWidth="1.8"
                    />
                  </g>
                )}

                {/* Warm side-swept bangs */}
                <path
                  d="M66 94 C66 56, 84 40, 112 40 C138 40, 154 57, 154 94 C147 77, 137 68, 125 65 C115 74, 96 76, 82 70 C74 76, 70 84, 66 94 Z"
                  fill="url(#teacherHair)"
                />
                {/* Soft wooden terracotta hairpin (Montessori touch!) */}
                <rect
                  x="133"
                  y="66"
                  width="15"
                  height="5.5"
                  rx="2.75"
                  transform="rotate(24 140 68)"
                  fill="#c75d45"
                />
                <circle cx="136" cy="66.5" r="1.5" fill="#f7e6cf" />
              </g>

              {/* Contextual Pedagogical Hand Gestures */}
              {mood === 'hinting' && (
                <g className="teacher-hand-hint">
                  <path
                    d="M162 184 C166 168, 174 157, 184 155 C189 154, 192 159, 188 164 L179 170 L189 172 C192 173, 192 178, 187 179 L174 184 Z"
                    fill="#f6d5b8"
                    stroke="#ddb08d"
                    strokeWidth="1.5"
                  />
                </g>
              )}

              {(mood === 'praising' || mood === 'celebrating') && (
                <g className="teacher-hand-clap">
                  <circle cx="62" cy="176" r="10.5" fill="#f6d5b8" stroke="#ddb08d" strokeWidth="1.5" />
                  <circle cx="158" cy="176" r="10.5" fill="#f6d5b8" stroke="#ddb08d" strokeWidth="1.5" />
                  {/* Subtle warm Montessori gold sparkles */}
                  <path d="M46 66 L49 58 L52 66 L60 69 L52 72 L49 80 L46 72 L38 69 Z" fill="#d9a133" opacity="0.9" />
                  <path d="M170 74 L172 68 L174 74 L180 76 L174 78 L172 84 L170 78 L164 76 Z" fill="#d9a133" opacity="0.85" />
                </g>
              )}
            </g>
          </g>

          {/* Outer birchwood portrait ring */}
          <circle
            cx="110"
            cy="110"
            r="99"
            fill="none"
            stroke={isSpeaking ? '#b84630' : isListening && isConnected ? '#2e6d4d' : '#c8b496'}
            strokeWidth={isSpeaking || (isListening && isConnected) ? '4' : '2.8'}
          />
        </svg>

        {/* Compact live voice level equalizer pill overlaid at bottom of portrait */}
        <div className={`teacher-status-pill${isSpeaking ? ' speaking' : isListening && isConnected ? ' listening' : ''}`}>
          <span className="teacher-status-dot" />
          <span>{badgeText}</span>
        </div>
      </div>
    </div>
  );
};
