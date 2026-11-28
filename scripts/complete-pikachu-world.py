"""Restore the complete 2000/2010 multilingual World Collection inventories.

The product's region is not the language printed on its cards. These collections
are an intentional exception to the general EN/JA catalog import policy.
Run --prepare --download, visually review the contact sheets, then --apply.
"""
import argparse, copy, gzip, hashlib, importlib.util, json, pathlib
from zipfile import ZipFile
from PIL import Image, ImageDraw
from catalog_sources import read_registry, write_registry

ROOT = pathlib.Path(__file__).resolve().parent.parent
CACHE = ROOT/'temp/pikachu-world-collection'
SUFFIX = {'en':'', 'ja':'JAP', 'it':'ITA', 'de':'GER', 'fr':'FRA',
          'es':'SPA', 'pt':'POR', 'ko':'KOR', 'pl':'POL', 'nl':'NLD', 'zh-hant':'ZHT'}
LANGUAGES = {'en':'Inglese', 'ja':'Giapponese', 'it':'Italiano', 'de':'Tedesco',
             'fr':'Francese', 'es':'Spagnolo', 'pt':'Portoghese', 'ko':'Coreano',
             'pl':'Polacco', 'nl':'Olandese', 'zh-hant':'Cinese tradizionale'}
REFS = {'english/pikachu-world-collection-2000':'cc_pikachu-world-collection-2000',
        'english/pikachu-world-collection':'cc_pikachu-world-collection',
        'japanese/pikachu-world-collection':'jp_pikachu-world-collection'}
spec = importlib.util.spec_from_file_location('pokemon_import', ROOT/'scripts/complete-pokemon.py')
common = importlib.util.module_from_spec(spec); spec.loader.exec_module(common)
common.CACHE = CACHE

def prepare():
    CACHE.mkdir(parents=True, exist_ok=True)
    c=common.catalog(); registry=read_registry(); products={p['id']:p for p in c['products']}
    by_ref={(a['metadata']['catalogReference']['set'],a['metadata']['catalogReference']['card']):id
            for id,a in registry['cards'].items() if a['metadata'].get('catalogReference')}
    by_id={card['id']:card for card in c['cards']}; rows=[]; images=[]
    with ZipFile(ROOT/'temp/pokemon-completion/cardcorpus-source.zip') as archive:
        for ref,product_id in REFS.items():
            doc=json.loads(archive.read('pokemon-card-dataset-main/v1/sets/'+ref+'.json'))
            product=products[product_id]; year=2000 if ref.endswith('2000') else 2010
            folder='PIKACHU_WORLD_COLLECTION_2000' if year==2000 else 'PIKACHU_WORLD_COLLECTION'+('_JP' if ref.startswith('japanese/') else '')
            for source in doc['cards']:
                language=source['language'].lower(); picture=source['picture']['front']['image']
                id=by_ref.get((ref,source['id']), 'pk-'+product_id+'-'+source['id'])
                old=by_id.get(id)
                name=common.image_number(source['id']) if year==2000 else 'PIKACHU'
                if source['id']=='pikachu-v1' or (source['id']=='pikachu-ja' and year==2010):name+='_BLUE'
                if source['id']=='pikachu-v2':name+='_GREEN'
                if SUFFIX[language]:name+='_'+SUFFIX[language]
                path=f'cards/pokemon/{folder}/{name}.webp'
                label=('Timbro coda di Pikachu' if year==2000 else 'Edizione giapponese' if ref.startswith('japanese/') else 'Edizione internazionale')+' · '+LANGUAGES[language]
                if source['id']=='pikachu-v2':label+=' · Sfondo verde · 7-Eleven'
                elif year==2010 and language=='ja':label+=' · Sfondo blu'
                record={'id':id,'game':'pokemon','name':source.get('englishName') or source['name'],
                        'code':old['code'] if old else product_id+'-'+source['id'],
                        'number':source.get('number',{}).get('short',source['id']),
                        'printedNumber':source.get('number',{}).get('printed',''),
                        'setId':product['setId'],'releaseDate':product['releaseDate'],
                        'rarity':source.get('rarity') or ('Promo' if year==2010 else 'Unknown'),'category':'Pokemon',
                        'isAlternative':False,'variantGroup':id,'variantLabel':label,
                        'illustrator':source['credit'],'types':['Lightning'],
                        'finishes':['normal' if year==2000 else 'holo'],'editions':[]}
                if old and old.get('artworkGroup'):record['artworkGroup']=old['artworkGroup']
                rows.append({'card':record,'productId':product_id,'language':language,'image':path,
                             'pictureId':picture,'sourceSet':ref,'sourceCard':source['id'],
                             'paintingId':(source.get('painting') or {}).get('id')})
                images.append({'id':picture,'url':f'https://img.cardcorpus.com/s1/960/{picture}.avif','image':path})
    assert len(rows)==28
    common.save(CACHE/'import-plan.json',{'rows':rows,'images':images})
    print('World Collection: 9 prints (2000) + 19 regional prints (2010)',flush=True)

