import React, {
  forwardRef,
  useCallback,
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
} from 'react';
import { TalkingHead } from '@met4citizen/talkinghead';
import { HeadAudio } from '@met4citizen/headaudio/modules/headaudio.mjs';
import { AnimatedTeacherAvatar, type TeacherMood } from './AnimatedTeacherAvatar';

export type TeacherGestureName =
  | 'handup'
  | 'thumbup'
  | 'ok'
  | 'index'
  | 'side'
  | 'namaste'
  | 'shrug';

export interface Teacher3DStageHandle {
  getAudioBridge: () => { audioCtx: AudioContext | null; speechTapNode: AudioNode | null };
  resumeAudio: () => Promise<void>;
  playGesture: (gesture: TeacherGestureName, durationSec?: number) => void;
  lookAtCard: () => void;
  lookAtChild: () => void;
  playStandardAudioUrl: (url: string) => Promise<boolean>;
}

interface Teacher3DStageProps {
  mood: TeacherMood;
  mouthLevel: number;
  micLevel?: number;
  isSpeaking: boolean;
  caption?: string;
  compact?: boolean;
  onUserTapTeacher?: () => void;
}

const MODEL_URL = '/assets/teacher/chan_3d.glb';
const WORKLET_URL = '/assets/headaudio/headworklet.min.mjs';
const VISEME_MODEL_URL = '/assets/headaudio/model-en-mixed.bin';

/**
 * True real-time 3D WebGL interactive teacher powered by Three.js + TalkingHead + HeadAudio.
 * - Open sunlit Montessori classroom stage (no boxy mugshot frame!)
 * - 72 ARKit + Oculus viseme facial blendshapes driven in real time by Gemini Live audio
 * - Real 3D upper-body skeletal hand gestures (wave, thumbs-up, OK, point to card, namaste)
 * - Dynamic eye contact: looks at the child, looks toward the word card, tracks pointer/touch,
 *   and nods attentively when the child speaks!
 */
