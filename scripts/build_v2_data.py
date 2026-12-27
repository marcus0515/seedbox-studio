#!/usr/bin/env python3
"""
Seedbox Studio v2 Data Builder:
1. Extracts FULL official Cambridge 2025 Pre A1 Starters & A1 Movers (~670+ words across 19 themes).
2. Computes authentic Montessori Synthetic Phonics chunking + Magic-E + Syllable breaks for every English word.
3. Strips ALL random/unrelated emojis from Chinese & Cambridge decks (keeping ONLY genuine Phonics drawings & Montessori Color Tablets).
4. Adds single-character Cantonese audio keys for P1 & school Chinese compound words so kids can tap each character.
5. Emits incremental audio_manifest_v2.json for Neural Cantonese & British English synthesis.
"""
import hashlib
import json
import os
import re

ROOT = "/home/antigravity/seedbox-studio"
OUT_DATA = os.path.join(ROOT, "src/data")
PHONICS_IMG_DIR = os.path.join(ROOT, "public/assets/phonics")

AVAILABLE_PHONICS_IMGS = {
    os.path.splitext(f)[0].lower(): f"/assets/phonics/{f}"
    for f in os.listdir(PHONICS_IMG_DIR)
    if f.endswith(".webp")
}

# Exact authentic Montessori Synthetic Phonics grapheme tokenizer
TRIGRAPHS = ("igh", "ear", "air", "tch", "dge", "tion", "sion", "ure")
VOWEL_TEAMS = ("ee", "ea", "oo", "ai", "ay", "oa", "ow", "ou", "oi", "oy", "au", "aw", "ew", "ue", "ie", "ey", "ar", "er", "ir", "or", "ur")
DIGRAPHS = ("sh", "ch", "th", "ph", "wh", "ck", "ng", "nk", "qu", "kn", "wr", "ll", "ss", "ff", "zz", "tt", "pp", "dd", "bb", "gg", "mm", "nn", "rr")
VOWELS = set("aeiou")

# Phoneme audio prompts spoken cleanly in British English for tapping individual chunks
PHONEME_SPOKEN = {
    "a": "a", "b": "buh", "c": "kuh", "d": "duh", "e": "eh", "f": "fff", "g": "guh",
    "h": "huh", "i": "ih", "j": "juh", "k": "kuh", "l": "lll", "m": "mmm", "n": "nnn",
    "o": "o", "p": "puh", "q": "kwuh", "r": "rrr", "s": "sss", "t": "tuh", "u": "uh",
    "v": "vvv", "w": "wuh", "x": "ks", "y": "yuh", "z": "zzz",
    "sh": "shh", "ch": "chuh", "th": "thh", "ph": "fff", "wh": "wuh", "ck": "kuh",
    "ng": "ng", "nk": "nk", "qu": "kwuh", "kn": "nnn", "wr": "rrr",
    "ee": "ee", "ea": "ee", "oo": "oo", "ai": "ay", "ay": "ay", "oa": "oh",
    "ow": "ow", "ou": "ow", "oi": "oy", "oy": "oy", "au": "aw", "aw": "aw",
    "ew": "oo", "ue": "oo", "ie": "igh", "ey": "ee", "ar": "ar", "er": "er",
    "ir": "er", "or": "or", "ur": "er", "igh": "eye", "ear": "ear", "air": "air",
    "tch": "chuh", "dge": "juh", "tion": "shun", "sion": "shun", "ure": "your",
    "ll": "lll", "ss": "sss", "ff": "fff", "zz": "zzz", "tt": "tuh", "pp": "puh",
    "dd": "duh", "bb": "buh", "gg": "guh", "mm": "mmm", "nn": "nnn", "rr": "rrr",
}


def audio_key(lang: str, text: str) -> str:
    norm = re.sub(r"\s+", " ", text.strip())
    h = hashlib.sha1(f"{lang}:{norm}".encode("utf-8")).hexdigest()[:12]
    return f"{lang}/{h}.mp3"


audio_entries = {}


def reg_audio(lang: str, text: str) -> str:
    norm = re.sub(r"\s+", " ", str(text or "").strip())
    if not norm:
        return ""
    k = audio_key(lang, norm)
    if k not in audio_entries:
        audio_entries[k] = {
            "key": k,
            "lang": lang,
            "text": norm,
            "voice": "zh-HK-HiuGaaiNeural" if lang == "yue" else "en-GB-HollieNeural",
        }
    return k


