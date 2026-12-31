/**
 * Bilingual Montessori CPA Math Curriculum & Generators (v26 — Part 3 Phase 1)
 * - Full Cantonese (廣東話) + British English (EN) + Bilingual Bridge (中英對照)
 * - Follows Concrete (Hands-On) -> Pictorial -> Abstract (School Worksheet) -> Exam Transfer
 * - 100% Real Nano Banana Photographs for everyday story items (zero boring cartoon SVG quiz)
 * - Per-concept mastery tracking for Parent Weakness Radar
 */

import type { MathConfig } from '../types';

export type MathLangMode = 'zh' | 'en' | 'both';

export type MathCoreModuleId =
  | 'bonds_cpa'
  | 'story_cpa'
  | 'numline_cpa'
  | 'ai_interview';

export type MathConceptId =
  | 'bonds_split'
  | 'bonds_missing'
  | 'story_add'
  | 'story_sub'
  | 'story_compare'
  | 'story_missing'
  | 'count_forward'
  | 'count_backward'
  | 'before_after'
  | 'place_value';

export interface BilingualMathTerm {
  id: string;
  zh: string;
  en: string;
  symbol?: string;
  tipZh: string;
}

export const BILINGUAL_MATH_TERMS: BilingualMathTerm[] = [
  { id: 'altogether', zh: '一共 / 合起來', en: 'altogether', symbol: '+', tipZh: '見到「一共 / altogether」多數用加法！' },
  { id: 'left', zh: '仲剩 / 剩下', en: 'left', symbol: '−', tipZh: '見到「仲剩 / left / flew away」多數用減法！' },
  { id: 'more_than', zh: '多幾多', en: 'how many more', symbol: '−', tipZh: '比一比兩邊差幾多，一對一配對就見到！' },
  { id: 'bonds', zh: '分與合', en: 'number bonds', symbol: '∧', tipZh: '一個大數分成左右兩部分，合返埋一樣大！' },
  { id: 'count_on', zh: '順數', en: 'count on', symbol: '+1', tipZh: '越數越大：18 → 19 → 20 → 21' },
  { id: 'count_back', zh: '倒數', en: 'count backwards', symbol: '−1', tipZh: '越數越細，特別留意過十位：21 → 20 → 19' },
  { id: 'before_after', zh: '前面 / 後面', en: 'before / after', symbol: '◀▶', tipZh: 'before 係少 1 個，after 係多 1 個' },
  { id: 'place_value', zh: '十位 / 個位', en: 'tens / ones', symbol: '10+1', tipZh: '一條十位數棒 = 10 粒個位木珠' },
];

export interface MathStoryObject {
  id: string;
  zhName: string;
  zhMeasure: string; // 個 / 隻 / 支 / 本 / 架 / 粒
  enSingular: string;
  enPlural: string;
  photoUrl: string;
  verbAwayZh: string;
  verbAwayEn: string;
  verbAddZh: string;
  verbAddEn: string;
}

