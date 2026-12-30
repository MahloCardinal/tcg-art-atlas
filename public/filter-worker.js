importScripts('catalog-core.js');
let cards=[],names=new Map(),latest,timer;
const cache=new Map();
self.onmessage=({data})=>{
  if(data.type==='catalog'){
    cards=data.cards;names=new Map(data.names);setIllustratorAliases(data.aliases);cache.clear();
  }else if(data.type==='search'){
    latest=data;clearTimeout(timer);
    timer=setTimeout(()=>{
      const job=latest;
      try{
        const key=JSON.stringify([job.filters,job.filters.onlyFavorites?job.favorites:[]]);
        if(!cache.has(key)){
          const filters={...job.filters,expansionNames:names};
          if (filters.effectLanguage || hasPlayFilters(filters)) {
            if (filters.game !== 'pokemon' && !self.ATLAS_GAME) importScripts('onepiece-game.js');
            if (filters.game !== 'onepiece') {
              if (!self.PK_INDEX) importScripts('pokemon-game.js');
              if(!self.ATLAS_TRAINERS)importScripts('pokemon-trainers.js');
              const parts=new Set(cards.map(c=>self.PK_INDEX[c.id.split('@')[0]]?.[0]).filter(n=>n!=null&&!self.PK_RULES?.[n]));
              if(parts.size) importScripts(...Array.from(parts,n=>'pokemon-game-'+n+'.js'));
            }
          }
          const hits=filterCards(cards,filters,job.favorites);
          cache.set(key,(priceSort(filters.sort)?hits:orderByFacets(visibleCardResults(hits,filters.art,filters.imageLanguages),filters.facetOrder)).map(card=>card.id));
          if(cache.size>12)cache.delete(cache.keys().next().value);
        }
        self.postMessage({id:job.id,ids:cache.get(key)});
      }catch(error){self.postMessage({id:job.id,error:error.message});}
    },0);
  }
};
