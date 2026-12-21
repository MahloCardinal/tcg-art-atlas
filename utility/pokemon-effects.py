"""python utility/pokemon-effects.py temp/pkdata.zip (PokemonTCG/pokemon-tcg-data master archive)."""
import collections, json, re, sys, unicodedata, zipfile
from pathlib import Path
root=Path(__file__).resolve().parents[1]/'public'
def norm(s):
    return re.sub('[^a-z0-9]','',unicodedata.normalize('NFKD',str(s).lower().replace('♀','female').replace('♂','male')))
def read(path):
    return json.loads(z.read('pokemon-tcg-data-master/'+path+'.json'))
def payload(path):
    return json.loads((root/path).read_text(encoding='utf-8-sig').strip().split(']=',1)[1][:-1])
z=zipfile.ZipFile(sys.argv[1])
sets=read('sets/en')
catalog=json.loads((root/'catalog.js').read_text(encoding='utf-8-sig').strip().split('=',1)[1][:-1])
local={x['id']:x for x in catalog['sets'] if x['game']=='pokemon'}
mapping={}
for k,s in local.items():
    if s.get('language')=='ja':continue
    choices=[x for x in sets if x['id']==k] or [x for x in sets if norm(x['name'])==norm(s['name']) or norm(x['name'])==norm(k)]
    if not choices:choices=[x for x in sets if x['releaseDate'].replace('/','-')==s.get('releaseDate')]
    if len(choices)==1:mapping[k]=choices[0]['id']
cards={}
def card_number(value):
    return re.sub(r'^([a-z]*)0+(?=[0-9])',r'\1',str(value).lower())
by_folder=collections.defaultdict(set)
for item in sets:
    k=item['id']
    by_folder[norm(item['name'])].add(k)
    if re.fullmatch(r'ex\d+',k):by_folder[norm('EX '+item['name'])].add(k)
by_folder.update({'svblackstarpromos':{'svp'},'megaevolutionbaseset':{'me1'},'championspath':{'swsh35'}})
subsets={'hiddenfates':'sma','shiningfates':'swsh45sv','crownzenith':'swsh12pt5gg','astralradiance':'swsh10tg','brilliantstars':'swsh9tg','lostorigin':'swsh11tg','silvertempest':'swsh12tg'}
for k in sorted({s['id'] for s in sets}):
    if 'pokemon-tcg-data-master/cards/en/'+k+'.json' not in z.namelist():continue
    for c in read('cards/en/'+k):
        cards[k,card_number(c['number'])]=c
regional_names=collections.defaultdict(list)
for (k,num),row in cards.items():regional_names[k,norm(row['name'])].append(row)
signatures=collections.defaultdict(set)
names=collections.defaultdict(set)
hits=0
rules={}
by_image={}
all_cards=[]
for f in catalog['cardFiles']:
    if f['game']!='pokemon':continue
    for c in payload(f['file']):
        key='pokemon:'+(c.get('artworkGroup') or c['code'])
        all_cards.append(c)
        regional={'POKEMON_CARD_151_JP':'sv3pt5','JAPANESE_BLACK_BOLT_JP':'zsv10pt5','JAPANESE_WHITE_FLARE_JP':'rsv10pt5','POKEMON_GO_JP':'pgo','NIGHT_WANDERER_JP':'sv6pt5','SHINING_LEGENDS_JP':'sm35','DRAGON_STORM_JP':'sm75'}
        jp=regional.get(c['image'].split('/')[-2]) if c.get('imageLanguage')=='ja' else None
        if c.get('imageLanguage')!='en' and not jp:continue
        names[key].add(norm(c['name']))
        folder=norm(c['image'].split('/')[-2])
        number=card_number(c.get('number',''))
        candidates=by_folder.get(folder,set())
        if len(candidates)!=1:candidates={mapping.get(c['setId'])}
        if folder in subsets:candidates=candidates|{subsets[folder]}
        if c.get('checklistId'):candidates={c['checklistId']}
        if jp:candidates={jp}
        matches=[cards[k,number] for k in candidates if (k,number) in cards and norm(c['name'])==norm(cards[k,number]['name'])]
        d=matches[0] if len(matches)==1 else None
        if jp and not d:
            # Alternate numbering: accept only a single gameplay profile for the
            # named Pokémon in the corresponding international expansion.
            choices=[row for row in regional_names.get((jp,norm(c['name'])),[]) if row.get('supertype')=='Pokémon']
            if choices and len({json.dumps([r.get(k) for k in ('hp','types','subtypes','abilities','attacks','rules','weaknesses','resistances','retreatCost')],sort_keys=True) for r in choices})==1:d=choices[0]
        if not d or norm(c['name'])!=norm(d['name']):continue
        if d.get('supertype')=='Pokémon':
            rules[c['id']]={k:d[k] for k in ('subtypes','types','hp','abilities','attacks','weaknesses','resistances','convertedRetreatCost','rules','ancientTrait') if k in d}
            by_image[c['image']]=c['id']
        if not any(d.get(x) for x in ['attacks','abilities','rules','ancientTrait']):continue
        fields=['name','supertype','subtypes','hp','types','evolvesFrom','rules','abilities','attacks','weaknesses','resistances','retreatCost','ancientTrait']
        sig={field:d.get(field) for field in fields}
        sig['name']=norm(d['name'])
        signatures[key].add(json.dumps(sig,sort_keys=True))
        hits+=1