export const MATH_STORY_OBJECTS: MathStoryObject[] = [
  {
    id: 'balloon',
    zhName: '紅氣球',
    zhMeasure: '個',
    enSingular: 'red balloon',
    enPlural: 'red balloons',
    photoUrl: '/assets/cards/trinity_red.webp',
    verbAwayZh: '飛走咗',
    verbAwayEn: 'fly away',
    verbAddZh: '再吹多',
    verbAddEn: 'blows up',
  },
  {
    id: 'car',
    zhName: '藍色車仔',
    zhMeasure: '架',
    enSingular: 'blue car',
    enPlural: 'blue cars',
    photoUrl: '/assets/cards/trinity_blue-car.webp',
    verbAwayZh: '開走咗',
    verbAwayEn: 'drive away',
    verbAddZh: '再泊入嚟',
    verbAddEn: 'park next to them',
  },
  {
    id: 'book',
    zhName: '圖書',
    zhMeasure: '本',
    enSingular: 'book',
    enPlural: 'books',
    photoUrl: '/assets/cards/trinity_book.webp',
    verbAwayZh: '借咗俾同學',
    verbAwayEn: 'are lent to a friend',
    verbAddZh: '媽媽再買多',
    verbAddEn: 'Mum buys',
  },
  {
    id: 'pencil',
    zhName: '鉛筆',
    zhMeasure: '支',
    enSingular: 'pencil',
    enPlural: 'pencils',
    photoUrl: '/assets/cards/trinity_pencil.webp',
    verbAwayZh: '收埋咗',
    verbAwayEn: 'are put away',
    verbAddZh: '爸爸再俾多',
    verbAddEn: 'Dad gives you',
  },
  {
    id: 'dog',
    zhName: '狗仔',
    zhMeasure: '隻',
    enSingular: 'dog',
    enPlural: 'dogs',
    photoUrl: '/assets/cards/trinity_dog.webp',
    verbAwayZh: '跑走咗',
    verbAwayEn: 'run away',
    verbAddZh: '再走過嚟',
    verbAddEn: 'come to play',
  },
  {
    id: 'cat',
    zhName: '貓咪',
    zhMeasure: '隻',
    enSingular: 'cat',
    enPlural: 'cats',
    photoUrl: '/assets/cards/trinity_cat.webp',
    verbAwayZh: '行開咗',
    verbAwayEn: 'walk away',
    verbAddZh: '再嚟多',
    verbAddEn: 'join them',
  },
  {
    id: 'fish',
    zhName: '小魚',
    zhMeasure: '條',
    enSingular: 'fish',
    enPlural: 'fish',
    photoUrl: '/assets/cards/trinity_fish.webp',
    verbAwayZh: '游走咗',
    verbAwayEn: 'swim away',
    verbAddZh: '再游過嚟',
    verbAddEn: 'swim in',
  },
  {
    id: 'orange',
    zhName: '香橙',
    zhMeasure: '個',
    enSingular: 'orange',
    enPlural: 'oranges',
    photoUrl: '/assets/cards/trinity_orange.webp',
    verbAwayZh: '食咗',
    verbAwayEn: 'are eaten',
    verbAddZh: '再買多',
    verbAddEn: 'more are added',
  },
  {
    id: 'star',
    zhName: '黃星星',
    zhMeasure: '粒',
    enSingular: 'yellow star',
    enPlural: 'yellow stars',
    photoUrl: '/assets/cards/trinity_yellow.webp',
    verbAwayZh: '送咗俾朋友',
    verbAwayEn: 'are given away',
    verbAddZh: '老師再獎多',
    verbAddEn: 'the teacher gives',
  },
  {
    id: 'ball',
    zhName: '紅波波',
    zhMeasure: '個',
    enSingular: 'red ball',
    enPlural: 'red balls',
    photoUrl: '/assets/cards/trinity_red-ball.webp',
    verbAwayZh: '轆走咗',
    verbAwayEn: 'roll away',
    verbAddZh: '再攞多',
    verbAddEn: 'more are brought out',
  },
  {
    id: 'bear',
    zhName: '熊仔公仔',
    zhMeasure: '隻',
    enSingular: 'teddy bear',
    enPlural: 'teddy bears',
    photoUrl: '/assets/cards/trinity_brown.webp',
    verbAwayZh: '收返入盒',
    verbAwayEn: 'are put back in the box',
    verbAddZh: '再放多',
    verbAddEn: 'more are placed on the shelf',
  },
  {
    id: 'flower',
    zhName: '粉紅花',
    zhMeasure: '朵',
    enSingular: 'pink flower',
    enPlural: 'pink flowers',
    photoUrl: '/assets/cards/trinity_pink.webp',
    verbAwayZh: '送咗俾媽媽',
    verbAwayEn: 'are given to Mum',
    verbAddZh: '再開多',
    verbAddEn: 'more bloom',
  },
];

function randInt(lo: number, hi: number): number {
  return lo + Math.floor(Math.random() * (hi - lo + 1));
}

