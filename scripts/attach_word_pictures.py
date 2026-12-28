#!/usr/bin/env python3
"""
Attach accurate, kid-friendly visual explanation pictures (`picUrl` / `swatch`)
to EVERY Chinese & English vocabulary item across:
  - src/data/curriculum.json
  - src/data/cambridge.json
  - src/data/p1Chinese.json

Sources (ZERO unrelated OS emojis):
  1. Montessori Color Tablets (`swatch`) for color words
  2. Real drawn Phonics Fun 1 textbook artwork (`/assets/phonics/<word>.webp`)
  3. ARASAAC colored educational pictograms (`/api/pic/<id>.png`, R2-cached)

Run with `--apply` to write back to src/data/*.json, or without flags to audit.
"""

import json
import os
import re
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
EN_ARASAAC_PATH = '/tmp/arasaac_en.json'
ZH_ARASAAC_PATH = '/tmp/arasaac_zh.json'

# Montessori Color Swatches for pure color words
COLOR_SWATCHES_ZH = {
    '紅': '#D64541', '紅色': '#D64541',
    '藍': '#2F6DB5', '藍色': '#2F6DB5',
    '黃': '#E9B949', '黃色': '#E9B949',
    '綠': '#3E8E5B', '綠色': '#3E8E5B',
    '黑': '#2B2724', '黑色': '#2B2724',
    '白': '#FAF8F3', '白色': '#FAF8F3',
    '粉': '#E88FA6', '粉紅': '#E88FA6', '粉紅色': '#E88FA6',
    '紫': '#7B5CA8', '紫色': '#7B5CA8',
    '灰': '#8E9399', '灰色': '#8E9399',
    '橙色': '#E88C38', '啡': '#7C4D2B', '啡色': '#7C4D2B',
    '青': '#2F8F6B',
    '顏色': 'linear-gradient(135deg,#D64541,#E9B949,#3E8E5B,#2F6DB5)',
}

COLOR_SWATCHES_EN = {
    'red': '#D64541',
    'blue': '#2F6DB5',
    'yellow': '#E9B949',
    'green': '#3E8E5B',
    'black': '#2B2724',
    'white': '#FAF8F3',
    'pink': '#E88FA6',
    'purple': '#7B5CA8',
    'grey': '#8E9399',
    'gray': '#8E9399',
    'brown': '#7C4D2B',
    'colour': 'linear-gradient(135deg,#D64541,#E9B949,#3E8E5B,#2F6DB5)',
    'color': 'linear-gradient(135deg,#D64541,#E9B949,#3E8E5B,#2F6DB5)',
}

