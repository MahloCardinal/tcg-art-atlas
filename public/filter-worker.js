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
          cache.set(key,visibleCardResults(filterCards(cards,filters,job.favorites),filters.art).map(card=>card.id));
          if(cache.size>12)cache.delete(cache.keys().next().value);
        }
        self.postMessage({id:job.id,ids:cache.get(key)});
      }catch(error){self.postMessage({id:job.id,error:error.message});}
    },0);
  }
};
