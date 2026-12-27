#!/usr/bin/env python3
"""
Builds clean, normalized datasets for Seedbox Studio (木籽學堂):
- src/data/curriculum.json  (Migrated K1/K2 school + tutoring + phonics + maths + full 26 writing stroke paths)
- src/data/cambridge.json   (Cambridge Pre A1 Starters & A1 Movers vocabulary + P1 English interview prompts)
- src/data/p1Chinese.json   (HK Primary 1 interview high-frequency Chinese recognition packs)
- scripts/audio_manifest.json (Exact list of Neural Cantonese & British English MP3s to synthesize)
"""
import hashlib
import json
import os
import re

ROOT = "/home/antigravity/seedbox-studio"
RAW_CATALOG = os.path.join(ROOT, "raw-ref/catalog.json")
OUT_DATA = os.path.join(ROOT, "src/data")
os.makedirs(OUT_DATA, exist_ok=True)

# Complete, accurate stroke-order SVG paths in a 200x200 viewBox for all 26 K2 writing characters
STROKE_PATHS = {
    "口": [
        "M 52 54 L 52 158",
        "M 52 54 L 150 54 L 150 158",
        "M 52 152 L 150 152",
    ],
    "日": [
        "M 60 38 L 60 168",
        "M 60 38 L 144 38 L 144 168",
        "M 60 100 L 144 100",
        "M 60 162 L 144 162",
    ],
    "中": [
        "M 44 68 L 48 122",
        "M 44 68 L 156 68 L 152 122",
        "M 48 118 L 152 118",
        "M 100 26 L 100 178",
    ],
    "上": [
        "M 100 32 L 100 166",
        "M 100 94 L 156 94",
        "M 36 166 L 166 166",
    ],
    "下": [
        "M 36 44 L 166 44",
        "M 100 44 L 100 174",
        "M 114 92 L 156 122",
    ],
    "人": [
        "M 104 34 Q 98 118 42 168",
        "M 96 86 Q 124 138 166 168",
    ],
    "大": [
        "M 38 82 L 164 82",
        "M 100 30 Q 98 122 40 170",
        "M 102 88 Q 128 142 168 170",
    ],
    "天": [
        "M 50 48 L 150 48",
        "M 36 96 L 164 96",
        "M 100 48 Q 96 130 40 172",
        "M 102 98 Q 128 146 166 172",
    ],
    "小": [
        "M 100 34 L 100 168 L 80 152",
        "M 64 82 Q 52 118 36 142",
        "M 136 82 Q 152 116 166 142",
    ],
    "早": [
        "M 58 34 L 58 100",
        "M 58 34 L 142 34 L 142 100",
        "M 58 66 L 142 66",
        "M 58 96 L 142 96",
        "M 34 132 L 166 132",
        "M 100 96 L 100 176",
    ],
    "木": [
        "M 38 78 L 162 78",
        "M 100 28 L 100 176",
        "M 98 82 Q 70 128 36 156",
        "M 102 82 Q 130 128 166 156",
    ],
    "刀": [
        "M 44 50 L 154 50 Q 150 132 132 166 L 112 152",
        "M 94 52 Q 82 118 42 162",
    ],
    "月": [
        "M 64 36 Q 64 128 46 170",
        "M 64 36 L 140 36 L 140 170 L 122 154",
        "M 64 82 L 140 82",
        "M 64 122 L 140 122",
    ],
    "田": [
        "M 46 46 L 46 160",
        "M 46 46 L 154 46 L 154 160",
        "M 100 46 L 100 156",
        "M 46 102 L 154 102",
        "M 46 156 L 154 156",
    ],
    "山": [
        "M 100 36 L 100 154",
        "M 44 82 L 44 156 L 156 156",
        "M 156 80 L 156 164",
    ],
    "石": [
        "M 38 48 L 164 48",
        "M 86 48 Q 70 108 34 148",
        "M 70 106 L 70 166",
        "M 70 106 L 152 106 L 152 166",
        "M 70 160 L 152 160",
    ],
    "火": [
        "M 52 78 L 66 108",
        "M 150 74 L 130 104",
        "M 100 32 Q 98 122 40 170",
        "M 100 96 Q 126 142 164 170",
    ],
    "米": [
        "M 54 48 L 76 74",
        "M 146 44 L 124 74",
        "M 38 96 L 162 96",
        "M 100 28 L 100 176",
        "M 96 98 Q 68 136 38 160",
        "M 104 98 Q 132 136 164 160",
    ],
    "四": [
        "M 40 52 L 46 156",
        "M 40 52 L 160 52 L 154 156",
        "M 82 54 Q 78 104 62 128",
        "M 116 54 L 116 112 Q 116 122 138 122",
        "M 46 152 L 154 152",
    ],
    "五": [
        "M 44 46 L 156 46",
        "M 96 48 L 82 158",
        "M 54 98 L 140 98 L 132 158",
        "M 34 158 L 166 158",
    ],
    "六": [
        "M 96 36 L 106 58",
        "M 36 82 L 164 82",
        "M 78 108 Q 62 140 40 164",
        "M 122 108 Q 140 138 162 164",
    ],
    "七": [
        "M 38 102 L 160 80",
        "M 84 40 L 84 146 Q 84 164 114 164 L 156 164 L 156 144",
    ],
    "八": [
        "M 80 62 Q 66 124 36 164",
        "M 114 48 Q 132 120 168 164",
    ],
    "九": [
        "M 94 36 Q 84 122 36 166",
        "M 48 84 L 130 74 Q 124 142 130 156 Q 136 164 158 164 L 164 146",
    ],
    "羊": [
        "M 66 32 L 82 52",
        "M 134 30 L 118 52",
        "M 48 64 L 152 64",
        "M 56 100 L 144 100",
        "M 36 136 L 164 136",
        "M 100 64 L 100 176",
    ],
    "白": [
        "M 104 28 L 88 58",
        "M 56 60 L 56 166",
        "M 56 60 L 144 60 L 144 166",
        "M 56 112 L 144 112",
        "M 56 162 L 144 162",
    ],
}

