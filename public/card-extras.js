(()=>{
  // Cardmarket usa la scheda integrata del browser. Solo TCGplayer richiede Chrome
  // per copia, menu contestuale e fallback se Chrome non è disponibile.
  document.addEventListener('click',event=>{
    if(event.defaultPrevented || event.button!==0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey)return;
    const link=event.target.closest?.('#card-dialog a.price-reference[href]');
    if(!link || !/Android/i.test(navigator.userAgent) || !matchMedia('(display-mode: standalone)').matches)return;
    const url=new URL(link.href);
    if(url.origin!=='https://www.tcgplayer.com' || url.username || url.password)return;
    const target=url.host+url.pathname+url.search;
    event.preventDefault();
    location.assign('intent://'+target+'#Intent;scheme=https;package=com.android.chrome;S.browser_fallback_url='+encodeURIComponent(url.href)+';end');
  });
  const files=new Map();
  function load(name){
    if(!files.has(name))files.set(name,new Promise((resolve,reject)=>{
      const s=document.createElement('script');
      s.src='./'+name+'.js';s.onload=resolve;s.onerror=()=>{files.delete(name);reject()};document.head.append(s);
    }));
    return files.get(name);
  }
  globalThis.loadMarketUSD=async games=>{
    const names=games.includes('pokemon')?['onepiece-usd','pokemon-usd']:['onepiece-usd'];
    await Promise.allSettled(names.map(load));
    return {onepiece:globalThis.ATLAS_USD,pokemon:globalThis.PK_USD};
  };
  const lang=()=>document.documentElement.lang.split('-')[0];
  const tr=(it,en,fr)=>({it,en,fr}[lang()]||en);
  const el=(tag,text,cls)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(text!=null)n.textContent=text;return n};
  const terms={
    LEADER:['Leader','Leader','Leader'],CHARACTER:['Character','Character','Personnage'],STAGE:['Stage','Stage','Lieu'],EVENT:['Event','Event','Événement'],
    Red:['Rosso','Red','Rouge'],Blue:['Blu','Blue','Bleu'],Purple:['Viola','Purple','Violet'],Green:['Verde','Green','Vert'],Yellow:['Giallo','Yellow','Jaune'],Black:['Nero','Black','Noir'],
    Slash:['Slash','Slash','Tranchant'],Strike:['Strike','Strike','Frappe'],Ranged:['Ranged','Ranged','Distance'],Wisdom:['Wisdom','Wisdom','Sagesse'],Special:['Special','Special','Spécial']
  };
  const term=x=>terms[x]?tr(...terms[x]):x;
  function gameplay(slot,c){
    const game=globalThis.ATLAS_GAME,r=game.byCard?.[c.id]||game.rules[c.code]||{};
    const details=el('section',null,'play-details');
    const grid=el('dl');
    function fact(name,value){
      if(value==null||value===''||value==='-')value='—';
      const item=el('div');item.append(el('dt',name),el('dd',value));grid.append(item);return item.lastElementChild;
    }
    const type=r.type||c.category;
    fact(tr('Tipo','Type','Type'),term(type));
    const colors={red:'#ed4852',blue:'#379aff',green:'#26bc81',purple:'#ac68ea',yellow:'#ffd348',black:'#121318'};
    function symbols(label,values,icons){
      const dd=fact(label,'—');
      if(!values||values==='-'||values==='?')return;
      dd.replaceChildren();
      if(!icons)dd.classList.add("stacked-types");
      for(const token of values.split(/[,;/]/)){
        const key=token.trim().toLowerCase();
        if(!key)continue;
        const chip=el('span',null,'play-symbol');
        if(icons?.[key]){
          const img=el('img');img.alt='';img.src='./popup/attr'+icons[key]+'.png';chip.append(img);
        }else if(colors[key]){
          const dot=el('i');dot.style.background=colors[key];chip.append(dot);
        }
        chip.append(term(key[0].toUpperCase()+key.slice(1)));dd.append(chip);
      }
    }
    symbols(tr('Colore','Color','Couleur'),r.color||c.colors?.join('/'));
    fact(type==='LEADER'?tr('Vita','Life','Vie'):tr('Costo','Cost','Coût'),r.cost);
    fact(tr('Potenza','Power','Puissance'),r.power);
    symbols(tr('Attributo','Attribute','Attribut'),r.attribute,{strike:1,slash:2,special:3,ranged:4,wisdom:5});

    fact(tr('Counter','Counter','Contre'),r.counter);
    const traits={
      'Straw Hat Crew':['Ciurma di Cappello di Paglia','Équipage de Chapeau de paille'],Navy:['Marina','Marine'],Supernovas:['Supernove','Supernovas'],'Land of Wano':['Paese di Wa','Pays des Wa'],'The Seven Warlords of the Sea':['Flotta dei Sette','Sept Grands Corsaires'],'Whitebeard Pirates':['Pirati di Barbabianca','Équipage de Barbe Blanche'],'Big Mom Pirates':['Pirati di Big Mom','Équipage de Big Mom'],'The Four Emperors':['Quattro Imperatori','Quatre Empereurs'],'Animal Kingdom Pirates':['Pirati delle Cento Bestie','Équipage des Cent Bêtes'],'Revolutionary Army':['Armata rivoluzionaria','Armée révolutionnaire'],'Donquixote Pirates':['Pirati di Donquijote','Équipage de Don Quichotte'],Animal:['Animale','Animal'],'Fish-Man':['Uomo-pesce','Homme-poisson'],'Sky Island':['Isola del cielo','Île céleste'],'Heart Pirates':['Pirati di Heart','Équipage du Heart'],'Red-Haired Pirates':['Pirati del Rosso','Équipage du Roux'],'Blackbeard Pirates':['Pirati di Barbanera','Équipage de Barbe Noire'],Giant:['Gigante','Géant'],'Fish-Man Island':['Isola degli uomini-pesce','Île des Hommes-Poissons'],'Kid Pirates':['Pirati di Kidd','Équipage de Kid'],Merfolk:['Tritoni e sirene','Sirènes et tritons'],'The Sun Pirates':['Pirati del Sole','Équipage du Soleil'],'Kuja Pirates':['Pirati Kuja','Équipage des Kuja'],'The Akazaya Nine':['Foderi Rossi','Neuf Fourreaux Rouges'],'Celestial Dragons':['Draghi Celesti','Dragons Célestes'],Scientist:['Scienziato','Scientifique'],Admiral:['Ammiraglio','Amiral']
    };
    const trait=x=>lang()==='it'&&!r.it?x:traits[x]?tr(traits[x][0],x,traits[x][1]):x;
    const subtype=(lang()==='fr'&&r.subtypeFr||r.subtype)?.split('/').map(x=>trait(x.trim())).join(' / ');

      fact(tr('Sottotipo','Subtype','Sous-type'),subtype);
    grid.lastElementChild.className='subtypes';
    const block=game.prints[c.id]||r.block;
    const blockValue=fact(tr('Blocco','Block','Bloc'),block);
    if(block&&block!=='-')blockValue.replaceChildren(el('span',block,'block-mark'));
    grid.insertBefore(grid.lastElementChild,grid.querySelector('.subtypes'));
    details.append(grid);
    const localized=r[lang()];
    for(const [i,text] of [r.text,r.trigger].entries()){
      const value=localized?.[i]?.replace(/\{([^{}]+)\}/g,(_,s)=>'{'+trait(s)+'}')||text;
      if(!value||value==='-')continue;
      const p=el('p');p.lang=localized?.[i]?lang():'en';
      if(i)p.append(el('b',localized?.[i]?tr('Innesco','Trigger','Déclenchement'):'Trigger','kw-trigger'),' ');
      const textBody=i?value.replace(/^\[(?:Trigger|Innesco|Déclenchement)\]\s*/i,''):value;
      for(const token of textBody.split(/(\[[^\]\n]+\])/)){
        if(!token.startsWith('[')){p.append(token);continue}
        const word=token.slice(1,-1),key=word.replace(/\s+/g,' ').trim();
        const kind=/^DON!!\s*[x×]\s*\d+$/i.test(key)?'don':
          /^(Trigger|Innesco|Déclenchement)$/i.test(key)?'trigger':
          /^(Once per turn|Una volta per turno|Une fois par tour)$/i.test(key)?'once':
          /^(Opponent.s turn|Durante il turno avversario|Tour adverse)$/i.test(key)?'timing':
          /^(Blocker|Bloccante|Bloqueur|Rush(?:: Character)?|Rapidità(?:: Personaggio)?|Initiative(?:\s*:\s*Personnage)?|Exil|Imblocable|Inarrestabile|Banish|Esilio|Bannissement|Double Attack|Doppio attacco|Double attaque|Unblockable|Imbloccabile)$/i.test(key)?'ability':
          /^(Counter|Contromossa|Contre)$/i.test(key)?'counter':
          /^(Your turn|Durante il tuo turno|Tuo turno|Votre tour|On Play|All.ingresso|Jouée|On K\.O\.|Al K\.O\.|En cas de KO|Activate\s*:\s*Main|Attiva\s*:\s*Principale|Activation\s*:\s*Principale|When Attacking|Quando attacca|En attaquant|On Block|Quando blocca|En bloquant|Main|Principale|End of Your Turn|Fine del tuo turno|Fin de votre tour|On Your Opponent.s Attack|Quando l.avversario attacca|Attaque adverse|Lors de l.attaque adverse)$/i.test(key)?'timing':'';
        p.append(kind?el('b',word,'kw-'+kind):word);
      }
      details.append(p);
    }
    slot.append(details);
  }
  async function pokemon(slot,c){
    const id=c.id.split('@')[0];
    if(c.category==='Trainer'){
      await load('pokemon-trainers').catch(()=>{});
      const data=globalThis.ATLAS_TRAINERS,t=data?.records[data.index[id]];
      if(t){
        const panel=el('section',null,'play-details pk-play');
        panel.append(el('strong',tr(t.nameIt||c.name,c.name,t.nameFr||c.name)));
        const description=tr(t.textIt||t.text,t.text,t.textFr||t.text);
        if(description)panel.append(el('p',description));
        slot.append(panel);
        return;
      }
    }
    const ref=globalThis.PK_INDEX?.[id];
    if(ref&&!globalThis.PK_RULES?.[ref[0]])await load('pokemon-game-'+ref[0]).catch(()=>{});

    const r=ref&&globalThis.PK_RULES?.[ref[0]]?.[ref[1]];
    if(!r&&!c.types?.length)return;
    const names={
      'Rapid Strike':['Colpo Rapido','Rapid Strike','Mille Poings'],'Single Strike':['Colpo Singolo','Single Strike','Poing Final'],'Fusion Strike':['Colpo Fusione','Fusion Strike','Poing de Fusion'],
      'Prism Star':['Stella Prisma','Prism Star','Prisme Étoile'],'Ultra Beast':['Ultracreatura','Ultra Beast','Ultra-Chimère'],
      'TAG TEAM':['ALLEATI','TAG TEAM','ESCOUADE'],Ancient:['Tempo Passato','Ancient','Temps passé'],Future:['Tempo Futuro','Future','Temps futur'],
      Radiant:['Lucente','Radiant','Radieux'],Restored:['Fossile','Restored','Restauré'],Tera:['Teracristal','Tera','Téracristal'],Baby:['Baby','Baby','Bébé'],Basic:['Base','Basic','Base'],'Stage 1':['Stadio 1','Stage 1','Niveau 1'],'Stage 2':['Stadio 2','Stage 2','Niveau 2'],Grass:['Erba','Grass','Plante'],Fire:['Fuoco','Fire','Feu'],Water:['Acqua','Water','Eau'],Lightning:['Lampo','Lightning','Électrique'],Fighting:['Lotta','Fighting','Combat'],Psychic:['Psiche','Psychic','Psy'],Colorless:['Incolore','Colorless','Incolore'],Darkness:['Oscurità','Darkness','Obscurité'],Metal:['Metallo','Metal','Métal'],Dragon:['Drago','Dragon','Dragon'],Fairy:['Folletto','Fairy','Fée']};
    const name=x=>names[x]?tr(...names[x]):x;
    const panel=el('section',null,'play-details pk-play'),grid=el('dl');
    panel.append(grid);slot.append(panel);
    // Original 281 × 232 sprite coordinates from pokemon-card.com/card-search.
    const symbols={
      Grass:[30,212],Fire:[217,142],Water:[60,212],Lightning:[150,212],
      Psychic:[247,142],Fighting:[90,212],Colorless:[0,212],Metal:[217,172],
      Darkness:[247,172],Dragon:[180,212],Fairy:[120,212],Free:[210,212]
    };
    function energy(type){
      const icon=el('span',null,'energy-icon'),spec=symbols[type];
      icon.title=name(type);icon.setAttribute('role','img');icon.setAttribute('aria-label',name(type));
      if(spec){
        icon.style.backgroundPosition=spec.map(n=>-n*.9+'px').join(' ');
      }else{
        icon.style.background='none';
        icon.textContent=type;
      }
      return icon;
    }
    function stat(label,value){
      const box=el('div');const dd=el('dd');dd.append(...(Array.isArray(value)&&value.length?value:[typeof value==='string'&&value||'—']));box.append(el('dt',label),dd);grid.append(box);
    }
    if(r)stat(tr('Evoluzione','Stage','Évolution'),r.subtypes?.map(name).join(' / '));
    stat(tr('Tipo','Type','Type'),(r?.types||c.types||[]).map(x=>{
      const row=el('span',null,'pk-type-row');row.append(energy(x),name(x));return row;
    }));
    grid.lastElementChild.querySelector('dd').classList.add('stacked-types');
    if(!r)return;
    stat(tr('PS','HP','PV'),r.hp);
    const mods=xs=>xs?.flatMap(x=>[energy(x.type),x.value]);
    stat(tr('Debolezza','Weakness','Faiblesse'),mods(r.weaknesses));
    stat(tr('Resistenza','Resistance','Résistance'),mods(r.resistances));
    stat(tr('Ritirata','Retreat','Retraite'),r.convertedRetreatCost?Array.from({length:r.convertedRetreatCost},()=>energy('Colorless')):'0');
    const suffix=({it:'It',fr:'Fr'})[lang()]||'';
    for(const a of [r.ancientTrait,...r.abilities||[],...r.attacks||[]].filter(Boolean)){
      const line=el('div',null,'pk-move');
      const title=el('strong');
      const badge=a===r.ancientTrait?tr('Tratto antico','Ancient Trait','Trait Antique'):({'Ability':tr('Abilità','Ability','Talent'),'Pokémon Power':tr('Potere Pokémon','Pokémon Power','Pouvoir Pokémon'),'Poké-Body':tr('Poké-Body','Poké-Body','Poké-Body'),'Poké-Power':tr('Poké-Power','Poké-Power','Poké-Power')})[a.type]||a.type;
      if(badge)title.append(el('span',badge,'ability-key'));
      title.append(...(a.cost||[]).map(energy),a['name'+suffix]||a.name);line.append(title);
      if(a.damage){line.classList.add('has-damage');line.append(el('b',a.damage,'attack-damage'))}

      if(a.text){
        const description=el('p');
        const tokens={G:'Grass',R:'Fire',W:'Water',L:'Lightning',P:'Psychic',F:'Fighting',D:'Darkness',M:'Metal',N:'Dragon',Y:'Fairy',C:'Colorless'};
        (a['text'+suffix]||a.text).split(/\{([GRWLPFDMNYC])\}/).forEach((part,i)=>description.append(i%2?energy(tokens[part]):part));
        line.append(description);
      }
      panel.append(line);
    }
    const rules=r.rules||[];
    for(const [i,text] of rules.entries()){
      if(rules.some(other=>other.endsWith(': '+text))||rules.indexOf(text)!==i)continue;
      const prefix=text.match(/^([^:]+):\s*/)?.[1];
      const rule=prefix?.replace(/ rule$/i,'') ||
        (/^As long as this Pokémon is on your Bench, prevent all damage/.test(text)?'Tera':'') ||
        (/Mega Evolution Pokémon ex/.test(text)?'Mega Evolution ex':
          text.match(/When (?:your |a )?(Pokémon[- ]\w+)/i)?.[1]||'');
      const labels={
        'Persim Berry':tr('Baccaki',rule,'Baie Kika'),'Wacan Berry':tr('Baccaparmen',rule,'Baie Parma'),
        'Chesto Berry':tr('Baccastagna',rule,'Baie Maron'),'Enigma Berry':tr('Baccaenigma',rule,'Baie Enigma'),
        'Rawst Berry':tr('Baccafrago',rule,'Baie Fraive'),'Pecha Berry':tr('Baccapesca',rule,'Baie Pêcha'),
        'Oran Berry':tr('Baccarancia',rule,'Baie Oran'),'Cheri Berry':tr('Baccaliegia',rule,'Baie Ceriz'),
        'Reaper Cloth':tr('Terrorpanno',rule,'Tissu Fauche'),'Moon Stone':tr('Pietralunare',rule,'Pierre Lune'),
        'Dusk Stone':tr('Neropietra',rule,'Pierre Nuit'),'Lustrous Orb':tr('Splendisfera',rule,'Orbe Perlé'),
        'Adamant Orb':tr('Adamasfera',rule,'Orbe Adamant'),'Magnet':tr('Calamita',rule,'Aimant'),'Honey':tr('Miele',rule,'Miel'),
        'Mega Evolution ex':tr('Megaevoluzione ex','Mega Evolution ex','Méga-Évolution ex'),
        'Mega Evolution':tr('Megaevoluzione','Mega Evolution','Méga-Évolution'),
        'BREAK Evolution':tr('Evoluzione TURBO','BREAK Evolution','Évolution TURBO'),
        'Radiant Pokémon':tr('Pokémon Lucente','Radiant Pokémon','Pokémon Radieux'),
        'Primal Reversion':tr('Archeorisveglio','Primal Reversion','Primo-Résurgence'),
        'TAG TEAM':tr('ALLEATI','TAG TEAM','ESCOUADE'),
        '◇ (Prism Star)':tr('Stella Prisma ◇','Prism Star ◇','Prisme Étoile ◇'),
        'How to play a Pokémon V-UNION':tr('Come giocare un Pokémon V-UNION',rule,'Comment jouer un Pokémon V-UNION'),
        Tera:name('Tera')
      };
      const label=labels[rule]||rule;
      const title=prefix&&!/ rule$/i.test(prefix)?label:
        tr('Regola '+label,label+' rule','Règle '+label).trim().replace(/^rule$/,'Rule');
      const line=el('div',null,'pk-move pk-rule'),body=el('p');
      const description=r['rules'+suffix]?.[i]||text;
      body.append(el('span',title,'ability-key'),' ',prefix&&description.startsWith(prefix+':')?description.slice(prefix.length+1).trim():description);
      line.append(body);panel.append(line);
    }
  }

  globalThis.atlasExtras=async(slot,c,language)=>{
    const request=slot.request=Symbol();
    slot.dataset.noI18n='';
    const op=c.game==='onepiece';
    await Promise.allSettled(op?[load('onepiece-game'),load('onepiece-usd')]:[load('pokemon-game'),load('pokemon-usd'),load('onepiece-usd')]);
    if(!slot.isConnected||request!==slot.request)return;
    slot.updateRules=async()=>{
      const key=JSON.stringify([lang(),op?c.id:globalThis.PK_INDEX?.[c.id]||c.id]);
      if(slot.ruleKey===key)return;
      const next=el('div');
      if(!op)await pokemon(next,c);
      else if(globalThis.ATLAS_GAME&&c.code!=='1/1000'&&!['DON!!','DON'].includes(c.category))gameplay(next,c);
      if(!slot.isConnected||slot.request!==request||lang()!==JSON.parse(key)[0])return;
      if(slot.firstElementChild&&next.firstElementChild)patchDetailNode(slot.firstElementChild,next.firstElementChild);
      else slot.replaceChildren(...next.childNodes);
      slot.ruleKey=key;
    };
    slot.updateRules();
    renderUsd(slot.parentElement,c,language);
  };
  globalThis.atlasVariantPrice=async(row,c,language)=>{
    await Promise.allSettled(c.game==='onepiece'?[load('onepiece-usd')]:[load('pokemon-usd'),load('onepiece-usd')]);
    if(row.isConnected)renderUsd(row,c,language);
  };
  function renderUsd(container,c,language){
    const op=c.game==='onepiece';
    const plot=container.querySelector('.history-plot');
    const data=op?globalThis.ATLAS_USD:{...globalThis.PK_USD,fx:globalThis.ATLAS_USD?.fx};
    const price=language==='en'&&data?.quotes?.[c.id];
    if(plot){Object.assign(plot,{usdReady:true,usd:data,product:price,dual:language==='en'});trendChart(plot)}
    {
      const panel=container.querySelector('.usd-value');
      if(panel){
        const value=el('a',price?.[1]>0?'$ '+price[1].toFixed(2):'—','price-reference');
        const query=[c.name,op?c.code:c.printedNumber||c.number,language==='ja'?'Japanese':''].filter(Boolean).join(' ');
        value.href=price?'https://www.tcgplayer.com/product/'+price[0]:
          'https://www.tcgplayer.com/search/all/product?view=grid&q='+encodeURIComponent(query);
        value.target='_blank';
        value.rel='noopener noreferrer';
        if(!price)value.replaceChildren(el('span','Cerca su TCGplayer'));
        value.append(' ↗');
        const stamp=price&&data.date?data.date.split('-').reverse().join('/'):'—';
        const line=el('div','','market-line');
        line.append(value,el('small',price?.[2]&&!op?price[2]:'Market Price'));
        panel.replaceChildren(el('small',stamp,'market-date'),line);
      }
    }
  };
  document.addEventListener('tcg:language-change',()=>document.querySelector('#card-dialog:not([hidden]) .card-extras')?.updateRules?.());
})();
