#!/usr/bin/env python3
"""
Async generator for all Neural Cantonese (zh-HK-HiuGaaiNeural) & British English (en-GB-HollieNeural)
MP3 audio files for Seedbox Studio (木籽學堂).
"""
import asyncio
import json
import os
import sys
import time
import edge_tts

ROOT = "/home/antigravity/seedbox-studio"
MANIFEST = os.path.join(ROOT, "scripts/audio_manifest.json")
OUT_DIR = os.path.join(ROOT, "audio-library")


async def synth_one(sem: asyncio.Semaphore, item: dict, stats: dict):
    out_path = os.path.join(OUT_DIR, item["key"])
    if os.path.exists(out_path) and os.path.getsize(out_path) > 200:
        stats["skipped"] += 1
        return
    os.makedirs(os.path.dirname(out_path), exist_ok=True)
    rate = "-10%" if item["lang"] == "yue" else "-12%"
    async with sem:
        for attempt in range(4):
            try:
                comm = edge_tts.Communicate(item["text"], item["voice"], rate=rate)
                await comm.save(out_path)
                if os.path.exists(out_path) and os.path.getsize(out_path) > 200:
                    stats["ok"] += 1
                    return
            except Exception as e:
                if attempt == 3:
                    stats["fail"] += 1
                    print(f"FAIL {item['key']} ({item['text'][:20]}): {e}", file=sys.stderr)
                    return
                await asyncio.sleep(0.8 * (attempt + 1))


async def main():
    with open(MANIFEST, "r", encoding="utf-8") as f:
        items = json.load(f)
    total = len(items)
    stats = {"ok": 0, "skipped": 0, "fail": 0}
    sem = asyncio.Semaphore(14)
    t0 = time.time()

    batch_size = 150
    for i in range(0, total, batch_size):
        batch = items[i : i + batch_size]
        await asyncio.gather(*(synth_one(sem, it, stats) for it in batch))
        done = stats["ok"] + stats["skipped"] + stats["fail"]
        elapsed = time.time() - t0
        print(f"Progress: {done}/{total} (ok={stats['ok']}, skip={stats['skipped']}, fail={stats['fail']}) in {elapsed:.1f}s", flush=True)

    print(f"DONE: {stats}", flush=True)


if __name__ == "__main__":
    asyncio.run(main())
