"""Optional, reproducible artwork comparison. Requires Pillow and numpy.

Produces candidates, never edits the public catalogue or assigns prices.
Usage: python scripts/cardmarket-associate.py temp
Input: references.json from cardmarket-images.mjs and price-local.json.
All downloaded previews and diagnostic results stay in the supplied directory.
"""
import concurrent.futures
from collections import Counter
import io
import json
import math
from pathlib import Path
import sys
import urllib.request

import numpy as np
from PIL import Image, ImageOps, ImageDraw

ROOT = Path(__file__).resolve().parents[1]
WORK = Path(sys.argv[1] if len(sys.argv) > 1 else ROOT / 'temp').resolve()
WORK.mkdir(parents=True, exist_ok=True)
REFS = [ref for ref in json.loads((WORK / 'references.json').read_text(encoding='utf-8')) if ref.get('image')]
CARDS = json.loads((WORK / 'price-local.json').read_text(encoding='utf-8'))
C = np.cos(np.outer(np.arange(8), 2 * np.arange(32) + 1) * math.pi / 64)


def feature(file):
    with Image.open(file) as im:
        w, h = im.size
        im = im.convert('RGB').crop((round(w * .06), round(h * .11), round(w * .94), round(h * .63))).resize((32, 32), Image.Resampling.LANCZOS)
        pixels = np.asarray(im, dtype=np.float32)
    values = (C @ pixels.mean(axis=2) @ C.T).flatten()
    return values > np.median(values[1:]), pixels


def download(ref):
    url = ref['image']
    if not url.startswith('https://holotrends.com/'):
        raise ValueError('Unexpected reference origin')
    file = WORK / ('reference_' + str(ref['idProduct']) + '.webp')
    if not file.exists():
        for attempt in range(3):
            try:
                with urllib.request.urlopen(urllib.request.Request(url, headers={'User-Agent': 'Mozilla/5.0'}), timeout=45) as response:
                    data = response.read()
                with Image.open(io.BytesIO(data)) as im:
                    im.verify()
                file.write_bytes(data)
                break
            except Exception:
                if attempt == 2:
                    raise
    return ref['idProduct'], feature(file)


features = {}
with concurrent.futures.ThreadPoolExecutor(max_workers=8) as pool:
    for i, (identifier, value) in enumerate(pool.map(download, REFS), 1):
        features[identifier] = value
        if i % 250 == 0:
            print('Reference previews:', i, '/', len(REFS), flush=True)

matches = []
for card in CARDS:
    views = card.get('imageVersions', [{'image': card['image'], 'language': card['imageLanguage']}])
    # Market previews often show a Japanese scan even in the international edition.
    # Compare only translations already paired in this local card, never other variants.
    local_features = [(view['language'], feature(ROOT / 'public' / view['image'])) for view in views]
    for product in card['productVersions']:
        product_id = product['productId']
        candidates = [ref for ref in REFS if ref['productId'] == product_id and ref['code'] == card['code']]
        if not any(ref['productId'] == product_id for ref in REFS):
            continue
        for view in views:
            if view['language'] not in product['languages']:
                continue
            scored = []
            for ref in candidates:
                if ref['language'] != view['language']:
                    continue
                other_hash, other_pixels = features[ref['idProduct']]
                comparisons = []
                for scan_language, (hashed, pixels) in local_features:
                    h = int(np.count_nonzero(hashed != other_hash))
                    mae = float(np.abs(pixels - other_pixels).mean())
                    comparisons.append({'h': h, 'mae': round(mae, 3), 'score': round(h + mae / 5, 3), 'scanLanguage': scan_language})
                scored.append({**ref, **min(comparisons, key=lambda x: x['score'])})
            scored.sort(key=lambda x: x['score'])
            matches.append({'cardId': card['id'], 'productId': product_id, 'language': view['language'], 'code': card['code'], 'label': card.get('variantLabel'), 'image': view['image'], 'candidates': scored[:4]})

(WORK / 'cardmarket-image-candidates.json').write_text(json.dumps(matches, ensure_ascii=False, indent=2), encoding='utf-8')
print('Scans compared:', len(matches), '; automatic assignments: 0', flush=True)

# Recreate the visual review material on any PC; no diagnostic image is needed in Git.
counts = Counter((row['productId'], row['language'], row['candidates'][0]['idProduct']) for row in matches if row['candidates'])
review = [row for row in matches if row['candidates'] and (
    row['candidates'][0]['score'] >= 25
    or counts[(row['productId'], row['language'], row['candidates'][0]['idProduct'])] > 1
    or (len(row['candidates']) > 1 and row['candidates'][1]['score'] - row['candidates'][0]['score'] < 4)
)]
for start in range(0, len(review), 24):
    sheet = Image.new('RGB', (1400, 6 * 248), 'white')
    draw = ImageDraw.Draw(sheet)
    for i, row in enumerate(review[start:start + 24]):
        left, top = i % 4 * 350, i // 4 * 248
        draw.text((left + 3, top), f"{start+i} {row['productId']} {row['language']} {row['cardId']}", fill='black')
        files = [ROOT / 'public' / row['image']] + [WORK / f"reference_{ref['idProduct']}.webp" for ref in row['candidates'][:2]]
        for j, file in enumerate(files):
            with Image.open(file) as im:
                thumb = ImageOps.contain(im.convert('RGB'), (110, 185))
            sheet.paste(thumb, (left + j * 115, top + 22))
            label = 'LOCAL' if j == 0 else str(row['candidates'][j - 1]['idProduct'])
            draw.text((left + j * 115, top + 210), label, fill='black')
    sheet.save(WORK / f'cardmarket-review-{start//24}.jpg')
print('Review cases:', len(review), flush=True)
