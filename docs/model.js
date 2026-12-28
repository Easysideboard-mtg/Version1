const references=['mod','leg','sta','pau'].flatMap(prefix=>[1,2,3,4].map(rank=>imported.find(x=>x.id===prefix+'-d0'+rank)));
const normalize=s=>s.normalize('NFD').toLowerCase().replace(/[^a-z0-9]/g,'');
const known=new Map();
const totalCards=rows=>rows.reduce((s,c)=>s+c.quantity,0);
function indexCard(n){
 const full=catalog[n]?.[0]||n;
 for(const a of [n,full,full.split(' // ')[0]])known.set(normalize(a),n);
}
Object.keys(prints).forEach(indexCard);
// Some imported entries only include artwork. Use the front face for double-sided cards.
for(const [name,card] of Object.entries(catalog)){
 const print=prints[card[0]]||prints[name]||prints[known.get(normalize(name))];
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
 const art='https://cards.scryfall.io/art_crop/front/'+id[0]+'/'+id[1]+'/'+id+'.jpg';
 return catalog[name]=[n,art,'',type,'',mana,'',path];
}
function rivals(g){
 const defaults=g.format==='Pioneer'?pioneerRivals:imported.find(d=>d.format===g.format)?.data.matchups||[];
 return [...(g.customRivals||[]),...defaults];
}
function guide(g){
 const data=imported.find(d=>d.format===g.format)?.data;
 const cover=g.cover||g.deck.main[0].name;
 // The editor uses all rivals. An explicit empty plan means “Sin cambios”.
 const matchups=rivals(g).filter(r=>g.plans?.[r.id]).map(({name,id,meta,cover,source})=>{
  const p=g.plans?.[id];
  return {name,id,meta,cover,source,in:p.in,out:p.out,note:''};
 });
 return {id:g.id,name:g.name,format:g.format,personal:true,mine:!!g.mine,author:g.author,raw:g,
  art:details(cover)[1],data:{deck:g.deck,date:g.date||new Date().toISOString().slice(0,10),source:g.format==='Pioneer'?metaSnapshot.Pioneer.source:data?.source,matchups}};
}
function adjust(items,name,step){
 const c=items.find(a=>a.name===name);
 if(!c&&step>0)items.push({name,quantity:step});
 if(c){
  c.quantity+=step;
  if(c.quantity<=0)items.splice(items.indexOf(c),1);
 }
}
function planError(g){
 for(const [id,p] of Object.entries(g.plans)){
  const enemy=rivals(g).find(m=>m.id===id)?.name;
  if(!enemy||totalCards(p.in)!==totalCards(p.out))return 'Iguala In y Out contra '+enemy+'.';
  for(const [k,z] of [['in','sideboard'],['out','main']]){
   const missing=p[k].find(c=>!g.deck[z].some(a=>a.name===c.name&&a.quantity>=c.quantity));
   if(missing)return 'Revisa '+enemy+'. Faltan copias de '+missing.name+'.';
  }
 }
 return '';
}

const cardTypes=[
 ['Creature','Criaturas'],['Planeswalker','Planeswalkers'],['Sorcery','Conjuros'],
 ['Instant','Instantáneos'],['Artifact','Artefactos'],['Enchantment','Encantamientos'],
 ['Battle','Batallas'],['Land','Tierras'],['Other','Otras cartas']
];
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
 return [...rivals.values()].map(({name,plans})=>{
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
function sideboardStats({deck,matchups}){
 const index=rows=>new Map(rows.map(({name})=>[name,{name,count:0,plans:0}]));
 const incoming=index(deck.sideboard),outgoing=index(deck.main);
 const opponents=[];
 for(const m of matchups){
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
