const references=['mod','leg','sta','pau'].flatMap(prefix=>[1,2,3,4].map(rank=>imported.find(x=>x.id===prefix+'-d0'+rank)));
const normalize=s=>s.normalize('NFD').toLowerCase().replace(/[^a-z0-9]/g,'');
const known=new Map();
const totalCards=rows=>rows.reduce((s,c)=>s+c.quantity,0);
function tournamentDeckKey(name){
 return (name||'').trim().replace(/\s+/g,' ').normalize('NFC').toLowerCase();
}
function tournamentWinrates(events,library,formatFilter=''){
 if(library&&formatFilter){
  // A deck belongs to every format in which it was registered, even before round one.
  events=Array.from(events).filter(event=>event.format===formatFilter);
  const used=new Set(events.map(event=>tournamentDeckKey(event.deck)));
  library=new Map([...library].filter(([key])=>used.has(key)));
 }
 const totals=library?new Map([...library].map(([key,deck])=>[key,{deck,wins:0,losses:0}])):
  new Map(formats.map(format=>[format,{format,wins:0,losses:0}]));
 for(const event of events){
  const tally=totals.get(library?tournamentDeckKey(event.deck):event.format);
  if(!tally)continue;
  for(const result of event.results||[]){
   if(!result)continue;
   const {score}=result;
   const [wins,losses]=score.split('-').map(Number);
   tally.wins+=wins;
   tally.losses+=losses;
  }
 }
 return [...totals.values()].filter(t=>library||t.wins+t.losses>0).map(t=>({
  ...t,rate:t.wins+t.losses?100*t.wins/(t.wins+t.losses):null
 }));
}
function indexCard(n){
 const full=catalog[n]?.[0]||n;
 for(const a of [n,full,full.split(' // ')[0]])known.set(normalize(a),n);
}
function printImage(id,size='art_crop'){
 return 'https://cards.scryfall.io/'+size+'/front/'+id[0]+'/'+id[1]+'/'+id+'.jpg';
}
function paperPrinting(card,name){
 const {id,set,collector_number:number}=card;
 if(!card.games?.includes('paper')||card.layout==='art_series'||card.set_type==='memorabilia'||
  card.digital||card.oversized||card.image_status==='missing'||card.image_status==='placeholder'||
  !(card.image_uris||card.card_faces?.[0]?.image_uris)?.normal||
  ![card.name,...(card.card_faces||[]).map(c=>c.name)].some(n=>n?.toLowerCase()===name.toLowerCase()))return;
 return {id,set,number};
}
function deckPrint(deck,name){
 if(!deck)return;
 return deck.main.find(c=>c.name===name&&c.printing)?.printing||deck.sideboard.find(c=>c.name===name)?.printing;
}
function setDeckPrint(deck,name,printing){
 for(const c of [...deck.main,...deck.sideboard])if(c.name===name){
  if(printing)c.printing=printing;
  else delete c.printing;
 }
}
Object.keys(prints).forEach(indexCard);
// Some imported entries only include artwork. Use the front face for double-sided cards.
for(const [name,card] of Object.entries(catalog)){
 const key=Object.hasOwn(prints,name)?name:known.get(normalize(name));
 const print=prints[card[0]]||prints[key];
 // Art Series records repeat the same name on both faces. Use the playable printing.
 const faces=card[0].split(' // ');
 if(faces.length===2&&faces[0]===faces[1]&&print){
  catalog[name]=[key,printImage(print[0]),'',print[2],'',print[3],'',print[1]];
  continue;
 }
 if(card[3]==='Card'&&print){card[3]=print[2];card[5]=print[3]}
}
Object.keys(catalog).forEach(indexCard);
const cardSearch=[...known.entries()];
function details(name){
 if(Object.hasOwn(catalog,name))return catalog[name];
 const n=known.get(normalize(name))||name;
 if(Object.hasOwn(catalog,n))return catalog[n];
 if(!Object.hasOwn(prints,n))return [name,'art/45.webp','','','',0,'',''];
 const [id,path,type,mana]=prints[n];
 const art=printImage(id);
 return catalog[name]=[n,art,'',type,'',mana,'',path];
}
// TC Decks ranks change. Bind plans to archetype slugs instead of positions.
function modern15Rivals(g){
 const snapshot=metaSnapshot.Modern15.matchups;
 const rows=g.tcRows||snapshot;
 const previous=new Map(snapshot.map(m=>['tc-'+m.art,m]));
 const entries=new Map();
 const custom=new Set((g.customRivals||[]).map(r=>normalize(r.name)));
 function add(id,m){
  if(!m||entries.has(id)||(custom.has(normalize(m.name))&&!g.plans?.[id]))return;
  entries.set(id,{id,name:m.name,meta:m.meta,cover:'meta/'+id+'.webp'});
 }
 for(const m of rows)add('tc-'+m.art,m);
 // A saved plan remains editable even if the deck rotates out of the ranking.
 for(const id of Object.keys(g.plans||{})){
  if(/^tc-[a-z0-9_]+$/.test(id))add(id,previous.get(id)||{
   name:id.slice(3).replaceAll('_',' ').replace(/\b[a-z]/g,c=>c.toUpperCase())
  });
 }
 return [...entries.values()];
}
function rivals(g){
 const defaults=g.format==='Modern15'?modern15Rivals(g):g.format==='Premodern'?premodernRivals:g.format==='Pioneer'?pioneerRivals:imported.find(d=>d.format===g.format)?.data.matchups||[];
 const all=[...(g.customRivals||[]),...defaults];
 if(!Array.isArray(g.rivalOrder))return all;
 const rank=new Map(g.rivalOrder.map((id,i)=>[id,i]));
 return all.sort((a,b)=>(rank.get(a.id)??rank.size)-(rank.get(b.id)??rank.size));
}
function recentChallenge(rows,name,format,now=Date.now()){
 const key=normalize(name);
 return rows.filter(r=>key&&normalize(r.name)===key&&/^\d+$/.test(r.id)&&
  r.event.startsWith(format+' Challenge')&&Date.parse(r.date)<=now&&now-Date.parse(r.date)<14*86400000)
  .sort((a,b)=>b.date.localeCompare(a.date)||a.place-b.place)[0];
}
// Shared plans retain their original {in,out} shape. Split plans store two independent sets.
const positions=['play','draw'];
const positionNames={same:'Same',play:'On the play',draw:'On the draw'};
const isSplit=m=>!!m&&Object.hasOwn(m,'play');
const atPosition=(m,key)=>isSplit(m)?{...m,...m[key]}:m;
const planSides=m=>isSplit(m)?positions.map(key=>m[key]):[m];
function guide(g){
 const data=imported.find(d=>d.format===g.format)?.data;
 const cover=g.cover||g.deck?.main[0].name;
 const printId=g.deck?deckPrint(g.deck,cover)?.id:g.coverPrint;
 // The editor uses all rivals. An explicit empty plan means “Sin cambios”.
 const matchups=!g.deck?[]:rivals(g).filter(r=>g.plans?.[r.id]).map(({name,id,meta,cover,source})=>{
  const p=g.plans?.[id];
  return {name,id,meta,cover,source,note:'',...p};
 });
 return {id:g.id,name:g.name,format:g.format,personal:true,mine:!!g.mine,author:g.author,raw:g,
  art:printId?printImage(printId):details(cover)[1],data:{deck:g.deck,date:g.date||new Date().toISOString().slice(0,10),source:g.format==='Pioneer'?metaSnapshot.Pioneer.source:data?.source,matchups}};
}
function adjust(items,name,step){
 const c=items.find(a=>a.name===name);
 if(!c&&step>0)items.push({name,quantity:step});
 if(c){
  c.quantity+=step;
  if(c.quantity<=0)items.splice(items.indexOf(c),1);
 }
}
function postSide(deck,plan){
 const delta=totalCards(plan.in)-totalCards(plan.out);
 const main=totalCards(deck.main)+delta,side=totalCards(deck.sideboard)-delta;
 const size=main+' en el mazo · '+side+' en el banquillo.';
 const amount=n=>n+(n===1?' carta':' cartas');
 const needed=Math.max(60-main,side-15);
 if(needed>0)return {error:size+' Añade '+amount(needed)+' al mazo o reduce las salidas.'};
 if(!delta)return {};
 return {warning:size+' Para igualar In y Out, '+(delta>0?'saca ':'mete ')+amount(Math.abs(delta))+' más. Puedes publicar así.'};
}
function planError(g){
 for(const [id,entry] of Object.entries(g.plans)){
  const name=rivals(g).find(m=>m.id===id)?.name;
  if(!name)return 'Rival desconocido.';
  for(const key of isSplit(entry)?positions:['same']){
   const p=key==='same'?entry:entry[key];
   const enemy=name+(key==='same'?'':' · '+positionNames[key]);
   if(!p)return enemy+' · Elige cartas o marca «Sin cambios».';
   const {error}=postSide(g.deck,p);
   if(error)return enemy+' · '+error;
   for(const [k,z] of [['in','sideboard'],['out','main']]){
    const missing=p[k].find(c=>!g.deck[z].some(a=>a.name===c.name&&a.quantity>=c.quantity));
    if(missing)return 'Revisa '+enemy+'. Faltan copias de '+missing.name+'.';
   }
  }
 }
 return '';
}