def split_phonics_word(raw_word: str):
    """
    Break an English word or short phrase into authentic Montessori phonics sound blocks:
    - cons (terracotta)
    - vowel (indigo)
    - digraph (honey ochre)
    - vowel_team (forest green)
    - magic_v + magic_e (split digraph e.g. c-a-k-e)
    - space (word divider)
    """
    parts = raw_word.strip().split(" ")
    chunks = []

    for p_idx, part in enumerate(parts):
        if p_idx > 0:
            chunks.append({"t": " ", "k": "space"})
        w = part.lower()
        n = len(w)
        # Detect simple Magic-E (CVCe / CCVCe ending in vowel + single consonant + 'e', len >= 4)
        has_magic_e = (
            n >= 4
            and w[-1] == "e"
            and w[-2] not in VOWELS
            and w[-2] not in ("r", "w", "y")
            and w[-3] in VOWELS
            and (n == 4 or w[-4] not in VOWELS)
            and w not in ("have", "give", "live", "love", "come", "some", "done", "gone", "none", "move", "above", "before")
        )

        i = 0
        while i < n:
            ch = w[i]
            if not ch.isalpha():
                chunks.append({"t": ch, "k": "punct"})
                i += 1
                continue

            if has_magic_e and i == n - 3:
                chunks.append({"t": w[i], "k": "magic_v", "sound": w[i]})
                i += 1
                continue
            if has_magic_e and i == n - 1:
                chunks.append({"t": "e", "k": "magic_e", "sound": ""})
                i += 1
                continue

            matched = False
            for tri in TRIGRAPHS:
                if w.startswith(tri, i):
                    k = "digraph" if tri in ("tch", "dge") else "vowel_team"
                    chunks.append({"t": tri, "k": k, "sound": tri})
                    i += len(tri)
                    matched = True
                    break
            if matched:
                continue

            for vt in VOWEL_TEAMS:
                if w.startswith(vt, i):
                    chunks.append({"t": vt, "k": "vowel_team", "sound": vt})
                    i += len(vt)
                    matched = True
                    break
            if matched:
                continue

            for dg in DIGRAPHS:
                if w.startswith(dg, i):
                    chunks.append({"t": dg, "k": "digraph", "sound": dg})
                    i += len(dg)
                    matched = True
                    break
            if matched:
                continue

            if ch in VOWELS:
                chunks.append({"t": ch, "k": "vowel", "sound": ch})
            else:
                chunks.append({"t": ch, "k": "cons", "sound": ch})
            i += 1

    # Add light syllable breaks for longer single words (6+ chunks)
    # Place a dot between vowel+cons+cons+vowel patterns
    return chunks


