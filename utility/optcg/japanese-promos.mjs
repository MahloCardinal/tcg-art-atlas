// Bandai Japan, series 550901. Unofficial summaries of the Japanese text.
const promos=[
 ['087',5,7000,1000,'Purple','Strike',3],
 ['094',4,4000,2000,'Green','Slash',3,'[On Play] K.O. up to one rested opposing Character costing 2 or less.','[All’ingresso] Metti KO fino a un Personaggio avversario a riposo di costo 2 o inferiore.'],
 ['095',4,4000,2000,'Blue','Strike',3,'[When your opponent attacks] [Once per turn] Discard an Event to give up to one of your Leaders or Characters +2000 power for this battle.','[Attacco avversario] [Una volta per turno] Puoi scartare un Evento per dare +2000 di potenza al tuo Leader o a un tuo Personaggio per questa battaglia.'],
 ['109',5,6000,1000,'Blue','Special',4,'[Blocker] [On Play] Look at your top 3 cards and return them in any order to the top or bottom. Then give up to one rested DON!! to your Leader or a Character.','[Bloccante] [All’ingresso] Guarda le prime 3 carte del tuo mazzo e rimettile in cima o in fondo nell’ordine che preferisci. Poi assegna fino a un DON!! a riposo al tuo Leader o a un tuo Personaggio.'],
 ['120',6,6000,2000,'Yellow','Strike',4,'In hand, this card costs 2 less during a turn in which a card left your opponent’s Life.','In mano costa 2 in meno nel turno in cui una carta ha lasciato la Vita avversaria.'],
 ['121',4,5000,1000,'Black','Slash',4,'[On Play] Trash your top 3 cards. [On K.O.] Your opponent discards 2 cards.','[All’ingresso] Scarta le prime 3 carte del tuo mazzo. [KO] L’avversario scarta 2 carte dalla mano.'],
 ['150',5,6000,1000,'Yellow','Special',5,'[Your Turn] [On Play] Play up to one cost-1 Character with Trigger from your trash.','[Tuo turno] [All’ingresso] Gioca dagli scarti fino a un Personaggio di costo 1 con Trigger.','Draw one card. Up to one opposing Character costing 6 or less cannot attack this turn.','Pesca una carta. Fino a un Personaggio avversario di costo 6 o inferiore non può attaccare in questo turno.'],
 ['151',5,6000,1000,'Purple','Special',5,'[On Play] You may discard a card. If your Leader is Navy, add up to one rested DON!! from your DON!! deck. Then look at your top 5 cards, reveal and take up to one Navy card, and put the rest on the bottom in any order.','[All’ingresso] Puoi scartare una carta. Se il tuo Leader è della Marina, aggiungi fino a un DON!! a riposo dal mazzo DON!!. Poi guarda le prime 5 carte del mazzo, rivela e aggiungi alla mano fino a una carta Marina e metti le altre in fondo in qualsiasi ordine.']
];
export function supplement(rules){
  for(const [id,cost,power,counter,color,attribute,block,text,it,trigger,itTrigger] of promos){
    rules['P-'+id]??={type:'CHARACTER',cost,power,counter,color,attribute,block,text,trigger,it:[it,itTrigger],source:'Bandai JP · 550901'};
  }
  // Bandai JP 550901, 特徴
  const crew='Straw Hat Crew';
  for(const [id,feature] of Object.entries({'087':crew,'094':crew,'095':crew,'109':'Whitebeard Pirates','120':'Sky Island/'+crew,'121':crew,'150':'Blackbeard Pirates/Former Navy','151':'Navy'}))rules['P-'+id].subtype ||= feature;
  rules['OP01-001'].it=['[DON!! x1] [Tuo turno] Tutti i tuoi Personaggi ottengono +1000 di potenza.'];
}