const cardTypes=[
 ['Creature','Criaturas'],['Planeswalker','Planeswalkers'],['Sorcery','Conjuros'],
 ['Instant','Instantáneos'],['Artifact','Artefactos'],['Enchantment','Encantamientos'],
 ['Battle','Batallas'],['Land','Tierras'],['Other','Otras cartas']
];
function mainboardSummary(rows){
 const counts={creatures:0,spells:0,lands:0,total:0,colors:{W:0,U:0,B:0,R:0,G:0}};
 for(const {name,quantity} of rows){
  const card=details(name);
  const print=prints[card[0]]||prints[name]||prints[known.get(normalize(name))];
  const types=(card[3]||print?.[2]||'').split(/ — | \/\/ /)[0].split(' ');
  counts[types.includes('Land')?'lands':types.includes('Creature')?'creatures':'spells']+=quantity;
  counts.total+=quantity;
  // Scryfall colors, not color identity. Double-faced cards use the front face.
  const colors=print?.[4]??card[8]??card[6]??'';
  for(const key of Object.keys(counts.colors))if(colors.includes(key))counts.colors[key]+=quantity;
 }
 return counts;
}
function cardGroups(rows){
 const groups=new Map(cardTypes.map(([type])=>[type,[]]));
 for(const c of rows){
  const types=details(c.name)[3].split(/ — | \/\/ /)[0].split(' ');
  const key=types.includes('Land')?'Land':cardTypes.find(([t])=>types.includes(t))?.[0]||'Other';
  groups.get(key).push(c);
 }
 return cardTypes.filter(([t])=>groups.get(t).length).map(([type,title])=>{
  const cards=groups.get(type);
  cards.sort((a,b)=>details(a.name)[5]-details(b.name)[5]);
  return {title,cards};
 });
}

