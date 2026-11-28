"""Complete Pokemon set previews from cached CardCorpus inventories, with resumable scans.
Use --prepare, --download, --apply in order; source snapshots and old assets are retained.
"""
from __future__ import annotations
import argparse,collections,concurrent.futures,copy,hashlib,io,json,pathlib,re,shutil,threading,time
import requests
from zipfile import ZipFile
from catalog_sources import read_registry,write_registry,canonical_illustrator,FILE as SOURCE_FILE
from datetime import date
TODAY=date.today().isoformat()
from PIL import Image
ROOT=pathlib.Path(__file__).resolve().parent.parent
SHARED_CACHE=ROOT/'temp/pokemon-completion'
CACHE=SHARED_CACHE
BATCH_ID='2002-2003-next-ten'
LIMIT=10
PRODUCTS=False
PREFIX='globalThis.TCG_ART_ATLAS_CATALOG='
BASE='https://pokemon.cardcorpus.com/v1/'
TCG_SETS={'english/aquapolis':'ecard2','english/skyridge':'ecard3',**{'english/'+slug:'ex'+str(i) for i,slug in enumerate(['ex-ruby-sapphire','ex-sandstorm','ex-dragon','ex-team-magma-vs-team-aqua','ex-hidden-legends','ex-firered-leafgreen','ex-team-rocket-returns','ex-deoxys','ex-emerald','ex-unseen-forces','ex-delta-species','ex-legend-maker','ex-holon-phantoms','ex-crystal-guardians','ex-dragon-frontiers','ex-power-keepers'],1)},'english/nintendo-black-star-promos':'np',**{'english/'+slug:'dp'+str(i) for i,slug in enumerate(['diamond-pearl','mysterious-treasures','secret-wonders','great-encounters','majestic-dawn','legends-awakened','stormfront'],1)},'english/diamond-pearl-black-star-promos':'dpp',**{'english/'+slug:'pl'+str(i) for i,slug in enumerate(['platinum','rising-rivals','supreme-victors','arceus'],1)},**{'english/'+slug:'hgss'+str(i) for i,slug in enumerate(['heartgold-soulsilver','unleashed','undaunted','triumphant'],1)},'english/heartgold-soulsilver-black-star-promos':'hsp','english/black-white':'bw1','english/emerging-powers':'bw2','english/noble-victories':'bw3','english/next-destinies':'bw4','english/dark-explorers':'bw5','english/dragons-exalted':'bw6','english/call-of-legends':'col1','english/black-white-black-star-promos':'bwp'}
LOCK=threading.Lock()
DOWNLOAD_HTTP=threading.local()
SOURCE_ARCHIVE=None
TCG_SETS.update({'english/'+slug:'bw'+str(i) for i,slug in enumerate(['boundaries-crossed','plasma-storm','plasma-freeze','plasma-blast','legendary-treasures'],7)})
TCG_SETS.update({'english/'+slug:'xy'+str(i) for i,slug in enumerate(['xy-base-set','flashfire','furious-fists','phantom-forces','primal-clash','roaring-skies','ancient-origins'],1)})
TCG_SETS.update({'english/xy-black-star-promos':'xyp'})
TCG_SETS.update({'english/'+slug:'xy'+str(i) for i,slug in enumerate(['breakthrough','breakpoint','fates-collide','steam-siege','evolutions'],8)})
TCG_SETS.update({'english/'+slug:'sm'+str(i) for i,slug in enumerate(['sun-moon','guardians-rising','burning-shadows'],1)})
TCG_SETS.update({'english/generations':'g1','english/sun-moon-black-star-promos':'smp'})
TCG_SETS['english/sm-black-star-promos']='smp'
TCG_SETS.update({'english/crimson-invasion':'sm4','english/shining-legends':'sm35'})
TCG_SETS.update({'english/'+slug:'sm'+str(i) for i,slug in enumerate(['ultra-prism','forbidden-light','celestial-storm','lost-thunder','team-up','unbroken-bonds','unified-minds','cosmic-eclipse'],5)})
TCG_SETS.update({'english/dragon-majesty':'sm75','english/hidden-fates':'sm115','english/detective-pikachu':'det1'})
TCG_SETS.update({'english/'+slug:'swsh'+str(i) for i,slug in enumerate(['sword-shield','rebel-clash','darkness-ablaze','vivid-voltage','battle-styles','chilling-reign','evolving-skies','fusion-strike','brilliant-stars','astral-radiance','lost-origin','silver-tempest'],1)})
TCG_SETS.update({'english/champion-s-path':'swsh35','english/shining-fates':'swsh45','english/celebrations':'cel25','english/crown-zenith':'swsh12pt5','english/swsh-black-star-promos':'swshp'})
TCG_SUBSETS={'english/'+slug:['swsh'+str(i)+'tg'] for i,slug in enumerate(['brilliant-stars','astral-radiance','lost-origin','silver-tempest'],9)}
TCG_SETS.update({'english/'+slug:'sv'+str(i) for i,slug in enumerate(['scarlet-violet','paldea-evolved','obsidian-flames','paradox-rift'],1)})
TCG_SETS.update({'english/pokemon-go':'pgo','english/scarlet-violet-151':'sv3pt5','english/paldean-fates':'sv4pt5','english/sv-black-star-promos':'svp'})
TCG_SUBSETS['english/crown-zenith']=['swsh12pt5gg']
TCG_SUBSETS['english/hidden-fates']=['sma']
TCG_SUBSETS['english/shining-fates']=['swsh45sv']
TCG_SETS.update({'english/'+slug:'sv'+str(i) for i,slug in enumerate(['temporal-forces','twilight-masquerade','stellar-crown','surging-sparks','journey-together','destined-rivals'],5)})
TCG_SETS.update({'english/shrouded-fable':'sv6pt5','english/prismatic-evolutions':'sv8pt5','english/black-bolt':'zsv10pt5','english/white-flare':'rsv10pt5'})
TCG_SETS.update({'english/'+slug:'me'+str(i) for i,slug in enumerate(['mega-evolution-base-set','phantasmal-flames','perfect-order','chaos-rising','pitch-black','delta-reign'],1)})
TCG_SETS['english/ascended-heroes']='me2pt5'
def read(path):return json.loads(path.read_text('utf-8-sig'))
def write_atomic(path,content):
 pending=path.with_name(path.name+'.pending')
 for attempt in range(5):
  try:
   pending.write_text(content,encoding='utf-8',newline='\n');pending.replace(path);return
  except OSError:
   if attempt==4:raise
   time.sleep(attempt+1)