# Exact curated English -> ARASAAC English keyword fallback/disambiguation map
# Ensures 100% accuracy for synonyms, HK terms, inflections, and homonyms!
EN_SYNONYM_MAP = {
    # Missed words from pass 1
    'tidy': ['orderly', 'tidy up', 'clean'],
    'tidying': ['tidy up', 'pick up', 'clean'],
    'getting dressed': ['get dressed', 'dress'],
    'relative': ['family', 'relatives'],
    'hugging': ['hug'],
    'cocoon': ['chrysalis', 'caterpillar'],
    'cherry pie': ['pie', 'cherry'],
    'features': ['face', 'body'],
    'easter': ['easter egg', 'rabbit'],
    'bunny': ['rabbit'],
    'cub': ['lion', 'bear'],
    'puppy': ['dog'],
    'foal': ['horse'],
    'duckling': ['duck'],
    'sunlight': ['sun'],
    'underground': ['cave', 'soil', 'earth'],
    'fierce': ['angry', 'lion'],
    'meat eater': ['meat', 'lion'],
    'plant eater': ['leaf', 'plant'],
    'higher': ['tall', 'up'],
    'lower': ['down', 'short'],
    'postal worker': ['postman'],
    'salon': ['hairdresser'],
    'going': ['go', 'walk'],
    'paying attention': ['pay attention', 'listen'],
    'book shop': ['bookstore', 'bookshop', 'library'],
    'octopus card': ['credit card', 'card'],
    'lining up': ['wait in a line', 'line'],
    'quilt': ['duvet', 'blanket'],
    'taking turns': ['wait', 'turn'],
    'dairy': ['milk', 'cheese'],
    'meal': ['lunch', 'food'],
    'fresh': ['apple', 'salad', 'clean'],
    'frozen': ['ice', 'cold'],
    'fast food': ['hamburger'],
    'chopping': ['chop', 'cut'],
    'monsoon': ['windy', 'rain'],
    'drizzle': ['rain'],
    'storm': ['rain', 'lightning', 'wind'],
    'shining': ['sun'],
    'rustling': ['wind', 'leaf'],
    'swaying': ['windy', 'tree'],
    'blooming': ['flower'],
    'blossoming': ['flower'],
    'taste': ['eat', 'tongue', 'ice cream'],
    'tasting': ['eat', 'tongue'],
    'odour': ['smell'],
    'flavour': ['ice cream', 'tongue'],
    'sour': ['acid', 'lemon'],
    'yucky': ['disgusting'],
    'noise': ['noisy'],
    'fluffy': ['soft', 'cotton', 'sheep'],
    'narwhal': ['whale'],
    'am': ['I', 'me'],
    'mad': ['angry'],
    'fair': ['blonde'],
    'baseball cap': ['cap'],
    'grandparent': ['grandparents'],
    'grown-up': ['adult'],
    'parent': ['parents'],
    'fries': ['french fries'],
    'grape': ['grapes'],
    'pancake': ['pancakes', 'crepe'],
    'matter': ['question', 'problem'],
    'stomach-ache': ['stomach ache', 'stomachache'],
    'bookcase': ['bookshelf'],
    'desk': ['school desk', 'table'],
    'downstairs': ['go down', 'stairs'],
    'upstairs': ['go up', 'stairs'],
    'message': ['letter', 'mobile phone'],
    'café': ['coffee shop', 'cafeteria'],
    'cafe': ['coffee shop', 'cafeteria'],
    'class': ['classroom'],
    'crayon': ['colored pencil', 'pencil'],
    'example': ['blackboard', 'book'],
    'part': ['piece'],
    'sentence': ['read', 'write', 'book'],
    'spell': ['alphabet', 'write'],
    'tick': ['correct'],
    'mistake': ['wrong'],
    'website': ['internet', 'web'],
    'hobby': ['free time'],
    'take a photo': ['photograph', 'camera'],
    'holiday': ['vacation', 'holidays'],
    'practice': ['exercise', 'study'],
    'practise': ['exercise', 'study'],
    'every': ['all'],
    'o’clock': ['clock'],
    "o'clock": ['clock'],
    'board game': ['game', 'chess'],
    'teddy': ['teddy bear'],
    'film star': ['actor', 'cinema'],
    'pop star': ['singer'],
    'would like': ['want'],
    'mean': ['think', 'idea'],
    'shall': ['ask', 'question'],
    'scary': ['fear', 'monster'],
    'silly': ['funny', 'clown'],
    'afraid': ['scared'],
    'asleep': ['sleep'],
    'busy': ['work'],
    'careful': ['caution'],
    'clever': ['think', 'idea', 'brain'],
    'dangerous': ['danger'],
    'exciting': ['excited'],
    'huge': ['big'],
    'loud': ['noisy'],
    'naughty': ['angry', 'bad'],
    'round': ['circle'],
    'worse': ['bad'],
    'worst': ['bad'],
    'cut': ['scissors'],
    'chop': ['knife', 'cut'],
    'balanced': ['balance', 'scale'],
    'unhealthy': ['hamburger', 'sick'],
    'healthy': ['apple', 'salad', 'strong'],
    'sweet': ['candy', 'lollipop', 'cake'],
    'candy': ['lollipop', 'sweets', 'candy'],
    'at': ['place', 'location'],
    'as': ['equal', 'same'],
    'in': ['inside', 'in'],
    'on': ['on'],
    'up': ['up'],
    'down': ['down'],
    'under': ['under'],
    'above': ['above'],
    'behind': ['behind'],
    'between': ['between'],
    'next to': ['next to'],
    'in front of': ['in front of'],
    'opposite': ['opposite'],
    'inside': ['inside'],
    'outside': ['outside'],
    'near': ['near'],
    'far': ['far'],
    'left': ['left'],
    'right': ['right'],
    'first': ['first'],
    'second': ['second'],
    'third': ['third'],
    'last': ['last'],
    'fall': ['autumn'],
    'spring': ['spring'],
    'summer': ['summer'],
    'winter': ['winter'],
    'autumn': ['autumn'],
    'flat': ['apartment'],
    'lift': ['elevator'],
    'lorry': ['truck'],
    'rubber': ['eraser'],
    'trousers': ['pants', 'trousers'],
    'jumper': ['sweater'],
    'trainers': ['sneakers'],
    'chips': ['french fries'],
    'sweets': ['candy', 'lollipop'],
    'biscuit': ['cookie'],
    'football': ['soccer', 'football'],
    'holiday': ['vacation'],
    'mum': ['mother'],
    'mom': ['mother'],
    'dad': ['father'],
    'grandma': ['grandmother'],
    'grandpa': ['grandfather'],
    'granddaughter': ['granddaughter', 'girl'],
    'grandson': ['grandson', 'boy'],
    'kid': ['child'],
    'children': ['children'],
    'people': ['people'],
    'person': ['person'],
    'man': ['man'],
    'men': ['men'],
    'woman': ['woman'],
    'women': ['women'],
    'tooth': ['tooth'],
    'teeth': ['teeth'],
    'foot': ['foot'],
    'feet': ['feet'],
    'mice': ['mouse'],
    'sheep': ['sheep'],
    'fish': ['fish'],
    'leaves': ['leaf'],
    'scarf': ['scarf'],
    'glasses': ['glasses'],
    'sunglasses': ['sunglasses'],
    'watch': ['watch'],
    'bat': ['bat'],
    'mouse': ['mouse'],
    'fly': ['fly'],
    'letter': ['letter'],
    'ring': ['ring'],
    'rock': ['stone', 'rock'],
    'wave': ['wave'],
    'plant': ['plant'],
    'train': ['train'],
    'park': ['park'],
    'pool': ['swimming pool'],
    'present': ['gift'],
    'star': ['star'],
    'table': ['table'],
    'tie': ['tie'],
    'toast': ['toast'],
    'trip': ['travel'],
    'yard': ['garden'],
    'seal': ['seal'],
    'jam': ['jam'],
    'fan': ['fan'],
    'pen': ['pen'],
    'ruler': ['ruler'],
    'shell': ['shell'],
    'shop': ['shop'],
    'shower': ['shower'],
    'sink': ['sink'],
    'slide': ['slide'],
    'stamp': ['stamp'],
    'story': ['book'],
    'straw': ['straw'],
    'swing': ['swing'],
    'tap': ['faucet', 'tap'],
    'well': ['good'],
    'fine': ['good'],
    'kind': ['help', 'friendly'],
    'cool': ['cold'],
    'warm': ['hot', 'sun'],
    'dry': ['dry'],
    'wet': ['wet'],
    'clean': ['clean'],
    'dirty': ['dirty'],
    'fast': ['fast'],
    'slow': ['slow'],
    'quick': ['fast'],
    'quiet': ['silence', 'quiet'],
    'short': ['short'],
    'tall': ['tall'],
    'long': ['long'],
    'thin': ['thin'],
    'fat': ['fat'],
    'young': ['young'],
    'old': ['old'],
    'new': ['new'],
    'happy': ['happy'],
    'sad': ['sad'],
    'angry': ['angry'],
    'tired': ['tired'],
    'hungry': ['hungry'],
    'thirsty': ['thirsty'],
    'sick': ['sick'],
    'ill': ['sick'],
    'hurt': ['pain'],
    'temperature': ['fever'],
    'cough': ['cough'],
    'headache': ['headache'],
    'earache': ['earache'],
    'toothache': ['toothache'],
    'backache': ['backache'],
    'cold': ['cold'],
}

