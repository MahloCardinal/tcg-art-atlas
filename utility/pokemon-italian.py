"""python utility/pokemon-italian.py temp/tcgdex.zip"""
import re, json, zipfile, sys, collections
from pathlib import Path
from pokemon_sources import apply_sources
z=zipfile.ZipFile(sys.argv[1])
root=Path(__file__).resolve().parents[1]/'public'
(root/'tcgdex-license.txt').write_bytes(z.read('cards-database-master/LICENSE'))
def norm(s):
    return re.sub(r'\s+',' ',s.replace('’',"'").replace('×','x')).strip()
def fields(src):
    for field,block in re.findall(r'\b(name|effect):\s*\{((?:[^{}]|\{[^{}]*\})*)\}',src):
        try: d={k:json.loads(v) for k,v in re.findall(r'\b(en|it|fr):\s*("(?:[^"\\]|\\.)*")',block)}
        except ValueError: continue
        d={k:v.replace('{title}:','').replace('{ASTRO}','ASTRO').strip() for k,v in d.items()}
        if d.get('en'):yield field,d
def canonical(s):
    s=re.sub(r'[-‐‑– ]GX\b',' GX',s)
    # TCGdex formats energy as {G}, Pokémon TCG Data spells it out.
    energy=dict(zip('GRWLPFDMNYC','Grass Fire Water Lightning Psychic Fighting Darkness Metal Dragon Fairy Colorless'.split()))
    s=re.sub(r'\{([GRWLPFDMNYC])\}',lambda m:energy[m[1]],s)
    return re.sub(r'\s+',' ',s.replace('“','"').replace('”','"').replace('…','...')).strip().rstrip('.')
french_names={}
pairs=collections.defaultdict(collections.Counter)
for path in z.namelist():
    if not path.startswith('cards-database-master/data/') or not path.endswith('.ts'):continue
    s=z.read(path).decode('utf8')
    start=re.search(r'\b(?:abilities|attacks):\s*\[',s)
    if not start:continue
    title=None
    pokemon=next((d for kind,d in fields(s[:start.start()]) if kind=='name'),{})
    if pokemon.get('fr'):french_names[pokemon['en']]=pokemon['fr']
    for field,d in fields(s[start.start():]):
        key=canonical(norm(d['en']))
        if field=='name':title=d
        for lang in ['it','fr']:
            if not d.get(lang):continue
            local=norm(d[lang]).replace('Pokémonon','Pokémon')
            pairs[lang,field,key,''][local]+=1
            if field=='effect' and title:
                pairs[lang,field,key,canonical(norm(title['en']))][local]+=1
                if title.get(lang):pairs[lang,'name',canonical(norm(title['en'])),key][norm(title[lang])]+=1

# Only vary damage/healing values, never the number of cards, targets or coins.
damage=re.compile(r'\b[1-9]\d*0(?= (?:more |less )?damage\b)')
damage_templates=collections.defaultdict(set)
move_names=collections.defaultdict(collections.Counter)
for (language,field,english,context),options in pairs.items():
    if context:continue
    if field=='name':
        move_names[language,english.casefold()].update(options)
        continue
    values=damage.findall(english)
    if len(values)!=1 or len(options)!=1:continue
    local=next(iter(options))
    amount=values[0]
    if re.findall(r'\d+',local).count(amount)!=1 or re.findall(r'\d+',english).count(amount)!=1:continue
    if not re.search(r'\b'+amount+r' (?:danni|danno|dégâts)\b',local):continue
    damage_templates[language,damage.sub('#',english)].add(re.sub(r'\b'+amount+r'\b','#',local))

# Reuse complete sentences only with identical quantities and an
# unambiguous translation. Never split abbreviations such as Mr. Mime.
def sentences(text):
    return re.split(r'(?<!Mr\.)(?<!Jr\.)(?<!K\.O\.)(?<=[.!?]) (?=[A-Z(])',text)

def sentence_key(text):
    return canonical(norm(text)).replace('Pokémon’s',"Pokémon's")

sentence_options=collections.defaultdict(set)
for (language,field,english,context),options in pairs.items():
    if field!='effect' or context:continue
    en=sentences(english)
    for localized in options:
        localized_sentences=sentences(localized)
        if len(en)!=len(localized_sentences):continue
        for a,b in zip(en,localized_sentences):
            if re.findall(r'\d+',a)!=re.findall(r'\d+',b):continue
            if a.count('(')!=a.count(')') or b.count('(')!=b.count(')'):continue
            if len(b)<len(a)*.5 or len(b)>len(a)*2.2:continue
            sentence_options[language,sentence_key(a)].add(b.rstrip('.'))

def combined_text(lang,value):
    if not value:return
    parts=sentences(norm(value))
    if len(parts)<2:return
    local=[]
    for part in parts:
        suggestion=common(part,lang) or extra_translation(lang,'effect',part)
        options=sentence_options.get((lang,sentence_key(part)))
        if not suggestion and options and len(options)==1:
            suggestion=next(iter(options))
            if part.endswith('.') and not suggestion.endswith(('.','!','?')):suggestion+='.'
        if not suggestion:return
        local.append(suggestion)
    return ' '.join(local)

def loose_key(value):
    # Allow punctuation, typography and wording variations, but preserve quantities.
    s=canonical(norm(value)).casefold().replace('pokémon','pokemon')
    s=s.replace("can't","cannot").replace("isn't","is not").replace("don't","do not")
    s=s.replace("damage done to","damage dealt to").replace('by damage from','by the damage from')
    s=re.sub(r'\b(?:1|one) of (your|their)\b',r'1 of \1',s)
    s=re.sub(r'\bthis attack does (\d+) damage',r'does \1 damage',s)
    s=re.sub(r'\b(?:then, )?shuffle your deck(?: afterward)?\b','shuffle your deck',s)
    return re.sub(r'[.,!?:;“”‘’"()\s]', '', s)

loose=collections.defaultdict(dict)
for (language,field,english,context),options in pairs.items():
    if context:continue
    for local in options:
        loose[language,field,loose_key(english)][loose_key(local)]=local

def relaxed_translation(lang,field,value):
    if not value:return
    options=loose.get((lang,field,loose_key(value)))
    if options and len(options)==1:return next(iter(options.values()))

phrases=json.loads(Path(__file__).with_name('pokemon-effect-phrases.json').read_text(encoding='utf8'))
def editorial_effect(lang,value):
    if not value:return
    pair=phrases.get(value)
    if pair:return pair[lang=='fr']
    numbers=re.findall(r'\d+',value)
    if len(numbers)==1 and int(numbers[0])>1:
        pair=phrases.get(value.replace(numbers[0],'{n}'))
        if pair:return pair[lang=='fr'].format(n=numbers[0])

