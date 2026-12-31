/**
 * Official UK Synthetic Phonics (Jolly Phonics / Letters & Sounds) 7-Group Curriculum
 * + Accurate British Synthetic Phonics Grapheme Segmenter (Sound Buttons: dot / dash / split-arch)
 */

export type SoundKind = 'cons' | 'vowel' | 'digraph' | 'split' | 'tricky';

export interface PhonicsChunk {
  /** Displayed grapheme text (e.g. "sh", "a", "a_e") */
  t: string;
  /** Phoneme lookup key matching audio/meta */
  sound: string;
  /** Category for Montessori color coding & dot/dash/arch sound buttons */
  k: SoundKind;
  /** Pure-sound pronunciation tip (British RP, NO schwa "uh"!) */
  pureHint: string;
  /** IPA symbol */
  ipa: string;
}

export interface SyntheticSoundItem {
  key: string;
  grapheme: string;
  ipa: string;
  kind: SoundKind;
  pureCue: string;
  actionZh: string;
  actionEn: string;
  /** Example decodable word */
  anchorWord: string;
  anchorZh: string;
  /** Prompt text specifically crafted so British TTS pronounces the pure phoneme cleanly */
  ttsCue: string;
}

export interface SyntheticPhonicsWord {
  word: string;
  meaningZh: string;
  /** Optional explicit phoneme override when needed */
  chunks?: string[];
  emoji?: string;
  picUrl?: string | null;
  audioKey?: string;
  isTricky?: boolean;
}

export interface SyntheticPhonicsGroup {
  id: string;
  groupNumber: number;
  titleEn: string;
  titleZh: string;
  subtitleZh: string;
  sounds: SyntheticSoundItem[];
  words: SyntheticPhonicsWord[];
}

export const PURE_PHONEME_INFO: Record<
  string,
  { ipa: string; kind: SoundKind; pureHint: string; ttsCue: string }