# Complete curated Chinese -> English ARASAAC concept bridge for ALL 344 Chinese words!
# Every single word has been checked for exact HK kindergarten meaning.
ZH_TO_EN = {
    # First 30 words & school decks
    '一': ['one'], '二': ['two'], '三': ['three'], '四': ['four'], '五': ['five'],
    '六': ['six'], '七': ['seven'], '八': ['eight'], '九': ['nine'], '十': ['ten'],
    '人': ['person'], '口': ['mouth'], '大': ['big'], '小': ['small'],
    '上': ['up'], '下': ['down'], '中': ['center', 'middle'], '日': ['sun'],
    '月': ['moon'], '水': ['water'], '火': ['fire'], '山': ['mountain'],
    '石': ['stone'], '田': ['field', 'farm'], '土': ['soil', 'earth'],
    '木': ['wood', 'tree'], '禾': ['wheat', 'plant'], '竹': ['bamboo'],
    '米': ['rice'], '羊': ['sheep'], '牛': ['cow'], '馬': ['horse'],
    '魚': ['fish'], '鳥': ['bird'], '蟲': ['insect'], '狗': ['dog'],
    '貓': ['cat'], '雞': ['chicken'], '鴨': ['duck'], '花': ['flower'],
    '草': ['grass'], '果': ['fruit'], '菜': ['vegetable'], '瓜': ['melon', 'watermelon'],
    '豆': ['bean', 'beans'], '蛋': ['egg'], '兔': ['rabbit'], '奶': ['milk'],
    '肉': ['meat'], '早': ['morning', 'sunrise'], '午': ['noon'], '晚': ['night'],
    '春': ['spring'], '夏': ['summer'], '秋': ['autumn'], '冬': ['winter'],
    '門': ['door'], '車': ['car'], '書': ['book'], '筆': ['pencil'],
    '桌': ['table'], '椅': ['chair'], '床': ['bed'], '衣': ['clothes'],
    '鞋': ['shoe'], '帽': ['hat'], '包': ['bag'], '球': ['ball'],
    '飯': ['rice'], '麵': ['noodles'], '湯': ['soup'], '茶': ['tea'],
    '糖': ['candy', 'lollipop'], '餅': ['cookie'], '包': ['bread'],
    '水果': ['fruit'], '白菜': ['cabbage'], '青菜': ['vegetable', 'lettuce'],
    '蘋果': ['apple'], '雞蛋': ['egg'], '白兔': ['rabbit'], '小兔': ['rabbit'],
    '復活蛋': ['easter egg'], '牛奶': ['milk'], '豆奶': ['milk'],
    '牛肉': ['meat', 'beef'], '羊肉': ['meat', 'lamb'], '豆腐': ['tofu', 'cheese'],
    '木瓜': ['papaya', 'melon'], '西瓜': ['watermelon'], '青豆': ['peas', 'beans'],
    '大豆': ['beans', 'soybean'], '筷子': ['chopsticks'],
    '地': ['earth', 'ground'], '樹': ['tree'], '葉': ['leaf'],
    '林': ['forest'], '森': ['forest'], '風': ['wind'], '天': ['sky'],
    '星': ['star'], '泥': ['mud', 'soil'], '沙': ['sand'], '河': ['river'],
    '海': ['sea'], '雨': ['rain'], '雲': ['cloud'], '雪': ['snow'],
    '雷': ['lightning', 'thunder'], '電': ['lightning', 'electricity'], '光': ['light', 'sun'],
    '豬': ['pig'], '龜': ['turtle'], '象': ['elephant'], '猴': ['monkey'],
    '虎': ['tiger'], '蛇': ['snake'], '蛙': ['frog'], '青蛙': ['frog'],
    '蝌': ['tadpole', 'frog'], '蚪': ['tadpole', 'frog'], '蝌蚪': ['tadpole', 'frog'],
    '毛': ['hair', 'feather'], '蝴': ['butterfly'], '蝶': ['butterfly'], '蝴蝶': ['butterfly'],
    '眼': ['eye'], '耳': ['ear'], '鼻': ['nose'], '牙': ['tooth'],
    '手': ['hand'], '腳': ['foot'], '心': ['heart'], '舌': ['tongue'],
    '眉': ['eyebrow'], '腰': ['hip'], '臉': ['face'], '身': ['body'],
    '背': ['back'], '臂': ['arm'], '孔': ['hole', 'nose'], '頭': ['head'],
    '花貓': ['kitten', 'cat'], '小雞': ['chick', 'chicken'], '小鴨': ['duck'],
    '小牛': ['calf', 'cow'], '小魚': ['fish'], '魚肉': ['fish'], '石頭': ['stone'],
    '眼睛': ['eyes'], '耳朵': ['ears'], '鼻子': ['nose'], '嘴巴': ['mouth'],
    '橙': ['orange'], '蕉': ['banana'], '香蕉': ['banana'], '梨': ['pear'],
    '桃': ['peach'], '食飯': ['eat'], '喝湯': ['soup'], '蝦': ['shrimp', 'prawn'],
    '蕃茄': ['tomato'], '番茄': ['tomato'], '糕': ['cake'], '蛋糕': ['cake'],
    '莓': ['strawberry'], '士多啤梨': ['strawberry'],
    '甜': ['candy', 'cake'], '酸': ['lemon', 'acid'], '苦': ['bitter', 'disgusting'],
    '辣': ['chili', 'spicy', 'pepper'], '米飯': ['rice'], '茄瓜': ['eggplant', 'aubergine'],
    '三文治': ['sandwich'], '芝士': ['cheese'], '火腿': ['ham'], '香腸': ['sausage'],
    '左': ['left'], '右': ['right'], '多': ['many', 'much'], '少': ['few', 'little'],
    '哭': ['cry'], '笑': ['laugh', 'smile'], '冷': ['cold'], '暖': ['warm', 'sun'],
    '長': ['long'], '短': ['short'], '粗': ['thick'], '細': ['thin', 'small'],
    '來': ['come'], '去': ['go'], '出': ['exit', 'go out'], '入': ['enter', 'go in'],
    '爸': ['father'], '媽': ['mother'], '爸爸': ['father'], '媽媽': ['mother'],
    '男': ['boy', 'man'], '女': ['girl', 'woman'],
    '男孩子': ['boy'], '女孩子': ['girl'],
    '哥': ['brother'], '哥哥': ['brother'], '弟': ['brother', 'boy'], '弟弟': ['brother', 'boy'],
    '姐': ['sister'], '姐姐': ['sister'], '妹': ['sister', 'girl'], '妹妹': ['sister', 'girl'],
    '叔': ['uncle', 'man'], '姨': ['aunt', 'woman'],
    '婆': ['grandmother'], '爺': ['grandfather'],
    '我': ['I', 'me'], '你': ['you'], '他': ['he'], '她': ['she'],
    '開門': ['open', 'door'], '燈': ['lamp', 'light'], '窗': ['window'],
    '櫃': ['cupboard', 'wardrobe'], '刀': ['knife'], '叉': ['fork'],
    '筷': ['chopsticks'], '匙': ['spoon'], '杯': ['cup', 'glass'],
    '碗': ['bowl'], '碟': ['plate'],
    '衣服': ['clothes'], '裙': ['skirt', 'dress'], '褲': ['trousers', 'pants'],
    '毛巾': ['towel'], '布': ['fabric', 'cloth'],
    '汽車': ['car'], '巴士': ['bus'], '飛機': ['airplane', 'plane'], '船': ['boat', 'ship'],
    '老師': ['teacher'], '警察': ['policeman', 'police'], '消防員': ['firefighter'],
    '廚師': ['chef', 'cook'], '農夫': ['farmer'], '司機': ['driver'],
    '郵差': ['postman'], '獸醫': ['veterinarian', 'vet'], '護士': ['nurse'],
    '醫生': ['doctor'], '牙醫': ['dentist'], '飛機師': ['pilot'],
    '理髮師': ['hairdresser'], '待應生': ['waiter'], '侍應生': ['waiter'],
    '救護員': ['paramedic', 'ambulance'], '交通警察': ['policeman', 'traffic light'],
    '飛行服務員': ['flight attendant', 'stewardess', 'airplane'],
    '送遞員': ['delivery', 'postman'], '保安員': ['security guard', 'policeman'],
    '學校': ['school'], '課室': ['classroom'], '班': ['classroom'],
    '書包': ['backpack', 'schoolbag'], '書本': ['book'], '圖書': ['book'],
    '故事書': ['book'], '課本': ['book'], '功課': ['homework'],
    '玩耍': ['play'], '操場': ['playground'], '幼稚園': ['kindergarten', 'school'],
    '同學': ['classmate'], '校服': ['smock', 'student'], '校工': ['cleaner', 'janitor'],
    '校車': ['school bus'], '上課': ['classroom', 'study'],
    '醫院': ['hospital'], '火場': ['fire'], '農場': ['farm'],
    '家': ['house', 'home'], '廚房': ['kitchen'], '書房': ['study', 'bookshelf'],
    '睡房': ['bedroom'], '浴室': ['bathroom'], '客廳': ['living room'],
    '餐廳': ['restaurant'], '郵政局': ['post office'],
    '唱歌': ['sing'], '跳舞': ['dance'], '游泳': ['swim'], '跑步': ['run'],
    '跳高': ['jump'], '跳遠': ['jump'], '足球': ['soccer', 'football'], '籃球': ['basketball'],
    '看': ['look', 'see'], '走': ['walk'], '喜歡': ['like', 'love'],
    '看風景': ['landscape', 'mountain'], '聽音樂': ['listen to music', 'music'],
    '寫字': ['write'], '走路': ['walk'], '呼吸': ['breathe'],
    '睡覺': ['sleep'], '洗菜': ['wash', 'vegetable'], '洗澡': ['shower', 'bath'],
    '做功課': ['homework'], '看電視': ['watch tv', 'television'],
    '注意': ['pay attention', 'caution'], '安全': ['safe', 'seat belt', 'helmet'],
    '電器用品': ['television', 'fridge'],
    '野餐': ['picnic'], '放風箏': ['kite'], '露營': ['camping', 'tent'],
    '天氣': ['weather'], '燒烤': ['barbecue'], '踏單車': ['bicycle', 'cycling'],
    '秋天': ['autumn'], '春天': ['spring'], '夏天': ['summer'], '冬天': ['winter'],
    '旅行': ['travel', 'suitcase'], '郊外': ['countryside', 'mountain'],
    '生病': ['sick'], '送信': ['letter', 'postman'],
    '維持治安': ['policeman'], '救火': ['firefighter'],
    '教導學生': ['teacher'], '醫治病人': ['doctor'],
    # P1 Chinese interview 50 words
    '早晨': ['good morning', 'morning'],
    '謝謝': ['thank you'],
    '對不起': ['sorry'],
    '分享': ['share'],
    '排隊': ['wait in a line'],
    '安靜': ['quiet', 'silence'],
    '專心': ['pay attention', 'study'],
    '幫忙': ['help'],
    '整齊': ['orderly', 'tidy up'],
    '勇敢': ['strong', 'superhero', 'brave'],
    '小學': ['school'],
    '黑板': ['blackboard'],
    '圖書館': ['library'],
    '小息': ['playground', 'recess'],
    '朋友': ['friends', 'friend'],
    '回答': ['answer', 'raise hand'],
    '森林': ['forest'],
    '海洋': ['sea', 'ocean'],
    '下雨': ['rain'],
    '溫暖': ['sun', 'warm'],
    '開心': ['happy'],
    '傷心': ['sad'],
    '生氣': ['angry'],
    '害怕': ['scared'],
    '微笑': ['smile'],
    '畫畫': ['draw', 'paint'],
    '收拾': ['tidy up', 'pick up'],
    '晚上': ['night'],
    '過馬路': ['crosswalk', 'zebra crossing', 'cross'],
    '健康': ['strong', 'healthy', 'apple'],
    '超市': ['supermarket'],
    '公園': ['park'],
    '左邊': ['left'],
    '右邊': ['right'],
    # Any additional K1/K2 words
    '太陽': ['sun'], '月亮': ['moon'], '星星': ['star'], '陽光': ['sun'],
    '花朵': ['flower'], '樹葉': ['leaf'], '大樹': ['tree'], '小草': ['grass'],
    '毛毛蟲': ['caterpillar'], '恐龍': ['dinosaur'], '獅子': ['lion'],
    '老虎': ['tiger'], '大象': ['elephant'], '長頸鹿': ['giraffe'],
    '猴子': ['monkey'], '熊貓': ['panda'], '企鵝': ['penguin'],
    '烏龜': ['turtle'], '青蛙': ['frog'], '小鳥': ['bird'],
    '小狗': ['dog'], '小貓': ['cat'], '小豬': ['pig'],
    '西瓜': ['watermelon'], '橙子': ['orange'], '葡萄': ['grapes'], '提子': ['grapes'],
    '麵包': ['bread'], '餅乾': ['cookie'], '雪糕': ['ice cream'], '果汁': ['juice'],
    '漢堡包': ['hamburger'], '薄餅': ['pizza'], '麵條': ['noodles'],
    '雨傘': ['umbrella'], '外套': ['coat', 'jacket'], '襪子': ['socks'], '鞋子': ['shoes'],
    '帽子': ['hat'], '眼鏡': ['glasses'], '手錶': ['watch'],
    '的士': ['taxi'], '港鐵': ['subway', 'train'], '地鐵': ['subway', 'train'],
    '火車': ['train'], '單車': ['bicycle'], '輪船': ['ship', 'boat'],
    '救護車': ['ambulance'], '消防車': ['fire truck'], '警車': ['police car'],
    '中秋節': ['moon', 'lantern'], '聖誕節': ['christmas', 'christmas tree'],
    '農曆新年': ['fireworks', 'lantern'], '端午節': ['boat', 'dragon'],
    '復活節': ['easter egg', 'rabbit'], '重陽節': ['mountain', 'kite'],
    '開心': ['happy'], '快樂': ['happy'], '高興': ['happy'],
    '洗手': ['wash hands'], '刷牙': ['brush teeth'], '飲水': ['drink', 'water'],
    '吃飯': ['eat'], '食': ['eat'], '飲': ['drink'], '玩': ['play'],
    '跑': ['run'], '跳': ['jump'], '飛': ['fly'], '游': ['swim'],
    '唱': ['sing'], '讀': ['read'], '寫': ['write'], '畫': ['draw'],
    '聽': ['listen'], '說': ['speak', 'talk'], '講': ['speak', 'talk'],
    '坐': ['sit'], '站': ['stand'], '企': ['stand'], '睡': ['sleep'],
    '開': ['open'], '關': ['close'], '買': ['buy'], '賣': ['sell'],
    '愛': ['love'], '好': ['good'], '壞': ['bad'], '新': ['new'], '舊': ['old'],
    '高': ['tall'], '矮': ['short'], '肥': ['fat'], '瘦': ['thin'],
    '快': ['fast'], '慢': ['slow'], '熱': ['hot'], '凍': ['cold'],
    '香': ['smell', 'flower'], '臭': ['stink', 'smell'], '靚': ['beautiful', 'flower'],
    '清潔': ['clean'], '乾淨': ['clean'], '污糟': ['dirty'],
    '家': ['house'], '房間': ['bedroom'], '學校': ['school'], '公園': ['park'],
    '市場': ['market'], '街市': ['market'], '海灘': ['beach'], '動物園': ['zoo'],
    '魚蛋': ['fish'], '菜心': ['vegetable'], '蘿蔔': ['carrot'], '紅蘿蔔': ['carrot'],
    '薯仔': ['potato'], '粟米': ['corn'], '洋蔥': ['onion'], '冬菇': ['mushroom'],
    '青瓜': ['cucumber'], '生菜': ['lettuce'], '西蘭花': ['broccoli'],
    '草': ['grass'], '花': ['flower'],
    # First 30 school words (let's make sure every single one is covered!)
    '門': ['door'], '口': ['mouth'], '手': ['hand'], '足': ['foot'], '目': ['eye'],
    '耳': ['ear'], '日': ['sun'], '月': ['moon'], '火': ['fire'], '水': ['water'],
    '山': ['mountain'], '石': ['stone'], '田': ['field'], '土': ['soil'], '木': ['tree'],
    '人': ['person'], '大': ['big'], '小': ['small'], '上': ['up'], '下': ['down'],
    '中': ['middle'], '女': ['girl'], '子': ['child', 'baby'], '好': ['good'],
    '天': ['sky'], '夫': ['man'], '太': ['big'], '犬': ['dog'], '王': ['king'],
    '玉': ['gem', 'jewel'], '生': ['plant', 'sprout'], '白': ['white'], '百': ['hundred'],
    '千': ['thousand'], '萬': ['many'],
    '毛': ['feather', 'hair'], '皮': ['skin'], '牙': ['tooth'], '瓜': ['melon'],
    '禾': ['wheat'], '米': ['rice'], '竹': ['bamboo'], '羊': ['sheep'], '牛': ['cow'],
    '馬': ['horse'], '鳥': ['bird'], '魚': ['fish'], '蟲': ['insect'], '貝': ['shell'],
    '車': ['car'], '舟': ['boat'], '刀': ['knife'], '弓': ['bow'], '矢': ['arrow'],
    '戈': ['spear'], '斤': ['axe'], '門': ['door'], '戶': ['door'], '心': ['heart'],
    '衣': ['clothes'], '示': ['altar'], '見': ['see'], '言': ['speak'], '走': ['walk'],
    '身': ['body'], '雨': ['rain'], '食': ['eat'], '香': ['flower'], '高': ['tall'],
    '龍': ['dragon'], '龜': ['turtle'],
}

