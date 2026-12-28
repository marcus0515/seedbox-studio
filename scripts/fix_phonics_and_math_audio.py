#!/usr/bin/env python3
"""
1. Replaces inaccurate TTS phoneme strings ('buh', 'kuh', 'a'->'ay') with authentic
   UK Jolly Phonics / Read Write Inc. clear British English pronunciation cues
   + adds clear mnemonic labels for the UI (e.g. a -> /æ/ apple, sh -> /ʃ/ sheep).
2. Adds rich Cantonese voice prompts for all 8 animated Math Studio worlds.
3. Synthesizes all updated/new Neural MP3 files cleanly into audio-library/.
"""
import asyncio
import hashlib
import json
import os
import re
import edge_tts

ROOT = "/home/antigravity/seedbox-studio"
OUT_DATA = os.path.join(ROOT, "src/data")
AUDIO_DIR = os.path.join(ROOT, "audio-library")

# Authentic UK Synthetic Phonics (Jolly Phonics / Read Write Inc.)
# Each entry: grapheme -> (spoken_uk_cue, ipa_hint, anchor_word)
UK_PHONICS = {
    # Short vowels (spoken clearly with real British short vowel anchor so TTS NEVER says letter name!)
    "a": ("a, apple", "/æ/", "apple"),
    "e": ("e, egg", "/e/", "egg"),
    "i": ("i, igloo", "/ɪ/", "igloo"),
    "o": ("o, octopus", "/ɒ/", "octopus"),
    "u": ("u, umbrella", "/ʌ/", "umbrella"),
    # Long Magic-e vowels
    "a_e": ("ay, cake", "/eɪ/", "cake"),
    "e_e": ("ee, these", "/iː/", "these"),
    "i_e": ("igh, bike", "/aɪ/", "bike"),
    "o_e": ("oh, home", "/əʊ/", "home"),
    "u_e": ("oo, flute", "/uː/", "flute"),
    # Consonants (clean continuants + crisp UK anchor words for plosives, zero ugly 'buh/kuh'!)
    "b": ("b, ball", "/b/", "ball"),
    "c": ("c, cat", "/k/", "cat"),
    "d": ("d, dog", "/d/", "dog"),
    "f": ("fff, fish", "/f/", "fish"),
    "g": ("g, goat", "/g/", "goat"),
    "h": ("h, hat", "/h/", "hat"),
    "j": ("j, jam", "/dʒ/", "jam"),
    "k": ("k, kite", "/k/", "kite"),
    "l": ("lll, lion", "/l/", "lion"),
    "m": ("mmm, monkey", "/m/", "monkey"),
    "n": ("nnn, nose", "/n/", "nose"),
    "p": ("p, pig", "/p/", "pig"),
    "q": ("qu, queen", "/kw/", "queen"),
    "r": ("rrr, rabbit", "/r/", "rabbit"),
    "s": ("sss, snake", "/s/", "snake"),
    "t": ("t, tiger", "/t/", "tiger"),
    "v": ("vvv, van", "/v/", "van"),
    "w": ("w, water", "/w/", "water"),
    "x": ("ks, box", "/ks/", "box"),
    "y": ("y, yellow", "/j/", "yellow"),
    "z": ("zzz, zebra", "/z/", "zebra"),
    # Consonant Digraphs & Double letters
    "sh": ("shhh, sheep", "/ʃ/", "sheep"),
    "ch": ("ch, chair", "/tʃ/", "chair"),
    "th": ("th, thumb", "/θ/", "thumb"),
    "ph": ("fff, elephant", "/f/", "elephant"),
    "wh": ("w, whale", "/w/", "whale"),
    "ck": ("ck, duck", "/k/", "duck"),
    "ng": ("ng, ring", "/ŋ/", "ring"),
    "nk": ("nk, pink", "/ŋk/", "pink"),
    "qu": ("qu, queen", "/kw/", "queen"),
    "kn": ("nnn, knee", "/n/", "knee"),
    "wr": ("rrr, write", "/r/", "write"),
    "tch": ("ch, watch", "/tʃ/", "watch"),
    "dge": ("j, bridge", "/dʒ/", "bridge"),
    "ll": ("lll, ball", "/l/", "ball"),
    "ss": ("sss, dress", "/s/", "dress"),
    "ff": ("fff, giraffe", "/f/", "giraffe"),
    "zz": ("zzz, buzz", "/z/", "buzz"),
    "tt": ("t, kitten", "/t/", "kitten"),
    "pp": ("p, apple", "/p/", "apple"),
    "dd": ("d, teddy", "/d/", "teddy"),
    "bb": ("b, rabbit", "/b/", "rabbit"),
    "gg": ("g, egg", "/g/", "egg"),
    "mm": ("mmm, summer", "/m/", "summer"),
    "nn": ("nnn, sunny", "/n/", "sunny"),
    "rr": ("rrr, carrot", "/r/", "carrot"),
    # Vowel Teams & R-controlled & Trigraphs
    "ee": ("ee, bee", "/iː/", "bee"),
    "ea": ("ee, sea", "/iː/", "sea"),
    "oo": ("oo, moon", "/uː/", "moon"),
    "ai": ("ay, rain", "/eɪ/", "rain"),
    "ay": ("ay, play", "/eɪ/", "play"),
    "oa": ("oh, boat", "/əʊ/", "boat"),
    "ow": ("ow, cow", "/aʊ/", "cow"),
    "ou": ("ow, house", "/aʊ/", "house"),
    "oi": ("oy, coin", "/ɔɪ/", "coin"),
    "oy": ("oy, boy", "/ɔɪ/", "boy"),
    "au": ("or, sauce", "/ɔː/", "sauce"),
    "aw": ("or, draw", "/ɔː/", "draw"),
    "ew": ("oo, new", "/juː/", "new"),
    "ue": ("oo, blue", "/uː/", "blue"),
    "ie": ("eye, pie", "/aɪ/", "pie"),
    "ey": ("ee, key", "/iː/", "key"),
    "ar": ("ar, car", "/ɑː/", "car"),
    "er": ("er, flower", "/ə/", "flower"),
    "ir": ("er, bird", "/ɜː/", "bird"),
    "or": ("or, fork", "/ɔː/", "fork"),
    "ur": ("er, burger", "/ɜː/", "burger"),
    "igh": ("eye, night", "/aɪ/", "night"),
    "ear": ("ear, ear", "/ɪə/", "ear"),
    "air": ("air, chair", "/eə/", "chair"),
    "ure": ("your, picture", "/ʊə/", "picture"),
    "tion": ("shun, station", "/ʃən/", "station"),
    "sion": ("shun, television", "/ʒən/", "vision"),
}

