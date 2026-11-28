"""Visually remove existing/repeated Pokemon artwork from a staged import.

Works on the private plan and scans; never adds cards to the public catalog.
The user limit is 10,000 new illustrations, with one native scan per artwork.
"""
import argparse,collections,concurrent.futures,functools,gzip,hashlib,importlib.util,json,pathlib,re,unicodedata
from catalog_sources import public_catalog,read_registry
from PIL import Image

ROOT=pathlib.Path(__file__).resolve().parent.parent
spec=importlib.util.spec_from_file_location('artwork_review',ROOT/'scripts/reconcile-pokemon-artworks.py')
art=importlib.util.module_from_spec(spec);spec.loader.exec_module(art)
art.cv2.setNumThreads(1)
art.feature=functools.lru_cache(maxsize=512)(art.feature.__wrapped__)

def name_key(value):
    value=re.sub(r'\([^)]*\)|\[[^]]*\]','',value)
    return re.sub(r'[^a-z0-9]','',unicodedata.normalize('NFKD',value).encode('ascii','ignore').decode().lower())

def comparison_key(card,ignore_artist):
    # RGB Mew are three explicitly requested collectible color variants.
    return (name_key(card['name']),'' if ignore_artist else name_key(card.get('illustrator','')),card['number'] if card['rarity']=='RGB Rare' else '')

def select(batch):
    cache=ROOT/'temp'/('pokemon-'+batch);plan=art.read(cache/'import-plan.json')
    assert not plan.get('artworkOnly'),'Do not overwrite a reviewed artwork-only plan'
    (cache/'full-inventory-plan.json.gz').write_bytes(gzip.compress(json.dumps(plan,ensure_ascii=False,separators=(',',':')).encode(),mtime=0))
    c=public_catalog();registry=read_registry();ids={card['id'] for card in c['cards']}
    known={value.get('metadata',{}).get('paintingId') for value in registry['cards'].values()}-{None}
    scans=set()
    for card in registry['cards'].values():
        for scan in card.get('versions',[]):
            match=re.search(r'/s1/\d+/([^/.]+)',scan.get('metadata',{}).get('sourceImageUrl',''))
            if match:scans.add(match[1])
    rows=[];seen=set();seen_scans=set();excluded=collections.Counter()
    for row in sorted(plan['rows'],key=lambda row:row['versions'][0]['language']!='en'):
        card=row['card'];paint=row['metadata'].get('paintingId');scan=row['versions'][0]
        reason='existing_record' if card['id'] in ids else 'existing_illustration' if paint and paint in known else 'repeated_illustration' if paint and paint in seen else 'existing_scan' if scan['pictureId'] in scans|seen_scans else 'unavailable_scan' if card.get('imageUnavailable') else 'stamp_variant' if card.get('isAlternative') else None
        if reason:excluded[reason]+=1;continue
        if len(rows)==10000:excluded['over_limit']+=1;continue
        row['versions']=[scan];row['metadata']['counterpart']=None;rows.append(row);seen_scans.add(scan['pictureId'])
        if paint:seen.add(paint)
    plan.update(rows=rows,artworkOnly=True,maxNewArtworks=10000,selectionReview={'candidateRecords':len(rows),'excluded':dict(excluded),'allProductInventoriesReviewed':len(plan['coverage'])})
    update_selection(plan);art.save(cache/'import-plan.json',plan)

def update_selection(plan):
    scan_ids={row['versions'][0]['pictureId'] for row in plan['rows']}
    plan['images']=[scan for scan in plan['images'] if scan['id'] in scan_ids]
    for entry in plan['coverage']:
        entry.update(artworkOnly=True,selectedCardIds=[row['card']['id'] for row in plan['rows'] if row['productId']==entry['productId']])
        entry.pop('standardCardIds',None)

