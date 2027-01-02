// Listini, storico e valutazione delle collezioni.

function cardmarketQuote(data, card, productId, language) {
  const entry = !data?.game || data.game === card.game ? priceEntry(data,card.id,productId,language)
    ?? (card.regionalSourceId && card.imageLanguage===language ? priceEntry(data,card.regionalSourceId,card.regionalSourceProduct,language) : undefined) : undefined;
  const marketLanguage = {en:1,ja:7,fr:2}[language];
  const game = card.game === 'pokemon' ? 'Pokemon' : 'OnePiece';
  const savedLink = card.marketLinks?.[language];
  const directLink = typeof savedLink === 'string' && savedLink.startsWith(`https://www.cardmarket.com/en/${game}/Products/Singles/`) ? savedLink : null;
  if (!Number.isInteger(entry?.idProduct) || entry.idProduct <= 0 || !marketLanguage) {
    const search = card.game === 'pokemon' ? [card.name,String(cardExportCode(card) || '').split('/')[0]].filter(Boolean).join(' ') : card.code === 'DON!!' ? 'Don!! '+productId : card.code || card.name;
    return {price:'N.D.',hasTrend:false,metric:null,matched:!!directLink,date:data?.createdAt?.slice(0,10)||'',url:directLink || `https://www.cardmarket.com/en/${game}/Products/Search?searchString=${encodeURIComponent(search)}${marketLanguage ? '&language='+marketLanguage : ''}`};
  }
  const hasTrend = Number.isFinite(entry.trend) && entry.trend > 0;
  const metric = marketPriceMetric(entry);
  return {idProduct:entry.idProduct,trend:entry.trend,low:entry.low,price:metric ? '€ '+new Intl.NumberFormat('it-IT',{minimumFractionDigits:2,maximumFractionDigits:2}).format(entry[metric]) : 'N.D.', hasTrend, metric, matched:true, sourceName:entry.sourceName || '', date:data.createdAt?.slice(0,10) || '', url:directLink || `https://www.cardmarket.com/${game}/Products?idProduct=${entry.idProduct}&language=${marketLanguage}`};
}
function marketPriceMetric(entry) {
  return entry && ['low','trend','avg1','avg7','avg30','avg'].find(field => Number.isFinite(entry[field]) && entry[field] > 0) || null;
}
const priceIndexes = new WeakMap();
function priceEntry(guide,cardId,product,language,card){
  if(!guide)return;
  if(card?.regionalSourceId&&card.imageLanguage===language)return priceEntry(guide,cardId,product,language)??priceEntry(guide,card.regionalSourceId,card.regionalSourceProduct,language);
  let index=priceIndexes.get(guide);
  if(!index){
    index=new Map(guide.entries.map(entry=>[JSON.stringify([entry.cardId,entry.productId,entry.language]),entry]));
    priceIndexes.set(guide,index);
  }
  return index.get(JSON.stringify([cardId?.split('@')[0],product,language]));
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
function rateOn(rates,date){
  // The ECB does not publish on weekends or TARGET holidays.
  for(let offset=0;offset<=7;offset++){
    const day=new Date(Date.parse(date)-offset*86400000).toISOString().slice(0,10);
    if(Number.isFinite(rates[day])&&rates[day]>0)return {day,rate:rates[day]};
  }
}
function convertMarket(price,from,to,rates,date){
  if(!(price>0))return null;
  if(from===to)return price;
  const fx=rateOn(rates,date);
  return fx?(from==='USD'?price/fx.rate:price*fx.rate):null;
}
const localDevelopment = globalThis.location?.protocol === 'file:' || ['localhost','127.0.0.1','[::1]'].includes(globalThis.location?.hostname);
let accountCurrency;
function displayCurrency(){
  if(accountCurrency)return accountCurrency;
  try{return localStorage.getItem('atlas.currency')==='USD'?'USD':'EUR'}catch{return 'EUR'}
}
function trendChart(plot){
  if(!plot?.isConnected||!plot.usdReady||!plot.cmReady)return;
  const {guide,quote,usd,product,dual}=plot,fx=usd?.fx||{};
  const date=[guide?.createdAt?.slice(0,10),product&&usd?.date].filter(Boolean).sort().at(-1)||usd?.date||(localDevelopment?new Date().toISOString().slice(0,10):null);
  if(!date)return;
  const day=i=>new Date(Date.parse(date)-i*86400000).toISOString().slice(0,10);
  const items=Array.from({length:31},(_,i)=>{
    const d=day(30-i);
    const row=guide?.history?.[d]?.[quote?.idProduct];
    const cm=d===quote?.date?(quote.low>0?quote.low:quote.trend):(row?.[1]>0?row[1]:row?.[0]);
    const tcg=product&&(d===usd.date?product[1]:usd.history?.[d]?.[product[0]]);
    return {d,cm,tcg};
  });
  const demo=localDevelopment&&items.filter(r=>r.cm>0).length<2&&items.filter(r=>r.tcg>0).length<2;
  if(demo)items.forEach((r,i)=>{
    r.cm=7+Math.sin(i/4)+i/14;
    r.tcg=dual?10+Math.cos(i/3)+i/15:null;
  });
  const series=[['cm','Cardmarket','EUR','#2168ac'],['tcg','TCGplayer','USD','#ad7300']].filter(([key])=>items.some(row=>row[key]>0));
  const currency=displayCurrency();
  plot.replaceChildren();
  if(!series.length){plot.textContent='—';return}
  const fmt=new Intl.NumberFormat(document.documentElement.lang||'it',{minimumFractionDigits:2,maximumFractionDigits:2});
  const legend=document.createElement('div');legend.className='chart-legend';
  if(demo){
    const tag=document.createElement('strong');
    tag.textContent=({it:'Simulazione locale',fr:'Simulation locale'})[document.documentElement.lang]||'Local demo';
    legend.append(tag);
  }
  const lines=series.map(([key,label,from,color])=>{
    const values=items.map(row=>convertMarket(row[key],from,currency,fx,row.d));
    if(values.some(v=>v!=null)){
      const name=document.createElement('span');name.style.color=color;name.textContent=label;legend.append(name);
    }
    return {values,color,label,from};
  });
  plot.append(legend);
  const prices=lines.flatMap(l=>l.values).filter(v=>v!=null);
  if(!prices.length){plot.textContent='—';return}
  const lo=Math.min(...prices),hi=Math.max(...prices),margin=Math.max(.02,(hi-lo)*.08);
  const min=Math.max(0,lo-margin),max=hi+margin;
  const ns='http://www.w3.org/2000/svg';
  function svg(parent,type,attrs,text){
    const node=document.createElementNS(ns,type);
    for(const [k,v] of Object.entries(attrs))node.setAttribute(k,v);
    if(text!=null)node.textContent=text;
    parent.append(node);return node;
  }
  const chart=svg(plot,'svg',{class:'trend-chart',role:'img','aria-label':legend.innerText+' · '+currency});
  for(let i=0;i<5;i++){
    const y=8+i*22,x=i*25+'%';
    svg(chart,'line',{class:'gridline',x1:0,x2:'100%',y1:y,y2:y});
    svg(chart,'text',{x:-7,y:y+3,'text-anchor':'end'},(currency==='USD'?'$ ':'€ ')+fmt.format(max-(max-min)*i/4));
    svg(chart,'text',{x,y:116,'text-anchor':'middle'},items[Math.round(i*7.5)].d.slice(5).split('-').reverse().join('/'));
  }
  for(const {values,color,label,from} of lines){
    let prev;
    values.forEach((value,i)=>{
      if(value==null)return;
      const x=i/30*100+'%',y=8+88*(max-value)/(max-min);
      if(prev)svg(chart,'line',{x1:prev.x,y1:prev.y,x2:x,y2:y,stroke:color,'stroke-width':2,'stroke-linecap':'round'});
      prev={x,y,i};
    });

  }
}


async function collectionValue(list, cardsById) {
  const ids=list.favorites;
  const games=[...new Set(ids.map(id=>cardsById.get(id)?.game).filter(Boolean))];
  const [usd,rows]=await Promise.all([
    loadMarketUSD(games),
    Promise.all(games.map(async game=>[game,await pricesWithHistory(game).catch(()=>null)]))
  ]);
  const guides=new Map(rows);
  const fx=usd.onepiece?.fx||{};
  const rate=fx[Object.keys(fx).sort().at(-1)];
  let value=0;const missingIds=new Set();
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
    const product=savedProduct || card?.productVersions?.[0]?.productId || card?.productId || card?.setId;
    const entry=card && priceEntry(guide,id,product,lang,card);
    if (!card) { missingIds.add(id); continue; }
    const {age:guideAge,history}=guideDates.get(card.game);
    const lows=[];
    if(entry) for (const rows of history) if (rows[entry.idProduct]?.[1]>0) lows.push(rows[entry.idProduct][1]);
    if(guideAge>=0 && guideAge<=7 && entry?.low>0)lows.push(entry.low);
    const amount=(guideAge===0 && entry?.low)||(lows.length?Math.min(...lows):0)||entry?.trend;
    const quotes=usd[card.game]?.quotes;
    const dollars=lang==='en' && (quotes?.[id] ?? quotes?.[card.basePrintId])?.[1];
    if(amount>0)value+=amount;
    else if(dollars>0 && rate>0)value+=dollars/rate;
    else missingIds.add(id);
  }
  return {value,missing:missingIds.size,missingIds,rate};
}
