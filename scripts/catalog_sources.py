"""Small compressed source index for offline catalog maintenance; never shipped to the browser."""
from pathlib import Path
from collections import defaultdict
import gzip,json,re,unicodedata
ROOT=Path(__file__).resolve().parent.parent
FILE=ROOT/'scripts/catalog-sources.json.gz'
PREFIX='globalThis.TCG_ART_ATLAS_CATALOG='
def public_catalog():return json.loads((ROOT/'public/catalog.js').read_text('utf8')[len(PREFIX):].rstrip(';\n'))

def canonical_illustrator(value,catalog):
    clean=' '.join((value or '').split())
    def key(name):return ''.join(c for c in unicodedata.normalize('NFD',name) if not unicodedata.combining(c)).lower()
    return next((name for alias,name in catalog.get('illustratorAliases',{}).items() if key(alias)==key(clean)),clean)
def read_registry():
    data=json.loads(gzip.decompress(FILE.read_bytes()));c=public_catalog();refs=data['sourceSets'];cards={};groups=defaultdict(list)
    for card in c['cards']:
        ref=data['cards'].get(card['id']);metadata={}
        op=data.get('onepiece',{}).get(card['id'],{})
        if op.get('prints'):metadata['printSources']=op['prints']
        if ref:
            metadata={'paintingId':ref[2]}
            if ref[0] is not None:metadata['catalogReference']={'set':refs[ref[0]],'card':ref[1]}
        versions=[]
        for view in card.get('imageVersions',[{'image':card['image'],'language':card['imageLanguage']}]):
            scan=data.get('scans',{}).get(view['image']);meta={}
            if scan:meta={'sourceImageUrl':'https://img.cardcorpus.com/s1/960/'+scan[0]+'.avif','sourceSetId':refs[scan[1]]}
            if view['image'] in op.get('images',{}):meta=dict(zip(['sourceUrl','sourceImageUrl'],op['images'][view['image']]))
            versions.append({'image':view['image'],'language':view['language'],'metadata':meta})
        cards[card['id']]={'game':card['game'],'name':card['name'],'code':card['code'],'setId':card['setId'],'issues':[],'versions':versions,'metadata':metadata}
        if card.get('artworkGroup'):groups[card['artworkGroup']].append(card['id'])
    sets={key:{'sourceUrl':'https://pokemon.cardcorpus.com/v1/sets/'+refs[value[0]]+'.json' if value[0] is not None else '', 'preview':value[1],**({'expectedCodes':value[2]} if len(value)>2 and value[2] is not None else {})} for key,value in data['sets'].items()}
    for s in c['sets']:sets.setdefault(s['game']+':'+s['id'],{'preview':False,'sourceUrl':''})
    notes=json.loads((ROOT/'CARD_NOTES.json').read_text('utf8'))
    return {'cards':cards,'sets':sets,'pokemonCompletionBatches':data.get('batches',{}),'pokemonArtworkGrouping':{'groups':[{'id':id,'cardIds':ids} for id,ids in groups.items()],'visualEvidence':[],'referenceEvidence':[],'manualEvidence':data.get('rejectedPairs',[]),'batches':data.get('artworkBatches',{})},'userObservations':notes}
def write_registry(registry,catalog=None):
    c=catalog or public_catalog();refs=[];ref_indices={}
    def index(ref):
        if ref not in ref_indices:ref_indices[ref]=len(refs);refs.append(ref)
        return ref_indices[ref]
    cards={};scans={};onepiece={}
    for card in c['cards']:
        audit=registry['cards'].get(card['id'],{});metadata=audit.get('metadata',{});ref=metadata.get('catalogReference')
        if card['game']=='onepiece':
            prints=[{k:v for k,v in row.items() if k in {'region','setId','printingId','sourceUrl','referenceImageUrl'}} for row in metadata.get('printSources',[])]
            images={row['image']:[row.get('metadata',{}).get('sourceUrl',''),row.get('metadata',{}).get('sourceImageUrl','')] for row in audit.get('versions',[])}
            onepiece[card['id']]={'prints':prints,'images':images};continue
        if ref or metadata.get('paintingId'):cards[card['id']]=[index(ref['set']) if ref else None,ref['card'] if ref else '',metadata.get('paintingId')]
        for view in audit.get('versions',[]):
            meta=view.get('metadata',{});url=meta.get('sourceImageUrl','');match=re.search(r'/s1/\d+/([a-zA-Z0-9]+)\.',url)
            source=meta.get('sourceSetId') or ref and ref['set']
            if match and source:scans[view['image']]=[match[1],index(source)]
    sets={}
    for key,audit in registry['sets'].items():
        url=audit.get('sourceUrl','');match=re.search(r'/sets/(.+)\.json$',url)
        sets[key]=[index(match[1]) if match else None,bool(audit.get('preview')),audit.get('expectedCodes')]
    data={'schemaVersion':1,'sourceSets':refs,'sets':sets,'cards':cards,'scans':scans,'onepiece':onepiece,'batches':registry.get('pokemonCompletionBatches',{}),'artworkBatches':registry.get('pokemonArtworkGrouping',{}).get('batches',{}),'rejectedPairs':[v for v in registry.get('pokemonArtworkGrouping',{}).get('manualEvidence',[]) if not v.get('accepted',True)]}
    # Full image-comparison evidence lives in private cache; retain only batch identity here.
    data['artworkBatches']={key:{k:v for k,v in value.items() if k in {'reviewedAt','importedCardIds','groups','linkedRecords'}} for key,value in data['artworkBatches'].items()}
    pending=FILE.with_name(FILE.name+'.pending');pending.write_bytes(gzip.compress(json.dumps(data,ensure_ascii=False,separators=(',',':')).encode(),compresslevel=9,mtime=0));pending.replace(FILE)
    return len(cards),FILE.stat().st_size
