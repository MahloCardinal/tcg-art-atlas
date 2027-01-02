importScripts('catalog-core.js');
let cards=[],names=new Map(),timer,pokemonReady=false;
const cache=new Map();
self.onmessage=({data})=>{
  if(data.type==='catalog'){
    pokemonReady=false;
    cards=data.cards;names=new Map(data.names);setIllustratorAliases(data.aliases);cache.clear();
  }else if(data.type==='search'){
    clearTimeout(timer);
    timer=setTimeout(()=>{
      const job=data;
      try{
        const key=JSON.stringify([job.filters,job.filters.onlyFavorites?job.favorites:[]]);
        if(!cache.has(key)){
          const filters={...job.filters,expansionNames:names};
          if (filters.effectLanguage || hasPlayFilters(filters)) {
            if (filters.game !== 'pokemon' && !self.ATLAS_GAME) importScripts('onepiece-game.js');
            if (filters.game !== 'onepiece' && !pokemonReady) {
              if (!self.PK_INDEX) importScripts('pokemon-game.js');
              if(!self.ATLAS_TRAINERS)importScripts('pokemon-trainers.js');
              const parts=new Set(cards.map(c=>self.PK_INDEX[c.id.split('@')[0]]?.[0]).filter(n=>n!=null&&!self.PK_RULES?.[n]));
              if(parts.size) importScripts(...Array.from(parts,n=>'pokemon-game-'+n+'.js'));
              pokemonReady=true;
            }
          }
          cache.set(key,catalogResults(cards,filters,job.favorites).map(card=>card.id));
          if(cache.size>12)cache.delete(cache.keys().next().value);
        }
        self.postMessage({id:job.id,ids:cache.get(key)});
      }catch(error){self.postMessage({id:job.id,error:error.message});}
    },0);
  }
};