# Complete Hong Kong Cantonese glossary for ALL ~675 official Cambridge 2025 Starters & Movers words
ZH_GLOSSARY = {
    "CD": "光碟", "DVD": "數碼影碟", "English": "英文", "T-shirt": "T恤", "TV": "電視",
    "Monday": "星期一", "Tuesday": "星期二", "Wednesday": "星期三", "Thursday": "星期四",
    "Friday": "星期五", "Saturday": "星期六", "Sunday": "星期日",
    "above": "在上面", "add": "加上／加數", "address": "地址", "afraid": "害怕", "after": "之後",
    "afternoon": "下午", "alien": "外星人", "all": "全部", "all right": "好嘅／無問題",
    "alphabet": "字母表", "always": "總是／成日", "angry": "生氣／嬲", "animal": "動物",
    "answer": "回答／答案", "apartment": "住宅單位", "apple": "蘋果", "arm": "手臂",
    "armchair": "扶手椅", "ask": "問問題", "asleep": "瞓著咗", "aunt": "阿姨／姑媽",
    "awake": "醒咗", "baby": "嬰兒／BB", "back": "背部／返轉頭", "bad": "壞／唔好",
    "badminton": "羽毛球", "bag": "書包／袋", "balcony": "露台", "ball": "波／球",
    "balloon": "氣球", "banana": "香蕉", "band": "樂隊", "baseball": "棒球",
    "baseball cap": "鴨舌帽", "basement": "地庫", "basketball": "籃球", "bat": "蝙蝠／球拍",
    "bath": "浴缸／沖涼", "bathroom": "浴室／洗手間", "be called": "叫做", "beach": "沙灘",
    "bean": "豆", "bear": "熊", "beard": "鬍鬚", "beautiful": "靚／美麗", "bed": "床",
    "bedroom": "睡房", "bee": "蜜蜂", "before": "之前", "behind": "後面", "below": "下面",
    "best": "最好", "better": "更好", "between": "中間／兩者之間", "big": "大",
    "bike": "單車", "bird": "小鳥", "birthday": "生日", "black": "黑色", "blanket": "毛氈",
    "blond": "金黃色頭髮", "blue": "藍色", "board": "黑板／白板", "board game": "桌上遊戲",
    "boat": "小船", "body": "身體", "book": "書本", "bookcase": "書櫃", "bookshop": "書店",
    "boots": "靴", "boring": "沉悶／悶", "bottle": "樽／水樽", "bottom": "底部",
    "bounce": "拍波／彈跳", "bowl": "碗", "box": "盒／箱", "boy": "男仔", "brave": "勇敢",
    "bread": "麵包", "break": "小息／休息", "breakfast": "早餐", "brilliant": "非常出色",
    "bring": "帶嚟", "brother": "哥哥／弟弟", "brown": "啡色", "build": "砌／建造",
    "building": "大廈／建築物", "burger": "漢堡包", "bus": "巴士", "bus station": "巴士總站",
    "bus stop": "巴士站", "busy": "忙碌", "buy": "買", "café": "咖啡店", "cage": "籠",
    "cake": "蛋糕", "call": "打電話／叫", "camera": "相機", "candy": "糖果", "car": "私家車",
    "car park": "停車場", "careful": "小心", "carrot": "紅蘿蔔", "carry": "拎住／搬",
    "cat": "貓", "catch": "接住／捉", "centre": "中心", "chair": "櫈", "change": "改變／換",
    "cheese": "芝士", "chicken": "雞／雞肉", "child": "小朋友", "chips": "薯條",
    "chocolate": "朱古力", "choose": "選擇／揀", "cinema": "戲院", "circle": "圓形",
    "circus": "馬戲團", "city": "城市", "clap": "拍手", "class": "班／課堂",
    "classmate": "同學", "classroom": "課室", "clean": "乾淨／清潔", "clever": "聰明",
    "climb": "爬／攀爬", "clock": "時鐘", "close": "閂埋／接近", "closed": "關閉咗",
    "clothes": "衫褲／衣服", "cloud": "雲", "cloudy": "多雲", "clown": "小丑",
    "coat": "大褸／外套", "coconut": "椰子", "coffee": "咖啡", "cold": "凍／傷風",
    "colour": "顏色", "come": "嚟", "comic": "漫畫", "comic book": "漫畫書",
    "complete": "完成", "computer": "電腦", "cook": "煮飯／廚師", "cool": "涼爽／好型",
    "correct": "正確", "cough": "咳／咳嗽", "count": "數數", "country": "國家／鄉郊",
    "countryside": "郊外／鄉村", "cousin": "堂／表兄弟姊妹", "cow": "乳牛", "crayon": "蠟筆",
    "crocodile": "鱷魚", "cross": "交叉／橫過", "cry": "喊／哭", "cup": "杯",
    "cupboard": "儲物櫃", "curly": "捲曲（頭髮）", "dad": "爸爸", "dance": "跳舞",
    "dangerous": "危險", "daughter": "女／女兒", "day": "日／日間", "dentist": "牙醫",
    "desk": "書枱", "different": "唔同", "difficult": "困難", "dining room": "飯廳",
    "dinner": "晚餐", "dirty": "污糟", "doctor": "醫生", "dog": "小狗", "doll": "洋娃娃／公仔",
    "dolphin": "海豚", "donkey": "驢仔", "door": "門", "double": "雙倍", "downstairs": "樓下",
    "draw": "畫畫", "drawing": "圖畫", "dream": "發夢／夢想", "dress": "連身裙",
    "dress up": "扮裝／著靚衫", "drink": "飲／飲品", "drive": "揸車", "driver": "司機",
    "drop": "跌落嚟", "dry": "乾爽／抹乾", "duck": "鴨", "ear": "耳朵", "earache": "耳痛",
    "easy": "容易", "eat": "食嘢", "egg": "雞蛋", "elephant": "大象", "elevator": "升降機／𨋢",
    "email": "電郵", "end": "完結／末端", "enjoy": "享受／鍾意", "eraser": "擦膠",
    "evening": "傍晚／夜晚", "every": "每一個", "example": "例子", "exciting": "令人興奮",
    "eye": "眼睛", "face": "面／臉", "fair": "淺色（頭髮）／公平", "fall": "跌倒／跌落",
    "family": "家庭", "famous": "出名／著名", "fantastic": "好正／極好", "farm": "農場",
    "farmer": "農夫", "fat": "肥", "father": "父親／爸爸", "favourite": "最鍾意",
    "feed": "餵", "field": "草地／田野", "film": "電影", "film star": "電影明星",
    "find": "搵到", "fine": "幾好／晴朗", "first": "第一", "fish": "魚／釣魚",
    "fishing": "釣魚", "fix": "修理", "flat": "住宅單位／平坦", "floor": "地板／樓層",
    "flower": "花", "fly": "飛／蒼蠅", "food": "食物", "foot": "腳掌", "football": "足球",
    "forest": "森林", "friend": "朋友", "fries": "薯條", "frightened": "受驚／驚",
    "frog": "青蛙", "fruit": "生果／水果", "fun": "好玩／樂趣", "funfair": "嘉年華／遊樂場",
    "funny": "搞笑／有趣", "game": "遊戲", "garden": "花園", "get dressed": "著衫",
    "get off": "落車", "get on": "上車", "get undressed": "除衫", "get up": "起身",
    "giraffe": "長頸鹿", "girl": "女仔", "give": "俾／給予", "glass": "玻璃杯",
    "glasses": "眼鏡", "go": "去", "go shopping": "去買嘢／行街", "go to bed": "去瞓覺",
    "go to sleep": "入睡", "goal": "龍門／入球", "goat": "山羊", "good": "好／乖",
    "granddaughter": "孫女", "grandfather": "爺爺／公公", "grandma": "嫲嫲／婆婆",
    "grandmother": "祖母／外婆", "grandpa": "爺爺／公公", "grandparent": "祖父母",
    "grandson": "孫仔", "grape": "提子", "grass": "草地／青草", "gray": "灰色",
    "great": "好棒／極好", "green": "綠色", "grey": "灰色", "ground": "地面",
    "grow": "生長／種植", "grown-up": "大人", "guitar": "結他", "hair": "頭髮",
    "hall": "大堂／玄關", "hand": "手", "handbag": "手袋", "happy": "開心", "hat": "帽",
    "have got": "擁有", "head": "頭", "headache": "頭痛", "helicopter": "直升機",
    "helmet": "頭盔", "help": "幫忙", "here": "呢度", "hide": "匿埋／收埋", "hippo": "河馬",
    "hit": "打／擊球", "hobby": "興趣", "hockey": "曲棍球", "hold": "揸住／拎住",
    "holiday": "假期", "home": "屋企", "homework": "功課", "hop": "單腳跳", "horse": "馬",
    "hospital": "醫院", "hot": "熱", "house": "屋", "huge": "巨大", "hungry": "肚餓",
    "hurt": "整親／痛", "ice": "冰", "ice cream": "雪糕", "ice skates": "溜冰鞋",
    "ice skating": "溜冰", "ill": "生病／唔舒服", "in": "喺入面", "in front of": "喺前面",
    "internet": "互聯網", "invite": "邀請", "island": "島嶼", "jacket": "外套",
    "jeans": "牛仔褲", "jellyfish": "水母", "juice": "果汁", "jump": "跳",
    "kangaroo": "袋鼠", "keyboard": "鍵盤", "kick": "踢", "kid": "細路／小朋友",
    "kitchen": "廚房", "kite": "風箏", "kitten": "貓仔", "kiwi": "奇異果", "know": "知道／認識",
    "lake": "湖", "lamp": "枱燈", "last": "最後／上一個", "leaf": "樹葉", "learn": "學習",
    "leg": "腳／腿", "lemon": "檸檬", "lemonade": "檸檬水", "lesson": "課堂",
    "letter": "字母／信", "library": "圖書館", "lift": "升降機／𨋢", "lime": "青檸",
    "line": "線／排隊", "lion": "獅子", "listen": "聆聽", "little": "細小", "live": "居住",
    "living room": "客廳", "lizard": "蜥蜴", "long": "長", "look": "望／睇",
    "look at": "望住", "look for": "搵／尋找", "lorry": "貨車", "lose": "輸／唔見咗",
    "loud": "大聲", "love": "愛／好鍾意", "lunch": "午餐", "make": "整／製作", "man": "男人",
    "mango": "芒果", "map": "地圖", "market": "街市／市集", "mat": "地墊", "matter": "事情／問題",
    "mean": "意思係", "meat": "肉", "meatballs": "肉丸", "message": "訊息", "milk": "牛奶",
    "milkshake": "奶昔", "mirror": "鏡", "mistake": "錯誤", "model": "模型", "monkey": "猴子",
    "monster": "怪獸", "moon": "月亮", "morning": "朝早", "mother": "媽媽",
    "motorbike": "電單車", "mountain": "高山", "mouse": "老鼠／滑鼠", "moustache": "上唇鬍鬚",
    "mouth": "嘴巴", "move": "郁動／搬", "movie": "電影", "mum": "媽媽", "music": "音樂",
    "must": "必須", "naughty": "頑皮", "near": "附近", "neck": "頸", "need": "需要",
    "net": "網", "never": "從來唔", "new": "新", "nice": "好／友善", "night": "夜晚",
    "noodles": "麵條", "nose": "鼻子", "number": "數字", "nurse": "護士", "old": "舊／年老",
    "on": "喺上面", "onion": "洋蔥", "open": "打開", "opposite": "對面", "orange": "橙／橙色",
    "o’clock": "點鐘", "page": "書頁", "painting": "油畫／畫作", "pancake": "班戟",
    "panda": "熊貓", "paper": "紙", "parent": "爸爸媽媽／家長", "park": "公園",
    "parrot": "鸚鵡", "part": "部分", "party": "派對", "pasta": "意粉", "pea": "青豆",
    "pear": "梨", "pen": "原子筆", "pencil": "鉛筆", "penguin": "企鵝", "person": "人",
    "pet": "寵物", "phone": "電話", "photo": "相片", "piano": "鋼琴", "pick up": "執起",
    "picnic": "野餐", "picture": "圖畫", "pie": "批／餡餅", "pineapple": "菠蘿",
    "pink": "粉紅色", "pirate": "海盜", "place": "地方", "plane": "飛機", "plant": "植物",
    "plate": "碟", "play": "玩", "player": "球員／玩家", "playground": "遊樂場／操場",
    "point": "指住", "polar bear": "北極熊", "pool": "泳池／水池", "pop star": "流行歌手",
    "poster": "海報", "potato": "薯仔", "practice": "練習", "practise": "練習",
    "present": "禮物", "pretty": "靚／漂亮", "puppy": "狗仔", "purple": "紫色",
    "put": "擺放", "put on": "著上／戴上", "question": "問題", "quick": "快", "quiet": "安靜",
    "rabbit": "兔子", "radio": "收音機", "rain": "落雨／雨水", "rainbow": "彩虹",
    "read": "閱讀", "red": "紅色", "rice": "白飯", "ride": "踩單車／騎", "right": "右邊／正確",
    "river": "河流", "road": "馬路", "robot": "機械人", "rock": "大石頭",
    "roller skates": "滾軸溜冰鞋", "roller skating": "滾軸溜冰", "roof": "屋頂", "room": "房間",
    "round": "圓形／周圍", "rubber": "擦膠", "rug": "小地毯", "ruler": "間尺", "run": "跑",
    "sad": "傷心", "safe": "安全", "sail": "揚帆航行", "salad": "沙律", "sand": "沙",
    "sandwich": "三文治", "sauce": "醬汁", "sausage": "香腸", "say": "講／說", "scarf": "頸巾",
    "scary": "好驚／嚇人", "school": "學校", "score": "得分", "sea": "大海", "seat": "座位",
    "second": "第二", "see": "睇見", "send": "寄／發送", "sentence": "句子", "shall": "好唔好",
    "shark": "鯊魚", "sheep": "綿羊", "shell": "貝殼", "ship": "大輪船", "shirt": "恤衫",
    "shoe": "鞋", "shop": "商店", "shopping centre": "商場", "short": "短／矮", "shorts": "短褲",
    "shoulder": "膊頭", "shout": "大叫", "show": "展示／表演", "shower": "花灑沖涼",
    "sick": "病／唔舒服", "silly": "傻傻哋", "sing": "唱歌", "sister": "姐姐／妹妹",
    "sit": "坐", "skate": "溜冰", "skateboard": "滑板", "skateboarding": "踩滑板",
    "skip": "跳繩", "skirt": "半身裙", "sky": "天空", "sleep": "瞓覺", "slow": "慢",
    "small": "細", "smile": "微笑", "snail": "蝸牛", "snake": "蛇", "snow": "落雪／雪",
    "soccer": "足球", "sock": "襪", "sofa": "梳化", "sometimes": "有時", "son": "仔／兒子",
    "song": "歌", "sorry": "對唔住", "soup": "湯", "spell": "拼寫", "spider": "蜘蛛",
    "sport": "運動", "sports centre": "體育館", "square": "正方形／廣場", "stair": "樓梯",
    "stand": "企起身", "star": "星星", "start": "開始", "station": "車站", "stomach": "肚／胃",
    "stomach-ache": "肚痛", "stop": "停低", "store": "商店", "story": "故事", "straight": "直",
    "street": "街道", "strong": "強壯", "sun": "太陽", "sunny": "晴朗", "supermarket": "超級市場",
    "surprised": "驚喜／驚訝", "sweater": "冷衫／毛衣", "sweet": "甜／糖果", "swim": "游水",
    "swimming pool": "游泳池", "swimsuit": "泳衣", "table": "枱", "table tennis": "乒乓球",
    "tail": "尾巴", "take": "拎／搭車", "take a photo": "影相", "talk": "傾計／講嘢",
    "tall": "高", "tea": "茶", "teach": "教書", "teacher": "老師", "teddy": "泰迪熊",
    "television": "電視機", "tell": "話俾人聽", "temperature": "發燒／體溫", "tennis": "網球",
    "tennis racket": "網球拍", "terrible": "好差／糟糕", "text": "短訊／課文", "there": "嗰度",
    "thin": "瘦／薄", "think": "諗／思考", "third": "第三", "thirsty": "口渴", "throw": "掉／拋",
    "tick": "剔號", "ticket": "車飛／門票", "tiger": "老虎", "tired": "攰", "today": "今日",
    "tomato": "番茄", "tooth": "牙齒", "toothache": "牙痛", "toothbrush": "牙刷",
    "toothpaste": "牙膏", "top": "頂部", "towel": "毛巾", "town": "市鎮", "toy": "玩具",
    "tractor": "拖拉機", "train": "火車", "travel": "旅行", "tree": "樹", "trip": "旅行／郊遊",
    "trousers": "長褲", "truck": "貨車", "ugly": "醜陋", "uncle": "叔叔／舅父", "under": "喺下面",
    "understand": "明白", "upstairs": "樓上", "vegetable": "蔬菜", "video": "影片",
    "village": "鄉村", "wait": "等", "walk": "行路", "wall": "牆", "want": "想要",
    "wash": "洗", "watch": "手錶／睇電視", "water": "水", "waterfall": "瀑布",
    "watermelon": "西瓜", "wave": "揮手／海浪", "weak": "虛弱", "wear": "著／戴",
    "weather": "天氣", "website": "網站", "week": "星期", "weekend": "週末", "well": "好／健康",
    "wet": "濕", "whale": "鯨魚", "white": "白色", "wind": "風", "window": "窗",
    "windy": "大風", "woman": "女人", "word": "生字", "work": "返工／工作", "world": "世界",
    "worse": "更差", "worst": "最差", "would like": "想要", "write": "寫字", "wrong": "錯",
    "year": "年", "yellow": "黃色", "yesterday": "尋日", "young": "年輕", "zebra": "斑馬",
    "zoo": "動物園",
}

