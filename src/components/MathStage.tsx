import React, { useEffect, useMemo, useState } from 'react';
import type { MathConfig } from '../types';
import {
  playCantoneseNumber,
  playChimeGood,
  playRandomPraise,
  playSoftThud,
  playSystemPrompt,
  playWoodTap,
} from '../lib/audio';
import { awardRoundStamp, recordPracticeAttempt } from '../lib/storage';
import type { MathLangMode } from '../data/bilingualMath';
import { speakMathPrompt, stopMathSpeech } from '../lib/mathTutor';
import { FocusStage } from './FocusStage';
import { SpeakerIcon } from './MontessoriIcons';

export type MathWorldTopic =
  | 'week_auto'
  | 'train_seq'
  | 'birds_bond'
  | 'pond_story'
  | 'compare_all'
  | 'compare_weight'
  | 'compare_length'
  | 'compare_height'
  | 'compare_size'
  | 'compare_quantity'
  | 'bus_queue'
  | 'shapes'
  | 'patterns'
  | 'garden_count';

interface MathStageProps {
  deckId: string;
  deckTitle: string;
  topic: MathWorldTopic;
  config?: MathConfig;
  mathLang?: MathLangMode;
  roundSize: number;
  showBreathingBreak?: boolean;
  onRoundFinished?: () => void;
  onExit: () => void;
}

type CompareSubtype = 'weight' | 'length' | 'height' | 'size' | 'quantity';
type ShapeKind = 'circle' | 'triangle' | 'square' | 'rectangle' | 'star';
type PatternItem = { shape: 'circle' | 'square' | 'triangle' | 'star'; color: string; label: string };

type AnimatedMathTask =
  | {
      kind: 'train';
      direction: 'forward' | 'backward';
      nums: number[];
      missingIdx: number;
      answer: number;
      choices: number[];
      audioPrompt: string;
    }
  | {
      kind: 'birds_bond';
      total: number;
      leftStay: number;
      rightFly: number;
      askSide: 'left' | 'right';
      answer: number;
      choices: number[];
    }
  | {
      kind: 'pond_story';
      op: 'add' | 'sub';
      startCount: number;
      delta: number;
      answer: number;
      choices: number[];
    }
  | {
      kind: 'compare';
      subtype: CompareSubtype;
      askMore: boolean;
      leftVal: number;
      rightVal: number;
      promptZh: string;
      audioPrompt: string;
    }
  | {
      kind: 'bus_queue';
      animals: { id: string; name: string; color: string }[];
      askType: 'front' | 'back' | 'middle';
      answerId: string;
      promptZh: string;
      audioPrompt: string;
    }
  | {
      kind: 'shapes';
      target: ShapeKind;
      targetName: string;
      choices: { kind: ShapeKind; name: string; color: string }[];
    }
  | {
      kind: 'patterns';
      sequence: PatternItem[];
      answer: PatternItem;
      choices: PatternItem[];
      ruleHint: string;
    }
  | {
      kind: 'garden_count';
      target: number;
      choices: number[];
    };

function randInt(lo: number, hi: number): number {
  return lo + Math.floor(Math.random() * (hi - lo + 1));
}

