/**
 * Official Trinity College London GESE Grade 1 (CEFR Pre-A1)
 * - Full 7 Official Themes + Full 5-Minute Randomized Mock Exam
 * - 100% Real Nano Banana Photographs (zero emojis, zero hardcoded age, zero visible text labels!)
 * - True per-session randomization: fresh random cards + random opening question + random question plan every time!
 */

export interface TrinityVisualItem {
  id: string;
  labelEn: string;
  labelZh: string;
  category: 'greetings' | 'classroom' | 'body' | 'animals' | 'numbers' | 'colours' | 'clothes';
  /** Keywords that count as a factual match when Miss Emma asks about THIS photo */
  matchKeywords: string[];
  count?: number;
  pluralNote?: string;
}

export interface TrinityTopicModule {
  id: string;
  badge: string;
  titleEn: string;
  titleZh: string;
  durationLabel: string;
  isFullMock?: boolean;
  syllabusFocusZh: string;
  /** Pool of varied natural British examiner opening lines (one picked randomly each session!) */
  openingPool: string[];
  parentTipZh: string;
  visualItems: TrinityVisualItem[];
  targetTurns: number;
}

export interface RandomizedTrinitySession {
  seed: number;
  openingLine: string;
  openingHighlightId: string;
  openingQuestionType: 'open' | 'factual';
  visualItems: TrinityVisualItem[];
  questionPlan: string[];
}