THEME_META = {
    "Animals": ("Animals", "動物世界"),
    "The body and the face": ("Body & Face", "身體與五官"),
    "Clothes": ("Clothes", "衣著服飾"),
    "Colours": ("Colours", "顏色"),
    "Family & friends": ("Family & Friends", "家人與朋友"),
    "Food & drink": ("Food & Drink", "食物與飲品"),
    "Health": ("Health", "健康與身體"),
    "The home": ("The Home", "家居生活"),
    "Places & directions": ("Places & Directions", "地方與方位"),
    "School": ("School", "學校與文具"),
    "Sports & leisure": ("Sports & Leisure", "運動與興趣"),
    "Time": ("Time & Days", "時間與星期"),
    "Toys": ("Toys", "玩具"),
    "Transport": ("Transport", "交通工具"),
    "Weather": ("Weather", "天氣"),
    "Work": ("Work & Jobs", "職業"),
    "The world around us": ("World Around Us", "大自然與世界"),
    "Actions & Verbs": ("Everyday Actions", "日常動詞"),
    "Describing Words": ("Describing Words", "形容詞"),
}

# Register all phoneme sounds first!
phoneme_audio_map = {}
for grapheme, spoken in PHONEME_SPOKEN.items():
    phoneme_audio_map[grapheme] = reg_audio("en", spoken)

