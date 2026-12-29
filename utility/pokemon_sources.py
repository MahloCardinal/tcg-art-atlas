"""Apply documented Pokémon move translations to the matching print only."""
import json
from pathlib import Path

sources = json.loads(Path(__file__).with_name('pokemon-sourced.json').read_text(encoding='utf8'))
formulas = json.loads(Path(__file__).with_name('pokemon-formulas.json').read_text(encoding='utf8'))


def apply_sources(records):
    for card_id, card in records.items():
        entries = sources.get(card_id, {})
        adapted = formulas.get(card_id, {})
        if not entries and not adapted:
            continue
        moves = card.get('abilities', []) + card.get('attacks', [])
        if card.get('ancientTrait'):
            moves.append(card['ancientTrait'])
        for move in moves:
            # A matching printed translation always takes precedence over an adaptation.
            template = adapted.get(move['name'])
            if template and template['text'] == move.get('text', ''):
                for field, value in template.items():
                    if field != 'text' and not move.get(field):
                        move[field] = value[0]
            ref = entries.get(move['name'])
            if not ref or ref['text'] != move.get('text', ''):
                continue
            for key in ('nameIt', 'nameFr', 'textIt', 'textFr'):
                if key in ref:
                    move[key] = ref[key][0]


if __name__ == '__main__':
    import argparse
    import csv
    from collections import Counter

    parser = argparse.ArgumentParser()
    parser.add_argument('--missing', type=Path, help='Write a CSV of missing fields without changing the catalog')
    report = parser.parse_args().missing
    gaps = []
    for path in sorted((Path(__file__).resolve().parents[1] / 'public').glob('pokemon-game-*.js')):
        prefix, payload = path.read_text(encoding='utf8').strip().split(']=', 1)
        records = json.loads(payload[:-1])
        if report:
            for key, card in records.items():
                for kind in ('attacks', 'abilities', 'ancientTrait'):
                    items = card.get(kind, [])
                    for move in ([items] if isinstance(items, dict) else items):
                        for field in ('nameIt', 'nameFr', 'textIt', 'textFr'):
                            if not move.get(field) and (field.startswith('name') or move.get('text')):
                                gaps.append((key, kind, move['name'], field, move.get('text', '')))
            continue
        apply_sources(records)
        path.write_text(prefix + ']=' + json.dumps(records, ensure_ascii=False, separators=(',', ':')) + ';\n',
                        encoding='utf8', newline='\n')
    if report:
        report.parent.mkdir(parents=True, exist_ok=True)
        with report.open('w', encoding='utf-8-sig', newline='') as stream:
            writer = csv.writer(stream, delimiter=';')
            writer.writerow(('Stampa', 'Categoria', 'Mossa', 'Campo mancante', 'Testo originale'))
            writer.writerows(sorted(gaps))
        print(len(gaps), dict(Counter(row[3] for row in gaps)))