// Compare by rival name because imported and personal guides use different IDs.
function comparePlans(left,right){
 const key=name=>name.normalize('NFC').trim().toLowerCase().replace(/\s+/g,' ');
 const rivals=new Map();
 for(const [side,list] of [left,right].entries()){
  for(const plan of list){
   const id=key(plan.name);
   if(!rivals.has(id))rivals.set(id,{name:plan.name,plans:[null,null]});
   rivals.get(id).plans[side]=plan;
  }
 }
 return [...rivals.values()].flatMap(({name,plans})=>plans.some(isSplit)?
  positions.map(key=>({name:name+' · '+positionNames[key],plans:plans.map(m=>atPosition(m,key))})):
  [{name,plans}]).map(({name,plans})=>{
  const ready=plans.every(p=>p&&!p.pending);
  const rows=[];
  for(const zone of ['in','out']){
   const cards=new Map();
   plans.forEach((plan,i)=>{
    if(!plan||plan.pending)return;
    for(const c of plan[zone]){
     const id=key(details(c.name)[0]);
     if(!cards.has(id))cards.set(id,{zone,name:c.name,counts:[0,0]});
     cards.get(id).counts[i]+=c.quantity;
    }
   });
   for(const card of cards.values()){
    const [a,b]=card.counts;
    rows.push({...card,delta:ready?a-b:0});
   }
  }
  return {name,plans,ready,rows,different:rows.some(r=>r.delta!==0)};
 });
}