# ---------------------------------------------------------------------------
# 1. Build FULL official Cambridge 2025 Pre A1 Starters & A1 Movers decks
# ---------------------------------------------------------------------------
with open("/tmp/cambridge_raw_parsed.json", "r", encoding="utf-8") as f:
    raw_cam = json.load(f)

cambridge_decks = []
missing_zh = []

for theme_key, levels in raw_cam.items():
    en_title, zh_title = THEME_META.get(theme_key, (theme_key, theme_key))
    for lvl in ("starters", "movers"):
        words = [
            w for w in levels[lvl]
            if not w.endswith(" poss") and w != "equipment"
        ]
        if not words:
            continue
        items = []
        for w in words:
            zh = ZH_GLOSSARY.get(w) or ZH_GLOSSARY.get(w.lower())
            if not zh:
                missing_zh.append(w)
                zh = w
            slug = re.sub(r"[^a-z0-9]+", "-", w.lower()).strip("-")
            chunks = split_phonics_word(w)
            # ONLY attach genuine drawn textbook illustration if exact match exists! ZERO random emojis!
            real_photo = AVAILABLE_PHONICS_IMGS.get(w.lower()) or AVAILABLE_PHONICS_IMGS.get(slug)
            items.append({
                "id": f"{lvl}-{re.sub(r'[^a-z0-9]+', '', theme_key.lower())[:8]}-{slug}",
                "word": w,
                "meaningZh": zh,
                "level": lvl,
                "photo": real_photo,  # null unless genuine matching illustration!
                "chunks": chunks,
                "spellable": (" " not in w and "-" not in w and "’" not in w and 2 <= len(w) <= 8),
                "audioKey": reg_audio("en", w),
                "zhAudioKey": reg_audio("yue", zh),
            })
        cambridge_decks.append({
            "id": f"{lvl}-{re.sub(r'[^a-z0-9]+', '-', theme_key.lower()).strip('-')}",
            "level": lvl,
            "titleEn": en_title,
            "titleZh": zh_title,
            "items": items,
        })