def extra_translation(lang,field,value):
    if not value:return
    key=canonical(norm(value))
    if field=='name':
        choices=move_names.get((lang,key.casefold()))
        if choices:
            best,n=choices.most_common(1)[0]
            if len(choices)==1 or n>=3 and n>sum(choices.values())/2:return best
        return {
            'Union Gain':('Unione Energetica', 'Gain Union'),
            'Duplicate':('Duplicazione', 'Duplication'),
            'Aqua Sonic':('Idrosonica', 'Aqua Sonique'),
            'Sweet Sleeping Face':('Dolce dormita', 'Doux Visage Endormi'),
            'Sonicboom':('Sonicboom', 'Sonicboom'),
            'Rend':('Lacerazione', 'Lacération'),
            'Crystal Type':('Tipo Cristallo', 'Type Cristal'),
            'Magnitude':('Magnitudo', 'Ampleur'),
            'Dark Mind':('Mente Oscura', 'Esprit Sombre'),
            'Magma Punch':('Pugno Magmatico', 'Poing Magma'),
            'Stages of Evolution':('Stadi evolutivi', 'Stades d’Évolution'),
            'Plunder':('Saccheggio', 'Pillage'),
            'Scary Face':('Visotruce', 'Grimace'),
            'Sacred Sword':('Spadasolenne', 'Lame Sainte'),
            'Blue Flare':('Fuocoblu', 'Flamme Bleue'),
            'Present':('Regalino', 'Cadeau'),
            'Energy Draw':('Pesca Energia', 'Pioche Énergie'),
            'Temperamental Weather':('Tempo Capriccioso', 'Météo Capricieuse'),
            'Granite Head':('Testa di Granito', 'Tête de Granit'),
            'All You Can Eat':('A volontà', 'À Volonté'),
            'Thunder Wave':('Tuononda', 'Cage Éclair'),
            'Absorb':('Assorbimento', 'Vol-Vie'),
            'Double Scratch':('Doppio Graffio', 'Double Griffe'),
            'Super Singe':('Super Scottatura', 'Super Brûlure'),
            'Mind Shock':('Shock Mentale', 'Choc Mental'),
            'Claw':('Artiglio', 'Griffe'),
            'Yawn':('Sbadiglio', 'Bâillement'),
            'Steel Wing':('Alacciaio', 'Aile d’Acier'),
            'Super Psy':('Super Psiche', 'Super Psy'),
            'Shell Attack':('Attacco Guscio', 'Attaque Carapace'),
            'Burst Wheel':('Ruota Esplosiva', 'Roue Explosive'),
            'Smash Punch':('Pugno Devastante', 'Poing Fracassant'),
            'Tail Snap':('Scatto di Coda', 'Coup de Queue'),
            'Self-healing':('Autoguarigione', 'Auto-Guérison'),
            'Tail Rap':('Codasberla', 'Claque Queue'),
            'Zero Vanish-GX':('Scomparsa Zero-GX', 'Disparition Zéro-GX'),
            'Timeless-GX':('Senzatempo-GX', 'Intemporel-GX'),
            'Baby Evolution':('Evoluzione Baby','Évolution Bébé'),
            'Flail':('Flagello','Fléau'),'Lunge':('Assalto','Furie-Bond'),
            'Will-O-Wisp':('Fuocofatuo','Feu Follet'),"Will-o'-the-wisp":('Fuocofatuo','Feu Follet'),
            'Shuffle':('Rimescola','Mélange'),'Double Kick':('Doppiocalcio','Double Pied'),
            'Flame Tail':('Codafiammante','Queue de Feu'),'Knuckle Punch':('Pugnoduro','Coup de Poing'),
            'Form Change':('Cambio di forma','Changement de Forme'),'Stun Spore':('Paralizzante','Para-Spore'),
            'Draining Kiss':('Assorbibacio','Vampibaiser'),'Karate Chop':('Colpokarate','Poing Karaté'),
            'Aura Sphere':('Forzasfera','Aurasphère'),'Poisonpowder':('Velenpolvere','Poudre Toxik'),
            'Headbutt':('Bottintesta','Coup d’Boule'),'Gnaw':('Rosicchiamento','Ronge'),
            'Collect':('Raccolta','Collecte'),'Pound':('Botta','Écras’Face'),
            'Razor Leaf':('Foglielama','Tranch’Herbe'),'Wing Attack':('Attacco d’Ala','Cru-Ailes'),
            'Dragon Claw':('Dragartigli','Dracogriffe'),'Confuse Ray':('Stordiraggio','Onde Folie'),
            'Vine Whip':('Frustata','Fouet Lianes'),'Fury Swipes':('Sfuriate','Combo-Griffe'),
            'Metal Claw':('Ferrartigli','Griffe Acier'),'Rock Throw':('Sassata','Jet-Pierres'),
            'Horn Attack':('Incornata','Koud’Korne'),'Aurora Beam':('Raggiaurora','Onde Boréale')
        }.get(key,(None,None))[lang=='fr']
    values=damage.findall(key)
    options=damage_templates.get((lang,damage.sub('#',key)))
    if len(values)==1 and options and len(options)==1:
        return next(iter(options)).replace('#',values[0])

