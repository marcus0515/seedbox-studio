import type { CompanionDef, CompanionId, IslandId, MonsterDef, ToolDef, ToolId } from '../types';

export interface IslandMeta {
  id: IslandId;
  kicker: string;
  name: string;
  subtitle: string;
  accent: string;
  accentLip: string;
  accentSoft: string;
  skyTop: string;
  skyBottom: string;
  ground: string;
  bossId: string;
}

export const ISLANDS: IslandMeta[] = [
  {
    id: 'forest_zh',
    kicker: 'CHINESE FOREST',
    name: '字詞森林島',
    subtitle: '學校中文認讀・逐筆互動寫字・補習 16 大主題',
    accent: '#C45335',
    accentLip: '#8E351F',
    accentSoft: '#FCEBE4',
    skyTop: '#E5F4E6',
    skyBottom: '#FBF7E9',
    ground: '#A8CC9B',
    bossId: 'zh_boss_king',
  },
  {
    id: 'sky_en',
    kicker: 'ENGLISH SKY ISLES',
    name: '英語天空島',
    subtitle: 'Cambridge 770 官方字庫・Phonics Fun 1・學校英文',
    accent: '#2B6499',
    accentLip: '#1C446B',
    accentSoft: '#E5F0FA',
    skyTop: '#D9EEFF',
    skyBottom: '#F5FAFF',
    ground: '#95C6E8',
    bossId: 'en_boss_eagle',
  },
  {
    id: 'blocks_math',
    kicker: 'MATH BLOCK ISLE',
    name: '數學積木島',
    subtitle: '8 大動畫數學世界・學校每週數學・分與合推理',
    accent: '#2F7D57',
    accentLip: '#1F573B',
    accentSoft: '#E4F4EB',
    skyTop: '#E4F6EC',
    skyBottom: '#FAF7EA',
    ground: '#97C9A5',
    bossId: 'math_boss_golem',
  },
  {
    id: 'star_p1',
    kicker: 'P1 STARLIGHT TOWER',
    name: '升小一星耀塔',
    subtitle: '升小一必認 50 詞・面試英文口語錄音・綜合試煉',
    accent: '#7D4D8C',
    accentLip: '#563163',
    accentSoft: '#F3EAF8',
    skyTop: '#EFE6FA',
    skyBottom: '#FFF8EC',
    ground: '#C5B0DF',
    bossId: 'p1_boss_dragon',
  },
];

export const ISLAND_MAP: Record<IslandId, IslandMeta> = ISLANDS.reduce(
  (acc, item) => {
    acc[item.id] = item;
    return acc;
  },
  {} as Record<IslandId, IslandMeta>
);

export const COMPANIONS: CompanionDef[] = [
  {
    id: 'fox',
    name: '阿狐',
    species: '森林小狐狸',
    title: '勇敢領航員',
    superName: '星火葉旋風',
    superDesc: '捲起金色楓葉同星光，一次過擊退搗蛋小怪！',
    cost: 0,
    unlockHint: '初始免費夥伴',
    accent: '#D96B27',
    bg: '#FFF1E5',
  },
  {
    id: 'bear',
    name: '波波',
    species: '暖心小棕熊',
    title: '積木大力士',
    superName: '蜂蜜木塊震擊',
    superDesc: '舉起大大塊蒙氏積木，溫柔但超大力咁撞飛怪獸！',
    cost: 40,
    unlockHint: '40 金松果或完成字詞島第 1 關解鎖',
    accent: '#8D5A36',
    bg: '#F8EFE6',
  },
  {
    id: 'bunny',
    name: '雪球',
    species: '雲朵小白兔',
    title: '音韻跳跳手',
    superName: '彩虹音符連跳',
    superDesc: '彈出清脆英式 Phonics 音符，令烏雲怪瞬間變晴天！',
    cost: 50,
    unlockHint: '50 金松果或完成英語島第 1 關解鎖',
    accent: '#C9617D',
    bg: '#FDF0F4',
  },
  {
    id: 'owl',
    name: '博士',
    species: '星夜貓頭鷹',
    title: '數感小軍師',
    superName: '智慧星光雨',
    superDesc: '灑落閃閃發光嘅數字星辰，一眼睇穿規律同分合！',
    cost: 60,
    unlockHint: '60 金松果或完成數學島第 1 關解鎖',
    accent: '#2F6C82',
    bg: '#E8F5F8',
  },
  {
    id: 'hedgehog',
    name: '栗子',
    species: '圓滾小刺蝟',
    title: '閃電滾球手',
    superName: '金松果流星滾',
    superDesc: '縮成閃閃發光嘅松果球，高速衝向目標！',
    cost: 90,
    unlockHint: '90 金松果解鎖',
    accent: '#9C6B30',
    bg: '#FBF4E6',
  },
  {
    id: 'squirrel',
    name: '榛果',
    species: '靈活小松鼠',
    title: '記憶收藏家',
    superName: '雙重橡果連擊',
    superDesc: '連擲兩粒閃亮橡果，幫你把生字牢牢收進樹洞記憶盒！',
    cost: 120,
    unlockHint: '120 金松果解鎖',
    accent: '#B5522F',
    bg: '#FCEEE8',
  },
  {
    id: 'deer',
    name: '青葉',
    species: '森光小梅花鹿',
    title: '專注力守護者',
    superName: '晨露森林治癒光',
    superDesc: '鹿角綻放翠綠光芒，保持冷靜又專心咁連勝！',
    cost: 160,
    unlockHint: '160 金松果解鎖',
    accent: '#2F7D57',
    bg: '#E8F7EE',
  },
  {
    id: 'dragon',
    name: '木籽龍',
    species: '星耀小飛龍',
    title: '升小一榮譽夥伴',
    superName: '全能星耀彩虹波',
    superDesc: '匯聚中、英、數三大星光，自信迎接升小一面試！',
    cost: 220,
    unlockHint: '220 金松果或完成升小一星耀塔 3 關解鎖',
    accent: '#7D4D8C',
    bg: '#F4EBF9',
  },
];