function shuffle<T>(arr: T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function makeChoices(answer: number, lo: number, hi: number, count = 4): number[] {
  const set = new Set<number>([answer]);
  let guard = 0;
  while (set.size < count && guard < 60) {
    guard++;
    const delta = randInt(-3, 3);
    const cand = Math.max(lo, Math.min(hi, answer + delta));
    set.add(cand);
  }
  while (set.size < count) {
    set.add(randInt(lo, hi));
  }
  return shuffle([...set]);
}

// ============================================================================
// MODULE 1: CPA NUMBER BONDS (Concrete Bead Bowls -> Pictorial Bond -> Worksheet)
// ============================================================================
export interface BondCpaTask {
  id: string;
  stage: 'concrete_split' | 'concrete_complete' | 'worksheet_missing';
  stageLabelZh: string;
  stageLabelEn: string;
  conceptId: MathConceptId;
  total: number;
  knownPart: number;
  missingPart: number;
  missingSide: 'left' | 'right';
  promptZh: string;
  promptEn: string;
  hintZh: string;
  hintEn: string;
  choices: number[];
}

export function generateBondSession(config?: MathConfig): BondCpaTask[] {
  const poolRaw =
    config?.bonds && config.bonds.length > 0
      ? config.bonds.filter((n) => n >= 3 && n <= 10)
      : config?.bond && config.bond >= 3 && config.bond <= 10
        ? [config.bond]
        : [4, 5, 6, 7, 8, 9, 10];
  const pool = poolRaw.length > 0 ? poolRaw : [5, 6, 7, 8];

  const pickTotal = () => pool[randInt(0, pool.length - 1)];
  const usedPairs = new Set<string>();
  const makePair = (total: number) => {
    for (let k = 0; k < 20; k++) {
      const a = randInt(1, total - 1);
      const b = total - a;
      const key = `${total}:${a}`;
      if (!usedPairs.has(key)) {
        usedPairs.add(key);
        return { a, b };
      }
    }
    const a = randInt(1, total - 1);
    return { a, b: total - a };
  };

  // 5-task Montessori CPA progression:
  // 1-2: Concrete Hands-On (physically tap/move wooden beads into bowls!)
  // 3: Concrete -> Abstract live bridge (complete the second bowl)
  // 4-5: School Worksheet Exam Transfer (pure Number Bond + Equation, optional bead helper!)
  const stages: BondCpaTask['stage'][] = [
    'concrete_split',
    'concrete_complete',
    'concrete_complete',
    'worksheet_missing',
    'worksheet_missing',
  ];

  return stages.map((stage, idx) => {
    const total = pickTotal();
    const { a, b } = makePair(total);
    const missingSide: 'left' | 'right' = stage === 'worksheet_missing' && idx === 4 ? 'left' : 'right';
    const knownPart = missingSide === 'right' ? a : b;
    const missingPart = missingSide === 'right' ? b : a;

    if (stage === 'concrete_split') {
      return {
        id: `bond-${idx}-${Date.now()}`,
        stage,
        stageLabelZh: '① 動手分木珠（Concrete）',
        stageLabelEn: 'Step 1 · Hands-On Beads',
        conceptId: 'bonds_split',
        total,
        knownPart: a,
        missingPart: b,
        missingSide: 'right',
        promptZh: `枱面有 ${total} 粒木珠！請先放 ${a} 粒入左邊木碗，再將剩低嘅全部放入右邊木碗！`,
        promptEn: `There are ${total} wooden beads! Put ${a} in the left bowl, then move the rest into the right bowl!`,
        hintZh: `先點左邊木碗「＋」放到 ${a} 粒，再將仲剩喺托盤嘅珠全部放入右邊碗，睇下右邊有幾多粒？`,
        hintEn: `Tap + on the left bowl up to ${a}, then put all remaining beads into the right bowl!`,
        choices: makeChoices(b, 1, total),
      };
    }

    if (stage === 'concrete_complete') {
      return {
        id: `bond-${idx}-${Date.now()}`,
        stage,
        stageLabelZh: '② 實物連算式（Pictorial Bridge）',
        stageLabelEn: 'Step 2 · Beads to Bond',
        conceptId: 'bonds_split',
        total,
        knownPart,
        missingPart,
        missingSide: 'right',
        promptZh: `要合埋成 ${total}：左邊木碗已經有 ${knownPart} 粒，右邊木碗要加幾多粒先夠 ${total}？動手放珠落去！`,
        promptEn: `Make ${total}: the left bowl has ${knownPart}. How many more beads go in the right bowl to make ${total}?`,
        hintZh: `由 ${knownPart} 開始順住數上去到 ${total}，每放一粒珠就數大一個數！`,
        hintEn: `Count on from ${knownPart} up to ${total} as you add each bead to the right bowl!`,
        choices: makeChoices(missingPart, 1, total),
      };
    }

    return {
      id: `bond-${idx}-${Date.now()}`,
      stage,
      stageLabelZh: '③ 學校工作紙實戰（Exam Transfer）',
      stageLabelEn: 'Step 3 · Worksheet Challenge',
      conceptId: 'bonds_missing',
      total,
      knownPart,
      missingPart,
      missingSide,
      promptZh:
        missingSide === 'right'
          ? `工作紙挑戰：${total} 可以分成 ${knownPart} 同幾多？（${knownPart} + ? = ${total}）`
          : `工作紙挑戰：幾多同 ${knownPart} 合起來係 ${total}？（? + ${knownPart} = ${total}）`,
      promptEn:
        missingSide === 'right'
          ? `Worksheet challenge: ${knownPart} and what number make ${total}? (${knownPart} + ? = ${total})`
          : `Worksheet challenge: What number and ${knownPart} make ${total}? (? + ${knownPart} = ${total})`,
      hintZh: `試下由 ${knownPart} 數上去到 ${total}；如果唔確定，可以撳「🪵 打開木珠幫手」親手擺一次！`,
      hintEn: `Count on from ${knownPart} to ${total}, or tap "Open Bead Helper" to check with real beads!`,
      choices: makeChoices(missingPart, 1, total),
    };
  });
}

// ============================================================================
// MODULE 2: CPA REAL-LIFE STORY PROBLEMS (+ / - / Compare / Missing Addend)
// ============================================================================
export interface StoryCpaTask {
  id: string;
  storyKind: 'add' | 'sub' | 'compare' | 'missing_add';
  conceptId: MathConceptId;
  stageLabelZh: string;
  stageLabelEn: string;
  objA: MathStoryObject;
  objB?: MathStoryObject; // for compare difference
  numA: number;
  numB: number;
  op: '+' | '−';
  answer: number;
  keywordZh: string;
  keywordEn: string;
  promptZh: string;
  promptEn: string;
  equationDisplay: string;
  equationParts: { left: number; op: '+' | '−'; right: number; total: number; blank: 'result' | 'right' };
  hintZh: string;
  hintEn: string;
  choices: number[];
}

export function generateStorySession(): StoryCpaTask[] {
  const objs = shuffle(MATH_STORY_OBJECTS);
  const kinds = shuffle<StoryCpaTask['storyKind']>(['add', 'sub', 'compare', 'missing_add', 'add']).slice(0, 5);
  // Ensure at least 1 add, 1 sub, 1 compare, 1 missing_add in logical CPA order
  const orderedKinds: StoryCpaTask['storyKind'][] = ['add', 'sub', 'compare', 'missing_add', kinds[0]];

  return orderedKinds.map((storyKind, idx) => {
    const objA = objs[idx % objs.length];
    const objB = objs[(idx + 5) % objs.length];

    if (storyKind === 'add') {
      const numA = randInt(2, 5);
      const numB = randInt(1, 5);
      const answer = numA + numB;
      return {
        id: `story-${idx}-${Date.now()}`,
        storyKind,
        conceptId: 'story_add',
        stageLabelZh: '① 加法實景故事（一共）',
        stageLabelEn: 'Addition Story (altogether)',
        objA,
        numA,
        numB,
        op: '+',
        answer,
        keywordZh: '一共',
        keywordEn: 'altogether',
        promptZh: `原本有 ${numA} ${objA.zhMeasure}${objA.zhName}，${objA.verbAddZh} ${numB} ${objA.zhMeasure}。依家「一共」有幾多${objA.zhMeasure}？`,
        promptEn: `There are ${numA} ${numA === 1 ? objA.enSingular : objA.enPlural}. ${numB} more ${objA.verbAddEn}. How many are there altogether?`,
        equationDisplay: `${numA} + ${numB} = ${answer}`,
        equationParts: { left: numA, op: '+', right: numB, total: answer, blank: 'result' },
        hintZh: `見到「一共 / altogether」用加法（+）！點住實景相片由 ${numA} 開始再數多 ${numB} 個！`,
        hintEn: `"Altogether" means plus (+)! Start from ${numA} and count on ${numB} more!`,
        choices: makeChoices(answer, 2, 12),
      };
    }

    if (storyKind === 'sub') {
      const numA = randInt(5, 9);
      const numB = randInt(1, numA - 1);
      const answer = numA - numB;
      return {
        id: `story-${idx}-${Date.now()}`,
        storyKind,
        conceptId: 'story_sub',
        stageLabelZh: '② 減法實景故事（仲剩）',
        stageLabelEn: 'Subtraction Story (left)',
        objA,
        numA,
        numB,
        op: '−',
        answer,
        keywordZh: '仲剩',
        keywordEn: 'left',
        promptZh: `原本有 ${numA} ${objA.zhMeasure}${objA.zhName}，${objA.verbAwayZh} ${numB} ${objA.zhMeasure}。依家「仲剩」幾多${objA.zhMeasure}？`,
        promptEn: `There are ${numA} ${objA.enPlural}. ${numB} ${objA.verbAwayEn}. How many are left?`,
        equationDisplay: `${numA} − ${numB} = ${answer}`,
        equationParts: { left: numA, op: '−', right: numB, total: answer, blank: 'result' },
        hintZh: `見到「仲剩 / left」用減法（−）！可以親手點相片劃走 ${numB} 個，再數下仲剩幾多個！`,
        hintEn: `"Left" means minus (−)! Tap ${numB} pictures to cross them out, then count what is left!`,
        choices: makeChoices(answer, 1, 9),
      };
    }

    if (storyKind === 'compare') {
      const big = randInt(5, 8);
      const diff = randInt(1, 3);
      const small = big - diff;
      return {
        id: `story-${idx}-${Date.now()}`,
        storyKind,
        conceptId: 'story_compare',
        stageLabelZh: '③ 升小一必考：比一比「多幾多」',
        stageLabelEn: 'P1 Interview · How Many More?',
        objA,
        objB,
        numA: big,
        numB: small,
        op: '−',
        answer: diff,
        keywordZh: '多幾多',
        keywordEn: 'how many more',
        promptZh: `上面有 ${big} ${objA.zhMeasure}${objA.zhName}，下面有 ${small} ${objB.zhMeasure}${objB.zhName}。${objA.zhName}比${objB.zhName}「多幾多」${objA.zhMeasure}？`,
        promptEn: `There are ${big} ${objA.enPlural} and ${small} ${objB.enPlural}. How many more ${objA.enPlural} than ${objB.enPlural}?`,
        equationDisplay: `${big} − ${small} = ${diff}`,
        equationParts: { left: big, op: '−', right: small, total: diff, blank: 'result' },
        hintZh: `一對一排齊上下兩行！前面 ${small} 個打和，數下多出嚟冇拍檔嗰啲就係答案！`,
        hintEn: `Line them up 1-to-1! The first ${small} match — count the extra ones sticking out!`,
        choices: makeChoices(diff, 1, 6),
      };
    }

    // missing_add: Reverse thinking (? added to reach total)
    const total = randInt(6, 10);
    const start = randInt(2, total - 2);
    const answer = total - start;
    return {
      id: `story-${idx}-${Date.now()}`,
      storyKind: 'missing_add',
      conceptId: 'story_missing',
      stageLabelZh: '④ 逆向思維挑戰（仲要幾多先夠？）',
      stageLabelEn: 'Reverse Thinking (How many more to make?)',
      objA,
      numA: start,
      numB: total,
      op: '+',
      answer,
      keywordZh: '仲要幾多先夠',
      keywordEn: 'how many more to make',
      promptZh: `小朋友依家有 ${start} ${objA.zhMeasure}${objA.zhName}，想湊夠 ${total} ${objA.zhMeasure}。「仲要幾多」${objA.zhMeasure}先夠？`,
      promptEn: `You have ${start} ${objA.enPlural}. You want ${total} altogether. How many more do you need to make ${total}?`,
      equationDisplay: `${start} + ${answer} = ${total}`,
      equationParts: { left: start, op: '+', right: answer, total, blank: 'right' },
      hintZh: `由 ${start} 開始，撳「＋加多一個」一路數上去直到 ${total}，睇下加咗幾多個！`,
      hintEn: `Start at ${start} and tap "+ Add 1" while counting up to ${total}!`,
      choices: makeChoices(answer, 1, 8),
    };
  });
}

// ============================================================================
// MODULE 3: CPA NUMBER LINE (1-50 Forward/Backward Tens-Crossing + Place Value)
// ============================================================================
export interface NumberLineCpaTask {
  id: string;
  taskKind: 'track_fwd' | 'track_bwd' | 'before_after' | 'place_value';
  conceptId: MathConceptId;
  stageLabelZh: string;
  stageLabelEn: string;
  nums?: number[];
  missingIdx?: number;
  anchorNum?: number;
  askRelation?: 'before' | 'after' | 'between';
  targetNumber: number;
  answer: number;
  promptZh: string;
  promptEn: string;
  hintZh: string;
  hintEn: string;
  choices: number[];
}

export function generateNumberLineSession(config?: MathConfig): NumberLineCpaTask[] {
  const maxNum = Math.max(20, Math.min(config?.countMax ?? config?.maxNumber ?? 40, 50));
  const tensBoundaries = [10, 20, 30, 40].filter((t) => t + 2 <= maxNum);
  const pickBoundary = () => (tensBoundaries.length > 0 ? tensBoundaries[randInt(0, tensBoundaries.length - 1)] : 10);

  const tasks: NumberLineCpaTask[] = [];

  // Task 1: Forward count across a tens boundary (e.g. 18, 19, [?], 21, 22)
  const b1 = pickBoundary();
  const fwdNums = [b1 - 2, b1 - 1, b1, b1 + 1, b1 + 2];
  const fwdMiss = randInt(1, 3);
  tasks.push({
    id: `nl-0-${Date.now()}`,
    taskKind: 'track_fwd',
    conceptId: 'count_forward',
    stageLabelZh: '① 順數過十位挑戰（Count On）',
    stageLabelEn: 'Step 1 · Count Forwards',
    nums: fwdNums,
    missingIdx: fwdMiss,
    targetNumber: fwdNums[fwdMiss],
    answer: fwdNums[fwdMiss],
    promptZh: `順數（越數越大）：邊個數字唔見咗？點住木格順住數一次！`,
    promptEn: `Count forwards (+1): Which number is missing on the wooden track?`,
    hintZh: `由 ${fwdNums[0]} 開始逐格點住順數：${fwdNums[0]}、${fwdNums[1]}… 下一個係大 1 個嘅數！`,
    hintEn: `Tap each tile from ${fwdNums[0]} and add 1 each hop!`,
    choices: makeChoices(fwdNums[fwdMiss], Math.max(1, fwdNums[0] - 2), Math.min(50, fwdNums[4] + 2)),
  });

  // Task 2: Backward count across a tens boundary (THE #1 K2 EXAM TRAP! e.g. 22, 21, 20, [?], 18)
  const b2 = pickBoundary();
  const bwdNums = [b2 + 2, b2 + 1, b2, b2 - 1, b2 - 2];
  const bwdMiss = randInt(2, 3); // specifically tests 20 or 19!
  tasks.push({
    id: `nl-1-${Date.now()}`,
    taskKind: 'track_bwd',
    conceptId: 'count_backward',
    stageLabelZh: '② 倒數過十位王牌訓練（Count Back）',
    stageLabelEn: 'Step 2 · Count Backwards',
    nums: bwdNums,
    missingIdx: bwdMiss,
    targetNumber: bwdNums[bwdMiss],
    answer: bwdNums[bwdMiss],
    promptZh: `倒數（越數越細，小心過十位！）：空位應該填邊個數字？`,
    promptEn: `Count backwards (−1): Watch the tens boundary! Which number is missing?`,
    hintZh: `倒數係每次減 1：${bwdNums[0]} → ${bwdNums[1]} → ${bwdNums[2]}… 細 1 個係邊個？`,
    hintEn: `Counting backwards subtracts 1 each step: ${bwdNums[0]}, ${bwdNums[1]}... what is 1 less?`,
    choices: makeChoices(bwdNums[bwdMiss], Math.max(1, bwdNums[4] - 2), Math.min(50, bwdNums[0] + 2)),
  });

  // Task 3: Montessori Ten-Bars + Unit Beads Place Value Builder!
  const tens = randInt(1, Math.min(4, Math.floor((maxNum - 1) / 10)));
  const ones = randInt(2, 8);
  const pvTarget = tens * 10 + ones;
  tasks.push({
    id: `nl-2-${Date.now()}`,
    taskKind: 'place_value',
    conceptId: 'place_value',
    stageLabelZh: '③ 蒙特梭利十位棒＋個位珠（Place Value）',
    stageLabelEn: 'Step 3 · Build Tens & Ones',
    targetNumber: pvTarget,
    answer: pvTarget,
    promptZh: `用「十位金色珠棒（10）」同「個位木珠（1）」，親手砌出數字 ${pvTarget}！`,
    promptEn: `Use Ten-Bars (10) and One-Beads (1) to build the number ${pvTarget}!`,
    hintZh: `${pvTarget} 入面有 ${tens} 條十位棒（${tens * 10}）同 ${ones} 粒個位珠（${ones}）！`,
    hintEn: `${pvTarget} has ${tens} ten-bar${tens > 1 ? 's' : ''} (${tens * 10}) and ${ones} one-beads!`,
    choices: [pvTarget],
  });

  // Task 4: P1 Interview Quick-Fire — What comes BEFORE?
  const anchorBefore = pickBoundary(); // e.g., before 20 = 19!
  tasks.push({
    id: `nl-3-${Date.now()}`,
    taskKind: 'before_after',
    conceptId: 'before_after',
    stageLabelZh: '④ 升小一快問：前面係邊個？（Before）',
    stageLabelEn: 'Step 4 · What Comes Before?',
    anchorNum: anchorBefore,
    askRelation: 'before',
    targetNumber: anchorBefore - 1,
    answer: anchorBefore - 1,
    promptZh: `考官快問：排喺「${anchorBefore}」前面一個（細 1 個）係邊個數字？`,
    promptEn: `Quick question: What number comes just BEFORE ${anchorBefore}? (1 less)`,
    hintZh: `「前面 / before」就係倒退 1 步（${anchorBefore} − 1）！`,
    hintEn: `"Before" means 1 step backwards (${anchorBefore} − 1)!`,
    choices: makeChoices(anchorBefore - 1, Math.max(1, anchorBefore - 3), Math.min(50, anchorBefore + 3)),
  });

  // Task 5: P1 Interview Quick-Fire — What comes BETWEEN?
  const mid = randInt(12, Math.min(48, maxNum - 1));
  tasks.push({
    id: `nl-4-${Date.now()}`,
    taskKind: 'before_after',
    conceptId: 'before_after',
    stageLabelZh: '⑤ 升小一快問：中間係邊個？（Between）',
    stageLabelEn: 'Step 5 · What Comes Between?',
    anchorNum: mid,
    askRelation: 'between',
    targetNumber: mid,
    answer: mid,
    promptZh: `考官快問：邊個數字夾喺「${mid - 1}」同「${mid + 1}」正中間？`,
    promptEn: `Quick question: What number comes BETWEEN ${mid - 1} and ${mid + 1}?`,
    hintZh: `順住數一次：${mid - 1} → （？）→ ${mid + 1}！`,
    hintEn: `Count on from ${mid - 1}: ${mid - 1}, ?, ${mid + 1}!`,
    choices: makeChoices(mid, Math.max(1, mid - 3), Math.min(50, mid + 3)),
  });

  return tasks;
}

// ============================================================================
// MODULE 4: BILINGUAL AI MATH TUTOR / P1 INTERVIEW DECK
// ============================================================================
export interface AiMathQuestion {
  id: string;
  conceptId: MathConceptId;
  conceptLabelZh: string;
  conceptLabelEn: string;
  visualType: 'bond' | 'story_add' | 'story_sub' | 'story_compare' | 'track_bwd';
  answer: number;
  equation: string;
  promptZh: string;
  promptEn: string;
  scaffoldHintZh: string;
  scaffoldHintEn: string;
  // Visual table payload
  total?: number;
  partA?: number;
  partB?: number;
  objA?: MathStoryObject;
  objB?: MathStoryObject;
  trackNums?: number[];
  missingIdx?: number;
}

export function generateAiInterviewDeck(count = 6): AiMathQuestion[] {
  const objs = shuffle(MATH_STORY_OBJECTS);
  const deck: AiMathQuestion[] = [];

  // Q1: Warm-up real-life addition
  {
    const obj = objs[0];
    const a = randInt(2, 5);
    const b = randInt(2, 4);
    const ans = a + b;
    deck.push({
      id: `ai-q1-${Date.now()}`,
      conceptId: 'story_add',
      conceptLabelZh: '實景加法（一共）',
      conceptLabelEn: 'Addition (altogether)',
      visualType: 'story_add',
      answer: ans,
      equation: `${a} + ${b} = ${ans}`,
      promptZh: `睇下枱面：原本有 ${a} ${obj.zhMeasure}${obj.zhName}，再加多 ${b} ${obj.zhMeasure}。請問一共有幾多${obj.zhMeasure}呀？`,
      promptEn: `Look at the table! There are ${a} ${obj.enPlural}, and ${b} more join in. How many ${obj.enPlural} altogether?`,
      scaffoldHintZh: `我哋由左邊 ${a} 開始再順住數多 ${b} 個！`,
      scaffoldHintEn: `Let's start from ${a} and count on ${b} more!`,
      partA: a,
      partB: b,
      total: ans,
      objA: obj,
    });
  }

  // Q2: Number Bond missing part (3–10)
  {
    const total = randInt(5, 9);
    const a = randInt(2, total - 2);
    const ans = total - a;
    deck.push({
      id: `ai-q2-${Date.now()}`,
      conceptId: 'bonds_missing',
      conceptLabelZh: '分與合推理',
      conceptLabelEn: 'Number Bonds',
      visualType: 'bond',
      answer: ans,
      equation: `${a} + ${ans} = ${total}`,
      promptZh: `考下你分與合：總共有 ${total} 粒木珠，左邊碗放咗 ${a} 粒，右邊碗應該放幾多粒先啱呀？`,
      promptEn: `Let's do a number bond! We have ${total} beads altogether. ${a} are in the left bowl. How many beads go in the right bowl?`,
      scaffoldHintZh: `左邊已經有 ${a} 粒，伸手指由 ${a} 數上去到 ${total}，睇下數咗幾多隻手指！`,
      scaffoldHintEn: `Start from ${a} and count up on your fingers until you reach ${total}!`,
      total,
      partA: a,
      partB: ans,
    });
  }

  // Q3: Real-life subtraction ("left")
  {
    const obj = objs[1];
    const total = randInt(6, 9);
    const away = randInt(2, total - 2);
    const ans = total - away;
    deck.push({
      id: `ai-q3-${Date.now()}`,
      conceptId: 'story_sub',
      conceptLabelZh: '實景減法（仲剩）',
      conceptLabelEn: 'Subtraction (left)',
      visualType: 'story_sub',
      answer: ans,
      equation: `${total} − ${away} = ${ans}`,
      promptZh: `枱面原本有 ${total} ${obj.zhMeasure}${obj.zhName}，如果${obj.verbAwayZh} ${away} ${obj.zhMeasure}，仲剩幾多${obj.zhMeasure}呀？`,
      promptEn: `There are ${total} ${obj.enPlural}. If ${away} ${obj.verbAwayEn}, how many ${obj.enPlural} are left?`,
      scaffoldHintZh: `睇下劃走咗 ${away} 個之後，仲有邊啲留喺枱面？一齊逐個數！`,
      scaffoldHintEn: `Look at the ones not crossed out — let's count how many are still left!`,
      total,
      partA: total,
      partB: away,
      objA: obj,
    });
  }

  // Q4: Tens-crossing backward counting (classic HK P1 interview!)
  {
    const boundary = [10, 20, 30][randInt(0, 2)];
    const trackNums = [boundary + 2, boundary + 1, boundary, boundary - 1, boundary - 2];
    const missingIdx = 3; // e.g., 19 or 29!
    const ans = trackNums[missingIdx];
    deck.push({
      id: `ai-q4-${Date.now()}`,
      conceptId: 'count_backward',
      conceptLabelZh: '倒數過十位',
      conceptLabelEn: 'Count Backwards',
      visualType: 'track_bwd',
      answer: ans,
      equation: `${boundary} − 1 = ${ans}`,
      promptZh: `我哋一齊倒數呀！${trackNums[0]}、${trackNums[1]}、${trackNums[2]}…… 下一個比 ${boundary} 細 1 個嘅數字係幾多呀？`,
      promptEn: `Let's count backwards! ${trackNums[0]}, ${trackNums[1]}, ${trackNums[2]}... what number comes next?`,
      scaffoldHintZh: `記住倒數係越數越細，${boundary} 前面一個係 ${boundary - 1} 頭字尾 9 嗰個數呀！`,
      scaffoldHintEn: `Counting backwards gets smaller — what number is 1 less than ${boundary}?`,
      trackNums,
      missingIdx,
    });
  }

  // Q5: Compare difference ("how many more?")
  {
    const objA = objs[2];
    const objB = objs[3];
    const big = randInt(5, 8);
    const diff = randInt(1, 3);
    const small = big - diff;
    deck.push({
      id: `ai-q5-${Date.now()}`,
      conceptId: 'story_compare',
      conceptLabelZh: '比較多幾多',
      conceptLabelEn: 'Compare Difference',
      visualType: 'story_compare',
      answer: diff,
      equation: `${big} − ${small} = ${diff}`,
      promptZh: `上面有 ${big} ${objA.zhMeasure}${objA.zhName}，下面有 ${small} ${objB.zhMeasure}${objB.zhName}。${objA.zhName}比${objB.zhName}多幾多${objA.zhMeasure}呀？`,
      promptEn: `There are ${big} ${objA.enPlural} and ${small} ${objB.enPlural}. How many more ${objA.enPlural} than ${objB.enPlural}?`,
      scaffoldHintZh: `睇下上下一對一配對完，上面多出嚟嗰幾粒就係答案喇！`,
      scaffoldHintEn: `Match them one-by-one — count the extra ${objA.enPlural} at the end!`,
      partA: big,
      partB: small,
      objA,
      objB,
    });
  }

  // Q6: Reverse thinking number bond / story
  {
    const obj = objs[4];
    const total = randInt(7, 10);
    const start = randInt(3, total - 2);
    const ans = total - start;
    deck.push({
      id: `ai-q6-${Date.now()}`,
      conceptId: 'story_missing',
      conceptLabelZh: '逆向思維應用題',
      conceptLabelEn: 'Missing Part Story',
      visualType: 'bond',
      answer: ans,
      equation: `${start} + ${ans} = ${total}`,
      promptZh: `最後一題面試挑戰！你已經有 ${start} ${obj.zhMeasure}${obj.zhName}，要湊夠 ${total} ${obj.zhMeasure}，仲差幾多${obj.zhMeasure}呀？`,
      promptEn: `Final challenge! You have ${start} ${obj.enPlural}, and you want ${total} altogether. How many more do you need?`,
      scaffoldHintZh: `由 ${start} 順住數到 ${total}，睇下數多咗幾多個？`,
      scaffoldHintEn: `Count on from ${start} up to ${total} to find how many more!`,
      total,
      partA: start,
      partB: ans,
      objA: obj,
    });
  }

  return shuffle(deck).slice(0, count);
}

// ============================================================================
// CONCEPT MASTERY RADAR (Parent Insights in localStorage)
// ============================================================================
const CONCEPT_STORAGE_KEY = 'seedbox_math_concept_radar_v1';

export interface MathConceptStat {
  correct: number;
  wrong: number;
  lastUpdated: number;
}

export const MATH_CONCEPT_LABELS: Record<MathConceptId, { zh: string; en: string }> = {
  bonds_split: { zh: '動手分與合', en: 'Number Bonds Split' },
  bonds_missing: { zh: '工作紙分與合填空', en: 'Missing Bond Part' },
  story_add: { zh: '實景加法（一共）', en: 'Addition (altogether)' },
  story_sub: { zh: '實景減法（仲剩）', en: 'Subtraction (left)' },
  story_compare: { zh: '比較多幾多', en: 'How Many More' },
  story_missing: { zh: '逆向填空（仲差幾多）', en: 'Missing Addend' },
  count_forward: { zh: '順數過十位', en: 'Count On' },
  count_backward: { zh: '倒數過十位', en: 'Count Backwards' },
  before_after: { zh: '前面／後面／中間', en: 'Before / Between' },
  place_value: { zh: '十位與個位', en: 'Tens & Ones' },
};

export function loadMathConceptRadar(): Partial<Record<MathConceptId, MathConceptStat>> {
  try {
    const raw = localStorage.getItem(CONCEPT_STORAGE_KEY);
    if (!raw) return {};
    return JSON.parse(raw) as Partial<Record<MathConceptId, MathConceptStat>>;
  } catch {
    return {};
  }
}

export function recordMathConceptAttempt(conceptId: MathConceptId, isCorrect: boolean) {
  try {
    const current = loadMathConceptRadar();
    const prev = current[conceptId] || { correct: 0, wrong: 0, lastUpdated: 0 };
    current[conceptId] = {
      correct: prev.correct + (isCorrect ? 1 : 0),
      wrong: prev.wrong + (isCorrect ? 0 : 1),
      lastUpdated: Date.now(),
    };
    localStorage.setItem(CONCEPT_STORAGE_KEY, JSON.stringify(current));
  } catch {
    // ignore quota errors
  }
}