MATH_PROMPTS = {
    "math_train_fwd": ("yue", "睇下列小火車順住數，邊一卡車廂唔見咗呀？"),
    "math_train_bwd": ("yue", "睇下列小火車倒數返轉頭，邊一卡車廂唔見咗呀？"),
    "math_birds": ("yue", "睇動畫！有幾隻小鳥飛咗去右邊樹枝，諗下點樣分與合呀？"),
    "math_pond_add": ("yue", "睇動畫！有小青蛙跳咗上荷葉，數下而家一共有幾多隻？"),
    "math_pond_sub": ("yue", "睇動畫！有小青蛙跳走咗落水，數下荷葉上面仲剩返幾多隻？"),
    "math_seesaw_heavy": ("yue", "睇下公園搖搖板，邊一邊壓低咗比較重呢？直接拍落去！"),
    "math_seesaw_light": ("yue", "睇下公園搖搖板，邊一邊升起咗比較輕呢？直接拍落去！"),
    "math_length_long": ("yue", "睇下兩支鉛筆由同一條線伸出嚟，邊一支比較長？直接拍落去！"),
    "math_length_short": ("yue", "睇下兩支鉛筆由同一條線伸出嚟，邊一支比較短？直接拍落去！"),
    "math_height_tall": ("yue", "睇下兩座積木塔，邊一座比較高？直接拍落去！"),
    "math_height_short": ("yue", "睇下兩座積木塔，邊一座比較矮？直接拍落去！"),
    "math_size_big": ("yue", "睇下兩個氣球吹大咗，邊一個比較大？直接拍落去！"),
    "math_size_small": ("yue", "睇下兩個氣球，邊一個比較細？直接拍落去！"),
    "math_qty_more": ("yue", "睇下兩個玻璃樽跌落嚟嘅波子，邊一樽比較多？直接拍落去！"),
    "math_qty_less": ("yue", "睇下兩個玻璃樽入面嘅波子，邊一樽比較少？直接拍落去！"),
    "math_queue_front": ("yue", "小動物排隊等校車，邊一隻排喺最前面？直接拍落佢度！"),
    "math_queue_back": ("yue", "小動物排隊等校車，邊一隻排喺最後面？直接拍落佢度！"),
    "math_queue_mid": ("yue", "小動物排隊等校車，邊一隻排喺正中間？直接拍落佢度！"),
    "math_shapes": ("yue", "睇清楚中間個形狀，拍出同佢一樣形狀嘅木塊！"),
    "math_pattern": ("yue", "睇下串珠仔嘅排列規律，下一粒應該係邊一個形狀同顏色呀？"),
    "math_garden": ("yue", "逐粒點士多啤梨摘入木籃數一數，睇下總共有幾多粒呀？"),
}