export const TOOLS: ToolDef[] = [
  { id: 'slingshot', name: '橡果木彈弓', desc: '射出閃亮橡果星，輕快清脆！', cost: 0, element: 'wood', accent: '#A86E34' },
  { id: 'giant_pencil', name: '巨型紅藍鉛筆', desc: '畫出彩虹筆順軌跡，寫字認字超順手！', cost: 35, element: 'leaf', accent: '#C45335' },
  { id: 'cantonese_horn', name: '廣東話小號角', desc: '吹出響亮粵語聲波，生字讀音超清晰！', cost: 45, element: 'leaf', accent: '#D48A25' },
  { id: 'phonics_fork', name: 'Phonics 魔力音叉', desc: '敲出純正英式拆音共振波！', cost: 55, element: 'sky', accent: '#2B6499' },
  { id: 'number_rod', name: '蒙氏數棒法杖', desc: '紅藍相間十進制魔杖，數感瞬間倍增！', cost: 65, element: 'wood', accent: '#2F7D57' },
  { id: 'ruler_sword', name: '彩虹間尺劍', desc: '量度長短高矮，一揮就知邊個最長！', cost: 80, element: 'sky', accent: '#3D7CB8' },
  { id: 'star_lens', name: '星空放大鏡', desc: '照出隱藏規律同圖片細節！', cost: 100, element: 'star', accent: '#7D4D8C' },
  { id: 'abacus_shield', name: '黃金算盤盾', desc: '五粒珠一組整齊排好，加減分合零難度！', cost: 120, element: 'wood', accent: '#C48322' },
  { id: 'leaf_wand', name: '森之晨露杖', desc: '召喚溫柔森林微風與發光樹葉！', cost: 150, element: 'leaf', accent: '#3E8E5B' },
  { id: 'rainbow_crown', name: '升小一星耀冠', desc: '勇氣與自信嘅象徵，發射七彩星星光束！', cost: 200, element: 'star', accent: '#9B4FA8' },
];