def save(path,data):write_atomic(path,json.dumps(data,ensure_ascii=False,indent=2)+'\n')
def catalog():return json.loads((ROOT/'public/catalog.js').read_text('utf-8')[len(PREFIX):].strip().rstrip(';'))
def source_file(ref):return CACHE/('sets_'+ref.replace('/','_')+'.json')
def fetch_json(path):
 global SOURCE_ARCHIVE
 f=CACHE/path.replace('/','_')
 if f.exists():return read(f)
 shared=SHARED_CACHE/path.replace('/','_')
 if shared!=f and shared.exists():
  data=read(shared);save(f,data);return data
 archive=SHARED_CACHE/'cardcorpus-source.zip'
 if archive.exists():
  if SOURCE_ARCHIVE is None:SOURCE_ARCHIVE=ZipFile(archive)
  try:
   data=json.loads(SOURCE_ARCHIVE.read('pokemon-card-dataset-main/v1/'+path));save(f,data);return data
  except KeyError:pass
 error=None
 for url in [BASE+path,'https://raw.githubusercontent.com/cardcorpus/pokemon-card-dataset/main/v1/'+path]:
  try:
   r=requests.get(url,timeout=45);r.raise_for_status();data=r.json();save(f,data);return data
  except Exception as e:error=e
 raise RuntimeError(f'{path}: {error}')
def front(value):return value.get('picture',{}).get('front',{}).get('image')
def safe(value):return re.sub(r'[^A-Z0-9]+','_',str(value).upper()).strip('_')
def image_number(value):return str(value).zfill(3) if str(value).isdigit() else safe(value)

def printed_key(value):
 value=str(value).upper()
 if value.isdigit():return str(int(value))
 match=re.fullmatch(r'([A-Z]+)0*(\d+)([A-Z]*)',value)
 return match[1]+str(int(match[2]))+match[3] if match else value
def finish(value):
 if 'reverse' in value:return 'reverse'
 if 'holo' in value and value!='non_holo':return 'holo'
 return 'normal'
