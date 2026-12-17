import {frenchClause} from './french-clauses.mjs';
import {translateEffect} from './italian.mjs';
const tags={
 'On Play':['All’ingresso','Jouée'],'Once Per Turn':['Una volta per turno','Une fois par tour'],
 'On K.O.':['Al K.O.','En cas de KO'],'When Attacking':['Quando attacca','En attaquant'],
 'On Block':['Quando blocca','En bloquant'],'On Your Opponent’s Attack':['Quando l’avversario attacca','Attaque adverse'],
 'Your Turn':['Durante il tuo turno','Votre tour'],'Opponent’s Turn':['Durante il turno avversario','Tour adverse'],
 'Activate: Main':['Attiva: Principale','Activation : Principale'],'End of Your Turn':['Fine del tuo turno','Fin de votre tour'],
 Counter:['Contromossa','Contre'],Main:['Principale','Principale'],Blocker:['Bloccante','Bloqueur'],Rush:['Rapidità','Initiative'],
 'Rush: Character':['Rapidità: Personaggio','Initiative : Personnage'],Banish:['Esilio','Exil'],'Double Attack':['Doppio attacco','Double attaque'],Unblockable:['Imbloccabile','Imblocable']
};
const patterns=[
 [/^Your Leader gains \+(\d+) power during this battle\.$/,'Il tuo Leader ottiene +$1 di potenza per questa battaglia.','Votre Leader gagne +$1 de puissance durant ce combat.'],
 [/^This Character gains \+(\d+) power\.$/,'Questo Personaggio ottiene +$1 di potenza.','Ce Personnage gagne +$1 de puissance.'],
 [/^This Character gains \+(\d+) cost\.$/,'Il costo di questo Personaggio aumenta di $1.','Le coût de ce Personnage augmente de $1.'],
 [/^Give up to (\d+) rested DON!! cards? to your Leader or 1 of your Characters\.$/,'Assegna fino a $1 DON!! a riposo al tuo Leader o a 1 dei tuoi Personaggi.','Attribuez jusqu’à $1 DON!! épuisés à votre Leader ou à 1 de vos Personnages.'],
 [/^K\.O\. up to 1 of your opponent's Characters with (\d+) power or less\.$/,'Metti K.O. fino a 1 Personaggio avversario con potenza $1 o inferiore.','Mettez K.O. jusqu’à 1 Personnage adverse ayant une puissance de $1 ou moins.'],
 [/^K\.O\. up to 1 of your opponent's rested Characters with a cost of (\d+) or less\.$/,'Metti K.O. fino a 1 Personaggio avversario a riposo di costo $1 o inferiore.','Mettez K.O. jusqu’à 1 Personnage adverse épuisé coûtant $1 ou moins.'],
 [/^K\.O\. up to 1 of your opponent's Characters with a cost of (\d+) or less\.$/,'Metti K.O. fino a 1 Personaggio avversario di costo $1 o inferiore.','Mettez K.O. jusqu’à 1 Personnage adverse coûtant $1 ou moins.'],
 [/^Rest up to 1 of your opponent's Characters with a cost of (\d+) or less\.$/,'Metti a riposo fino a 1 Personaggio avversario di costo $1 o inferiore.','Épuisez jusqu’à 1 Personnage adverse coûtant $1 ou moins.'],
 [/^Give up to 1 of your opponent's Characters −(\d+) cost during this turn\.$/,'Riduci di $1 il costo di fino a 1 Personaggio avversario per questo turno.','Réduisez de $1 le coût de jusqu’à 1 Personnage adverse durant ce tour.'],
 [/^Place up to 1 Character with a cost of (\d+) or less at the bottom of the owner's deck\.$/,'Metti fino a 1 Personaggio di costo $1 o inferiore in fondo al mazzo del proprietario.','Placez jusqu’à 1 Personnage coûtant $1 ou moins sous le deck de son propriétaire.'],
 [/^Return up to 1 Character with a cost of (\d+) or less to the owner's hand\.$/,'Fai tornare fino a 1 Personaggio di costo $1 o inferiore in mano al proprietario.','Renvoyez jusqu’à 1 Personnage coûtant $1 ou moins dans la main de son propriétaire.'],
 [/^Your opponent cannot activate \[Blocker\] during this battle\.$/,'L’avversario non può attivare [Bloccante] in questa battaglia.','Votre adversaire ne peut pas activer [Bloqueur] durant ce combat.'],
 [/^Your opponent cannot activate a \[Blocker\] Character that has (\d+) or more power during this battle\.$/,'In questa battaglia l’avversario non può attivare un Personaggio [Bloccante] con potenza $1 o superiore.','Durant ce combat, votre adversaire ne peut pas activer un Personnage [Bloqueur] ayant une puissance de $1 ou plus.'],
 [/^Up to 1 of your Leader or Character cards other than this card gains \+(\d+) power during this turn\.$/,'Fino a 1 dei tuoi Leader o Personaggi diverso da questa carta ottiene +$1 di potenza per questo turno.','Jusqu’à 1 de vos Leaders ou Personnages autre que cette carte gagne +$1 de puissance durant ce tour.'],
 [/^If you have (\d+) or more Characters, this card gains \+(\d+) power\.$/,'Se hai almeno $1 Personaggi, questa carta ottiene +$2 di potenza.','Si vous avez au moins $1 Personnages, cette carte gagne +$2 de puissance.'],
 [/^Add up to 1 DON!! card from your DON!! deck and rest it\.$/,'Aggiungi fino a 1 DON!! dal tuo mazzo DON!! e mettilo a riposo.','Ajoutez jusqu’à 1 carte DON!! de votre deck DON!! et épuisez-la.'],
 [/^\(This card cannot be blocked\.\)$/,'(Questa carta non può essere bloccata.)','(Cette carte ne peut pas être bloquée.)'],
 [/^\(This card can attack Characters on the turn in which it is played\.\)$/,'(Questa carta può attaccare i Personaggi nel turno in cui viene giocata.)','(Cette carte peut attaquer les Personnages le tour où elle est jouée.)'],
];
const clean=s=>s?.trim().replace(/\s+/g,' ').replace(/^\[(?:Trigger|Déclenchement|Innesco)\]\s*/,'');
export function completeLines(rules){
 for(const [index,lang] of ['it','fr'].entries()){
  const dict=new Map();
  for(const r of Object.values(rules)){
   for(const [i,s] of [r.text,r.trigger].entries()){
    const translated=r[lang]?.[i];
    if(!s||!translated)continue;
    const en=s.split('\n'),local=translated.split('\n');
    if(en.length!==local.length)continue;
    en.forEach((value,j)=>{
     const key=clean(value),out=clean(local[j]);
     if(!key||!out)return;
     if(!dict.has(key))dict.set(key,out);
     else if(dict.get(key)!==out)dict.set(key,null);
    });
   }
  }
  function line(s){
    if(!s)return '';
    if(index && s.startsWith('/[')){const rest=line(s.slice(1));return rest?'/'+rest:undefined;}
    if(dict.get(s))return dict.get(s);
    if(!index){const result=translateEffect(s);if(result)return result}
    const match=s.match(/^\[([^\]]+)\]\s*/);
    if(match){
      const key=match[1].replaceAll("'",'’');
      const tag=/^DON!! x\d+$/.test(key)?key:tags[key]?.[index];
      if(!tag)return;
      const tail=line(s.slice(match[0].length));
      if(tail!=null)return ('['+tag+'] '+tail).trim();
      return;
    }
    const don=s.match(/^DON!! −(\d+) \(You may return the specified number of DON!! cards from your field to your DON!! deck\.\): /);
    if(don){
      const rest=line(s.slice(don[0].length));
      if(rest)return 'DON!! −'+don[1]+(index?' (Vous pouvez renvoyer le nombre indiqué de cartes DON!! de votre terrain dans votre deck DON!!.) : ':' (Puoi rimettere il numero indicato di DON!! dal campo nel tuo mazzo DON!!.): ')+rest;
    }
    for(const pattern of patterns)if(pattern[0].test(s))return s.replace(pattern[0],pattern[index+1]);
    if(index)return frenchClause(s,line);
  }
  for(const r of Object.values(rules)){
   if(!r.text||r[lang]?.[0])continue;
   const lines=r.text.split('\n').filter(s=>s.trim()).map(s=>line(clean(s)));
   if(lines.length&&lines.every(Boolean))(r[lang]??=[])[0]=lines.join('\n');
  }
 }
}