function shuffle<T>(arr: T[]): T[] {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

function numChoices(answer: number, lo: number, hi: number): number[] {
  const safeLo = Math.min(lo, answer);
  const safeHi = Math.max(hi, safeLo + 3, answer);
  const s = new Set<number>([answer]);
  let guard = 0;
  while (s.size < 4 && guard < 60) {
    guard++;
    const cand = Math.max(safeLo, Math.min(safeHi, answer + randInt(-3, 3)));
    s.add(cand);
  }
  for (let n = safeLo; n <= safeHi && s.size < 4; n++) {
    s.add(n);
  }
  return shuffle([...s]);
}

const SHAPE_BANK: { kind: ShapeKind; name: string; color: string }[] = [
  { kind: 'circle', name: '圓形', color: '#C75138' },
  { kind: 'triangle', name: '三角形', color: '#C48322' },
  { kind: 'square', name: '正方形', color: '#2A5985' },
  { kind: 'rectangle', name: '長方形', color: '#357554' },
  { kind: 'star', name: '星形', color: '#7A4E65' },
];

const PATTERN_TOKENS: PatternItem[] = [
  { shape: 'circle', color: '#C75138', label: '紅圓形' },
  { shape: 'square', color: '#2A5985', label: '藍正方形' },
  { shape: 'triangle', color: '#C48322', label: '黃三角形' },
  { shape: 'star', color: '#357554', label: '綠星形' },
];

const QUEUE_ANIMALS = [
  { id: 'rabbit', name: '小兔', color: '#E8B8A8' },
  { id: 'cat', name: '小貓', color: '#E6BC6E' },
  { id: 'bear', name: '小熊', color: '#B88962' },
  { id: 'duck', name: '小鴨', color: '#F0CF57' },
];

function makeSingleTask(kind: AnimatedMathTask['kind'], config?: MathConfig, forcedCompare?: CompareSubtype): AnimatedMathTask {
  const maxNum = Math.min(config?.countMax ?? config?.maxNumber ?? 20, 50);
  const bonds = config?.bonds && config.bonds.length > 0 ? config.bonds : [config?.bond ?? 5];

  if (kind === 'train') {
    const dir: 'forward' | 'backward' =
      config?.direction === 'backward'
        ? 'backward'
        : config?.direction === 'both'
        ? Math.random() < 0.5
          ? 'forward'
          : 'backward'
        : 'forward';
    const start = randInt(1, Math.max(5, maxNum - 4));
    const asc = [start, start + 1, start + 2, start + 3, start + 4];
    const nums = dir === 'backward' ? [...asc].reverse() : asc;
    const missingIdx = randInt(1, 3);
    const answer = nums[missingIdx];
    return {
      kind: 'train',
      direction: dir,
      nums,
      missingIdx,
      answer,
      choices: numChoices(answer, 1, Math.max(10, maxNum)),
      audioPrompt: dir === 'backward' ? 'math_train_bwd' : 'math_train_fwd',
    };
  }

  if (kind === 'birds_bond') {
    const validBonds = bonds.filter((b) => b >= 3 && b <= 10);
    const total = validBonds.length > 0 ? validBonds[randInt(0, validBonds.length - 1)] : randInt(4, 8);
    const rightFly = randInt(1, total - 1);
    const leftStay = total - rightFly;
    const askSide: 'left' | 'right' = Math.random() < 0.5 ? 'left' : 'right';
    const answer = askSide === 'left' ? leftStay : rightFly;
    return {
      kind: 'birds_bond',
      total,
      leftStay,
      rightFly,
      askSide,
      answer,
      choices: numChoices(answer, 1, total),
    };
  }

  if (kind === 'pond_story') {
    const op: 'add' | 'sub' = Math.random() < 0.55 ? 'add' : 'sub';
    if (op === 'add') {
      const startCount = randInt(2, 5);
      const delta = randInt(1, 4);
      const answer = startCount + delta;
      return { kind: 'pond_story', op, startCount, delta, answer, choices: numChoices(answer, 2, 10) };
    } else {
      const startCount = randInt(4, 8);
      const delta = randInt(1, startCount - 1);
      const answer = startCount - delta;
      return { kind: 'pond_story', op, startCount, delta, answer, choices: numChoices(answer, 1, 8) };
    }
  }

  if (kind === 'compare') {
    const allowed: CompareSubtype[] = forcedCompare
      ? [forcedCompare]
      : config?.concepts && config.concepts.length > 0
      ? (config.concepts.filter((c) => ['weight', 'length', 'height', 'size', 'quantity'].includes(c)) as CompareSubtype[])
      : config?.height
      ? ['height']
      : ['weight', 'length', 'height', 'size', 'quantity'];
    const subtype: CompareSubtype = allowed.length > 0 ? allowed[randInt(0, allowed.length - 1)] : 'weight';
    const askMore = Math.random() < 0.55;
    let a = randInt(2, 6);
    let b = randInt(2, 6);
    for (let guard = 0; Math.abs(a - b) < 2 && guard < 30; guard++) {
      a = randInt(1, 6);
      b = randInt(1, 6);
    }
    if (Math.abs(a - b) < 2) { a = 2; b = 5; }
    const copy: Record<CompareSubtype, [string, string, string, string]> = {
      weight: ['邊一邊比較重（Heavy）？直接拍落搖搖板！', 'math_seesaw_heavy', '邊一邊比較輕（Light）？直接拍落搖搖板！', 'math_seesaw_light'],
      length: ['邊一支鉛筆比較長（Longest）？直接拍落去！', 'math_length_long', '邊一支鉛筆比較短（Shortest）？直接拍落去！', 'math_length_short'],
      height: ['邊一座積木塔比較高（Tall）？直接拍落去！', 'math_height_tall', '邊一座積木塔比較矮（Short）？直接拍落去！', 'math_height_short'],
      size: ['邊一個氣球比較大（Biggest）？直接拍落去！', 'math_size_big', '邊一個氣球比較細（Smallest）？直接拍落去！', 'math_size_small'],
      quantity: ['邊一樽波子比較多（More）？直接拍落去！', 'math_qty_more', '邊一樽波子比較少（Less）？直接拍落去！', 'math_qty_less'],
    };
    const [hiT, hiA, loT, loA] = copy[subtype];
    return {
      kind: 'compare',
      subtype,
      askMore,
      leftVal: a,
      rightVal: b,
      promptZh: askMore ? hiT : loT,
      audioPrompt: askMore ? hiA : loA,
    };
  }

  if (kind === 'bus_queue') {
    const animals = shuffle(QUEUE_ANIMALS).slice(0, 3);
    const askType: 'front' | 'back' | 'middle' = (['front', 'middle', 'back'] as const)[randInt(0, 2)];
    const answerId = askType === 'front' ? animals[0].id : askType === 'middle' ? animals[1].id : animals[2].id;
    const prompts = {
      front: ['邊隻動物排喺「最前面」（最貼近校車）？直接拍落佢！', 'math_queue_front'],
      middle: ['邊隻動物排喺「正中間」？直接拍落佢！', 'math_queue_mid'],
      back: ['邊隻動物排喺「最後面」？直接拍落佢！', 'math_queue_back'],
    };
    return {
      kind: 'bus_queue',
      animals,
      askType,
      answerId,
      promptZh: prompts[askType][0],
      audioPrompt: prompts[askType][1],
    };
  }

  if (kind === 'shapes') {
    const picks = shuffle(SHAPE_BANK).slice(0, 4);
    const targetObj = picks[0];
    return {
      kind: 'shapes',
      target: targetObj.kind,
      targetName: targetObj.name,
      choices: shuffle(picks),
    };
  }

  if (kind === 'patterns') {
    const toks = shuffle(PATTERN_TOKENS);
    const patType = randInt(0, 2);
    let seq: PatternItem[];
    let answer: PatternItem;
    let ruleHint: string;
    if (patType === 0) {
      // A B A B A [B]
      seq = [toks[0], toks[1], toks[0], toks[1], toks[0]];
      answer = toks[1];
      ruleHint = 'A · B · A · B 輪流出現';
    } else if (patType === 1) {
      // A A B A A [B]
      seq = [toks[0], toks[0], toks[1], toks[0], toks[0]];
      answer = toks[1];
      ruleHint = '兩個一樣，再跟一個唔同（A · A · B）';
    } else {
      // A B C A B [C]
      seq = [toks[0], toks[1], toks[2], toks[0], toks[1]];
      answer = toks[2];
      ruleHint = '三個一組重複出現（A · B · C）';
    }
    return {
      kind: 'patterns',
      sequence: seq,
      answer,
      choices: shuffle(toks.slice(0, 3)),
      ruleHint,
    };
  }

  // garden_count
  const target = randInt(4, Math.min(12, Math.max(6, maxNum)));
  return {
    kind: 'garden_count',
    target,
    choices: numChoices(target, 2, 14),
  };
}

function buildStrictRound(topic: MathWorldTopic, config: MathConfig | undefined, roundSize: number): AnimatedMathTask[] {
  if (topic === 'train_seq') return Array.from({ length: roundSize }, () => makeSingleTask('train', config));
  if (topic === 'birds_bond') return Array.from({ length: roundSize }, () => makeSingleTask('birds_bond', config));
  if (topic === 'pond_story') return Array.from({ length: roundSize }, () => makeSingleTask('pond_story', config));
  if (topic === 'compare_all') {
    const subs: CompareSubtype[] = ['weight', 'length', 'height', 'size', 'quantity'];
    return Array.from({ length: roundSize }, (_, i) => makeSingleTask('compare', config, subs[i % subs.length]));
  }
  if (topic === 'compare_weight') return Array.from({ length: roundSize }, () => makeSingleTask('compare', config, 'weight'));
  if (topic === 'compare_length') return Array.from({ length: roundSize }, () => makeSingleTask('compare', config, 'length'));
  if (topic === 'compare_height') return Array.from({ length: roundSize }, () => makeSingleTask('compare', config, 'height'));
  if (topic === 'compare_size') return Array.from({ length: roundSize }, () => makeSingleTask('compare', config, 'size'));
  if (topic === 'compare_quantity') return Array.from({ length: roundSize }, () => makeSingleTask('compare', config, 'quantity'));
  if (topic === 'bus_queue') return Array.from({ length: roundSize }, () => makeSingleTask('bus_queue', config));
  if (topic === 'shapes') return Array.from({ length: roundSize }, () => makeSingleTask('shapes', config));
  if (topic === 'patterns') return Array.from({ length: roundSize }, () => makeSingleTask('patterns', config));
  if (topic === 'garden_count') return Array.from({ length: roundSize }, () => makeSingleTask('garden_count', config));

  // STRICT SCHOOL WEEK AUTO-MAPPING: ONLY generate scenes that actually belong to this exact week!
  const t = config?.type;
  if (t === 'counting') return Array.from({ length: roundSize }, () => makeSingleTask('garden_count', config));
  if (t === 'compare_size') return Array.from({ length: roundSize }, () => makeSingleTask('compare', config, 'size'));
  if (t === 'compare_height' || t === 'higher_lower') return Array.from({ length: roundSize }, () => makeSingleTask('compare', config, 'height'));
  if (t === 'compare_length') return Array.from({ length: roundSize }, () => makeSingleTask('compare', config, 'length'));
  if (t === 'position') return Array.from({ length: roundSize }, () => makeSingleTask('bus_queue', config));
  if (t === 'shapes') return Array.from({ length: roundSize }, () => makeSingleTask('shapes', config));
  if (t === 'ordering') return Array.from({ length: roundSize }, () => makeSingleTask('train', config));

  // K2 School Weeks: strictly combine ONLY this week's real objectives!
  const plan: { kind: AnimatedMathTask['kind']; cmp?: CompareSubtype }[] = [];
  if (config?.direction) plan.push({ kind: 'train' });
  if ((config?.bonds && config.bonds.length > 0) || (config?.bond && config.bond >= 3)) {
    plan.push({ kind: 'birds_bond' });
  }
  if (config?.concepts && config.concepts.length > 0) {
    for (const c of config.concepts) {
      if (['weight', 'length', 'height', 'size', 'quantity'].includes(c)) {
        plan.push({ kind: 'compare', cmp: c as CompareSubtype });
      }
    }
  } else if (config?.height) {
    plan.push({ kind: 'compare', cmp: 'height' });
  }
  if (plan.length < 2) plan.push({ kind: 'garden_count' });

  return Array.from({ length: roundSize }, (_, i) => {
    const slot = plan[i % plan.length];
    return makeSingleTask(slot.kind, config, slot.cmp);
  });
}

/* Crisp SVG helper for geometric shapes */
const GeoShapeSvg: React.FC<{ kind: ShapeKind; color: string; size?: number }> = ({ kind, color, size = 62 }) => (
  <svg width={size} height={size} viewBox="0 0 80 80" aria-hidden="true">
    {kind === 'circle' && <circle cx="40" cy="40" r="30" fill={color} stroke="rgba(42,32,23,0.22)" strokeWidth="3" />}
    {kind === 'square' && <rect x="13" y="13" width="54" height="54" rx="6" fill={color} stroke="rgba(42,32,23,0.22)" strokeWidth="3" />}
    {kind === 'rectangle' && <rect x="6" y="21" width="68" height="38" rx="6" fill={color} stroke="rgba(42,32,23,0.22)" strokeWidth="3" />}
    {kind === 'triangle' && <polygon points="40,10 72,68 8,68" fill={color} stroke="rgba(42,32,23,0.22)" strokeWidth="3" strokeLinejoin="round" />}
    {kind === 'star' && (
      <polygon
        points="40,8 49,29 72,31 54,46 60,69 40,56 20,69 26,46 8,31 31,29"
        fill={color}
        stroke="rgba(42,32,23,0.22)"
        strokeWidth="2.5"
        strokeLinejoin="round"
      />
    )}
  </svg>
);

/* Crisp SVG cute vector animal for bus queue */
const QueueAnimalSvg: React.FC<{ id: string; color: string }> = ({ id, color }) => (
  <svg width="74" height="74" viewBox="0 0 80 80" aria-hidden="true">
    {id === 'rabbit' && (
      <>
        <ellipse cx="30" cy="18" rx="7" ry="16" fill={color} stroke="#6E5242" strokeWidth="2.5" />
        <ellipse cx="50" cy="18" rx="7" ry="16" fill={color} stroke="#6E5242" strokeWidth="2.5" />
      </>
    )}
    {id === 'cat' && (
      <>
        <polygon points="18,34 24,14 36,28" fill={color} stroke="#6E5242" strokeWidth="2.5" strokeLinejoin="round" />
        <polygon points="62,34 56,14 44,28" fill={color} stroke="#6E5242" strokeWidth="2.5" strokeLinejoin="round" />
      </>
    )}
    {id === 'bear' && (
      <>
        <circle cx="22" cy="24" r="9" fill={color} stroke="#5D4029" strokeWidth="2.5" />
        <circle cx="58" cy="24" r="9" fill={color} stroke="#5D4029" strokeWidth="2.5" />
      </>
    )}
    <circle cx="40" cy="46" r="24" fill={color} stroke="#5D4029" strokeWidth="2.5" />
    <circle cx="31" cy="42" r="3.2" fill="#2A2017" />
    <circle cx="49" cy="42" r="3.2" fill="#2A2017" />
    {id === 'duck' ? (
      <ellipse cx="40" cy="52" rx="10" ry="5.5" fill="#DF7832" stroke="#8C4312" strokeWidth="2" />
    ) : (
      <path d="M 35 52 Q 40 57 45 52" fill="none" stroke="#2A2017" strokeWidth="2.5" strokeLinecap="round" />
    )}
  </svg>
);

export const MathStage: React.FC<MathStageProps> = ({
  deckId,
  deckTitle,
  topic,
  config,
  mathLang = 'en',
  roundSize,
  showBreathingBreak = false,
  onRoundFinished,
  onExit,
}) => {
  const [seed, setSeed] = useState(0);
  const [animKey, setAnimKey] = useState(0);
  const tasks = useMemo(() => buildStrictRound(topic, config, roundSize), [topic, config, roundSize, seed]);
  const [index, setIndex] = useState(0);
  const [completed, setCompleted] = useState(0);
  const [done, setDone] = useState(false);

  const [solved, setSolved] = useState(false);
  const [retryKey, setRetryKey] = useState<string | null>(null);
  const [pickedBerries, setPickedBerries] = useState<number[]>([]);
  const [showVisualGuide, setShowVisualGuide] = useState(false);
  const [whisper, setWhisper] = useState<{ text: string; tone?: 'good' | 'retry' }>({
    text: 'Listen carefully and tap the right answer!',
  });

  const task = tasks[index];

  useEffect(() => {
    setIndex(0);
    setCompleted(0);
    setDone(false);
  }, [seed]);

  useEffect(() => {
    if (!task || done) return;
    setSolved(false);
    setRetryKey(null);
    setPickedBerries([]);
    setShowVisualGuide(false);
    setAnimKey((k) => k + 1);

    let textEn = '';
    let textZh = '';

    if (task.kind === 'train') {
      textEn =
        task.direction === 'backward'
          ? 'Count backwards! Which number is missing on the train?'
          : 'Count forwards! Which number is missing on the train?';
      textZh =
        task.direction === 'backward'
          ? '倒數小火車：由大數到細，邊一卡車廂唔見咗？'
          : '順數小火車：由細數到大，邊一卡車廂唔見咗？';
    } else if (task.kind === 'birds_bond') {
      textEn =
        task.askSide === 'left'
          ? `There are ${task.total} birds. ${task.rightFly} fly away. How many birds stay on the left?`
          : `There are ${task.total} birds altogether. ${task.leftStay} stay on the left. How many fly to the right?`;
      textZh =
        task.askSide === 'left'
          ? `原本有 ${task.total} 隻小鳥，${task.rightFly} 隻飛咗去右邊樹，左邊剩幾多隻？`
          : `總共有 ${task.total} 隻小鳥，左邊留低 ${task.leftStay} 隻，飛咗幾多隻去右邊？`;
    } else if (task.kind === 'pond_story') {
      textEn =
        task.op === 'add'
          ? `There are ${task.startCount} frogs. ${task.delta} more hop on. How many frogs altogether?`
          : `There are ${task.startCount} frogs. ${task.delta} hop away. How many frogs are left?`;
      textZh =
        task.op === 'add'
          ? `荷葉原本有 ${task.startCount} 隻青蛙，跳多 ${task.delta} 隻上嚟，一共幾多隻？`
          : `荷葉原本有 ${task.startCount} 隻青蛙，跳走咗 ${task.delta} 隻，仲剩幾多隻？`;
    } else if (task.kind === 'compare') {
      const enMap: Record<CompareSubtype, [string, string]> = {
        weight: ['Which side is heavier? Tap the heavy side!', 'Which side is lighter? Tap the light side!'],
        length: ['Which pencil is longer? Tap the longest pencil!', 'Which pencil is shorter? Tap the shortest pencil!'],
        height: ['Which tower is taller? Tap the tall tower!', 'Which tower is shorter? Tap the short tower!'],
        size: ['Which balloon is bigger? Tap the biggest balloon!', 'Which balloon is smaller? Tap the smallest balloon!'],
        quantity: ['Which jar has more marbles? Tap more!', 'Which jar has fewer marbles? Tap less!'],
      };
      textEn = task.askMore ? enMap[task.subtype][0] : enMap[task.subtype][1];
      textZh = task.promptZh;
    } else if (task.kind === 'bus_queue') {
      textEn =
        task.askType === 'front'
          ? 'Which animal is in front, closest to the bus? Tap it!'
          : task.askType === 'middle'
            ? 'Which animal is in the middle? Tap it!'
            : 'Which animal is at the back of the queue? Tap it!';
      textZh = task.promptZh;
    } else if (task.kind === 'shapes') {
      const shapeEn: Record<ShapeKind, string> = {
        circle: 'circle',
        triangle: 'triangle',
        square: 'square',
        rectangle: 'rectangle',
        star: 'star',
      };
      textEn = `Look at the wooden frame! Which shape is the ${shapeEn[task.target]}?`;
      textZh = `睇下中間個木框，邊一塊係「${task.targetName}」？`;
    } else if (task.kind === 'patterns') {
      textEn = 'Look at the bead pattern! Which bead comes next?';
      textZh = '睇下彩珠嘅排列規律，下一粒應該放邊一粒？';
    } else if (task.kind === 'garden_count') {
      textEn = 'Tap each strawberry to count them, then choose the total!';
      textZh = '逐粒點士多啤梨摘入木籃，再拍出總數！';
    }

    const displayWhisper =
      mathLang === 'zh' ? textZh : mathLang === 'both' ? `${textEn}（${textZh}）` : textEn;
    setWhisper({ text: displayWhisper });

    // Auto-read aloud immediately (English-first via Miss Emma, or Cantonese if mathLang === 'zh')!
    const speakLang: 'en' | 'zh' = mathLang === 'zh' ? 'zh' : 'en';
    const speakText = speakLang === 'en' ? textEn : textZh;
    const timer = window.setTimeout(() => {
      void speakMathPrompt(speakText, speakLang, 1.04);
    }, 120);

    return () => {
      window.clearTimeout(timer);
      stopMathSpeech();
    };
  }, [index, task, done, mathLang]);

  const speakCurrentQuestion = () => {
    if (!task) return;
    playWoodTap();
    const speakLang: 'en' | 'zh' = mathLang === 'zh' ? 'zh' : 'en';
    const cleanText = whisper.text.split('（')[0].trim();
    if (cleanText) {
      void speakMathPrompt(cleanText, speakLang, 1.04);
      return;
    }
    if (task.kind === 'train') playSystemPrompt(task.audioPrompt);
    else if (task.kind === 'birds_bond') playSystemPrompt('math_birds');
    else if (task.kind === 'pond_story') playSystemPrompt(task.op === 'add' ? 'math_pond_add' : 'math_pond_sub');
    else if (task.kind === 'compare') playSystemPrompt(task.audioPrompt);
    else if (task.kind === 'bus_queue') playSystemPrompt(task.audioPrompt);
    else if (task.kind === 'shapes') playSystemPrompt('math_shapes');
    else if (task.kind === 'patterns') playSystemPrompt('math_pattern');
    else if (task.kind === 'garden_count') playSystemPrompt('math_garden');
  };

  const replayAnimation = () => {
    playWoodTap();
    setAnimKey((k) => k + 1);
  };

  const succeed = (label: string, goodMsg: string) => {
    if (solved) return;
    setSolved(true);
    const isZh = mathLang === 'zh';
    const okText = isZh ? goodMsg : 'Well done! You got it right!';
    setWhisper({ text: okText, tone: 'good' });
    playChimeGood();
    if (isZh) {
      playRandomPraise('yue');
    } else {
      void speakMathPrompt('Well done! Spot on!', 'en', 1.08);
    }
    recordPracticeAttempt({
      mode: `math_${task?.kind}`,
      deckId,
      deckTitle,
      domain: 'math',
      itemKey: `math:${deckId}:${label}`,
      itemLabel: label,
      correct: true,
    });

    const nextDone = completed + 1;
    setCompleted(nextDone);
    setTimeout(() => {
      if (index + 1 >= tasks.length) {
        setDone(true);
        awardRoundStamp('math', deckTitle, '數');
        onRoundFinished?.();
      } else {
        setIndex(index + 1);
      }
    }, 1500);
  };

  const failAttempt = (key: string, hintMsg: string) => {
    playSoftThud();
    setRetryKey(key);
    setShowVisualGuide(true);
    const isZh = mathLang === 'zh';

    let whyEn = 'Not quite! Look closely and have another try!';
    if (task?.kind === 'compare') {
      const map: Record<CompareSubtype, [string, string]> = {
        weight: [
          'Not that side! Look at the seesaw — the heavier side pushes DOWN low! Tap the lower side!',
          'Not that side! Look at the seesaw — the lighter side goes UP high! Tap the higher side!',
        ],
        length: [
          'Not that one! Look at the ends — the longest pencil reaches the furthest!',
          'Not that one! Look at the ends — the shortest pencil stops earlier!',
        ],
        height: [
          'Not that one! Look up top — the taller tower reaches higher!',
          'Not that one! Look up top — the shorter tower is lower!',
        ],
        size: [
          'Not that balloon! Look closely — the biggest balloon takes up more space!',
          'Not that balloon! Look closely — the smallest balloon is much tinier!',
        ],
        quantity: [
          'Not that jar! Count the marbles inside — look for the jar with more marbles!',
          'Not that jar! Count the marbles inside — look for the jar with fewer marbles!',
        ],
      };
      whyEn = task.askMore ? map[task.subtype][0] : map[task.subtype][1];
    } else if (task?.kind === 'shapes') {
      whyEn = 'Not that shape! Look at the sides and corners of the shape in the middle frame!';
    } else if (task?.kind === 'patterns') {
      whyEn = 'Not quite! Say the pattern out loud one by one to hear which bead comes next!';
    } else if (task?.kind === 'bus_queue') {
      whyEn =
        task.askType === 'front'
          ? 'Not that one! The animal in front is closest to the yellow bus!'
          : task.askType === 'middle'
            ? 'Not that one! The middle animal has one friend in front and one behind!'
            : 'Not that one! The animal at the back is the furthest from the bus!';
    }

    const displayHint = isZh ? hintMsg : mathLang === 'both' ? `${whyEn}（${hintMsg}）` : whyEn;
    setWhisper({ text: displayHint, tone: 'retry' });

    // NEVER play Cantonese retry in English mode — speak clear explanation in active language!
    if (isZh) {
      void speakMathPrompt(hintMsg, 'zh', 1.04);
    } else {
      void speakMathPrompt(whyEn, 'en', 1.04);
    }
    setTimeout(() => setRetryKey(null), 550);
  };

  return (
    <FocusStage
      title={deckTitle}
      accent="var(--wood-math)"
      accentLip="var(--wood-math-lip)"
      accentSoft="var(--wood-math-soft)"
      totalBeads={tasks.length}
      completedBeads={completed}
      done={done}
      stampIcon="數"
      audioLang={mathLang === 'zh' ? 'yue' : 'en'}
      summaryText={
        mathLang === 'zh'
          ? `好專心完成咗「${deckTitle}」全部 ${tasks.length} 個動畫數學挑戰！`
          : `Well done! You finished all ${tasks.length} challenges in ${deckTitle}!`
      }
      showBreathingBreak={showBreathingBreak}
      onExit={onExit}
      onPlayAgain={() => setSeed((s) => s + 1)}
    >
      {task && (
        <div className="stage-prompt-row" style={{ width: '100%' }}>
          <button className="wood-btn soft sm" onClick={speakCurrentQuestion}>
            <SpeakerIcon size={18} /> 聽題目
          </button>
          <span className={`whisper-bar${whisper.tone ? ` ${whisper.tone}` : ''}`}>{whisper.text}</span>
          <button className="wood-btn sm" onClick={replayAnimation}>
            重播動畫
          </button>
        </div>
      )}

      {/* ================================================================
          WORLD 1: ANIMATED COUNTING TRAIN (順數 / 倒數)
          ================================================================ */}
      {task?.kind === 'train' && (
        <>
          <div key={`tr-${animKey}`} className="math-anim-stage anim-train-enter">
            <svg viewBox="0 0 640 190" style={{ width: '100%', maxWidth: 640, height: 'auto' }}>
              {/* Wooden Railway Track */}
              <line x1="16" y1="160" x2="624" y2="160" stroke="#9B7E58" strokeWidth="6" strokeLinecap="round" />
              {Array.from({ length: 18 }).map((_, i) => (
                <rect key={i} x={24 + i * 34} y="158" width="12" height="10" rx="2" fill="#B89B72" />
              ))}

              {/* Puffing Steam Clouds */}
              <circle className="anim-steam-1" cx="72" cy="48" r="10" fill="#FFFDF8" opacity="0.85" />
              <circle className="anim-steam-2" cx="92" cy="34" r="14" fill="#FFFDF8" opacity="0.65" />

              {/* Locomotive Engine */}
              <g>
                <rect x="26" y="88" width="84" height="54" rx="10" fill="#B84630" stroke="#7E2A1A" strokeWidth="2.5" />
                <rect x="64" y="56" width="44" height="36" rx="6" fill="#C95E47" stroke="#7E2A1A" strokeWidth="2.5" />
                <rect x="74" y="64" width="24" height="18" rx="4" fill="#FDF4DB" />
                <rect x="38" y="64" width="16" height="24" rx="3" fill="#2A2017" />
                <circle cx="48" cy="146" r="13" fill="#2A2017" stroke="#D49B2A" strokeWidth="3" />
                <circle cx="92" cy="146" r="13" fill="#2A2017" stroke="#D49B2A" strokeWidth="3" />
              </g>

              {/* 5 Numbered Carriages */}
              {task.nums.map((n, i) => {
                const x = 128 + i * 98;
                const isMissing = i === task.missingIdx && !solved;
                const carColors = ['#2A5985', '#357554', '#C48322', '#7A4E65', '#267378'];
                const fill = isMissing ? '#FFFDF8' : carColors[i % carColors.length];
                return (
                  <g key={i}>
                    <line x1={x - 18} y1="126" x2={x} y2="126" stroke="#5A4632" strokeWidth="4" />
                    <rect
                      x={x}
                      y="78"
                      width="82"
                      height="64"
                      rx="12"
                      fill={fill}
                      stroke={isMissing ? '#C75138' : 'rgba(42,32,23,0.3)'}
                      strokeWidth={isMissing ? '3.5' : '2.5'}
                      strokeDasharray={isMissing ? '7 5' : undefined}
                    />
                    <text
                      x={x + 41}
                      y="120"
                      textAnchor="middle"
                      fontFamily="Andika, sans-serif"
                      fontSize="30"
                      fontWeight="700"
                      fill={isMissing ? '#C75138' : '#FFFDF8'}
                    >
                      {isMissing ? '?' : n}
                    </text>
                    <circle cx={x + 22} cy="148" r="11" fill="#2A2017" stroke="#D49B2A" strokeWidth="2.5" />
                    <circle cx={x + 60} cy="148" r="11" fill="#2A2017" stroke="#D49B2A" strokeWidth="2.5" />
                  </g>
                );
              })}
            </svg>
          </div>

          <div className="choice-grid cols-4">
            {task.choices.map((n) => (
              <button
                key={n}
                className={`choice-tile font-en${solved && n === task.answer ? ' correct' : ''}${
                  retryKey === String(n) ? ' retry' : ''
                }`}
                onClick={() =>
                  n === task.answer
                    ? succeed(`火車數列 ${task.answer}`, `答啱喇！火車車廂係 ${task.answer} 號！`)
                    : failAttempt(String(n), `再睇下前後兩卡數字（${task.nums[task.missingIdx - 1]} 同 ${task.nums[task.missingIdx + 1]}），中間應該係幾多？`)
                }
              >
                {n}
              </button>
            ))}
          </div>
        </>
      )}

      {/* ================================================================
          WORLD 2: FLYING BIRDS NUMBER BONDS STORY (分與合動畫故事)
          ================================================================ */}
      {task?.kind === 'birds_bond' && (
        <>
          <div key={`bd-${animKey}`} className="math-anim-stage">
            <svg viewBox="0 0 600 220" style={{ width: '100%', maxWidth: 600, height: 'auto' }}>
              {/* Left Tree & Right Tree */}
              <rect x="115" y="135" width="22" height="72" rx="6" fill="#8F6A44" />
              <ellipse cx="126" cy="108" rx="88" ry="58" fill="#B8D4B8" stroke="#6E9E76" strokeWidth="2.5" />
              <line x1="60" y1="126" x2="195" y2="126" stroke="#7A5634" strokeWidth="6" strokeLinecap="round" />

              <rect x="463" y="135" width="22" height="72" rx="6" fill="#8F6A44" />
              <ellipse cx="474" cy="108" rx="88" ry="58" fill="#C9DEC2" stroke="#6E9E76" strokeWidth="2.5" />
              <line x1="405" y1="126" x2="540" y2="126" stroke="#7A5634" strokeWidth="6" strokeLinecap="round" />

              {/* Number Bond Cherry Diagram in Center */}
              <line x1="300" y1="44" x2="246" y2="108" stroke="#8C7354" strokeWidth="3.5" />
              <line x1="300" y1="44" x2="354" y2="108" stroke="#8C7354" strokeWidth="3.5" />
              <circle cx="300" cy="40" r="24" fill="#357554" stroke="#1E4D35" strokeWidth="2.5" />
              <text x="300" y="49" textAnchor="middle" fill="#FFFDF8" fontSize="24" fontWeight="700" fontFamily="Andika, sans-serif">
                {task.total}
              </text>
              <circle cx="246" cy="112" r="21" fill="#FFFDF8" stroke="#B84630" strokeWidth="3" />
              <text x="246" y="120" textAnchor="middle" fill="#B84630" fontSize="22" fontWeight="700" fontFamily="Andika, sans-serif">
                {task.askSide === 'left' && !solved ? '?' : task.leftStay}
              </text>
              <circle cx="354" cy="112" r="21" fill="#FFFDF8" stroke="#255582" strokeWidth="3" />
              <text x="354" y="120" textAnchor="middle" fill="#255582" fontSize="22" fontWeight="700" fontFamily="Andika, sans-serif">
                {task.askSide === 'right' && !solved ? '?' : task.rightFly}
              </text>

              {/* Left Branch Staying Birds */}
              {Array.from({ length: task.leftStay }).map((_, i) => {
                const bx = 74 + (i % 4) * 32;
                const by = i < 4 ? 114 : 84;
                return (
                  <g key={`l-${i}`}>
                    <ellipse cx={bx} cy={by} rx="11" ry="9" fill="#C75138" />
                    <circle cx={bx + 7} cy={by - 6} r="6.5" fill="#C75138" />
                    <polygon points={`${bx + 13},${by - 7} ${bx + 19},${by - 5} ${bx + 13},${by - 3}`} fill="#E8B03C" />
                    <circle cx={bx + 9} cy={by - 7} r="1.4" fill="#FFF" />
                  </g>
                );
              })}

              {/* Animated Flying Birds arriving on Right Branch! */}
              {Array.from({ length: task.rightFly }).map((_, i) => {
                const bx = 424 + (i % 4) * 32;
                const by = i < 4 ? 114 : 84;
                return (
                  <g
                    key={`r-${i}`}
                    className="anim-bird-fly"
                    style={{ animationDelay: `${i * 0.16}s` }}
                  >
                    <ellipse cx={bx} cy={by} rx="11" ry="9" fill="#2A5985" />
                    <circle cx={bx - 7} cy={by - 6} r="6.5" fill="#2A5985" />
                    <polygon points={`${bx - 13},${by - 7} ${bx - 19},${by - 5} ${bx - 13},${by - 3}`} fill="#E8B03C" />
                    <circle cx={bx - 9} cy={by - 7} r="1.4" fill="#FFF" />
                  </g>
                );
              })}
            </svg>
          </div>

          <div className="choice-grid cols-4">
            {task.choices.map((n) => (
              <button
                key={n}
                className={`choice-tile font-en${solved && n === task.answer ? ' correct' : ''}${
                  retryKey === String(n) ? ' retry' : ''
                }`}
                onClick={() =>
                  n === task.answer
                    ? succeed(`${task.total}的分與合`, `好叻呀！${task.total} 可以分成 ${task.leftStay} 同 ${task.rightFly}！`)
                    : failAttempt(String(n), `數清楚${task.askSide === 'left' ? '左邊紅色小鳥' : '右邊藍色小鳥'}有幾多隻，再揀一次！`)
                }
              >
                {n}
              </button>
            ))}
          </div>
        </>
      )}

      {/* ================================================================
          WORLD 3: ANIMATED POND FROGS ADDITION / SUBTRACTION STORY
          ================================================================ */}
      {task?.kind === 'pond_story' && (
        <>
          <div key={`pd-${animKey}`} className="math-anim-stage">
            <svg viewBox="0 0 600 210" style={{ width: '100%', maxWidth: 600, height: 'auto' }}>
              {/* Calm Pond Water */}
              <ellipse cx="300" cy="128" rx="268" ry="74" fill="#CBE3E8" stroke="#8CB8C2" strokeWidth="3" />
              {/* Lily Pads */}
              <ellipse cx="180" cy="128" rx="115" ry="44" fill="#89B98A" stroke="#5B8F5E" strokeWidth="2.5" />
              <ellipse cx="425" cy="128" rx="115" ry="44" fill="#9BC69B" stroke="#5B8F5E" strokeWidth="2.5" />

              {/* Story Equation Pill */}
              <rect x="200" y="14" width="200" height="40" rx="20" fill="#FFFDF8" stroke="#D4C2A6" strokeWidth="2" />
              <text x="300" y="42" textAnchor="middle" fontFamily="Andika, sans-serif" fontSize="22" fontWeight="700" fill="#2A2017">
                {task.startCount} {task.op === 'add' ? '+' : '−'} {task.delta} = {solved ? task.answer : '?'}
              </text>

              {/* Staying / Initial Frogs */}
              {Array.from({ length: task.op === 'add' ? task.startCount : task.answer }).map((_, i) => {
                const fx = 104 + (i % 4) * 48;
                const fy = i < 4 ? 120 : 150;
                return (
                  <g key={`stay-${i}`}>
                    <ellipse cx={fx} cy={fy} rx="15" ry="11" fill="#357554" />
                    <circle cx={fx - 6} cy={fy - 10} r="5" fill="#357554" />
                    <circle cx={fx + 6} cy={fy - 10} r="5" fill="#357554" />
                    <circle cx={fx - 6} cy={fy - 10} r="2.2" fill="#FFF" />
                    <circle cx={fx + 6} cy={fy - 10} r="2.2" fill="#FFF" />
                    {showVisualGuide && (
                      <text x={fx} y={fy + 4} textAnchor="middle" fill="#FFF" fontSize="11" fontWeight="800">
                        {i + 1}
                      </text>
                    )}
                  </g>
                );
              })}

              {/* Animated Hopping Frogs (either hopping IN for + or hopping OUT for -) */}
              {Array.from({ length: task.delta }).map((_, i) => {
                const fx = 352 + (i % 4) * 48;
                const fy = i < 4 ? 120 : 150;
                return (
                  <g
                    key={`move-${i}`}
                    className={task.op === 'add' ? 'anim-frog-in' : 'anim-frog-out'}
                    style={{ animationDelay: `${0.2 + i * 0.22}s` }}
                  >
                    <ellipse cx={fx} cy={fy} rx="15" ry="11" fill={task.op === 'add' ? '#4F9A6E' : '#C48322'} />
                    <circle cx={fx - 6} cy={fy - 10} r="5" fill={task.op === 'add' ? '#4F9A6E' : '#C48322'} />
                    <circle cx={fx + 6} cy={fy - 10} r="5" fill={task.op === 'add' ? '#4F9A6E' : '#C48322'} />
                    <circle cx={fx - 6} cy={fy - 10} r="2.2" fill="#FFF" />
                    <circle cx={fx + 6} cy={fy - 10} r="2.2" fill="#FFF" />
                  </g>
                );
              })}
            </svg>
          </div>

          <div className="choice-grid cols-4">
            {task.choices.map((n) => (
              <button
                key={n}
                className={`choice-tile font-en${solved && n === task.answer ? ' correct' : ''}${
                  retryKey === String(n) ? ' retry' : ''
                }`}
                onClick={() =>
                  n === task.answer
                    ? succeed(
                        `${task.startCount}${task.op === 'add' ? '+' : '-'}${task.delta}`,
                        `好犀利！${task.startCount} ${task.op === 'add' ? '加' : '減'} ${task.delta} 等於 ${task.answer} 隻青蛙！`
                      )
                    : failAttempt(String(n), '撳「重播動畫」睇清楚青蛙跳嚟定跳走，再數多次！')
                }
              >
                {n}
              </button>
            ))}
          </div>
        </>
      )}

      {/* ================================================================
          WORLD 4: 5 DISTINCT ANIMATED COMPARISON SCENES (輕重/長短/高矮/大小/多少)
          ================================================================ */}
      {task?.kind === 'compare' && (
        <div key={`cmp-${animKey}`} className="math-anim-stage" style={{ width: '100%' }}>
          {(() => {
            const leftWins = task.askMore ? task.leftVal > task.rightVal : task.leftVal < task.rightVal;
            const pickSide = (side: 'left' | 'right') => {
              const ok = (side === 'left' && leftWins) || (side === 'right' && !leftWins);
              if (ok) {
                succeed(`概念比較-${task.subtype}`, '觀察力滿分！完全答啱！');
              } else {
                failAttempt(side, '再望清楚兩邊嘅分別，直接拍落啱嗰邊！');
              }
            };

            if (task.subtype === 'weight') {
              return (
                <svg viewBox="0 0 540 270" style={{ width: 'min(100%, 540px)', maxHeight: '48vh' }}>
                  {/* Park Seesaw Fulcrum */}
                  <polygon points="270,152 232,240 308,240" fill="#B89B72" stroke="#7A5E3A" strokeWidth="3" />
                  <g
                    className="anim-seesaw"
                    style={{
                      transformOrigin: '270px 154px',
                      ['--tilt' as string]: `${task.leftVal > task.rightVal ? -14 : 14}deg`,
                    }}
                  >
                    <rect x="64" y="144" width="412" height="18" rx="9" fill="#D5B582" stroke="#7A5E3A" strokeWidth="3" />
                    <circle cx="270" cy="153" r="10" fill="#357554" />

                    {/* Left Clickable Seat + Weight Blocks */}
                    <g onClick={() => pickSide('left')} style={{ cursor: 'pointer' }} role="button">
                      <rect x="74" y="54" width="128" height="90" rx="14" fill="transparent" />
                      {Array.from({ length: task.leftVal }).map((_, i) => (
                        <rect
                          key={i}
                          x={88 + (i % 3) * 32}
                          y={114 - Math.floor(i / 3) * 32}
                          width="28"
                          height="28"
                          rx="6"
                          fill="#C75138"
                          stroke="#87301F"
                          strokeWidth="2.5"
                        />
                      ))}
                      <text x="138" y="186" textAnchor="middle" fill="#2A2017" fontSize="18" fontWeight="800">
                        拍左邊
                      </text>
                    </g>

                    {/* Right Clickable Seat + Weight Blocks */}
                    <g onClick={() => pickSide('right')} style={{ cursor: 'pointer' }} role="button">
                      <rect x="338" y="54" width="128" height="90" rx="14" fill="transparent" />
                      {Array.from({ length: task.rightVal }).map((_, i) => (
                        <rect
                          key={i}
                          x={354 + (i % 3) * 32}
                          y={114 - Math.floor(i / 3) * 32}
                          width="28"
                          height="28"
                          rx="6"
                          fill="#2A5985"
                          stroke="#183B5C"
                          strokeWidth="2.5"
                        />
                      ))}
                      <text x="402" y="186" textAnchor="middle" fill="#2A2017" fontSize="18" fontWeight="800">
                        拍右邊
                      </text>
                    </g>
                  </g>
                </svg>
              );
            }

            if (task.subtype === 'length') {
              // Animated Growing Pencils from same left zero-line!
              const topLen = 110 + task.leftVal * 52;
              const botLen = 110 + task.rightVal * 52;
              return (
                <div style={{ width: 'min(100%, 580px)', display: 'flex', flexDirection: 'column', gap: 16 }}>
                  {[
                    { side: 'left' as const, len: topLen, color: '#C75138', label: '上面嗰支鉛筆' },
                    { side: 'right' as const, len: botLen, color: '#2A5985', label: '下面嗰支鉛筆' },
                  ].map((p) => (
                    <button
                      key={p.side}
                      className={`rod-choice-btn${retryKey === p.side ? ' retry' : ''}`}
                      onClick={() => pickSide(p.side)}
                      style={{ width: '100%', padding: '14px 18px' }}
                    >
                      <span style={{ fontSize: '0.9rem', fontWeight: 800, color: 'var(--ink-secondary)' }}>{p.label}</span>
                      <svg viewBox="0 0 460 44" style={{ width: '100%', height: 42 }}>
                        <line x1="6" y1="2" x2="6" y2="42" stroke="#8C7354" strokeWidth="4" />
                        <g className="anim-grow-x" style={{ transformOrigin: '8px 22px' }}>
                          <rect x="8" y="9" width={p.len} height="26" rx="4" fill={p.color} />
                          <polygon points={`${8 + p.len},9 ${32 + p.len},22 ${8 + p.len},35`} fill="#F2D7A8" />
                          <polygon points={`${24 + p.len},18 ${32 + p.len},22 ${24 + p.len},26`} fill="#2A2017" />
                        </g>
                      </svg>
                    </button>
                  ))}
                </div>
              );
            }

            if (task.subtype === 'height') {
              // Animated Growing Wooden Block Towers from same baseline!
              return (
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 18, width: 'min(100%, 520px)' }}>
                  {[
                    { side: 'left' as const, val: task.leftVal, color: '#C48322', label: '左邊積木塔' },
                    { side: 'right' as const, val: task.rightVal, color: '#357554', label: '右邊積木塔' },
                  ].map((t) => (
                    <button
                      key={t.side}
                      className={`compare-pan-btn${retryKey === t.side ? ' retry' : ''}`}
                      onClick={() => pickSide(t.side)}
                      style={{ justifyContent: 'flex-end', minHeight: 230 }}
                    >
                      <div className="anim-grow-y" style={{ display: 'flex', flexDirection: 'column-reverse', gap: 3, transformOrigin: 'bottom center' }}>
                        {Array.from({ length: t.val }).map((_, i) => (
                          <div
                            key={i}
                            style={{
                              width: 72,
                              height: 22,
                              borderRadius: 6,
                              background: t.color,
                              border: '2px solid rgba(42,32,23,0.22)',
                            }}
                          />
                        ))}
                      </div>
                      <span style={{ fontSize: '0.95rem', fontWeight: 800, marginTop: 8 }}>{t.label}</span>
                    </button>
                  ))}
                </div>
              );
            }

            if (task.subtype === 'size') {
              // Animated Inflating Hot-Air Balloons!
              return (
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 18, width: 'min(100%, 520px)' }}>
                  {[
                    { side: 'left' as const, val: task.leftVal, color: '#C75138', label: '左邊氣球' },
                    { side: 'right' as const, val: task.rightVal, color: '#2A5985', label: '右邊氣球' },
                  ].map((b) => {
                    const r = 24 + b.val * 9;
                    return (
                      <button
                        key={b.side}
                        className={`compare-pan-btn${retryKey === b.side ? ' retry' : ''}`}
                        onClick={() => pickSide(b.side)}
                        style={{ minHeight: 220 }}
                      >
                        <svg width="160" height="165" viewBox="0 0 160 165">
                          <g className="anim-inflate" style={{ transformOrigin: '80px 80px' }}>
                            <circle cx="80" cy="76" r={r} fill={b.color} stroke="rgba(42,32,23,0.22)" strokeWidth="3" />
                            <ellipse cx={80 - r * 0.28} cy={76 - r * 0.28} rx={r * 0.16} ry={r * 0.24} fill="rgba(255,255,255,0.35)" />
                            <line x1="80" y1={76 + r} x2="80" y2="156" stroke="#8C7354" strokeWidth="2.5" />
                          </g>
                        </svg>
                        <span style={{ fontSize: '0.95rem', fontWeight: 800 }}>{b.label}</span>
                      </button>
                    );
                  })}
                </div>
              );
            }

            // quantity: Glass Jars with Dropping Golden Marbles
            return (
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 18, width: 'min(100%, 520px)' }}>
                {[
                  { side: 'left' as const, val: task.leftVal, label: '左邊玻璃樽' },
                  { side: 'right' as const, val: task.rightVal, label: '右邊玻璃樽' },
                ].map((jar) => (
                  <button
                    key={jar.side}
                    className={`compare-pan-btn${retryKey === jar.side ? ' retry' : ''}`}
                    onClick={() => pickSide(jar.side)}
                    style={{ minHeight: 220 }}
                  >
                    <div
                      style={{
                        width: 118,
                        height: 138,
                        borderRadius: '14px 14px 24px 24px',
                        border: '3px solid #9CB5BD',
                        background: 'rgba(218, 238, 245, 0.45)',
                        padding: 10,
                        display: 'flex',
                        flexWrap: 'wrap-reverse',
                        alignContent: 'flex-start',
                        justifyContent: 'center',
                        gap: 6,
                      }}
                    >
                      {Array.from({ length: jar.val }).map((_, i) => (
                        <span
                          key={i}
                          className="anim-drop-in"
                          style={{
                            width: 26,
                            height: 26,
                            borderRadius: '50%',
                            background: 'radial-gradient(circle at 30% 30%, #FFE9A8, #C98F22)',
                            border: '2px solid #946610',
                            animationDelay: `${i * 0.1}s`,
                          }}
                        />
                      ))}
                    </div>
                    <span style={{ fontSize: '0.95rem', fontWeight: 800 }}>{jar.label}</span>
                  </button>
                ))}
              </div>
            );
          })()}
        </div>
      )}

      {/* ================================================================
          WORLD 5: ANIMAL SCHOOL BUS QUEUE (方位：前、後、中間)
          ================================================================ */}
      {task?.kind === 'bus_queue' && (
        <div key={`bq-${animKey}`} className="math-anim-stage" style={{ width: '100%' }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 14, flexWrap: 'wrap', width: '100%' }}>
            {/* Illustrated School Bus on Left (Front of Queue) */}
            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 4 }}>
              <svg width="112" height="80" viewBox="0 0 120 84" aria-hidden="true">
                <rect x="6" y="16" width="106" height="50" rx="12" fill="#E5AE32" stroke="#96690E" strokeWidth="3" />
                <rect x="16" y="26" width="24" height="18" rx="4" fill="#FFFDF8" />
                <rect x="46" y="26" width="24" height="18" rx="4" fill="#FFFDF8" />
                <rect x="76" y="26" width="24" height="18" rx="4" fill="#FFFDF8" />
                <circle cx="30" cy="68" r="10" fill="#2A2017" />
                <circle cx="90" cy="68" r="10" fill="#2A2017" />
              </svg>
              <span className="wood-chip">← 校車方向（最前面）</span>
            </div>

            {/* 3 Queuing Animals (Direct Tap!) */}
            {task.animals.map((an, idx) => (
              <button
                key={an.id}
                className={`choice-tile anim-train-enter${solved && an.id === task.answerId ? ' correct' : ''}${
                  retryKey === an.id ? ' retry' : ''
                }`}
                style={{ minWidth: 126, padding: '14px 16px', animationDelay: `${idx * 0.12}s` }}
                onClick={() =>
                  an.id === task.answerId
                    ? succeed(`方位-${task.askType}`, `答啱喇！${an.name}就係排喺嗰個位置！`)
                    : failAttempt(an.id, '睇清楚邊面係校車（最前面），再拍一次！')
                }
              >
                <QueueAnimalSvg id={an.id} color={an.color} />
                <span style={{ fontSize: '1.05rem', fontWeight: 900 }}>{an.name}</span>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* ================================================================
          WORLD 6: MONTESSORI GEOMETRIC SHAPE INSETS (形狀建築師)
          ================================================================ */}
      {task?.kind === 'shapes' && (
        <>
          <div key={`sh-${animKey}`} className="hero-word-card" style={{ width: 'min(100%, 340px)', padding: '20px' }}>
            <div className="anim-inflate">
              <GeoShapeSvg kind={task.target} color="#357554" size={112} />
            </div>
            <div style={{ fontSize: '1.15rem', fontWeight: 900, color: 'var(--ink-primary)' }}>
              搵出同佢一樣嘅「{task.targetName}」
            </div>
          </div>

          <div className="choice-grid cols-4">
            {task.choices.map((ch) => (
              <button
                key={ch.kind}
                className={`choice-tile${solved && ch.kind === task.target ? ' correct' : ''}${
                  retryKey === ch.kind ? ' retry' : ''
                }`}
                onClick={() =>
                  ch.kind === task.target
                    ? succeed(`形狀-${ch.name}`, `啱晒！呢個就係${ch.name}！`)
                    : failAttempt(ch.kind, `呢個係${ch.name}，再睇清楚邊數同形狀試多次！`)
                }
              >
                <GeoShapeSvg kind={ch.kind} color={ch.color} size={56} />
                <span style={{ fontSize: '1rem' }}>{ch.name}</span>
              </button>
            ))}
          </div>
        </>
      )}

      {/* ================================================================
          WORLD 7: ANIMATED BEAD LOGIC PATTERNS (彩珠規律推理 - 升小一必考!)
          ================================================================ */}
      {task?.kind === 'patterns' && (
        <>
          <div key={`pt-${animKey}`} className="rod-track-board" style={{ alignItems: 'center' }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 10, flexWrap: 'wrap', padding: '8px 0' }}>
              {task.sequence.map((item, i) => (
                <div
                  key={i}
                  className="anim-drop-in"
                  style={{
                    width: 62,
                    height: 62,
                    borderRadius: 14,
                    background: '#FFFDF8',
                    border: '2px solid var(--card-edge)',
                    display: 'grid',
                    placeItems: 'center',
                    animationDelay: `${i * 0.14}s`,
                  }}
                >
                  <GeoShapeSvg kind={item.shape} color={item.color} size={44} />
                </div>
              ))}
              <div
                style={{
                  width: 62,
                  height: 62,
                  borderRadius: 14,
                  background: solved ? 'var(--wood-math-soft)' : '#FFFDF8',
                  border: '3px dashed var(--wood-math)',
                  display: 'grid',
                  placeItems: 'center',
                  fontSize: '1.8rem',
                  fontWeight: 900,
                  color: 'var(--wood-math)',
                }}
              >
                {solved ? <GeoShapeSvg kind={task.answer.shape} color={task.answer.color} size={44} /> : '?'}
              </div>
            </div>
            {showVisualGuide && (
              <span className="wood-chip" style={{ background: '#FFFDF8' }}>
                規律提示：{task.ruleHint}
              </span>
            )}
          </div>

          <div className="choice-grid cols-3">
            {task.choices.map((ch) => (
              <button
                key={ch.label}
                className={`choice-tile${solved && ch.label === task.answer.label ? ' correct' : ''}${
                  retryKey === ch.label ? ' retry' : ''
                }`}
                onClick={() =>
                  ch.label === task.answer.label
                    ? succeed(`規律-${ch.label}`, `邏輯思維好強！下一粒係${ch.label}！`)
                    : failAttempt(ch.label, `留意上面嘅重複規律（${task.ruleHint}），再揀一次！`)
                }
              >
                <GeoShapeSvg kind={ch.shape} color={ch.color} size={56} />
                <span style={{ fontSize: '0.96rem' }}>{ch.label}</span>
              </button>
            ))}
          </div>
        </>
      )}

      {/* ================================================================
          WORLD 8: STRAWBERRY GARDEN PICK-INTO-BASKET COUNTING (1-20 點數)
          ================================================================ */}
      {task?.kind === 'garden_count' && (
        <>
          <div className="rod-track-board" style={{ alignItems: 'center', gap: 10 }}>
            <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'center', gap: 10 }}>
              {Array.from({ length: task.target }).map((_, i) => {
                const pickedPos = pickedBerries.indexOf(i);
                const isPicked = pickedPos !== -1;
                return (
                  <button
                    key={i}
                    type="button"
                    className={`wood-btn sm${isPicked ? ' primary' : ''}`}
                    style={{
                      width: 58,
                      height: 58,
                      borderRadius: 16,
                      padding: 0,
                      background: isPicked ? '#357554' : '#FFFDF8',
                      borderColor: isPicked ? '#1E4D35' : '#DFD2BC',
                    }}
                    onClick={() => {
                      if (isPicked || solved) return;
                      const next = [...pickedBerries, i];
                      setPickedBerries(next);
                      playWoodTap();
                      if (mathLang === 'zh') {
                        playCantoneseNumber(next.length);
                      } else {
                        void speakMathPrompt(String(next.length), 'en', 1.06);
                      }
                    }}
                  >
                    {isPicked ? (
                      <span className="font-en" style={{ fontSize: '1.35rem', color: '#FFFDF8' }}>
                        {pickedPos + 1}
                      </span>
                    ) : (
                      <svg width="34" height="34" viewBox="0 0 40 40" aria-hidden="true">
                        <path d="M20 11C12 11 8 18 11 26C13 32 17 36 20 36C23 36 27 32 29 26C32 18 28 11 20 11Z" fill="#C75138" />
                        <path d="M14 11Q20 6 26 11L20 14Z" fill="#357554" />
                        <circle cx="16" cy="20" r="1.4" fill="#FDF4DB" />
                        <circle cx="24" cy="20" r="1.4" fill="#FDF4DB" />
                        <circle cx="20" cy="27" r="1.4" fill="#FDF4DB" />
                      </svg>
                    )}
                  </button>
                );
              })}
            </div>
            <span style={{ fontSize: '0.88rem', fontWeight: 700, color: 'var(--ink-secondary)' }}>
              {mathLang === 'zh'
                ? `已摘入木籃：${pickedBerries.length} 粒（逐粒點就會廣東話報數）`
                : `In basket: ${pickedBerries.length} (tap each strawberry to count aloud!)`}
            </span>
          </div>

          <div className="choice-grid cols-4">
            {task.choices.map((n) => (
              <button
                key={n}
                className={`choice-tile font-en${solved && n === task.target ? ' correct' : ''}${
                  retryKey === String(n) ? ' retry' : ''
                }`}
                onClick={() =>
                  n === task.target
                    ? succeed(`花園點數 ${task.target}`, `數得好準！總共有 ${task.target} 粒士多啤梨！`)
                    : failAttempt(String(n), '逐粒點士多啤梨聽廣東話報數，數完再拍答案！')
                }
              >
                {n}
              </button>
            ))}
          </div>
        </>
      )}
    </FocusStage>
  );
};
