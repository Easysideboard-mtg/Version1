const json=(value,status=200,headers={})=>Response.json(value,{status,headers:{'Cache-Control':'private, no-store',...headers}});
const fail=(error,status=400)=>json({error},status);
const bytes=s=>new TextEncoder().encode(s);
const hex=b=>Array.from(new Uint8Array(b),n=>n.toString(16).padStart(2,'0')).join('');
const random=()=>hex(crypto.getRandomValues(new Uint8Array(32)));
const digest=async s=>hex(await crypto.subtle.digest('SHA-256',bytes(s)));
// Choose once at profile creation. Later edits and sign-ins keep the saved image.
const randomPortrait=()=>defaultPortraits[Math.floor(Math.random()*defaultPortraits.length)];
const currentVersion=2;
async function passwordHash(password,salt,version){
 const iterations=version===1?100000:version===2?220000:0;
 if(!iterations)throw Error('Unsupported verifier');
 const input=bytes(password),saltBytes=bytes(salt);
 const key=await crypto.subtle.importKey('raw',input,'PBKDF2',false,['deriveBits']);
 try{
  return hex(await crypto.subtle.deriveBits({name:'PBKDF2',hash:'SHA-512',salt:saltBytes,iterations},key,256));
 }catch(error){
  // Hosted Workers can cap Web Crypto at 100k even when local workerd succeeds.
  // Keep the exact same algorithm, parameters and stored format across runtimes.
  if(version!==2||!(error.name==='NotSupportedError'||/iteration counts above/i.test(error.message)))throw error;
  return hex(compatiblePBKDF2.derive(input,saltBytes,iterations));
 }finally{input.fill(0)}
}
async function verifyPassword(a,password){
 const hash=await passwordHash(password,a?.salt||random(),a?.verifier_version??currentVersion);
 const actual=await digest(hash),expected=await digest(a?.verifier||random());
 return !!a&&actual===expected;
}
async function makeVerifier(password){
 const salt=random();
 return {salt,verifier:await passwordHash(password,salt,currentVersion)};
}
// Restores and upgrades must not retroactively apply new-password rules.
async function newVerifier(password){
 if(typeof password!=='string'||password.length<12||password.length>256)
  return fail('Elige una contraseña de 12 a 256 caracteres.');
 if(typeof blockedPasswords==='undefined'||blockedPasswords.size<3000)
  return fail('No se pudo verificar la contraseña. Inténtalo más tarde.',503);
 if(blockedPasswords.has(await digest(password)))return fail('Contraseña frecuente o filtrada. Elige otra.');
 return makeVerifier(password);
}
async function readBody(req,limit){
 const length=req.headers.get('Content-Length');
 const large=()=>fail('Solicitud demasiado grande.',413);
 if(length!==null&&!/^\d+$/.test(length))return fail('Tamaño no válido.');
 if(Number(length)>limit)return large();
 const reader=req.body?.getReader();
 if(!reader)return fail('Solicitud vacía.');
 try{
  let size=0,raw='';
  const decoder=new TextDecoder('utf-8',{fatal:true});
  for(;;){
   const {done,value}=await reader.read();
   if(done)break;
   if((size+=value.byteLength)>limit){reader.cancel().catch(()=>{});return large()}
   raw+=decoder.decode(value,{stream:true});
  }
  const value=JSON.parse(raw+decoder.decode());
  if(value&&typeof value==='object'&&!Array.isArray(value))return value;
 }catch{}finally{reader.releaseLock()}
 return fail('Solicitud no válida.');
}
const bodyLimit=path=>path==='admin/banner'?1250000:['guides','drafts'].includes(path)?225000:
 ['avatar','register','profile','admin/tournaments'].includes(path)?90000:16384;