groups=collections.defaultdict(list)
for key,sigs in signatures.items():
    if len(sigs)==1 and len(names[key])==1:groups[next(iter(sigs))].append(key)
out=[sorted(g) for g in groups.values() if len(g)>1]
(root/'pokemon-effects.js').write_text('globalThis.PK_EFFECT_GROUPS='+json.dumps(sorted(out),separators=(',',':'))+';\n',encoding='utf8')
print('Matched records',hits,'cross-art groups',len(out),'artworks',sum(map(len,out)))

# Additional verified printings. A direct upstream match takes precedence.
supplement=json.loads(Path(__file__).with_name('pokemon-supplement.json').read_text(encoding='utf8'))
for c in all_cards:
    if c['id'] in supplement and c.get('category')=='Pokemon':
        rules.setdefault(c['id'],supplement[c['id']]['rule'])

# Resolve paired scans without inferring gameplay from the name alone.
parts=collections.defaultdict(dict)
index={}
# Match the popup key, including cross-art equivalents. Never use name alone.
aliases={key:g[0] for g in out for key in g}
def group(c):
    k='pokemon:'+(c.get('artworkGroup') or c['code'])
    return aliases.get(k,k)
known={}
sources=collections.defaultdict(dict)
for c in all_cards:
    linked={by_image[v['image']] for v in c.get('imageVersions',[]) if v['image'] in by_image}
    ref=c['id'] if c['id'] in rules else next(iter(linked)) if len(linked)==1 else None
    if not ref:continue
    known[c['id']]=ref
    sources[group(c)].setdefault(json.dumps(rules[ref],sort_keys=True),ref)
print('Multiple gameplay signatures',sum(len(v)>1 for v in sources.values()))
by_id={c['id']:c for c in all_cards}
for c in all_cards:
    options=sources[group(c)]
    ref=known.get(c['id'])
    if not ref and c.get('category')=='Pokemon':
        if len(options)==1:ref=next(iter(options.values()))
        elif options:
            # Same illustration can be reissued with different attacks (e.g. Evolutions).
            sibling=c['id'].split('-v-unlimited-')[0]
            if known.get(sibling) in options.values():ref=known[sibling]
            if not ref:
                prefixes={'pk-cc_2008-world-championships-deck-intimidation-10':'pk-cc_ex-crystal-guardians-10','pk-cc_pokemon-tcg-classic-blastoise-001':'pk-BASE_SET-63',
                          'pk-cc_pokemon-tcg-classic-charizard-001':'pk-BASE_SET-46',
                          'pk-jp_promo-card-pack-25th-anniversary-edition-001':'pk-BASE_SET-4',
                          'pk-cc_pikachu-world-collection-2000-25':'pk-cc_rising-rivals-113',
                          'pk-lc-s':'pk-lc-', 'pk-jp-web1-':('pk-BASE_SET-','pk-TEAM_ROCKET-'),
                          'pk-cc_2012-world-championships-deck-terraki-mewtwo-':'pk-cc_next-destinies-',
                          'pk-cc_trainer-deck-':'pk-BASE_SET-', 'pk-jp_intro-pack':'pk-BASE_SET-',
                          'pk-cc_first-partner-collector-s-binder-58':'pk-BASE_SET-',
                          'pk-cc_pikachu-world-collection-2000-58':'pk-BASE_SET-'}
                prefix=next((v for k,v in prefixes.items() if c['id'].startswith(k)),())
                matches=[v for v in options.values() if v.startswith(prefix) and by_id[v]['name']==c['name']]
                if len(matches)==1:ref=matches[0]
    if not ref and c.get('regionalSourceId'):ref=known.get(c['regionalSourceId'])
    if not ref:continue
    part=sum(ref.encode())%16
    parts[part][ref]=rules[ref]
    index[c['id']]=[part,ref]
def write(name,variable,data):
    (root/(name+'.js')).write_text(variable+'='+json.dumps(data,ensure_ascii=False,separators=(',',':'))+';\n',encoding='utf8')
write('pokemon-game','globalThis.PK_INDEX',index)
for part,data in parts.items():
    write('pokemon-game-'+str(part),'(globalThis.PK_RULES ||= {})['+str(part)+']',data)
print('Pokemon rules',len(rules),'linked records',len(index))