// Sum copies across prepared plans, including explicit zero-change plans.
function sideboardStats({deck,matchups},position="play"){
 const index=rows=>new Map(rows.map(({name})=>[name,{name,count:0,plans:0}]));
 const incoming=index(deck.sideboard),outgoing=index(deck.main);
 const opponents=[];
 for(const entry of matchups){
  const m=atPosition(entry,position);
  if(m.pending)continue;
  for(const [cards,changes] of [[incoming,m.in],[outgoing,m.out]])for(const {name,quantity} of changes){
   const card=cards.get(name);
   if(card){card.count+=quantity;card.plans++}
  }
  opponents.push({name:m.name,id:m.id,cover:m.cover,count:totalCards(m.in)});
 }
 const descending=(a,b)=>b.count-a.count||a.name.localeCompare(b.name,'es');
 return {incoming:[...incoming.values()].sort(descending),outgoing:[...outgoing.values()].sort(descending),opponents:opponents.sort(descending)};
}

// Compare archetype names after removing common labels added when copying a list.
function archetypeKey(name,format){
 const words=name.normalize('NFKD').replace(/\p{M}/gu,'').toLowerCase()
  .replace(/^(?:copia de\s+)+/,'').replace(/\bv\d+(?:\.\d+)*\s*$/,'')
  .replace(/[^\p{L}\p{N}]+/gu,' ').trim().split(/\s+/);
 const tokens=words.filter(w=>w!==format.toLowerCase());
 return (tokens.length?tokens:words).sort().join(' ');
}
function archetypeSimilarity(a,b){
 if(!a||!b)return 0;
 if(a===b)return 100;
 const length=Math.max(a.length,b.length);
 // Levenshtein distance, one row at a time.
 const distances=Array.from({length:b.length+1},(_,i)=>i);
 for(let i=1;i<=a.length;i++){
  let diagonal=distances[0];
  distances[0]=i;
  for(let j=1;j<=b.length;j++){
   const prev=distances[j];
   distances[j]=Math.min(prev+1,distances[j-1]+1,diagonal+(a[i-1]===b[j-1]?0:1));
   diagonal=prev;
  }
 }
 return 100*(length-distances[b.length])/length;
}
function similarArchetypes(a,b){
 return archetypeSimilarity(a,b)>=80;
}
// Only match complete color names or color codes, never generic words such as "Control".
const metaColors={azorius:'wu',dimir:'ub',rakdos:'br',gruul:'rg',selesnya:'gw',orzhov:'wb',izzet:'ur',golgari:'bg',boros:'rw',simic:'gu',
 esper:'wub',grixis:'ubr',jund:'brg',naya:'rgw',bant:'gwu',abzan:'wbg',jeskai:'urw',sultai:'bgu',mardu:'rwb',temur:'gur'};
function metaColor(key){
 for(const word of key.split(' ')){
  if(Object.hasOwn(metaColors,word))return word;
  if(/^[wubrg]{2,3}$/.test(word)){
   const code=[...word].sort().join('');
   const match=Object.keys(metaColors).find(k=>[...metaColors[k]].sort().join('')===code);
   if(match)return match;
  }
 }
 return '';
}
function metagameChoices(name,format,library,includeTemplates=false){
 const key=archetypeKey(name,format),color=metaColor(key);
 const rows=[];
 for(const deck of library){
  if(deck.format!==format||(!includeTemplates&&deck.template))continue;
  const other=archetypeKey(deck.name,format),score=archetypeSimilarity(key,other);
  if(score<70&&(!color||metaColor(other)!==color))continue;
  rows.push({deck,score,related:score<70?color:'',created:deck.personal?Number(deck.raw.publishedAt)||0:0});
 }
 return rows.sort((a,b)=>Number(!!a.related)-Number(!!b.related)||b.created-a.created||b.score-a.score||a.deck.name.localeCompare(b.deck.name,'es'));
}
function comparisonChoices(source,library){
 const key=archetypeKey(source.name,source.format);
 return library.filter(d=>d.id!==source.id&&!d.template)
  .map(deck=>({deck,score:archetypeSimilarity(key,archetypeKey(deck.name,deck.format))}))
  .filter(row=>row.score>=70)
  .sort((a,b)=>b.score-a.score||Number(b.deck.format===source.format)-Number(a.deck.format===source.format)||
    a.deck.name.localeCompare(b.deck.name,'es'));
}
function communityStats(deck,opponents,library,position="play"){
 const key=archetypeKey(deck.name,deck.format);
 const rivalKey=name=>name.normalize('NFKD').toLowerCase().replace(/[^\p{L}\p{N}]/gu,'');
 const samples=new Map(opponents.filter(m=>m.count>0).map(m=>[rivalKey(m.name),{...m,sum:0,lists:0,peers:[]}]));
 let lists=0;
 for(const other of library){
  if(other.id===deck.id||other.template||other.format!==deck.format||
     !similarArchetypes(key,archetypeKey(other.name,other.format)))continue;
  const seen=new Set();
  for(const entry of other.data.matchups){
   const plan=atPosition(entry,position);
   if(plan.pending)continue;
   const rival=rivalKey(plan.name),row=samples.get(rival);
   if(!row||!rival||seen.has(rival))continue;
   seen.add(rival);
   row.sum+=totalCards(plan.in);
   row.peers.push({deck:other,plan});
   row.lists++;
  }
  if(seen.size)lists++;
 }
 const rows=[...samples.values()].filter(r=>r.lists);
 for(const row of rows){
  row.average=row.sum/row.lists;
  row.similarity=Math.min(row.count,row.average)/Math.max(row.count,row.average);
 }
 const mean=key=>rows.length?rows.reduce((sum,row)=>sum+row[key],0)/rows.length:null;
 return {rows,lists,count:mean('count'),average:mean('average'),similarity:mean('similarity')};
}