COLOUR_SWATCHES = {
    "紅": "#D64541",
    "藍": "#2F6DB5",
    "黃": "#E9B949",
    "綠": "#3E8E5B",
    "黑": "#2B2724",
    "白": "#FAF8F3",
    "粉": "#E88FA6",
    "紫": "#7B5CA8",
    "灰": "#8E9399",
    "彩虹": "linear-gradient(135deg,#D64541,#E88C38,#E9B949,#3E8E5B,#2F6DB5,#7B5CA8)",
    "顏色": "linear-gradient(135deg,#D64541,#E9B949,#3E8E5B,#2F6DB5)",
}

# Helpful visual icons for Chinese tutoring & school topics (used only as clean secondary cues alongside big typography)
ZH_HINTS = {
    "玩耍": "🪁", "操場": "🛝", "幼稚園": "🏫", "老師": "👩‍🏫", "同學": "👧", "書包": "🎒",
    "太陽": "☀️", "月亮": "🌙", "星星": "⭐", "雲": "☁️", "雨": "🌧️", "風": "🍃", "樹": "🌳", "花": "🌸", "草": "🌿", "山": "⛰️", "水": "💧", "火": "🔥",
    "狗": "🐶", "貓": "🐱", "魚": "🐟", "鳥": "🐦", "兔": "🐰", "羊": "🐑", "牛": "🐮", "豬": "🐷", "馬": "🐴", "雞": "🐔", "鴨": "🦆", "大象": "🐘", "獅子": "🦁", "老虎": "🐯", "熊貓": "🐼", "猴子": "🐒", "蝴蝶": "🦋", "蜜蜂": "🐝",
    "眼睛": "👀", "耳朵": "👂", "鼻子": "👃", "嘴巴": "👄", "手": "✋", "腳": "🦶", "頭髮": "💇", "牙齒": "🦷",
    "蘋果": "🍎", "香蕉": "🍌", "橙": "🍊", "西瓜": "🍉", "士多啤梨": "🍓", "麵包": "🍞", "牛奶": "🥛", "雞蛋": "🥚", "蛋糕": "🍰", "飯": "🍚", "麵": "🍜",
    "巴士": "🚌", "的士": "🚕", "港鐵": "🚇", "飛機": "✈️", "船": "⛵", "單車": "🚲", "消防車": "🚒", "警車": "🚓",
    "醫生": "🩺", "護士": "💉", "消防員": "🚒", "警察": "👮", "廚師": "👨‍🍳", "司機": "🚌", "郵差": "✉️",
}


def audio_key(lang: str, text: str) -> str:
    norm = re.sub(r"\s+", " ", text.strip())
    h = hashlib.sha1(f"{lang}:{norm}".encode("utf-8")).hexdigest()[:12]
    return f"{lang}/{h}.mp3"


# ---------------------------------------------------------------------------
# 1. Migrate & enrich existing catalog.json
# ---------------------------------------------------------------------------
with open(RAW_CATALOG, "r", encoding="utf-8") as f:
    raw_catalog = json.load(f)

audio_entries = {}  # key -> {lang, text, voice}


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


courses = []
for c in raw_catalog:
    cid = c["id"]
    grade = c.get("grade", "K2")
    source = c.get("source", "school")
    subject = c.get("subject", "chinese")
    title = c.get("title", "")
    meta = dict(c.get("metadata") or {})
    is_writing = subject == "chinese" and "寫字" in title
    is_phonics = cid == "k2-school-phonics-fun-1"

    norm_items = []
    for it in c.get("items", []):
        w = str(it.get("word", "")).strip()
        if not w:
            continue
        item = dict(it)
        if subject == "chinese":
            item["audioKey"] = reg_audio("yue", w)
            if w in COLOUR_SWATCHES:
                item["swatch"] = COLOUR_SWATCHES[w]
            if w in ZH_HINTS and not item.get("icon"):
                item["icon"] = ZH_HINTS[w]
            if is_writing:
                if not item.get("paths") and w in STROKE_PATHS:
                    item["paths"] = STROKE_PATHS[w]
                elif w in STROKE_PATHS:
                    # Prefer clean uniform 200x200 paths
                    item["paths"] = STROKE_PATHS[w]
            # Audio for explanation/example on writing or reading items
            explain = item.get("explain") or item.get("meaning")
            if explain and len(explain) <= 60:
                item["explainAudioKey"] = reg_audio("yue", explain)
        elif subject == "english":
            item["audioKey"] = reg_audio("en", w)
            if is_phonics and item.get("photo"):
                item["photo"] = "/assets/phonics/" + os.path.basename(item["photo"])
            if item.get("meaning"):
                item["meaningAudioKey"] = reg_audio("yue", item["meaning"])
        norm_items.append(item)

    # Conversations inside English courses
    conversations = []
    for conv in meta.get("conversations", []):
        q = str(conv.get("question", "")).strip()
        if not q:
            continue
        c_obj = {
            "question": q,
            "questionAudioKey": reg_audio("en", q),
            "sample": conv.get("sample") or conv.get("answer") or "",
            "hintZh": conv.get("hint") or conv.get("promptZh") or "",
        }
        if c_obj["sample"]:
            c_obj["sampleAudioKey"] = reg_audio("en", c_obj["sample"])
        conversations.append(c_obj)

    courses.append({
        "id": cid,
        "grade": grade,
        "source": source,
        "subject": subject,
        "kind": "phonics" if is_phonics else ("writing" if is_writing else ("math" if subject == "math" else "reading")),
        "title": title,
        "week": meta.get("week"),
        "topic": meta.get("topic") or title,
        "topicEn": meta.get("topicEn"),
        "dates": meta.get("dates") or c.get("period") or "",
        "items": norm_items,
        "math": c.get("math"),
        "conversations": conversations,
    })