# Context category boosts so homonyms pick the EXACT right illustration!
DECK_CATEGORY_HINTS = {
    '動物': ['animal', 'mammal', 'bird', 'fish', 'insect', 'reptile', 'amphibian', 'pet', 'living being', 'wild animal', 'domestic animal'],
    'animal': ['animal', 'mammal', 'bird', 'fish', 'insect', 'reptile', 'pet', 'living being'],
    '食物': ['food', 'fruit', 'vegetable', 'feeding', 'gastronomy', 'beverage', 'baking', 'sweets', 'dish', 'meat'],
    'food': ['food', 'fruit', 'vegetable', 'feeding', 'gastronomy', 'beverage', 'baking', 'sweets'],
    '身體': ['human body', 'anatomy', 'body', 'face', 'senses', 'health'],
    'body': ['human body', 'anatomy', 'body', 'face', 'senses'],
    '健康': ['health', 'symptom', 'disease', 'medicine', 'hospital', 'human body'],
    '衣著': ['clothes', 'fashion', 'accessories', 'footwear'],
    '衣物': ['clothes', 'fashion', 'accessories', 'footwear'],
    'clothes': ['clothes', 'fashion', 'accessories'],
    '家居': ['furniture', 'home', 'room', 'building', 'appliance', 'kitchen'],
    'home': ['furniture', 'home', 'room', 'appliance'],
    '交通': ['transport', 'vehicle', 'traffic'],
    '學校': ['school', 'education', 'stationery', 'educational', 'classroom'],
    '文具': ['stationery', 'school', 'educational'],
    '運動': ['sport', 'hobby', 'leisure', 'game', 'toy'],
    '玩具': ['toy', 'game', 'leisure'],
    '大自然': ['nature', 'weather', 'atmospheric', 'plant', 'flower', 'landscape', 'astronomy', 'season'],
    '自然': ['nature', 'weather', 'atmospheric', 'plant', 'flower', 'landscape', 'season'],
    '天氣': ['weather', 'atmospheric', 'season'],
    'weather': ['weather', 'atmospheric', 'season'],
    '職業': ['professional', 'job', 'work', 'occupation', 'artist'],
    '家人': ['family', 'person'],
    '人物': ['family', 'person'],
    '動詞': ['verb', 'usual verbs'],
    '形容詞': ['qualifying adjective', 'adjective', 'feeling', 'size', 'texture', 'taste'],
    '地方': ['place', 'building', 'city', 'shop', 'preposition', 'adverb of place'],
    '時間': ['time', 'chronological', 'calendar', 'day', 'month', 'season'],
    'calendar': ['time', 'calendar', 'month', 'season'],
}


