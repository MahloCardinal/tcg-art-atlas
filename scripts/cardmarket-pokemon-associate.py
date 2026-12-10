"""Read-only comparison of local Pokemon scans with original CM product images.

Requires Pillow and numpy. Input: pokemon-image-input.json in the work directory,
with cards and references (productId, nameKey, image/file, idProduct).
Produces diagnostic candidates and review sheets, never bindings or prices.
Usage: python scripts/cardmarket-pokemon-associate.py temp
"""
import json
import math
from collections import defaultdict
from pathlib import Path
import sys

import numpy as np
from PIL import Image, ImageOps, ImageDraw

ROOT = Path(__file__).resolve().parents[1]
WORK = Path(sys.argv[1] if len(sys.argv) > 1 else ROOT / 'temp').resolve()
C = np.cos(np.outer(np.arange(8), 2 * np.arange(32) + 1) * math.pi / 64)


def feature(file):
    with Image.open(file) as original:
        im = original.convert('RGB')
    # CM BREAK scans are landscape; local scans store the same card vertically.
    if im.width > im.height:
        im = im.transpose(Image.Transpose.ROTATE_90)
    w, h = im.size
    result = []
    # Keep the lower-right illustration stamp separate from the artwork score:
    # glare can alter the full scan while the event mark identifies the printing.
    for box in [(0.08, .13, .92, .54), (.03, .025, .97, .975), (.06, .52, .94, .88), (.60, .40, .96, .57)]:
        a, b, c, d = box
        patch = im.crop((round(w*a), round(h*b), round(w*c), round(h*d))).resize((32, 32), Image.Resampling.LANCZOS)
        pixels = np.asarray(patch, dtype=np.float32)
        values = (C @ pixels.mean(axis=2) @ C.T).flatten()
        result.append((values > np.median(values[1:]), pixels))
    return result


def distance(first, second):
    parts = []
    for (a, x), (b, y) in zip(first, second):
        h = int(np.count_nonzero(a != b))
        mae = float(np.abs(x-y).mean())
        parts.append((h, mae))
    return {'art': parts[0][0], 'full': parts[1][0], 'text': parts[2][0], 'stamp': parts[3][0],
            'score': round(parts[0][0] + parts[1][0]*.45 + parts[2][0]*.25 + parts[0][1]/8 + parts[1][1]/16, 3)}


def main():
    data = json.loads((WORK/'pokemon-image-input.json').read_text(encoding='utf-8'))
    refs = data['references']
    features, groups = {}, defaultdict(list)
    for ref in refs:
        if ref['idProduct'] not in features:
            features[ref['idProduct']] = feature(ref['file'])
        groups[(ref['productId'], ref['nameKey'])].append(ref)
    matches, local_features = [], {}
    for i, card in enumerate(data['cards']):
        if card['image'] not in local_features:
            local_features[card['image']] = feature(ROOT/'public'/card['image'])
        local = local_features[card['image']]
        candidates = [{**ref, **distance(local, features[ref['idProduct']])}
                      for ref in groups[(card['productId'], card['nameKey'])]]
        candidates.sort(key=lambda c: c['score'])
        matches.append({**card, 'candidates': candidates[:4]})
        if (i+1) % 500 == 0:
            print('Scansioni confrontate:', i+1, flush=True)
    (WORK/'pokemon-image-candidates.json').write_text(json.dumps(matches, ensure_ascii=False, indent=2), encoding='utf-8')
    review = [r for r in matches if r['candidates'] and (
        r['candidates'][0]['score'] >= 32 or r['candidates'][0]['art'] >= 20
        or len(r['candidates']) > 1 and r['candidates'][1]['score']-r['candidates'][0]['score'] < 5
        or '-v-' in r['cardId'])]
    (WORK/'pokemon-image-review.json').write_text(json.dumps(review, ensure_ascii=False, indent=2), encoding='utf-8')
    for start in range(0, len(review), 24):
        sheet = Image.new('RGB', (1600, 6*248), 'white')
        draw = ImageDraw.Draw(sheet)
        for i, row in enumerate(review[start:start+24]):
            x, y = i%4*400, i//4*248
            draw.text((x+3,y), f"{start+i} {row['cardId']}", fill='black')
            images = [(ROOT/'public'/row['image'], 'LOCAL')]+[(Path(ref['file']), f"{ref['idProduct']} {ref['score']} stamp:{ref['stamp']}") for ref in row['candidates'][:2]]
            for j, (file, label) in enumerate(images):
                with Image.open(file) as im:
                    thumb = ImageOps.contain(im.convert('RGB'), (125, 185))
                sheet.paste(thumb, (x+j*132, y+20))
                draw.text((x+j*132,y+210), label, fill='black')
        sheet.save(WORK/f'pokemon-review-{start//24}.jpg')
    print(json.dumps({'scans': len(matches), 'review': len(review), 'automaticAssignments': 0}), flush=True)


if __name__ == '__main__':
    main()