def prepare():
 CACHE.mkdir(exist_ok=True)
 c=catalog();a=read_registry()
 assert BATCH_ID not in a.get('pokemonCompletionBatches',{}), 'This batch is already applied; choose a new --batch to prepare another selection.'
 selected_path=CACHE/'selected-sets.json'
 if selected_path.exists():selected=read(selected_path)
 else:
  if PRODUCTS:
   groups={s['id']:s for s in c['sets'] if s['game']=='pokemon'}
   selected=[{'set':{**groups[p['setId']],**p,'folder':safe(p['id'].removeprefix('cc_').removeprefix('jp_'))+('_JP' if p['language']=='ja' else '')},'audit':a['sets']['pokemon:'+p['id']]} for p in sorted(c['products'],key=lambda p:(p.get('releaseDate') or '9999',p['id'])) if p['game']=='pokemon' and a['sets'].get('pokemon:'+p['id'],{}).get('preview')][:LIMIT]
  else:selected=[{'set':s,'audit':a['sets']['pokemon:'+s['id']]} for s in sorted(c['sets'],key=lambda s:(s.get('releaseDate') or '9999',s['id'])) if s['game']=='pokemon' and s.get('category')=='expansion' and a['sets']['pokemon:'+s['id']].get('preview')][:LIMIT]
  save(selected_path,selected)
 docs={}
 for item in selected:
  ref=item['audit']['sourceUrl'].split('/sets/',1)[1].removesuffix('.json');docs[ref]=fetch_json('sets/'+ref+'.json')
 paintings=sorted({card['painting']['id'] for d in docs.values() for card in d['cards'] if card.get('painting')})
 with concurrent.futures.ThreadPoolExecutor(max_workers=10) as ex:list(ex.map(lambda pid:fetch_json('paintings/'+pid+'.json'),paintings))
 print(f'Prepared {len(docs)} inventories and {len(paintings)} painting references',flush=True)
 tcg={}
 if PRODUCTS:
  import unicodedata
  def set_name(value):return re.sub(r'[^a-z0-9]','',unicodedata.normalize('NFKD',value).encode('ascii','ignore').decode().lower())
  with ZipFile(SHARED_CACHE/'pokemon-tcg-data.zip') as archive,ZipFile(SHARED_CACHE/'cardcorpus-source.zip') as corpus:
   base=archive.namelist()[0].split('/')[0]+'/';source_sets=json.loads(corpus.read('pokemon-card-dataset-main/v1/sets/english.json'))['sets'];lookup={}
   for source_set in source_sets:
    key=set_name(source_set['englishName']);lookup[key]=source_set['id']
    if key.startswith('ex'):lookup.setdefault(key[2:],source_set['id'])
   lookup['base']=lookup['baseset']
   for source_set in json.loads(archive.read(base+'sets/en.json')):
    ref=lookup.get(set_name(source_set['name']))
    if ref:TCG_SETS.setdefault(ref,source_set['id'])
 for ref,sid in TCG_SETS.items():
  tcg[ref]={}
  for source_id in [sid,*TCG_SUBSETS.get(ref,[])]:
   f=CACHE/('tcg-'+source_id+'.json')
   archive=SHARED_CACHE/'pokemon-tcg-data.zip'
   if not f.exists() and archive.exists():
    with ZipFile(archive) as source:
     try:save(f,json.loads(source.read(source.namelist()[0].split('/')[0]+'/cards/en/'+source_id+'.json')))
     except KeyError:pass
   if not f.exists():
    r=requests.get('https://raw.githubusercontent.com/PokemonTCG/pokemon-tcg-data/master/cards/en/'+source_id+'.json',timeout=45);r.raise_for_status();save(f,r.json())
   tcg[ref].update({printed_key(x['number']):x for x in read(f)})
 public_sets={s['id']:s for s in c['sets'] if s['game']=='pokemon'}
 folders={}
 for item in selected:
  ref=item['audit']['sourceUrl'].split('/sets/',1)[1][:-5];folders[ref]=item['set']['folder']
 for sid,s in public_sets.items():
  url=a['sets']['pokemon:'+sid].get('sourceUrl','')
  if '/sets/' in url and url.endswith('.json'):folders[url.split('/sets/',1)[1][:-5]]=s['folder']
 old_by_ref={}
 for card in c['cards']:
  if card['game']!='pokemon':continue
  au=a['cards'][card['id']];ref=au.get('metadata',{}).get('catalogReference')
  if ref and not card.get('isAlternative'):old_by_ref[(ref['set'],ref['card'])]=card
 images={};picture_map={};used_paths={}
 for card in c['cards']:
  for im in card.get('imageVersions') or [{'language':card['imageLanguage'],'image':card['image']}]:used_paths[im['image']]='existing'
  if card['game']!='pokemon':continue
  au=a['cards'][card['id']]
  for version in au.get('versions',[]):
   url=version.get('metadata',{}).get('sourceImageUrl','')
   if version['image']==card['image']:url=url or au.get('metadata',{}).get('sourceImageUrl','')
   match=re.search(r'/s1/\d+/([a-zA-Z0-9]+)\.',url)
   if match and (ROOT/'public'/version['image']).exists():picture_map[(match[1],version['language'])]=version['image']
 quality_exceptions=read(CACHE/'scan-quality-exceptions.json') if (CACHE/'scan-quality-exceptions.json').exists() else {}
 overrides=read(CACHE/'source-image-overrides.json') if (CACHE/'source-image-overrides.json').exists() else {}
 def register(image_id,lang,ref,number,variant=None):
  key=(image_id,lang)
  if key in picture_map:return {'language':lang,'image':picture_map[key],'pictureId':image_id,'sourceSet':ref}
  folder=folders.get(ref) or safe(ref.split('/',1)[1])+('_JP' if lang=='ja' else '')
  name=image_number(number)+(('_'+safe(variant)) if variant else '')+('_JAP' if lang=='ja' else '')+'.webp'
  target=f'cards/pokemon/{folder}/{name}'
  if target in used_paths:target=target[:-5]+'_P'+image_id[:8].upper()+('.webp' if lang=='en' else '') if lang=='en' else target[:-9]+'_P'+image_id[:8].upper()+'_JAP.webp'
  assert target not in used_paths,(image_id,target)
  used_paths[target]=image_id;picture_map[key]=target
  images[image_id]={'id':image_id,'url':overrides.get(image_id,{}).get('imageUrl',f'https://img.cardcorpus.com/s1/960/{image_id}.avif'),'image':target,**({'qualityException':quality_exceptions[image_id]} if image_id in quality_exceptions else {}),**({'sourceOverride':overrides[image_id]} if image_id in overrides else {})}
  return {'language':lang,'image':target,'pictureId':image_id,'sourceSet':ref}
 exclusions=read(CACHE/'source-entry-exclusions.json') if (CACHE/'source-entry-exclusions.json').exists() else {}
 type_overrides=read(CACHE/'type-overrides.json') if (CACHE/'type-overrides.json').exists() else {}
 visual_types=read(CACHE/'visual-types.json') if (CACHE/'visual-types.json').exists() else {}
 identity_overrides=read(CACHE/'printed-identity-overrides.json') if (CACHE/'printed-identity-overrides.json').exists() else {}
 native_overrides=read(CACHE/'native-scan-overrides.json') if (CACHE/'native-scan-overrides.json').exists() else {}
 manual=read(CACHE/'manual-counterparts.json') if (CACHE/'manual-counterparts.json').exists() else {}
 exceptions=read(CACHE/'counterpart-exceptions.json') if (CACHE/'counterpart-exceptions.json').exists() else {}
 for review in a.get('pokemonArtworkGrouping',{}).get('manualEvidence',[]):
  if review.get('accepted',True) or not review.get('excludeCounterpart'):continue
  for side in ['a','b']:
   ref=a['cards'].get(review[side],{}).get('metadata',{}).get('catalogReference')
   if ref:exceptions.setdefault(ref['set']+'#'+ref['card'],{'excludeCounterpart':True,'issue':'DIFFERENT_COUNTERPART_ARTWORK','reason':review['method']})
 def scan_id(card):
  pid=front(card)
  if pid:return pid
  proof=native_overrides.get(card['set']+'#'+card['id'])
  if proof:
   pid='external'+hashlib.sha256(proof['imageUrl'].encode()).hexdigest()[:24];overrides[pid]=proof;return pid
  return None
 rows=[];coverage=[]
 for item in selected:
  pub=item['set'];ref=item['audit']['sourceUrl'].split('/sets/',1)[1][:-5];doc=docs[ref];set_rows=[]
  imported_sources=[]
  for source in doc['cards']:
   source_key=ref+'#'+source['id']
   if source_key in exclusions:continue
   if PRODUCTS and not scan_id(source):
    exclusions[source_key]={'reason':'No native front scan; do not publish a placeholder'}
    continue
   imported_sources.append(source)
   paint=source.get('painting',{}).get('id');painting=fetch_json('paintings/'+paint+'.json') if paint else None
   own=painting.get('prints',{}).get(ref,{}).get(source['id'],{}) if painting else {}
   counterpart=None
   other_catalog='japanese' if source['language']=='en' else 'english'
   link=own.get('links',{}).get('counterparts',{}).get(other_catalog)
   if link and painting:
    candidate=painting.get('prints',{}).get(link['set'],{}).get(link['id'])
    if candidate and scan_id(candidate):counterpart=candidate
   manual_proof=manual.get(ref+'#'+source['id'])
   if manual_proof:
    other=fetch_json('sets/'+manual_proof['set']+'.json')
    candidate=next(x for x in other['cards'] if x['id']==manual_proof['id'])
    assert scan_id(candidate)
    allowed_names=manual_proof.get('allowedNames',[])
    assert candidate.get('englishName')==source.get('englishName') or (candidate.get('englishName') in allowed_names and source.get('englishName') in allowed_names)
    assert (candidate.get('credit') or manual_proof.get('candidateCredit') or '').strip().casefold()==(source.get('credit') or manual_proof.get('sourceCredit') or '').strip().casefold()
    if manual_proof.get('variantId'):
     variant=next(v for v in candidate['variants'] if v['id']==manual_proof['variantId']);assert front(variant);candidate=copy.deepcopy(candidate);candidate['picture']=variant['picture']
    counterpart=candidate;link={'$kind':'card','set':candidate['set'],'id':candidate['id'],'manualVerification':manual_proof}
   metadata=None;type_reference=None
   candidates=[source]+([counterpart] if counterpart else [])
   # The painting's card groups give explicit counterpart/parallel identity.
   if painting:
    cluster=next((g for g in painting.get('cards',[]) if any(x['set']==ref and x['id']==source['id'] for x in g)),[])
    candidates.extend(painting.get('prints',{}).get(x['set'],{}).get(x['id'],{}) for x in cluster if x['set'].startswith('english/'))
   for candidate in candidates:
    if candidate.get('set') in tcg:
     number=printed_key(candidate.get('number',{}).get('short',candidate.get('id','')))
     metadata=tcg[candidate['set']].get(number)
     if not metadata and re.fullmatch(r'\d+[AB]',number):
      typed=tcg[candidate['set']].get(number[:-1])
      if typed and typed['name'].casefold()==candidate.get('englishName','').casefold():metadata=typed
     if metadata:
      type_reference={'sourceUrl':'https://raw.githubusercontent.com/PokemonTCG/pokemon-tcg-data/master/cards/en/'+metadata['id'].rsplit('-',1)[0]+'.json','number':metadata['number'],'via':{'set':candidate['set'],'card':candidate['id']}};break
   if source_key in type_overrides:
    proof=type_overrides[source_key];metadata=tcg[proof['set']][proof['number']];type_reference={'sourceUrl':'https://raw.githubusercontent.com/PokemonTCG/pokemon-tcg-data/master/cards/en/'+TCG_SETS[proof['set']]+'.json','number':proof['number'],'manualVerification':proof}
   category={'pokemon':'Pokemon','energy':'Energy','trainer':'Trainer'}.get(source.get('cardType'),'Trainer' if metadata and metadata.get('supertype')=='Trainer' or source['englishName']=='Box of Disaster' else 'Other')
   types=metadata.get('types',[]) if metadata and category=='Pokemon' else []
   if source_key in visual_types:
    proof=visual_types[source_key];types=proof['types'];type_reference={'method':'Visual verification of the printed type symbol on the exact native scan','visualReview':proof}
   existing=old_by_ref.get((ref,source['id']))
   if not types and existing and category=='Pokemon':types=existing.get('types',[])
   card_id=existing['id'] if existing else f"pk-{pub['id']}-{source['id']}"
   code=existing['code'] if existing else f"{pub['id']}-{source['id']}"
   variants=source.get('variants',[])
   image_variant_id=source.get('picture',{}).get('front',{}).get('of',{}).get('id',source.get('defaultVariant'))
   image_variant=next((v for v in variants if v['id']==image_variant_id),{})
   editions=['firstEdition'] if image_variant.get('edition')=='first_edition' else []
   native_id=front(source)
   if not native_id:
    proof=native_overrides.get(source_key)
    assert proof, 'Missing native scan: '+source_key
    native_id='external'+hashlib.sha256(proof['imageUrl'].encode()).hexdigest()[:24];overrides[native_id]=proof
   main=register(native_id,source['language'],ref,source['id'])
   versions=[main]
   allow_counterpart=counterpart and not exceptions.get(source_key,{}).get('excludeCounterpart')
   if allow_counterpart:versions.append(register(scan_id(counterpart),counterpart['language'],counterpart['set'],counterpart['id']))
   record={'id':card_id,'game':'pokemon','name':source.get('englishName') or source['name'],'code':code,'number':source.get('number',{}).get('short',source['id']),'printedNumber':source.get('number',{}).get('printed',''),'setId':pub['id'],'releaseDate':pub['releaseDate'],'rarity':{'Common (C)':'Common','Uncommon (U)':'Uncommon','Rare (R)':'Rare','Super Rare (SR)':'Super Rare','Ultra Rare (UR)':'Ultra Rare','Double Rare (RR)':'Double Rare','Amazing Rare':'Amazing Rare (A)'}.get(source.get('rarity'),source.get('rarity') or 'Unknown'),'category':category,'isAlternative':False,'variantGroup':card_id,'variantLabel':'Prima edizione' if editions else 'Standard','illustrator':source.get('credit') or (metadata or {}).get('artist',''),'types':types,'finishes':list(dict.fromkeys(finish(v.get('finish','non_holo')) for v in variants)) or ['normal'],'editions':editions}
   proof={'sourceUrl':BASE+'sets/'+ref+'.json','catalogReference':{'set':ref,'card':source['id']},'paintingId':paint,'sourceImageUrl':images.get(main['pictureId'],{}).get('url',f"https://img.cardcorpus.com/s1/960/{main['pictureId']}.avif"),'typeReference':type_reference,'imageVariantId':image_variant_id,'counterpart':link if allow_counterpart else None,'variantInventory':variants,'counterpartException':exceptions.get(ref+'#'+source['id'])}
   if source_key in identity_overrides:
    correction=identity_overrides[source_key]
    assert set(correction['values']) <= {'number','printedNumber'}
    record.update(correction['values']);proof['printedIdentityReview']=correction
   record['name']=re.sub(r'\bex\b','EX',record['name'],flags=re.I)
   record['illustrator']=canonical_illustrator(record['illustrator'],c)
   if PRODUCTS:
    record['setId']=pub['setId'];record['releaseDate']=source.get('released',{}).get('date') or pub.get('releaseDate')
   rows.append({'card':record,'versions':versions,'metadata':proof,'productId':pub['id']});set_rows.append(record['id'])
   seen_signatures=set();default=next((v for v in variants if v['id']==source.get('defaultVariant')),variants[0] if variants else {})
   visible_keys={'edition','stamp','painting','artwork','errorState'}
   for variant in variants:
    diff=variant.get('differsFromStandard',{})
    changed=sorted(set(diff).intersection(visible_keys))
    if not changed:continue
    signature=tuple((key,json.dumps(variant.get(key,diff[key]),sort_keys=True)) for key in changed)
    if all(variant.get(key,diff[key])==default.get(key) for key in changed) or signature in seen_signatures:continue
    seen_signatures.add(signature)
    image_id=front(variant)
    if not image_id or image_id==front(source):continue
    vc=copy.deepcopy(record);vc.update(id=card_id+'-v-'+variant['id'],isAlternative=True,variantLabel={'Unlimited':'Unlimited','1st Edition':'Prima edizione'}.get(variant['name'],variant['name']),editions=['firstEdition'] if variant.get('edition')=='first_edition' else [],finishes=[finish(variant.get('finish','non_holo'))])
    vi=register(image_id,source['language'],ref,source['id'],variant['id'])
    vp=copy.deepcopy(proof);vp.update(variantId=variant['id'],counterpart=None,sourceImageUrl=images.get(image_id,{}).get('url',f'https://img.cardcorpus.com/s1/960/{image_id}.avif'),**({'sourceImageReference':overrides[image_id]} if image_id in overrides else {}))
    rows.append({'card':vc,'versions':[vi],'metadata':vp,'productId':pub['id']})
  coverage.append({'setId':pub.get('setId',pub['id']),'sourceSet':ref,'sourceCount':len(imported_sources),'rawSourceCount':len(doc['cards']),'excludedSourceEntries':{key:proof for key,proof in exclusions.items() if key.startswith(ref+'#')},'sourceCardIds':[x['id'] for x in imported_sources],'standardCardIds':set_rows,**({'productId':pub['id']} if PRODUCTS else {})})
 plan={'createdAt':TODAY,'batchId':BATCH_ID,'coverage':coverage,'rows':rows,'images':list(images.values())}
 save(CACHE/'import-plan.json',plan)
 print('Plan:',len(rows),'artwork/edition records,',len(images),'new scans,',sum(len(x['versions'])>1 for x in rows),'bilingual records; missing types',sum(x['card']['category']=='Pokemon' and not x['card']['types'] for x in rows),flush=True)