def common(s,lang):
    fr=lang=='fr'
    if not s:return
    def t(it,french):return french if fr else it
    s=norm(s)
    exact={
        "Discard a Special Energy from your opponent's Active Pokémon.":t("Scarta un’Energia speciale dal Pokémon attivo del tuo avversario.","Défaussez une Énergie spéciale du Pokémon Actif de votre adversaire."),
        "This attack's damage is not affected by Resistance.":t("I danni di questo attacco non sono influenzati dalla resistenza.","Les dégâts de cette attaque ne sont pas affectés par la Résistance."),
        "Your opponent switches their Active Pokémon with 1 of their Benched Pokémon.":t("Il tuo avversario scambia il suo Pokémon attivo con uno dei Pokémon nella sua panchina.","Votre adversaire échange son Pokémon Actif contre l’un de ses Pokémon de Banc."),
        "Choose 1 card from your opponent's hand without looking. Look at the card you chose, then have your opponent shuffle that card into his or her deck.":t("Scegli una carta dalla mano del tuo avversario senza guardare. Guarda la carta scelta, poi il tuo avversario la rimischia nel suo mazzo.","Choisissez une carte de la main de votre adversaire sans regarder. Regardez la carte choisie, puis votre adversaire la mélange avec son deck."),
        "This attack's damage isn't affected by Weakness, Resistance, Poké-Powers, Poké-Bodies, or any other effects on the Defending Pokémon.":t("I danni di questo attacco non sono influenzati da debolezza, resistenza, Poké-Power, Poké-Body o altri effetti sul Pokémon difensore.","Les dégâts de cette attaque ne sont pas affectés par la Faiblesse, la Résistance, les Poké-Powers, les Poké-Bodies ou tout autre effet sur le Pokémon Défenseur."),
        "Discard an Energy from your opponent's Active Pokémon.":t("Scarta un’Energia dal Pokémon attivo del tuo avversario.","Défaussez une Énergie du Pokémon Actif de votre adversaire."),
        "Discard all Energy from this Pokémon.":t("Scarta tutte le Energie da questo Pokémon.","Défaussez toutes les Énergies de ce Pokémon."),
        "Heal from this Pokémon the same amount of damage you did to your opponent's Active Pokémon.":t("Cura questo Pokémon da un numero di danni pari a quelli inflitti al Pokémon attivo del tuo avversario.","Soignez ce Pokémon d’autant de dégâts que vous en avez infligés au Pokémon Actif de votre adversaire."),
        "Search your deck for a Pokémon, reveal it, and put it into your hand. Then, shuffle your deck.":t("Cerca nel tuo mazzo un Pokémon, mostralo e aggiungilo alle carte che hai in mano. Poi rimischia le carte del tuo mazzo.","Cherchez dans votre deck un Pokémon, montrez-le et ajoutez-le à votre main. Mélangez ensuite votre deck."),
        "Search your deck for a card that evolves from this Pokémon and put it onto this Pokémon to evolve it. Then, shuffle your deck.":t("Cerca nel tuo mazzo una carta che si evolve da questo Pokémon e metticela sopra per farlo evolvere. Poi rimischia le carte del tuo mazzo.","Cherchez dans votre deck une carte Évolution de ce Pokémon et placez-la sur ce Pokémon pour le faire évoluer. Mélangez ensuite votre deck."),
        "This Pokémon can evolve during your first turn or the turn you play it.":t("Questo Pokémon può evolversi durante il tuo primo turno o nel turno in cui lo giochi.","Ce Pokémon peut évoluer pendant votre premier tour ou pendant le tour où vous le jouez."),
        "If any damage is done to this Pokémon by attacks, flip a coin. If heads, prevent that damage.":t("Se questo Pokémon subisce danni da un attacco, lancia una moneta. Se esce testa, previeni quei danni.","Si une attaque inflige des dégâts à ce Pokémon, lancez une pièce. Si c’est face, évitez ces dégâts."),
    }
    m=re.fullmatch(r"Once during your turn \(before your attack\), you may put (.+?) from your hand onto (.+?) \(this counts as evolving \2\) and remove all damage counters from \2\.",s)
    if m:
        x,y=m.groups()
        return t(f'Una volta durante il tuo turno, prima di attaccare, puoi mettere {x} dalla tua mano su {y} per far evolvere {y} e rimuovere tutti i segnalini danno da {y}.',f'Une fois pendant votre tour, avant votre attaque, vous pouvez placer {french_names.get(x,x)} de votre main sur {french_names.get(y,y)} pour le faire évoluer et en retirer tous les marqueurs de dégâts.')
    m=re.fullmatch(r"Does (\d+) damage to each (Benched Pokémon \(both yours and your opponent's\)|of your opponent's Pokémon|of your Benched Pokémon|of your opponent's Benched Pokémon that has any damage counters on it)\. \(Don't apply Weakness and Resistance for Benched Pokémon\.\)",s)
    if m:
        who={'Benched':t('Pokémon in panchina, sia tuo sia del tuo avversario','Pokémon de Banc, les vôtres comme ceux de votre adversaire'),'of your Benched':t('tuo Pokémon in panchina','Pokémon de votre Banc'),"of your opponent's Benched":t('Pokémon nella panchina del tuo avversario che ha dei segnalini danno','Pokémon du Banc adverse ayant des marqueurs de dégâts'),"of your opponent's":t('Pokémon del tuo avversario','Pokémon de votre adversaire')}
        target=next(v for k,v in who.items() if m[2].startswith(k))
        return t(f'Infligge {m[1]} danni a ogni {target}. Non applicare debolezza e resistenza ai Pokémon in panchina.',f'Inflige {m[1]} dégâts à chaque {target}. N’appliquez ni la Faiblesse ni la Résistance aux Pokémon de Banc.')
    m=re.fullmatch(r"Choose 1 of your opponent's Benched Pokémon\. This attack does (\d+) damage to that Pokémon\. \(Don't apply Weakness and Resistance for Benched Pokémon\.\)",s)
    if m:return t(f'Scegli un Pokémon nella panchina del tuo avversario. Questo attacco gli infligge {m[1]} danni. Non applicare debolezza e resistenza ai Pokémon in panchina.',f'Choisissez un Pokémon de Banc adverse. Cette attaque lui inflige {m[1]} dégâts. N’appliquez ni la Faiblesse ni la Résistance aux Pokémon de Banc.')
    m=re.fullmatch(r"Does (\d+) more damage for each (Grass |Fire |Water |Lightning |Metal |Psychic |Darkness |Fighting |Fairy |Colorless |)Energy attached to (this Pokémon|the Defending Pokémon|your opponent's Active Pokémon)\.",s)
    if m:
        kind={'Grass':'G','Fire':'R','Water':'W','Lightning':'L','Metal':'M','Psychic':'P','Darkness':'D','Fighting':'F','Fairy':'Y','Colorless':'C'}
        energy=' {'+kind[m[2].strip()]+'}' if m[2] else ''
        target={'this Pokémon':t('a questo Pokémon','à ce Pokémon'),'the Defending Pokémon':t('al Pokémon difensore','au Pokémon Défenseur'),"your opponent's Active Pokémon":t('al Pokémon attivo del tuo avversario','au Pokémon Actif de votre adversaire')}[m[3]]
        return t(f'Infligge {m[1]} danni in più per ogni Energia{energy} assegnata {target}.',f'Inflige {m[1]} dégâts supplémentaires pour chaque Énergie{energy} attachée {target}.')
    m=re.fullmatch(r'Does (\d+) damage to each Defending Pokémon\.',s)
    if m:return t(f'Infligge {m[1]} danni a ogni Pokémon difensore.',f'Inflige {m[1]} dégâts à chaque Pokémon Défenseur.')
    m=re.fullmatch(r'Search your deck for up to (\d+) (cards and put them|Basic Energy cards, reveal them, and put them) into your hand\. Then, shuffle your deck\.',s)
    if m:
        target=t('carte Energia base, mostrale e aggiungile','cartes Énergie de base, montrez-les et ajoutez-les') if m[2].startswith('Basic') else t('carte e aggiungile','cartes et ajoutez-les')
        return t(f'Cerca nel tuo mazzo fino a {m[1]} {target} alle carte che hai in mano. Poi rimischia le carte del tuo mazzo.',f'Cherchez dans votre deck jusqu’à {m[1]} {target} à votre main. Mélangez ensuite votre deck.')
    exact.update({
        "This attack's damage isn't affected by any effects on the Defending Pokémon.":t('Gli effetti sul Pokémon difensore non influenzano i danni di questo attacco.','Les effets en action sur le Pokémon Défenseur n’affectent pas les dégâts de cette attaque.'),
        "Heal from this Pokémon the same amount of damage you did to the Defending Pokémon.":t('Cura questo Pokémon da un numero di danni pari a quelli inflitti al Pokémon difensore.','Soignez ce Pokémon d’autant de dégâts que vous en avez infligés au Pokémon Défenseur.'),
        "The Defending Pokémon can't retreat until the end of your opponent's next turn.":t('Il Pokémon difensore non può ritirarsi fino alla fine del prossimo turno del tuo avversario.','Le Pokémon Défenseur ne peut pas battre en retraite avant la fin du prochain tour de votre adversaire.'),
        "This attack's damage isn't affected by Resistance, Poké-Powers, Poké-Bodies, or any other effects on the Defending Pokémon.":t('I danni di questo attacco non sono influenzati da resistenza, Poké-Power, Poké-Body o altri effetti sul Pokémon difensore.','Les dégâts de cette attaque ne sont pas affectés par la Résistance, les Poké-Powers, les Poké-Bodies ou tout autre effet sur le Pokémon Défenseur.'),
        "Flip a coin. If heads, prevent all damage done to this Pokémon by attacks during your opponent's next turn.":t('Lancia una moneta. Se esce testa, previeni tutti i danni inflitti a questo Pokémon dagli attacchi durante il prossimo turno del tuo avversario.','Lancez une pièce. Si c’est face, évitez tous les dégâts infligés à ce Pokémon par des attaques pendant le prochain tour de votre adversaire.'),
        "If your opponent has any Benched Pokémon, he or she chooses 1 of them and switches it with the Defending Pokémon. (Do the damage before switching the Pokémon.)":t('Se il tuo avversario ha Pokémon in panchina, ne sceglie uno e lo scambia con il Pokémon difensore. Infliggi i danni prima dello scambio.','Si votre adversaire a des Pokémon de Banc, il en choisit un et l’échange contre le Pokémon Défenseur. Infligez les dégâts avant cet échange.'),
        "Search your deck for an Item card, reveal it, and put it into your hand. Then, shuffle your deck.":t('Cerca nel tuo mazzo una carta Strumento, mostrala e aggiungila alle carte che hai in mano. Poi rimischia le carte del tuo mazzo.','Cherchez dans votre deck une carte Objet, montrez-la et ajoutez-la à votre main. Mélangez ensuite votre deck.'),
        "(You can't use more than 1 GX attack in a game.)":t('(Non puoi usare più di un attacco GX a partita.)','(Vous ne pouvez utiliser qu’une attaque GX par partie.)'),
        "(You can't use more than 1 VSTAR Power in a game.)":t('(Non puoi usare più di un Potere V ASTRO a partita.)','(Vous ne pouvez utiliser qu’une Puissance VSTAR par partie.)'),
        "Once during your turn, you may attach a Fire Energy card, a Fighting Energy card, or 1 of each from your discard pile to your Pokémon in any way you like.":t('Una volta durante il tuo turno, puoi assegnare a piacimento ai tuoi Pokémon una carta Energia {R}, una carta Energia {F} o una di ciascun tipo dalla tua pila degli scarti.','Une fois pendant votre tour, vous pouvez attacher à vos Pokémon comme il vous plaît une carte Énergie {R}, une carte Énergie {F} ou une de chaque type de votre pile de défausse.')
    })
    m=re.fullmatch(r'Does (\d+) damage plus (\d+) more damage for each Energy attached to the Defending Pokémon\.',s)
    if m:return t(f'Infligge {m[1]} danni più altri {m[2]} danni per ogni Energia assegnata al Pokémon difensore.',f'Inflige {m[1]} dégâts plus {m[2]} dégâts supplémentaires pour chaque Énergie attachée au Pokémon Défenseur.')
    m=re.fullmatch(r'If the Defending Pokémon (already has any damage counters on it|is an Evolved Pokémon), this attack does (\d+) damage plus (\d+) more damage\.',s)
    if m:
        condition=t('ha già dei segnalini danno','a déjà des marqueurs de dégâts') if m[1].startswith('already') else t('è un Pokémon Evoluzione','est un Pokémon Évolué')
        return t(f'Se il Pokémon difensore {condition}, questo attacco infligge {m[2]} danni più altri {m[3]} danni.',f'Si le Pokémon Défenseur {condition}, cette attaque inflige {m[2]} dégâts plus {m[3]} dégâts supplémentaires.')
    m=re.fullmatch(r"Choose (\d+) of your opponent's Pokémon\. This attack does (\d+) damage to each of them\. \(Don't apply Weakness and Resistance for Benched Pokémon\.\)",s)
    if m:return t(f'Scegli {m[1]} Pokémon del tuo avversario. Questo attacco infligge {m[2]} danni a ciascuno di essi. Non applicare debolezza e resistenza ai Pokémon in panchina.',f'Choisissez {m[1]} Pokémon de votre adversaire. Cette attaque inflige {m[2]} dégâts à chacun d’eux. N’appliquez ni la Faiblesse ni la Résistance aux Pokémon de Banc.')
    m=re.fullmatch(r'Attach up to (\d+) (\w+) Energy cards from your discard pile to this Pokémon\.',s)
    if m:
        symbol=dict(zip('Grass Fire Water Lightning Psychic Fighting Darkness Metal Fairy'.split(),'GRWLPFDMY')).get(m[2])
        if symbol:return t(f'Assegna a questo Pokémon fino a {m[1]} carte Energia {{{symbol}}} dalla tua pila degli scarti.',f'Attachez à ce Pokémon jusqu’à {m[1]} cartes Énergie {{{symbol}}} de votre pile de défausse.')
    m=re.fullmatch(r"Put (\d+) cards from your discard pile into your hand\. \(You can't use more than 1 GX attack in a game\.\)",s)
    if m:return t(f'Riprendi in mano {m[1]} carte dalla tua pila degli scarti. Non puoi usare più di un attacco GX a partita.',f'Ajoutez à votre main {m[1]} cartes de votre pile de défausse. Vous ne pouvez utiliser qu’une attaque GX par partie.')
    if s in exact:return exact[s]
    m=re.fullmatch(r"Does (\d+) damage to (each|[2-9]) of your opponent's Benched Pokémon\. \(Don't apply Weakness and Resistance for Benched Pokémon\.\)",s)
    if m:
        who=t('ciascuno','chacun') if m[2]=='each' else m[2]
        return t(f"Infligge {m[1]} danni a {who} dei Pokémon nella panchina del tuo avversario. Non applicare debolezza e resistenza ai Pokémon in panchina.",f"Inflige {m[1]} dégâts à {who} des Pokémon de Banc de votre adversaire. N’appliquez ni la Faiblesse ni la Résistance aux Pokémon de Banc.")
    m=re.fullmatch(r"Put (\d+) damage counters on your opponent's Pokémon in any way you like\.",s)
    if m:return t(f"Distribuisci {m[1]} segnalini danno a piacimento tra i Pokémon del tuo avversario.",f"Placez {m[1]} marqueurs de dégâts comme il vous plaît sur les Pokémon de votre adversaire.")
    m=re.fullmatch(r"Discard (\d+) Energy from this Pokémon\.",s)
    if m:return t(f"Scarta {m[1]} Energie da questo Pokémon.",f"Défaussez {m[1]} Énergies de ce Pokémon.") if m[1]!='1' else t("Scarta un’Energia da questo Pokémon.","Défaussez une Énergie de ce Pokémon.")
    m=re.fullmatch(r"Choose 1 of your opponent's Pokémon\. This attack does (\d+) damage to that Pokémon\. This attack's damage isn't affected by Weakness (or Resistance|, Resistance, Poké-Powers, Poké-Bodies, or any other effects on that Pokémon)\.",s.replace('Weakness,','Weakness ,'))
    if m:
        extra=m[2].startswith(',')
        return t(f"Scegli uno dei Pokémon del tuo avversario. Questo attacco gli infligge {m[1]} danni senza applicare "+("debolezza, resistenza, Poké-Power, Poké-Body o altri effetti su quel Pokémon." if extra else "debolezza o resistenza."),f"Choisissez un Pokémon de votre adversaire. Cette attaque lui inflige {m[1]} dégâts sans appliquer "+("la Faiblesse, la Résistance, les Poké-Powers, les Poké-Bodies ou tout autre effet sur ce Pokémon." if extra else "la Faiblesse ou la Résistance."))
    m=re.fullmatch(r"Does (\d+) damage to 1 of your opponent's Benched Pokémon\. \(Don't apply Weakness and Resistance for Benched Pokémon\.\)",s)
    if m:return t(f"Infligge {m[1]} danni a uno dei Pokémon nella panchina del tuo avversario. Non applicare debolezza e resistenza ai Pokémon in panchina.",f"Inflige {m[1]} dégâts à un Pokémon de Banc de votre adversaire. N’appliquez ni la Faiblesse ni la Résistance aux Pokémon de Banc.")
    m=re.fullmatch(r"If the Defending Pokémon is Pokémon-ex, this attack does (\d+) damage plus (\d+) more damage\.",s)
    if m:return t(f"Se il Pokémon difensore è un Pokémon-ex, questo attacco infligge {m[1]} danni più altri {m[2]} danni.",f"Si le Pokémon Défenseur est un Pokémon-ex, cette attaque inflige {m[1]} dégâts plus {m[2]} dégâts supplémentaires.")
    m=re.fullmatch(r'Flip a coin\. If heads, this attack does (\d+) damage plus (\d+) more damage(?:; if tails, this attack does (\d+) damage)?\.',s)
    if m:
        return t(f'Lancia una moneta. Se esce testa, questo attacco infligge {m[1]} danni più altri {m[2]}.',f'Lancez une pièce. Si c’est face, cette attaque inflige {m[1]} dégâts plus {m[2]} dégâts supplémentaires.')+(t(f' Se esce croce, infligge {m[3]} danni.',f' Si c’est pile, elle inflige {m[3]} dégâts.') if m[3] else '')
    m=re.fullmatch(r'Flip (\d+) coins\. This attack does (?:(\d+) damage plus )?(\d+) more damage for each heads\.',s)
    if m:return t(f'Lancia {m[1]} monete. Questo attacco infligge '+(m[2]+' danni più ' if m[2] else '')+m[3]+' danni in più per ogni testa.',f'Lancez {m[1]} pièces. Cette attaque inflige '+(m[2]+' dégâts plus ' if m[2] else '')+m[3]+' dégâts supplémentaires par côté face.')
    m=re.fullmatch(r"(?:Choose 1 of your opponent's Pokémon\. This attack does (\d+) damage to that Pokémon|This attack does (\d+) damage to (each|1) of your opponent's Pokémon)\. \(Don't apply Weakness and Resistance for Benched Pokémon\.\)",s)
    if m:
        n=m[1] or m[2]
        return t(f'Questo attacco infligge {n} danni a '+('ciascuno dei Pokémon' if m[3]=='each' else 'un Pokémon a tua scelta')+' del tuo avversario. Non applicare debolezza e resistenza ai Pokémon in panchina.',f'Cette attaque inflige {n} dégâts à '+('chacun des Pokémon adverses' if m[3]=='each' else 'un Pokémon adverse de votre choix')+'. N’appliquez ni la Faiblesse ni la Résistance aux Pokémon de Banc.')
    if re.fullmatch(r'Flip a coin\. If heads, discard an Energy(?: card)? attached to the Defending Pokémon\.',s):
        return t('Lancia una moneta. Se esce testa, scarta un’Energia assegnata al Pokémon difensore.','Lancez une pièce. Si c’est face, défaussez une Énergie attachée au Pokémon Défenseur.')
    if s=="Discard the top card of your opponent's deck.":return t('Scarta la prima carta del mazzo avversario.','Défaussez la première carte du deck adverse.')
    m=re.fullmatch(r'(?:This attack does|Does) (\d+) more damage for each damage counter on this Pokémon\.',s)
    if m:return t(f'Questo attacco infligge {m[1]} danni in più per ogni segnalino danno su questo Pokémon.',f'Cette attaque inflige {m[1]} dégâts supplémentaires pour chaque marqueur de dégâts sur ce Pokémon.')
    if s=="Choose 1 of the Defending Pokémon's attacks. That Pokémon can't use that attack during your opponent's next turn.":
        return t('Scegli un attacco del Pokémon difensore. Quel Pokémon non può usare quel particolare attacco durante il prossimo turno del tuo avversario.','Choisissez une attaque du Pokémon Défenseur. Ce Pokémon ne peut pas utiliser cette attaque pendant le prochain tour de votre adversaire.')
    if s in ('You may switch this Pokémon with 1 of your Benched Pokémon.','Switch this Pokémon with 1 of your Benched Pokémon.'):
        return (t('Puoi scambiare','Vous pouvez échanger') if s.startswith('You') else t('Scambia','Échangez'))+t(' questo Pokémon con uno dei tuoi Pokémon in panchina.',' ce Pokémon contre un de vos Pokémon de Banc.')

    m=re.fullmatch(r'Search your deck for up to (\d+) Basic Pokémon and put them onto your Bench\. Then, shuffle your deck\.',s)
    if m:return t(f'Cerca nel tuo mazzo fino a {m[1]} Pokémon Base e mettili in panchina. Poi rimischia il mazzo.',f'Cherchez dans votre deck jusqu’à {m[1]} Pokémon de base et placez-les sur votre Banc. Mélangez ensuite votre deck.')
    if s=="Flip a coin. If heads, discard an Energy from your opponent's Active Pokémon.":
        return t('Lancia una moneta. Se esce testa, scarta un’Energia dal Pokémon attivo del tuo avversario.','Lancez une pièce. Si c’est face, défaussez une Énergie du Pokémon Actif de votre adversaire.')
    if s=='Once during your turn (before your attack), you may put Pikachu from your hand onto Pichu (this counts as evolving Pichu) and remove all damage counters from Pichu.':
        return t('Una volta durante il tuo turno, prima di attaccare, puoi mettere Pikachu dalla mano su Pichu (questo equivale a far evolvere Pichu) e rimuovere tutti i segnalini danno da Pichu.','Une fois pendant votre tour, avant votre attaque, vous pouvez placer Pikachu de votre main sur Pichu (cela revient à faire évoluer Pichu) et retirer tous les marqueurs de dégâts de Pichu.')
    if s=='As often as you like during your turn, you may attach a Water Energy card from your hand to 1 of your Benched Water Pokémon.':
        return t('Durante il tuo turno, tutte le volte che vuoi, puoi assegnare una carta Energia Acqua dalla mano a uno dei tuoi Pokémon Acqua in panchina.','Autant de fois que vous le souhaitez pendant votre tour, vous pouvez attacher une Énergie Eau de votre main à un de vos Pokémon Eau de Banc.')
    m=re.fullmatch(r"Once during your turn \(before your attack\), you may search your deck for another (Unown|Ditto|Deoxys) and switch it with \1\. \(Any cards attached to \1, damage counters, Special Conditions, and effects on it are now on the new Pokémon\.\) If you do, put \1 on top of your deck\. Shuffle your deck afterward\. You can't use more than 1 (Shuffle|Duplicate|Form Change) Poké-Power each turn\.",s)
    if m:
        who=m[1] if not fr else {'Unown':'Zarbi','Ditto':'Métamorph','Deoxys':'Deoxys'}[m[1]]
        return t(f'Una volta durante il tuo turno, prima di attaccare, puoi cercare nel mazzo un altro {who} e scambiarlo con questo {who}. Tutte le carte assegnate, i segnalini danno, le condizioni speciali e gli effetti si trasferiscono al nuovo Pokémon. Se lo fai, metti {who} in cima al mazzo. Poi rimischia il mazzo. Non puoi usare più di un Poké-Power {m[2]} per turno.',f'Une fois pendant votre tour, avant votre attaque, vous pouvez chercher un autre {who} dans votre deck et l’échanger contre ce {who}. Toutes les cartes attachées, les marqueurs de dégâts, les États Spéciaux et les effets sont transférés au nouveau Pokémon. Dans ce cas, placez {who} sur le dessus de votre deck. Mélangez ensuite votre deck. Vous ne pouvez utiliser qu’un seul Poké-Power {m[2]} par tour.')

    status={'Burned':('bruciato','Brûlé'),'Paralyzed':('paralizzato','Paralysé'),'Confused':('confuso','Confus'),'Poisoned':('avvelenato','Empoisonné'),'Asleep':('addormentato','Endormi')}
    m=re.fullmatch(r"(Flip a coin\. If heads, )?([Tt]he Defending Pokémon|[Yy]our opponent's Active Pokémon) is now (\w+)\.",s)
    if m and m[3] in status:
        subject=t('il Pokémon difensore','le Pokémon Défenseur') if 'Defending' in m[2] else t('il Pokémon attivo del tuo avversario','le Pokémon Actif de votre adversaire')
        return (t('Lancia una moneta. Se esce testa, ','Lancez une pièce. Si c’est face, ')+subject if m[1] else subject[0].upper()+subject[1:])+t(' è ',' est ')+t(*status[m[3]])+'.'
    m=re.fullmatch(r'Flip (\d+) coins\. This attack does (\d+) (?:damage times the number of heads|damage for each heads)\.',s)
    if m:return t(f'Lancia {m[1]} monete. Questo attacco infligge {m[2]} danni per ogni testa.',f'Lancez {m[1]} pièces. Cette attaque inflige {m[2]} dégâts par côté face.')
    m=re.fullmatch(r'Flip a coin\. If heads, this attack does (\d+) more damage\.',s)
    if m:return t(f'Lancia una moneta. Se esce testa, questo attacco infligge {m[1]} danni in più.',f'Lancez une pièce. Si c’est face, cette attaque inflige {m[1]} dégâts supplémentaires.')
    m=re.fullmatch(r"(?:Does|This attack does) (\d+) damage to 1 of your opponent's Benched Pokémon\. \(Don't apply Weakness and Resistance for Benched Pokémon\.\)",s)
    if m:return t(f'Questo attacco infligge {m[1]} danni a un Pokémon nella panchina del tuo avversario. Non applicare debolezza e resistenza ai Pokémon in panchina.',f'Cette attaque inflige {m[1]} dégâts à un Pokémon de Banc adverse. N’appliquez ni la Faiblesse ni la Résistance aux Pokémon de Banc.')
    m=re.fullmatch(r'This Pokémon is both (\w+) (\w+) type\.',s)
    types=dict(zip('Fire Lightning Water Grass Psychic Darkness Metal Fighting Colorless'.split(),('Feu Électrique Eau Plante Psy Obscurité Métal Combat Incolore' if fr else 'Fuoco Lampo Acqua Erba Psiche Oscurità Metallo Lotta Incolore').split()))
    if m and m[1] in types and m[2] in types:return t('Questo Pokémon è di tipo ','Ce Pokémon est de type ')+types[m[1]]+' / '+types[m[2]]+'.'
    m=re.fullmatch(r'Primal Reversion rule: When 1 of your Pokémon becomes Primal (.+), your turn ends\.',s)
    if m:return t(f'Quando uno dei tuoi Pokémon diventa Archeo{m[1]}, il tuo turno finisce.',f'Quand un de vos Pokémon devient Primo-{m[1]}, votre tour se termine.')
    if s.startswith(('If this Baby Pokémon is your Active Pokémon and your opponent','If your Active Pokémon is a Baby Pokémon and your opponent')) and s.endswith(("your opponent's turn ends.","your opponent's turn ends without an attack.")) and 'flips a coin' in s:
        return t('Se questo Pokémon Baby è il tuo Pokémon attivo e l’avversario vuole attaccare, deve prima lanciare una moneta. Se esce croce, il suo turno termina senza attaccare.','Si ce Bébé Pokémon est votre Pokémon Actif et que votre adversaire veut attaquer, il doit d’abord lancer une pièce. Si c’est pile, son tour se termine sans attaque.')
    values={
    'You may have as many of this card in your deck as you like.':('Puoi avere nel mazzo tutte le copie di questa carta che vuoi.','Vous pouvez avoir autant d’exemplaires de cette carte que vous le souhaitez dans votre deck.'),
    "You can't have more than 1 Pokémon Star in your deck.":('Non puoi avere più di un Pokémon ☆ nel mazzo.','Votre deck ne peut contenir qu’un seul Pokémon ☆.'),
    'Your opponent switches the Defending Pokémon with 1 of his or her Benched Pokémon.':('Il tuo avversario scambia il Pokémon difensore con uno dei suoi Pokémon in panchina.','Votre adversaire échange le Pokémon Défenseur contre un de ses Pokémon de Banc.'),
    "This attack's damage isn't affected by Resistance.":('I danni di questo attacco non sono influenzati dalla resistenza.','Les dégâts de cette attaque ne sont pas affectés par la Résistance.'),
    'Discard an Energy from this Pokémon.':('Scarta un’Energia da questo Pokémon.','Défaussez une Énergie de ce Pokémon.'),
    'Flip a coin. If tails, this attack does nothing.':('Lancia una moneta. Se esce croce, questo attacco non ha effetto.','Lancez une pièce. Si c’est pile, cette attaque ne fait rien.'),
    'Ω Barrier':('Ω Barriera','Ω Barrière'),'Ω Barrage':('Ω Raffica','Ω Barrage'),'α Growth':('α Crescita','α Croissance'),'α Recovery':('α Recupero','α Récupération'),'Δ Plus':('Δ Più','Δ Plus'),'θ Double':('θ Doppio','θ Double'),'Δ Evolution':('Δ Evoluzione','Δ Évolution'),'θ Stop':('θ Stop','θ Stop'),'θ Max':('θ Max','θ Max'),'Δ Wild':('Δ Selvaggio','Δ Sauvage')}
    if s in values:return t(*values[s])


