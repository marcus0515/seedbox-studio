declare module '@met4citizen/talkinghead' {
  export interface TalkingHeadOptions {
    ttsEndpoint?: string;
    lipsyncModules?: string[];
    lipsyncLang?: string;
    cameraView?: 'full' | 'mid' | 'upper' | 'head';
    cameraDistance?: number;
    cameraX?: number;
    cameraY?: number;
    cameraRotateX?: number;
    cameraRotateY?: number;
    cameraRotateEnable?: boolean;
    cameraPanEnable?: boolean;
    cameraZoomEnable?: boolean;
    lightAmbientColor?: number;
    lightAmbientIntensity?: number;
    lightDirectColor?: number;
    lightDirectIntensity?: number;
    lightDirectPhi?: number;
    lightDirectTheta?: number;
    lightSpotColor?: number;
    lightSpotIntensity?: number;
    mixerGainSpeech?: number;
    avatarMood?: string;
    modelPixelRatio?: number;
    modelFPS?: number;
    update?: (dt: number) => void;
    [key: string]: unknown;
  }

  export interface ShowAvatarOptions {
    url: string;
    body?: 'M' | 'F';
    avatarMood?: string;
    baseline?: Record<string, number>;
    [key: string]: unknown;
  }

  export class TalkingHead {
    audioCtx: AudioContext;
    audioSpeechGainNode: GainNode;
    audioReverbNode: AudioNode;
    mtAvatar: Record<string, { value?: number; newvalue?: number; needsUpdate?: boolean }>;
    opt: TalkingHeadOptions;
    isSpeaking: boolean;
    scene: unknown;
    armature: unknown;
    constructor(node: HTMLElement, options?: TalkingHeadOptions);
    showAvatar(
      avatar: ShowAvatarOptions,
      onProgress?: (ev: ProgressEvent) => void
    ): Promise<void>;
    start(): void;
    stop(): void;
    setMood(mood: string): void;
    playGesture(name: string, dur?: number, mirror?: boolean, ms?: number): void;
    stopGesture(ms?: number): void;
    speakEmoji(emoji: string): void;
    speakWithHands(delay?: number, prob?: number): void;
    lookAt(x: number | null, y: number | null, t?: number): void;
    lookAtCamera(t?: number): void;
    makeEyeContact(t?: number): void;
    setView(view: 'full' | 'mid' | 'upper' | 'head', opt?: Record<string, number>): void;
  }
}

declare module '@met4citizen/headaudio/modules/headaudio.mjs' {
  export class HeadAudio extends AudioWorkletNode {
    onvalue?: (key: string, value: number) => void;
    onstarted?: () => void;
    onended?: () => void;
    constructor(context: AudioContext, options?: Record<string, unknown>);
    loadModel(url: string): Promise<void>;
    update(dt: number): void;
  }
}