def sheets():
    plan=common.read(CACHE/'import-plan.json'); conversion=common.read(CACHE/'conversion-index.json')
    for product_id in REFS.values():
        rows=[r for r in plan['rows'] if r['productId']==product_id]
        sheet=Image.new('RGB',(5*240,((len(rows)+4)//5)*390),'#20232d'); draw=ImageDraw.Draw(sheet)
        for i,row in enumerate(rows):
            im=Image.open(CACHE/conversion[row['pictureId']]['converted']).convert('RGB'); im.thumbnail((230,330))
            x=(i%5)*240; y=(i//5)*390; sheet.paste(im,(x+(240-im.width)//2,y))
            draw.text((x+4,y+335),row['sourceCard']+' / '+row['language'],fill='white')
            draw.text((x+4,y+355),row['card']['illustrator'],fill='white')
        sheet.save(CACHE/(product_id+'.jpg'))

def apply():
    plan=common.read(CACHE/'import-plan.json'); conversion=common.read(CACHE/'conversion-index.json')
    c=common.catalog(); registry=read_registry(); by_id={r['id']:r for r in c['cards']}
    if not (CACHE/'catalog-before.json.gz').exists():
        (CACHE/'catalog-before.json.gz').write_bytes(gzip.compress(json.dumps(c,ensure_ascii=False).encode(),mtime=0))
    old_images=set(); languages={}; evidence=[]
    for row in plan['rows']:
        record=copy.deepcopy(row['card']); info=conversion[row['pictureId']]; assert 'error' not in info
        src=CACHE/info['converted']; assert hashlib.sha256(src.read_bytes()).hexdigest()==info['sha256']
        with Image.open(src) as im:im.load()
        out=ROOT/'public'/row['image']; out.parent.mkdir(parents=True,exist_ok=True)
        if out.exists():
            # Only the three existing preview scans may be replaced at this path.
            previous=by_id.get(record['id'],{})
            assert row['image'] in {v.get('image') for v in previous.get('imageVersions',[previous])} or out.read_bytes()==src.read_bytes(),out
        old=by_id.get(record['id'])
        if old:old_images.update(v['image'] for v in old.get('imageVersions',[old]))
        out.write_bytes(src.read_bytes())
        view={'language':row['language'],'image':row['image'],'width':info['width'],'height':info['height']}
        record.update(image=row['image'],imageLanguage=row['language'],imageWidth=info['width'],imageHeight=info['height'],
                      imageVersions=[view],productVersions=[{'productId':row['productId'],'setId':record['setId'],'languages':[row['language']]}])
        if old:old.clear();old.update(record)
        else:c['cards'].append(record)
        registry['cards'][record['id']]={'game':'pokemon','name':record['name'],'code':record['code'],'setId':record['setId'],
            'metadata':{'catalogReference':{'set':row['sourceSet'],'card':row['sourceCard']},'paintingId':row['paintingId']},
            'versions':[{'image':row['image'],'language':row['language'],'metadata':{'sourceSetId':row['sourceSet'],
                'sourceImageUrl':f"https://img.cardcorpus.com/s1/960/{row['pictureId']}.avif"}}]}
        languages.setdefault(row['productId'],set()).add(row['language'])
        evidence.append({'cardId':record['id'],'sourceSet':row['sourceSet'],'sourceCard':row['sourceCard'],
                         'printedLanguage':row['language'],'sha256':info['sha256']})
    for product in c['products']:
        if product['id'] in languages:
            product['languages']=sorted(languages[product['id']]);product['language']='en' if product['id'].startswith('cc_') else 'ja'
            registry['sets']['pokemon:'+product['id']].update(preview=False,expectedCodes=len(languages[product['id']])+(1 if product['id'].startswith('jp_') else 0))
    for catalog_set in c['sets']:
        related=[p for p in c['products'] if p['game']=='pokemon' and p['setId']==catalog_set['id'] and p['id'] in languages]
        if related:catalog_set['languages']=sorted({lang for p in related for lang in p['languages']})
    # Same Ken Sugimori Pikachu illustration, with blue/green foil backgrounds.
    # The green entry has no painting reference in the source; this association
    # was verified on the native scans and against the World Collection gallery.
    blue_green={row['card']['id'] for row in plan['rows'] if row['paintingId']=='pikachu-yquz' or row['sourceCard']=='pikachu-v2'}
    assert len(blue_green)==3
    group='pk-art-'+hashlib.sha256('|'.join(sorted(blue_green)).encode()).hexdigest()[:16]
    for card in c['cards']:
        if card['id'] in blue_green:card['artworkGroup']=group
    common.write_atomic(ROOT/'public/catalog.js',common.PREFIX+json.dumps(c,ensure_ascii=False,separators=(',',':'))+';\n')
    write_registry(registry,c)
    referenced={v['image'] for card in c['cards'] for v in card.get('imageVersions',[card])}
    for path in old_images-referenced:
        source=ROOT/'public'/path
        (CACHE/('old_'+source.name)).write_bytes(source.read_bytes());source.unlink()
    common.save(CACHE/'verified-prints.json',{'prints':evidence,'policy':'Native printed language; no inferred translations. Nine distinct 2010 illustrations; Japan blue/green are separate versions of the Ken Sugimori artwork. Regional products and 2000 gold tail stamps retain their identities.',
        'references':['https://bulbapedia.bulbagarden.net/wiki/World_Collection_(TCG)',
                      'https://bulbapedia.bulbagarden.net/wiki/Pikachu_World_Collection_(TCG)',
                      'https://www.pkmnprices.com/sets/pikachu-world-collection-promos'],
        'rarityReview':'The 2010 cards have no printed rarity symbol; use the documented promotional collection classification Promo, without inventing printed PW collector numbers.'})
    print('Published all 28 World Collection prints; 3 stable preview IDs retained',flush=True)

if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    for flag in ['prepare','download','sheets','apply']:parser.add_argument('--'+flag,action='store_true')
    args=parser.parse_args()
    if args.prepare:prepare()
    if args.download:common.download()
    if args.sheets:sheets()
    if args.apply:apply()
