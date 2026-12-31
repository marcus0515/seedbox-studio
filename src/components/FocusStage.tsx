import React, { useEffect, useState } from 'react';
import {
  getSpeechSpeed,
  playBeadSlide,
  playStampThump,
  playSystemPrompt,
  playWoodTap,
  setLiveSpeechSpeed,
  stopVoice,
  subscribeSpeechSpeed,
} from '../lib/audio';

interface FocusStageProps {
  title: string;
  accent: string;
  accentLip: string;
  accentSoft: string;
  totalBeads: number;
  completedBeads: number;
  done: boolean;
  stampIcon?: string;
  summaryText?: string;
  showBreathingBreak?: boolean;
  audioLang?: 'yue' | 'en';
  onExit: () => void;
  onPlayAgain: () => void;
  children: React.ReactNode;
}

const SPEED_STEPS: { value: 0.65 | 0.8 | 1.0 | 1.15; label: string; display: string }[] = [
  { value: 0.65, label: '極慢', display: '0.65×' },
  { value: 0.8, label: '慢速', display: '0.8×' },
  { value: 1.0, label: '標準', display: '1.0×' },
  { value: 1.15, label: '較快', display: '1.15×' },
];

export const FocusStage: React.FC<FocusStageProps> = ({
  title,
  accent,
  accentLip,
  accentSoft,
  totalBeads,
  completedBeads,
  done,
  stampIcon = '木',
  summaryText,
  showBreathingBreak = false,
  audioLang = 'yue',
  onExit,
  onPlayAgain,
  children,
}) => {
  const [breathing, setBreathing] = useState(false);
  const [breathPhase, setBreathPhase] = useState<'吸氣…' | '呼氣…'>('吸氣…');
  const [speed, setSpeed] = useState<number>(() => getSpeechSpeed());

  useEffect(() => subscribeSpeechSpeed(setSpeed), []);

  useEffect(() => {
    if (completedBeads > 0 && !done) {
      playBeadSlide();
    }
  }, [completedBeads, done]);

  useEffect(() => {
    if (done) {
      playStampThump();
      const t = setTimeout(() => {
        if (audioLang === 'yue') {
          playSystemPrompt('round_done');
        }
      }, 360);
      return () => clearTimeout(t);
    }
  }, [done, audioLang]);

  useEffect(() => {
    if (!breathing) return;
    playSystemPrompt('breathe');
    const iv = setInterval(() => {
      setBreathPhase((p) => (p === '吸氣…' ? '呼氣…' : '吸氣…'));
    }, 3000);
    return () => clearInterval(iv);
  }, [breathing]);

  useEffect(() => {
    return () => stopVoice();
  }, []);

  const cycleSpeed = () => {
    playWoodTap();
    const curIdx = SPEED_STEPS.findIndex((s) => Math.abs(s.value - speed) < 0.05);
    const next = SPEED_STEPS[(curIdx + 1) % SPEED_STEPS.length];
    setLiveSpeechSpeed(next.value);
  };

  const activeSpeedMeta =
    SPEED_STEPS.find((s) => Math.abs(s.value - speed) < 0.05) ?? SPEED_STEPS[1];

  const style = {
    '--accent': accent,
    '--accent-lip': accentLip,
    '--accent-soft': accentSoft,
  } as React.CSSProperties;

  return (
    <div className="stage-shell" style={style}>
      <div className="stage-top">
        <button
          className="wood-btn sm"
          style={{ whiteSpace: 'nowrap', flexShrink: 0 }}
          onClick={() => {
            playWoodTap();
            stopVoice();
            onExit();
          }}
        >
          ← 返回
        </button>

        <div className="bead-rail-wrap" aria-label={`進度 ${completedBeads} / ${totalBeads}`}>
          <div className="bead-rail">
            {Array.from({ length: totalBeads }).map((_, idx) => {
              const isDone = idx < completedBeads;
              const isCurrent = idx === completedBeads && !done;
              return (
                <span
                  key={idx}
                  className={`bead${isDone ? ' done' : ''}${isCurrent ? ' current' : ''}`}
                />
              );
            })}
          </div>
          <span className="bead-count font-en">
            {Math.min(completedBeads, totalBeads)} / {totalBeads}
          </span>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexShrink: 0 }}>
          <button
            className="wood-btn sm"
            onClick={cycleSpeed}
            title="切換中英文語速（極慢 0.65× / 慢速 0.8× / 標準 1.0× / 較快 1.15×）"
            style={{ whiteSpace: 'nowrap' }}
          >
            <span className="speed-prefix">語速：</span>
            {activeSpeedMeta.label} {activeSpeedMeta.display}
          </button>
          <span className="stage-title-pill">{title}</span>
        </div>
      </div>

      <div className="stage-board">
        {breathing ? (
          <div className="stamp-celebration">
            <div className="breathe-orb">{breathPhase}</div>
            <h2 style={{ margin: 0, fontSize: '1.5rem' }}>跟住個圈慢慢深呼吸</h2>
            <p style={{ margin: 0, color: 'var(--ink-secondary)' }}>
              吸一口氣、慢慢呼出嚟，飲啖水再出發！
            </p>
            <button
              className="wood-btn primary lg"
              onClick={() => {
                playWoodTap();
                setBreathing(false);
                onPlayAgain();
              }}
            >
              我休息好喇，繼續玩！
            </button>
          </div>
        ) : done ? (
          <div className="stamp-celebration">
            <div className="wooden-stamp-seal">{stampIcon}</div>
            <h2 style={{ margin: 0, fontSize: 'clamp(1.5rem, 3.2vw, 2rem)', fontWeight: 900 }}>
              拎到一粒木籽印仔！
            </h2>
            <p style={{ margin: 0, fontSize: '1.05rem', color: 'var(--ink-secondary)' }}>
              {summaryText || `今次好專心完成咗 ${totalBeads} 粒木珠！`}
            </p>
            {showBreathingBreak && (
              <button
                className="wood-btn soft"
                onClick={() => {
                  playWoodTap();
                  setBreathing(true);
                }}
              >
                已經玩咗幾回合，深呼吸休息 15 秒
              </button>
            )}
            <div className="stage-actions" style={{ marginTop: 8 }}>
              <button
                className="wood-btn lg"
                onClick={() => {
                  playWoodTap();
                  stopVoice();
                  onExit();
                }}
              >
                返去教具架
              </button>
              <button
                className="wood-btn primary lg"
                onClick={() => {
                  playWoodTap();
                  stopVoice();
                  onPlayAgain();
                }}
              >
                再玩一回合（{totalBeads} 粒珠）
              </button>
            </div>
          </div>
        ) : (
          children
        )}
      </div>
    </div>
  );
};