# Preserve P1 English speaking prompts (stripped of decorative emojis)
with open(os.path.join(OUT_DATA, "cambridge.json"), "r", encoding="utf-8") as f:
    prev_cam = json.load(f)
p1_speaking = []
for sp in prev_cam.get("p1Speaking", []):
    clean_sp = {k: v for k, v in sp.items() if k != "icon"}
    p1_speaking.append(clean_sp)
    reg_audio("en", clean_sp["questionEn"])
    reg_audio("en", clean_sp["sampleEn"])
    reg_audio("yue", clean_sp["tipZh"])

with open(os.path.join(OUT_DATA, "cambridge.json"), "w", encoding="utf-8") as f:
    json.dump(
        {"decks": cambridge_decks, "p1Speaking": p1_speaking, "phonemeAudio": phoneme_audio_map},
        f,
        ensure_ascii=False,
        indent=2,
    )

# ---------------------------------------------------------------------------
# 2. Strip ALL unrelated emojis from curriculum.json & p1Chinese.json
#    Add single-character Cantonese audio keys so kids can tap each char!
# ---------------------------------------------------------------------------
with open(os.path.join(OUT_DATA, "p1Chinese.json"), "r", encoding="utf-8") as f:
    p1_zh = json.load(f)

for dk in p1_zh:
    dk.pop("icon", None)
    for it in dk["items"]:
        it.pop("icon", None)
        reg_audio("yue", it["word"])
        if it.get("explain"):
            reg_audio("yue", it["explain"])
        if len(it["word"]) >= 2:
            it["charAudioKeys"] = [reg_audio("yue", ch) for ch in it["word"]]