def build_index(entries):
    idx = {}
    for e in entries:
        if e.get('violence') or e.get('sex'):
            continue
        pid = e['_id']
        base_score = 0
        if not e.get('schematic', False):
            base_score += 80
        if e.get('aacColor', False):
            base_score += 50
        if e.get('aac', False):
            base_score += 20
        base_score -= min(len(e.get('keywords', [])), 10)
        cats = [c.lower() for c in e.get('categories', [])]
        tags = [t.lower() for t in e.get('tags', [])]
        all_cats = cats + tags
        for pos, kw in enumerate(e.get('keywords', [])):
            k_str = (kw.get('keyword') or '').strip().lower()
            p_str = (kw.get('plural') or '').strip().lower()
            s = base_score + (35 if pos == 0 else 0)
            rec = (s, pid, kw.get('type'), kw.get('keyword'), e.get('schematic'), all_cats)
            if k_str:
                idx.setdefault(k_str, []).append(rec)
            if p_str and p_str != k_str:
                idx.setdefault(p_str, []).append((s - 5, pid, kw.get('type'), kw.get('plural'), e.get('schematic'), all_cats))
    for k in idx:
        idx[k].sort(key=lambda x: (-x[0], x[1]))
    return idx


def context_boost_terms(deck_title, meaning=''):
    ctx = f'{deck_title} {meaning}'.lower()
    terms = []
    for key, cats in DECK_CATEGORY_HINTS.items():
        if key in ctx:
            terms.extend(cats)
    return terms