def translate_rule(s,lang):
    fr=lang=='fr'
    def local(it,french):return french if fr else it
    def species(name):
        return french_names.get(name,name) if fr else name
    m=re.fullmatch(r'BREAK Evolution Rule: (.+) BREAK retains the attacks, Abilities, Weakness, Resistance, and Retreat Cost of its previous Evolution\.',s)
    if m:return local(f'{m[1]} TURBO conserva gli attacchi, le abilità, la debolezza, la resistenza e il costo di ritirata della sua evoluzione precedente.',f'{species(m[1])} TURBO conserve les attaques, les talents, la Faiblesse, la Résistance et le Coût de Retraite de son Évolution précédente.')
    m=re.fullmatch(r'How to play a Pokémon V-UNION: Once per game during your turn, combine 4 different (.+) V-UNION from your discard pile and put them onto your Bench\.',s)
    if m:return local(f'Una volta per partita, durante il tuo turno, unisci quattro carte diverse di {m[1]} V-UNION dalla tua pila degli scarti e mettile nella tua panchina.',f'Une fois par partie, pendant votre tour, combinez 4 cartes différentes de {species(m[1])} V-UNION de votre pile de défausse et placez-les sur votre Banc.')
    m=re.fullmatch(r"You can't have more than 1 Shining (.+) in your deck\.",s)
    if m:return local(f'Non puoi avere più di un {m[1]} Brillante nel tuo mazzo.',f'Vous ne pouvez pas avoir plus d’un {species(m[1])} Brillant dans votre deck.')
    m=re.fullmatch(r'.+ Berry: If (\w+) is (\w+), remove the Special Condition \2 from \1 at the end of each player\'s turn\.',s)
    if m:
        status={'Confused':('confuso','Confus'),'Paralyzed':('paralizzato','Paralysé'),'Burned':('bruciato','Brûlé'),'Poisoned':('avvelenato','Empoisonné'),'Asleep':('addormentato','Endormi')}.get(m[2])
        if status:return local(f'Alla fine del turno di ciascun giocatore, se {m[1]} è {status[0]}, rimuovi questa condizione speciale.',f'À la fin du tour de chaque joueur, si {species(m[1])} est {status[1]}, retirez cet État Spécial.')
    m=re.fullmatch(r'Oran Berry: Remove 1 damage counter from (\w+) at the end of your turn\.',s)
    if m:return local(f'Alla fine del tuo turno, rimuovi un segnalino danno da {m[1]}.',f'À la fin de votre tour, retirez un marqueur de dégâts de {species(m[1])}.')
    m=re.fullmatch(r'(?:Moon Stone|Reaper Cloth|Dusk Stone): (\w+) can evolve during the turn you play it\.',s)
    if m:return local(f'{m[1]} può evolversi nel turno in cui lo giochi.',f'{species(m[1])} peut évoluer pendant le tour où vous le jouez.')
    m=re.fullmatch(r".+ Orb: If an Active Pokémon has Weakness to (Metal|Water) type, (\w+)'s attacks do 20 more damage to that Pokémon \(before applying Weakness and Resistance\)\.",s)
    if m:
        element=local('Metallo','Métal') if m[1]=='Metal' else local('Acqua','Eau')
        return local(f'Se un Pokémon attivo ha una debolezza al tipo {element}, gli attacchi di {m[2]} gli infliggono 20 danni in più prima di applicare debolezza e resistenza.',f'Si un Pokémon Actif a une Faiblesse au type {element}, les attaques de {m[2]} lui infligent 20 dégâts supplémentaires avant application de la Faiblesse et de la Résistance.')
    fixed={
      'This Pokémon is both GrassDarkness type.':('Questo Pokémon è di tipo sia Erba che Oscurità.','Ce Pokémon est à la fois de type Plante et Obscurité.'),
      '(This card cannot be used at official tournaments.)':('Questa carta non può essere usata nei tornei ufficiali.','Cette carte ne peut pas être jouée en tournoi officiel.'),
      'Evolves into Omanyte, Kabuto, Aerodactyl':('Si evolve in Omanyte, Kabuto o Aerodactyl.','Évolue en Amonita, Kabuto ou Ptéra.'),
      "Magnet: Magnemite's Retreat Cost is Colorless less for each Magnemite on your Bench.":('Il costo di ritirata di Magnemite è ridotto di un’Energia Incolore per ogni Magnemite nella tua panchina.','Le Coût de Retraite de Magnéti est réduit d’une Énergie Incolore pour chaque Magnéti sur votre Banc.'),
      'Wacan Berry: Any damage done to Bidoof by attacks from Lightning Pokémon is reduced by 20 (after applying Weakness and Resistance).':('I danni inflitti a Bidoof dagli attacchi dei Pokémon Lampo sono ridotti di 20 dopo aver applicato debolezza e resistenza.','Les dégâts infligés à Keunotor par les attaques des Pokémon Électrique sont réduits de 20 après application de la Faiblesse et de la Résistance.'),
      "Enigma Berry: If Darkrai is damaged by an attack from your opponent's Fighting Pokémon, remove 4 damage counters at the end of that turn.":('Se Darkrai subisce danni da un attacco di un Pokémon Lotta del tuo avversario, rimuovi quattro segnalini danno alla fine di quel turno.','Si Darkrai subit des dégâts d’une attaque d’un Pokémon Combat adverse, retirez 4 marqueurs de dégâts à la fin de ce tour.'),
      'Honey: Once during your turn, when you put Combee from your hand onto your Bench, you may search your discard pile for a Basic Pokémon and put it onto your Bench.':('Una volta durante il tuo turno, quando metti Combee dalla tua mano nella tua panchina, puoi cercare un Pokémon Base nella tua pila degli scarti e metterlo nella tua panchina.','Une fois pendant votre tour, lorsque vous placez Apitrini de votre main sur votre Banc, vous pouvez chercher un Pokémon de base dans votre pile de défausse et le placer sur votre Banc.'),
      "You may play a Pokémon card that evolves from Mysterious Fossil on top of Buried Fossil. (This counts as evolving Buried Fossil.) Buried Fossil can't be affected by Special Conditions.":('Puoi giocare una carta Pokémon che si evolve da Fossile Misterioso sopra Fossile Sepolto. Questo equivale a far evolvere Fossile Sepolto. Fossile Sepolto non può essere influenzato da condizioni speciali.','Vous pouvez jouer une carte Pokémon qui évolue de Fossile Mystérieux sur Fossile Enfoui. Cela compte comme une évolution de Fossile Enfoui. Fossile Enfoui ne peut pas être affecté par des États Spéciaux.'),
      'You may attach this as an Energy card from your hand to 1 of your Pokémon. While attached, this card is a Special Energy card and provides Colorless Energy.':('Puoi assegnare questa carta dalla tua mano a uno dei tuoi Pokémon come carta Energia. Finché è assegnata, è una carta Energia speciale e fornisce Energia Incolore.','Vous pouvez attacher cette carte de votre main à l’un de vos Pokémon comme carte Énergie. Tant qu’elle est attachée, c’est une carte Énergie spéciale qui fournit de l’Énergie Incolore.'),
      'You may attach this as an Energy card from your hand to 1 of your Pokémon that already has an Energy card attached to it. When you attach this card, return an Energy card attached to that Pokémon to your hand. While attached, this card is a Special Energy card and provides every type of Energy but 2 Energy at a time. (Has no effect other than providing Energy.)':('Puoi assegnare questa carta dalla tua mano come carta Energia a uno dei tuoi Pokémon che ha già una carta Energia assegnata. Quando lo fai, riprendi in mano una carta Energia assegnata a quel Pokémon. Finché è assegnata, è una carta Energia speciale che fornisce ogni tipo di Energia, ma solo due Energie alla volta. Non ha altri effetti.','Vous pouvez attacher cette carte de votre main comme carte Énergie à l’un de vos Pokémon ayant déjà une carte Énergie attachée. Dans ce cas, reprenez en main une carte Énergie attachée à ce Pokémon. Tant qu’elle est attachée, c’est une carte Énergie spéciale qui fournit tous les types d’Énergie, mais seulement 2 Énergies à la fois. Elle n’a aucun autre effet.')
    }
    if s in fixed:return fixed[s][fr]
    m=re.fullmatch(r'(?:.*?[Rr]ule: )?When (?:a |your )?(.+?) (?:is|has been) Knocked Out, your opponent takes (\d) Prize cards\.',s)
    if m:
        who,n=m.groups()
        who={'TAG TEAM':'Pokémon ESCOUADE' if fr else 'Pokémon ALLEATI','Mega Evolution Pokémon ex':'Méga-Pokémon-ex' if fr else 'Pokémon-ex Megaevoluzione'}.get(who,who)
        return f'Quand votre {who} est mis K.O., votre adversaire récupère {n} cartes Récompense.' if fr else f'Quando il tuo {who} viene messo KO, il tuo avversario prende {n} carte Premio.'
    m=re.fullmatch(r'Put this card onto your Active (.+?)\. (.+?) LV\.X can use any attack, Poké-Power, or Poké-Body from its previous [Ll]evel\.',s)
    if m:return f'Placez cette carte sur votre {m[1]} Actif. {m[2]} NIV.X peut utiliser les attaques, Poké-Powers et Poké-Bodies de son niveau précédent.' if fr else f'Metti questa carta sul tuo {m[1]} attivo. {m[2]} LIV.X può usare qualsiasi attacco, Poké-Power o Poké-Body del suo livello precedente.'
    m=re.fullmatch(r'Put this card from your hand onto your Bench only with the other half of (.+?) LEGEND\.',s)
    if m:return f'Vous ne pouvez poser cette carte de votre main sur votre Banc qu’avec l’autre moitié de {m[1]} LÉGENDE.' if fr else f'Puoi mettere questa carta dalla mano in panchina solo insieme all’altra metà di {m[1]} LEGGENDA.'
    m=re.fullmatch(r'Put this card onto your Bench only with the effect of (.+?)\.?',s)
    if m:return f'Vous ne pouvez placer cette carte sur votre Banc que grâce à l’effet de {m[1]}.' if fr else f'Puoi mettere questa carta in panchina solo grazie all’effetto di {m[1]}.'
    if s=="Radiant Pokémon Rule: You can't have more than 1 Radiant Pokémon in your deck.":
        return 'Votre deck ne peut contenir qu’un seul Pokémon Radieux.' if fr else 'Non puoi avere più di un Pokémon Lucente nel tuo mazzo.'
    if s.startswith('Mega Evolution rule: When 1 of your Pokémon becomes a Mega Evolution Pokémon, your turn ends.'):
        return 'Quand un de vos Pokémon devient un Pokémon Méga-Évolution, votre tour se termine.' if fr else 'Quando uno dei tuoi Pokémon diventa un Pokémon Megaevoluzione, il tuo turno finisce.'
    if s.removeprefix('Tera: ')=="As long as this Pokémon is on your Bench, prevent all damage done to this Pokémon by attacks (both yours and your opponent's).":
        return 'Tant que ce Pokémon est sur votre Banc, évitez tous les dégâts qui lui sont infligés par des attaques, les vôtres comme celles de votre adversaire.' if fr else 'Finché questo Pokémon è in panchina, previeni tutti i danni inflitti a questo Pokémon dagli attacchi, sia tuoi sia del tuo avversario.'
    if s=='You may have up to 4 Basic Pokémon cards in your deck with Unown in their names.':
        return 'Vous pouvez avoir jusqu’à 4 cartes Pokémon de base dont le nom contient Zarbi dans votre deck.' if fr else 'Puoi avere nel tuo mazzo fino a 4 carte Pokémon Base con Unown nel nome.'
    if s.startswith('◇ (Prism Star) Rule:') and s.endswith('put it in the Lost Zone instead.'):
        return 'Vous ne pouvez avoir qu’une seule carte ◇ du même nom dans votre deck. Si une carte ◇ devait être défaussée, placez-la dans la Zone Perdue à la place.' if fr else 'Non puoi avere più di una carta ◇ con lo stesso nome nel mazzo. Se una carta ◇ sta per finire nella pila degli scarti, mettila invece nell’area perduta.'