def finalize(batch):
    cache=ROOT/'temp'/('pokemon-'+batch);review=cache/'artwork-review';plan=art.read(cache/'import-plan.json');decisions=art.read(review/'decisions.json');manual=art.read(review/'manual-decisions.json')
    snapshot=cache/'reviewed-candidates.json.gz'
    if not snapshot.exists():snapshot.write_bytes(gzip.compress(json.dumps(plan,ensure_ascii=False,separators=(',',':')).encode(),mtime=0))
    assert plan.get('artworkOnly') and len(plan['rows'])<=10000
    resolved={(row['cardId'],row['matches']) for row in manual}
    assert all((row['cardId'],row['matches']) in resolved for row in [*decisions['uncertain'],*decisions['excluded']]),'Visually review every proposed duplicate and borderline comparison first'
    dropped={row['cardId'] for row in decisions['excluded']}|{row['cardId'] for row in manual if row['duplicate']}
    for row in manual:
        if not row['duplicate']:dropped.discard(row['cardId'])
    c=public_catalog();paths={card['id']:ROOT/'public'/card['image'] for card in c['cards']}
    paths.update({row['card']['id']:cache/('converted_'+row['versions'][0]['pictureId']+'.webp') for row in plan['rows']})
    for row in manual:
        for side in ('cardId','matches'):assert hashlib.sha256(paths[row[side]].read_bytes()).hexdigest()==row['sha256'][side],'Reviewed image changed: '+row[side]
    images={scan['image'] for card in c['cards'] for scan in card.get('imageVersions',[card])}
    hashes={hashlib.sha256((ROOT/'public'/image).read_bytes()).hexdigest() for image in images}
    conversion=art.read(cache/'conversion-index.json');kept=[];extra=[];print_only=[]
    for row in plan['rows']:
        if row['card'].get('isAlternative'):print_only.append(row['card']['id']);continue
        if row['card']['id'] in dropped:continue
        scan=row['versions'][0];info=conversion[scan['pictureId']];file=cache/info['converted'];sha=hashlib.sha256(file.read_bytes()).hexdigest()
        assert sha==info['sha256'],file
        with Image.open(file) as image:image.load();assert image.size==(info['width'],info['height'])
        if sha in hashes:extra.append({'cardId':row['card']['id'],'reason':'identical_image_hash'});continue
        hashes.add(sha);kept.append(row)
    assert all(row['card'].get('types') or row['card']['category']!='Pokemon' for row in kept)
    plan['rows']=kept;update_selection(plan)
    plan['selectionReview'].update(visualDuplicates=len(dropped),exactScanDuplicates=extra,printOnlyVariants=print_only,selectedArtworks=len(kept),manualComparisons=len(manual),fullyDecodedScans=len(kept))
    art.save(cache/'import-plan.json',plan);print('Final selection:',len(kept),'new illustrations; one native scan each',flush=True)

def main(batch,ignore_artist=False):
    cache=ROOT/'temp'/('pokemon-'+batch);review=cache/'artwork-review';review.mkdir(exist_ok=True)
    art.FEATURE_CACHE=review/'features'
    # Keep the crop inside the illustration. Card frames and repeated rules text
    # must not turn unrelated artwork into a visual match.
    art.ART_CROP=(.13,.16,.89,.385);art.FEATURE_VERSION='inner-illustration-v2'
    plan=art.read(cache/'import-plan.json');assert plan.get('artworkOnly') and len(plan['rows'])<=10000
    c=public_catalog();pools=collections.defaultdict(list);seen=collections.defaultdict(set)
    for card in c['cards']:
        if card['game']!='pokemon':continue
        key=comparison_key(card,ignore_artist);family=card.get('artworkGroup',card['id'])
        if family in seen[key]:continue
        seen[key].add(family);pools[key].append({'id':card['id'],'image':card['image'],'existing':True})
    groups=collections.defaultdict(list)
    for row in plan['rows']:
        card=row['card'];key=comparison_key(card,ignore_artist)
        scan=cache/('converted_'+row['versions'][0]['pictureId']+'.webp')
        assert scan.exists(),scan
        groups[key].append({'id':card['id'],'image':'../'+scan.relative_to(ROOT).as_posix(),'existing':False})
    files={r['image'] for key,rows in groups.items() if len(rows)+len(pools[key])>1 for r in [*pools[key],*rows]}
    with concurrent.futures.ThreadPoolExecutor(4) as pool:
        for i,_ in enumerate(pool.map(art.feature,sorted(files)),1):
            if i%1000==0:print('Artwork comparison features',i,'/',len(files),flush=True)
    art.feature.cache_clear();excluded=[];uncertain=[];kept=[];checked=0
    def compare_group(item):
        key,rows=item;representatives=list(pools[key]);keep=[];drop=[];pending=[]
        for row in rows:
            options=[]
            for other in representatives:
                result=art.compare(other['image'],row['image'])
                if result.get('accepted'):
                    drop.append({'cardId':row['id'],'matches':other['id'],'existing':other['existing'],**result});break
                if result.get('inliers',0)>=16 and result.get('inlierFraction',0)>=.55:options.append({'cardId':row['id'],'matches':other['id'],'existing':other['existing'],**result})
            else:
                representatives.append(row);keep.append(row['id'])
                if options:pending.append(max(options,key=lambda r:r.get('inliers',0)))
        return keep,drop,pending
    with concurrent.futures.ThreadPoolExecutor(4) as pool:
        for keep,drop,pending in pool.map(compare_group,groups.items()):
            kept.extend(keep);excluded.extend(drop);uncertain.extend(pending);checked+=1
            if checked%500==0:print('Artwork groups compared',checked,'/',len(groups),flush=True)
    art.save(review/'decisions.json',{'kept':kept,'excluded':excluded,'uncertain':uncertain})
    print('Artwork review:',len(kept),'candidates retained;',len(excluded),'duplicates removed;',len(uncertain),'borderline comparisons',flush=True)
    if uncertain:print('Review borderline comparisons before publication.',flush=True)

if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__);parser.add_argument('--batch',required=True);parser.add_argument('--ignore-artist',action='store_true');parser.add_argument('--select',action='store_true');parser.add_argument('--finalize',action='store_true');args=parser.parse_args()
    if not re.fullmatch(r'[a-z0-9-]+',args.batch):parser.error('Invalid batch name')
    if args.select:select(args.batch)
    elif args.finalize:finalize(args.batch)
    else:main(args.batch,args.ignore_artist)