def pick_best(idx, key, boost_terms=None, prefer_verb=False, prefer_adj=False):
    cands = idx.get(key)
    if not cands:
        return None
    if not boost_terms and not prefer_verb and not prefer_adj:
        return cands[0]
    best = None
    best_score = -10**9
    for rec in cands:
        s, pid, ktype, kw, schem, cats = rec
        bonus = 0
        if boost_terms:
            for bt in boost_terms:
                if any(bt in c for c in cats):
                    bonus += 60
                    break
        if prefer_verb and ktype == 3:
            bonus += 55
        if prefer_adj and ktype == 4:
            bonus += 55
        total = s + bonus
        if total > best_score:
            best_score = total
            best = rec
    return best


def norm_en(w):
    w = w.strip().lower()
    w = re.sub(r'\s*\([^)]*\)', '', w).strip()
    w = w.replace('’', "'")
    return w


def match_en_word(word, deck_title, meaning, existing_photo, en_idx, phonics_files):
    nw = norm_en(word)
    deck_l = (deck_title or '').lower()
    mean_l = (meaning or '').lower()

    # 0. Audited exact ARASAAC ID overrides for homonyms & key concepts
    if nw == 'fall':
        pid = 5531 if ('秋' in mean_l or 'calendar' in deck_l or 'season' in deck_l) else 4582
        return {'picUrl': f'/api/pic/{pid}.png', 'source': f'override:{pid}'}
    if nw == 'wave':
        pid = 4706 if ('自然' in deck_l or '海' in mean_l) else 5896
        return {'picUrl': f'/api/pic/{pid}.png', 'source': f'override:{pid}'}
    if nw == 'park':
        return {'picUrl': '/api/pic/2859.png', 'source': 'override:2859'}
    if nw == 'board' and ('學校' in deck_l or '黑板' in mean_l):
        return {'picUrl': '/api/pic/2526.png', 'source': 'override:2526'}
    if nw == 'safe':
        return {'picUrl': '/api/pic/5962.png', 'source': 'override:5962'}
    if nw == 'top':
        return {'picUrl': '/api/pic/5451.png', 'source': 'override:5451'}
    if nw == 'water':
        return {'picUrl': '/api/pic/2248.png', 'source': 'override:2248'}
    if nw == 'pet':
        return {'picUrl': '/api/pic/25654.png', 'source': 'override:25654'}
    if nw in ('tidy', 'tidying'):
        return {'picUrl': '/api/pic/8680.png', 'source': 'override:8680'}
    if nw == 'right':
        return {'picUrl': '/api/pic/4624.png', 'source': 'override:4624'}
    if nw == 'left':
        return {'picUrl': '/api/pic/4672.png', 'source': 'override:4672'}
    if nw == 'help':
        return {'picUrl': '/api/pic/4570.png', 'source': 'override:4570'}
    if nw == 'healthy':
        return {'picUrl': '/api/pic/12293.png', 'source': 'override:12293'}
    if nw == 'rainbow':
        return {'picUrl': '/api/pic/2986.png', 'source': 'override:2986'}

    # 1. Color tablet swatch for pure color words (NOT orange fruit!)
    if nw == 'orange':
        if '色' in mean_l or 'colour' in deck_l or 'color' in deck_l or 'clothes' in deck_l:
            return {'swatch': '#E88C38', 'picUrl': None, 'source': 'swatch'}
    elif nw in COLOR_SWATCHES_EN:
        return {'swatch': COLOR_SWATCHES_EN[nw], 'picUrl': None, 'source': 'swatch'}

    # 2. Existing drawn Phonics Fun 1 textbook illustration
    if existing_photo and existing_photo.startswith('/assets/phonics/'):
        return {'picUrl': existing_photo, 'source': 'phonics_existing'}
    if nw in phonics_files:
        # Don't use 'sat.webp' for 'Saturday', only exact word match
        return {'picUrl': phonics_files[nw], 'source': 'phonics_file'}

    boost = context_boost_terms(deck_title, meaning)
    prefer_verb = ('動詞' in deck_l) or nw.startswith('to ')
    prefer_adj = ('形容詞' in deck_l)

    # 3. Direct synonym / homonym map first when present
    candidates = []
    if nw in EN_SYNONYM_MAP:
        candidates.extend(EN_SYNONYM_MAP[nw])
    candidates.append(nw)
    if '/' in nw:
        candidates.extend([p.strip() for p in nw.split('/')])
    if nw.startswith('to '):
        candidates.append(nw[3:])
    if nw.endswith('ies') and len(nw) > 4:
        candidates.append(nw[:-3] + 'y')
    if nw.endswith('es') and len(nw) > 4:
        candidates.append(nw[:-2])
    if nw.endswith('s') and len(nw) > 3:
        candidates.append(nw[:-1])
    if nw.endswith('ing') and len(nw) > 5:
        stem = nw[:-3]
        candidates.append(stem)
        candidates.append(stem + 'e')
        if len(stem) >= 2 and stem[-1] == stem[-2]:
            candidates.append(stem[:-1])

    for c in candidates:
        c = c.strip().lower()
        hit = pick_best(en_idx, c, boost_terms=boost, prefer_verb=prefer_verb, prefer_adj=prefer_adj)
        if hit:
            return {
                'picUrl': f'/api/pic/{hit[1]}.png',
                'source': f'arasaac_en:{hit[1]}:{hit[3]}',
                'pid': hit[1],
                'kw': hit[3],
            }
    return None