def lookup(lang,src,value,context):
    if not value:return
    if lang=='it':
        blissey={'Happy Healing':'Cura felice','Smash Bomber':'Bombardamento',
        "Once during your turn (before your attack), choose 1 of your Benched Pokémon and flip a coin. If heads, count the number of Energy attached to Blissey and then remove that many damage counters from the chosen Benched Pokémon. This power can't be used if Blissey is affected by a Special Condition.":'Una volta durante il tuo turno, prima di attaccare, scegli un Pokémon nella tua panchina e lancia una moneta. Se esce testa, conta le Energie assegnate a Blissey e rimuovi altrettanti segnalini danno dal Pokémon scelto. Non puoi usare questo potere se Blissey è influenzato da una condizione speciale.'}
        if value in blissey:return blissey[value]
    for context_key in dict.fromkeys([canonical(norm(context or '')),'']):

        options=pairs.get((lang,src,canonical(norm(value)),context_key))
        if not options:continue
        best,n=options.most_common(1)[0]
        if len(options)==1 or n>=4 and n>=sum(options.values())*.9:return best
    if lang=='it':return {'Damage Swap':'Scambio danni','Confuse Ray':'Stordiraggio'}.get(value)

# Formule editoriali delle vecchie stampe. I riferimenti ripetuti devono
# indicare lo stesso Pokémon. Non riutilizzare i valori di un'altra carta.
legacy_it = [
("Remove 1 damage counter from Tangrowth between turns.", "Tra un turno e l’altro, rimuovi un segnalino danno da Tangrowth."),
("Remove 2 damage counters from Gloom. Gloom is now Asleep.", "Rimuovi 2 segnalini danno da Gloom. Gloom viene addormentato."),
("Flip a coin. If heads, the Defending Pokémon is now Paralyzed. If tails, the Defending Pokémon is now Asleep.", "Lancia una moneta. Se esce testa, il Pokémon difensore viene paralizzato. Se esce croce, viene addormentato."),
("Don't apply Resistance.", "Non applicare la resistenza."),
("After your attack, you may switch {p} with 1 of your Benched Pokémon.", "Dopo il tuo attacco, puoi scambiare {p} con uno dei Pokémon nella tua panchina."),
("Prevent all effects of attacks, including damage, done to {p} by your opponent's Pokémon-ex.", "Previeni tutti gli effetti degli attacchi, inclusi i danni, inflitti a {p} dai Pokémon-ex del tuo avversario."),
("Search your deck for a Supporter card, reveal it, and put it into your hand. Then, shuffle your deck.", "Cerca nel tuo mazzo una carta Aiuto, mostrala e aggiungila alle carte che hai in mano. Poi rimischia il tuo mazzo."),
("Discard 2 Fire Energy from this Pokémon.", "Scarta 2 Energie Fuoco da questo Pokémon."),
("Discard all energy from this Pokémon. This attack does {n} damage for each card you discarded in this way.", "Scarta tutte le Energie da questo Pokémon. Questo attacco infligge {0} danni per ogni carta scartata in questo modo."),
("Discard 1 Fire Energy card attached to {p} or this attack does nothing.", "Scarta una carta Energia Fuoco assegnata a {p}, altrimenti questo attacco non ha effetto."),
("Remove a number of damage counters from {p} equal to half the damage done to the Defending Pokémon (after applying Weakness and Resistance) (rounded up to the nearest {n}). If {p} has fewer damage counters than that, remove all of them.", "Rimuovi da {p} un numero di segnalini danno pari alla metà dei danni inflitti al Pokémon difensore, dopo aver applicato debolezza e resistenza e arrotondando per eccesso al multiplo di {0} più vicino. Se {p} ha meno segnalini danno, rimuovili tutti."),
(r"{p} does {n} damage to itself.", "{p} infligge {0} danni a se stesso."),
(r"During your opponent's next turn, any damage done to {p} by attacks is reduced by {n} (after applying Weakness and Resistance).", "Durante il prossimo turno del tuo avversario, i danni inflitti a {p} dagli attacchi sono ridotti di {0} dopo aver applicato debolezza e resistenza."),
(r"Does {n} damage plus {n} more damage for each Water Energy attached to {p} but not used to pay for this attack's Energy cost. You can't add more than {n} damage in this way.", "Infligge {0} danni più altri {1} danni per ogni Energia Acqua assegnata a {p} che non è stata usata per pagare il costo di questo attacco. Non puoi aggiungere più di {2} danni in questo modo."),
(r"Flip a coin. If tails, {p} does {n} damage to itself.", "Lancia una moneta. Se esce croce, {p} infligge {0} danni a se stesso."),
(r"Does {n} damage plus {n} more damage for each damage counter on {p}.", "Infligge {0} danni più altri {1} danni per ogni segnalino danno su {p}."),
(r"Flip a coin. If heads, prevent all effects of an attack, including damage, done to {p} during your opponent's next turn.", "Lancia una moneta. Se esce testa, durante il prossimo turno del tuo avversario previeni tutti gli effetti di un attacco, inclusi i danni, inflitti a {p}."),
(r"Does {n} damage times the number of damage counters on {p}.", "Infligge {0} danni per ogni segnalino danno su {p}."),
(r"Switch {p} with 1 of your Benched Pokémon.", "Scambia {p} con uno dei Pokémon nella tua panchina."),
(r"Flip a coin. If heads, during your opponent's next turn, prevent all effects of attacks, including damage, done to {p}.", "Lancia una moneta. Se esce testa, durante il prossimo turno del tuo avversario previeni tutti gli effetti degli attacchi, inclusi i danni, inflitti a {p}."),
(r"Remove 1 damage counter from {p}.", "Rimuovi un segnalino danno da {p}."),
(r"Remove {n} damage counters from {p}.", "Rimuovi {0} segnalini danno da {p}."),
(r"Discard 1 Fire Energy card attached to {p} in order to use this attack.", "Per usare questo attacco, scarta una carta Energia Fuoco assegnata a {p}."),
(r"Does {n} damage minus {n} damage for each damage counter on {p}.", "Infligge {0} danni meno {1} danni per ogni segnalino danno su {p}."),
(r"Flip a coin. If tails, discard a Fire Energy attached to {p}.", "Lancia una moneta. Se esce croce, scarta un’Energia Fuoco assegnata a {p}."),
(r"Discard a Fire Energy attached to {p}.", "Scarta un’Energia Fuoco assegnata a {p}."),
(r"Any damage done to {p} by attacks is reduced by {n} (after applying Weakness and Resistance).", "I danni inflitti a {p} dagli attacchi sono ridotti di {0} dopo aver applicato debolezza e resistenza."),
(r"As long as {p} is Asleep, prevent all damage done to {p} by attacks.", "Finché {p} è addormentato, previeni tutti i danni che gli vengono inflitti dagli attacchi."),
(r"{p} can't attack during your next turn.", "{p} non può attaccare durante il tuo prossimo turno."),
(r"You may switch {p} with 1 of your Benched Pokémon.", "Puoi scambiare {p} con uno dei Pokémon nella tua panchina."),
(r"Flip a coin. If tails, discard a Fire Energy card attached to {p}.", "Lancia una moneta. Se esce croce, scarta una carta Energia Fuoco assegnata a {p}."),
(r"Discard {n} Fire Energy attached to this Pokémon.", "Scarta {0} Energie Fuoco assegnate a questo Pokémon."),
(r"Search your deck for a basic Energy card, show it to your opponent, and put it into your hand. Shuffle your deck afterward.", "Cerca nel tuo mazzo una carta Energia base, mostrala al tuo avversario e aggiungila alle carte che hai in mano. Poi rimischia il tuo mazzo."),
(r"You may do {n} damage plus {n} more damage. If you do, {p} does {n} damage to itself.", "Puoi infliggere {0} danni più altri {1} danni. Se lo fai, {p} infligge {2} danni a se stesso."),
(r"Does {n} damage times the amount of Energy attached to {p}.", "Infligge {0} danni per ogni Energia assegnata a {p}."),
(r"{p} can't be affected by any Special Conditions.", "{p} non può essere influenzato da condizioni speciali."),
(r"During your opponent's next turn, if this Pokémon would be damaged by an attack, prevent that attack's damage done to this Pokémon if that damage is {n} or less.", "Durante il prossimo turno del tuo avversario, se un attacco infligge a questo Pokémon {0} danni o meno, previeni quei danni."),
(r"Discard {n} Energy attached to {p}.", "Scarta {0} Energie assegnate a {p}."),
(r"Discard an Energy attached to {p}.", "Scarta un’Energia assegnata a {p}."),
(r"If the Defending Pokémon is affected by a Special Condition, this attack does {n} damage plus {n} more damage.", "Se il Pokémon difensore è influenzato da una condizione speciale, questo attacco infligge {0} danni più altri {1} danni."),
]
def legacy_pattern(src):
    expr=re.escape(src)
    for i in range(src.count('{n}')):
        expr=expr.replace(re.escape('{n}'),fr'(?P<num{i}>[0-9]+)',1)
    return re.compile(expr.replace(re.escape('{p}'),r"(?P<who>[Tt]his Pokémon|[A-Z][\w♀♂.'-]*(?: [A-Z][\w♀♂.'-]*){0,2})",1).replace(re.escape('{p}'),'(?P=who)'))