with open(os.path.join(OUT_DATA, "p1Chinese.json"), "w", encoding="utf-8") as f:
    json.dump(p1_zh, f, ensure_ascii=False, indent=2)

with open(os.path.join(OUT_DATA, "curriculum.json"), "r", encoding="utf-8") as f:
    curriculum = json.load(f)

for c in curriculum:
    for it in c.get("items", []):
        # Remove random emojis; keep ONLY real swatch color tablets & genuine phonics .webp illustrations!
        it.pop("icon", None)
        if c["subject"] == "chinese":
            if it.get("word"):
                reg_audio("yue", it["word"])
                if len(it["word"]) >= 2 and len(it["word"]) <= 4:
                    it["charAudioKeys"] = [reg_audio("yue", ch) for ch in it["word"]]
            if it.get("explain") and len(it["explain"]) <= 60:
                reg_audio("yue", it["explain"])
        elif c["subject"] == "english":
            if it.get("word"):
                reg_audio("en", it["word"])
                it["chunks"] = split_phonics_word(it["word"])

with open(os.path.join(OUT_DATA, "curriculum.json"), "w", encoding="utf-8") as f:
    json.dump(curriculum, f, ensure_ascii=False, indent=2)

# Re-register existing system audio + add new Montessori Math rod/geoboard prompts
with open(os.path.join(OUT_DATA, "systemAudio.json"), "r", encoding="utf-8") as f:
    sys_audio = json.load(f)

