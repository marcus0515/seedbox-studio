/**
 * Official Trinity College London GESE Grade 1 (CEFR Pre-A1, 5-Minute Spoken English Exam)
 * Complete 7-Theme Syllabus + Full 5-Minute Mock Exam + Interactive Visual Examiner Cue Boards
 */

export interface TrinityVisualItem {
  id: string;
  labelEn: string;
  labelZh: string;
  emoji: string;
  colorHex?: string;
  /** Optional quantity for counting questions */
  count?: number;
  /** Optional plural cue for irregular plural questions */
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
  /** Opening greeting & question spoken by Miss Emma */
  openingLine: string;
  /** Official examiner sample questions & variations (anti-rote!) */
  examinerQuestions: string[];
  /** Official TPR listening commands for Grade 1 */
  tprCommands: string[];
  /** Parent helpful Cantonese coaching tip */
  parentTipZh: string;
  /** Visual picture cards shown on the Montessori table beside Miss Emma */
  visualItems: TrinityVisualItem[];
  /** Target number of turns before Miss Emma gives a warm goodbye & report */
  targetTurns: number;
}

export const TRINITY_GRADE1_MODULES: TrinityTopicModule[] = [
  {
    id: 'trinity-full-mock',
    badge: '🏆 全真 5 分鐘模擬考',
    titleEn: 'Full Trinity GESE Grade 1 Mock Exam',
    titleZh: 'Trinity Grade 1 全真 5 分鐘模擬面試',
    durationLabel: '約 5 分鐘 · 8–10 輪互動',
    isFullMock: true,
    syllabusFocusZh: '完整模擬倫敦考官流程：打招呼 → 問名字年齡 → 顏色/動物/數字/身體指令 → 不規則眾數 → 講 Goodbye！',
    openingLine: "Hello! Welcome! My name is Miss Emma. What is your name?",
    examinerQuestions: [
      "What is your name? / How old are you? / How are you today?",
      "Look at the table! What animal is this? Is this a cow or a lion?",
      "What colour is the ball? Is the car blue?",
      "How many apples can you see? Let's count!",
      "Point to the red apple! / Touch your nose!",
      "Look! One foot, two...? One tooth, two...?",
      "Thank you! You did wonderfully today. Goodbye!",
    ],
    tprCommands: [
      "Point to the dog!",
      "Touch your nose!",
      "Show me the red ball!",
      "Tap the yellow star!",
    ],
    parentTipZh: '官方 Grade 1 接受 1–2 字短答（如 "Five" / "Red"），最緊要聽得明、唔好死背稿，同埋開頭講 Hello、臨走記得講 Goodbye！',
    visualItems: [
      { id: 'dog', labelEn: 'dog', labelZh: '狗', emoji: '🐶' },
      { id: 'cow', labelEn: 'cow', labelZh: '乳牛', emoji: '🐮' },
      { id: 'red-ball', labelEn: 'red ball', labelZh: '紅色波', emoji: '🔴', colorHex: '#D94B3D' },
      { id: 'blue-car', labelEn: 'blue car', labelZh: '藍色車', emoji: '🚙', colorHex: '#3574B8' },
      { id: 'apples-4', labelEn: '4 apples', labelZh: '4 個蘋果', emoji: '🍎🍎🍎🍎', count: 4 },
      { id: 'feet', labelEn: 'two feet', labelZh: '兩隻腳 (feet)', emoji: '🦶🦶', pluralNote: 'one foot → two feet' },
      { id: 'book', labelEn: 'book', labelZh: '書本', emoji: '📖' },
      { id: 'hat', labelEn: 'hat', labelZh: '帽', emoji: '👒' },
    ],
    targetTurns: 9,
  },
  {
    id: 'trinity-greetings',
    badge: '必考主題 1',
    titleEn: 'Greetings & Personal Info',
    titleZh: '打招呼與自我介紹',
    durationLabel: '約 2 分鐘 · 5 輪互動',
    syllabusFocusZh: '練習自然回應 Hello / Good morning、問名字、問年齡、問心情、主動講 Goodbye（避免木獨唔出聲）',
    openingLine: "Hello! Good morning! My name is Miss Emma. What's your name?",
    examinerQuestions: [
      "What's your name?",
      "Nice to meet you! How old are you?",
      "How are you today? Are you happy?",
      "Are you a boy or a girl?",
      "Thank you! Goodbye, see you next time!",
    ],
    tprCommands: [
      "Wave your hand and say hello!",
      "Show me five fingers!",
    ],
    parentTipZh: '考官會故意改問法（如 "What is your name?" vs "Are you five?"），幫小朋友習慣自然應對而唔係背誦！',
    visualItems: [
      { id: 'wave', labelEn: 'Hello!', labelZh: '打招呼', emoji: '👋' },
      { id: 'five', labelEn: '5 years old', labelZh: '五歲', emoji: '🖐️' },
      { id: 'happy', labelEn: 'happy / fine', labelZh: '開心', emoji: '😊' },
      { id: 'bye', labelEn: 'Goodbye!', labelZh: '再見', emoji: '🌈' },
    ],
    targetTurns: 5,
  },
  {
    id: 'trinity-classroom',
    badge: '必考主題 2',
    titleEn: 'Classroom Objects & Commands',
    titleZh: '課室物件與聽指令動作（TPR）',
    durationLabel: '約 3 分鐘 · 6 輪互動',
    syllabusFocusZh: '認識課室物件 + 聽懂考官指令（Point to / Show me / Tap）同 This / That 指示詞',
    openingLine: "Hello! Look at our classroom table! Can you point to the book?",
    examinerQuestions: [
      "What is this? (book / pencil / desk / chair / bag)",
      "Is this a pen or a pencil?",
      "What colour is the school bag?",
      "How many pencils are there?",
    ],
    tprCommands: [
      "Point to the book!",
      "Show me the chair!",
      "Tap the pencil!",
      "Point to the school bag!",
    ],
    parentTipZh: 'Trinity Grade 1 非常重視「聽指令做動作」！小朋友可以一邊喺螢幕點嗰件物件，一邊講出英文名。',
    visualItems: [
      { id: 'book', labelEn: 'book', labelZh: '書本', emoji: '📖' },
      { id: 'pencil', labelEn: 'pencil', labelZh: '鉛筆', emoji: '✏️' },
      { id: 'pen', labelEn: 'pen', labelZh: '原子筆', emoji: '🖊️' },
      { id: 'chair', labelEn: 'chair', labelZh: '椅子', emoji: '🪑' },
      { id: 'bag', labelEn: 'school bag', labelZh: '書包', emoji: '🎒' },
      { id: 'door', labelEn: 'door', labelZh: '門', emoji: '🚪' },
      { id: 'window', labelEn: 'window', labelZh: '窗', emoji: '🪟' },
      { id: 'rubber', labelEn: 'rubber', labelZh: '擦膠', emoji: '🧽' },
    ],
    targetTurns: 6,
  },
  {
    id: 'trinity-body',
    badge: '必考主題 3',
    titleEn: 'Face & Body Parts',
    titleZh: '五官與身體部位（Simon Says）',
    durationLabel: '約 3 分鐘 · 6 輪互動',
    syllabusFocusZh: '熟悉 eyes, ears, nose, mouth, hair, hands, feet, teeth + 實時做動作 Touch your nose!',
    openingLine: "Hello! Let's play a fun game! Can you touch your nose?",
    examinerQuestions: [
      "Touch your nose! Where is your nose?",
      "How many eyes do you have?",
      "Show me your ears! How many ears?",
      "Point to your mouth! And what are these white things? (teeth!)",
      "How many fingers on one hand?",
    ],
    tprCommands: [
      "Touch your nose!",
      "Touch your ears!",
      "Show me your hands!",
      "Point to your eyes!",
    ],
    parentTipZh: '考官好鍾意問 "How many eyes / ears / hands?" 同順便考 "two feet / teeth" 嘅眾數讀音！',
    visualItems: [
      { id: 'eyes', labelEn: 'eyes', labelZh: '眼睛', emoji: '👀' },
      { id: 'ears', labelEn: 'ears', labelZh: '耳朵', emoji: '👂' },
      { id: 'nose', labelEn: 'nose', labelZh: '鼻子', emoji: '👃' },
      { id: 'mouth', labelEn: 'mouth', labelZh: '嘴巴', emoji: '👄' },
      { id: 'hands', labelEn: 'hands', labelZh: '雙手', emoji: '🙌' },
      { id: 'feet', labelEn: 'feet', labelZh: '雙腳 (不規則)', emoji: '🦶🦶', pluralNote: 'one foot → two feet' },
      { id: 'teeth', labelEn: 'teeth', labelZh: '牙齒 (不規則)', emoji: '🦷', pluralNote: 'one tooth → many teeth' },
      { id: 'head', labelEn: 'head', labelZh: '頭', emoji: '🧒' },
    ],
    targetTurns: 6,
  },
  {
    id: 'trinity-animals',
    badge: '必考主題 4',
    titleEn: 'Common Animals',
    titleZh: '常見動物（寵物・農場・野生）',
    durationLabel: '約 3 分鐘 · 6 輪互動',
    syllabusFocusZh: '分辨 dog, cat, bird, fish, cow, pig, sheep, duck, lion, elephant, monkey, mouse + 動物單眾數',
    openingLine: "Hello! Look at all these lovely animals! Point to the dog, please!",
    examinerQuestions: [
      "What animal is this?",
      "Is this a cat or a lion?",
      "Which animal is big? (elephant!)",
      "Look! One sheep, two...? One mouse, two...?",
      "What is your favourite animal?",
    ],
    tprCommands: [
      "Point to the cow!",
      "Show me the lion!",
      "Tap the sheep!",
      "Point to the elephant!",
    ],
    parentTipZh: '特別提醒：sheep 同 fish 眾數唔加 s，mouse 眾數係 mice！Miss Emma 會溫柔引導佢講啱。',
    visualItems: [
      { id: 'dog', labelEn: 'dog', labelZh: '狗', emoji: '🐶' },
      { id: 'cat', labelEn: 'cat', labelZh: '貓', emoji: '🐱' },
      { id: 'cow', labelEn: 'cow', labelZh: '乳牛', emoji: '🐮' },
      { id: 'sheep', labelEn: 'sheep', labelZh: '綿羊 (單眾同形)', emoji: '🐑', pluralNote: 'one sheep → two sheep' },
      { id: 'lion', labelEn: 'lion', labelZh: '獅子', emoji: '🦁' },
      { id: 'elephant', labelEn: 'elephant', labelZh: '大象', emoji: '🐘' },
      { id: 'fish', labelEn: 'fish', labelZh: '魚 (單眾同形)', emoji: '🐟', pluralNote: 'one fish → two fish' },
      { id: 'mouse', labelEn: 'mouse / mice', labelZh: '老鼠 (不規則)', emoji: '🐭', pluralNote: 'one mouse → two mice' },
    ],
    targetTurns: 6,
  },
  {
    id: 'trinity-numbers',
    badge: '必考主題 5',
    titleEn: 'Numbers 1 to 20',
    titleZh: '數字 1–20 與數數對答',
    durationLabel: '約 3 分鐘 · 6 輪互動',
    syllabusFocusZh: '能由 1 數到 20、認讀關鍵數字（特別係 11–20 如 twelve, thirteen, fifteen）同回答 How many?',
    openingLine: "Hello! Let's count together! Look at the apples. How many apples can you see?",
    examinerQuestions: [
      "How many apples are there?",
      "Can you count from 1 to 10?",
      "What number is this? (12 / 15 / 20)",
      "How many stars can you see?",
      "Is this number eleven or twelve?",
    ],
    tprCommands: [
      "Point to number 12!",
      "Tap the 5 stars!",
      "Show me number 20!",
    ],
    parentTipZh: '11–20 係 Grade 1 必考分水嶺，特別係 eleven, twelve, thirteen, fifteen, twenty，多聽多講就會熟！',
    visualItems: [
      { id: 'apples-3', labelEn: '3 apples', labelZh: '3 個蘋果', emoji: '🍎🍎🍎', count: 3 },
      { id: 'stars-5', labelEn: '5 stars', labelZh: '5 粒星', emoji: '⭐⭐⭐⭐⭐', count: 5 },
      { id: 'ducks-7', labelEn: '7 ducks', labelZh: '7 隻鴨仔', emoji: '🦆🦆🦆🦆🦆🦆🦆', count: 7 },
      { id: 'n11', labelEn: '11 · eleven', labelZh: '十一', emoji: '1️⃣1️⃣', count: 11 },
      { id: 'n12', labelEn: '12 · twelve', labelZh: '十二', emoji: '1️⃣2️⃣', count: 12 },
      { id: 'n15', labelEn: '15 · fifteen', labelZh: '十五', emoji: '1️⃣5️⃣', count: 15 },
      { id: 'n18', labelEn: '18 · eighteen', labelZh: '十八', emoji: '1️⃣8️⃣', count: 18 },
      { id: 'n20', labelEn: '20 · twenty', labelZh: '二十', emoji: '2️⃣0️⃣', count: 20 },
    ],
    targetTurns: 6,
  },
  {
    id: 'trinity-colours',
    badge: '必考主題 6',
    titleEn: 'Colours (Natural Q&A)',
    titleZh: '顏色與靈活是非題（防背稿）',
    durationLabel: '約 3 分鐘 · 6 輪互動',
    syllabusFocusZh: '掌握 10 種基本顏色，並且靈活切換 "What colour is this?" 同 "Is this ball green?" 防止答非所問',
    openingLine: "Hello! Look at these lovely colours! What colour is this red balloon?",
    examinerQuestions: [
      "What colour is this?",
      "Is this car green? (No! It's blue!)",
      "Point to something yellow!",
      "What is your favourite colour?",
      "Is the frog green or purple?",
    ],
    tprCommands: [
      "Point to the yellow star!",
      "Tap the green frog!",
      "Show me the purple grape!",
    ],
    parentTipZh: '考官最常用 "Is this ball green?" 測試小朋友係咪真聽得明而唔係見顏色就亂答，記得鼓勵講 "Yes, it is!" / "No, it\'s red!"',
    visualItems: [
      { id: 'red', labelEn: 'red balloon', labelZh: '紅色氣球', emoji: '🎈', colorHex: '#D94B3D' },
      { id: 'blue', labelEn: 'blue car', labelZh: '藍色車', emoji: '🚙', colorHex: '#3574B8' },
      { id: 'yellow', labelEn: 'yellow star', labelZh: '黃色星星', emoji: '⭐', colorHex: '#E0A82E' },
      { id: 'green', labelEn: 'green frog', labelZh: '綠色青蛙', emoji: '🐸', colorHex: '#46935B' },
      { id: 'orange', labelEn: 'orange', labelZh: '橙色', emoji: '🍊', colorHex: '#E67E22' },
      { id: 'purple', labelEn: 'purple grapes', labelZh: '紫色提子', emoji: '🍇', colorHex: '#7E57A6' },
      { id: 'pink', labelEn: 'pink flower', labelZh: '粉紅花', emoji: '🌸', colorHex: '#E07A9A' },
      { id: 'brown', labelEn: 'brown bear', labelZh: '啡色熊', emoji: '🐻', colorHex: '#8C5E3C' },
    ],
    targetTurns: 6,
  },
  {
    id: 'trinity-clothes',
    badge: '必考主題 7',
    titleEn: 'Clothes & Irregular Plurals',
    titleZh: '日常衣物與不規則眾數重點',
    durationLabel: '約 3 分鐘 · 6 輪互動',
    syllabusFocusZh: '掌握 T-shirt, shoes, socks, dress, hat, trousers + 專攻 Grade 1 高分位：單眾數同 This / These',
    openingLine: "Hello! Look at these clothes! Point to the shoes, please!",
    examinerQuestions: [
      "What are these? (shoes / socks / trousers)",
      "What colour is the T-shirt?",
      "Is this a hat or a dress?",
      "Look! One sock, two...? One shoe, two...?",
      "Bonus Grade 1 check: One foot, two...? One child, two...?",
    ],
    tprCommands: [
      "Point to the shoes!",
      "Tap the T-shirt!",
      "Show me the socks!",
      "Point to the hat!",
    ],
    parentTipZh: '英文嘅 shoes / socks / trousers 成對出現要用 "These are..."，加上 foot→feet、child→children，答啱就好易拎 Distinction！',
    visualItems: [
      { id: 'tshirt', labelEn: 'T-shirt', labelZh: 'T恤', emoji: '👕' },
      { id: 'dress', labelEn: 'dress', labelZh: '連身裙', emoji: '👗' },
      { id: 'trousers', labelEn: 'trousers', labelZh: '長褲', emoji: '👖' },
      { id: 'shoes', labelEn: 'shoes', labelZh: '一對鞋', emoji: '👟' },
      { id: 'socks', labelEn: 'socks', labelZh: '一對襪', emoji: '🧦' },
      { id: 'hat', labelEn: 'hat', labelZh: '帽', emoji: '🧢' },
      { id: 'feet', labelEn: 'foot → feet', labelZh: '腳 (不規則)', emoji: '🦶🦶', pluralNote: 'one foot → two feet' },
      { id: 'children', labelEn: 'child → children', labelZh: '小朋友 (不規則)', emoji: '👧👦', pluralNote: 'one child → two children' },
    ],
    targetTurns: 6,
  },
];