> = {
  // Single consonants (pure unvoiced / continuous British sounds — NO "uh"!)
  s: { ipa: '/s/', kind: 'cons', pureHint: '輕聲拉長「sss」（唔好加 uh）', ttsCue: 'sss' },
  t: { ipa: '/t/', kind: 'cons', pureHint: '舌尖輕彈氣音「t」（唔好讀 tuh）', ttsCue: 't' },
  p: { ipa: '/p/', kind: 'cons', pureHint: '雙唇輕噴氣音「p」（唔好讀 puh）', ttsCue: 'p' },
  n: { ipa: '/n/', kind: 'cons', pureHint: '鼻音拉長「nnn」', ttsCue: 'nnn' },
  c: { ipa: '/k/', kind: 'cons', pureHint: '喉嚨短促氣音「k」', ttsCue: 'k' },
  k: { ipa: '/k/', kind: 'cons', pureHint: '喉嚨短促氣音「k」', ttsCue: 'k' },
  ck: { ipa: '/k/', kind: 'digraph', pureHint: '雙字母一齊讀短促「k」', ttsCue: 'k' },
  h: { ipa: '/h/', kind: 'cons', pureHint: '輕輕呼氣「hhh」', ttsCue: 'hhh' },
  r: { ipa: '/r/', kind: 'cons', pureHint: '捲舌拉長「rrr」（唔好讀 ruh）', ttsCue: 'rrr' },
  m: { ipa: '/m/', kind: 'cons', pureHint: '合唇鼻音「mmm」', ttsCue: 'mmm' },
  d: { ipa: '/d/', kind: 'cons', pureHint: '輕短濁音「d」', ttsCue: 'd' },
  g: { ipa: '/ɡ/', kind: 'cons', pureHint: '短促喉音「g」', ttsCue: 'g' },
  l: { ipa: '/l/', kind: 'cons', pureHint: '舌尖頂上顎「lll」', ttsCue: 'lll' },
  f: { ipa: '/f/', kind: 'cons', pureHint: '上齒輕咬下唇「fff」', ttsCue: 'fff' },
  b: { ipa: '/b/', kind: 'cons', pureHint: '雙唇短促爆音「b」', ttsCue: 'b' },
  j: { ipa: '/dʒ/', kind: 'cons', pureHint: '短促「j」（似 jump 開頭）', ttsCue: 'j' },
  z: { ipa: '/z/', kind: 'cons', pureHint: '蜜蜂嗡嗡「zzz」', ttsCue: 'zzz' },
  w: { ipa: '/w/', kind: 'cons', pureHint: '圓唇輕送「w」', ttsCue: 'w' },
  v: { ipa: '/v/', kind: 'cons', pureHint: '上齒咬下唇震動「vvv」', ttsCue: 'vvv' },
  y: { ipa: '/j/', kind: 'cons', pureHint: '輕短「y」（似 yes 開頭）', ttsCue: 'y' },
  x: { ipa: '/ks/', kind: 'cons', pureHint: '快速「ks」（似 fox 結尾）', ttsCue: 'ks' },
  q: { ipa: '/kw/', kind: 'cons', pureHint: '圓唇「kw」', ttsCue: 'kw' },
  qu: { ipa: '/kw/', kind: 'digraph', pureHint: 'q 同 u 一齊讀「kw」（似 queen）', ttsCue: 'kw' },

  // Short vowels (British RP pure short vowels)
  a: { ipa: '/æ/', kind: 'vowel', pureHint: '短元音「æ」（似 ant / cat）', ttsCue: 'a' },
  e: { ipa: '/e/', kind: 'vowel', pureHint: '短元音「e」（似 egg / bed）', ttsCue: 'eh' },
  i: { ipa: '/ɪ/', kind: 'vowel', pureHint: '短元音「ɪ」（似 ink / sit）', ttsCue: 'ih' },
  o: { ipa: '/ɒ/', kind: 'vowel', pureHint: '英式短圓唇「ɒ」（似 hot / dog）', ttsCue: 'o' },
  u: { ipa: '/ʌ/', kind: 'vowel', pureHint: '短元音「ʌ」（似 up / sun）', ttsCue: 'uh' },

  // Split digraphs (Magic-e long vowels)
  a_e: { ipa: '/eɪ/', kind: 'split', pureHint: '長音「ei」（似 cake / make）', ttsCue: 'ay' },
  e_e: { ipa: '/iː/', kind: 'split', pureHint: '長音「ee」（似 these / Pete）', ttsCue: 'ee' },
  i_e: { ipa: '/aɪ/', kind: 'split', pureHint: '長音「ai」（似 bike / kite）', ttsCue: 'eye' },
  o_e: { ipa: '/əʊ/', kind: 'split', pureHint: '英式長音「əʊ」（似 home / bone）', ttsCue: 'oh' },
  u_e: { ipa: '/juː/', kind: 'split', pureHint: '長音「yoo」（似 cube / tube）', ttsCue: 'you' },

  // Consonant digraphs & double letters
  sh: { ipa: '/ʃ/', kind: 'digraph', pureHint: '叫人靜啲「shhh」（似 ship）', ttsCue: 'shhh' },
  ch: { ipa: '/tʃ/', kind: 'digraph', pureHint: '火車聲「ch」（似 chip）', ttsCue: 'ch' },
  th: { ipa: '/θ/', kind: 'digraph', pureHint: '輕伸舌尖吹氣「th」（似 three / this）', ttsCue: 'th' },
  th_v: { ipa: '/ð/', kind: 'digraph', pureHint: '伸舌尖震動「th」（似 this / that）', ttsCue: 'th' },
  ng: { ipa: '/ŋ/', kind: 'digraph', pureHint: '鼻尾音「ng」（似 ring / song）', ttsCue: 'ng' },
  nk: { ipa: '/ŋk/', kind: 'digraph', pureHint: '「ng-k」（似 pink / ink）', ttsCue: 'nk' },
  ph: { ipa: '/f/', kind: 'digraph', pureHint: 'ph 讀「fff」（似 phone / elephant）', ttsCue: 'fff' },
  wh: { ipa: '/w/', kind: 'digraph', pureHint: 'wh 讀「w」（似 whale / white）', ttsCue: 'w' },
  kn: { ipa: '/n/', kind: 'digraph', pureHint: 'k 唔發音，讀「nnn」（似 knee）', ttsCue: 'nnn' },
  wr: { ipa: '/r/', kind: 'digraph', pureHint: 'w 唔發音，讀「rrr」（似 write）', ttsCue: 'rrr' },
  tch: { ipa: '/tʃ/', kind: 'digraph', pureHint: '三字母讀「ch」（似 watch / catch）', ttsCue: 'ch' },
  dge: { ipa: '/dʒ/', kind: 'digraph', pureHint: '三字母讀「j」（似 bridge / badge）', ttsCue: 'j' },
  ll: { ipa: '/l/', kind: 'digraph', pureHint: '雙 l 讀「lll」（似 bell）', ttsCue: 'lll' },
  ss: { ipa: '/s/', kind: 'digraph', pureHint: '雙 s 讀「sss」（似 dress）', ttsCue: 'sss' },
  ff: { ipa: '/f/', kind: 'digraph', pureHint: '雙 f 讀「fff」（似 puff）', ttsCue: 'fff' },
  zz: { ipa: '/z/', kind: 'digraph', pureHint: '雙 z 讀「zzz」（似 buzz）', ttsCue: 'zzz' },
  tt: { ipa: '/t/', kind: 'digraph', pureHint: '雙 t 讀「t」', ttsCue: 't' },
  pp: { ipa: '/p/', kind: 'digraph', pureHint: '雙 p 讀「p」', ttsCue: 'p' },
  dd: { ipa: '/d/', kind: 'digraph', pureHint: '雙 d 讀「d」', ttsCue: 'd' },
  bb: { ipa: '/b/', kind: 'digraph', pureHint: '雙 b 讀「b」', ttsCue: 'b' },
  gg: { ipa: '/ɡ/', kind: 'digraph', pureHint: '雙 g 讀「g」', ttsCue: 'g' },
  mm: { ipa: '/m/', kind: 'digraph', pureHint: '雙 m 讀「mmm」', ttsCue: 'mmm' },
  nn: { ipa: '/n/', kind: 'digraph', pureHint: '雙 n 讀「nnn」', ttsCue: 'nnn' },
  rr: { ipa: '/r/', kind: 'digraph', pureHint: '雙 r 讀「rrr」', ttsCue: 'rrr' },

  // Vowel digraphs & trigraphs (British RP Synthetic Phonics)
  ai: { ipa: '/eɪ/', kind: 'digraph', pureHint: '長音「ay」（似 rain / train）', ttsCue: 'ay' },
  ay: { ipa: '/eɪ/', kind: 'digraph', pureHint: '字尾長音「ay」（似 play / day）', ttsCue: 'ay' },
  ee: { ipa: '/iː/', kind: 'digraph', pureHint: '長音「ee」（似 tree / sheep）', ttsCue: 'ee' },
  ea: { ipa: '/iː/', kind: 'digraph', pureHint: '長音「ee」（似 eat / beach）', ttsCue: 'ee' },
  ie: { ipa: '/aɪ/', kind: 'digraph', pureHint: '長音「eye」（似 pie / tie）', ttsCue: 'eye' },
  igh: { ipa: '/aɪ/', kind: 'digraph', pureHint: '三字母長音「eye」（似 night / light）', ttsCue: 'eye' },
  oa: { ipa: '/əʊ/', kind: 'digraph', pureHint: '英式長音「oh」（似 boat / goat）', ttsCue: 'oh' },
  ow: { ipa: '/aʊ/', kind: 'digraph', pureHint: '「ow」（似 cow / snow）', ttsCue: 'ow' },
  oo: { ipa: '/uː/', kind: 'digraph', pureHint: '長音「ooo」（似 moon / zoo）或短音（book）', ttsCue: 'ooo' },
  oo_s: { ipa: '/ʊ/', kind: 'digraph', pureHint: '短音「oo」（似 book / foot）', ttsCue: 'oo' },
  ou: { ipa: '/aʊ/', kind: 'digraph', pureHint: '「ow」（似 house / mouse / cloud）', ttsCue: 'ow' },
  oi: { ipa: '/ɔɪ/', kind: 'digraph', pureHint: '「oy」（似 coin / oil）', ttsCue: 'oy' },
  oy: { ipa: '/ɔɪ/', kind: 'digraph', pureHint: '字尾「oy」（似 boy / toy）', ttsCue: 'oy' },
  ue: { ipa: '/juː/', kind: 'digraph', pureHint: '長音「yoo / oo」（似 blue / rescue）', ttsCue: 'yoo' },
  ew: { ipa: '/juː/', kind: 'digraph', pureHint: '長音「yoo / oo」（似 new / flew）', ttsCue: 'yoo' },
  au: { ipa: '/ɔː/', kind: 'digraph', pureHint: '英式長音「or」（似 autumn）', ttsCue: 'or' },
  aw: { ipa: '/ɔː/', kind: 'digraph', pureHint: '英式長音「or」（似 draw / saw）', ttsCue: 'or' },
  ey: { ipa: '/iː/', kind: 'digraph', pureHint: '字尾輕音「ee」（似 key / monkey）', ttsCue: 'ee' },

  // R-controlled British RP vowels (non-rhotic RP!)
  ar: { ipa: '/ɑː/', kind: 'digraph', pureHint: '英式張口「ah」（似 car / star）', ttsCue: 'ah' },
  or: { ipa: '/ɔː/', kind: 'digraph', pureHint: '英式圓口「aw」（似 fork / horse）', ttsCue: 'or' },
  er: { ipa: '/ɜː/', kind: 'digraph', pureHint: '英式「er」（似 flower / sister）', ttsCue: 'er' },
  ir: { ipa: '/ɜː/', kind: 'digraph', pureHint: '英式「er」（似 bird / girl）', ttsCue: 'er' },
  ur: { ipa: '/ɜː/', kind: 'digraph', pureHint: '英式「er」（似 nurse / purple）', ttsCue: 'er' },
  ear: { ipa: '/ɪə/', kind: 'digraph', pureHint: '英式「ear」（似 ear / hear）', ttsCue: 'ear' },
  air: { ipa: '/eə/', kind: 'digraph', pureHint: '英式「air」（似 chair / hair）', ttsCue: 'air' },
  ure: { ipa: '/ʊə/', kind: 'digraph', pureHint: '英式「ure」（似 pure / picture）', ttsCue: 'ure' },
  tion: { ipa: '/ʃən/', kind: 'digraph', pureHint: '字尾「shun」（似 station）', ttsCue: 'shun' },
  sion: { ipa: '/ʒən/', kind: 'digraph', pureHint: '字尾「zhun」（似 television）', ttsCue: 'zhun' },
};