export const MONSTERS: MonsterDef[] = [
  // 字詞森林島 (5 monsters)
  { id: 'zh_tanuki', islandId: 'forest_zh', name: '偷字小狸貓', title: '森林搗蛋鬼', color: '#C87849', accent: '#FCE6D4', shape: 'tanuki', quote: '嘿嘿，你讀得出呢個中文字我就歸還！' },
  { id: 'zh_inkblob', islandId: 'forest_zh', name: '忘筆墨水怪', title: '田字格精靈', color: '#3F4B66', accent: '#DCE3F2', shape: 'inkblob', quote: '筆順寫得靚我就同你做朋友！' },
  { id: 'zh_shroom', islandId: 'forest_zh', name: '倒字蘑菇精', title: '森林小菇妖', color: '#C75146', accent: '#FDE4E1', shape: 'shroom', quote: '紅綠藍紫、長短大小，考唔考到你？' },
  { id: 'zh_leafcat', islandId: 'forest_zh', name: '落葉小貓怪', title: '校園藏字怪', color: '#588B59', accent: '#E4F3E4', shape: 'tanuki', quote: '學校每週生字我最鍾意考人！' },
  { id: 'zh_boss_king', islandId: 'forest_zh', name: '森林字王', title: '字詞島 Boss', isBoss: true, color: '#9E3C26', accent: '#FFE4C7', shape: 'boss_king', quote: '嚟挑戰字詞森林終極守護者啦！' },

  // 英語天空島 (5 monsters)
  { id: 'en_cloud', islandId: 'sky_en', name: '迷霧雲朵怪', title: '天空飄浮怪', color: '#5D8FC2', accent: '#E5F2FF', shape: 'cloud', quote: '讀啱英文字就會吹散我啲霧氣！' },
  { id: 'en_bat', islandId: 'sky_en', name: '字母小蝙蝠', title: 'Phonics 夜精靈', color: '#645996', accent: '#ECE8FB', shape: 'bat', quote: '唔識讀？可以開拆音幫手慢慢拆！' },
  { id: 'en_bubble', islandId: 'sky_en', name: '拼字泡泡龍', title: '雲海小淘氣', color: '#3692A3', accent: '#E0F6FA', shape: 'bubble', quote: '每個發音積木拼啱就會篤爆泡泡！' },
  { id: 'en_breeze', islandId: 'sky_en', name: '單詞微風怪', title: 'Movers 巡邏員', color: '#4673B3', accent: '#E6EEFB', shape: 'cloud', quote: 'Cambridge 字庫高手先追到我！' },
  { id: 'en_boss_eagle', islandId: 'sky_en', name: '天空拼讀巨鷹', title: '英語島 Boss', isBoss: true, color: '#1F4B7A', accent: '#FFE9B8', shape: 'boss_eagle', quote: '展現你嘅英式拼讀實力，收服我啦！' },

  // 數學積木島 (5 monsters)
  { id: 'math_gear', islandId: 'blocks_math', name: '偷數齒輪怪', title: '算術工廠妖', color: '#3D8C65', accent: '#E1F5EA', shape: 'gear', quote: '車廂少咗邊個數字呢？數清楚呀！' },
  { id: 'math_scale', islandId: 'blocks_math', name: '歪斜天秤怪', title: '比較搗蛋鬼', color: '#C98A2B', accent: '#FDF3DF', shape: 'scale', quote: '邊面重啲、長啲、高啲？一眼睇真啲！' },
  { id: 'math_train', islandId: 'blocks_math', name: '迷路小火車妖', title: '規律小精靈', color: '#B8543B', accent: '#FCE8E2', shape: 'trainling', quote: '下一粒彩珠係咩形狀同顏色？' },
  { id: 'math_frog', islandId: 'blocks_math', name: '跳跳算數怪', title: '荷葉池塘妖', color: '#2F855A', accent: '#E0F5E9', shape: 'bubble', quote: '青蛙跳上荷葉又跳走，一共剩幾多？' },
  { id: 'math_boss_golem', islandId: 'blocks_math', name: '積木算術巨像', title: '數學島 Boss', isBoss: true, color: '#22593E', accent: '#FCE6AF', shape: 'boss_golem', quote: '分與合同加減都考唔到你？放馬過嚟！' },

  // 升小一星耀塔 (5 monsters)
  { id: 'p1_snowman', islandId: 'star_p1', name: '害羞小雪人', title: '禮貌守門員', color: '#6E88B8', accent: '#EAEFF9', shape: 'snowman', quote: '早晨！大聲有禮貌咁讀出嚟就過關！' },
  { id: 'p1_heart', islandId: 'star_p1', name: '緊張心跳怪', title: '情緒小精靈', color: '#C45B7E', accent: '#FBE8EF', shape: 'heartling', quote: '深呼吸唔使驚，勇敢答題就贏我！' },
  { id: 'p1_mic', islandId: 'star_p1', name: '悄悄話精靈', title: '口語試煉員', color: '#8A5CA8', accent: '#F2E8FA', shape: 'bat', quote: '用英文完整答一次，我會拍手讚你！' },
  { id: 'p1_star', islandId: 'star_p1', name: '迷糊小星怪', title: '生活常識怪', color: '#B58228', accent: '#FDF4DC', shape: 'shroom', quote: '左邊右邊、過馬路安全你識唔識？' },
  { id: 'p1_boss_dragon', islandId: 'star_p1', name: '星耀面試守護龍', title: '升小一終極 Boss', isBoss: true, color: '#6B3887', accent: '#FFE6A8', shape: 'boss_dragon', quote: '通過我嘅試煉，你已經準備好升小一喇！' },
];

export function getCompanionById(id: CompanionId): CompanionDef {
  return COMPANIONS.find((c) => c.id === id) ?? COMPANIONS[0];
}

export function getToolById(id: ToolId): ToolDef {
  return TOOLS.find((t) => t.id === id) ?? TOOLS[0];
}

export function getMonsterById(id?: string): MonsterDef {
  return MONSTERS.find((m) => m.id === id) ?? MONSTERS[0];
}

/** Deterministic deck -> monster picker so each deck/week has a consistent personality & boss feel */
export function pickMonsterForDeck(islandId: IslandId, deckId: string): MonsterDef {
  const pool = MONSTERS.filter((m) => m.islandId === islandId);
  if (pool.length === 0) return MONSTERS[0];
  let hash = 0;
  for (let i = 0; i < deckId.length; i++) {
    hash = (hash * 31 + deckId.charCodeAt(i)) >>> 0;
  }
  return pool[hash % pool.length];
}