with open(os.path.join(OUT_DATA, "curriculum.json"), "w", encoding="utf-8") as f:
    json.dump(courses, f, ensure_ascii=False, indent=2)

# ---------------------------------------------------------------------------
# 2. Cambridge Pre A1 Starters & A1 Movers Vocabulary Memory Bank
# ---------------------------------------------------------------------------
# Curated authentic Cambridge English: Young Learners wordlists organized by child-friendly themes
CAMBRIDGE_THEMES = [
    # --- PRE A1 STARTERS ---
    {
        "id": "starters-animals",
        "level": "starters",
        "titleEn": "Animals",
        "titleZh": "動物朋友",
        "icon": "🐾",
        "words": [
            ("cat", "貓咪", "The cat is sleeping.", "🐱"),
            ("dog", "小狗", "My dog likes to run.", "🐶"),
            ("bird", "小鳥", "A blue bird can fly.", "🐦"),
            ("duck", "鴨子", "The yellow duck swims.", "🦆"),
            ("fish", "魚", "Look at the orange fish.", "🐟"),
            ("frog", "青蛙", "The green frog can jump.", "🐸"),
            ("goat", "山羊", "The goat eats grass.", "🐐"),
            ("horse", "馬", "The brown horse is fast.", "🐴"),
            ("cow", "乳牛", "The cow gives us milk.", "🐄"),
            ("sheep", "綿羊", "The white sheep is soft.", "🐑"),
            ("chicken", "小雞", "A chicken is on the farm.", "🐔"),
            ("mouse", "老鼠", "The little mouse eats cheese.", "🐭"),
            ("elephant", "大象", "The elephant has a long nose.", "🐘"),
            ("giraffe", "長頸鹿", "The giraffe is very tall.", "🦒"),
            ("hippo", "河馬", "The hippo loves water.", "🦛"),
            ("monkey", "猴子", "The monkey likes bananas.", "🐒"),
            ("tiger", "老虎", "The tiger has stripes.", "🐯"),
            ("zebra", "斑馬", "A zebra is black and white.", "🦓"),
            ("snake", "蛇", "The snake is long.", "🐍"),
            ("spider", "蜘蛛", "A small spider makes a web.", "🕷️"),
            ("crocodile", "鱷魚", "The crocodile has big teeth.", "🐊"),
            ("lizard", "蜥蜴", "A green lizard is on the rock.", "🦎"),
        ],
    },
    {
        "id": "starters-food",
        "level": "starters",
        "titleEn": "Food & Drink",
        "titleZh": "食物同飲品",
        "icon": "🍎",
        "words": [
            ("apple", "蘋果", "I eat a red apple.", "🍎"),
            ("banana", "香蕉", "This banana is sweet.", "🍌"),
            ("orange", "橙", "I like orange juice.", "🍊"),
            ("pear", "梨", "A green pear is yummy.", "🍐"),
            ("grape", "提子", "Purple grapes are small.", "🍇"),
            ("mango", "芒果", "Mango is sweet and soft.", "🥭"),
            ("watermelon", "西瓜", "Watermelon is cool in summer.", "🍉"),
            ("cake", "蛋糕", "Happy birthday! Eat some cake.", "🍰"),
            ("bread", "麵包", "I eat bread for breakfast.", "🍞"),
            ("rice", "白飯", "I have rice for dinner.", "🍚"),
            ("egg", "雞蛋", "Mum cooks an egg.", "🥚"),
            ("milk", "牛奶", "Drink your warm milk.", "🥛"),
            ("water", "水", "Please drink some water.", "💧"),
            ("juice", "果汁", "Can I have apple juice?", "🧃"),
            ("carrot", "紅蘿蔔", "Rabbits love orange carrots.", "🥕"),
            ("tomato", "番茄", "A red tomato is healthy.", "🍅"),
            ("potato", "薯仔", "Potato soup is warm.", "🥔"),
            ("ice cream", "雪糕", "I love cold ice cream.", "🍦"),
            ("chicken", "雞肉", "We eat chicken and rice.", "🍗"),
            ("sausage", "香腸", "One sausage on my plate.", "🌭"),
        ],
    },
    {
        "id": "starters-body",
        "level": "starters",
        "titleEn": "Body & Face",
        "titleZh": "身體同五官",
        "icon": "🖐️",
        "words": [
            ("head", "頭", "Nod your head.", "🙂"),
            ("hair", "頭髮", "Brush your hair.", "💇"),
            ("face", "面", "Wash your face.", "😊"),
            ("eye", "眼睛", "Open your eyes.", "👁️"),
            ("ear", "耳朵", "Listen with your ears.", "👂"),
            ("nose", "鼻子", "Touch your nose.", "👃"),
            ("mouth", "嘴巴", "Smile with your mouth.", "👄"),
            ("hand", "手", "Clap your hands.", "✋"),
            ("arm", "手臂", "Raise your arm.", "💪"),
            ("leg", "腳／腿", "Jump with your legs.", "🦵"),
            ("foot", "腳掌", "Tap your foot.", "🦶"),
            ("smile", "微笑", "Give me a big smile!", "😄"),
        ],
    },
    {
        "id": "starters-family",
        "level": "starters",
        "titleEn": "Family & Friends",
        "titleZh": "屋企人同朋友",
        "icon": "👨‍👩‍👦",
        "words": [
            ("mum", "媽媽", "I love my mum.", "👩"),
            ("dad", "爸爸", "Dad reads a book with me.", "👨"),
            ("baby", "嬰兒", "The baby is smiling.", "👶"),
            ("brother", "哥哥／弟弟", "My brother plays with me.", "👦"),
            ("sister", "姐姐／妹妹", "My sister likes drawing.", "👧"),
            ("grandma", "嫲嫲／婆婆", "Grandma cooks yummy soup.", "👵"),
            ("grandpa", "爺爺／公公", "Grandpa walks in the park.", "👴"),
            ("friend", "朋友", "You are my good friend.", "🤝"),
            ("boy", "男仔", "The boy has a blue cap.", "👦"),
            ("girl", "女仔", "The girl is reading.", "👧"),
            ("teacher", "老師", "Good morning, teacher!", "👩‍🏫"),
            ("family", "家庭", "I have a happy family.", "🏠"),
        ],
    },
    {
        "id": "starters-home",
        "level": "starters",
        "titleEn": "The Home",
        "titleZh": "屋企物品",
        "icon": "🏡",
        "words": [
            ("bed", "床", "Time to go to bed.", "🛏️"),
            ("chair", "櫈", "Sit on the wooden chair.", "🪑"),
            ("table", "枱", "Put the cup on the table.", "🪵"),
            ("sofa", "梳化", "We sit on the sofa.", "🛋️"),
            ("lamp", "枱燈", "Turn on the lamp.", "💡"),
            ("clock", "時鐘", "Look at the wall clock.", "🕒"),
            ("door", "門", "Open the door please.", "🚪"),
            ("window", "窗", "Look out of the window.", "🪟"),
            ("mirror", "鏡", "I see myself in the mirror.", "🪞"),
            ("bath", "浴缸", "Take a warm bath.", "🛁"),
            ("kitchen", "廚房", "Mum is in the kitchen.", "🍳"),
            ("garden", "花園", "Flowers grow in the garden.", "🌻"),
            ("bedroom", "睡房", "My bed is in the bedroom.", "🛏️"),
            ("house", "屋", "This is my sweet house.", "🏠"),
        ],
    },
    {
        "id": "starters-school",
        "level": "starters",
        "titleEn": "School & Toys",
        "titleZh": "學校同玩具",
        "icon": "🎒",
        "words": [
            ("book", "書本", "Open your picture book.", "📖"),
            ("bag", "書包", "Pack your school bag.", "🎒"),
            ("pen", "原子筆", "This is a blue pen.", "🖊️"),
            ("pencil", "鉛筆", "Draw with a pencil.", "✏️"),
            ("ruler", "間尺", "Use a ruler to draw a line.", "📏"),
            ("rubber", "擦膠", "Clean it with a rubber.", "🧽"),
            ("desk", "書枱", "Keep your desk tidy.", "🪑"),
            ("board", "黑板", "Look at the classroom board.", "📋"),
            ("ball", "波", "Kick the red ball!", "⚽"),
            ("doll", "公仔", "She hugs her doll.", "🪆"),
            ("kite", "風箏", "Fly a kite in the wind.", "🪁"),
            ("robot", "機械人", "My robot can walk.", "🤖"),
            ("teddy", "泰迪熊", "Teddy sits on my bed.", "🧸"),
            ("balloon", "氣球", "A red balloon goes up.", "🎈"),
            ("train", "火車", "The toy train goes choo-choo.", "🚂"),
            ("truck", "貨車", "The big truck carries blocks.", "🚚"),
        ],
    },
    {
        "id": "starters-clothes",
        "level": "starters",
        "titleEn": "Clothes",
        "titleZh": "衫褲鞋襪",
        "icon": "👕",
        "words": [
            ("hat", "帽", "Wear your sun hat.", "👒"),
            ("cap", "鴨舌帽", "He wears a red cap.", "🧢"),
            ("shirt", "恤衫", "Put on a clean shirt.", "👔"),
            ("dress", "連身裙", "Her dress is yellow.", "👗"),
            ("jacket", "外套", "Wear your jacket, it is cool.", "🧥"),
            ("jeans", "牛仔褲", "Blue jeans are strong.", "👖"),
            ("shorts", "短褲", "Wear shorts in summer.", "🩳"),
            ("skirt", "半身裙", "A pretty pink skirt.", "🩰"),
            ("sock", "襪", "Put on two warm socks.", "🧦"),
            ("shoe", "鞋", "Tie your shoes carefully.", "👟"),
            ("glasses", "眼鏡", "Grandpa wears glasses.", "👓"),
            ("watch", "手錶", "Check the time on your watch.", "⌚"),
        ],
    },
    {
        "id": "starters-transport",
        "level": "starters",
        "titleEn": "Transport & Places",
        "titleZh": "交通同地方",
        "icon": "🚌",
        "words": [
            ("bus", "巴士", "We take the bus to school.", "🚌"),
            ("car", "私家車", "Dad drives the blue car.", "🚗"),
            ("bike", "單車", "I can ride a bike.", "🚲"),
            ("boat", "小船", "The boat sails on the sea.", "⛵"),
            ("ship", "大輪船", "A huge ship is in the harbour.", "🚢"),
            ("plane", "飛機", "The plane flies in the sky.", "✈️"),
            ("park", "公園", "Let's play in the park.", "🌳"),
            ("zoo", "動物園", "We see giraffes at the zoo.", "🦁"),
            ("shop", "商店", "Buy apples at the fruit shop.", "🏪"),
            ("beach", "沙灘", "Build a sandcastle at the beach.", "🏖️"),
            ("street", "街道", "Look both ways on the street.", "🛣️"),
            ("playground", "遊樂場", "I love the slide at the playground.", "🛝"),
        ],
    },
    {
        "id": "starters-actions",
        "level": "starters",
        "titleEn": "Everyday Actions",
        "titleZh": "日常動作",
        "icon": "🏃",
        "words": [
            ("run", "跑", "I can run very fast.", "🏃"),
            ("jump", "跳", "Jump like a frog!", "🦘"),
            ("swim", "游水", "Fish swim in the water.", "🏊"),
            ("sing", "唱歌", "Let's sing a happy song.", "🎤"),
            ("draw", "畫畫", "I draw a green tree.", "🎨"),
            ("read", "閱讀", "Read a story before sleep.", "📖"),
            ("write", "寫字", "Write your name neatly.", "✍️"),
            ("eat", "食嘢", "Eat your vegetables.", "🍽️"),
            ("drink", "飲嘢", "Drink water after playing.", "🥤"),
            ("sleep", "瞓覺", "Good night, go to sleep.", "😴"),
            ("listen", "聆聽", "Listen carefully to the teacher.", "👂"),
            ("clap", "拍手", "Clap your hands for yourself!", "👏"),
        ],
    },
    # --- A1 MOVERS ---
    {
        "id": "movers-animals",
        "level": "movers",
        "titleEn": "Wild & Sea Animals",
        "titleZh": "野生同海洋動物",
        "icon": "🐬",
        "words": [
            ("dolphin", "海豚", "The dolphin jumps out of the sea.", "🐬"),
            ("whale", "鯨魚", "A blue whale is enormous.", "🐋"),
            ("shark", "鯊魚", "The shark swims very fast.", "🦈"),
            ("penguin", "企鵝", "Penguins live in cold places.", "🐧"),
            ("panda", "熊貓", "The panda eats green bamboo.", "🐼"),
            ("kangaroo", "袋鼠", "A kangaroo has a pouch.", "🦘"),
            ("lion", "獅子", "The lion is the king of animals.", "🦁"),
            ("parrot", "鸚鵡", "The colourful parrot can talk.", "🦜"),
            ("rabbit", "兔子", "The rabbit has long ears.", "🐰"),
            ("puppy", "小狗仔", "The little puppy is playful.", "🐶"),
            ("kitten", "小貓咪", "The tiny kitten drinks milk.", "🐱"),
            ("snail", "蝸牛", "The snail moves slowly.", "🐌"),
            ("bat", "蝙蝠", "Bats fly at night.", "🦇"),
            ("fly", "蒼蠅", "A tiny fly buzzes around.", "🪰"),
        ],
    },
    {
        "id": "movers-weather",
        "level": "movers",
        "titleEn": "Weather & Nature",
        "titleZh": "天氣同大自然",
        "icon": "🌈",
        "words": [
            ("sunny", "晴朗", "It is sunny today.", "☀️"),
            ("cloudy", "多雲", "The sky is cloudy.", "☁️"),
            ("rainy", "落雨", "Bring an umbrella on a rainy day.", "🌧️"),
            ("windy", "大風", "It is windy, let's fly a kite!", "💨"),
            ("snow", "雪", "White snow falls in winter.", "❄️"),
            ("rainbow", "彩虹", "Look at the pretty rainbow!", "🌈"),
            ("cloud", "雲朵", "A soft white cloud floats by.", "☁️"),
            ("mountain", "高山", "We climb up the mountain.", "⛰️"),
            ("river", "河流", "The river flows to the sea.", "🏞️"),
            ("forest", "森林", "Many trees grow in the forest.", "🌲"),
            ("island", "島嶼", "Hong Kong has many islands.", "🏝️"),
            ("leaf", "樹葉", "An autumn leaf falls down.", "🍂"),
            ("moon", "月亮", "The bright moon shines at night.", "🌙"),
            ("star", "星星", "Count the stars in the sky.", "⭐"),
        ],
    },
    {
        "id": "movers-town",
        "level": "movers",
        "titleEn": "Around the Town",
        "titleZh": "社區地方",
        "icon": "🏛️",
        "words": [
            ("library", "圖書館", "Be quiet in the library.", "📚"),
            ("hospital", "醫院", "Doctors work in a hospital.", "🏥"),
            ("cinema", "戲院", "We watch a cartoon at the cinema.", "🎬"),
            ("supermarket", "超級市場", "We buy fruit at the supermarket.", "🛒"),
            ("cafe", "咖啡店", "Mum drinks tea at the cafe.", "☕"),
            ("station", "車站", "Wait at the train station.", "🚉"),
            ("market", "街市", "Fresh fish is at the market.", "🧺"),
            ("farm", "農場", "Cows and sheep live on a farm.", "🚜"),
            ("circus", "馬戲團", "The clown is funny at the circus.", "🎪"),
            ("swimming pool", "泳池", "I swim in the swimming pool.", "🏊"),
            ("bus stop", "巴士站", "Line up at the bus stop.", "🚏"),
            ("square", "廣場", "People meet in the town square.", "🏛️"),
        ],
    },
    {
        "id": "movers-food",
        "level": "movers",
        "titleEn": "Meals & Snacks",
        "titleZh": "餐飲同小食",
        "icon": "🥗",
        "words": [
            ("cheese", "芝士", "Yellow cheese tastes nice.", "🧀"),
            ("salad", "沙律", "Fresh green salad is healthy.", "🥗"),
            ("soup", "湯", "Hot soup warms my tummy.", "🍲"),
            ("pasta", "意粉", "I like tomato pasta.", "🍝"),
            ("sandwich", "三文治", "Make an egg sandwich.", "🥪"),
            ("noodles", "麵條", "I eat noodles with chopsticks.", "🍜"),
            ("pancake", "班戟", "Sweet pancake for breakfast.", "🥞"),
            ("tea", "茶", "Grandpa drinks hot tea.", "🍵"),
            ("coffee", "咖啡", "Dad drinks morning coffee.", "☕"),
            ("milkshake", "奶昔", "A strawberry milkshake is yummy.", "🥤"),
            ("bottle", "水樽", "Bring your water bottle.", "🍼"),
            ("bowl", "碗", "A bowl of warm rice.", "🥣"),
            ("plate", "碟", "Put the apple on the plate.", "🍽️"),
            ("cup", "杯", "A small cup of warm milk.", "☕"),
        ],
    },
    {
        "id": "movers-health",
        "level": "movers",
        "titleEn": "Health & Feelings",
        "titleZh": "健康同感受",
        "icon": "💚",
        "words": [
            ("happy", "開心", "I feel happy today!", "😊"),
            ("tired", "攰", "I am tired after running.", "🥱"),
            ("hungry", "肚餓", "I am hungry for lunch.", "😋"),
            ("thirsty", "口渴", "I am thirsty, I need water.", "💧"),
            ("cold", "凍", "Wear a scarf when it is cold.", "🥶"),
            ("hot", "熱", "Summer is very hot.", "🥵"),
            ("brave", "勇敢", "Be brave at your interview!", "🦁"),
            ("clever", "聰明", "You are a clever boy!", "🌟"),
            ("kind", "友善", "Be kind to your friends.", "💛"),
            ("careful", "小心", "Be careful on the stairs.", "👀"),
            ("tooth", "牙齒", "Brush every tooth cleanly.", "🦷"),
            ("doctor", "醫生", "The kind doctor helps us.", "🩺"),
            ("nurse", "護士", "The nurse gives a sticker.", "🩹"),
            ("cough", "咳嗽", "Cover your mouth when you cough.", "😷"),
        ],
    },
    {
        "id": "movers-world",
        "level": "movers",
        "titleEn": "Everyday & Hobbies",
        "titleZh": "興趣同日常",
        "icon": "🎨",
        "words": [
            ("homework", "功課", "Finish homework step by step.", "📝"),
            ("comic", "漫畫書", "Read a funny comic book.", "📖"),
            ("movie", "電影", "Watch a movie with family.", "🎬"),
            ("music", "音樂", "Listen to soft music.", "🎵"),
            ("present", "禮物", "Open your birthday present!", "🎁"),
            ("party", "派對", "Friends come to the party.", "🎉"),
            ("picnic", "野餐", "Have a picnic on the grass.", "🧺"),
            ("holiday", "假期", "We travel during the holiday.", "🧳"),
            ("umbrella", "雨傘", "Hold your umbrella in the rain.", "☂️"),
            ("toothbrush", "牙刷", "Use your toothbrush every night.", "🪥"),
            ("towel", "毛巾", "Dry your hands with a towel.", "🧻"),
            ("blanket", "毛氈", "A soft blanket keeps me warm.", "🛏️"),
            ("climb", "攀爬", "Monkeys climb up high trees.", "🧗"),
            ("dance", "跳舞", "Dance to the happy rhythm!", "💃"),
        ],
    },
]