// Average across every prepared list, including lists that omit the card.
function peerCards(current,peers,zone){
 const cards=new Map();
 function add(plan,own){
  const seen=new Set();
  for(const {name,quantity} of plan[zone]){
   const key=details(name)[0].toLowerCase();
   if(!cards.has(key))cards.set(key,{name,count:0,sum:0,used:0});
   const card=cards.get(key);
   if(own)card.count+=quantity;
   else{
    card.sum+=quantity;
    if(!seen.has(key))card.used++;
    seen.add(key);
   }
  }
 }
 add(current,true);
 for(const peer of peers)add(peer.plan,false);
 return [...cards.values()].map(c=>({...c,average:c.sum/peers.length}))
  .sort((a,b)=>b.count-a.count||b.sum-a.sum||a.name.localeCompare(b.name,'es'));
}

function deckTokens(deck){
 const found=new Map();
 for(const [zone,cards] of [['Mainboard',deck.main],['Sideboard',deck.sideboard]]){
  for(const {name} of cards){
   const key=details(name)[0].split(' // ')[0].toLowerCase();
   if(!Object.hasOwn(tokenLookup,key))continue;
   for(const index of tokenLookup[key]){
    if(!found.has(index)){
     const [title,stats,id,path]=tokenCatalog[index];
     found.set(index,{title,stats,id,path,sources:[]});
    }
    found.get(index).sources.push({name,zone});
   }
  }
 }
 return [...found.values()].sort((a,b)=>a.title.localeCompare(b.title)||a.stats.localeCompare(b.stats));
}
function decklistURL(d){
 const lines=cards=>cards.map(c=>c.quantity+' '+c.name).join('\n');
 const {main,sideboard}=d.data.deck;
 const params=new URLSearchParams({deckname:d.name,deckmain:lines(main),deckside:lines(sideboard)});
 return 'https://decklist.org/?'+params;
}

// Weight each vote equally, even when a creator has several sideboards.
function socialSummary(library){
 const recent=library.filter(d=>d.personal).sort((a,b)=>(b.raw.publishedAt||Date.parse(b.raw.date)||0)-(a.raw.publishedAt||Date.parse(a.raw.date)||0));
 const creators=new Map();
 for(const d of recent){
  const {authorId,rating,ratingCount}=d.raw;
  if(!creators.has(authorId))creators.set(authorId,{deck:d,count:0,points:0,votes:0});
  const row=creators.get(authorId);
  row.count++;
  if(ratingCount){row.points+=Math.round(rating*ratingCount);row.votes+=ratingCount}
 }
 const ranking=[...creators.values()].map(row=>({...row,average:row.votes?row.points/row.votes:null}))
  .sort((a,b)=>(b.average??-1)-(a.average??-1)||b.count-a.count||b.votes-a.votes||a.deck.author.localeCompare(b.deck.author,'es'));
 return {recent,ranking};
}

function favoriteFormat(lists){
    const counts=formats.map(format=>lists.filter(d=>d.format===format).length);
    const most=Math.max(...counts);
    return lists.find(d=>counts[formats.indexOf(d.format)]===most)?.format;
}
