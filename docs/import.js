const formats=['Modern','Modern15','Legacy','Pauper','Premodern','Pioneer','Standard'];
// Keep stored identifiers and existing links stable when labels change.
const formatLabel=format=>format==='Modern15'?'Modern 2015':format;
const pagesApi=location.origin==='https://easysideboard-mtg.github.io'
 ?'https://rakdos-sideboard-guide.cosmic-melon-1707.chatgpt.site':'';
async function api(method='GET',payload,path='/api/guides'){
 const opt={method,cache:'no-store'};
 if(payload){opt.headers={'Content-Type':'application/json'};opt.body=JSON.stringify(payload)}
 if(pagesApi){
  if(!path.startsWith('/api/'))throw Error('Ruta de API incorrecta.');
  opt.credentials='omit';
  opt.redirect='error';
  const session=sessionStorage.getItem('Version1.session');
  if(session)opt.headers={...opt.headers,'X-Easy-Session':session};
 }
 let result,cursor;
 const sessionAtStart=pagesApi&&sessionStorage.getItem('Version1.session');
 do{
 const suffix=cursor?(path.includes('?')?'&':'?')+'cursor='+cursor:'';
 const res=await fetch(pagesApi+path+suffix,opt);
 if(res.status===401&&path!=='/api/login'&&(!pagesApi||sessionAtStart===sessionStorage.getItem('Version1.session'))){
  if(pagesApi)sessionStorage.removeItem('Version1.session');
  if(typeof window.dispatchEvent==='function')window.dispatchEvent(new Event('easy-expired'));
 }
 if(!res.ok)throw Error((await res.json().catch(()=>({}))).error||'No se pudo completar la solicitud.');
 const chunk=await res.json();
 if(!cursor)result=chunk;
 else if(Array.isArray(result))result.push(...chunk);
 else if(result.guides)result.guides.push(...chunk.guides);
 else result.rows.push(...chunk.rows);
 cursor=res.headers.get('X-Next-Cursor');
 }while(cursor);
 if(path.split('?')[0]==='/api/admin/users'){
  const users=new Map();
  for(const user of result){
   if(users.has(user.id))users.get(user.id).guides.push(...user.guides);
   else users.set(user.id,user);
  }
  return [...users.values()];
 }
 if(pagesApi){
  if(result.session){
   sessionStorage.setItem('Version1.session',result.session);
   delete result.session;
  }
  if(path==='/api/logout'||(path==='/api/profile'&&!result.name))sessionStorage.removeItem('Version1.session');
 }
 return result;
}
function deckText(deck){
 const lines=cards=>cards.map(c=>c.quantity+' '+c.name);
 return ['Deck',...lines(deck.main),'','Sideboard',...lines(deck.sideboard),''].join('\r\n');
}
function parseDeckText(main,sideboard=''){
 const parts=main.split(/^\s*(?:sideboard|banquillo):?\s*$/im);
 if(parts.length>1&&sideboard.trim())throw Error('El banquillo ya está incluido en la lista principal. Deja vacío el segundo campo.');
 return {main:parseList(parts[0]),sideboard:parseList(parts.length>1?parts.slice(1).join('\n'):sideboard)};
}
function parseList(raw){
 const rows=new Map();
 for(let line of raw.split(/\r?\n/)){
  line=line.trim();
  if(!line||/^(deck|mainboard|main deck|sideboard|mazo|banquillo):?$/i.test(line))continue;
  const m=line.match(/^(\d+)[xX]?\s+(.+)$/);
  if(!m||+m[1]<1)throw Error('Revisa esta línea: '+line);
  const name=m[2].replace(/\s+\([A-Za-z0-9]+\)\s+\S+.*$/,'').trim();
  rows.set(name,(rows.get(name)||0)+Number(m[1]));
 }
 return [...rows].map(([name,quantity])=>({name,quantity}));
}
async function resolveCards(deck,report){
 for(const zone of ['main','sideboard']){
  const rows=new Map();
  for(const c of deck[zone]){
   let key=normalize(c.name);
   if(!known.has(key)){
    report('Consultando en Scryfall · '+c.name);
    await new Promise(r=>setTimeout(r,350));
    const r=await fetch('https://api.scryfall.com/cards/named?exact='+encodeURIComponent(c.name),{signal:AbortSignal.timeout(12000)});
    if(!r.ok)throw Error(r.status===404?'No encuentro «'+c.name+'». Usa el nombre en inglés.':'Scryfall no responde. Vuelve a intentarlo en unos minutos.');
    const a=await r.json(),f=a.card_faces?.[0]||a;
    const url=(a.image_uris||f.image_uris)?.art_crop;
    if(!url)throw Error('Falta la ilustración de '+c.name);
    const val=[a.name,url,a.artist||'',f.type_line||'',f.oracle_text||'',a.cmc||0,f.mana_cost||'',a.scryfall_uri.split('?')[0].split('/card/')[1],(a.colors??f.colors??[]).join('')];
    catalog[a.name]=val;indexCard(a.name);known.set(key,a.name);
   }
   const name=known.get(key);details(name);
   rows.set(name,(rows.get(name)||0)+c.quantity);
  }
  deck[zone]=[...rows].map(([name,quantity])=>({name,quantity}));
 }
}
function checkDeck(deck){
 const n=totalCards(deck.main),s=totalCards(deck.sideboard);
 if(n<60||n>250||s>15)throw Error('Hay '+n+' cartas principales y '+s+' de banquillo. Admite de 60 a 250 principales y hasta 15 de banquillo.');
}

// Local-only drafts. Retention is a reminder, never an unattended deletion.
const draftPrefix=id=>'EasySideboard:draft:v1:'+id+':';
function ownDraftKeys(id,storage=localStorage){
 const keys=[];
 if(id)for(let i=0;i<storage.length;i++){
  const k=storage.key(i);
  if(k?.startsWith(draftPrefix(id)))keys.push(k);
 }
 return keys;
}
function clearOwnDrafts(id,storage=localStorage){
 for(const k of ownDraftKeys(id,storage))storage.removeItem(k);
}