def download():
 import pillow_avif  # registers AVIF decoding in Pillow versions without native support
 plan=read(CACHE/'import-plan.json');out={};errors=[]
 previous=read(CACHE/'conversion-index.json') if (CACHE/'conversion-index.json').exists() else {}
 def task(spec):
  if not spec.get('id'):return 'missing-source-image',{'error':'Source entry has no image identity; resolve before apply'}
  raw=CACHE/(('override_'+spec['id']+'.webp') if spec.get('sourceOverride') else ('image_'+spec['id']+'.avif'));webp=CACHE/('converted_'+spec['id']+'.webp')
  cached=previous.get(spec['id'])
  if cached and 'sha256' in cached and webp.exists() and hashlib.sha256(webp.read_bytes()).hexdigest()==cached['sha256']:
   return spec['id'],cached
  for attempt in range(3):
   try:
    if not raw.exists():
     if not hasattr(DOWNLOAD_HTTP,'session'):DOWNLOAD_HTTP.session=requests.Session()
     r=DOWNLOAD_HTTP.session.get(spec['url'],timeout=60);r.raise_for_status();raw.write_bytes(r.content)
    with Image.open(raw) as im:
     im.load();width,height=im.size
     assert (width>=200 and height>=250) or spec.get('qualityException') or (PRODUCTS and min(width,height)>=32),(spec['id'],im.size)
     if webp.exists():
      try:
       with Image.open(webp) as converted:converted.verify()
      except (OSError,ValueError):webp.unlink()
     if not webp.exists():im.convert('RGB').save(webp,'WEBP',quality=89,method=5)
    return spec['id'],{'width':width,'height':height,'converted':webp.name,'sha256':hashlib.sha256(webp.read_bytes()).hexdigest()}
   except Exception as e:
    error=str(e)
    if attempt<2:time.sleep(attempt+1)
  return spec['id'],{'error':error}
 with concurrent.futures.ThreadPoolExecutor(max_workers=16) as ex:
  for n,(pid,result) in enumerate(ex.map(task,plan['images']),1):
   out[pid]=result
   if 'error' in result:errors.append({'id':pid,**result})
   if n%50==0:
    save(CACHE/'conversion-index.json',out);print('Scans',n,'/',len(plan['images']),'errors',len(errors),flush=True)
 save(CACHE/'conversion-index.json',out);save(CACHE/'download-errors.json',errors);print('Downloaded/conversion complete; failures',len(errors),flush=True)
