// Listini, storico e valutazione delle collezioni.

function cardmarketQuote(data, card, productId, language) {
  const entry = !data?.game || data.game === card.game ? priceEntry(data,card.id,productId,language) : undefined;
  const marketLanguage = {en:1,ja:7}[language];
  const game = card.game === 'pokemon' ? 'Pokemon' : 'OnePiece';
  const savedLink = card.marketLinks?.[language];
  const directLink = typeof savedLink === 'string' && savedLink.startsWith(`https://www.cardmarket.com/en/${game}/Products/Singles/`) ? savedLink : null;
  if (!Number.isInteger(entry?.idProduct) || entry.idProduct <= 0 || !marketLanguage) {
    const search = card.game === 'pokemon' ? [card.name,String(cardExportCode(card) || '').split('/')[0]].filter(Boolean).join(' ') : card.code === 'DON!!' ? 'Don!! '+productId : card.code || card.name;
    return {price:'N.D.',hasTrend:false,metric:null,matched:!!directLink,date:data?.createdAt?.slice(0,10)||'',url:directLink || `https://www.cardmarket.com/en/${game}/Products/Search?searchString=${encodeURIComponent(search)}${marketLanguage ? '&language='+marketLanguage : ''}`};
  }
  const hasTrend = Number.isFinite(entry.trend) && entry.trend > 0;
  const metric = marketPriceMetric(entry);
  return {idProduct:entry.idProduct,trend:entry.trend,price:metric ? new Intl.NumberFormat('it-IT', {style:'currency', currency:'EUR'}).format(entry[metric]) : 'N.D.', hasTrend, metric, matched:true, sourceName:entry.sourceName || '', date:data.createdAt?.slice(0,10) || '', url:directLink || `https://www.cardmarket.com/${game}/Products?idProduct=${entry.idProduct}&language=${marketLanguage}`};
}
function marketPriceMetric(entry) {
  return entry && ['trend','low','avg1','avg7','avg30','avg'].find(field => Number.isFinite(entry[field]) && entry[field] > 0) || null;
}
const priceIndexes = new WeakMap();
function priceEntry(guide,cardId,product,language){
  if(!guide)return;
  let index=priceIndexes.get(guide);
  if(!index){
    index=new Map(guide.entries.map(entry=>[JSON.stringify([entry.cardId,entry.productId,entry.language]),entry]));
    priceIndexes.set(guide,index);
  }
  return index.get(JSON.stringify([cardId,product,language]));
}
const cardmarketPricesRequests = new Map();
function loadCardmarketPrices(game = 'onepiece') {
  const file = {onepiece:'cardmarket-prices.json',pokemon:'cardmarket-pokemon-prices.json'}[game];
  if (!file) return Promise.reject(new Error('Gioco non supportato'));
  if (cardmarketPricesRequests.has(game)) return cardmarketPricesRequests.get(game);
  const request = fetch('./'+file, {cache:'no-cache'}).then(response => {
    if (!response.ok) throw new Error('Listino non disponibile');
    return response.json();
  }).then(data => {
    if (data.game !== game || !Array.isArray(data.entries)) throw new Error('Listino del gioco errato');
    return data;
  }).catch(error => {cardmarketPricesRequests.delete(game); throw error;});
  cardmarketPricesRequests.set(game, request);
  return request;
}