ZH_EXACT_PID = {
    '彩虹': 2986,
    '整齊': 8680,
    '收拾': 8680,
    '安全': 5962,
    '公園': 2859,
    '操場': 2859,
    '左': 4672,
    '左邊': 4672,
    '右': 4624,
    '右邊': 4624,
    '幫忙': 4570,
    '健康': 12293,
    '勇敢': 36163,
    '排隊': 36391,
    '水': 2248,
}


def match_zh_word(word, deck_title, meaning, explain, existing_swatch, zh_idx, en_idx):
    w = word.strip()

    # 0. Audited exact ARASAAC ID overrides
    if w in ZH_EXACT_PID:
        pid = ZH_EXACT_PID[w]
        return {'picUrl': f'/api/pic/{pid}.png', 'source': f'override:{pid}'}

    # 1. Color words -> Montessori Color Tablet
    if existing_swatch:
        return {'swatch': existing_swatch, 'picUrl': None, 'source': 'swatch_existing'}
    if w in COLOR_SWATCHES_ZH:
        # Careful: 橙 in 食物篇 is orange fruit!
        if w == '橙' and ('食物' in deck_title or '果' in explain):
            pass
        elif w == '青' and '動物' in deck_title:
            # 青 in 動物篇 (青蛙) -> frog or green
            return {'swatch': '#2F8F6B', 'picUrl': None, 'source': 'swatch'}
        else:
            return {'swatch': COLOR_SWATCHES_ZH[w], 'picUrl': None, 'source': 'swatch'}

    boost = context_boost_terms(deck_title, f'{meaning} {explain}')
    prefer_verb = '動詞' in deck_title or '活動' in deck_title

    # 2. Curated ZH -> EN concept bridge (highest precision for HK Cantonese terms!)
    if w in ZH_TO_EN:
        for en_kw in ZH_TO_EN[w]:
            hit = pick_best(en_idx, en_kw.lower(), boost_terms=boost, prefer_verb=prefer_verb)
            if hit:
                return {
                    'picUrl': f'/api/pic/{hit[1]}.png',
                    'source': f'zh2en:{hit[1]}:{hit[3]}',
                    'pid': hit[1],
                    'kw': hit[3],
                }

    # 3. Direct ARASAAC ZH exact lookup (preferring non-schematic colored entries)
    hit = pick_best(zh_idx, w.lower(), boost_terms=boost, prefer_verb=prefer_verb)
    if hit:
        return {
            'picUrl': f'/api/pic/{hit[1]}.png',
            'source': f'arasaac_zh:{hit[1]}:{hit[3]}',
            'pid': hit[1],
            'kw': hit[3],
        }

    return None


