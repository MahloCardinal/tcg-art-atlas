"""Unify catalog products while retaining each print's original product details."""
from pathlib import Path
from collections import defaultdict,Counter
import json,re,copy,hashlib
ROOT=Path(__file__).resolve().parent.parent
PREFIX='globalThis.TCG_ART_ATLAS_CATALOG='
def safe(v):return re.sub(r'[^A-Z0-9]+','_',v.upper()).strip('_')
def legacy_hash(value):
    a=2166136261;b=2246822519
    for ch in value:
        a=((a^ord(ch))*16777619)&0xffffffff;b=((b^ord(ch))*3266489917)&0xffffffff
    return '~'+f'{a:08x}{b:08x}'
def group_key(s):
    game=s['game'];sid=s['id'];name=s['name'];era=s.get('group') or 'Other';category=s.get('category');year=(s.get('releaseDate') or '')[:4]
    if game=='onepiece':
        if re.fullmatch(r'OP\d+_.+',sid):return sid.split('_')[0],None
        if re.fullmatch(r'ST\d+(?:_PRE)?',sid):
            if sid.endswith('_PRE'):year='2022'
            return 'STARTER_DECKS_'+(year or 'OTHER'),'Starter Decks '+(year or '')
        if sid in {'FAMILY_DECK_JP','LD01','SD01'}:return 'LEARNING_DECKS','Learning Decks'
        if sid in {'P','PROMO_JP'}:return 'P','Promo'
        if re.fullmatch(r'DP\d+',sid):return 'DOUBLE_PACKS','Double Pack Set'
        return sid,None
    if re.fullmatch(r'base\d+',sid):return safe(name),name
    if category=='expansion' or sid=='lc':return sid,None
    if category=='world-deck':return 'WORLD_CHAMPIONSHIPS_'+year,'World Championships '+year
    if category=='trainer-kit':
        pairs={'minun':'EX Trainer Kit 2','plusle':'EX Trainer Kit 2','latias':'EX Trainer Kit','latios':'EX Trainer Kit'}
        if name.startswith('XY'):
            pairs={'bisharp':'XY Trainer Kit Bisharp & Wigglytuff','wigglytuff':'XY Trainer Kit Bisharp & Wigglytuff','latias':'XY Trainer Kit Latias & Latios','latios':'XY Trainer Kit Latias & Latios','noivern':'XY Trainer Kit Noivern & Sylveon','sylveon':'XY Trainer Kit Noivern & Sylveon','pikachu-libre':'XY Trainer Kit Pikachu Libre & Suicune','suicune':'XY Trainer Kit Pikachu Libre & Suicune'}
        elif name.startswith('SM'):pairs={'alolan-ninetales':'SM Trainer Kit Alolan Ninetales & Alolan Sandslash','alolan-sandslash':'SM Trainer Kit Alolan Ninetales & Alolan Sandslash','alolan-raichu':'SM Trainer Kit Alolan Raichu & Lycanroc','lycanroc':'SM Trainer Kit Alolan Raichu & Lycanroc'}
        elif name.startswith('BW'):pairs={'excadrill':'BW Trainer Kit','zoroark':'BW Trainer Kit'}
        elif name.startswith('DP'):pairs={'lucario':'DP Trainer Kit','manaphy':'DP Trainer Kit'}
        elif name.startswith('HS'):pairs={'gyarados':'HS Trainer Kit','raichu':'HS Trainer Kit'}
        label=next((v for suffix,v in pairs.items() if sid.endswith('-'+suffix)),name)
        return safe(label),label
    if category=='deck':return 'DECKS_'+safe(era),'Decks — '+era
    if category=='energy':return 'ENERGIES_'+safe(era),'Energies — '+era
    if category=='promo':
        if 'POP Series' in name:return 'POP_SERIES','POP Series'
        if 'Prize Pack Series' in name:return 'PLAY_PRIZE_PACKS','Play! Pokémon Prize Packs'
        if name.startswith('Gym Series'):return 'GYM_PROMOS','Gym Promos'
        return 'PROMOS_'+safe(era),'Promos — '+era
    if category=='collaboration':
        lower=name.lower()
        family='McDonald’s' if 'mcdonald' in lower else 'Burger King' if 'burger king' in lower else 'Pokémon Center' if 'pokemon center' in lower or 'pokémon center' in lower else 'Collaborations'
        return safe(family)+'_'+safe(era),family+' — '+era
    if category in {'box','special'}:
        families=[('battle academy','Battle Academy'),('pokemon tcg classic','Pokémon TCG Classic'),('pokémon tcg classic','Pokémon TCG Classic'),('holiday calendar','Holiday Calendars'),('countdown calendar','Holiday Calendars'),('trick or trade','Trick Or Trade'),('pikachu world','Pikachu World Collection'),('southern islands','Southern Islands'),('celebration','Anniversary Collections'),('anniversary','Anniversary Collections')]
        family=next((label for match,label in families if match in name.lower()),'Boxes' if category=='box' else 'Special Collections')
        return safe(family)+'_'+safe(era),family+' — '+era
    return sid,None