def align_preview_counterparts(c,a,plan):
 # Upgrade one-card previews only through their exact printed source identity.
 # Completed reprints may have a different legitimate language pairing.
 by_id={card['id']:card for card in c['cards']};fresh={row['card']['id'] for row in plan['rows']};refs={}
 for id,audit in a['cards'].items():
  ref=audit.get('metadata',{}).get('catalogReference')
  if ref and not by_id[id].get('isAlternative'):refs[(ref['set'],ref['card'])]=id
 fixes=[]
 for row in plan['rows']:
  link=row['metadata'].get('counterpart') or {};id=refs.get((link.get('set'),link.get('id')))
  if not id or id in fresh or len(row['versions'])!=2:continue
  card=by_id[id];products=card.get('productVersions',[])
  if len(products)!=1 or not a['sets'].get('pokemon:'+products[0]['productId'],{}).get('preview'):continue
  paired=by_id[row['card']['id']];native=next((v for v in row['versions'] if v['sourceSet']==link['set']),None)
  if not native:continue
  primary=next(v for v in paired['imageVersions'] if v['language']==native['language'])
  views=[copy.deepcopy(primary),*[copy.deepcopy(v) for v in paired['imageVersions'] if v['language']!=primary['language']]]
  previous=card.get('imageVersions',[{'language':card['imageLanguage'],'image':card['image']}])
  if {(v['language'],v['image']) for v in previous}=={(v['language'],v['image']) for v in views}:continue
  assert len(previous)==1 and card['imageLanguage']==native['language'],id
  assert a['cards'][id]['metadata'].get('paintingId')==row['metadata']['paintingId'],id
  source=next(s for s in fetch_json('sets/'+link['set']+'.json')['cards'] if s['id']==link['id'])
  before=copy.deepcopy(card)
  card.update(image=primary['image'],imageLanguage=primary['language'],imageWidth=primary['width'],imageHeight=primary['height'],imageVersions=views)
  if source.get('number'):card.update(number=source['number']['short'],printedNumber=source['number']['printed'])
  products[0]['languages']=[v['language'] for v in views]
  a['cards'][id]['versions']=copy.deepcopy(a['cards'][paired['id']]['versions'])
  fixes.append({'cardId':id,'pairedCardId':paired['id'],'sourceReference':{'set':link['set'],'card':link['id']},'before':before,'after':copy.deepcopy(card)})
 if fixes:
  save(CACHE/'preview-counterpart-corrections.json',fixes)
  a['pokemonCompletionBatches'][BATCH_ID]['previewCounterpartCorrections']=[{k:v for k,v in fix.items() if k not in {'before','after'}} for fix in fixes]
 print('Aligned exact native preview counterparts:',len(fixes),flush=True)
 return fixes

