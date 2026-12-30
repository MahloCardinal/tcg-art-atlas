"""Apply documented Pokémon move translations to the matching print only."""
import json
from pathlib import Path

sources = json.loads(Path(__file__).with_name('pokemon-sourced.json').read_text(encoding='utf8'))
formulas = json.loads(Path(__file__).with_name('pokemon-formulas.json').read_text(encoding='utf8'))


def apply_sources(records):
    # Upstream transcription errors checked against the English and Italian scans.
    for key, name, wrong, printed in (
        ('pk-cc_call-of-legends-39', 'Swords Dance', 'base damage is 80.', 'base damage is 60.'),
        ('pk-cc_pop-series-6-14', 'Ember', 'If heads discard', 'If tails, discard'),
    ):
        for attack in records.get(key, {}).get('attacks', []):
            if attack['name'] == name:
                attack['text'] = attack['text'].replace(wrong, printed)
    # Heracross-EX already has the two-Prize rule in the card rules.
    for attack in records.get('pk-cc_furious-fists-4', {}).get('attacks', []):
        if attack['name'] == 'Giga Power':
            for field in ('text', 'textFr'):
                if field in attack:
                    attack[field] = attack[field].partition(' | ')[0]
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


def japanese_only(public):
    """Exclude international reprints, including those sharing a Japanese rule record."""
    manifest = json.loads((public / 'catalog.js').read_text(encoding='utf8').strip().split('=', 1)[1][:-1])
    index = json.loads((public / 'pokemon-game.js').read_text(encoding='utf8').strip().split('=', 1)[1][:-1])
    candidates, international = {}, set()
    for chunk in manifest['cardFiles']:
        if chunk['game'] != 'pokemon':
            continue
        payload = (public / chunk['file']).read_text(encoding='utf8').strip().split(']=', 1)[1]
        for card in json.loads(payload[:-1]):
            key = card['id']
            group = card.get('variantGroup') or key
            languages = {card.get('imageLanguage')} | {v['language'] for v in card.get('imageVersions', [])}
            if key.startswith(('pk-jp_', 'pk-jp-')) and languages == {'ja'}:
                candidates[key] = group
            else:
                international.update((group, index.get(key, [None, key])[1]))
    return {k for k, group in candidates.items() if k not in international and group not in international}


if __name__ == '__main__':
    import argparse
    import csv
    from collections import Counter

    parser = argparse.ArgumentParser()
    parser.add_argument('--missing', type=Path, help='Write a CSV of missing fields without changing the catalog')
    parser.add_argument('--english-fallback', type=Path, help='Separate prints without a local edition from --missing')
    args = parser.parse_args()
    report = args.missing
    if args.english_fallback and (not report or report.resolve() == args.english_fallback.resolve()):
        parser.error('--english-fallback requires a separate --missing CSV')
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
    if args.english_fallback:
        jp = japanese_only(Path(__file__).resolve().parents[1] / 'public')
        fallback, pending = [], []
        for row in gaps:
            key, _, _, field, _ = row
            reason = ''
            if field.startswith('name') and row[2] == '________':
                reason = 'Nome da compilare sulla carta'
            elif key.startswith(('pk-jp-VS1-', 'pk-jp_vending-sheet-')):
                reason = 'Espansione esclusivamente giapponese'
            elif key in jp:
                reason = 'Solo giapponese nel catalogo'
            elif key.startswith(('pk-gym1-', 'pk-gym2-', 'pk-lc-', 'pk-cc_ex-team-rocket-returns-',
                                 'pk-cc_pokemon-tcg-classic-')):
                reason = 'Set non pubblicato in italiano o francese'
            elif key in ('pk-cc_miscellaneous-promos-ancient-mew',
                         'pk-cc_miscellaneous-promos-009',
                         'pk-cc_miscellaneous-promos-articuno-moltres-and-zapdos',
                         'pk-cc_miscellaneous-promos-shadow-lugia',
                         'pk-cc_miscellaneous-promos-zoroark-and-legendary-pokemon',
                         'pk-cc_miscellaneous-promos-zorua-and-celebi',
                         'pk-cc_me-black-star-promos-131',
                         'pk-cc_me-black-star-promos-no-500',
                         'pk-cc_sv-black-star-promos-213',
                         'pk-cc_miscellaneous-promos-tpci01-doug-ferguson-gx',
                         'pk-cc_miscellaneous-promos-tpci01-ishihara-gx'):
                reason = 'Promo speciale priva di stampa localizzata'
            elif field.endswith('It') and key in ('pk-cc_miscellaneous-promos-raikou-entei-suicune',
                                                   'pk-cc_pokemon-rumble-4'):
                reason = 'Prodotto non pubblicato in italiano'
            elif field.endswith('It') and key in (
                    'pk-cc_nintendo-black-star-promos-001', 'pk-cc_nintendo-black-star-promos-002',
                    'pk-cc_miscellaneous-promos-reshiram-zekrom-kyurem',
                    'pk-cc_miscellaneous-promos-tornadus-thundurus-landorus',
                    'pk-cc_best-of-game-4', 'pk-cc_best-of-game-6', 'pk-cc_best-of-game-7'):
                reason = 'Stampa italiana non documentata nei repertori consultati'
            elif field.endswith('It') and key.startswith(('pk-cc_supreme-victors-', 'pk-cc_ex-power-keepers-')):
                reason = 'Set non pubblicato in italiano'
            if reason:
                fallback.append((*row, reason))
            else:
                pending.append(row)
        gaps = pending
        args.english_fallback.parent.mkdir(parents=True, exist_ok=True)
        with args.english_fallback.open('w', encoding='utf-8-sig', newline='') as stream:
            writer = csv.writer(stream, delimiter=';')
            writer.writerow(('Stampa', 'Categoria', 'Mossa', 'Campo', 'Testo originale', 'Motivo'))
            writer.writerows(sorted(fallback))
        print('English fallback:', len(fallback), dict(Counter(row[-1] for row in fallback)))
    if report:
        report.parent.mkdir(parents=True, exist_ok=True)
        with report.open('w', encoding='utf-8-sig', newline='') as stream:
            writer = csv.writer(stream, delimiter=';')
            writer.writerow(('Stampa', 'Categoria', 'Mossa', 'Campo mancante', 'Testo originale'))
            writer.writerows(sorted(gaps))
        print(len(gaps), dict(Counter(row[3] for row in gaps)))