def main():
    f=ROOT/'public/catalog.js';c=json.loads(f.read_text('utf8')[len(PREFIX):].rstrip(';\n'))
    if c.get('products'):raise SystemExit('Products already unified; use the retained map for subsequent imports.')
    original=copy.deepcopy(c['sets']);mapping={};buckets=defaultdict(list);labels={}
    canonical={s['id']:safe(s['name']) for s in original if s['game']=='pokemon' and re.fullmatch(r'base\d+',s['id'])}
    idmap={};codemap={}
    for card in c['cards']:
        if card['game']!='pokemon':continue
        for old,new in canonical.items():
            if card['id'].startswith('pk-'+old+'-'):idmap[card['id']]='pk-'+new+card['id'][len('pk-'+old):]
            if card['code'].startswith(old+'-'):codemap[card['code']]=new+card['code'][len(old):]
    aliases={}
    for old,target in c.get('aliases',{}).items():
        aliases[legacy_hash(old) if any(old.startswith('pk-'+key+'-') for key in canonical) else old]=idmap.get(target,target)
    for old,new in idmap.items():aliases[legacy_hash(old)]=new
    for card in c['cards']:
        if card['code'] in codemap and not card.get('isAlternative'):aliases[legacy_hash(card['code'])]=idmap.get(card['id'],card['id'])
    for s in original:
        gid,label=group_key(s);key=s['game']+':'+s['id'];mapping[key]=gid;buckets[(s['game'],gid)].append(s)
        if label:labels[(s['game'],gid)]=label
    groups=[];products=[]
    for (game,gid),members in buckets.items():
        representative=next((s for s in members if s['id']==gid),max(members,key=lambda s:s.get('releaseDate') or ''))
        group=copy.deepcopy(representative);group.update(id=gid,name=labels.get((game,gid),representative['name']))
        if len(members)>1:
            dates=sorted({s['releaseDate'] for s in members if s.get('releaseDate')})
            group['releaseDate']=dates[-1] if dates else None;group['releaseStartDate']=dates[0] if dates else None
            group['languages']=sorted({lang for s in members for lang in s.get('languages',[s.get('language','en')])})
            group['language']='en' if 'en' in group['languages'] else group['languages'][0]
            group['productCount']=len(members);group.pop('collection',None)
            if game=='onepiece' and gid.startswith('STARTER_DECKS_'):group['group']='Mazzi Starter';group['groupOrder']=3
            if game=='onepiece' and gid=='DOUBLE_PACKS':group['group']='Altri prodotti';group['groupOrder']=6
        groups.append(group)
        for s in members:
            pid=canonical.get(s['id'],s['id']) if game=='pokemon' else s['id']
            product={k:v for k,v in s.items() if k not in {'image','imageFit','symbol','folder','groupOrder','category'}}
            product.update(id=pid,setId=gid);products.append(product)
    products_by={(p['game'],p['id']):p for p in products}
    for card in c['cards']:
        game=card['game'];oldset=card['setId'];oldversions=card.get('productVersions') or [{'setId':oldset,'languages':[v['language'] for v in card.get('imageVersions',[{'language':card['imageLanguage']}])]}]
        card['productVersions']=[{'productId':canonical.get(v['setId'],v['setId']) if game=='pokemon' else v['setId'],'setId':mapping[game+':'+v['setId']],'languages':v['languages']} for v in oldversions]
        card['setId']=mapping[game+':'+oldset]
        if 'setIds' in card:card['setIds']=list(dict.fromkeys(mapping[game+':'+s] for s in card['setIds']))
        card['id']=idmap.get(card['id'],card['id']);card['code']=codemap.get(card['code'],card['code']);card['variantGroup']=idmap.get(card.get('variantGroup'),card.get('variantGroup'))
        if card.get('codes'):card['codes']=[codemap.get(code,code) for code in card['codes']]
    setaliases={}
    for old,target in c.get('setAliases',{}).items():
        game=old.split(':',1)[0];target_id=target.split(':',1)[-1]
        key=legacy_hash(old) if old.split(':',1)[-1] in canonical else old
        setaliases[key]=game+':'+mapping.get(game+':'+target_id,target_id)
    for old,gid in mapping.items():
        game,sid=old.split(':',1)
        if sid!=gid:setaliases[legacy_hash(old) if game=='pokemon' and sid in canonical else old]=game+':'+gid
    c.update(sets=groups,products=products,aliases=aliases,setAliases=setaliases)
    pending=f.with_name(f.name+'.pending');pending.write_text(PREFIX+json.dumps(c,ensure_ascii=False,separators=(',',':'))+';\n',encoding='utf8');pending.replace(f)
    out=ROOT/'temp/catalog-restructure-2026-11-28/grouping-map.json';out.write_text(json.dumps({'sets':mapping,'cardIds':idmap,'codes':codemap,'legacySets':canonical,'counts':dict(Counter(s['game'] for s in groups))},ensure_ascii=False,indent=2),encoding='utf8')
    print('Unified',len(original),'products into',len(groups),'sets;',len(idmap),'descriptive card IDs;',Counter(s['game'] for s in groups))
if __name__=='__main__':main()