def audio_key(lang: str, text: str) -> str:
    norm = re.sub(r"\s+", " ", text.strip())
    h = hashlib.sha1(f"{lang}:{norm}".encode("utf-8")).hexdigest()[:12]
    return f"{lang}/{h}.mp3"


async def synth_all(items):
    sem = asyncio.Semaphore(12)
    done = {"ok": 0, "skip": 0, "fail": 0}

    async def one(it):
        out = os.path.join(AUDIO_DIR, it["key"])
        if os.path.exists(out) and os.path.getsize(out) > 200:
            done["skip"] += 1
            return
        os.makedirs(os.path.dirname(out), exist_ok=True)
        rate = it.get("rate", "-22%" if it["lang"] == "en" else "-12%")
        async with sem:
            for att in range(4):
                try:
                    comm = edge_tts.Communicate(it["text"], it["voice"], rate=rate)
                    await comm.save(out)
                    if os.path.exists(out) and os.path.getsize(out) > 200:
                        done["ok"] += 1
                        return
                except Exception:
                    await asyncio.sleep(0.8 * (att + 1))
            done["fail"] += 1

    await asyncio.gather(*(one(x) for x in items))
    print("Audio synthesis result:", done)


def main():
    cam_path = os.path.join(OUT_DATA, "cambridge.json")
    cam = json.load(open(cam_path, encoding="utf-8"))

    phoneme_audio = {}
    phoneme_meta = {}
    to_synth = []

    for g, (spoken, ipa, anchor) in UK_PHONICS.items():
        k = audio_key("en", f"phonics_v3:{spoken}")
        phoneme_audio[g] = k
        phoneme_meta[g] = {"ipa": ipa, "anchor": anchor}
        to_synth.append({
            "key": k,
            "lang": "en",
            "text": spoken,
            "voice": "en-GB-HollieNeural",
            "rate": "-24%",
        })

    cam["phonemeAudio"] = phoneme_audio
    cam["phonemeMeta"] = phoneme_meta
    with open(cam_path, "w", encoding="utf-8") as f:
        json.dump(cam, f, ensure_ascii=False, indent=2)

    sys_path = os.path.join(OUT_DATA, "systemAudio.json")
    sys_audio = json.load(open(sys_path, encoding="utf-8"))
    for name, (lang, txt) in MATH_PROMPTS.items():
        k = audio_key(lang, txt)
        sys_audio[name] = k
        to_synth.append({
            "key": k,
            "lang": lang,
            "text": txt,
            "voice": "zh-HK-HiuGaaiNeural" if lang == "yue" else "en-GB-HollieNeural",
            "rate": "-12%",
        })

    with open(sys_path, "w", encoding="utf-8") as f:
        json.dump(sys_audio, f, ensure_ascii=False, indent=2)

    asyncio.run(synth_all(to_synth))


if __name__ == "__main__":
    main()