cambridge_decks = []
for theme in CAMBRIDGE_THEMES:
    items = []
    for word, zh, ex, icon in theme["words"]:
        clean_letters = re.sub(r"[^a-z]", "", word.lower())
        items.append({
            "id": f"{theme['id']}-{clean_letters}",
            "word": word,
            "meaningZh": zh,
            "exampleEn": ex,
            "icon": icon,
            "level": theme["level"],
            "spellable": (" " not in word) and (3 <= len(word) <= 7),
            "audioKey": reg_audio("en", word),
            "exampleAudioKey": reg_audio("en", ex),
            "zhAudioKey": reg_audio("yue", zh),
        })
    cambridge_decks.append({
        "id": theme["id"],
        "level": theme["level"],
        "titleEn": theme["titleEn"],
        "titleZh": theme["titleZh"],
        "icon": theme["icon"],
        "items": items,
    })

P1_ENGLISH_SPEAKING = [
    {
        "id": "p1-en-1",
        "topicZh": "自我介紹",
        "icon": "👋",
        "questionEn": "Hello! What is your name and how old are you?",
        "sampleEn": "Hello! My name is... I am five years old.",
        "tipZh": "望住老師微笑，大聲清晰講自己名同年齡。",
    },
    {
        "id": "p1-en-2",
        "topicZh": "屋企人",
        "icon": "👨‍👩‍👦",
        "questionEn": "Who lives with you at home?",
        "sampleEn": "I live with my dad, my mum, and my family.",
        "tipZh": "可以數下屋企有邊幾個成員，講一講一齊做咩。",
    },
    {
        "id": "p1-en-3",
        "topicZh": "最鍾意嘅動物",
        "icon": "🐘",
        "questionEn": "What is your favourite animal? Why do you like it?",
        "sampleEn": "I like dogs because they are cute and friendly.",
        "tipZh": "先講動物名，再加一句簡單原因（cute / fast / big）。",
    },
    {
        "id": "p1-en-4",
        "topicZh": "書包入面有咩",
        "icon": "🎒",
        "questionEn": "What do you have in your school bag?",
        "sampleEn": "I have a water bottle, a book, and a pencil case.",
        "tipZh": "用 I have... 講兩至三樣文具或書包物品。",
    },
    {
        "id": "p1-en-5",
        "topicZh": "最鍾意食咩",
        "icon": "🍎",
        "questionEn": "What fruit or food do you like to eat?",
        "sampleEn": "I like eating apples and noodles. They are yummy!",
        "tipZh": "講出 1–2 種生果或健康食物，加一句 It is yummy。",
    },
    {
        "id": "p1-en-6",
        "topicZh": "公園玩樂",
        "icon": "🛝",
        "questionEn": "What do you like to do in the park?",
        "sampleEn": "I like to run, play on the slide, and ride my bike.",
        "tipZh": "用 I like to... 講兩個動作，表現開朗有活力。",
    },
    {
        "id": "p1-en-7",
        "topicZh": "天氣同著衫",
        "icon": "☀️",
        "questionEn": "What is the weather like today? What are you wearing?",
        "sampleEn": "It is sunny today. I am wearing a shirt and shorts.",
        "tipZh": "先望窗外講天氣（sunny / cloudy / rainy），再講自己件衫。",
    },
    {
        "id": "p1-en-8",
        "topicZh": "點樣幫屋企人",
        "icon": "💛",
        "questionEn": "How do you help your mum and dad at home?",
        "sampleEn": "I tidy up my toys and put away my shoes.",
        "tipZh": "升小一面試必問！講執玩具（tidy up my toys）最加分。",
    },
    {
        "id": "p1-en-9",
        "topicZh": "興趣同周末",
        "icon": "🎨",
        "questionEn": "What do you like to do on Sunday?",
        "sampleEn": "On Sunday, I like to read books and draw pictures with my family.",
        "tipZh": "講下周末同屋企人一齊做嘅開心活動。",
    },
    {
        "id": "p1-en-10",
        "topicZh": "學校生活",
        "icon": "🏫",
        "questionEn": "Do you like going to school? What do you do at school?",
        "sampleEn": "Yes! I like singing songs and playing with my friends.",
        "tipZh": "先答 Yes! 再講一樣學校最鍾意嘅活動。",
    },
]