async function pricesWithHistory(game){
  const guide=await loadCardmarketPrices(game);
  if(!guide.game || guide.history || guide.createdAt.slice(0,10)>'2027-01-10')return guide;
  if(!guide.bootstrapHistory)Object.defineProperty(guide,'bootstrapHistory',{value:fetch('./data/history_'+game+'.json').then(r=>r.ok?r.json():{}).catch(()=>({}))});
  guide.history=await guide.bootstrapHistory;
  return guide;
}
function trendChart(data,id,trend){
  if(!id)return '';
  const day=data.createdAt.slice(0,10),end=Date.parse(day);
  const monthStart=new Date(end);
  monthStart.setUTCDate(1);monthStart.setUTCMonth(monthStart.getUTCMonth()-1);
  const lastDay=new Date(Date.UTC(monthStart.getUTCFullYear(),monthStart.getUTCMonth()+1,0)).getUTCDate();
  monthStart.setUTCDate(Math.min(new Date(end).getUTCDate(),lastDay));
  const values=[(end-monthStart.getTime())/86400000,21,14,7,0].map(offset=>{const date=new Date(end-offset*86400000).toISOString().slice(0,10);return {date,value:offset?data.history?.[date]?.[id]?.[0]:trend};});
  const valid=values.filter(p=>p.value>0);
  if(!valid.length)return '<small>Storico trend non disponibile</small>';
  const prices=valid.map(p=>p.value), bottom=Math.min(...prices),top=Math.max(...prices);
  const lo=bottom===top?Math.max(0,bottom-.02):bottom,hi=bottom===top?top+.02:top;
  let marks='',path='';
  for(let i=0;i<5;i++){
    const x=62+i*84,y=12+i*22,amount=hi-(hi-lo)*i/4;
    marks+='<path class="gridline" d="M62 '+y+'h336 M'+x+' 12v88"/><text x="56" y="'+(y+3)+'" text-anchor="end">'+amount.toFixed(2)+' €</text><text transform="translate('+x+' 109) rotate(-35)" text-anchor="end">'+values[i].date.split('-').reverse().join('.')+'</text>';
  }
  let connected=false;
  values.forEach(({date,value},i)=>{
    if(!(value>0)){connected=false;return;}
    const x=62+i*84,y=100-88*(value-lo)/(hi-lo);
    path+=(connected?' L':' M')+x+' '+y;connected=true;
    marks+='<circle cx="'+x+'" cy="'+y+'" r="3" fill="white"><title>'+date+' · '+value+' €</title></circle>';
  });
  return '<svg class="trend-chart" viewBox="0 0 412 148" role="img" aria-label="Trend dell’ultimo mese">'+marks+'<path d="'+path+'" stroke="white" fill="none" stroke-width="2"/></svg>';
}

async function collectionValue(list, cardsById) {
  const ids=list.favorites;
  const games=[...new Set(ids.map(id=>cardsById.get(id)?.game).filter(Boolean))];
  const guides=new Map(await Promise.all(games.map(async game=>[game,await pricesWithHistory(game).catch(()=>null)])));
  let value=0, missing=0;
  const today=new Date().toLocaleDateString('sv-SE',{timeZone:'Europe/Rome'}), day=Date.parse(today);
  const guideDates=new Map([...guides].map(([game,guide])=>[game,{
    age:(day-Date.parse(guide?.createdAt?.slice(0,10)))/86400000,
    history:Object.entries(guide?.history||{}).filter(([date])=>{
      const age=(day-Date.parse(date))/86400000;
      return age>=0 && age<=7;
    }).map(([,rows])=>rows),
  }]));
  for(const id of ids){
    const card=cardsById.get(id),guide=guides.get(card?.game),lang=list.prints?.[id]?.language||card?.imageLanguage||card?.imageVersions?.[0]?.language;
    const savedProduct=list.prints?.[id]?.product;
    const product=card?.productVersions?.length === 1
      ? card.productVersions[0].productId : savedProduct || card?.productId || card?.setId;
    const entry=card && priceEntry(guide,id,product,lang);
    if (!entry) { missing++; continue; }
    const {age:guideAge,history}=guideDates.get(card.game);
    const lows=[];
    for (const rows of history) if (rows[entry.idProduct]?.[1]>0) lows.push(rows[entry.idProduct][1]);
    if(guideAge>=0 && guideAge<=7 && entry?.low>0)lows.push(entry.low);
    const amount=(guideAge===0 && entry?.low)||(lows.length?Math.min(...lows):0)||entry?.trend;
    if(amount>0)value+=amount;else missing++;
  }
  return {value,missing};
}