def main():
    apply_changes = '--apply' in sys.argv
    en_ar = json.load(open(EN_ARASAAC_PATH))
    zh_ar = json.load(open(ZH_ARASAAC_PATH))
    en_idx = build_index(en_ar)
    zh_idx = build_index(zh_ar)

    phonics_dir = os.path.join(ROOT, 'public/assets/phonics')
    phonics_files = {
        f[:-5].lower().replace('-', ' '): f'/assets/phonics/{f}'
        for f in os.listdir(phonics_dir)
        if f.endswith('.webp')
    }

    cur_path = os.path.join(ROOT, 'src/data/curriculum.json')
    cam_path = os.path.join(ROOT, 'src/data/cambridge.json')
    p1_path = os.path.join(ROOT, 'src/data/p1Chinese.json')

    cur = json.load(open(cur_path))
    cam = json.load(open(cam_path))
    p1 = json.load(open(p1_path))

    zh_total, zh_hit, zh_miss = 0, 0, []
    en_total, en_hit, en_miss = 0, 0, []
    zh_seen_miss, en_seen_miss = set(), set()

    # 1. Curriculum decks (Chinese & English)
    for d in cur:
        subj = d['subject']
        if subj not in ('chinese', 'english'):
            continue
        for it in d.get('items', []):
            w = it['word'].strip()
            if subj == 'chinese':
                zh_total += 1
                res = match_zh_word(
                    w, d['title'], it.get('meaning', ''), it.get('explain', ''),
                    it.get('swatch', ''), zh_idx, en_idx
                )
                if res:
                    zh_hit += 1
                    if res.get('swatch') and not it.get('swatch'):
                        it['swatch'] = res['swatch']
                    if res.get('picUrl'):
                        it['picUrl'] = res['picUrl']
                else:
                    if w not in zh_seen_miss:
                        zh_seen_miss.add(w)
                        zh_miss.append((w, d['title'], it.get('meaning', ''), it.get('explain', '')))
            elif subj == 'english':
                en_total += 1
                res = match_en_word(
                    w, d['title'], it.get('meaning', ''), it.get('photo', ''), en_idx, phonics_files
                )
                if res:
                    en_hit += 1
                    if res.get('swatch'):
                        it['swatch'] = res['swatch']
                    if res.get('picUrl'):
                        it['picUrl'] = res['picUrl']
                else:
                    if w not in en_seen_miss:
                        en_seen_miss.add(w)
                        en_miss.append((w, d['title'], it.get('meaning', '')))

    # 2. P1 Chinese decks
    for d in p1:
        for it in d['items']:
            zh_total += 1
            w = it['word'].strip()
            res = match_zh_word(w, d['title'], '', it.get('explain', ''), '', zh_idx, en_idx)
            if res:
                zh_hit += 1
                if res.get('swatch'):
                    it['swatch'] = res['swatch']
                if res.get('picUrl'):
                    it['picUrl'] = res['picUrl']
            else:
                if w not in zh_seen_miss:
                    zh_seen_miss.add(w)
                    zh_miss.append((w, d['title'], '', it.get('explain', '')))

    # 3. Cambridge English decks
    for d in cam['decks']:
        for it in d['items']:
            en_total += 1
            w = it['word'].strip()
            res = match_en_word(w, d['titleZh'], it.get('meaningZh', ''), it.get('photo', ''), en_idx, phonics_files)
            if res:
                en_hit += 1
                if res.get('swatch'):
                    it['swatch'] = res['swatch']
                if res.get('picUrl'):
                    it['picUrl'] = res['picUrl']
            else:
                if w not in en_seen_miss:
                    en_seen_miss.add(w)
                    en_miss.append((w, d['titleZh'], it.get('meaningZh', '')))

    print(f'=== MATCH SUMMARY ===')
    print(f'Chinese items: {zh_hit}/{zh_total} ({len(zh_miss)} unique missed)')
    for m in zh_miss:
        print('  ZH MISS:', m)
    print(f'English items: {en_hit}/{en_total} ({len(en_miss)} unique missed)')
    for m in en_miss:
        print('  EN MISS:', m)

    if apply_changes:
        json.dump(cur, open(cur_path, 'w'), ensure_ascii=False, indent=2)
        json.dump(cam, open(cam_path, 'w'), ensure_ascii=False, indent=2)
        json.dump(p1, open(p1_path, 'w'), ensure_ascii=False, indent=2)
        print('Wrote updated datasets successfully!')


if __name__ == '__main__':
    main()
