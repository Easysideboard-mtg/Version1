const json=(value,status=200,headers={})=>Response.json(value,{status,headers:{'Cache-Control':'private, no-store',...headers}});
const fail=(error,status=400)=>json({error},status);
const bytes=s=>new TextEncoder().encode(s);
const hex=b=>Array.from(new Uint8Array(b),n=>n.toString(16).padStart(2,'0')).join('');
const random=()=>hex(crypto.getRandomValues(new Uint8Array(32)));
const digest=async s=>hex(await crypto.subtle.digest('SHA-256',bytes(s)));
async function passwordHash(password,salt){
 const key=await crypto.subtle.importKey('raw',bytes(password),'PBKDF2',false,['deriveBits']);
 return hex(await crypto.subtle.deriveBits({name:'PBKDF2',hash:'SHA-512',salt:bytes(salt),iterations:100000},key,256));
}
const cookie=(token,age)=>'__Host-easy='+token+'; Path=/; Secure; HttpOnly; SameSite=Lax; Max-Age='+age;
const usernameOK=s=>typeof s==='string'&&/^[\p{L}\p{N}_. -]{2,32}$/u.test(s);
function cleanGuide(g){
 if(typeof g?.name!=='string'||!g.name.trim()||g.name.length>60||!['Modern','Modern15','Legacy','Standard','Pauper','Pioneer','Premodern'].includes(g.format))return;
 const deck={},plans={};
 function cards(rows,source){
  if(!Array.isArray(rows))throw Error();
  const names=new Set();
  return rows.map(({name,quantity})=>{
   if(typeof name!=='string'||!name.trim()||name.length>200||names.has(name)||!Number.isInteger(quantity)||quantity<1||quantity>250)throw Error();
   if(source&&!source.some(c=>c.name===name&&c.quantity>=quantity))throw Error();
   names.add(name);return {name,quantity};
  });
 }
 const sum=rows=>rows.reduce((s,c)=>s+c.quantity,0);
 try{
  for(const z of ['main','sideboard'])deck[z]=cards(g.deck[z]);
  if(sum(deck.main)<60||sum(deck.main)>250||sum(deck.sideboard)>15)return;
  if(![...deck.main,...deck.sideboard].some(c=>c.name===g.cover))return;
  const ids=new Set();
  const customRivals=(g.customRivals??[]).map(({id,name,cover})=>{
   if(typeof id!=='string'||!/^custom-[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(id)||ids.has(id))throw Error();
   if(typeof name!=='string'||!name.trim()||name.length>60||typeof cover!=='string'||!cover.trim()||cover.length>200)throw Error();
   ids.add(id);
   return {id,name:name.trim(),cover:cover.trim()};
  });
  function changes(p){
   if('play' in p||'draw' in p)throw Error();
   const incoming=cards(p.in,deck.sideboard),out=cards(p.out,deck.main);
   if(sum(incoming)!==sum(out))throw Error();
   return {in:incoming,out};
  }
  const standardId=new RegExp('^'+g.format.slice(0,3).toLowerCase()+'-p(0[1-9]|1[0-9]|20)$');
  const validRival=id=>typeof id==='string'&&(ids.has(id)||
    (g.format==='Modern15'?/^tc-[a-z0-9_]{1,100}$/.test(id):g.format!=='Premodern'&&standardId.test(id)));
  const order=g.rivalOrder;
  if(order!==undefined&&(!Array.isArray(order)||order.length>ids.size+(g.format==='Modern15'?250:20)||
    new Set(order).size!==order.length||!order.every(validRival)))return;
  for(const [id,p] of Object.entries(g.plans||{})){
   if(!validRival(id))return;
   if('play' in p||'draw' in p){
    if('in' in p||'out' in p)return;
    plans[id]={play:changes(p.play),draw:changes(p.draw)};
   }else plans[id]=changes(p);
  }
  return {name:g.name.trim(),format:g.format,cover:g.cover,deck,plans,customRivals,rivalOrder:order,date:new Date().toISOString().slice(0,10)};
 }catch{return}
}
const madridDay=new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Madrid',year:'numeric',month:'2-digit',day:'2-digit'});
const pagesOrigin='https://easysideboard-mtg.github.io';
async function handle(req,db,url,pages,env){
 const path=url.pathname.slice(5),method=req.method,now=Date.now();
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
 let body={};
 if(method!=='GET'){
  if((!pages&&req.headers.get('Origin')!==url.origin)||req.headers.get('Content-Type')!=='application/json')return fail('Origen no válido.',403);
  if(path==='admin/banner'&&Number(req.headers.get('Content-Length'))>1250000)return fail('Imagen demasiado grande.',413);
  const raw=await req.text();
  if(raw.length>(path==='admin/banner'?1250000:path==='guides'?225000:90000))return fail('Lista demasiado grande.',413);
  try{body=JSON.parse(raw)||{}}catch{return fail('Solicitud no válida.')}
 }
 // The Pages origin cannot use the site's cookies or platform identity.
 const token=pages?req.headers.get('X-Easy-Session')?.match(/^[a-f0-9]{64}$/)?.[0]:req.headers.get('Cookie')?.match(/(?:^|; *)__Host-easy=([a-f0-9]{64})\b/)?.[1];
 const key=token?await digest(token):null;
 const session=key&&await one('SELECT owner FROM sessions WHERE token=? AND expires>?',key,now);
 const native=pages?null:req.headers.get('oai-authenticated-user-id');
 const owner=session?.owner||native;
 const profile=owner&&await one('SELECT name FROM profiles WHERE owner=?',owner);
 const isAdmin=!!(session&&profile&&owner===env.ADMIN_OWNER);
 if(path==='feedback'&&method==='POST'){
  if(!profile)return fail('Para enviar un mensaje tienes que registrarte o iniciar sesión.',401);
  const message=typeof body.message==='string'?body.message.trim():'';
  if(!message||message.length>2000)return fail('Escribe un mensaje de hasta 2000 caracteres.');
  const sender='user:'+owner;
  const bucket=await digest('feedback|'+sender+'|'+Math.floor(now/600000));
  const rate=await one('INSERT INTO throttles VALUES(?,1,?) ON CONFLICT(bucket) DO UPDATE SET hits=hits+1 RETURNING hits',bucket,now+600000);
  if(rate.hits>5)return fail('Has enviado varios mensajes. Vuelve a intentarlo en diez minutos.',429);
  await db.batch([st('DELETE FROM throttles WHERE expires<?',now),
   st('INSERT INTO feedback(owner,message,created) VALUES(?,?,?)',owner,message,now)]);
  return json({ok:true},201);
 }
 if(path==='admin/feedback'&&method==='GET'){
  if(!isAdmin)return fail('Solo para administradores.',403);
  const before=Number(url.searchParams.get('before')??Number.MAX_SAFE_INTEGER);
  if(!Number.isSafeInteger(before)||before<1)return fail('Página no válida.');
  const {results}=await st(`SELECT f.id AS entry,f.created,f.message,p.name,p.public_id AS id,a.version AS avatar
    FROM feedback f LEFT JOIN profiles p ON p.owner=f.owner LEFT JOIN avatars a ON a.owner=f.owner
    WHERE f.id<? ORDER BY f.id DESC LIMIT 11`,before).all();
  return json({rows:results.slice(0,10),next:results.length>10?results[9].entry:null});
 }
 if(path==='avatar'){
  if(!profile)return fail('Inicia sesión.',401);
  if(method==='DELETE'){
   await st('DELETE FROM avatars WHERE owner=?',owner).run();
   return json({version:null});
  }
  const jpeg=body.jpeg;
  if(method!=='PUT'||typeof jpeg!=='string'||jpeg.length>86000||!/^\/9j\/[A-Za-z0-9+/]+={0,2}$/.test(jpeg)||jpeg.length%4!==0)return fail('Foto no válida.');
  const data=atob(jpeg);
  // Only accept the small, square JPEG generated by the profile editor.
  let offset=2,valid=false;
  while(offset+10<data.length&&data.charCodeAt(offset)===255){
   const marker=data.charCodeAt(offset+1),len=data.charCodeAt(offset+2)*256+data.charCodeAt(offset+3);
   if(len<2||offset+len+2>=data.length)break;
   if(marker===192||marker===194){
    valid=data.slice(offset+4,offset+9)==='\x08\x00\xe0\x00\xe0';
    break;
   }
   if(![224,225,226,219,196].includes(marker))break;
   offset+=2+len;
  }
  if(!valid||!data.endsWith('\xff\xd9'))return fail('Selecciona una foto válida.');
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
  const {results}=await st(fields+(q?
   'p.owner<>? AND instr(lower(p.name),lower(?))>0 ORDER BY p.name COLLATE NOCASE LIMIT 30':
   'p.owner IN (SELECT followed FROM follows WHERE follower=?) ORDER BY p.name COLLATE NOCASE'),owner,owner,...(q?[q]:[])).all();
  return json(results);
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
   const {results}=await st(`SELECT v.day,p.name,p.public_id AS id,(SELECT version FROM avatars WHERE owner=p.owner) AS avatar,COUNT(*) AS visits
     FROM site_visits v LEFT JOIN profiles p ON p.owner=v.owner
     WHERE v.day BETWEEN ? AND ? GROUP BY v.day,p.owner,p.name
     ORDER BY v.day,visits DESC,p.name`,start,today).all();
   return json({today,rows:results});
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
  const jpeg=body.jpeg;
  if(!jpeg.startsWith('/9j/')||!/^[A-Za-z0-9+/]+={0,2}$/.test(jpeg)||jpeg.length%4!==0||
     !atob(jpeg).endsWith('\xff\xd9'))return fail('La imagen no es un JPEG válido.');
  await st('INSERT INTO site_banner(id,jpeg,version) VALUES(1,?,?) ON CONFLICT(id) DO UPDATE SET jpeg=excluded.jpeg,version=excluded.version',jpeg,now).run();
  return json({version:now});
 }
 if(path==='admin/users'||path==='admin/guides'){
  if(!isAdmin)return fail('Solo para administradores.',403);
  if(path==='admin/users'&&method==='GET'){
   const {results}=await st(`SELECT p.public_id AS id,p.name,p.owner=? AS self,(SELECT version FROM avatars WHERE owner=p.owner) AS avatar,
    g.id AS guideId,json_extract(g.payload,'$.name') AS title,json_extract(g.payload,'$.format') AS format
    FROM profiles p LEFT JOIN guides g ON g.owner=p.owner
    ORDER BY p.name COLLATE NOCASE,g.created DESC`,owner).all();
   const users=new Map();
   for(const {id,name,self,avatar,guideId,title,format} of results){
    if(!users.has(id))users.set(id,{id,name,self:!!self,avatar,guides:[]});
    if(guideId)users.get(id).guides.push({id:guideId,name:title,format});
   }
   return json([...users.values()]);
  }
  if(method!=='DELETE'||typeof body.userId!=='string')return fail('Solicitud no válida.');
  const target=await one('SELECT owner,name FROM profiles WHERE public_id=?',body.userId);
  if(!target)return fail('El usuario ya no existe.',404);
  if(path==='admin/guides'){
   if(typeof body.guideId!=='string')return fail('Elige un Sideboard.');
   const deleted=await one('DELETE FROM guides WHERE owner=? AND id=? RETURNING id',target.owner,body.guideId);
   return deleted?json({ok:true}):fail('El Sideboard no pertenece a esta cuenta o ya no existe.',404);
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
   st('DELETE FROM guides WHERE owner=?',user),
   st('DELETE FROM accounts WHERE owner=?',user),
   st('UPDATE site_visits SET owner=NULL WHERE owner=?',user),
   st('UPDATE feedback SET owner=NULL WHERE owner=?',user),
   st('DELETE FROM profiles WHERE owner=?',user)
  ]);
  return json({ok:true});
 }
 if(path==='profile'&&method==='GET'){
  const info=profile&&await one(`SELECT p.created,p.cover,p.public_id AS id,(SELECT version FROM avatars WHERE owner=p.owner) AS avatar,
    CASE WHEN a.email LIKE 'no-email:%' THEN NULL ELSE a.email END AS email
    FROM profiles p LEFT JOIN accounts a ON p.owner=a.owner WHERE p.owner=?`,owner);
  if(isAdmin){
   info.admin=await one('SELECT (SELECT COUNT(*) FROM profiles) AS users, (SELECT COUNT(*) FROM guides) AS guides');
  }
  const banner=await one('SELECT version FROM site_banner WHERE id=?',1);
  return json({name:profile?.name||null,platform:!!native&&!session,bannerVersion:banner?.version||null,...info});
 }
 if(path==='logout'&&method==='POST'){
  if(key)await st('DELETE FROM sessions WHERE token=?',key).run();
  if(pages)return json({platform:false});
  return json({platform:!!native},200,{'Set-Cookie':cookie('',0)});
 }
 if((path==='register'||path==='login')&&method==='POST'){
  const login=String(path==='register'?body.name||'':body.login||'').trim().toLowerCase(),password=body.password;
  if(!login||login.length>254||typeof password!=='string'||password.length>256)return fail('Revisa tus datos.');
  const ip=req.headers.get('CF-Connecting-IP')||'dev';
  const bucket=await digest(ip+'|'+Math.floor(now/600000));
  const rate=await one('INSERT INTO throttles VALUES(?,1,?) ON CONFLICT(bucket) DO UPDATE SET hits=hits+1 RETURNING hits',bucket,now+600000);
  if(rate.hits>25)return fail('Demasiados intentos. Espera diez minutos.',429);
  let id,name;
  if(path==='register'){
   name=String(body.name||'').trim();
   if(!usernameOK(name)||password.length<12)return fail('Usa un nombre de 2 a 32 caracteres y una contraseña de al menos 12 caracteres.');
   const salt=random(),hash=await passwordHash(password,salt);
   id='user-'+crypto.randomUUID();
   // Legacy schema requires a unique email column. This internal key is never a login.
   const accountKey='no-email:'+id;
   try{
    await db.batch([st('INSERT INTO accounts VALUES(?,?,?,?,?)',id,accountKey,login,salt,hash),st('INSERT INTO profiles(owner,name,created,public_id) VALUES(?,?,?,lower(hex(randomblob(16))))',id,name,now)]);
   }catch(e){if(/unique/i.test(e.message))return fail('Ese nombre de usuario ya está registrado.',409);throw e}
  }else{
   const a=login.includes('@')
    ?await one('SELECT * FROM accounts WHERE email=?',login)
    :await one('SELECT * FROM accounts WHERE handle=?',login);
   const hash=await passwordHash(password,a?.salt||random());
   if(!a||await digest(hash)!==await digest(a.verifier))return fail('Usuario o contraseña incorrectos.',401);
   id=a.owner;
   if(id===env.ADMIN_OWNER&&await digest(password)===env.ADMIN_INITIAL_DIGEST){
    if(!body.newPassword)return json({changeRequired:true});
    const next=body.newPassword;
    if(typeof next!=='string'||next.length<12||next.length>256||next===password)return fail('Elige una contraseña distinta de 12 a 256 caracteres.');
    const salt=random(),verifier=await passwordHash(next,salt);
    const changed=await one('UPDATE accounts SET salt=?,verifier=? WHERE owner=? AND verifier=? RETURNING owner',salt,verifier,id,a.verifier);
    if(!changed)return fail('La clave inicial ya se ha utilizado.',409);
    await st('DELETE FROM sessions WHERE owner=?',id).run();
   }
   name=(await one('SELECT name FROM profiles WHERE owner=?',id)).name;
  }
  const secret=random(),ttl=pages?12*3600:14*86400;
  await db.batch([st('DELETE FROM sessions WHERE expires<?',now),st('DELETE FROM throttles WHERE expires<?',now),st('INSERT INTO sessions VALUES(?,?,?)',await digest(secret),id,now+ttl*1000)]);
  if(pages)return json({name,session:secret});
  return json({name},200,{'Set-Cookie':cookie(secret,ttl)});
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
   await st('INSERT INTO profiles(owner,name,created,cover,public_id) VALUES(?,?,?,?,lower(hex(randomblob(16))))',owner,name,now,cover).run();
  }
  return json({name});
 }
 const id=url.searchParams.get('id')||body.id;
 if(path==='community'&&method==='GET'){
  const {results}=await st(`SELECT g.id, g.payload, g.created, g.views, p.name AS author,p.public_id AS authorId,p.cover AS authorCover,(SELECT version FROM avatars WHERE owner=p.owner) AS avatar,g.owner=? AS mine,
   EXISTS(SELECT 1 FROM follows WHERE follower=? AND followed=g.owner) AS following,
   EXISTS(SELECT 1 FROM favorites WHERE owner=? AND guide=g.id) AS favorite,
   (SELECT avg(score) FROM ratings WHERE guide=g.id) AS rating,
   (SELECT count(*) FROM ratings WHERE guide=g.id) AS ratingCount,
   (SELECT score FROM ratings WHERE guide=g.id AND voter=?) AS myRating
   FROM guides g JOIN profiles p ON p.owner=g.owner ORDER BY rating DESC,ratingCount DESC,g.views DESC,g.created DESC`,owner||'',owner||'',owner||'',owner||'').all();
  const guides=results.map(({payload,created,...publicInfo})=>{
   const {name,format,cover,deck,plans,customRivals,rivalOrder,date,savedAt,edited}=JSON.parse(payload);
   if(publicInfo.mine){
    // Older lists recorded edits by UTC day only.
    publicInfo.savedAt=savedAt||Math.max(created,Date.parse(date)||0);
    publicInfo.edited=edited??(Date.parse(date)>created?true:null);
   }
   const author=publicInfo.author.includes('@')?'Jugador':publicInfo.author;
   return {...publicInfo,publishedAt:created,author,name,format,cover,deck,plans,customRivals,rivalOrder,date};
  });
  if(!url.searchParams.has('catalog'))return json(guides);
  const stats=await st(`SELECT ids.id,coalesce(v.views,0) AS views,avg(r.score) AS rating,count(r.score) AS ratingCount
   FROM (SELECT id FROM catalog_views UNION SELECT guide FROM ratings WHERE guide NOT LIKE 'u-%') ids
   LEFT JOIN catalog_views v ON v.id=ids.id LEFT JOIN ratings r ON r.guide=ids.id GROUP BY ids.id`).all();
  return json({guides,stats:stats.results});
 }
 const catalog=typeof id==='string'&&id!=='mod-d09'&&/^(rakdos|(mod|leg|sta|pau|pio)-d(0[1-9]|10))$/.test(id);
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
 if(path==='notifications'&&method==='GET'){
  if(url.searchParams.has('count'))return json(await one('SELECT count(*) AS unread FROM notifications WHERE recipient=? AND unread=1',owner));
  const {results}=await st(`SELECT n.id,n.created,n.unread,n.guide,n.score,json_extract(g.payload,'$.name') AS title,
    CASE WHEN n.guide IS NULL THEN p.public_id END AS playerId,
    CASE WHEN n.guide IS NULL THEN CASE WHEN p.name LIKE '%@%' THEN 'Jugador' ELSE p.name END END AS name,
    CASE WHEN n.guide IS NULL THEN a.version END AS avatar
    FROM notifications n JOIN profiles p ON p.owner=n.actor
    LEFT JOIN avatars a ON a.owner=n.actor LEFT JOIN guides g ON n.guide=g.id
    WHERE n.recipient=? ORDER BY n.id DESC LIMIT 50`,owner).all();
  return json(results);
 }
 if(path==='notifications'&&method==='POST'){
  if(!Number.isSafeInteger(body.through)||body.through<1)return fail('Aviso no válido.');
  await st('UPDATE notifications SET unread=0 WHERE recipient=? AND id<=? AND unread=1',owner,body.through).run();
  return json({ok:true});
 }
 if(path==='favorite'&&method==='POST'){
  if(typeof id!=='string'||typeof body.favorite!=='boolean')return fail('Solicitud no válida.');
  const guide=await one('SELECT owner FROM guides WHERE id=?',id);
  if(!guide)return fail('Sideboard no encontrado.',404);
  if(guide.owner===owner)return fail('Solo puedes guardar Sideboards de otros jugadores.');
  await st(body.favorite?'INSERT OR IGNORE INTO favorites(owner,guide) VALUES(?,?)':
   'DELETE FROM favorites WHERE owner=? AND guide=?',owner,id).run();
  return json({favorite:body.favorite});
 }
 if(path==='follow'&&method==='POST'){
  if(typeof (body.playerId??id)!=='string'||typeof body.follow!=='boolean')return fail('Solicitud no válida.');
  const target=body.playerId?await one('SELECT owner FROM profiles WHERE public_id=?',body.playerId):await one('SELECT owner FROM guides WHERE id=?',id);
  if(!target)return fail('Sideboard no encontrado.',404);
  if(target.owner===owner)return fail('No puedes seguirte a ti mismo.');
  await st(body.follow?'INSERT OR IGNORE INTO follows(follower,followed) VALUES(?,?)':
   'DELETE FROM follows WHERE follower=? AND followed=?',owner,target.owner).run();
  const {results}=await st('SELECT id FROM guides WHERE owner=?',target.owner).all();
  return json({following:body.follow,ids:results.map(g=>g.id)});
 }
 if(path==='guides'){
  if(method==='GET'){
   const {results}=await st('SELECT id,payload FROM guides WHERE owner=? ORDER BY created DESC',owner).all();
   return json(results.map(r=>({...JSON.parse(r.payload),id:r.id})));
  }
  if(method==='DELETE'&&typeof id==='string'){
   await st('DELETE FROM guides WHERE owner=? AND id=?',owner,id).run();return json({ok:true});
  }
  if(method==='POST'||method==='PUT'){
   const g=cleanGuide(body);
   if(!g)return fail('Revisa la lista, la portada y las cantidades In y Out de cada rival.');
   g.savedAt=now;g.edited=method==='PUT';
   if(method==='PUT'){
    if(typeof id!=='string'||!await one('UPDATE guides SET payload=? WHERE owner=? AND id=? RETURNING id',JSON.stringify(g),owner,id))return fail('No puedes editar este Sideboard.',403);
    return json({id});
   }
   const newId='u-'+crypto.randomUUID();
   await st('INSERT INTO guides(owner,id,payload,created) VALUES(?,?,?,?)',owner,newId,JSON.stringify(g),now).run();
   return json({id:newId},201);
  }
 }
 return fail('Ruta no encontrada.',404);
}
export default {
 async fetch(req,env){
  const url=new URL(req.url);
  if(url.pathname.startsWith('/api/')){
   const pages=req.headers.get('Origin')===pagesOrigin;
   const cors={'Access-Control-Allow-Origin':pagesOrigin,'Vary':'Origin'};
   if(pages&&req.method==='OPTIONS')return new Response(null,{status:204,headers:{
    ...cors,'Access-Control-Allow-Methods':'GET, POST, PUT, DELETE',
    'Access-Control-Allow-Headers':'Content-Type, X-Easy-Session','Access-Control-Max-Age':'600'
   }});
   const result=req.method==='GET'&&url.pathname.startsWith('/api/challenges/')?
     await challengeResponse(url):req.method==='GET'&&url.pathname.startsWith('/api/metagame/')?
     await metagameResponse(url):await handle(req,env.DB,url,pages,env);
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