for sp in P1_ENGLISH_SPEAKING:
    sp["questionAudioKey"] = reg_audio("en", sp["questionEn"])
    sp["sampleAudioKey"] = reg_audio("en", sp["sampleEn"])
    sp["tipAudioKey"] = reg_audio("yue", sp["tipZh"])

with open(os.path.join(OUT_DATA, "cambridge.json"), "w", encoding="utf-8") as f:
    json.dump({"decks": cambridge_decks, "p1Speaking": P1_ENGLISH_SPEAKING}, f, ensure_ascii=False, indent=2)

# ---------------------------------------------------------------------------
# 3. Hong Kong P1 Interview High-Frequency Chinese Recognition Pack
# ---------------------------------------------------------------------------
P1_ZH_DECKS = [
    {
        "id": "p1-zh-manners",
        "title": "升小一・禮貌與品格",
        "subtitle": "面試常考好習慣字詞",
        "icon": "💛",
        "items": [
            ("早晨", "朝早見面講早晨，係有禮貌嘅表現。", "☀️"),
            ("謝謝", "收到人哋幫忙或者禮物要講謝謝。", "🙏"),
            ("對不起", "唔小心撞到人要講對不起。", "🤝"),
            ("分享", "同同學一齊分享玩具最開心。", "🎁"),
            ("排隊", "搭車同玩滑梯都要乖乖排隊。", "👣"),
            ("安靜", "喺圖書館睇書要保持安靜。", "🤫"),
            ("專心", "聽老師講故事要專心望住老師。", "👀"),
            ("幫忙", "我會主動幫忙收拾玩具。", "🧹"),
            ("整齊", "將書本同鞋擺得整整齊齊。", "📚"),
            ("勇敢", "面試嗰陣要勇敢大聲回答。", "🦁"),
        ],
    },
    {
        "id": "p1-zh-school",
        "title": "升小一・小學生活",
        "subtitle": "校園日常必認生字",
        "icon": "🏫",
        "items": [
            ("小學", "好快我就會升上小學讀一年級。", "🏫"),
            ("課室", "同學坐喺課室入面一齊上堂。", "🪑"),
            ("黑板", "老師喺黑板上面寫字。", "📋"),
            ("故事書", "我最鍾意睇圖畫故事書。", "📖"),
            ("圖書館", "圖書館有好多唔同嘅書。", "📚"),
            ("功課", "放學返屋企會先做功課。", "✏️"),
            ("小息", "小息時間可以飲水同去洗手間。", "🔔"),
            ("朋友", "我鍾意同好朋友一齊玩遊戲。", "🤝"),
            ("寫字", "揸穩鉛筆一筆一筆寫字。", "✍️"),
            ("回答", "舉手之後再清晰回答問題。", "🙋"),
        ],
    },
    {
        "id": "p1-zh-nature",
        "title": "升小一・四季與自然",
        "subtitle": "睇圖講故事必用詞彙",
        "icon": "🌿",
        "items": [
            ("春天", "春天百花開，天氣暖笠笠。", "🌸"),
            ("夏天", "夏天好熱，可以去游水食西瓜。", "🍉"),
            ("秋天", "秋天涼爽，樹葉會變黃飄落。", "🍂"),
            ("冬天", "冬天凍冰冰，要著厚外套。", "🧥"),
            ("彩虹", "落完雨出太陽，天空會出現彩虹。", "🌈"),
            ("蝴蝶", "靚靚嘅蝴蝶喺花叢飛嚟飛去。", "🦋"),
            ("森林", "森林入面有好多高大嘅樹木。", "🌲"),
            ("海洋", "海洋入面住咗鯨魚同小魚。", "🌊"),
            ("下雨", "下雨出街記得帶雨傘。", "☔"),
            ("溫暖", "太陽照落嚟感覺好溫暖。", "☀️"),
        ],
    },
    {
        "id": "p1-zh-feelings",
        "title": "升小一・情緒與動作",
        "subtitle": "描述圖畫人物必識詞",
        "icon": "😊",
        "items": [
            ("開心", "同屋企人去公園我覺得好開心。", "😄"),
            ("傷心", "跌倒痛痛或者唔見玩具會傷心。", "😢"),
            ("生氣", "生氣嗰陣深呼吸三次慢慢冷靜。", "😠"),
            ("害怕", "唔好害怕，爸爸媽媽陪住你。", "🤗"),
            ("微笑", "見面保持微笑會令人好舒服。", "😊"),
            ("跑步", "喺操場跑步身體會更健康。", "🏃"),
            ("游泳", "夏天去泳池學游泳。", "🏊"),
            ("畫畫", "我用顏色筆畫畫送俾媽媽。", "🎨"),
            ("唱歌", "大家拍住手一齊唱歌。", "🎵"),
            ("收拾", "玩完積木要自己收拾好。", "🧺"),
        ],
    },
    {
        "id": "p1-zh-daily",
        "title": "升小一・生活常識",
        "subtitle": "時間、方向與安全詞",
        "icon": "🚦",
        "items": [
            ("早晨", "早晨起身刷牙洗面。", "🌅"),
            ("晚上", "晚上早啲瞓覺先會長高。", "🌙"),
            ("過馬路", "過馬路要睇清楚紅綠燈。", "🚦"),
            ("安全", "行樓梯扶住扶手最安全。", "🛡️"),
            ("健康", "多食蔬菜水果身體更健康。", "🥦"),
            ("醫院", "唔舒服要去醫院或者睇醫生。", "🏥"),
            ("超市", "同媽媽去超市買新鮮生果。", "🛒"),
            ("公園", "週末一家人去公園散步。", "🌳"),
            ("左邊", "伸出左手，呢面係左邊。", "⬅️"),
            ("右邊", "伸出右手，呢面係右邊。", "➡️"),
        ],
    },
]