/**
 * 7 Official UK Synthetic Phonics Groups (Jolly Phonics / Letters & Sounds order)
 * Every group lets the child blend real words immediately using ONLY sounds learned so far!
 */
export const SYNTHETIC_PHONICS_GROUPS: SyntheticPhonicsGroup[] = [
  {
    id: 'sp-group-1',
    groupNumber: 1,
    titleEn: 'Group 1 · s a t i p n',
    titleZh: '第 1 組純音（s, a, t, i, p, n）',
    subtitleZh: '英國 Synthetic Phonics 第一組：學完 6 個純音就即刻可以拼出真字！',
    sounds: [
      { key: 's', grapheme: 's', ipa: '/s/', kind: 'cons', pureCue: 'sss', actionZh: '手掌似蛇仔 S 形游動，輕吹「sss」', actionEn: 'Weave hand like a snake: sss', anchorWord: 'sun', anchorZh: '太陽', ttsCue: 'sss' },
      { key: 'a', grapheme: 'a', ipa: '/æ/', kind: 'vowel', pureCue: 'a', actionZh: '手指喺手臂似蟻仔行，短促「a」', actionEn: 'Wiggle fingers up arm like ants: a', anchorWord: 'ant', anchorZh: '螞蟻', ttsCue: 'a' },
      { key: 't', grapheme: 't', ipa: '/t/', kind: 'cons', pureCue: 't', actionZh: '左右擰頭睇網球，短氣音「t」', actionEn: 'Turn head watching tennis: t', anchorWord: 'tap', anchorZh: '水龍頭', ttsCue: 't' },
      { key: 'i', grapheme: 'i', ipa: '/ɪ/', kind: 'vowel', pureCue: 'i', actionZh: '手指點鼻仔扮老鼠，短促「i」', actionEn: 'Wiggle whiskers like a mouse: i', anchorWord: 'ink', anchorZh: '墨水', ttsCue: 'ih' },
      { key: 'p', grapheme: 'p', ipa: '/p/', kind: 'cons', pureCue: 'p', actionZh: '豎起手指當蠟燭輕吹熄「p」', actionEn: 'Puff out a candle: p', anchorWord: 'pin', anchorZh: '大頭針', ttsCue: 'p' },
      { key: 'n', grapheme: 'n', ipa: '/n/', kind: 'cons', pureCue: 'nnn', actionZh: '張開雙手扮飛機飛，鼻音「nnn」', actionEn: 'Arms out like a plane: nnn', anchorWord: 'net', anchorZh: '網', ttsCue: 'nnn' },
    ],
    words: [
      { word: 'sat', meaningZh: '坐下', emoji: '🪑' },
      { word: 'sit', meaningZh: '坐', emoji: '🧒' },
      { word: 'pin', meaningZh: '大頭針', emoji: '📌' },
      { word: 'pan', meaningZh: '平底鍋', emoji: '🍳' },
      { word: 'tap', meaningZh: '水龍頭／輕拍', emoji: '🚰' },
      { word: 'tin', meaningZh: '鐵罐', emoji: '🥫' },
      { word: 'nap', meaningZh: '午睡', emoji: '😴' },
      { word: 'ant', meaningZh: '螞蟻', emoji: '🐜' },
      { word: 'pat', meaningZh: '輕輕拍', emoji: '✋' },
      { word: 'nip', meaningZh: '輕夾', emoji: '🦀' },
    ],
  },
  {
    id: 'sp-group-2',
    groupNumber: 2,
    titleEn: 'Group 2 · ck e h r m d',
    titleZh: '第 2 組純音（c/k/ck, e, h, r, m, d）',
    subtitleZh: '加入短元音 e 同常用輔音，拼讀更多日常名詞同動作詞',
    sounds: [
      { key: 'ck', grapheme: 'c / k / ck', ipa: '/k/', kind: 'digraph', pureCue: 'k', actionZh: '舉手拍響板，短促氣音「k」', actionEn: 'Click castanets: k', anchorWord: 'cat', anchorZh: '貓', ttsCue: 'k' },
      { key: 'e', grapheme: 'e', ipa: '/e/', kind: 'vowel', pureCue: 'eh', actionZh: '雙手敲開雞蛋，短音「e」', actionEn: 'Crack an egg: e', anchorWord: 'egg', anchorZh: '雞蛋', ttsCue: 'eh' },
      { key: 'h', grapheme: 'h', ipa: '/h/', kind: 'cons', pureCue: 'hhh', actionZh: '手放口前呼暖氣「hhh」', actionEn: 'Pant after running: hhh', anchorWord: 'hat', anchorZh: '帽', ttsCue: 'hhh' },
      { key: 'r', grapheme: 'r', ipa: '/r/', kind: 'cons', pureCue: 'rrr', actionZh: '扮小狗咬毛巾「rrr」', actionEn: 'Puppy pulling a rag: rrr', anchorWord: 'rat', anchorZh: '老鼠', ttsCue: 'rrr' },
      { key: 'm', grapheme: 'm', ipa: '/m/', kind: 'cons', pureCue: 'mmm', actionZh: '摸肚腩覺得好好味「mmm」', actionEn: 'Rub tummy for yummy food: mmm', anchorWord: 'man', anchorZh: '男人', ttsCue: 'mmm' },
      { key: 'd', grapheme: 'd', ipa: '/d/', kind: 'cons', pureCue: 'd', actionZh: '雙手打鼓，短促「d」', actionEn: 'Beat a drum: d', anchorWord: 'dad', anchorZh: '爸爸', ttsCue: 'd' },
    ],
    words: [
      { word: 'cat', meaningZh: '貓', emoji: '🐱' },
      { word: 'hat', meaningZh: '帽子', emoji: '👒' },
      { word: 'red', meaningZh: '紅色', emoji: '🔴' },
      { word: 'pen', meaningZh: '原子筆', emoji: '🖊️' },
      { word: 'hen', meaningZh: '母雞', emoji: '🐔' },
      { word: 'man', meaningZh: '男人', emoji: '👨' },
      { word: 'dad', meaningZh: '爸爸', emoji: '👨‍👦' },
      { word: 'rat', meaningZh: '老鼠', emoji: '🐀' },
      { word: 'neck', meaningZh: '頸', emoji: '🦒' },
      { word: 'kick', meaningZh: '踢', emoji: '⚽' },
    ],
  },
  {
    id: 'sp-group-3',
    groupNumber: 3,
    titleEn: 'Group 3 · g o u l f b',
    titleZh: '第 3 組純音（g, o, u, l, f, b）',
    subtitleZh: '齊晒 5 個短元音（a e i o u）！所有基本 CVC 三字母詞都識拼',
    sounds: [
      { key: 'g', grapheme: 'g', ipa: '/ɡ/', kind: 'cons', pureCue: 'g', actionZh: '手指轉圈似水流入渠「g」', actionEn: 'Water gurgling down drain: g', anchorWord: 'girl', anchorZh: '女仔', ttsCue: 'g' },
      { key: 'o', grapheme: 'o', ipa: '/ɒ/', kind: 'vowel', pureCue: 'o', actionZh: '手指撳燈掣開關，英式圓短音「o」', actionEn: 'Switch light on and off: o', anchorWord: 'dog', anchorZh: '狗', ttsCue: 'o' },
      { key: 'u', grapheme: 'u', ipa: '/ʌ/', kind: 'vowel', pureCue: 'uh', actionZh: '舉手開遮，短促「u」', actionEn: 'Put up an umbrella: u', anchorWord: 'sun', anchorZh: '太陽', ttsCue: 'uh' },
      { key: 'l', grapheme: 'l', ipa: '/l/', kind: 'cons', pureCue: 'lll', actionZh: '扮舔波板糖，舌尖頂上顎「lll」', actionEn: 'Lick a lollipop: lll', anchorWord: 'leg', anchorZh: '腿', ttsCue: 'lll' },
      { key: 'f', grapheme: 'f', ipa: '/f/', kind: 'cons', pureCue: 'fff', actionZh: '雙手合埋似吹氣水泡洩氣「fff」', actionEn: 'Floating fish deflating: fff', anchorWord: 'fan', anchorZh: '風扇', ttsCue: 'fff' },
      { key: 'b', grapheme: 'b', ipa: '/b/', kind: 'cons', pureCue: 'b', actionZh: '雙手揮棒打棒球，短促「b」', actionEn: 'Hit a ball with a bat: b', anchorWord: 'bus', anchorZh: '巴士', ttsCue: 'b' },
    ],
    words: [
      { word: 'dog', meaningZh: '狗', emoji: '🐶' },
      { word: 'bus', meaningZh: '巴士', emoji: '🚌' },
      { word: 'sun', meaningZh: '太陽', emoji: '☀️' },
      { word: 'cup', meaningZh: '杯', emoji: '☕' },
      { word: 'bag', meaningZh: '書包／袋', emoji: '🎒' },
      { word: 'bed', meaningZh: '床', emoji: '🛏️' },
      { word: 'leg', meaningZh: '腿', emoji: '🦵' },
      { word: 'pig', meaningZh: '豬', emoji: '🐷' },
      { word: 'frog', meaningZh: '青蛙', emoji: '🐸' },
      { word: 'flag', meaningZh: '旗幟', emoji: '🚩' },
    ],
  },
  {
    id: 'sp-group-4',
    groupNumber: 4,
    titleEn: 'Group 4 · ai j oa ie ee or',
    titleZh: '第 4 組雙字母長音（ai, j, oa, ie, ee, or）',
    subtitleZh: '正式認識 Digraphs（兩個字母合成一個純音）！',
    sounds: [
      { key: 'ai', grapheme: 'ai', ipa: '/eɪ/', kind: 'digraph', pureCue: 'ay', actionZh: '手擺耳邊扮聽唔清「ai?」', actionEn: 'Cup hand over ear: ai', anchorWord: 'rain', anchorZh: '雨', ttsCue: 'ay' },
      { key: 'j', grapheme: 'j', ipa: '/dʒ/', kind: 'cons', pureCue: 'j', actionZh: '身體震震下扮啫喱「j」', actionEn: 'Wobble like jelly: j', anchorWord: 'jam', anchorZh: '果醬', ttsCue: 'j' },
      { key: 'oa', grapheme: 'oa', ipa: '/əʊ/', kind: 'digraph', pureCue: 'oh', actionZh: '手掩口驚訝「oa!」', actionEn: 'Hand over mouth: oh!', anchorWord: 'boat', anchorZh: '小船', ttsCue: 'oh' },
      { key: 'ie', grapheme: 'ie', ipa: '/aɪ/', kind: 'digraph', pureCue: 'eye', actionZh: '舉手敬禮「Aye aye!」', actionEn: 'Salute like a sailor: ie', anchorWord: 'pie', anchorZh: '批', ttsCue: 'eye' },
      { key: 'ee', grapheme: 'ee', ipa: '/iː/', kind: 'digraph', pureCue: 'ee', actionZh: '雙手擺頭頂扮驢仔長耳「ee」', actionEn: 'Donkey ears up: ee', anchorWord: 'tree', anchorZh: '樹', ttsCue: 'ee' },
      { key: 'or', grapheme: 'or', ipa: '/ɔː/', kind: 'digraph', pureCue: 'or', actionZh: '雙手向下垂扮驢仔耳「or」', actionEn: 'Donkey ears down: or', anchorWord: 'fork', anchorZh: '叉', ttsCue: 'or' },
    ],
    words: [
      { word: 'rain', meaningZh: '雨', emoji: '🌧️' },
      { word: 'train', meaningZh: '火車', emoji: '🚂' },
      { word: 'jam', meaningZh: '果醬', emoji: '🍓' },
      { word: 'boat', meaningZh: '小船', emoji: '⛵' },
      { word: 'coat', meaningZh: '外套', emoji: '🧥' },
      { word: 'pie', meaningZh: '派／批', emoji: '🥧' },
      { word: 'tree', meaningZh: '樹', emoji: '🌳' },
      { word: 'feet', meaningZh: '雙腳（不規則眾數！）', emoji: '🦶' },
      { word: 'fork', meaningZh: '叉子', emoji: '🍴' },
      { word: 'corn', meaningZh: '粟米', emoji: '🌽' },
    ],
  },
  {
    id: 'sp-group-5',
    groupNumber: 5,
    titleEn: 'Group 5 · z w ng v oo',
    titleZh: '第 5 組純音（z, w, ng, v, 長短 oo）',
    subtitleZh: '香港小朋友最需要練好嘅 v、w、ng 同長短 oo 分別！',
    sounds: [
      { key: 'z', grapheme: 'z', ipa: '/z/', kind: 'cons', pureCue: 'zzz', actionZh: '雙臂拍翼扮蜜蜂「zzz」', actionEn: 'Flap arms like a bee: zzz', anchorWord: 'zoo', anchorZh: '動物園', ttsCue: 'zzz' },
      { key: 'w', grapheme: 'w', ipa: '/w/', kind: 'cons', pureCue: 'w', actionZh: '圓唇對住手掌吹風「w」', actionEn: 'Blow wind onto hand: w', anchorWord: 'web', anchorZh: '蜘蛛網', ttsCue: 'w' },
      { key: 'ng', grapheme: 'ng', ipa: '/ŋ/', kind: 'digraph', pureCue: 'ng', actionZh: '雙手舉重用力「ng」', actionEn: 'Lift heavy weights: ng', anchorWord: 'ring', anchorZh: '戒指', ttsCue: 'ng' },
      { key: 'v', grapheme: 'v', ipa: '/v/', kind: 'cons', pureCue: 'vvv', actionZh: '渣軚盤開車，上齒輕震下唇「vvv」', actionEn: 'Drive a van: vvv', anchorWord: 'van', anchorZh: '客貨車', ttsCue: 'vvv' },
      { key: 'oo_s', grapheme: 'oo (短)', ipa: '/ʊ/', kind: 'digraph', pureCue: 'oo', actionZh: '咕咕鐘縮頭短音「oo」（book / foot）', actionEn: 'Short cuckoo: oo (book)', anchorWord: 'book', anchorZh: '書本', ttsCue: 'oo' },
      { key: 'oo', grapheme: 'oo (長)', ipa: '/uː/', kind: 'digraph', pureCue: 'ooo', actionZh: '咕咕鐘伸頭長音「ooo」（moon / zoo）', actionEn: 'Long cuckoo: ooo (moon)', anchorWord: 'moon', anchorZh: '月亮', ttsCue: 'ooo' },
    ],
    words: [
      { word: 'zoo', meaningZh: '動物園', emoji: '🦁' },
      { word: 'zip', meaningZh: '拉鍊', emoji: '🤐' },
      { word: 'web', meaningZh: '蜘蛛網', emoji: '🕸️' },
      { word: 'king', meaningZh: '國王', emoji: '👑' },
      { word: 'ring', meaningZh: '戒指', emoji: '💍' },
      { word: 'van', meaningZh: '客貨車', emoji: '🚐' },
      { word: 'book', meaningZh: '書本', emoji: '📖' },
      { word: 'foot', meaningZh: '一隻腳', emoji: '🦶' },
      { word: 'moon', meaningZh: '月亮', emoji: '🌙' },
      { word: 'spoon', meaningZh: '匙羹', emoji: '🥄' },
    ],
  },
  {
    id: 'sp-group-6',
    groupNumber: 6,
    titleEn: 'Group 6 · y x ch sh th',
    titleZh: '第 6 組關鍵輔音組合（y, x, ch, sh, th）',
    subtitleZh: '香港小朋友必練：sh、ch 同伸舌尖 th 純音！',
    sounds: [
      { key: 'y', grapheme: 'y', ipa: '/j/', kind: 'cons', pureCue: 'y', actionZh: '拎匙羹食乳酪「y」', actionEn: 'Eat yummy yoghurt: y', anchorWord: 'yes', anchorZh: '係', ttsCue: 'y' },
      { key: 'x', grapheme: 'x', ipa: '/ks/', kind: 'cons', pureCue: 'ks', actionZh: '扮照 X 光「ks」', actionEn: 'Take an x-ray: ks', anchorWord: 'box', anchorZh: '盒', ttsCue: 'ks' },
      { key: 'ch', grapheme: 'ch', ipa: '/tʃ/', kind: 'digraph', pureCue: 'ch', actionZh: '雙臂轉動扮蒸氣火車「ch」', actionEn: 'Move arms like a train: ch', anchorWord: 'chair', anchorZh: '椅子', ttsCue: 'ch' },
      { key: 'sh', grapheme: 'sh', ipa: '/ʃ/', kind: 'digraph', pureCue: 'shhh', actionZh: '食指放唇邊叫 BB 靜啲「shhh」', actionEn: 'Finger on lips: shhh', anchorWord: 'sheep', anchorZh: '綿羊', ttsCue: 'shhh' },
      { key: 'th', grapheme: 'th (清)', ipa: '/θ/', kind: 'digraph', pureHint: '輕伸舌尖吹氣', pureCue: 'th', actionZh: '輕輕伸出少少舌尖吹氣「th」（three / teeth）', actionEn: 'Tongue slightly out: th (three)', anchorWord: 'three', anchorZh: '三', ttsCue: 'th' } as SyntheticSoundItem,
      { key: 'th_v', grapheme: 'th (濁)', ipa: '/ð/', kind: 'digraph', pureCue: 'th', actionZh: '伸出少少舌尖震動聲帶「th」（this / that）', actionEn: 'Tongue out buzzing: th (this)', anchorWord: 'this', anchorZh: '呢個', ttsCue: 'th' },
    ],
    words: [
      { word: 'yellow', meaningZh: '黃色', emoji: '💛' },
      { word: 'box', meaningZh: '盒子', emoji: '📦' },
      { word: 'fox', meaningZh: '狐狸', emoji: '🦊' },
      { word: 'chip', meaningZh: '薯條', emoji: '🍟' },
      { word: 'chin', meaningZh: '下巴', emoji: '😊' },
      { word: 'ship', meaningZh: '大船', emoji: '🚢' },
      { word: 'fish', meaningZh: '魚', emoji: '🐟' },
      { word: 'sheep', meaningZh: '綿羊', emoji: '🐑' },
      { word: 'three', meaningZh: '數字三', emoji: '3️⃣' },
      { word: 'teeth', meaningZh: '牙齒（不規則眾數！）', emoji: '🦷' },
    ],
  },
  {
    id: 'sp-group-7',
    groupNumber: 7,
    titleEn: 'Group 7 · qu ou oi ue er ar',
    titleZh: '第 7 組進階純音（qu, ou, oi, ue, er, ar）',
    subtitleZh: '完成全部 42 個英國 Synthetic Phonics 純音，自信拼讀長英文字！',
    sounds: [
      { key: 'qu', grapheme: 'qu', ipa: '/kw/', kind: 'digraph', pureCue: 'kw', actionZh: '雙手合埋扮鴨仔嘴「qu」', actionEn: 'Make a duck beak: qu', anchorWord: 'queen', anchorZh: '女皇', ttsCue: 'kw' },
      { key: 'ou', grapheme: 'ou', ipa: '/aʊ/', kind: 'digraph', pureCue: 'ow', actionZh: '扮針拮到手指「ou!」', actionEn: 'Prick finger: ouch!', anchorWord: 'mouth', anchorZh: '嘴巴', ttsCue: 'ow' },
      { key: 'oi', grapheme: 'oi', ipa: '/ɔɪ/', kind: 'digraph', pureCue: 'oy', actionZh: '雙手擺口邊大叫水手「oi!」', actionEn: 'Shout ahoy: oi!', anchorWord: 'coin', anchorZh: '硬幣', ttsCue: 'oy' },
      { key: 'ue', grapheme: 'ue', ipa: '/juː/', kind: 'digraph', pureCue: 'yoo', actionZh: '手指指住前面「you / ue」', actionEn: 'Point to people: ue', anchorWord: 'blue', anchorZh: '藍色', ttsCue: 'yoo' },
      { key: 'er', grapheme: 'er', ipa: '/ɜː/', kind: 'digraph', pureCue: 'er', actionZh: '雙手打轉扮攪拌機，英式「er」', actionEn: 'Roll hands like a mixer: er', anchorWord: 'flower', anchorZh: '花朵', ttsCue: 'er' },
      { key: 'ar', grapheme: 'ar', ipa: '/ɑː/', kind: 'digraph', pureCue: 'ah', actionZh: '張大口睇醫生，英式長音「ah」', actionEn: 'Open wide and say: ah', anchorWord: 'car', anchorZh: '私家車', ttsCue: 'ah' },
    ],
    words: [
      { word: 'queen', meaningZh: '女皇', emoji: '👸' },
      { word: 'mouth', meaningZh: '嘴巴', emoji: '👄' },
      { word: 'cloud', meaningZh: '雲朵', emoji: '☁️' },
      { word: 'house', meaningZh: '屋企', emoji: '🏠' },
      { word: 'coin', meaningZh: '硬幣', emoji: '🪙' },
      { word: 'blue', meaningZh: '藍色', emoji: '🔵' },
      { word: 'car', meaningZh: '私家車', emoji: '🚗' },
      { word: 'star', meaningZh: '星星', emoji: '⭐' },
      { word: 'park', meaningZh: '公園', emoji: '🏞️' },
      { word: 'sister', meaningZh: '家姐／妹妹', emoji: '👧' },
    ],
  },
];