export const ALL_TRINITY_ITEMS: TrinityVisualItem[] = [
  // Greetings & Personal Info (Open-ended!)
  { id: 'wave', labelEn: 'Hello', labelZh: '打招呼', category: 'greetings', matchKeywords: ['hello', 'hi', 'morning', 'afternoon'] },
  { id: 'age', labelEn: 'How old are you?', labelZh: '年齡（開放題）', category: 'greetings', matchKeywords: ['old', 'years', 'three', 'four', 'five', 'six', 'seven', '3', '4', '5', '6', '7'] },
  { id: 'happy', labelEn: 'feelings', labelZh: '心情（開放題）', category: 'greetings', matchKeywords: ['happy', 'fine', 'good', 'great', 'okay', 'tired', 'hungry', 'excited'] },
  { id: 'bye', labelEn: 'Goodbye', labelZh: '再見', category: 'greetings', matchKeywords: ['bye', 'goodbye', 'see you'] },

  // Classroom Objects
  { id: 'book', labelEn: 'book', labelZh: '書本', category: 'classroom', matchKeywords: ['book', 'books'] },
  { id: 'pencil', labelEn: 'pencil', labelZh: '鉛筆', category: 'classroom', matchKeywords: ['pencil', 'pencils'] },
  { id: 'pen', labelEn: 'pen', labelZh: '原子筆', category: 'classroom', matchKeywords: ['pen', 'pens'] },
  { id: 'chair', labelEn: 'chair', labelZh: '椅子', category: 'classroom', matchKeywords: ['chair', 'chairs'] },
  { id: 'bag', labelEn: 'school bag', labelZh: '書包', category: 'classroom', matchKeywords: ['bag', 'backpack', 'schoolbag'] },
  { id: 'door', labelEn: 'door', labelZh: '門', category: 'classroom', matchKeywords: ['door', 'doors'] },
  { id: 'window', labelEn: 'window', labelZh: '窗', category: 'classroom', matchKeywords: ['window', 'windows'] },
  { id: 'rubber', labelEn: 'rubber', labelZh: '擦膠', category: 'classroom', matchKeywords: ['rubber', 'eraser'] },

  // Face & Body
  { id: 'eyes', labelEn: 'eyes', labelZh: '眼睛', category: 'body', matchKeywords: ['eye', 'eyes'] },
  { id: 'ears', labelEn: 'ears', labelZh: '耳朵', category: 'body', matchKeywords: ['ear', 'ears'] },
  { id: 'nose', labelEn: 'nose', labelZh: '鼻子', category: 'body', matchKeywords: ['nose'] },
  { id: 'mouth', labelEn: 'mouth', labelZh: '嘴巴', category: 'body', matchKeywords: ['mouth'] },
  { id: 'hands', labelEn: 'hands', labelZh: '雙手', category: 'body', matchKeywords: ['hand', 'hands'] },
  { id: 'feet', labelEn: 'two feet', labelZh: '雙腳（不規則眾數）', category: 'body', matchKeywords: ['feet', 'foot'], pluralNote: 'one foot → two feet' },
  { id: 'teeth', labelEn: 'teeth', labelZh: '牙齒（不規則眾數）', category: 'body', matchKeywords: ['teeth', 'tooth'], pluralNote: 'one tooth → many teeth' },
  { id: 'head', labelEn: 'head', labelZh: '頭', category: 'body', matchKeywords: ['head'] },

  // Common Animals
  { id: 'dog', labelEn: 'dog', labelZh: '狗', category: 'animals', matchKeywords: ['dog', 'puppy', 'dogs'] },
  { id: 'cat', labelEn: 'cat', labelZh: '貓', category: 'animals', matchKeywords: ['cat', 'kitten', 'cats'] },
  { id: 'cow', labelEn: 'cow', labelZh: '乳牛', category: 'animals', matchKeywords: ['cow', 'cows'] },
  { id: 'sheep', labelEn: 'sheep', labelZh: '綿羊（單眾同形）', category: 'animals', matchKeywords: ['sheep', 'lamb'], pluralNote: 'one sheep → two sheep' },
  { id: 'lion', labelEn: 'lion', labelZh: '獅子', category: 'animals', matchKeywords: ['lion', 'lions'] },
  { id: 'elephant', labelEn: 'elephant', labelZh: '大象', category: 'animals', matchKeywords: ['elephant', 'elephants'] },
  { id: 'fish', labelEn: 'fish', labelZh: '魚（單眾同形）', category: 'animals', matchKeywords: ['fish'], pluralNote: 'one fish → two fish' },
  { id: 'mouse', labelEn: 'mouse', labelZh: '老鼠（不規則眾數）', category: 'animals', matchKeywords: ['mouse', 'mice'], pluralNote: 'one mouse → two mice' },

  // Numbers 1–20
  { id: 'apples-3', labelEn: '3 apples', labelZh: '3 個蘋果', category: 'numbers', matchKeywords: ['three', '3'], count: 3 },
  { id: 'apples-4', labelEn: '4 apples', labelZh: '4 個蘋果', category: 'numbers', matchKeywords: ['four', '4'], count: 4 },
  { id: 'stars-5', labelEn: '5 stars', labelZh: '5 粒星', category: 'numbers', matchKeywords: ['five', '5'], count: 5 },
  { id: 'ducks-7', labelEn: '7 ducks', labelZh: '7 隻鴨仔', category: 'numbers', matchKeywords: ['seven', '7'], count: 7 },
  { id: 'n11', labelEn: '11', labelZh: '十一', category: 'numbers', matchKeywords: ['eleven', '11'], count: 11 },
  { id: 'n12', labelEn: '12', labelZh: '十二', category: 'numbers', matchKeywords: ['twelve', '12'], count: 12 },
  { id: 'n15', labelEn: '15', labelZh: '十五', category: 'numbers', matchKeywords: ['fifteen', '15'], count: 15 },
  { id: 'n18', labelEn: '18', labelZh: '十八', category: 'numbers', matchKeywords: ['eighteen', '18'], count: 18 },
  { id: 'n20', labelEn: '20', labelZh: '二十', category: 'numbers', matchKeywords: ['twenty', '20'], count: 20 },

  // Colours
  { id: 'red-ball', labelEn: 'red ball', labelZh: '紅色波', category: 'colours', matchKeywords: ['red', 'ball'] },
  { id: 'blue-car', labelEn: 'blue car', labelZh: '藍色車', category: 'colours', matchKeywords: ['blue', 'car'] },
  { id: 'red', labelEn: 'red balloon', labelZh: '紅色氣球', category: 'colours', matchKeywords: ['red', 'balloon'] },
  { id: 'yellow', labelEn: 'yellow star', labelZh: '黃色星星', category: 'colours', matchKeywords: ['yellow', 'star'] },
  { id: 'green', labelEn: 'green frog', labelZh: '綠色青蛙', category: 'colours', matchKeywords: ['green', 'frog'] },
  { id: 'orange', labelEn: 'orange', labelZh: '橙色', category: 'colours', matchKeywords: ['orange'] },
  { id: 'purple', labelEn: 'purple grapes', labelZh: '紫色提子', category: 'colours', matchKeywords: ['purple', 'grapes', 'grape'] },
  { id: 'pink', labelEn: 'pink flower', labelZh: '粉紅花', category: 'colours', matchKeywords: ['pink', 'flower'] },
  { id: 'brown', labelEn: 'brown bear', labelZh: '啡色熊', category: 'colours', matchKeywords: ['brown', 'bear', 'teddy'] },

  // Everyday Clothes & Plurals
  { id: 'tshirt', labelEn: 'T-shirt', labelZh: 'T恤', category: 'clothes', matchKeywords: ['t-shirt', 'tshirt', 'shirt'] },
  { id: 'dress', labelEn: 'dress', labelZh: '連身裙', category: 'clothes', matchKeywords: ['dress'] },
  { id: 'trousers', labelEn: 'trousers', labelZh: '長褲', category: 'clothes', matchKeywords: ['trousers', 'pants'] },
  { id: 'shoes', labelEn: 'shoes', labelZh: '鞋', category: 'clothes', matchKeywords: ['shoe', 'shoes', 'sneakers'] },
  { id: 'socks', labelEn: 'socks', labelZh: '襪', category: 'clothes', matchKeywords: ['sock', 'socks'] },
  { id: 'hat', labelEn: 'hat', labelZh: '帽', category: 'clothes', matchKeywords: ['hat', 'cap'] },
  { id: 'children', labelEn: 'children', labelZh: '小朋友（不規則眾數）', category: 'clothes', matchKeywords: ['children', 'child', 'kids'], pluralNote: 'one child → two children' },
];