const clock=env=>typeof env.clock==='function'?env.clock():Date.now();
function securityEvents(env){
 const correlation=crypto.randomUUID();
 let actor;
 return {
  async identify(owner){if(owner)actor=(await digest('audit:'+owner)).slice(0,24)},
  async emit(category,outcome,reason){
   const event={utc:new Date(clock(env)).toISOString(),category,actor,outcome,reason,correlation};
   try{if(env.audit)await env.audit(event);else console.info(JSON.stringify(event))}catch{/* Sink failures never affect authorization. */}
  }
 };
}
function idleMs(env,admin){
 const minutes=Number(admin?env.ADMIN_IDLE_MINUTES:env.IDLE_MINUTES);
 return (Number.isSafeInteger(minutes)&&minutes>0&&minutes<=20160?minutes:admin?30:120)*60000;
}
function sessionStore({env,st,one,now,pages,key,events}){
 const ttl=pages?43200:1209600;
 const transport=pages?'pages':'cookie';
 const remove=()=>st('DELETE FROM sessions WHERE token=? AND transport=?',key,transport);
 return {
  remove,
  touch:()=>st('UPDATE sessions SET last_activity=? WHERE token=? AND last_activity<? AND expires>?',now,key,now,now).run(),
  async lookup(){
   if(!key)return null;
   const s=await one('SELECT owner,expires,last_activity FROM sessions WHERE token=? AND transport=?',key,transport);
   if(!s)return null;
   const admin=s.owner===env.ADMIN_OWNER;
   const idle=idleMs(env,admin);
   if(s.expires<=now||s.last_activity==null||s.last_activity<=now-idle){
    await st('DELETE FROM sessions WHERE token=? AND last_activity IS ?',key,s.last_activity).run();
    await events.identify(s.owner);
    await events.emit('session','expired',s.expires<=now?'absolute':'idle');
    return null;
   }
   return s;
  },
  async issue(id,data,expected,operations=[]){
   const secret=random();
   // Only issue against the exact authenticated verifier, in the same transaction.
   const statements=[...operations];
   if(key)statements.push(remove());
   statements.push(st('INSERT INTO sessions(token,owner,expires,created_at,last_activity,transport) SELECT ?,owner,?,?,?,? FROM accounts WHERE owner=? AND verifier=?',
    await digest(secret),now+ttl*1000,now,now,transport,id,expected));
   const issued=(await env.DB.batch(statements)).at(-1);
   if(!(issued.meta?.changes??issued.changes))return fail('La cuenta ha cambiado. Inicia sesión de nuevo.',409);
   await events.identify(id);
   await events.emit('session','success',key?'rotated':'issued');
   return pages?json({...data,session:secret}):json(data,200,{'Set-Cookie':cookie(secret,ttl)});
  }
 };
}
const cookie=(token,age)=>'__Host-easy='+token+'; Path=/; Secure; HttpOnly; SameSite=Lax; Max-Age='+age;
const usernameOK=s=>typeof s==='string'&&/^[\p{L}\p{N}_. -]{2,32}$/u.test(s);
// Canvas exports baseline JPEG. Also accept progressive output from the image binding.
// Drop APPn and COM segments, including EXIF, before decoding and before storage.
function stripJPEG(value,banner){
 const max=banner?1240000:86000;
 if(typeof value!=='string'||value.length>max||value.length%4||!/^\/9j\/[A-Za-z0-9+/]+={0,2}$/.test(value))return;
 const data=atob(value),byte=i=>data.charCodeAt(i),word=i=>byte(i)*256+byte(i+1);
 let i=2,frame=false,scans=0,quant=false,huffman=false;
 const parts=[data.slice(0,2)];
 for(let segments=0;segments<512&&i<data.length;segments++){
  const start=i;
  if(byte(i++)!==255)return;
  while(byte(i)===255)i++;
  const marker=byte(i++);
  if(marker===217){
   if(i!==data.length||!scans)return;
   return btoa(parts.join('')+'\xff\xd9');
  }
  const len=word(i),end=i+len;
  if(!(len>=2&&end<data.length))return;
  if(marker===254||marker>=224&&marker<=239){i=end;continue}
  if(marker===192||marker===194){
   const channels=byte(i+7);
   if(frame||byte(i+2)!==8||word(i+3)!==(banner?600:224)||word(i+5)!==(banner?1800:224)||
      ![1,3].includes(channels)||len!==8+channels*3)return;
   frame=true;
  }else if(marker===219)quant=true;
  else if(marker===196)huffman=true;
  else if(marker===218){
   if(!frame||!quant||!huffman||++scans>32||len!==6+2*byte(i+2))return;
  }else if(marker!==221)return;
  i=end;
  if(marker===218){
   while(i<data.length){
    if(byte(i)!==255){i++;continue}
    const next=byte(i+1);
    if(next!==0&&(next<208||next>215))break;
    i+=2;
   }
   if(i===end)return;
  }
  parts.push(data.slice(start,i));
 }
}
async function normalizeJPEG(value,banner,env){
 try{
  const clean=stripJPEG(value,banner);
  if(!clean)return;
  if(!env.IMAGES)return env.REQUIRE_IMAGES==='enabled'?null:clean;
  const bytes=Uint8Array.from(atob(clean),c=>c.charCodeAt(0));
  const result=await env.IMAGES.input(new Response(bytes).body).output({format:'image/jpeg',quality:90});
  const reader=result.response().body.getReader();
  let output='';
  for(;;){
   const {done,value}=await reader.read();
   if(done)break;
   if(output.length+value.length>(banner?930000:64500)){await reader.cancel();return}
   for(let i=0;i<value.length;i+=8192)output+=String.fromCharCode(...value.subarray(i,i+8192));
  }
  return stripJPEG(btoa(output),banner);
 }catch{return}
}
const validInvites=ids=>Array.isArray(ids)&&ids.length<=30&&ids.every(x=>typeof x==='string'&&/^[a-f0-9]{32}$/.test(x));
function cleanPrinting(printing){
 const {id,set,number}=printing;
 if(typeof id!=='string'||!/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(id)||
    typeof set!=='string'||!/^[a-z0-9]{2,10}$/.test(set)||
    typeof number!=='string'||!/^[\p{L}\p{N}★☆†‡*+.-]{1,24}$/u.test(number)||/^\.+$/.test(number))throw Error();
 return {id,set,number};
}
function cleanGuide(g,draft=false){
 if(typeof g?.name!=='string'||!g.name.trim()||g.name.length>60||!['Modern','Modern15','Legacy','Standard','Pauper','Pioneer','Premodern'].includes(g.format))return;
 const deck={},plans={};
 function cards(rows,source){
  if(!Array.isArray(rows))throw Error();
  const names=new Set();
  return rows.map(({name,quantity,printing})=>{
   if(typeof name!=='string'||!name.trim()||name.length>200||names.has(name)||!Number.isInteger(quantity)||quantity<1||quantity>250)throw Error();
   if(source&&!source.some(c=>c.name===name&&c.quantity>=quantity))throw Error();
   names.add(name);
   if(!source&&printing!==undefined){
    return {name,quantity,printing:cleanPrinting(printing)};
   }
   return {name,quantity};
  });
 }
 const sum=rows=>rows.reduce((s,c)=>s+c.quantity,0);
 try{
  for(const z of ['main','sideboard'])deck[z]=cards(g.deck[z]);
  if((draft?!deck.main.length&&!deck.sideboard.length:sum(deck.main)<60)||sum(deck.main)>250||sum(deck.sideboard)>15)return;
  if(![...deck.main,...deck.sideboard].some(c=>c.name===g.cover)){
   if(!draft)return;
   g.cover='';
  }
  const ids=new Set();
  const customRivals=(g.customRivals??[]).map(({id,name,cover})=>{
   if(typeof id!=='string'||!/^custom-[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(id)||ids.has(id))throw Error();
   if(typeof name!=='string'||!name.trim()||name.length>60||typeof cover!=='string'||!cover.trim()||cover.length>200)throw Error();
   ids.add(id);
   return {id,name:name.trim(),cover:cover.trim()};
  });
  function changes(p){
   if(draft&&p===null)return null;
   if('play' in p||'draw' in p)throw Error();
   const incoming=cards(p.in,draft?null:deck.sideboard),out=cards(p.out,draft?null:deck.main);
   const delta=sum(incoming)-sum(out);
   if(!draft&&(sum(deck.main)+delta<60||sum(deck.sideboard)-delta>15))throw Error();
   return {in:incoming,out};
  }
  const standardId=new RegExp('^'+g.format.slice(0,3).toLowerCase()+'-p(0[1-9]|1[0-9]|20)$');
  const validRival=id=>typeof id==='string'&&(ids.has(id)||
    (g.format==='Modern15'?/^tc-[a-z0-9_]{1,100}$/.test(id):standardId.test(id)));
  const order=g.rivalOrder;
  if(order!==undefined&&(!Array.isArray(order)||order.length>ids.size+(g.format==='Modern15'?250:20)||
    new Set(order).size!==order.length||!order.every(validRival)))return;
  for(const [id,p] of Object.entries(g.plans||{})){
   if(!validRival(id))return;
   if('play' in p||'draw' in p){
    if('in' in p||'out' in p)return;
    plans[id]={play:changes(p.play),draw:changes(p.draw)};
   }else plans[id]=changes(p);
   if(p.note!==undefined){
    if(typeof p.note!=='string'||p.note.length>2000)return;
    if(p.note.trim())plans[id].note=p.note.trim();
   }
  }
  return {name:g.name.trim(),format:g.format,cover:g.cover,deck,plans,customRivals,rivalOrder:order,date:new Date().toISOString().slice(0,10)};
 }catch{return}
}
const madridDay=new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Madrid',year:'numeric',month:'2-digit',day:'2-digit'});
const pagesOrigin='https://easysideboard-mtg.github.io';
async function handle(req,db,url,pages,env,events){
 const path=url.pathname.slice(5),method=req.method,now=clock(env);
 const st=(q,...v)=>db.prepare(q).bind(...v);
 const one=async(...args)=>(await st(...args).all()).results[0];
 if(path==='avatar'&&method==='GET'){
  const image=await one('SELECT a.jpeg FROM avatars a JOIN profiles p ON p.owner=a.owner WHERE p.public_id=?',url.searchParams.get('id'));
  if(!image)return new Response(null,{status:404});
  return new Response(Uint8Array.from(atob(image.jpeg),c=>c.charCodeAt(0)),{headers:{
   'Content-Type':'image/jpeg','X-Content-Type-Options':'nosniff','Cache-Control':'public, max-age=300'
  }});
 }
 if(path==='banner'&&method==='GET'){
  const image=await one('SELECT jpeg FROM site_banner WHERE id=?',1);
  if(!image)return new Response(null,{status:404});
  return new Response(Uint8Array.from(atob(image.jpeg),c=>c.charCodeAt(0)),{headers:{
   'Content-Type':'image/jpeg','X-Content-Type-Options':'nosniff','Cache-Control':'public, no-cache'
  }});
 }
 // Keyset cursors are data, never SQL. Reapply identity scope on every page.
 const summary=path==='community'&&url.searchParams.has('summary');
 const full=path==='guides'||(path==='community'&&!summary);
 const cap=full?8:80;
 const size=Number(url.searchParams.get('limit')??cap);
 if(!Number.isInteger(size)||size<1||size>cap)return fail('Página no válida.');
 let cursor=null;
 if(url.searchParams.has('cursor')){
  try{
   const raw=url.searchParams.get('cursor');
   if(raw.length>1500)throw Error();
   cursor=JSON.parse(raw);
   const [a,b]=cursor;
   if(cursor.length!==2||!Array.isArray(cursor)||typeof b!=='string'||b.length>300||
    (['players','admin/users','admin/online','admin/visits','coauthors'].includes(path)?typeof a!=='string'||a.length>128:!Number.isSafeInteger(a)))throw Error();
  }catch{return fail('Cursor no válido.')}
 }
 function page(rows,key,render=x=>x){
  const next=rows.length>size?encodeURIComponent(JSON.stringify(key(rows[size-1]))):null;
  return json(render(rows.slice(0,size)),200,next?{'X-Next-Cursor':next}:{});
 }
 let body={};
 if(method!=='GET'){
  if((!pages&&req.headers.get('Origin')!==url.origin)||req.headers.get('Content-Type')!=='application/json')return fail('Origen no válido.',403);
  body=await readBody(req,bodyLimit(path));
  if(body instanceof Response)return body;
 }
 // The Pages origin cannot use the site's cookies or platform identity.
 const token=pages?req.headers.get('X-Easy-Session')?.match(/^[a-f0-9]{64}$/)?.[0]:req.headers.get('Cookie')?.match(/(?:^|; *)__Host-easy=([a-f0-9]{64})\b/)?.[1];
 const key=token?await digest(token):null;
 const sessions=sessionStore({env,st,one,now,pages,key,events});
 const session=await sessions.lookup(false);
 const native=!pages&&env.IDENTITY_MODE==='platform'?req.headers.get('oai-authenticated-user-id'):null;
 const owner=session?.owner||(key?null:native);
 if(method!=='GET'||path.startsWith('admin/'))await events.identify(owner);
 const profile=owner&&await one('SELECT name FROM profiles WHERE owner=?',owner);
 const replacePassword=(id,a,result)=>[
  st('UPDATE accounts SET salt=?,verifier=?,verifier_version=? WHERE owner=? AND verifier=? AND salt=?',result.salt,result.verifier,currentVersion,id,a.verifier,a.salt),
  st('DELETE FROM sessions WHERE owner=? AND EXISTS(SELECT 1 FROM accounts WHERE owner=? AND salt=?)',id,id,result.salt)
 ];
 const client=(env.TRUST_PROXY==='cloudflare'&&req.headers.get('CF-Connecting-IP'))||'shared';
 if(method!=='GET'&&['shares','members','guides','drafts','avatar','admin/banner','view','visit','activity','follow','rating','favorite','like','feedback/thread','admin/tournaments','admin/feedback','profile'].includes(path)){
  const limit=['shares','members','avatar','admin/banner','feedback/thread','admin/tournaments','admin/feedback','profile'].includes(path)?30:300;
  const bucket=await digest(JSON.stringify([path,owner||client,Math.floor(now/60000)]));
  const rate=await one('INSERT INTO throttles VALUES(?,1,?) ON CONFLICT(bucket) DO UPDATE SET hits=hits+1 RETURNING hits',bucket,now+60000);
  if(rate.hits>limit)return fail('Demasiadas solicitudes. Espera un minuto.',429);
  if(rate.hits===1)await st('DELETE FROM throttles WHERE bucket IN (SELECT bucket FROM throttles WHERE expires<? LIMIT 50)',now).run();
 }
 if(path==='activity'&&method==='POST'){
  if(!owner)return fail('Sesión caducada.',401);
  if(session)await sessions.touch();
  // One increment per account and server minute, even across concurrent tabs.
  const minute=Math.floor(now/60000);
  await st('UPDATE profiles SET active_minutes=active_minutes+1,last_active_minute=? WHERE owner=? AND last_active_minute<?',minute,owner,minute).run();
  return json({ok:true});
 }
 const isAdmin=!!(session&&profile&&owner===env.ADMIN_OWNER);
 if((path==='feedback'||path==='suggestions')&&method==='POST'){
  if(!profile)return fail('Para enviar un mensaje tienes que registrarte o iniciar sesión.',401);
  const message=typeof body.message==='string'?body.message.trim():'';
  if(!message||message.length>2000)return fail('Escribe un mensaje de hasta 2000 caracteres.');
  const sender='user:'+owner;
  const bucket=await digest(path+'|'+sender+'|'+Math.floor(now/600000));
  const rate=await one('INSERT INTO throttles VALUES(?,1,?) ON CONFLICT(bucket) DO UPDATE SET hits=hits+1 RETURNING hits',bucket,now+600000);
  if(rate.hits>5)return fail('Has enviado varios mensajes. Vuelve a intentarlo en diez minutos.',429);
  if(path==='suggestions'){
   if(typeof body.id!=='string')return fail('Selecciona un Sideboard.');
   const sent=await one(`INSERT INTO notifications(recipient,actor,guide,suggestion,created)
    SELECT owner,?,id,?,? FROM guides WHERE id=? AND owner<>? RETURNING id`,owner,message,now,body.id,owner);
   return sent?json({ok:true},201):fail('Elige un Sideboard de otro jugador.',400);
  }
  await st('INSERT INTO feedback(owner,message,created) VALUES(?,?,?)',owner,message,now).run();
  return json({ok:true},201);
 }
 if(path==='admin/feedback'||path==='feedback/thread'){
  const adminView=path==='admin/feedback';
  if(adminView&&!isAdmin)return fail('Solo para administradores.',403);
  if(!profile)return fail('Inicia sesión.',401);
  if(method==='POST'){
   const message=typeof body.message==='string'?body.message.trim():'';
   if(!Number.isSafeInteger(body.entry)||body.entry<1)return fail('Mensaje no válido.');
   if(!message||message.length>2000||message.includes('\0'))return fail('Escribe una respuesta de hasta 2000 caracteres.');
   if(!adminView&&!env.ADMIN_OWNER)return fail('No se puede contactar con el administrador ahora.',503);
   // The original owner and the configured admin are the only participants.
   const sent=await one(`INSERT INTO feedback_replies(id,entry,recipient,message,created,from_user)
     SELECT 'reply-'||lower(hex(randomblob(16))),f.id,p.owner,?,?,?
     FROM feedback f JOIN profiles p ON p.owner=${adminView?'f.owner':'?'}
     WHERE f.id=? ${adminView?'':'AND f.owner=? AND f.replied_at IS NOT NULL'}
     RETURNING id,message,created,from_user AS fromUser`,message,now,Number(!adminView),
     ...(adminView?[body.entry]:[env.ADMIN_OWNER,body.entry,owner]));
   return sent?json({repliedAt:sent.created,reply:sent},201):fail('La conversación no está disponible.',404);
  }
  if(method==='GET'){
   const before=Number(url.searchParams.get('before')??Number.MAX_SAFE_INTEGER);
   const entry=Number(url.searchParams.get('entry')??0);
   const earlier=url.searchParams.get('earlier');
   if(!Number.isSafeInteger(before)||before<1||!Number.isSafeInteger(entry)||entry<0||
    (earlier!==null&&(!entry||!/^reply-[a-f0-9]{32}$/.test(earlier))))return fail('Página no válida.');
   const {results}=await st(`SELECT f.id AS entry,f.created,f.replied_at AS repliedAt,f.message,p.name,p.public_id AS id,a.version AS avatar,
    (SELECT json_group_array(json_object('id',id,'message',message,'created',created,'fromUser',from_user))
     FROM (SELECT id,message,created,from_user FROM feedback_replies WHERE entry=f.id
       ${earlier?'AND rowid<(SELECT rowid FROM feedback_replies WHERE id=? AND entry=f.id)':''}
       ORDER BY rowid DESC LIMIT 11)) AS history
    FROM feedback f LEFT JOIN profiles p ON p.owner=f.owner LEFT JOIN avatars a ON a.owner=f.owner
    WHERE f.id${entry?'=':'<'}? ${adminView?'':'AND f.owner=?'} ORDER BY f.id DESC LIMIT 11`,
    ...(earlier?[earlier]:[]),entry||before,...(adminView?[]:[owner])).all();
   if(entry&&!results.length)return fail('La conversación no está disponible.',404);
   const rows=results.slice(0,10).map(({history,...row})=>{
    const messages=JSON.parse(history);
    return {...row,replies:messages.slice(0,10).reverse(),earlier:messages.length>10?messages[9].id:null};
   });
   return json({rows,next:results.length>10?rows[9].entry:null});
  }
  return fail('Método no válido.',405);
 }
 if(path==='avatar'){
  if(!profile)return fail('Inicia sesión.',401);
  if(method==='DELETE'){
   await st('DELETE FROM avatars WHERE owner=?',owner).run();
   return json({version:null});
  }
  const jpeg=method==='PUT'&&await normalizeJPEG(body.jpeg,false,env);
  if(!jpeg)return fail('Foto no válida.');
  await st('INSERT INTO avatars(owner,jpeg,version) VALUES(?,?,?) ON CONFLICT(owner) DO UPDATE SET jpeg=excluded.jpeg,version=excluded.version',owner,jpeg,now).run();
  return json({version:now});
 }
 if(path==='players'&&method==='GET'){
  const id=url.searchParams.get('id'),q=(url.searchParams.get('q')||'').trim().slice(0,32);
  if(!id&&!profile)return fail('Inicia sesión.',401);
  const fields=`SELECT p.public_id AS id,p.name,p.cover,a.version AS avatar,
   EXISTS(SELECT 1 FROM follows WHERE follower=? AND followed=p.owner) AS following
   FROM profiles p LEFT JOIN avatars a ON a.owner=p.owner
   WHERE p.public_id IS NOT NULL AND instr(p.name,'@')=0 AND `;
  if(id)return json(await one(fields+'p.public_id=?',owner||'',id)||null);
  const filter=q?'p.owner<>? AND instr(lower(p.name),lower(?))>0':'p.owner IN (SELECT followed FROM follows WHERE follower=?)';
  const after=cursor?' AND (p.name COLLATE NOCASE,p.public_id)>(?,?)':'';
  const {results}=await st(fields+filter+after+' ORDER BY p.name COLLATE NOCASE,p.public_id LIMIT ?',
   owner,owner,...(q?[q]:[]),...(cursor||[]),size+1).all();
  return page(results,r=>[r.name,r.id]);
 }
 if(path==='visit'||path==='admin/visits'){
  const today=madridDay.format(now);
  const start=new Date(Date.parse(today)-29*86400000).toISOString().slice(0,10);
  if(path==='visit'&&method==='POST'){
   if(typeof body.visit!=='string'||!/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/.test(body.visit))return fail('Visita no válida.');
   // A sign-in upgrades the current anonymous visit without adding a second visit.
   await db.batch([
    st(`INSERT INTO site_visits(day,visit_id,owner) VALUES(?,?,?)
        ON CONFLICT(day,visit_id) DO UPDATE SET owner=excluded.owner
        WHERE site_visits.owner IS NULL AND excluded.owner IS NOT NULL`,today,body.visit,profile?owner:null),
    st('DELETE FROM site_visits WHERE day<?',start)
   ]);
   return json({ok:true});
  }
  if(path==='admin/visits'&&method==='GET'){
   if(!isAdmin)return fail('Solo para administradores.',403);
   let after=[];
   if(cursor){
    try{
     const [visits,name,id]=JSON.parse(cursor[1]);
     if(!Number.isSafeInteger(visits)||typeof name!=='string'||typeof id!=='string')throw Error();
     after=[cursor[0],-visits,name,id];
    }catch{return fail('Cursor no válido.')}
   }
   const {results}=await st(`WITH totals AS (
     SELECT v.day,p.name,p.public_id AS id,(SELECT version FROM avatars WHERE owner=p.owner) AS avatar,COUNT(*) AS visits
     FROM site_visits v LEFT JOIN profiles p ON p.owner=v.owner
     WHERE v.day BETWEEN ? AND ? GROUP BY v.day,p.public_id,p.name)
     SELECT * FROM totals ${cursor?"WHERE (day,-visits,coalesce(name,''),coalesce(id,''))>(?,?,?,?)":''}
     ORDER BY day,visits DESC,coalesce(name,''),coalesce(id,'') LIMIT ?`,start,today,...after,size+1).all();
   return page(results,r=>[r.day,JSON.stringify([r.visits,r.name||'',r.id||''])],rows=>({today,rows}));
  }
  return fail('Método no válido.',405);
 }
 if(path==='admin/banner'){
  if(!isAdmin)return fail('Solo para administradores.',403);
  if(method==='DELETE'){
   await st('DELETE FROM site_banner WHERE id=?',1).run();
   return json({version:null});
  }
  if(method!=='PUT'||typeof body.jpeg!=='string')return fail('Selecciona una imagen.');
  const jpeg=await normalizeJPEG(body.jpeg,true,env);
  if(!jpeg)return fail('La imagen no es un JPEG válido.');
  await st('INSERT INTO site_banner(id,jpeg,version) VALUES(1,?,?) ON CONFLICT(id) DO UPDATE SET jpeg=excluded.jpeg,version=excluded.version',jpeg,now).run();
  return json({version:now});
 }
 if(path==='admin/tournaments'){
  if(!isAdmin)return fail('Solo para administradores.',403);
  const text=value=>typeof value==='string'&&value.trim().length<=120&&!/[\x00-\x1f]/.test(value)?value.trim():'';
  function eventArt({cover='',coverPrint}){
   if(typeof cover!=='string'||cover.length>200||/[\x00-\x1f]/.test(cover))return;
   if(coverPrint!=null&&!cover.trim())return;
   try{return {cover:cover.trim(),print:coverPrint==null?null:JSON.stringify(cleanPrinting(coverPrint))}}
   catch{return}
  }
  const validFormat=format=>['Modern','Modern15','Legacy','Pauper','Premodern','Pioneer','Standard'].includes(format);
  async function profileList(id,format){
   if(typeof id!=='string'||!id||id.length>100)return;
   const source=id.startsWith('draft-')?
    await one('SELECT payload FROM private_drafts WHERE id=? AND owner=?',id,owner):
    await one(`SELECT payload FROM guides WHERE id=? AND (owner=? OR EXISTS(
     SELECT 1 FROM guide_members WHERE guide=guides.id AND recipient=? AND accepted=1))`,id,owner,owner);
   if(!source)return;
   const guide=JSON.parse(source.payload);
   if(guide.format===format)return JSON.stringify(guide.deck);
  }
  const deckInfo=({linked,has_list,coverPrint,...row})=>({...row,coverPrint:JSON.parse(coverPrint),
    ...(has_list||linked?{hasList:true}:{}),...(linked?{sourceId:linked}:{})});
  if(url.searchParams.get('decks')==='1'){
   if(method==='GET'){
    const {results}=await st(`SELECT id,name,format,cover,cover_print AS coverPrint,source_id AS linked,card_list IS NOT NULL AS has_list FROM tournament_decks
     WHERE owner=? AND id<? ORDER BY id DESC LIMIT ?`,owner,cursor?.[0]??Number.MAX_SAFE_INTEGER,size+1).all();
    return page(results,row=>[row.id,''],rows=>rows.map(deckInfo));
   }
   if(!['POST','PUT','DELETE'].includes(method))return fail('Método no permitido.',405);
   const name=text(body.name).replace(/\s+/g,' ');
   if(!name)return fail('Escribe un nombre de hasta 120 caracteres.');
   if(method!=='DELETE'&&!validFormat(body.format))return fail('Selecciona el formato del mazo.');
   const art=eventArt(body);
   if(!art)return fail('Miniatura no válida.');
   let list=null,link=null;
   const replaceList='sourceId' in body||'cardList' in body;
   if(method!=='DELETE'&&replaceList){
    if('sourceId' in body){
     if('cardList' in body)return fail('Elige una sola lista.');
     link=body.sourceId;
     if(!await profileList(link,body.format))return fail('Elige una lista de tu perfil del mismo formato.');
    }else if(body.cardList!==null){
     const checked=cleanGuide({name:'Lista',format:body.format,deck:body.cardList},true);
     if(!checked)return fail('Revisa las cartas y las cantidades de la lista.');
     list=JSON.stringify(checked.deck);
    }
   }
   if(method==='PUT'||method==='DELETE'){
    const original=text(body.original);
    const key=value=>value.trim().replace(/\s+/g,' ').normalize('NFC').toLowerCase();
    const previous=key(original),next=key(name);
    if(!original||body.id!=null&&(!Number.isSafeInteger(body.id)||body.id<1))return fail('Mazo no válido.');
    const stale=()=>fail('El mazo ha cambiado. Recarga la página.',409);
    const current=await one('SELECT id,cover,cover_print,format,source_id,card_list FROM tournament_decks WHERE owner=? AND name_key=?',owner,previous);
    if((current?.id??null)!==(body.id??null))return stale();
    // Older tournaments store only a display name. Match the same variants as Stats.
    const {results}=await st('SELECT DISTINCT deck FROM tournaments WHERE owner=? AND deck_removed=0',owner).all();
    const aliases=results.filter(r=>key(r.deck)===previous).map(r=>r.deck);
    if(!current&&!aliases.length)return stale();
    if(method==='DELETE'){
     if(next!==previous)return fail('Confirma el nombre del mazo.');
     // Keep tournament snapshots, but never import them back into the picker.
     const ops=[];
     if(current)ops.push(st('DELETE FROM tournament_decks WHERE owner=? AND id=? AND name_key=?',owner,current.id,previous));
     ops.push(st(`UPDATE tournaments SET deck_removed=1,revision=revision+1
      WHERE owner=? AND deck_removed=0 AND deck IN (SELECT value FROM json_each(?))
      AND ${current?'changes()=1':'NOT EXISTS(SELECT 1 FROM tournament_decks WHERE owner=? AND name_key=?)'}`,
      owner,JSON.stringify(aliases),...(current?[]:[owner,previous])));
     const [removed]=await db.batch(ops);
     return (removed.meta?.changes??removed.changes)?json({ok:true}):stale();
    }
    if(next!==previous&&results.some(r=>key(r.deck)===next))return fail('Ya tienes un mazo con ese nombre.',409);
    if(current&&!replaceList){
     list=current.card_list;
     if(current.source_id&&current.format!==body.format)return fail('Quita la lista vinculada para cambiar el formato.');
     link=current.source_id;
    }
    const save=current?
     st(`UPDATE OR IGNORE tournament_decks SET name=?,name_key=?,format=?,cover=?,cover_print=?,source_id=?,card_list=?
         WHERE owner=? AND id=? AND name_key=? AND cover=? AND cover_print IS ?`,
         name,next,body.format,art.cover,art.print,link,list,owner,current.id,previous,current.cover,current.cover_print):
     st(`INSERT OR IGNORE INTO tournament_decks(owner,name,name_key,format,cover,cover_print,source_id,card_list)
         SELECT ?,?,?,?,?,?,?,? WHERE NOT EXISTS(SELECT 1 FROM tournament_decks WHERE owner=? AND name_key=?)`,
         owner,name,next,body.format,art.cover,art.print,link,list,owner,previous);
    // Keep individual tournament artwork overrides and all rounds intact.
    const source=current||await one(`SELECT cover,cover_print FROM tournaments WHERE owner=? AND deck_removed=0 AND deck IN
     (SELECT value FROM json_each(?)) ORDER BY id DESC LIMIT 1`,owner,JSON.stringify(aliases));
    if(!source)return stale();
    const [write]=await db.batch([save,st(`UPDATE tournaments SET deck=?,revision=revision+1,
     cover=CASE WHEN cover=? AND cover_print IS ? THEN ? ELSE cover END,
     cover_print=CASE WHEN cover=? AND cover_print IS ? THEN ? ELSE cover_print END
     WHERE changes()=1 AND owner=? AND deck_removed=0 AND deck IN (SELECT value FROM json_each(?))`,
     name,source.cover,source.cover_print,art.cover,source.cover,source.cover_print,art.print,owner,JSON.stringify(aliases))]);
    if(!(write.meta?.changes??write.changes))return fail('Nombre ocupado o mazo modificado. Revisa los datos.',409);
    const updated=await one('SELECT id,name,format,cover,cover_print AS coverPrint,source_id AS linked,card_list IS NOT NULL AS has_list FROM tournament_decks WHERE owner=? AND name_key=?',owner,next);
    return updated?json(deckInfo(updated)):stale();
   }
   const saved=await one(`INSERT INTO tournament_decks(owner,name,name_key,format,cover,cover_print,source_id,card_list) VALUES(?,?,?,?,?,?,?,?)
    ON CONFLICT(owner,name_key) DO NOTHING RETURNING id,name,format,cover,cover_print AS coverPrint,source_id AS linked,card_list IS NOT NULL AS has_list`,
    owner,name,name.normalize('NFC').toLowerCase(),body.format,art.cover,art.print,link,list);
   return saved?json(deckInfo(saved),201):fail('Ya tienes un mazo con ese nombre.',409);
  }
  const fields='id,name,event_date AS date,rounds,deck,place,format,cover,cover_print AS coverPrint,results,revision,deck_removed,card_list IS NOT NULL AS has_list';
  function summary({results,deck_removed,has_list,card_list,...event},detail=url.searchParams.get('rounds')==='1'){
   const rounds=JSON.parse(results);
   const record={wins:0,losses:0,draws:0};
   for(const {score} of rounds.filter(Boolean)){
    const [ours,theirs]=score.split('-').map(Number);
    record[ours>theirs?'wins':ours<theirs?'losses':'draws']++;
   }
   return {...event,...(has_list?{hasList:true}:{}),...(card_list?{cardList:JSON.parse(card_list)}:{}),...(deck_removed?{removed:true}:{}),coverPrint:JSON.parse(event.coverPrint),played:record.wins+record.losses+record.draws,record,...(detail?{results:rounds}:{})};
  }
  if(method==='GET'){
   if(url.searchParams.has('id')){
    const id=Number(url.searchParams.get('id'));
    if(!Number.isSafeInteger(id)||id<1)return fail('Torneo no válido.');
    const event=await one(`SELECT ${fields},card_list FROM tournaments WHERE owner=? AND id=?`,owner,id);
    if(!event)return fail('Torneo no encontrado.',404);
    return json(summary(event,true));
   }
   const {results}=await st(`SELECT ${fields} FROM tournaments
    WHERE owner=? AND id<? ORDER BY id DESC LIMIT ?`,owner,cursor?.[0]??Number.MAX_SAFE_INTEGER,size+1).all();
   return page(results,row=>[row.id,''],rows=>rows.map(row=>summary(row)));
  }
  const {id,revision,round,score,date,rounds}=body;
  const key=value=>value.trim().replace(/\s+/g,' ').normalize('NFC').toLowerCase();
  // Preserve a legacy deck before its last tournament can disappear or change decks.
  async function preserveDeck(row){
   if(!row?.deck||row.deck_removed)return;
   const saved=await one(`INSERT INTO tournament_decks(owner,name,name_key,cover,cover_print)
    SELECT owner,deck,?,cover,cover_print FROM tournaments
    WHERE owner=? AND id=? AND revision=? AND deck_removed=0
    ON CONFLICT(owner,name_key) DO NOTHING RETURNING id`,key(row.deck),owner,id,revision);
   return saved?.id;
  }
  const conflict=()=>fail('El torneo ha cambiado. Recarga la página para ver la última versión.',409);
  if(method!=='POST'){
   if(!Number.isSafeInteger(id)||id<1||!Number.isSafeInteger(revision)||revision<0)return fail('Torneo no válido.');
   if(method==='DELETE'){
    const previous=await one('SELECT deck,deck_removed FROM tournaments WHERE owner=? AND id=? AND revision=? AND name=?',owner,id,revision,text(body.confirmName));
    if(!previous)return conflict();
    const savedDeckId=await preserveDeck(previous);
    const deleted=await one('DELETE FROM tournaments WHERE owner=? AND id=? AND revision=? AND name=? RETURNING id',owner,id,revision,text(body.confirmName));
    return deleted?json({ok:true,savedDeckId}):conflict();
   }
   if(method!=='PUT')return fail('Método no permitido.',405);
   const validScore=value=>['2-0','2-1','1-0','1-1','0-0','0-1','0-2','1-2'].includes(value);
   if(body.edits!==undefined){
    const edits=body.edits;
    if(round!==undefined||!Array.isArray(edits)||!edits.length||edits.length>99)return fail('Revisa las rondas.');
    const current=await one('SELECT results,rounds FROM tournaments WHERE owner=? AND id=? AND revision=?',owner,id,revision);
    if(!current)return conflict();
    const results=JSON.parse(current.results),seen=new Set();
    for(const edit of edits){
     const n=edit?.round,opponent=text(edit?.opponent);
     if(!Number.isInteger(n)||n<1||n>current.rounds||seen.has(n)||!validScore(edit.score)||!opponent)
      return fail('Comprueba la ronda, el resultado y el mazo rival.');
     seen.add(n);
     // Keep the actual round number. Gaps serialize as null and never count as draws.
     results[n-1]={score:edit.score,opponent};
    }
    const saved=await one(`UPDATE tournaments SET results=?,revision=revision+1
     WHERE owner=? AND id=? AND revision=? RETURNING ${fields}`,JSON.stringify(results),owner,id,revision);
    return saved?json(summary(saved,true)):conflict();
   }
   if(round!==undefined){
    const opponent=text(body.opponent);
    if(!opponent||!validScore(score)||
       !Number.isInteger(round)||round<1||round>99)return fail('Comprueba la ronda, el resultado y el mazo rival.');
    const saved=await one(`UPDATE tournaments SET results=json_set(results,?,json_object('score',?,'opponent',?)),revision=revision+1
     WHERE owner=? AND id=? AND revision=? AND rounds>=? AND json_array_length(results)>=? RETURNING ${fields}`,
     '$['+(round-1)+']',score,opponent,owner,id,revision,round,round-1);
    return saved?json(summary(saved)):conflict();
   }
  }
  const name=text(body.name),deck=text(body.deck),place=text(body.place);
  const {format}=body,art=eventArt(body);
  if(!art)return fail('Miniatura no válida.');
  if(!validFormat(format))return fail('Selecciona el formato del torneo.');
  if(body.place!==undefined&&(typeof body.place!=='string'||body.place.trim()!==place))return fail('El lugar admite hasta 120 caracteres.');
  if(!name||!deck)return fail('Escribe el nombre del torneo y tu mazo, hasta 120 caracteres cada uno.');
  if(typeof date!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(date)||date.startsWith('0000')||
     !Number.isFinite(Date.parse(date))||new Date(date).toISOString().slice(0,10)!==date)return fail('Elige una fecha válida.');
  if(!Number.isInteger(rounds)||rounds<1||rounds>99)return fail('Introduce entre 1 y 99 rondas.');
  // Tournament forms select a deck. Only the deck library can change artwork.
  const previous=method==='PUT'?await one('SELECT deck,format,cover,cover_print,deck_removed,card_list FROM tournaments WHERE owner=? AND id=? AND revision=?',owner,id,revision):null;
  if(method==='PUT'&&!previous)return conflict();
  const sameDeck=previous&&key(previous.deck)===key(deck);
  const savedDeck=await one('SELECT format,cover,cover_print,source_id,card_list FROM tournament_decks WHERE owner=? AND name_key=?',owner,key(deck));
  // Editing other fields must not invalidate historical tournament formats.
  if(savedDeck?.format&&savedDeck.format!==format&&!(sameDeck&&previous.format===format))
   return fail('El mazo no corresponde al formato del torneo.');
  const source=sameDeck?previous:savedDeck||
   await one('SELECT cover,cover_print FROM tournaments WHERE owner=? AND deck=? ORDER BY id DESC LIMIT 1',owner,deck);
  // A tournament keeps the list played, even after edits to its source.
  let snapshot=source?.card_list??null;
  if(!sameDeck&&savedDeck?.source_id){
   snapshot=await profileList(savedDeck.source_id,format);
   if(!snapshot)return fail('La lista vinculada ya no está disponible en este formato. Actualiza el mazo en Editar mazos.');
  }
  const cover=source?.cover||'',print=source?.cover_print??null;
  if(('cover' in body&&art.cover!==cover)||('coverPrint' in body&&art.print!==print))
   return fail('Cambia la miniatura desde Editar mazos.');
  if(method==='PUT'){
   const savedDeckId=key(previous.deck)!==key(deck)?await preserveDeck(previous):undefined;
   const saved=await one(`UPDATE tournaments SET name=?,event_date=?,rounds=?,deck=?,place=?,format=?,cover=?,cover_print=?,card_list=?,deck_removed=?,revision=revision+1
    WHERE owner=? AND id=? AND revision=? AND json_array_length(results)<=? RETURNING ${fields}`,
    name,date,rounds,deck,place,format,cover.trim(),print,snapshot,source===previous?previous.deck_removed:0,owner,id,revision,rounds);
   return saved?json({...summary(saved),savedDeckId}):conflict();
  }
  const saved=await one(`INSERT INTO tournaments(owner,name,event_date,rounds,deck,place,format,cover,cover_print,card_list) VALUES(?,?,?,?,?,?,?,?,?,?)
   RETURNING ${fields}`,owner,name,date,rounds,deck,place,format,cover.trim(),print,snapshot);
  return json(summary(saved),201);
 }
 if(path==='admin/online'&&method==='GET'){
  if(!isAdmin)return fail('Solo para administradores.',403);
  const cutoff=admin=>now-Math.min(300000,idleMs(env,admin));
  const {results}=await st(`SELECT p.public_id AS id,p.active_minutes AS minutes FROM profiles p
   WHERE p.public_id>? AND EXISTS(SELECT 1 FROM sessions s WHERE s.owner=p.owner
    AND s.expires>? AND s.last_activity>CASE WHEN p.owner=? THEN ? ELSE ? END)
   ORDER BY p.public_id LIMIT ?`,cursor?.[0]??'',now,owner,cutoff(true),cutoff(false),size+1).all();
  return page(results,r=>[r.id,'']);
 }
 if(path==='admin/users'||path==='admin/guides'){
  if(!isAdmin)return fail('Solo para administradores.',403);
  if(path==='admin/users'&&method==='GET'){
   const {results}=await st(`SELECT p.public_id AS id,p.name,p.active_minutes AS minutes,p.owner=? AS self,(SELECT version FROM avatars WHERE owner=p.owner) AS avatar,
    g.id AS guideId,json_extract(g.payload,'$.name') AS title,json_extract(g.payload,'$.format') AS format
    FROM profiles p LEFT JOIN guides g ON g.owner=p.owner
    ${cursor?"WHERE (p.public_id,coalesce(g.id,''))>(?,?)":''}
    ORDER BY p.public_id,coalesce(g.id,'') LIMIT ?`,owner,...(cursor||[]),size+1).all();
   return page(results,r=>[r.id,r.guideId||''],rows=>{
   const users=new Map();
   for(const {id,name,self,avatar,minutes,guideId,title,format} of rows){
    if(!users.has(id))users.set(id,{id,name,self:!!self,avatar,minutes,guides:[]});
    if(guideId)users.get(id).guides.push({id:guideId,name:title,format});
   }
   return [...users.values()];
   });
  }
  if(method!=='DELETE'||typeof body.userId!=='string')return fail('Solicitud no válida.');
  const target=await one('SELECT owner,name FROM profiles WHERE public_id=?',body.userId);
  if(!target)return fail('El usuario ya no existe.',404);
  if(path==='admin/guides'){
   if(typeof body.guideId!=='string')return fail('Elige un Sideboard.');
   if(typeof body.confirmName!=='string'||!body.confirmName.trim())return fail('Escribe el nombre del Sideboard para confirmar.');
   const deleted=await one(`DELETE FROM guides WHERE owner=? AND id=? AND json_extract(payload,'$.name')=? RETURNING id`,target.owner,body.guideId,body.confirmName);
   if(deleted)return json({ok:true});
   const exists=await one('SELECT 1 FROM guides WHERE owner=? AND id=?',target.owner,body.guideId);
   return exists?fail('El nombre del Sideboard no coincide.'):fail('El Sideboard no pertenece a esta cuenta o ya no existe.',404);
  }
  if(target.owner===owner)return fail('No puedes borrar la cuenta de administrador.',403);
  if(body.confirmName!==target.name)return fail('El nombre de usuario no coincide.');
  const user=target.owner;
  await db.batch([
   st('DELETE FROM avatars WHERE owner=?',user),
   st('DELETE FROM sessions WHERE owner=?',user),
   st('DELETE FROM votes WHERE voter=?',user),
   st('DELETE FROM ratings WHERE voter=?',user),
   st('DELETE FROM follows WHERE follower=? OR followed=?',user,user),
   st('DELETE FROM private_drafts WHERE owner=?',user),
   st('DELETE FROM guides WHERE owner=?',user),
   st('DELETE FROM accounts WHERE owner=?',user),
   st('UPDATE site_visits SET owner=NULL WHERE owner=?',user),
   st('UPDATE feedback SET owner=NULL WHERE owner=?',user),
   st('DELETE FROM profiles WHERE owner=?',user)
  ]);
  return json({ok:true});
 }
 if(path==='profile'&&method==='GET'){
  const info=profile&&await one(`SELECT p.created,p.cover,p.public_id AS id,
    p.decklist_firstname AS firstname,p.decklist_lastname AS lastname,(SELECT version FROM avatars WHERE owner=p.owner) AS avatar,
    CASE WHEN a.email LIKE 'no-email:%' THEN NULL ELSE a.email END AS email
    FROM profiles p LEFT JOIN accounts a ON p.owner=a.owner WHERE p.owner=?`,owner);
  if(isAdmin){
   info.admin=await one('SELECT (SELECT COUNT(*) FROM profiles) AS users, (SELECT COUNT(*) FROM guides) AS guides');
  }
  const banner=await one('SELECT version FROM site_banner WHERE id=?',1);
  return json({name:profile?.name||null,platform:!!native&&!session,bannerVersion:banner?.version||null,...info});
 }
 if(path==='profile/decklist'&&method==='POST'){
  if(!profile)return fail('Inicia sesión para guardar tus datos.',401);
  const names=[body.firstname,body.lastname];
  if(names.some(v=>typeof v!=='string'||v.length>100||/[\u0000-\u001f\u007f]/.test(v)))return fail('Usa un máximo de 100 caracteres por campo.');
  const [firstname,lastname]=names.map(v=>v.trim()||null);
  await st('UPDATE profiles SET decklist_firstname=?,decklist_lastname=? WHERE owner=?',firstname,lastname,owner).run();
  return json({firstname,lastname});
 }
 if(path==='profile/password'&&method==='POST'){
  if(!session)return fail('Inicia sesión con tu usuario y contraseña.',401);
  const {currentPassword,newPassword,confirmation}=body;
  if(typeof currentPassword!=='string'||!currentPassword||currentPassword.length>256)return fail('Introduce tu contraseña actual.');
  if(typeof newPassword!=='string'||newPassword.length<12||newPassword.length>256||newPassword===currentPassword)return fail('Elige una contraseña distinta de 12 a 256 caracteres.');
  if(newPassword!==confirmation)return fail('Las contraseñas nuevas no coinciden.');
  const bucket=await digest('password-change|'+owner+'|'+Math.floor(now/600000));
  const rate=await one('INSERT INTO throttles VALUES(?,1,?) ON CONFLICT(bucket) DO UPDATE SET hits=hits+1 RETURNING hits',bucket,now+600000);
  if(rate.hits>10)return fail('Demasiados intentos. Espera diez minutos.',429);
  const a=await one('SELECT salt,verifier,verifier_version FROM accounts WHERE owner=?',owner);
  if(!await verifyPassword(a,currentPassword))return fail('La contraseña actual es incorrecta.',403);
  if(isAdmin&&await digest(newPassword)===env.ADMIN_INITIAL_DIGEST)return fail('Elige otra contraseña.');
  const result=await newVerifier(newPassword);
  if(result instanceof Response)return result;
  return sessions.issue(owner,{ok:true},result.verifier,replacePassword(owner,a,result));
 }
 if(path==='logout'&&method==='POST'){
  if(key)await sessions.remove().run();
  if(pages)return json({platform:false});
  return json({platform:!!native},200,{'Set-Cookie':cookie('',0)});
 }
 if((path==='register'||path==='login')&&method==='POST'){
  const login=String(path==='register'?body.name||'':body.login||'').trim().toLowerCase(),password=body.password;
  if(!login||login.length>254||typeof password!=='string'||password.length>256)return fail('Revisa tus datos.');
  const ip=client;
  const bucket=await digest(ip+'|'+Math.floor(now/600000));
  const rate=await one('INSERT INTO throttles VALUES(?,1,?) ON CONFLICT(bucket) DO UPDATE SET hits=hits+1 RETURNING hits',bucket,now+600000);
  if(rate.hits>25)return fail('Demasiados intentos. Espera diez minutos.',429);
  let id,name,expected,activation=false,operations=[];
  if(path==='register'){
   name=String(body.name||'').trim();
   if(!usernameOK(name)||password.length<12)return fail('Usa un nombre de 2 a 32 caracteres y una contraseña de al menos 12 caracteres.');
   if(body.jpeg!==undefined){
    body.jpeg=await normalizeJPEG(body.jpeg,false,env);
    if(!body.jpeg)return fail('Foto no válida.');
   }
   const result=await newVerifier(password);
   if(result instanceof Response)return result;
   const {salt,verifier:hash}=result;
   expected=hash;
   id='user-'+crypto.randomUUID();
   // Legacy schema requires a unique email column. This internal key is never a login.
   const accountKey='no-email:'+id;
   try{
    const inserts=[st('INSERT INTO accounts(owner,email,handle,salt,verifier,verifier_version) VALUES(?,?,?,?,?,?)',id,accountKey,login,salt,hash,currentVersion),st('INSERT INTO profiles(owner,name,created,public_id) VALUES(?,?,?,lower(hex(randomblob(16))))',id,name,now)];
    inserts.push(st('INSERT INTO avatars(owner,jpeg,version) VALUES(?,?,?)',id,body.jpeg??randomPortrait(),now));
    await db.batch(inserts);
   }catch(e){if(/unique/i.test(e.message))return fail('Ese nombre de usuario ya está registrado.',409);throw e}
  }else{
   const a=login.includes('@')
    ?await one('SELECT * FROM accounts WHERE email=?',login)
    :await one('SELECT * FROM accounts WHERE handle=?',login);
   if(!await verifyPassword(a,password))return fail('Usuario o contraseña incorrectos.',401);
   id=a.owner;
   expected=a.verifier;
   await events.identify(id);
   if(id===env.ADMIN_OWNER&&await digest(password)===env.ADMIN_INITIAL_DIGEST){
    if(!body.newPassword)return json({changeRequired:true},200,{'X-Activation':'required'});
    activation=true;
    const next=body.newPassword;
    if(typeof next!=='string'||next.length<12||next.length>256||next===password)return fail('Elige una contraseña distinta de 12 a 256 caracteres.');
    const result=await newVerifier(next);
    if(result instanceof Response)return result;
    operations=replacePassword(id,a,result);
    expected=result.verifier;
   }else if(a.verifier_version<currentVersion){
    const upgraded=await makeVerifier(password);
    expected=upgraded.verifier;
    operations.push(st('UPDATE accounts SET salt=?,verifier=?,verifier_version=? WHERE owner=? AND salt=? AND verifier=? AND verifier_version=?',
     upgraded.salt,expected,currentVersion,id,a.salt,a.verifier,a.verifier_version));
   }
   name=(await one('SELECT name FROM profiles WHERE owner=?',id)).name;
  }
  operations.push(st('DELETE FROM sessions WHERE token IN (SELECT token FROM sessions WHERE expires<=? LIMIT 50)',now),
   st('DELETE FROM throttles WHERE bucket IN (SELECT bucket FROM throttles WHERE expires<? LIMIT 50)',now));
  const response=await sessions.issue(id,{name},expected,operations);
  if(activation)
   await events.emit('admin/activation',response.ok?'success':'denied','http_'+response.status);
  return response;
 }
 if(path==='profile'&&method==='POST'&&owner){
  if(profile&&Object.hasOwn(body,'name')&&body.name!==profile.name)return fail('El nombre de usuario no se puede cambiar.',403);
  const name=profile?.name||String(body.name||'').trim();
  if(!profile&&!usernameOK(name))return fail('Elige un alias público de 2 a 32 caracteres.');
  const changeCover=Object.hasOwn(body,'cover');
  if(changeCover&&body.cover!==null&&(typeof body.cover!=='string'||!body.cover.trim()||body.cover.length>200))return fail('Carta de cabecera no válida.');
  const cover=body.cover?.trim()||null;
  if(profile){
   if(changeCover)await st('UPDATE profiles SET cover=? WHERE owner=?',cover,owner).run();
  }else{
   if(body.jpeg!==undefined){
    body.jpeg=await normalizeJPEG(body.jpeg,false,env);
    if(!body.jpeg)return fail('Foto no válida.');
   }
   const inserts=[st('INSERT INTO profiles(owner,name,created,cover,public_id) VALUES(?,?,?,?,lower(hex(randomblob(16))))',owner,name,now,cover)];
   inserts.push(st('INSERT INTO avatars(owner,jpeg,version) VALUES(?,?,?)',owner,body.jpeg??randomPortrait(),now));
   await db.batch(inserts);
  }
  return json({name});
 }
 const id=url.searchParams.get('id')||body.id;
 if(path==='coauthors'&&method==='GET'){
  const {results}=await st(`SELECT m.guide,p.public_id AS id,CASE WHEN p.name LIKE '%@%' THEN 'Jugador' ELSE p.name END AS name,a.version AS avatar
    FROM guide_members m JOIN profiles p ON p.owner=m.recipient LEFT JOIN avatars a ON a.owner=p.owner
    WHERE m.accepted=1 ${cursor?'AND (m.guide,p.public_id)>(?,?)':''}
    ORDER BY m.guide,p.public_id LIMIT ?`,...(cursor||[]),size+1).all();
  return page(results,r=>[r.guide,r.id]);
 }
 if(path==='community'&&method==='GET'){
  const detail=url.searchParams.get('id');
  const select=summary?`json_extract(g.payload,'$.name') AS name,json_extract(g.payload,'$.format') AS format,
   json_extract(g.payload,'$.coverPrint') AS coverPrint,json_extract(g.payload,'$.cover') AS cover,json_extract(g.payload,'$.date') AS date,
   json_extract(g.payload,'$.savedAt') AS savedAt,
   json_extract(g.payload,'$.edited') AS edited,
   (SELECT count(*) FROM json_each(g.payload,'$.plans')) AS planCount`:'g.payload';
  const {results}=await st(`SELECT g.id, ${select}, g.created, g.views, p.name AS author,p.public_id AS authorId,p.cover AS authorCover,(SELECT version FROM avatars WHERE owner=p.owner) AS avatar,g.owner=? AS mine,
   EXISTS(SELECT 1 FROM follows WHERE follower=? AND followed=g.owner) AS following,
   EXISTS(SELECT 1 FROM guide_members WHERE guide=g.id AND recipient=? AND accepted=1) AS shared,
   EXISTS(SELECT 1 FROM favorites WHERE owner=? AND guide=g.id) AS favorite,
   (SELECT count(*) FROM favorites WHERE guide=g.id) AS favoriteCount,
   EXISTS(SELECT 1 FROM post_likes WHERE guide=g.id AND owner=?) AS liked,
   (SELECT count(*) FROM post_likes WHERE guide=g.id) AS likeCount,
   (SELECT avg(score) FROM ratings WHERE guide=g.id) AS rating,
   (SELECT count(*) FROM ratings WHERE guide=g.id) AS ratingCount,
   (SELECT score FROM ratings WHERE guide=g.id AND voter=?) AS myRating
   FROM guides g JOIN profiles p ON p.owner=g.owner
   ${detail?'WHERE g.id=?':cursor?'WHERE (g.created,g.id)<(?,?)':''}
   ORDER BY g.created DESC,g.id DESC LIMIT ?`,...Array(6).fill(owner||''),...(detail?[detail]:cursor||[]),size+1).all();
  const guides=results.map(({payload,created,savedAt:stamp,edited:changed,...publicInfo})=>{
   const {name,format,cover,deck,plans,customRivals,rivalOrder,date,savedAt,edited}=summary?
    {...publicInfo,savedAt:stamp,edited:changed==null?null:!!changed}:JSON.parse(payload);
   if(publicInfo.mine||publicInfo.shared){
    // Older lists recorded edits by UTC day only.
    publicInfo.savedAt=savedAt||Math.max(created,Date.parse(date)||0);
    publicInfo.edited=edited??(Date.parse(date)>created?true:null);
   }
   const author=publicInfo.author.includes('@')?'Jugador':publicInfo.author;
   return {...publicInfo,publishedAt:created,author,name,format,cover,deck,plans,customRivals,rivalOrder,date};
  });
  const next=r=>[r.publishedAt,r.id];
  if(!url.searchParams.has('catalog'))return page(guides,next);
  if(cursor)return page(guides,next,rows=>({guides:rows}));
  const stats=await st(`SELECT ids.id,coalesce(v.views,0) AS views,avg(r.score) AS rating,count(r.score) AS ratingCount
   FROM (SELECT id FROM catalog_views UNION SELECT guide FROM ratings WHERE guide NOT LIKE 'u-%') ids
   LEFT JOIN catalog_views v ON v.id=ids.id LEFT JOIN ratings r ON r.guide=ids.id GROUP BY ids.id`).all();
  return page(guides,next,rows=>({guides:rows,stats:stats.results}));
 }
 const catalog=typeof id==='string'&&id!=='mod-d09'&&/^(rakdos|(mod|leg|sta|pau|pio|m15|pre)-d(0[1-9]|10))$/.test(id);
 if(path==='rating'&&(method==='GET'||method==='POST')){
  if(!catalog&&(typeof id!=='string'||!await one('SELECT id FROM guides WHERE id=?',id)))return fail('Sideboard no encontrado.',404);
  if(method==='POST'){
   if(!profile)return fail('Inicia sesión.',401);
   if(!Number.isInteger(body.score)||body.score<1||body.score>5)return fail('Elige de 1 a 5 estrellas.');
   await st('INSERT INTO ratings(guide,voter,score) VALUES(?,?,?) ON CONFLICT(guide,voter) DO UPDATE SET score=excluded.score',id,owner,body.score).run();
  }
  return json(await one(`SELECT avg(score) AS rating,count(*) AS ratingCount,
   max(CASE WHEN voter=? THEN score END) AS myRating FROM ratings WHERE guide=?`,owner||'',id));
 }
 if(path==='view'&&method==='POST'&&typeof id==='string'){
  const viewed=await one(catalog?
   'INSERT INTO catalog_views(id,views) VALUES(?,1) ON CONFLICT(id) DO UPDATE SET views=views+1 RETURNING views':
   'UPDATE guides SET views=views+1 WHERE id=? RETURNING views',id);
  return viewed?json(viewed):fail('Sideboard no encontrado.',404);
 }
 if(!owner)return fail('Inicia sesión.',401);
 if(!profile)return fail('Crea tu perfil.',403);
 const cutoff=now-48*3600000;
 if(path==='shares'&&method==='POST'){
  if(typeof id!=='string'||!id||id.length>128||typeof body.playerId!=='string'||!body.playerId||body.playerId.length>128)
   return fail('Selecciona un side y un jugador.');
  // Resolve both participants and the public side in the same write. Never accept a URL.
  const sent=await one(`INSERT INTO notifications(recipient,actor,guide,shared_side,created)
   SELECT p.owner,f.follower,g.id,?,? FROM follows f
   JOIN profiles p ON p.owner=f.followed LEFT JOIN guides g ON g.id=?
   WHERE f.follower=? AND p.public_id=? AND p.owner<>f.follower AND instr(p.name,'@')=0
   AND (g.id IS NOT NULL OR ?=1) RETURNING id`,id,now,id,owner,body.playerId,Number(catalog));
  return sent?json({ok:true},201):fail('Comprueba que el side sea público y que sigas al destinatario.',404);
 }
 if(path==='members'){
  if(method==='POST'&&['accept','reject'].includes(body.action)){
   if(typeof body.invitation!=='string')return fail('Invitación no válida.');
   const operation=body.action==='accept'?'UPDATE guide_members SET accepted=1':'DELETE FROM guide_members';
   const result=await one(operation+' WHERE recipient=? AND invitation=? AND accepted=0 AND (seen_at IS NULL OR seen_at>?) RETURNING guide',owner,body.invitation,cutoff);
   return result?json(result):fail('Esta invitación ya no está disponible.',409);
  }
  if(typeof id!=='string'||!await one('SELECT id FROM guides WHERE id=? AND owner=?',id,owner))return fail('Solo el creador puede gestionar el acceso.',403);
  if(method==='GET'){
   const {results}=await st(`SELECT p.public_id AS id,p.name,a.version AS avatar,m.accepted,m.invitation
    FROM guide_members m JOIN profiles p ON p.owner=m.recipient LEFT JOIN avatars a ON a.owner=p.owner
    WHERE m.guide=? AND (m.accepted=1 OR m.seen_at IS NULL OR m.seen_at>?)
    ${cursor?'AND m.invitation>?':''} ORDER BY m.invitation LIMIT ?`,id,cutoff,...(cursor?[cursor[1]]:[]),size+1).all();
   return page(results,r=>[0,r.invitation]);
  }
  if(method==='DELETE'&&typeof body.invitation==='string'){
   await st('DELETE FROM guide_members WHERE guide=? AND invitation=? AND EXISTS(SELECT 1 FROM guides WHERE id=? AND owner=?)',id,body.invitation,id,owner).run();
   return json({ok:true});
  }
  if(method==='POST'&&typeof body.playerId==='string'){
   const member=await one(`INSERT INTO guide_members(invitation,guide,recipient,created)
    SELECT 'invite-'||lower(hex(randomblob(16))),g.id,p.owner,? FROM guides g
    JOIN follows f ON f.follower=g.owner JOIN profiles p ON p.owner=f.followed
    WHERE g.id=? AND g.owner=? AND p.public_id=? AND g.owner<>p.owner
    ON CONFLICT(guide,recipient) DO UPDATE SET invitation=excluded.invitation,created=excluded.created,seen_at=NULL
    WHERE accepted=0 AND seen_at<=? RETURNING invitation`,now,id,owner,body.playerId,cutoff);
   return member?json(member,201):fail('Sigue a este jugador y comprueba que no esté invitado.',409);
  }
  return fail('Solicitud no válida.');
 }
 if(path==='notifications'&&method==='GET'){
  if(cursor&&!/^(welcome|(?:invite|reply)-[a-f0-9]{32}|[0-9]{1,15})$/.test(cursor[1]))return fail('Cursor no válido.');

  if(url.searchParams.has('count'))return json(await one(`SELECT (SELECT count(*) FROM notifications WHERE recipient=? AND unread=1 AND (seen_at IS NULL OR seen_at>?))
    + (SELECT count(*) FROM portrait_notices WHERE owner=? AND unread=1 AND (seen_at IS NULL OR seen_at>?))
    + (SELECT count(*) FROM welcome_notices WHERE owner=? AND (seen_at IS NULL OR seen_at>?))
    + (SELECT count(*) FROM guide_members WHERE recipient=? AND accepted=0 AND (seen_at IS NULL OR seen_at>?))
    + (SELECT count(*) FROM feedback_replies WHERE recipient=? AND dismissed=0 AND (from_user=0 OR ?=1) AND (seen_at IS NULL OR seen_at>?)) AS unread`,owner,cutoff,owner,cutoff,owner,cutoff,owner,cutoff,owner,Number(isAdmin),cutoff));
  if(!cursor)await db.batch([
   st('DELETE FROM notifications WHERE id IN (SELECT id FROM notifications WHERE recipient=? AND (seen_at<=? OR unread=0) LIMIT 80)',owner,cutoff),
   st('DELETE FROM portrait_notices WHERE owner=? AND (seen_at<=? OR unread=0)',owner,cutoff),
   st('DELETE FROM welcome_notices WHERE owner=? AND seen_at<=?',owner,cutoff)
  ]);
  const {results}=await st(`SELECT * FROM (SELECT n.id AS id,n.created AS created,n.unread,n.guide,n.score,json_extract(g.payload,'$.name') AS title,
    CASE WHEN n.guide IS NULL OR n.suggestion IS NOT NULL OR n.shared_side IS NOT NULL THEN p.public_id END AS playerId,
    CASE WHEN n.guide IS NULL OR n.suggestion IS NOT NULL OR n.shared_side IS NOT NULL THEN CASE WHEN p.name LIKE '%@%' THEN 'Jugador' ELSE p.name END END AS name,
    CASE WHEN n.guide IS NULL OR n.suggestion IS NOT NULL OR n.shared_side IS NOT NULL THEN a.version END AS avatar,0 AS portrait,n.seen_at AS seenAt,n.suggestion AS suggestion,NULL AS reply,n.shared_side AS sharedSide
    FROM notifications n JOIN profiles p ON p.owner=n.actor
    LEFT JOIN avatars a ON a.owner=n.actor LEFT JOIN guides g ON n.guide=g.id
    WHERE n.recipient=?
    UNION ALL SELECT 0,created,unread,NULL,NULL,NULL,NULL,NULL,NULL,1,seen_at,NULL,NULL,NULL
    FROM portrait_notices WHERE owner=?
    UNION ALL SELECT 'welcome',created,1,NULL,NULL,NULL,NULL,NULL,NULL,0,seen_at,NULL,NULL,NULL
    FROM welcome_notices WHERE owner=?
    UNION ALL SELECT m.invitation,m.created,1,m.guide,NULL,json_extract(g.payload,'$.name'),p.public_id,
     CASE WHEN p.name LIKE '%@%' THEN 'Jugador' ELSE p.name END,a.version,0,m.seen_at,NULL,NULL,NULL
     FROM guide_members m JOIN guides g ON g.id=m.guide JOIN profiles p ON p.owner=g.owner
     LEFT JOIN avatars a ON a.owner=p.owner WHERE m.recipient=? AND m.accepted=0
    UNION ALL SELECT r.id,r.created,1,NULL,NULL,substr(f.message,1,120),NULL,NULL,NULL,0,r.seen_at,NULL,
     json_object('reply',r.message,'entry',r.entry,'fromUser',r.from_user),NULL
     FROM feedback_replies r JOIN feedback f ON f.id=r.entry WHERE r.recipient=? AND r.dismissed=0
     AND ((r.from_user=0 AND f.owner=r.recipient) OR (r.from_user=1 AND ?=1)))
    WHERE unread=1 AND (seenAt IS NULL OR seenAt>?)
    ${cursor?'AND (created,id)<(?,?)':''} ORDER BY created DESC,id DESC LIMIT ?`,
    owner,owner,owner,owner,owner,Number(isAdmin),cutoff,...(cursor?[cursor[0],/^\d+$/.test(cursor[1])?Number(cursor[1]):cursor[1]]:[]),size+1).all();
  return page(results,r=>[r.created,String(r.id)],rows=>rows.map(({seenAt,...item})=>({...item,...(item.reply?JSON.parse(item.reply):{}),expiresIn:seenAt==null?null:seenAt-cutoff})));
 }
 if(path==='notifications'&&method==='POST'){
  if(body.seen===true){
   const update=' SET seen_at=COALESCE(seen_at,?) WHERE ';
   let row;
   if(body.id==='welcome')row=await one('UPDATE welcome_notices'+update+'owner=? RETURNING seen_at',now,owner);
   else if(typeof body.id==='string'&&body.id.startsWith('invite-'))row=await one('UPDATE guide_members'+update+'recipient=? AND invitation=? AND accepted=0 RETURNING seen_at',now,owner,body.id);
   else if(typeof body.id==='string'&&/^reply-[a-f0-9]{32}$/.test(body.id))row=await one('UPDATE feedback_replies'+update+'recipient=? AND id=? AND (from_user=0 OR ?=1) RETURNING seen_at',now,owner,body.id,Number(isAdmin));
   else if(body.id===0)row=await one('UPDATE portrait_notices'+update+'owner=? RETURNING seen_at',now,owner);
   else if(Number.isSafeInteger(body.id)&&body.id>0)row=await one('UPDATE notifications'+update+'recipient=? AND id=? RETURNING seen_at',now,owner,body.id);
   else return fail('Aviso no válido.');
   return json({expiresIn:row?Math.max(0,row.seen_at+48*60*60*1000-now):0});
  }
  if(body.id==='welcome')await st('DELETE FROM welcome_notices WHERE owner=?',owner).run();
  else if(typeof body.id==='string'&&/^reply-[a-f0-9]{32}$/.test(body.id))await st('UPDATE feedback_replies SET dismissed=1 WHERE recipient=? AND id=? AND (from_user=0 OR ?=1)',owner,body.id,Number(isAdmin)).run();
  else if(!Number.isSafeInteger(body.id)||body.id<0)return fail('Aviso no válido.');
  else if(body.id===0)await st('DELETE FROM portrait_notices WHERE owner=?',owner).run();
  else await st('DELETE FROM notifications WHERE recipient=? AND id=?',owner,body.id).run();
  return json({ok:true});
 }
 if(path==='like'&&method==='POST'){
  if(typeof id!=='string'||typeof body.liked!=='boolean')return fail('Solicitud no válida.');
  if(body.liked){
   await st('INSERT OR IGNORE INTO post_likes(guide,owner) SELECT id,? FROM guides WHERE id=?',owner,id).run();
  }else await st('DELETE FROM post_likes WHERE guide=? AND owner=?',id,owner).run();
  const result=await one(`SELECT count(l.owner) AS likeCount,coalesce(max(l.owner=?),0) AS liked
   FROM guides g LEFT JOIN post_likes l ON l.guide=g.id WHERE g.id=? GROUP BY g.id`,owner,id);
  return result?json({...result,liked:!!result.liked}):fail('Sideboard no encontrado.',404);
 }
 if(path==='favorite'&&method==='POST'){
  if(typeof id!=='string'||typeof body.favorite!=='boolean')return fail('Solicitud no válida.');
  const guide=await one('SELECT owner FROM guides WHERE id=?',id);
  if(!guide)return fail('Sideboard no encontrado.',404);
  if(guide.owner===owner)return fail('Solo puedes guardar Sideboards de otros jugadores.');
  await st(body.favorite?'INSERT OR IGNORE INTO favorites(owner,guide) VALUES(?,?)':
   'DELETE FROM favorites WHERE owner=? AND guide=?',owner,id).run();
  const {favoriteCount}=await one('SELECT count(*) AS favoriteCount FROM favorites WHERE guide=?',id);
  return json({favorite:body.favorite,favoriteCount});
 }
 if(path==='follow'&&method==='POST'){
  if(typeof (body.playerId??id)!=='string'||typeof body.follow!=='boolean')return fail('Solicitud no válida.');
  const target=body.playerId?await one('SELECT owner FROM profiles WHERE public_id=?',body.playerId):await one('SELECT owner FROM guides WHERE id=?',id);
  if(!target)return fail('Sideboard no encontrado.',404);
  if(target.owner===owner)return fail('No puedes seguirte a ti mismo.');
  await st(body.follow?'INSERT OR IGNORE INTO follows(follower,followed) VALUES(?,?)':
   'DELETE FROM follows WHERE follower=? AND followed=?',owner,target.owner).run();
  // Older clients consume ids. Current clients match the public author id locally.
  const {results}=await st('SELECT id FROM guides WHERE owner=? ORDER BY created DESC,id DESC LIMIT 80',target.owner).all();
  return json({following:body.follow,ids:results.map(g=>g.id)});
 }
 if(path==='drafts'){
  const listLimit=5,planLimit=2;
  // Simply selecting Play/Draw creates an empty pair of slots, not a plan.
  const planCount=plans=>Object.values(plans).filter(p=>p.in||p.play||p.draw||p.note).length;
  const stale=()=>fail('El borrador ha cambiado o ya no está disponible. Vuelve a Mis sideboards.',409);
  if(method==='GET'){
   if(id){
    const row=await one('SELECT payload,updated FROM private_drafts WHERE owner=? AND id=?',owner,id);
    return row?json({...JSON.parse(row.payload),id,updated:row.updated}):fail('Borrador no encontrado.',404);
   }
   const rows=await st('SELECT id,updated,payload FROM private_drafts WHERE owner=? ORDER BY updated DESC,id LIMIT ?',owner,listLimit+planLimit).all();
   return json(rows.results.map(({id,updated,payload})=>{
    const draft=JSON.parse(payload),{main,sideboard}=draft.deck;
    const cover=draft.cover||main[0]?.name||sideboard[0]?.name;
    const coverPrint=[...main,...sideboard].find(c=>c.name===cover&&c.printing)?.printing.id;
    return {id,updated,name:draft.name,format:draft.format,cover,coverPrint,planCount:planCount(draft.plans)};
   }));
  }
  if(method!=='POST'&&(typeof id!=='string'||!Number.isSafeInteger(body.updated)))return fail('Versión no válida.');
  if(method==='DELETE'){
   return await one('DELETE FROM private_drafts WHERE owner=? AND id=? AND updated=? RETURNING id',owner,id,body.updated)?json({ok:true}):stale();
  }
  if(method==='POST'||method==='PUT'){
   const data=cleanGuide(body,true),invites=body.invites??[];
   if(!data||!validInvites(invites))return fail('Revisa el nombre, formato y cartas del borrador.');
   const payload=JSON.stringify({...data,invites,inPlans:body.inPlans===true});
   const planned=planCount(data.plans)>0,limit=planned?planLimit:listLimit;
   const editing=method==='PUT',draftId=editing?id:'draft-'+crypto.randomUUID();
   // Check the destination quota inside the write. Exclude the current draft on edits.
   const room=`(SELECT COUNT(*) FROM private_drafts AS d WHERE d.owner=? AND d.id<>?
    AND EXISTS(SELECT 1 FROM json_each(d.payload,'$.plans') AS p
      WHERE json_type(p.value,'$.in')='array' OR json_type(p.value,'$.play')='object'
      OR json_type(p.value,'$.draw')='object' OR json_extract(p.value,'$.note') IS NOT NULL)=?)<?`;
   const quota=[owner,draftId,Number(planned),limit];
   const saved=editing?
    await one(`UPDATE private_drafts SET payload=?,updated=? WHERE owner=? AND id=? AND updated=?
     AND ${room} RETURNING id,updated`,payload,Math.max(now,body.updated+1),owner,id,body.updated,...quota):
    await one(`INSERT INTO private_drafts(owner,id,payload,updated)
     SELECT ?,?,?,? WHERE ${room} RETURNING id,updated`,owner,draftId,payload,now,...quota);
   if(saved)return json(saved,editing?200:201);
   if(editing&&!await one('SELECT 1 FROM private_drafts WHERE owner=? AND id=? AND updated=?',owner,id,body.updated))return stale();
   const kind=planned?'con emparejamientos':'sin emparejamientos';
   return fail(`Ya tienes ${limit} borradores ${kind}. Borra o publica uno de ellos en Mis sideboards para guardar otro.`,409);
  }
 }
 if(path==='guides'){
  if(method==='GET'){
   const {results}=await st(`SELECT id,payload,created FROM guides WHERE owner=? ${cursor?'AND (created,id)<(?,?)':''}
    ORDER BY created DESC,id DESC LIMIT ?`,owner,...(cursor||[]),size+1).all();
   return page(results,r=>[r.created,r.id],rows=>rows.map(r=>({...JSON.parse(r.payload),id:r.id})));
  }
  if(method==='DELETE'&&typeof id==='string'){
   if(!await one('DELETE FROM guides WHERE owner=? AND id=? RETURNING id',owner,id))return fail('No puedes borrar este Sideboard.',403);
   return json({ok:true});
  }
  if(method==='POST'||method==='PUT'){
   const g=cleanGuide(body);
   if(!g)return fail('Revisa la lista, la portada y las cantidades In y Out de cada rival.');
   const coverPrint=[...g.deck.main,...g.deck.sideboard].find(c=>c.name===g.cover&&c.printing)?.printing;
   if(coverPrint)g.coverPrint=coverPrint.id;
   g.savedAt=now;g.edited=method==='PUT';
   if(method==='PUT'){
    if(typeof id!=='string')return fail('Identificador no válido.');
    // The editor sends the server timestamp it loaded. Older clients omit it.
    const expected=body.expectedSavedAt;
    if(expected!==undefined&&(!Number.isSafeInteger(expected)||expected<0))return fail('Versión no válida.');
    const access='(owner=? OR EXISTS(SELECT 1 FROM guide_members WHERE guide=guides.id AND recipient=? AND accepted=1))';
    const previous=await one('SELECT payload,created,owner FROM guides WHERE id=? AND '+access,id,owner,owner);
    if(!previous)return fail('No puedes editar este Sideboard.',403);
    if(previous.owner!==owner&&expected===undefined)return fail('Recarga el Sideboard antes de editar.',409);
    const old=JSON.parse(previous.payload);
    const version=old.savedAt||Math.max(previous.created,Date.parse(old.date)||0);
    g.savedAt=Math.max(now,version+1);
    if((expected!==undefined&&expected!==version)||!await one(
     'UPDATE guides SET payload=? WHERE id=? AND payload=? AND '+access+' RETURNING id',
     JSON.stringify(g),id,previous.payload,owner,owner))
     return fail('El Sideboard ha cambiado. Recarga para revisar tu borrador antes de guardar.',409);
    return json({id,savedAt:g.savedAt});
   }
   const newId='u-'+crypto.randomUUID();
   const invites=body.invites??[];
   if(!validInvites(invites))return fail('Invitaciones no válidas.');
   const publishing=body.draftId!==undefined;
   if(publishing&&(typeof body.draftId!=='string'||!Number.isSafeInteger(body.updated)))return fail('Borrador no válido.');
   const ops=[publishing?st(`INSERT INTO guides(owner,id,payload,created)
     SELECT owner,?,?,? FROM private_drafts WHERE owner=? AND id=? AND updated=?`,
     newId,JSON.stringify(g),now,owner,body.draftId,body.updated):
     st('INSERT INTO guides(owner,id,payload,created) VALUES(?,?,?,?)',owner,newId,JSON.stringify(g),now)];
   if(invites.length)ops.push(st(`INSERT INTO guide_members(invitation,guide,recipient,created)
     SELECT 'invite-'||lower(hex(randomblob(16))),g.id,p.owner,? FROM follows f JOIN profiles p ON p.owner=f.followed
     JOIN guides g ON g.id=? AND g.owner=f.follower
     WHERE f.follower=? AND p.public_id IN (SELECT value FROM json_each(?))`,now,newId,owner,JSON.stringify(invites)));
   if(publishing)ops.push(st('DELETE FROM private_drafts WHERE owner=? AND id=? AND updated=?',owner,body.draftId,body.updated));
   if(ops.length===1){await ops[0].run();return json({id:newId},201)}
   const [created,sent]=await db.batch(ops);
   if(!(created.meta?.changes??created.changes))return fail('El borrador ha cambiado o ya se ha publicado. Revisa Mis sideboards.',409);
   return json({id:newId,sent:invites.length?(sent.meta?.changes??sent.changes):0},201);
  }
 }
 return fail('Ruta no encontrada.',404);
}
async function audited(req,env,url,pages){
 const events=securityEvents(env),path=url.pathname.slice(5);
 const admin=['admin/online','admin/tournaments','admin/users','admin/guides','admin/visits','admin/banner','admin/feedback'].includes(path);
 const category=admin?path+':'+(req.method==='GET'?'read':req.method==='DELETE'?'delete':'write'):
  ['login','register','profile/password','logout','members'].includes(path)?path:null;
 let response;
 try{response=await handle(req,env.DB,url,pages,env,events)}
 catch(error){
  const reason=/D1_ERROR|SQLITE/.test(error.message)?'storage':
   ['NotSupportedError','OperationError'].includes(error.name)?'crypto':'internal';
  await events.emit('failure','error',reason);
  response=fail('No se pudo completar la solicitud.',500);
 }
 const status=response.status;
 if(category||[401,403,429,500].includes(status)){
  await events.emit(category||'request',response.headers.has('X-Activation')?'pending':response.ok?'success':'denied','http_'+status);
  if(status===401||status===403)await events.emit('authorization','denied','http_'+status);
  if(status===429)await events.emit('rate_limit','denied','quota');
 }
 return response;
}
async function serve(req,env){
  const url=new URL(req.url);
  if(url.pathname.startsWith('/api/')){
   const pages=req.headers.get('Origin')===pagesOrigin;
   const cors={'Access-Control-Expose-Headers':'X-Next-Cursor','Access-Control-Allow-Origin':pagesOrigin,'Vary':'Origin'};
   if(pages&&req.method==='OPTIONS')return new Response(null,{status:204,headers:{
    ...cors,'Access-Control-Allow-Methods':'GET, POST, PUT, DELETE',
    'Access-Control-Allow-Headers':'Content-Type, X-Easy-Session','Access-Control-Max-Age':'600'
   }});
   const result=req.method==='GET'&&url.pathname.startsWith('/api/challenges/')?
     await challengeResponse(url):req.method==='GET'&&url.pathname.startsWith('/api/metagame/')?
     await metagameResponse(url):await audited(req,env,url,pages);
   if(!pages)return result;
   const response=new Response(result.body,result);
   for(const [k,v] of Object.entries(cors))response.headers.set(k,v);
   return response;
  }
  const key=url.pathname==='/'?'/index.html':url.pathname;
  if(!Object.hasOwn(files,key))return new Response('Not found',{status:404});
  const [type,body]=files[key];
  return new Response(['image/webp','font/ttf'].includes(type)?Uint8Array.from(atob(body),c=>c.charCodeAt(0)):body,{headers:{'Content-Type':type,'Cache-Control':type==='image/webp'?'private,max-age=86400':'no-cache','X-Content-Type-Options':'nosniff'}});
 }
export default {
 async fetch(req,env){
  const result=await serve(req,env);
  const out=new Response(result.body,result);
  const h=out.headers;
  h.set('X-Content-Type-Options','nosniff');
  h.set('Referrer-Policy','no-referrer');
  h.set('Permissions-Policy','camera=(), microphone=(), geolocation=()');
  h.set('X-Frame-Options','SAMEORIGIN');
  if(env.HSTS==='enabled'&&req.url.startsWith('https:'))h.set('Strict-Transport-Security','max-age=31536000');
  if(h.get('Content-Type')?.startsWith('text/html'))h.set('Content-Security-Policy-Report-Only',
   "default-src 'self'; base-uri 'none'; object-src 'none'; frame-ancestors 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; font-src 'self'; img-src 'self' data: blob: https:; connect-src 'self' https://api.scryfall.com https://cards.scryfall.io https://raw.githubusercontent.com https://rakdos-sideboard-guide.cosmic-melon-1707.chatgpt.site; worker-src 'self' blob:; frame-src 'self' blob:");
  return out;
 }
};
const metagameFormats=['Modern','Legacy','Standard','Pauper','Pioneer','Premodern'];
function decodeMeta(value){
 const chars={amp:'&',quot:'"',apos:"'",lt:'<',gt:'>',nbsp:' '};
 return value.replace(/&(#\d+|#x[0-9a-f]+|amp|quot|apos|lt|gt|nbsp);/gi,(_,code)=>
   code[0]==='#'?String.fromCodePoint(Number(code.slice(1).replace(/^x/,'0x'))):chars[code]).trim();
}
const metaSource=fmt=>'https://mtgdecks.net/'+fmt;
export function parseMetagame(fmt,html,matrix){
 if(!metagameFormats.includes(fmt)||!/value="last-2-months"[^>]*selected[^>]*>Last 60 days/i.test(html)||
   !/id="Matchresult_range_empty"[^>]*checked[^>]*><label[^>]*>60 DAYS/i.test(matrix))throw Error('Unexpected format or period');
 const clean=s=>decodeMeta(s.replace(/<[^>]*>/g,' ').replace(/\s+/g,' '));
 const art=s=>s.match(/data-src="(https:\/\/mtgdecks\.net\/img\/[^"]+)"/)?.[1];
 const rows=(s,id)=>[...s.split('id="'+id+'"')[1].split('</table>')[0].matchAll(/<tr\b[^>]*>([\s\S]*?)<\/tr>/gi)].map(r=>r[1]);
 const cells=r=>[...r.matchAll(/<td\b([^>]*)>([\s\S]*?)<\/td>/gi)];
 const records=rows(matrix,'winrates');
 const heads=[...records.shift().matchAll(/<th\b[^>]*>([\s\S]*?)<\/th>/gi)].map(([,s])=>({name:clean(s),cover:art(s)}));
 const pairs=new Map();
 function add(a,b,rate,n){
  if(!a?.name||!b?.name||a.name===b.name||rate===50||!n)return;
  if(!pairs.has(a.name))pairs.set(a.name,new Map());
  pairs.get(a.name).set(b.name,{...b,rate,n});
 }
 for(const r of records){
  const cols=cells(r);
  if(!cols.length)continue;
  const a={name:clean(cols[0][2]),cover:art(cols[0][2])};
  for(let i=2;i<cols.length;i++){
   const [,attr,s]=cols[i],rate=attr.match(/data-winrate="(\d+)"/)?.[1];
   const n=Number(s.match(/class="matches-number">\s*([\d,]+)/)?.[1]?.replaceAll(',',''));
   if(rate===undefined)continue;
   add(a,heads[i],+rate,n);
   if(!pairs.get(heads[i]?.name)?.has(a.name))add(heads[i],a,100-rate,n);
  }
 }
 const matchups=[];
 for(const r of rows(html,'allArchetypes')){
  const cols=cells(r).map(c=>c[2]);
  if(cols.length<7)continue;
  const tier=clean(cols[4]),name=clean(cols[1]),source=cols[1].match(/href="([^"]+)"/)?.[1];
  if(!/^[ABC]$/.test(tier)||!source?.startsWith(metaSource(fmt)+'/'))continue;
  const meta=parseFloat(clean(cols[2]).split(' ').pop()),winrate=parseFloat(clean(cols[5])),conv=parseFloat(clean(cols[6]));
  matchups.push({name,source,cover:art(cols[0]),meta,tier,winrate,conv});
 }
 const ranking=matchups.sort((a,b)=>b.meta-a.meta).slice(0,20);
 const top=ranking.slice(0,12);
 // Weight small samples less when sorting, but display the original rates.
 const score=x=>(x.rate-50)*x.n/(x.n+20);
 for(const deck of ranking){
  const results=pairs.get(deck.name);
  const opponents=top.flatMap(({name,cover})=>{
   const result=results?.get(name);
   return result?[{...result,cover}]:[];
  }).sort((a,b)=>score(b)-score(a));
  deck.wins=opponents.filter(x=>x.rate>50).slice(0,3);
  // Only fill missing favorable slots, following the remaining metashare order.
  for(let i=12;deck.wins.length<3&&i<matchups.length;i++){
   const {name,cover}=matchups[i],result=results?.get(name);
   if(result?.rate>50&&!deck.wins.some(x=>x.name===name)){
    deck.wins.push({...result,cover:cover||result.cover,rank:i+1});
   }
  }
  deck.losses=opponents.filter(x=>x.rate<50).reverse().slice(0,3);
 }
 if(ranking.length<20||!ranking.some(d=>d.wins.length&&d.losses.length))throw Error('Incomplete ranking '+fmt);
 return {date:new Date().toISOString().slice(0,10),source:metaSource(fmt),matchups:ranking};
}
// Only use individual deck links from dated Challenge standings, never generic archetype pages.
export function challengeEvents(format,html,now=Date.now()){
 const events=new Map();
 for(const [,id,label] of html.matchAll(/<a\b[^>]*href=["']\/tournament\/(\d+)["'][^>]*>([^<]+)<\/a>/gi)){
  const match=label.trim().match(/^([a-z]+) Challenge(?: (\d+))? (\d{4}-\d{2}-\d{2})$/i);
  if(!match||match[1].toLowerCase()!==format.toLowerCase())continue;
  const age=now-Date.parse(match[3]);
  if(!Number.isFinite(age)||age<0||age>14*86400000)continue;
  events.set(id,{id,date:match[3],event:label.trim().slice(0,-11)});
 }
 return [...events.values()].sort((a,b)=>b.date.localeCompare(a.date)||Number(b.id)-Number(a.id)).slice(0,6);
}
export function challengeLists(event,html){
 if(!html.includes('<h1>'+event.event+' '+event.date+'</h1>'))return [];
 const rows=[];
 for(const [,place,id,name] of html.matchAll(/<td[^>]*>\s*(\d+)(?:st|nd|rd|th)\s*<\/td>\s*<td[^>]*>\s*<a\b[^>]*href=["']\/deck\/(\d+)["'][^>]*>([^<]+)<\/a>/gi)){
  rows.push({name:decodeMeta(name),id,place:Number(place),event:event.event,date:event.date});
 }
 return rows.sort((a,b)=>a.place-b.place);
}
export async function collectChallenges(format,download){
 const events=challengeEvents(format,await download('/tournaments/'+format.toLowerCase()));
 const results=await Promise.allSettled(events.map(async event=>challengeLists(event,await download('/tournament/'+event.id))));
 const decks=new Map();
 for(const result of results){
  if(result.status!=='fulfilled')continue;
  for(const row of result.value)if(!decks.has(row.name))decks.set(row.name,row);
 }
 if(!decks.size)throw Error('No Challenge results');
 return [...decks.values()];
}
async function challengeResponse(url){
 const format=url.pathname.split('/').pop();
 if(!metagameFormats.includes(format))return fail('Formato desconocido.',404);
 const cache=globalThis.caches?.default,key=url.origin+'/api/challenges/'+format;
 const cached=await cache?.match(key).catch(()=>null);
 if(cached)return cached;
 let rows,ttl=3600;
 try{
  rows=await collectChallenges(format,async path=>{
   const response=await fetch('https://www.mtggoldfish.com'+path,{signal:AbortSignal.timeout(6000),headers:{Accept:'text/html','User-Agent':'EasySideboard/1.0'}});
   if(!response.ok)throw Error('Challenge HTTP '+response.status);
   return response.text();
  });
 }catch{
  ttl=600;
  const snapshot=JSON.parse(files['/challenges.js'][1].slice('const challengeSnapshot='.length).trim().slice(0,-1));
  rows=(snapshot[format]||[]).filter(row=>Date.now()-Date.parse(row.date)<14*86400000);
 }
 const response=Response.json(rows,{headers:{'Cache-Control':'public, max-age='+ttl}});
 await cache?.put(key,response.clone()).catch(()=>{});
 return response;
}
async function metagameResponse(url){
 const route=url.pathname.match(/^\/api\/metagame\/([a-z]+)(?:\/(winrates|tournaments))?$/);
 const fmt=metagameFormats.find(f=>f.toLowerCase()===route?.[1]);
 const view=route?.[2];
 if(!fmt)return fail('Formato desconocido.',404);
 const cache=globalThis.caches?.default;
 const key=url.origin+url.pathname+'?mtgdecks60fill';
 const hit=await cache?.match(key).catch(()=>null);
 if(hit)return hit;
 let response;
 try{
  const pages=await Promise.all((view?['/'+view]:['','/winrates']).map(async path=>{
   const res=await fetch(metaSource(fmt)+path,{signal:AbortSignal.timeout?.(15000),headers:{Accept:'text/html','User-Agent':'EasySideboard/1.0 (MTG metagame; daily refresh)'}});
   if(!res.ok)throw Error('MTGDecks '+path+' HTTP '+res.status);
   return res.text();
  }));
  const data=view?parseResults(fmt,view,pages[0]):parseMetagame(fmt,...pages);
  response=Response.json(data,{headers:{'Cache-Control':'public, max-age=86400'}});
 }catch(err){
  console.error('Metagame refresh',fmt,err.message);
  const saved=view?JSON.parse(files['/results.js'][1].slice('const resultsSnapshot='.length).trim().slice(0,-1)):JSON.parse(files['/metagame.js'][1].replace(/^const metaSnapshot=/,'').replace(/;\s*$/,''));
  response=Response.json({...(view?saved[fmt][view]:saved[fmt]),snapshot:true},{headers:{'Cache-Control':'public, max-age=900'}});
 }
 await cache?.put(key,response.clone()).catch(()=>{});
 return response;
}
export function parseResults(fmt,view,html){
 const clean=s=>decodeMeta(s.replace(/<[^>]*>/g,' ').replace(/\s+/g,' ')).trim();
 const rows=s=>[...s.matchAll(/<tr\b[^>]*>([\s\S]*?)<\/tr>/gi)].map(m=>m[1]);
 const cells=s=>[...s.matchAll(/<td\b([^>]*)>([\s\S]*?)<\/td>/gi)];
 const date=new Date().toISOString().slice(0,10);
 if(view==='tournaments'){
  const events=[];
  for(const row of rows(html)){
   const c=cells(row).map(m=>m[2]);
   const link=c[2]?.match(/<a href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/i);
   if(!link?.[1].startsWith('/'+fmt+'/')||!/-tournament-\d+$/.test(link[1]))continue;
   const day=c[0].match(/<strong>([^<]+)<\/strong>/)?.[1];
   if(!day)continue;
   events.push({day,name:clean(link[2]),url:'https://mtgdecks.net'+decodeMeta(link[1]),
    players:parseInt(clean(c[3]).replaceAll(',',''))||null,stars:(c[4].match(/glyphicon-star/g)||[]).length});
  }
  if(!events.length)throw Error('Missing tournament list');
  return {date,events};
 }
 if(!/id="Matchresult_range_empty"[^>]*checked[^>]*><label[^>]*>60 DAYS/i.test(html))throw Error('Unexpected period');
 const records=rows(html.split('id="winrates"')[1].split('</table>')[0]);
 const deck=s=>({name:clean(s),cover:s.match(/data-src="(https:\/\/mtgdecks\.net\/img\/[^"]+)"/)?.[1]});
 const opponents=[...records.shift().matchAll(/<th\b[^>]*>([\s\S]*?)<\/th>/gi)].slice(2).map(m=>deck(m[1]));
 const decks=[];
 for(const row of records){
  const c=cells(row);
  if(c.length!==opponents.length+2)continue;
  const scores=c.slice(1).map(([,attr,body])=>{
   const rate=attr.match(/data-winrate="(\d+)"/)?.[1];
   const count=Number(body.match(/class="matches-number">\s*([\d,]+)/)?.[1]?.replaceAll(',',''));
   return rate!=null&&count?[+rate,count]:null;
  });
  decks.push({...deck(c[0][2]),scores});
 }
 if(!opponents.length||!decks.length||!decks[0].scores[0])throw Error('Incomplete winrates');
 return {date,opponents,decks};
}