p1_zh_out = []
for dk in P1_ZH_DECKS:
    its = []
    for word, explain, icon in dk["items"]:
        its.append({
            "word": word,
            "explain": explain,
            "icon": icon,
            "audioKey": reg_audio("yue", word),
            "explainAudioKey": reg_audio("yue", explain),
        })
    p1_zh_out.append({
        "id": dk["id"],
        "title": dk["title"],
        "subtitle": dk["subtitle"],
        "icon": dk["icon"],
        "items": its,
    })

with open(os.path.join(OUT_DATA, "p1Chinese.json"), "w", encoding="utf-8") as f:
    json.dump(p1_zh_out, f, ensure_ascii=False, indent=2)

# ---------------------------------------------------------------------------
# 4. System / Teacher Voice Prompts (Warm Hong Kong Cantonese + British English)
# ---------------------------------------------------------------------------
SYSTEM_PROMPTS = {
    "praise_1": ("yue", "好叻呀！答啱喇！"),
    "praise_2": ("yue", "真係好專心，做得好好！"),
    "praise_3": ("yue", "犀利呀！又滑過一粒木珠喇！"),
    "praise_4": ("yue", "完全正確，好棒呀！"),
    "retry_1": ("yue", "唔緊要，我哋再聽多次試下啦！"),
    "retry_2": ("yue", "差少少咋，再睇清楚試多次呀！"),
    "round_done": ("yue", "好叻呀！完成咗呢個回合，拎到一粒木籽印仔喇！"),
    "breathe": ("yue", "做得好專心！不如跟住個圈深呼吸，飲啖水休息下先啦。"),
    "write_guide": ("yue", "跟住發光嘅筆順，一筆一筆慢慢劃過去啦！"),
    "write_done": ("yue", "寫得真係靚！呢個字完成喇！"),
    "math_count": ("yue", "用手指逐個點住數，睇下總共有幾多個呀？"),
    "math_heavy": ("yue", "睇下個天平，直接拍落比較重嗰邊個秤盤啦！"),
    "math_light": ("yue", "睇下個天平，直接拍落比較輕嗰邊個秤盤啦！"),
    "math_big": ("yue", "直接拍落比較大嗰一個啦！"),
    "math_small": ("yue", "直接拍落比較細嗰一個啦！"),
    "math_long": ("yue", "直接拍落比較長嗰一條啦！"),
    "math_short": ("yue", "直接拍落比較短嗰一條啦！"),
    "math_tall": ("yue", "直接拍落比較高嗰一個啦！"),
    "math_more": ("yue", "邊一邊比較多呢？直接拍落去啦！"),
    "math_less": ("yue", "邊一邊比較少呢？直接拍落去啦！"),
    "math_bond": ("yue", "將實物放入兩個木籃，睇下點樣合成目標數字啦！"),
    "math_seq": ("yue", "按次序逐粒點按木塊連起嚟啦！"),
    "en_praise_1": ("en", "Well done! That is right!"),
    "en_praise_2": ("en", "Great job! You remembered it!"),
    "en_retry": ("en", "Good try! Let's listen again."),
    "en_listen_first": ("yue", "先撳喇叭聽一聽讀音先呀！"),
}