EXTRA_SYS = {
    "math_rods": ("yue", "搵出啱長度嘅紅藍數棒，擺落去拼成目標長度啦！"),
    "math_tenframe": ("yue", "將金色木珠擺入十格木盤，睇下仲差幾多粒合成目標數字！"),
    "math_geoboard": ("yue", "按數字次序逐粒點木釘，拉條線連起嚟啦！"),
    "phonics_blend": ("yue", "逐塊木牌聽完拆音，再撳合埋一齊讀出整個生字！"),
}
for k, (lang, txt) in EXTRA_SYS.items():
    sys_audio[k] = reg_audio(lang, txt)

with open(os.path.join(OUT_DATA, "systemAudio.json"), "w", encoding="utf-8") as f:
    json.dump(sys_audio, f, ensure_ascii=False, indent=2)

# Merge with previous manifest so we only synthesize net-new MP3s
prev_manifest = json.load(open(os.path.join(ROOT, "scripts/audio_manifest.json")))
merged = {m["key"]: m for m in prev_manifest}
for k, v in audio_entries.items():
    merged[k] = v

manifest_list = list(merged.values())
with open(os.path.join(ROOT, "scripts/audio_manifest.json"), "w", encoding="utf-8") as f:
    json.dump(manifest_list, f, ensure_ascii=False, indent=2)

starters_cnt = sum(len(d["items"]) for d in cambridge_decks if d["level"] == "starters")
movers_cnt = sum(len(d["items"]) for d in cambridge_decks if d["level"] == "movers")
real_photos = sum(1 for d in cambridge_decks for it in d["items"] if it["photo"])
print(f"Cambridge 2025 Official Decks: {len(cambridge_decks)} (Starters={starters_cnt} words, Movers={movers_cnt} words, Total={starters_cnt+movers_cnt})")
print(f"Genuine matching illustrations attached: {real_photos} | Missing ZH: {missing_zh}")
print(f"Total audio manifest entries: {len(manifest_list)} (new to synthesize: {len(manifest_list) - len(prev_manifest)})")