// Ordered longest-first for greedy British Synthetic Phonics segmentation
const ORDERED_MULTI_GRAPHEMES = [
  'tion', 'sion',
  'igh', 'ear', 'air', 'ure', 'tch', 'dge',
  'sh', 'ch', 'th', 'ph', 'wh', 'ck', 'ng', 'nk', 'qu', 'kn', 'wr',
  'll', 'ss', 'ff', 'zz', 'tt', 'pp', 'dd', 'bb', 'gg', 'mm', 'nn', 'rr',
  'ee', 'ea', 'oo', 'ai', 'ay', 'oa', 'ow', 'ou', 'oi', 'oy', 'au', 'aw', 'ew', 'ue', 'ie', 'ey',
  'ar', 'er', 'ir', 'or', 'ur',
];

const SHORT_OO_WORDS = new Set(['book', 'look', 'cook', 'foot', 'good', 'wood', 'hood', 'wool', 'took', 'hook', 'brook', 'stood']);

/**
 * Segment ANY English word into authentic British Synthetic Phonics graphemes!
 * Handles multi-word phrases, split digraphs (magic-e like cake/bike/home),
 * trigraphs (igh/air/ear/tch), and digraphs (sh/ch/th/ai/ee/oa/oo/ar/or...).
 */
export function segmentWordSyntheticPhonics(rawWord: string): PhonicsChunk[] {
  const clean = rawWord.trim().toLowerCase().replace(/[^a-z\s'-]/g, '');
  if (!clean) return [];

  // Split multi-word phrases by space and segment each token cleanly
  const tokens = clean.split(/[\s-]+/).filter(Boolean);
  const result: PhonicsChunk[] = [];

  for (const token of tokens) {
    // Check magic-e split digraph at word end: ... + vowel + single consonant + e (len >= 3, excluding "the", "are", "have", "come", "some", "one", "done", "love", "give", "live")
    const SPLIT_EXCEPTIONS = new Set([
      'the', 'are', 'have', 'come', 'some', 'one', 'done', 'love', 'give', 'live',
      'eye', 'shoe', 'blue', 'glue', 'true', 'tree', 'free', 'see', 'bee', 'knee', 'three', 'apple', 'table', 'purple', 'little', 'bottle',
    ]);
    const splitMatch =
      token.length >= 3 && !SPLIT_EXCEPTIONS.has(token)
        ? token.match(/^(.*)([aeiou])([bcdfghjklmnpqrstvwxyz])e$/)
        : null;

    const mainPart = splitMatch ? splitMatch[1] : token;
    let i = 0;
    while (i < mainPart.length) {
      let matched: string | null = null;
      for (const g of ORDERED_MULTI_GRAPHEMES) {
        if (mainPart.startsWith(g, i)) {
          matched = g;
          break;
        }
      }
      if (matched) {
        const lookupKey = matched === 'oo' && SHORT_OO_WORDS.has(token) ? 'oo_s' : matched;
        const meta = PURE_PHONEME_INFO[lookupKey] || PURE_PHONEME_INFO[matched];
        result.push({
          t: matched,
          sound: lookupKey,
          k: meta?.kind || 'digraph',
          pureHint: meta?.pureHint || `雙字母純音 ${matched}`,
          ipa: meta?.ipa || `/${matched}/`,
        });
        i += matched.length;
      } else {
        const ch = mainPart[i];
        const meta = PURE_PHONEME_INFO[ch];
        result.push({
          t: ch,
          sound: ch,
          k: meta?.kind || 'cons',
          pureHint: meta?.pureHint || `純音 /${ch}/`,
          ipa: meta?.ipa || `/${ch}/`,
        });
        i += 1;
      }
    }

    if (splitMatch) {
      const v = splitMatch[2];
      const c = splitMatch[3];
      const splitKey = `${v}_e`;
      const splitMeta = PURE_PHONEME_INFO[splitKey];
      const cMeta = PURE_PHONEME_INFO[c];
      result.push({
        t: `${v}_${'e'}`,
        sound: splitKey,
        k: 'split',
        pureHint: splitMeta?.pureHint || `Magic-e 長音 ${v}_e`,
        ipa: splitMeta?.ipa || `/${v}/`,
      });
      result.push({
        t: c,
        sound: c,
        k: cMeta?.kind || 'cons',
        pureHint: cMeta?.pureHint || `純音 /${c}/`,
        ipa: cMeta?.ipa || `/${c}/`,
      });
    }
  }

  return result;
}