legacy_it=[(legacy_pattern(src),target) for src,target in legacy_it]
def legacy_effect_it(value):
    if not value:return
    for pattern,target in legacy_it:
        match=pattern.fullmatch(norm(value))
        if not match:continue
        who=match.groupdict().get('who','')
        if who=='this Pokémon':who='questo Pokémon'
        return target.format(*(v for k,v in match.groupdict().items() if k.startswith('num')),p=who)

# Use exact attack + effect pairs, so a homonymous move cannot inherit another effect.
archive_it={}
for item in json.loads(Path(__file__).with_name('pokemon-official-it.json').read_text(encoding='utf8')):
    archive_it[item['name'],item['text']]=item
editorial_names=json.loads(Path(__file__).with_name('pokemon-move-names.json').read_text(encoding='utf8'))
counts=collections.Counter()
for f in root.glob('pokemon-game-*.js'):
    prefix,raw=f.read_text(encoding='utf8').strip().split(']=',1)
    records=json.loads(raw[:-1])
    for r in records.values():
        for lang in ['it','fr']:
            suffix=lang.title()
            if r.get('rules'):
                r['rules'+suffix]=[translate_rule(norm(s),lang) or common(s,lang) for s in r['rules']]
                counts['rules'+suffix]+=sum(map(bool,r['rules'+suffix]))
            for move in r.get('abilities',[])+r.get('attacks',[])+([r['ancientTrait']] if r.get('ancientTrait') else []):
                for src,dest,context in [('name','name','text'),('effect','text','name')]:
                    key=dest+suffix
                    official=archive_it.get((move.get('name'),move.get('text','')),{}).get(key) if lang=='it' else None
                    translated=official or move.get(key) or lookup(lang,src,move.get(dest),move.get(context))
                    if not translated:translated=common(move.get(dest),lang)
                    if not translated:translated=relaxed_translation(lang,src,move.get(dest))
                    if not translated:translated=extra_translation(lang,src,move.get(dest))
                    if not translated and src=='effect':translated=combined_text(lang,move.get(dest))
                    if not translated and src=='name':translated=editorial_names.get(move.get(dest),{}).get(lang)
                    if not translated and src=='effect':translated=editorial_effect(lang,move.get(dest))
                    if not translated and lang=='it' and src=='effect':translated=legacy_effect_it(move.get(dest))
                    if translated:move[key]=translated
                    if move.get(key):counts[key]+=1
    apply_sources(records)
    f.write_text(prefix+']='+json.dumps(records,ensure_ascii=False,separators=(',',':'))+';\n',encoding='utf8')
print(counts)