# Cantonese counting numbers 1-30 for tactile tap-to-count maths
CANTONESE_NUMS = [
    "", "一", "二", "三", "四", "五", "六", "七", "八", "九", "十",
    "十一", "十二", "十三", "十四", "十五", "十六", "十七", "十八", "十九", "二十",
    "二十一", "二十二", "二十三", "二十四", "二十五", "二十六", "二十七", "二十八", "二十九", "三十",
]
system_audio_map = {}
for name, (lang, text) in SYSTEM_PROMPTS.items():
    system_audio_map[name] = reg_audio(lang, text)
for n in range(1, 31):
    system_audio_map[f"num_{n}"] = reg_audio("yue", CANTONESE_NUMS[n])

# Single phonics letters a-z
for ch in "abcdefghijklmnopqrstuvwxyz":
    system_audio_map[f"letter_{ch}"] = reg_audio("en", ch)

with open(os.path.join(OUT_DATA, "systemAudio.json"), "w", encoding="utf-8") as f:
    json.dump(system_audio_map, f, ensure_ascii=False, indent=2)

# Save full audio synthesis manifest
manifest = list(audio_entries.values())
with open(os.path.join(ROOT, "scripts/audio_manifest.json"), "w", encoding="utf-8") as f:
    json.dump(manifest, f, ensure_ascii=False, indent=2)

print(f"Built curriculum.json ({len(courses)} courses)")
print(f"Built cambridge.json ({len(cambridge_decks)} themes, {sum(len(d['items']) for d in cambridge_decks)} words, {len(P1_ENGLISH_SPEAKING)} P1 speaking prompts)")
print(f"Built p1Chinese.json ({len(p1_zh_out)} decks, {sum(len(d['items']) for d in p1_zh_out)} words)")
print(f"Total unique Neural MP3s to synthesize: {len(manifest)} (yue={sum(1 for m in manifest if m['lang']=='yue')}, en={sum(1 for m in manifest if m['lang']=='en')})")