export const Teacher3DStage = forwardRef<Teacher3DStageHandle, Teacher3DStageProps>(
  ({ mood, mouthLevel, micLevel = 0, isSpeaking, caption, compact = false, onUserTapTeacher }, ref) => {
    const mountRef = useRef<HTMLDivElement | null>(null);
    const headRef = useRef<TalkingHead | null>(null);
    const headAudioRef = useRef<HeadAudio | null>(null);
    const fallbackLipSyncRef = useRef<boolean>(false);
    const mouthLevelRef = useRef<number>(0);
    const isSpeakingRef = useRef<boolean>(false);
    const moodRef = useRef<TeacherMood>(mood);
    const lastNodTimeRef = useRef<number>(0);
    const stdAudioSourceRef = useRef<AudioBufferSourceNode | null>(null);
    const [loadProgress, setLoadProgress] = useState<number>(0);
    const [ready, setReady] = useState<boolean>(false);
    const [webglFailed, setWebglFailed] = useState<boolean>(false);
    const [justGreeted, setJustGreeted] = useState<boolean>(false);

    mouthLevelRef.current = mouthLevel;
    isSpeakingRef.current = isSpeaking;
    moodRef.current = mood;

    // Initialize TalkingHead 3D WebGL scene + HeadAudio real-time viseme engine
    useEffect(() => {
      const container = mountRef.current;
      if (!container) return;

      let cancelled = false;
      let headInstance: TalkingHead | null = null;

      const init = async () => {
        try {
          // Verify WebGL support cleanly before initializing Three.js
          const testCanvas = document.createElement('canvas');
          const gl =
            testCanvas.getContext('webgl2') ||
            testCanvas.getContext('webgl') ||
            testCanvas.getContext('experimental-webgl');
          if (!gl) {
            if (!cancelled) setWebglFailed(true);
            return;
          }

          const head = new TalkingHead(container, {
            ttsEndpoint: 'N/A',
            lipsyncModules: [],
            cameraView: 'upper',
            cameraDistance: compact ? -0.12 : -0.14,
            cameraY: 0.02,
            cameraRotateEnable: false,
            cameraPanEnable: false,
            cameraZoomEnable: false,
            lightAmbientColor: 0xffeeda,
            lightAmbientIntensity: 1.45,
            lightDirectColor: 0xfff1dc,
            lightDirectIntensity: 10.5,
            lightDirectPhi: 0.85,
            lightDirectTheta: 1.45,
            lightSpotColor: 0xffd2a6,
            lightSpotIntensity: 0.3,
            mixerGainSpeech: 3,
            avatarMood: 'happy',
            modelPixelRatio: Math.min(window.devicePixelRatio || 1, 2),
            modelFPS: 60,
          });

          headInstance = head;
          headRef.current = head;

          // Load 3D rigged female teacher model
          await head.showAvatar(
            {
              url: MODEL_URL,
              body: 'F',
              avatarMood: 'happy',
              baseline: {
                mouthSmile: 0.16,
              },
            },
            (ev: ProgressEvent) => {
              if (!cancelled && ev && ev.lengthComputable && ev.total > 0) {
                setLoadProgress(Math.min(99, Math.round((ev.loaded / ev.total) * 100)));
              }
            }
          );

          if (cancelled) {
            head.stop();
            return;
          }

          // Try setting up HeadAudio neural/MFCC real-time viseme detector
          let headAudioReady = false;
          try {
            if (head.audioCtx?.audioWorklet) {
              await head.audioCtx.audioWorklet.addModule(WORKLET_URL);
              const ha = new HeadAudio(head.audioCtx, {
                visemeMinMs: 95,
                parameterData: {
                  vadGateActiveDb: -44,
                  vadGateInactiveDb: -62,
                },
              });
              await ha.loadModel(VISEME_MODEL_URL);

              ha.onvalue = (key: string, value: number) => {
                if (!head.mtAvatar || !head.mtAvatar[key]) return;
                Object.assign(head.mtAvatar[key], {
                  newvalue: Math.min(1, value * 1.18),
                  needsUpdate: true,
                });
              };

              let lastEnded = 0;
              ha.onended = () => {
                lastEnded = Date.now();
              };
              ha.onstarted = () => {
                const gap = Date.now() - lastEnded;
                if (gap > 220) {
                  head.lookAtCamera(600);
                  head.speakWithHands(0, 0.72);
                }
              };

              headAudioRef.current = ha;
              headAudioReady = true;
            }
          } catch {
            headAudioReady = false;
          }

          fallbackLipSyncRef.current = !headAudioReady;

          // Unified 60fps animation update loop: HeadAudio + fallback lip-sync + natural micro-life
          let phaseT = 0;
          head.opt.update = (dt: number) => {
            phaseT += dt * 0.001;
            if (headAudioRef.current) {
              try {
                headAudioRef.current.update(dt);
              } catch {}
            }

            // Smooth acoustic backup lip-sync when HeadAudio isn't active or for gentle reinforcement
            const lvl = mouthLevelRef.current;
            if (fallbackLipSyncRef.current && head.mtAvatar) {
              const speaking = isSpeakingRef.current || lvl > 0.06;
              const open = speaking ? Math.min(0.82, lvl * 1.15) : 0;
              const wave = Math.sin(phaseT * 11.5);
              const setMorph = (k: string, v: number) => {
                if (head.mtAvatar[k]) {
                  Object.assign(head.mtAvatar[k], { newvalue: v, needsUpdate: true });
                }
              };
              setMorph('viseme_aa', speaking ? open * (0.55 + 0.35 * Math.max(0, wave)) : 0);
              setMorph('viseme_O', speaking ? open * (0.28 * Math.max(0, -wave)) : 0);
              setMorph('viseme_E', speaking ? open * 0.22 * (0.5 + 0.5 * Math.sin(phaseT * 7.3)) : 0);
              setMorph('viseme_sil', speaking ? 0 : 0.08);
            }
          };

          head.start();
          setLoadProgress(100);
          setReady(true);

          // Warm welcoming wave on arrival!
          setTimeout(() => {
            if (cancelled || !headRef.current) return;
            headRef.current.setMood('happy');
            headRef.current.lookAtCamera(1400);
            headRef.current.playGesture('handup', 2.4, false, 700);
          }, 350);
        } catch {
          if (!cancelled) setWebglFailed(true);
        }
      };

      void init();

      return () => {
        cancelled = true;
        if (stdAudioSourceRef.current) {
          try {
            stdAudioSourceRef.current.stop();
          } catch {}
          stdAudioSourceRef.current = null;
        }
        if (headAudioRef.current) {
          try {
            headAudioRef.current.disconnect();
          } catch {}
          headAudioRef.current = null;
        }
        if (headInstance) {
          try {
            headInstance.stop();
          } catch {}
        }
        headRef.current = null;
      };
    }, [compact]);

    // Sync mood changes to rich 3D facial expressions + hand gestures + eye gaze
    useEffect(() => {
      const head = headRef.current;
      if (!head || !ready) return;

      if (mood === 'praising') {
        head.setMood('love');
        head.lookAtCamera(1500);
        head.playGesture('thumbup', 2.5, false, 600);
        head.speakEmoji('😊');
      } else if (mood === 'celebrating') {
        head.setMood('love');
        head.lookAtCamera(2000);
        head.playGesture('handup', 3.0, false, 600);
        head.speakEmoji('🥳');
      } else if (mood === 'hinting') {
        head.setMood('happy');
        // Glance toward the word card on the right (desktop) or below (mobile) and point!
        const el = mountRef.current;
        if (el) {
          const rect = el.getBoundingClientRect();
          const isDesktop = window.innerWidth >= 900;
          head.lookAt(
            isDesktop ? rect.right + 220 : rect.left + rect.width * 0.5,
            isDesktop ? rect.top + rect.height * 0.48 : rect.bottom + 180,
            1800
          );
        }
        head.playGesture('index', 2.4, false, 700);
      } else if (mood === 'listening') {
        head.setMood('happy');
        head.lookAtCamera(1200);
      } else {
        head.setMood('happy');
        head.lookAtCamera(900);
      }
    }, [mood, ready]);

    // Sync speaking flag & expressive teaching hand motions
    useEffect(() => {
      const head = headRef.current;
      if (!head || !ready) return;
      head.isSpeaking = isSpeaking;
      if (isSpeaking) {
        head.lookAtCamera(800);
        head.speakWithHands(120, 0.78);
      }
    }, [isSpeaking, ready]);

    // Real-time interactive nodding when the child is speaking into the microphone!
    useEffect(() => {
      const head = headRef.current;
      if (!head || !ready || isSpeaking) return;
      if (mood !== 'listening' && mood !== 'friendly') return;
      if (micLevel > 0.16) {
        const now = Date.now();
        if (now - lastNodTimeRef.current > 1650) {
          lastNodTimeRef.current = now;
          head.lookAtCamera(900);
          head.speakEmoji('🙂');
        }
      }
    }, [micLevel, mood, isSpeaking, ready]);

    // Imperative handle for LiveChineseTutorStage (audio bridge, gestures, studio MP3 lip-sync)
    useImperativeHandle(
      ref,
      () => ({
        getAudioBridge: () => ({
          audioCtx: headRef.current?.audioCtx ?? null,
          speechTapNode: headAudioRef.current ?? null,
        }),
        resumeAudio: async () => {
          const head = headRef.current;
          if (!head) return;
          head.start();
          if (head.audioCtx && head.audioCtx.state === 'suspended') {
            await head.audioCtx.resume().catch(() => {});
          }
        },
        playGesture: (gesture: TeacherGestureName, durationSec = 2.4) => {
          const head = headRef.current;
          if (!head || !ready) return;
          head.lookAtCamera(900);
          head.playGesture(gesture, durationSec, false, 650);
        },
        lookAtCard: () => {
          const head = headRef.current;
          const el = mountRef.current;
          if (!head || !el || !ready) return;
          const rect = el.getBoundingClientRect();
          const isDesktop = window.innerWidth >= 900;
          head.lookAt(
            isDesktop ? rect.right + 240 : rect.left + rect.width * 0.5,
            isDesktop ? rect.top + rect.height * 0.5 : rect.bottom + 180,
            1800
          );
          head.playGesture('side', 2.2, false, 650);
        },
        lookAtChild: () => {
          headRef.current?.lookAtCamera(1000);
        },
        playStandardAudioUrl: async (url: string): Promise<boolean> => {
          const head = headRef.current;
          if (!head || !head.audioCtx) return false;
          try {
            if (head.audioCtx.state === 'suspended') {
              await head.audioCtx.resume().catch(() => {});
            }
            if (stdAudioSourceRef.current) {
              try {
                stdAudioSourceRef.current.stop();
              } catch {}
              stdAudioSourceRef.current = null;
            }
            const resp = await fetch(url);
            if (!resp.ok) return false;
            const arr = await resp.arrayBuffer();
            const decoded = await head.audioCtx.decodeAudioData(arr);
            const src = head.audioCtx.createBufferSource();
            src.buffer = decoded;
            src.connect(head.audioCtx.destination);
            if (headAudioRef.current) {
              try {
                src.connect(headAudioRef.current);
              } catch {}
            }
            head.isSpeaking = true;
            head.lookAtCamera(900);
            head.speakWithHands(0, 0.8);
            stdAudioSourceRef.current = src;
            return await new Promise<boolean>((resolve) => {
              src.onended = () => {
                if (stdAudioSourceRef.current === src) {
                  stdAudioSourceRef.current = null;
                  if (!isSpeakingRef.current && headRef.current) {
                    headRef.current.isSpeaking = false;
                  }
                }
                resolve(true);
              };
              src.start(0);
            });
          } catch {
            return false;
          }
        },
      }),
      [ready]
    );

    // Interactive eye tracking on hover / touch move
    const handlePointerMove = useCallback((e: React.PointerEvent<HTMLDivElement>) => {
      const head = headRef.current;
      if (!head || !ready) return;
      head.lookAt(e.clientX, e.clientY, 550);
    }, [ready]);

    // Interactive tap: Chen Lo-si waves or gives thumbs up and smiles warmly!
    const handleTapStage = useCallback(
      (e: React.PointerEvent<HTMLDivElement>) => {
        const head = headRef.current;
        if (!head || !ready) return;
        head.lookAt(e.clientX, e.clientY, 700);
        head.setMood('happy');
        const g: TeacherGestureName = justGreeted ? 'thumbup' : 'handup';
        head.playGesture(g, 2.0, false, 550);
        head.speakEmoji('😊');
        setJustGreeted((v) => !v);
        onUserTapTeacher?.();
      },
      [ready, justGreeted, onUserTapTeacher]
    );

    if (webglFailed) {
      return (
        <div className="live-teacher-fallback-wrap">
          <AnimatedTeacherAvatar
            mood={mood}
            mouthLevel={mouthLevel}
            micLevel={micLevel}
            isSpeaking={isSpeaking}
            isListening={!isSpeaking && mood === 'listening'}
            isConnected={true}
            compact={compact}
          />
          {caption && <div className="live-caption-bubble">{caption}</div>}
        </div>
      );
    }

    const eq1 = Math.max(22, Math.min(100, Math.round(22 + mouthLevel * 85)));
    const eq2 = Math.max(26, Math.min(100, Math.round(26 + mouthLevel * 100)));
    const eq3 = Math.max(20, Math.min(100, Math.round(20 + mouthLevel * 78)));
    const eq4 = Math.max(24, Math.min(100, Math.round(24 + mouthLevel * 92)));

    const statusBadgeText =
      mood === 'praising' || mood === 'celebrating'
        ? '✨ 好叻呀！'
        : mood === 'hinting'
          ? '💡 睇下張字卡'
          : isSpeaking
            ? '🔊 陳老師講緊嘢'
            : mood === 'listening'
              ? micLevel > 0.14
                ? '🟢 聽到你讀緊啦！'
                : '👂 靜心聽你讀'
              : '👋 輕點陳老師打招呼';

    return (
      <div
        className={`teacher3d-stage mood-${mood} ${isSpeaking ? 'is-speaking' : ''} ${
          compact ? 'is-compact' : ''
        }`}
        onPointerMove={handlePointerMove}
        onPointerDown={handleTapStage}
      >
        {/* Warm sunlit Hong Kong Montessori classroom backdrop */}
        <div
          className="teacher3d-backdrop"
          style={{ backgroundImage: 'url(/assets/teacher/classroom_bg.webp)' }}
          aria-hidden="true"
        />
        <div className="teacher3d-vignette" aria-hidden="true" />

        {/* Real 3D Three.js / TalkingHead WebGL Canvas */}
        <div ref={mountRef} className="teacher3d-canvas-host" />

        {/* Loading overlay while 3D rig streams in (~1s) */}
        {!ready && (
          <div className="teacher3d-loading">
            <img
              src="/assets/teacher/chan_idle.webp"
              alt="陳老師準備中"
              className="teacher3d-loading-img"
            />
            <div className="teacher3d-loading-pill">
              正在開啟 3D 互動課室… {loadProgress > 0 ? `${loadProgress}%` : ''}
            </div>
          </div>
        )}

        {/* Top-left floating classroom status chip */}
        <div className={`teacher3d-status-chip ${isSpeaking ? 'speaking' : ''} ${micLevel > 0.14 ? 'hearing' : ''}`}>
          {statusBadgeText}
        </div>

        {/* Golden praise celebration sparkles */}
        {(mood === 'praising' || mood === 'celebrating') && (
          <div className="teacher3d-sparkles" aria-hidden="true">
            <span className="t3d-star s1">✦</span>
            <span className="t3d-star s2">★</span>
            <span className="t3d-star s3">✦</span>
            <span className="t3d-star s4">★</span>
          </div>
        )}

        {/* Floating frosted glass voice equalizer + Cantonese caption at bottom */}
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
  }
);

Teacher3DStage.displayName = 'Teacher3DStage';