def align_previews():
 c=catalog();a=read_registry();plan=read(CACHE/'import-plan.json')
 if plan.get('artworkOnly'):return
 assert BATCH_ID in a.get('pokemonCompletionBatches',{}),'Apply this batch before aligning previews'
 fixes=align_preview_counterparts(c,a,plan)
 if fixes:
  write_atomic(ROOT/'public/catalog.js',PREFIX+json.dumps(c,ensure_ascii=False,separators=(',',':'))+';\n');write_registry(a,c)

def apply():
 plan=read(CACHE/'import-plan.json');conversion=read(CACHE/'conversion-index.json')
 errors=[s['id'] for s in plan['images'] if s['id'] not in conversion or 'error' in conversion[s['id']]]
 assert not errors, errors[:20]
 c=catalog();a=read_registry()
 if plan.get('artworkOnly'):
  assert len(plan['rows'])<=plan['maxNewArtworks']<=10000
  assert not {row['card']['id'] for row in plan['rows']}&{card['id'] for card in c['cards']},'Artwork-only imports must not replace existing cards'
  assert all(len(row['versions'])==1 and not row['card'].get('imageUnavailable') and not row['card'].get('isAlternative') for row in plan['rows'])
  assert plan['selectionReview']['fullyDecodedScans']==len(plan['rows'])==len(plan['images']),'Finalize the visual selection before applying'
  paints=[row['metadata'].get('paintingId') for row in plan['rows'] if row['metadata'].get('paintingId')]
  assert len(paints)==len(set(paints)),'Repeated painting identity in artwork-only import'
  existing_paints={row.get('metadata',{}).get('paintingId') for row in a['cards'].values()}-{None}
  assert not set(paints)&existing_paints,'Illustration already represented in the catalog'
 assert plan.get('batchId','2002-2003-next-ten')==BATCH_ID, 'Plan and requested batch do not match'
 assert BATCH_ID not in a.get('pokemonCompletionBatches',{}),'This batch is already applied'
 for src,name in [('public/catalog.js','catalog-before.js')]:
  if not (CACHE/name).exists():shutil.copy2(ROOT/src,CACHE/name)
 if not (CACHE/'sources-before.json.gz').exists():shutil.copy2(SOURCE_FILE,CACHE/'sources-before.json.gz')
 # Resume our interrupted two-file publication from the retained snapshot.
 before_text=(CACHE/'catalog-before.js').read_text('utf-8')
 before=json.loads(before_text[len(PREFIX):].strip().rstrip(';'))
 if c!=before:
  imported_ids={row['card']['id'] for row in plan['rows']}
  assert {k:v for k,v in c.items() if k!='cards'}=={k:v for k,v in before.items() if k!='cards'}, 'Unrelated catalog metadata changed; review before resuming'
  assert [x for x in c['cards'] if x['id'] not in imported_ids]==[x for x in before['cards'] if x['id'] not in imported_ids], 'Unrelated cards changed; review before resuming'
  assert SOURCE_FILE.read_bytes()==(CACHE/'sources-before.json.gz').read_bytes(), 'Source index changed; review before resuming'
  c=before
  print('Resuming interrupted catalog publication from verified snapshot',flush=True)
 # Deduplicate exact WebP content, retaining every source file in the private cache.
 by_hash={};path_map={};copied=0
 existing_images={v['image'] for card in c['cards'] if card['game']=='pokemon' for v in [card,*card.get('imageVersions',[])]}
 for image in existing_images:
  f=ROOT/'public'/image
  by_hash.setdefault(hashlib.sha256(f.read_bytes()).hexdigest(),image)
 for spec in plan['images']:
  info=conversion[spec['id']];target=spec['image'];canonical=by_hash.get(info['sha256'])
  if plan.get('artworkOnly'):assert not canonical,'Duplicate scan in artwork-only import: '+target
  if canonical:path_map[target]=canonical
  else:
   out=ROOT/'public'/target;out.parent.mkdir(exist_ok=True,parents=True);assert not out.exists() or hashlib.sha256(out.read_bytes()).hexdigest()==info['sha256'],target;shutil.copy2(CACHE/info['converted'],out);by_hash[info['sha256']]=target;copied+=1
 specs={x['id']:x for x in plan['images']}
 by_id={x['id']:x for x in c['cards']};added=[]
 for row in plan['rows']:
  record=copy.deepcopy(row['card']);versions=[];audit_versions=[]
  record['illustrator']=canonical_illustrator(record['illustrator'],c)
  for v in row['versions']:
   image=path_map.get(v['image'],v['image']);info=conversion.get(v['pictureId'])
   if info:width,height=info['width'],info['height']
   else:
    with Image.open(ROOT/'public'/image) as im:width,height=im.size
   versions.append({'language':v['language'],'image':image,'width':width,'height':height})
   audit_versions.append({'language':v['language'],'image':image,'issues':['LOW_RESOLUTION_SCAN'] if specs.get(v['pictureId'],{}).get('qualityException') else [],'metadata':{'sourceUrl':BASE+'sets/'+v['sourceSet']+'.json','sourceImageUrl':specs.get(v['pictureId'],{}).get('url',f"https://img.cardcorpus.com/s1/960/{v['pictureId']}.avif"),'pictureId':v['pictureId'],'sourceSetId':v['sourceSet'],**({'sourceImageReference':specs[v['pictureId']]['sourceOverride']} if specs.get(v['pictureId'],{}).get('sourceOverride') else {})}})
  main=versions[0];record.update(image=main['image'],imageLanguage=main['language'],imageWidth=main['width'],imageHeight=main['height'],imageVersions=versions,productVersions=[{'productId':row.get('productId',record['setId']),'setId':record['setId'],'languages':[v['language'] for v in versions]}])
  issues=[]
  if any(x['width']<200 or x['height']<250 for x in versions):issues.append('LOW_RESOLUTION_SCAN')
  if record['category']=='Pokemon' and not record['types']:issues.append('MISSING_TYPES')
  if not record['illustrator']:issues.append('MISSING_ILLUSTRATOR')
  if len(versions)==1:issues.append((row['metadata'].get('counterpartException') or {}).get('issue','COUNTERPART_NOT_VERIFIED'))
  old=by_id.get(record['id'])
  if old:old.update(record)
  else:c['cards'].append(record);added.append(record['id'])
  a['cards'][record['id']]={'game':'pokemon','code':record['code'],'name':record['name'],'setId':record['setId'],'issues':issues,'versions':audit_versions,'metadata':row['metadata']}
 for entry in plan['coverage']:
  if plan.get('artworkOnly'):continue
  au=a['sets']['pokemon:'+entry.get('productId',entry['setId'])];au.update(preview=False,expectedCodes=entry['sourceCount'],expectedCodeList=[f"{entry.get('productId',entry['setId'])}-{cid}" for cid in entry['sourceCardIds']],sourceInventoryCount=entry['sourceCount'],importedAt=TODAY,standardCardIds=entry['standardCardIds'],sourceCardIds=entry['sourceCardIds'],completionBatch=BATCH_ID)
 a.setdefault('pokemonCompletionBatches',{})[BATCH_ID]={'importedAt':TODAY,'coverage':plan['coverage'],'addedCardIds':added,'artworkRecords':len(plan['rows']),'newScans':copied,'policy':'EN/JA from explicit CardCorpus counterpart links or documented human-reviewed scan pairs. Regional set inventories stay separate. Foil-only variants and serial-code differences do not create artworks. Distinct edition marks and prize stamps retain individual popup variants. Sources, original scans and conversion cache remain private.'}
 if plan.get('artworkOnly'):a['pokemonCompletionBatches'][BATCH_ID].update(artworkOnly=True,maxNewArtworks=plan['maxNewArtworks'],selectionReview=plan['selectionReview'],policy='Only genuinely new illustrations; no added reprint records, stamp versions or translated images. One native scan per added artwork. Existing cards are preserved.')
 a['updatedAt']=TODAY
 write_atomic(ROOT/'public/catalog.js',PREFIX+json.dumps(c,ensure_ascii=False,separators=(',',':'))+';\n')
 latest=read_registry()
 if latest.get('userObservations'):a['userObservations']=latest['userObservations']
 write_registry(a,c)
 print('APPLIED',len(added),'new artwork/edition records;',copied,'new WebP scans. Totals',len(c['cards']),len(c['sets']),flush=True)
if __name__=='__main__':
 parser=argparse.ArgumentParser();parser.add_argument('--prepare',action='store_true');parser.add_argument('--download',action='store_true');parser.add_argument('--apply',action='store_true');parser.add_argument('--products',action='store_true');parser.add_argument('--align-preview-counterparts',action='store_true');parser.add_argument('--batch',default=BATCH_ID);parser.add_argument('--limit',type=int,default=10);args=parser.parse_args()
 if not re.fullmatch(r'[a-z0-9]+(?:-[a-z0-9]+)*',args.batch):parser.error('Use lowercase letters, digits and hyphens for --batch')
 if not 1<=args.limit<=1000:parser.error('--limit must be between 1 and 1000')
 BATCH_ID=args.batch;LIMIT=args.limit;PRODUCTS=args.products
 CACHE=SHARED_CACHE if BATCH_ID=='2002-2003-next-ten' else ROOT/'temp'/('pokemon-'+BATCH_ID)
 if args.prepare:prepare()
 if args.download:download()
 if args.apply:
  apply();align_previews()
 if args.align_preview_counterparts:align_previews()