const byCat = (cat: TrinityVisualItem['category']) => ALL_TRINITY_ITEMS.filter((i) => i.category === cat);
const byIds = (ids: string[]) =>
  ids
    .map((id) => ALL_TRINITY_ITEMS.find((i) => i.id === id))
    .filter((x): x is TrinityVisualItem => Boolean(x));

export const TRINITY_GRADE1_MODULES: TrinityTopicModule[] = [
  {
    id: 'trinity-full-mock',
    badge: '🏆 全真 5 分鐘模擬考',
    titleEn: 'Full Trinity GESE Grade 1 Mock Exam',
    titleZh: 'Trinity Grade 1 全真 5 分鐘模擬面試',
    durationLabel: '每次隨機抽 8 張實景相片 · 8 輪互動',
    isFullMock: true,
    syllabusFocusZh: '每次入去都隨機抽唔同相片同問題！涵蓋開放式自我介紹（唔限年齡答案）、動物、顏色、數字、課室指令同不規則眾數。',
    openingPool: [
      "Hello! Welcome! I'm Miss Emma. What is your name?",
      "Hi there! Nice to meet you! I'm Miss Emma. How are you today?",
      "Good day! Welcome to our room! Tell me, what's your name?",
      "Hello! I'm Miss Emma! Are you ready to chat? How old are you?",
      "Hi! Lovely to see you! What is your name?",
    ],
    parentTipZh: '開放問題（名字、幾歲、鍾意咩顏色）小朋友點答都得，Miss Emma 會跟返佢真實答案練完整句；實景相片題則會嚴格核對有冇答錯！',
    visualItems: byIds(['dog', 'cow', 'red-ball', 'blue-car', 'apples-4', 'feet', 'book', 'hat']),
    targetTurns: 8,
  },
  {
    id: 'trinity-greetings',
    badge: '必考主題 1',
    titleEn: 'Greetings & Personal Info',
    titleZh: '打招呼與自我介紹（開放對答）',
    durationLabel: '隨機問法 · 5 輪互動',
    syllabusFocusZh: '100% 開放式自然對答：按小朋友真實名字、真實年齡（3/4/5/6 歲都得！）、心情同喜好靈活接落去，練完整英文句。',
    openingPool: [
      "Hello! I'm Miss Emma. What is your name?",
      "Good morning! Nice to meet you! How are you today?",
      "Hi there! I'm Miss Emma. How old are you?",
      "Hello! Welcome! Tell me, what's your name?",
    ],
    parentTipZh: '呢關全部係開放式個人問題，冇固定答案——小朋友講 4 歲就會練 "I am four years old."，講開心就練 "I am happy today."！',
    visualItems: byIds(['wave', 'age', 'happy', 'bye']),
    targetTurns: 5,
  },
  {
    id: 'trinity-classroom',
    badge: '必考主題 2',
    titleEn: 'Classroom Objects & Commands',
    titleZh: '課室物件與聽指令動作（TPR）',
    durationLabel: '隨機洗牌 · 6 輪互動',
    syllabusFocusZh: '隨機考課室物件＋聽指令點選（Point to / Show me）＋用完整句答 "This is a..."。',
    openingPool: [
      "Hello! Look at our classroom table! Can you point to the {card0}?",
      "Hi! Look closely at the pictures! What is this highlighted thing?",
      "Hello! Let's check our school things! Show me the {card0}, please!",
      "Hi there! Look at this picture on the table. What is it?",
    ],
    parentTipZh: '相片下底唔顯示英文答案，等小朋友真係憑圖認出物件同講完整句 "This is a book / pencil / chair!"',
    visualItems: byCat('classroom'),
    targetTurns: 6,
  },
  {
    id: 'trinity-body',
    badge: '必考主題 3',
    titleEn: 'Face & Body Parts',
    titleZh: '五官與身體部位（Simon Says）',
    durationLabel: '隨機洗牌 · 6 輪互動',
    syllabusFocusZh: '隨機考五官同身體部位（eyes, ears, nose, mouth, hands, feet, teeth）＋動作指令 Touch your...！',
    openingPool: [
      "Hello! Let's play Simon Says! Can you touch your nose and tell me what it is?",
      "Hi! Look at this picture! What body part is this?",
      "Hello! Can you show me your hands? How many hands do you have?",
      "Hi there! Point to the {card0} on the table, please!",
    ],
    parentTipZh: '留意不規則眾數：two feet / white teeth，Miss Emma 會溫柔引導小朋友用完整句答！',
    visualItems: byCat('body'),
    targetTurns: 6,
  },
  {
    id: 'trinity-animals',
    badge: '必考主題 4',
    titleEn: 'Common Animals',
    titleZh: '常見動物（嚴格辨認防亂答）',
    durationLabel: '隨機洗牌 · 6 輪互動',
    syllabusFocusZh: '8 種真實動物相片隨機出題：狗/貓/牛/羊/獅/象/魚/鼠，答錯動物會即刻溫柔糾正，並配合開放問「最鍾意咩動物」。',
    openingPool: [
      "Hello! Look at these real animals! What animal is highlighted here?",
      "Hi! Let's visit the animals! Can you point to the {card0}?",
      "Hello! Tell me first, what is your favourite animal?",
      "Hi there! Look at this picture. Is this a {card0} or a {card1}?",
    ],
    parentTipZh: '如果高亮係狗但小朋友講貓，Miss Emma 會即刻話唔係貓並俾聲音提示（woof woof），絕唔會答錯都話啱！',
    visualItems: byCat('animals'),
    targetTurns: 6,
  },
  {
    id: 'trinity-numbers',
    badge: '必考主題 5',
    titleEn: 'Numbers 1 to 20',
    titleZh: '數字 1–20 與實物數數',
    durationLabel: '隨機抽題 · 6 輪互動',
    syllabusFocusZh: '隨機抽實物相片數數（3 蘋果、4 蘋果、5 星星、7 鴨仔）＋認讀 11–20，答啱數目並講完整句 "There are..."。',
    openingPool: [
      "Hello! Let's count together! Look at this picture—how many can you see?",
      "Hi! Can you find number {numCard} on the table?",
      "Hello! Look at the highlighted card. What number is it?",
      "Hi there! Let's count! How many things are in this picture?",
    ],
    parentTipZh: '鼓勵小朋友用完整句回答數量："There are four apples." / "It is number twelve."',
    visualItems: byIds(['apples-3', 'apples-4', 'stars-5', 'ducks-7', 'n11', 'n12', 'n15', 'n20']),
    targetTurns: 6,
  },
  {
    id: 'trinity-colours',
    badge: '必考主題 6',
    titleEn: 'Colours (Anti-Rote Q&A)',
    titleZh: '顏色與靈活是非題（防背稿）',
    durationLabel: '隨機洗牌 · 6 輪互動',
    syllabusFocusZh: '隨機切換 "What colour is this?"、"Is this green?" 同開放問 "What is your favourite colour?"。',
    openingPool: [
      "Hello! Look at these bright colours! What colour is this highlighted picture?",
      "Hi! Tell me, what is your favourite colour?",
      "Hello! Look at the {card0}—is it green?",
      "Hi there! Can you point to something {colorWord} on the table?",
    ],
    parentTipZh: '是非題鼓勵答完整句："Yes, it is!" 或 "No, it is red!"；最鍾意顏色則冇固定答案，按小朋友真實喜好答就得！',
    visualItems: byIds(['red', 'blue-car', 'yellow', 'green', 'orange', 'purple', 'pink', 'brown']),
    targetTurns: 6,
  },
  {
    id: 'trinity-clothes',
    badge: '必考主題 7',
    titleEn: 'Clothes & Irregular Plurals',
    titleZh: '日常衣物與不規則眾數重點',
    durationLabel: '隨機洗牌 · 6 輪互動',
    syllabusFocusZh: '隨機考衣物（T-shirt, dress, trousers, shoes, socks, hat）＋ Grade 1 必考單眾數（These are... / two feet / two children）。',
    openingPool: [
      "Hello! Look at these clothes! What is in this highlighted picture?",
      "Hi! Can you point to the {card0} on the table?",
      "Hello! Tell me, what colour is your T-shirt or clothes today?",
      "Hi there! Look at this picture—is it a hat or shoes?",
    ],
    parentTipZh: '成對衣物（shoes / socks / trousers）鼓勵用 "These are shoes!"，單件用 "This is a hat!"。',
    visualItems: byIds(['tshirt', 'dress', 'trousers', 'shoes', 'socks', 'hat', 'feet', 'children']),
    targetTurns: 6,
  },
];

