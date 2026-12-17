// Translate only complete clauses. Missing branches keep the English fallback.
const types={
 'Straw Hat Crew':'Équipage de Chapeau de paille','Land of Wano':'Pays des Wa',
 'The Akazaya Nine':'Neuf Fourreaux Rouges','Heart Pirates':'Équipage du Heart',
 'The Seven Warlords of the Sea':'Sept Grands Corsaires','Animal Kingdom Pirates':'Équipage aux Cent Bêtes',
 'Kurozumi Clan':'Clan Kurozumi','Jailer Beast':'Bête gardienne','Big Mom Pirates':'Équipage de Big Mom',
 'Donquixote Pirates':'Équipage de Don Quijote','Revolutionary Army':'Armée révolutionnaire',
 'Kid Pirates':'Équipage de Kidd','Celestial Dragons':'Dragons Célestes','Sky Island':'Île céleste',
 'Fish-Man':'Homme-poisson',Merfolk:'Sirènes et tritons','Whitebeard Pirates':'Équipage de Barbe Blanche',
 'Fish-Man Island':'Île des Hommes-Poissons',Navy:'Marine','Kuja Pirates':'Équipage des Kuja',
 'Foxy Pirates':'Équipage de Foxy','The Vinsmoke Family':'Famille Vinsmoke','Drum Kingdom':'Royaume de Drum',
 'New Fish-Man Pirates':'Nouvel Équipage des Hommes-Poissons','Thriller Bark Pirates':'Équipage de Thriller Bark',
 'Shandian Warrior':'Guerrier Shandia','Neptunian':'Roi des Mers','Baroque Works':'Baroque Works'
};
const templates=[
 [/^This Character can also attack your opponent's active Characters\.$/,'Ce Personnage peut également attaquer les Personnages actifs de votre adversaire.'],
 [/^This Character cannot be K\.O\.'d in battle\.$/,'Ce Personnage ne peut pas être mis K.O. au combat.'],
 [/^This Character gains \[Rush\]( during this turn)?\.$/,(_,turn)=>'Ce Personnage gagne [Initiative]'+(turn?' durant ce tour.':'.')],
 [/^This Character gains \[Double Attack\]\.$/,'Ce Personnage gagne [Double attaque].'],
 [/^This Character gains \[Banish\]\.$/,'Ce Personnage gagne [Exil].'],
 [/^This Character gains \[Blocker\]\.$/,'Ce Personnage gagne [Bloqueur].'],
 [/^This Character gains \+(\d+) power during this turn\.$/,'Ce Personnage gagne +$1 de puissance durant ce tour.'],
 [/^Your Leader gains \+(\d+) power during this turn\.$/,'Votre Leader gagne +$1 de puissance durant ce tour.'],
 [/^Up to 1 of your Leader or Character cards gains \+(\d+) power during this (battle|turn)\.$/,(_,n,t)=>'Jusqu’à 1 de vos Leaders ou Personnages gagne +'+n+' de puissance durant ce '+(t==='battle'?'combat.':'tour.')],
 [/^Up to 1 of your (\[[^\]]+\]) cards gains \+(\d+) power during this turn\.$/,'Jusqu’à 1 de vos cartes $1 gagne +$2 de puissance durant ce tour.'],
 [/^Give up to (\d+) of your opponent's Characters −(\d+) power during this turn\.$/,(_,n,v)=>'Réduisez de '+v+' la puissance de jusqu’à '+n+(n==='1'?' Personnage adverse':' Personnages adverses')+' durant ce tour.'],
 [/^Give all of your opponent's Characters −(\d+) cost\.$/,'Réduisez de $1 le coût de tous les Personnages adverses.'],
 [/^Rest all of your opponent's Characters\.$/,'Épuisez tous les Personnages adverses.'],
 [/^Rest up to ([2-9]) of your opponent's Characters with a cost of (\d+) or less\.$/,'Épuisez jusqu’à $1 Personnages adverses ayant un coût de $2 ou moins.'],
 [/^K\.O\. up to ([2-9]) of your opponent's rested Characters with a cost of (\d+) or less\.$/,'Mettez K.O. jusqu’à $1 Personnages adverses épuisés ayant un coût de $2 ou moins.'],
 [/^K\.O\. up to one rested opposing Character costing (\d+) or less\.$/,'Mettez K.O. jusqu’à 1 Personnage adverse épuisé ayant un coût de $1 ou moins.'],
 [/^Set up to 1 of your DON!! cards as active\.$/,'Rendez active jusqu’à 1 de vos cartes DON!!.'],
 [/^Set up to 1 of your Characters as active\.$/,'Rendez actif jusqu’à 1 de vos Personnages.'],
 [/^Give this Character up to ([2-9]) rested DON!! cards\.$/,'Attribuez jusqu’à $1 cartes DON!! épuisées à ce Personnage.'],
 [/^Draw 1 card\.$/,'Piochez 1 carte.'],
 [/^Draw (\d+) cards\.$/,'Piochez $1 cartes.'],
 [/^Draw 1 card and trash 1 card from your hand\.$/,'Piochez 1 carte et défaussez 1 carte de votre main.'],
 [/^Draw 1 card if you have (\d+) or less cards in your hand\.$/,'Si vous avez $1 cartes ou moins en main, piochez 1 carte.'],
 [/^Draw 1 card if you have (\d+) or more DON!! cards on your field\.$/,'Si vous avez au moins $1 cartes DON!! sur votre terrain, piochez 1 carte.'],
 [/^Draw 1 card if your Leader has 0 power or less\.$/,'Si votre Leader a une puissance de 0 ou moins, piochez 1 carte.'],
 [/^Trash 1 card from your opponent's hand\.$/,'Défaussez 1 carte de la main de votre adversaire.'],
 [/^Trash (\d+) cards from the top of your deck\.$/,'Défaussez les $1 cartes du dessus de votre deck.'],
 [/^When this Character's attack deals damage to your opponent's Life, you may trash (\d+) cards from the top of your deck\.$/,'Lorsque l’attaque de ce Personnage inflige des dégâts aux cartes Vie de votre adversaire, vous pouvez défausser les $1 cartes du dessus de votre deck.'],
 [/^Up to 1 of your opponent's rested Characters with a cost of (\d+) or less will not become active in your opponent's next Refresh Phase\.$/,'Jusqu’à 1 Personnage adverse épuisé ayant un coût de $1 ou moins ne redeviendra pas actif lors de la prochaine phase de restauration de votre adversaire.'],
 [/^Play up to 1 (\[[^\]]+\]) from your hand\.$/,'Jouez depuis votre main jusqu’à 1 $1.'],
 [/^Play up to 1 (\[[^\]]+\]) from your deck, then shuffle your deck\.$/,'Jouez depuis votre deck jusqu’à 1 $1, puis mélangez votre deck.'],
 [/^Play up to 1 (\[[^\]]+\]) with a cost of (\d+) or less from your trash\.$/,'Jouez depuis votre défausse jusqu’à 1 $1 ayant un coût de $2 ou moins.'],
 [/^Play up to 1 (\{[^}]+\}) type Character card from your hand\.$/,'Jouez depuis votre main jusqu’à 1 carte Personnage de type $1.'],
 [/^Play up to 1 (\{[^}]+\}) or (\{[^}]+\}) type Character card with a cost of (\d+) or less from your hand\.$/,'Jouez depuis votre main jusqu’à 1 carte Personnage de type $1 ou $2 ayant un coût de $3 ou moins.'],
 [/^Play up to 1 (\{[^}]+\}) type Character card other than (\[[^\]]+\]) with a cost of (\d+) or less from your hand\.$/,'Jouez depuis votre main jusqu’à 1 carte Personnage de type $1 autre que $2 ayant un coût de $3 ou moins.'],
 [/^You may add this Character card to your hand\.$/,'Vous pouvez ajouter cette carte Personnage à votre main.'],
 [/^Also treat this card's name as (\[[^\]]+\]) according to the rules\.$/,'Selon les règles, cette carte porte également le nom $1.'],
 [/^Look at (\d+) cards from the top of your deck; reveal up to 1 (\{[^}]+\}) type card other than (\[[^\]]+\]) and add it to your hand\. Then, place the rest at the bottom of your deck in any order\.$/,'Regardez les $1 cartes du dessus de votre deck. Révélez jusqu’à 1 carte de type $2 autre que $3 et ajoutez-la à votre main. Puis, placez les autres sous votre deck dans l’ordre de votre choix.'],
 [/^\(This card deals 2 damage\.\)$/,'(Cette carte inflige 2 dégâts.)'],
 [/^\(When this card deals damage, the target card is trashed without activating its Trigger\.\)$/,'(Lorsque cette carte inflige des dégâts, la carte ciblée est défaussée sans activer son Déclenchement.)'],
 [/^\(This card can attack on the turn in which it is played\.\)$/,'(Cette carte peut attaquer le tour où elle est jouée.)'],
 [/^\(After your opponent declares an attack, you may rest this card to make it the new target of the attack\.\)$/,'(Après que votre adversaire a déclaré une attaque, vous pouvez épuiser cette carte pour en faire la nouvelle cible de l’attaque.)']
];
const prefixes=[
 [/^If your Leader has the (\{[^}]+\}) type, /,'Si votre Leader est de type $1, '],
 [/^If your Leader is (\[[^\]]+\]), /,'Si votre Leader est $1, '],
 [/^If you have (\[[^\]]+\]), /,'Si vous avez $1, '],
 [/^If you don't have (\[[^\]]+\]), /,'Si vous n’avez pas $1, '],
 [/^If you have (\d+) or less cards in your hand, /,'Si vous avez $1 cartes ou moins en main, '],
 [/^If you have (\d+) or less Life cards, /,'Si vous avez $1 cartes Vie ou moins, '],
 [/^You may rest this Character: /,'Vous pouvez épuiser ce Personnage : '],
 [/^You may rest this Stage: /,'Vous pouvez épuiser ce Lieu : '],
 [/^You may trash this Character: /,'Vous pouvez défausser ce Personnage : '],
 [/^You may trash 1 card from your hand: /,'Vous pouvez défausser 1 carte de votre main : '],
 [/^You may place 1 card from your hand at the bottom of your deck: /,'Vous pouvez placer 1 carte de votre main sous votre deck : '],
 [/^You may add 1 card from your Life area to your hand: /,'Vous pouvez ajouter 1 carte de votre zone de Vie à votre main : '],
];
const lower=s=>s[0].toLowerCase()+s.slice(1);
const local=s=>s.replace(/\{([^}]+)\}/g,(_,name)=>'{'+(types[name]||name)+'}');
export function frenchClause(s,line){
 for(const [re,replacement] of templates)if(re.test(s))return local(s.replace(re,replacement));
 for(const [re,replacement] of prefixes){
   const match=s.match(re);
   if(!match)continue;
   const rest=s.slice(match[0].length);
   const translated=line(rest[0]?.toUpperCase()+rest.slice(1));
   if(translated)return local(match[0].replace(re,replacement))+lower(translated);
 }
 const parts=s.split('. Then, ');
 if(parts.length>1){
   const translated=parts.map((part,i)=>line(part[0].toUpperCase()+part.slice(1)+(i<parts.length-1?'.':'')));
   if(translated.every(Boolean))return translated.map((part,i)=>i?'Puis, '+lower(part):part).join(' ');
 }
}