function shuffle<T>(arr: T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function pickRandom<T>(arr: T[], avoid?: T): T {
  const filtered = avoid && arr.length > 1 ? arr.filter((x) => x !== avoid) : arr;
  return filtered[Math.floor(Math.random() * filtered.length)];
}

/**
 * Build a truly fresh, randomized Trinity Grade 1 session every single time!
 * - Full Mock Exam draws 8 fresh cards across all 7 categories from the 50+ real photo pool!
 * - Every topic shuffles card order, picks a different random opening question, and builds a fresh question plan!
 */
export function buildRandomTrinitySession(
  topic: TrinityTopicModule,
  lastOpening?: string
): RandomizedTrinitySession {
  const seed = Math.floor(Math.random() * 1_000_000);

  let visualItems: TrinityVisualItem[];
  if (topic.isFullMock) {
    // Draw a fresh balanced 8-card real photo set from ALL 7 categories!
    const animals = shuffle(byCat('animals')).slice(0, 2);
    const colours = shuffle(byCat('colours')).slice(0, 1);
    const numbers = shuffle(byCat('numbers')).slice(0, 1);
    const classroom = shuffle(byCat('classroom')).slice(0, 1);
    const body = shuffle(byCat('body')).slice(0, 1);
    const clothes = shuffle(byCat('clothes')).slice(0, 2);
    visualItems = shuffle([...animals, ...colours, ...numbers, ...classroom, ...body, ...clothes]).slice(0, 8);
  } else {
    visualItems = shuffle(topic.visualItems);
  }

  const card0 = visualItems[0];
  const card1 = visualItems[1] || visualItems[0];
  const numCard = visualItems.find((i) => i.id.startsWith('n')) || visualItems.find((i) => i.count) || card0;
  const colorWord = card0.labelEn.split(' ')[0];

  const rawTemplate = pickRandom(topic.openingPool, lastOpening);
  const openingLine = rawTemplate
    .replace('{card0}', card0.labelEn)
    .replace('{card1}', card1.labelEn)
    .replace('{numCard}', numCard.labelEn)
    .replace('{colorWord}', colorWord);

  // Determine whether the opening line is an open personal question or asks about a specific highlighted card
  const isOpenOpening =
    /your name|how old|how are you|favourite|wearing|clothes today/i.test(openingLine);
  const openingHighlightId = isOpenOpening
    ? ''
    : openingLine.includes(numCard.labelEn)
      ? numCard.id
      : card0.id;

  // Build a randomized varied question blueprint for Gemini 4 Hydrogen so no two sessions repeat!
  const remainingCards = shuffle(visualItems.filter((c) => c.id !== openingHighlightId));
  const questionPlan: string[] = [];

  if (topic.isFullMock) {
    const personalSteps = shuffle([
      'OPEN: Ask child name or age (accept ANY genuine age/name!)',
      'OPEN: Ask how they feel today or favourite colour/animal',
    ]);
    questionPlan.push(personalSteps[0]);
    remainingCards.slice(0, 5).forEach((c, idx) => {
      if (idx === 1) {
        questionPlan.push(`TPR+FACTUAL: Ask child to point to "${c.labelEn}" (id=${c.id}) and name it in a full sentence`);
      } else if (idx === 2 && c.category === 'colours') {
        questionPlan.push(`FACTUAL YES/NO: Highlight "${c.labelEn}" (id=${c.id}) and ask a playful tricky colour check (e.g. "Is this green?")`);
      } else if (c.pluralNote) {
        questionPlan.push(`FACTUAL PLURAL: Highlight "${c.labelEn}" (id=${c.id}) and test plural (${c.pluralNote})`);
      } else if (c.count) {
        questionPlan.push(`FACTUAL COUNT/NUM: Highlight "${c.labelEn}" (id=${c.id}) and ask how many / what number`);
      } else {
        questionPlan.push(`FACTUAL: Highlight "${c.labelEn}" (id=${c.id}) and ask what it is`);
      }
    });
    questionPlan.push('FAREWELL: Praise warmly and say Goodbye!');
  } else if (topic.id === 'trinity-greetings') {
    questionPlan.push(
      ...shuffle([
        'OPEN: Ask child name (accept ANY name)',
        'OPEN: Ask child age (accept ANY real age like 3, 4, 5, 6!)',
        'OPEN: Ask how they feel today (happy, fine, excited, tired...)',
        'OPEN: Ask favourite colour or animal (accept ANY answer)',
      ]),
      'FAREWELL: Warm goodbye!'
    );
  } else {
    remainingCards.slice(0, topic.targetTurns - 1).forEach((c, idx) => {
      if (idx % 3 === 1) {
        questionPlan.push(`TPR: Ask to point to "${c.labelEn}" (id=${c.id}) and say a full sentence`);
      } else if (idx % 3 === 2) {
        const other = remainingCards[(idx + 1) % remainingCards.length];
        questionPlan.push(`FACTUAL CHOICE: Highlight "${c.labelEn}" (id=${c.id}) and ask "Is this ${c.labelEn} or ${other.labelEn}?"`);
      } else {
        questionPlan.push(`FACTUAL: Highlight "${c.labelEn}" (id=${c.id}) and ask about it`);
      }
    });
    questionPlan.push('FAREWELL: Praise warmly and say Goodbye!');
  }

  return {
    seed,
    openingLine,
    openingHighlightId,
    openingQuestionType: isOpenOpening ? 'open' : 'factual',
    visualItems,
    questionPlan,
  };
}
