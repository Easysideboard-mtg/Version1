import {DatabaseSync} from 'node:sqlite';
import {readFileSync as read} from 'node:fs';
import {createHash,pbkdf2Sync,randomUUID} from 'node:crypto';
import assert from 'node:assert/strict';
import worker from './dist/server/index.js';

const db=new DatabaseSync(':memory:');
const journal=JSON.parse(read('drizzle/meta/_journal.json'));
const sha=value=>createHash('sha256').update(value).digest('hex');
const oldToken=sha(randomUUID()),legacy=randomUUID(),salt=sha(randomUUID());
for(const {tag,idx} of journal.entries){
 if(idx===17){
  db.prepare('INSERT INTO accounts VALUES(?,?,?,?,?)').run('legacy','no-email:legacy','legacy',salt,
   pbkdf2Sync(legacy,salt,100000,32,'sha512').toString('hex'));
  db.prepare('INSERT INTO profiles(owner,name,public_id) VALUES(?,?,?)').run('legacy','Legacy','legacy');
  db.prepare('INSERT INTO sessions VALUES(?,?,?)').run(sha(oldToken),'legacy',Date.now()+86400000);
 }
 db.exec(read('drizzle/'+tag+'.sql','utf8'));
}
let now=Date.now();
const events=[];
const env={clock:()=>now,audit:e=>events.push(e),DB:{
 prepare:sql=>({bind:(...args)=>({
  run:()=>db.prepare(sql).run(...args),all:()=>({results:db.prepare(sql).all(...args)})
 })}),
 batch(statements){
  db.exec('BEGIN');
  try{const out=statements.map(s=>s.run());db.exec('COMMIT');return out}
  catch(e){db.exec('ROLLBACK');throw e}
 }
}};
const origin='https://easysideboard-mtg.github.io';
function call(path,session='',data,method=data===undefined?'GET':'POST',settings=env,headers={}){
 const req=new Request('https://test.site/api/'+path,{method,headers:{Origin:origin,
  'X-Easy-Session':session,'Content-Type':'application/json',...headers},
  body:typeof data==='string'?data:JSON.stringify(data)});
 return worker.fetch(req,settings);
}
async function value(...args){
 const response=await call(...args);
 assert(response.ok,'Unexpected HTTP '+response.status+' for '+args[0].split('?')[0]);
 return response.json();
}
const profile=async token=>(await value('profile',token)).name;
const row=()=>db.prepare("SELECT * FROM accounts WHERE owner='legacy'").get();
const signin=(token='')=>value('login',token,{login:'legacy',password:legacy});
assert(!await profile(oldToken));
const before=row();
assert.equal(before.verifier_version,1);
assert.equal((await call('login','',{login:'legacy',password:randomUUID()})).status,401);
assert(row().verifier===before.verifier&&row().salt===before.salt);
// Reproduce a hosted Worker limit, including a real legacy sign-in and upgrade.
const nativeDerive=crypto.subtle.deriveBits;
let cappedCalls=0,first;
try{
 crypto.subtle.deriveBits=async function(params,...args){
  if(params.name==='PBKDF2'&&params.iterations>100000){
   cappedCalls++;
   throw new DOMException('Iteration counts above 100000 are not supported','NotSupportedError');
  }
  return nativeDerive.call(this,params,...args);
 };
 const initial=(await signin()).session;
 assert(await profile(initial));
 first=(await signin(initial)).session;
 assert(!await profile(initial)&&await profile(first));
 assert.equal(cappedCalls,2);
}finally{crypto.subtle.deriveBits=nativeDerive}
const upgraded=row();
console.log('Hosted Worker iteration cap: legacy migration and subsequent sign-in OK');
assert.equal(upgraded.verifier_version,2);
assert(upgraded.verifier!==before.verifier&&upgraded.salt!==before.salt);
assert(upgraded.verifier===pbkdf2Sync(legacy,upgraded.salt,220000,32,'sha512').toString('hex'));
const active=(await signin(first)).session;
assert(!await profile(first)&&await profile(active));
assert(upgraded.verifier===row().verifier);
const weak='1'.repeat(12),strong='🪴'.repeat(100)+randomUUID();
assert.equal((await call('register','',{name:'Weak',password:weak})).status,400);
const avatar=read('fixtures/avatar.jpg').toString('base64'),banner=read('fixtures/banner.jpg').toString('base64');
const account=await value('register','',{name:'Tester',password:strong,jpeg:avatar});
const created=db.prepare("SELECT * FROM accounts WHERE handle='tester'").get();
assert.equal(created.verifier_version,2);
assert(!Buffer.from(db.prepare('SELECT jpeg FROM avatars WHERE owner=?').get(created.owner).jpeg,'base64').includes('synthetic-metadata'));
const change={currentPassword:strong,newPassword:weak,confirmation:weak};
assert.equal((await call('profile/password',account.session,change)).status,400);
env.ADMIN_OWNER=created.owner;
env.ADMIN_INITIAL_DIGEST=sha(strong);
const activation={login:'Tester',password:strong,newPassword:weak};
assert.equal((await call('login','',activation)).status,400);
const adminKey=randomUUID();
const admin=(await value('login','',{...activation,newPassword:adminKey})).session;
assert(!await profile(account.session));
assert.equal((await call('admin/users',active)).status,403);
assert.equal((await call('admin/users',active,undefined,'GET',{...env,audit(){throw Error()}})).status,403);
assert((await value('admin/users',admin)).length===2);
const proxyHeaders={Origin:'https://test.site','oai-authenticated-user-id':'legacy'};
assert(!(await value('profile','',undefined,'GET',env,proxyHeaders)).name);
assert((await value('profile','',undefined,'GET',{...env,IDENTITY_MODE:'platform'},proxyHeaders)).name);
assert(!(await value('profile','',undefined,'GET',{...env,IDENTITY_MODE:'platform'},{...proxyHeaders,Origin:origin})).name);
assert(!(await value('profile','',undefined,'GET',env,{...proxyHeaders,cookie:'__Host-easy='+active})).name);
const cookieLogin=await call('login','',{login:'legacy',password:legacy},'POST',env,{Origin:'https://test.site'});
const cookie=cookieLogin.headers.get('Set-Cookie');
assert(cookie.includes('Secure; HttpOnly; SameSite=Lax; Max-Age=1209600'));
assert(!await profile(cookie.split(';')[0].split('=')[1]));
console.log('Verifier upgrade, screening, rotation and trusted identity OK');

for(const [path,size] of [['activity',16384],['avatar',90000],['guides',225000],['admin/banner',1250000]]){
 const raw='{"x":"'+ 'é'.repeat((size-8)/2)+'"}';
 assert.equal(Buffer.byteLength(raw),size);
 const method=path==='avatar'||path==='admin/banner'?'PUT':'POST';
 assert.equal((await call(path,admin,raw,method)).status,path==='activity'?200:400);
 assert.equal((await call(path,admin,raw+' ',method)).status,413);
}
for(const raw of ['{','null','[1]','false',''])assert.equal((await call('activity',active,raw)).status,400);
assert.equal((await call('activity',active,{},'POST',env,{'Content-Length':'9999999'})).status,413);
assert.equal((await call('avatar',active,{jpeg:banner},'PUT')).status,400);
assert.equal((await call('admin/banner',admin,{jpeg:avatar},'PUT')).status,400);
const images={...env,IMAGES:{input:stream=>({async output(options){
 assert.equal(options.format,'image/jpeg');
 const input=await new Response(stream).arrayBuffer();
 return {response:()=>new Response(input)};
}})}};
await value('avatar',active,{jpeg:avatar},'PUT',images);
await value('admin/banner',admin,{jpeg:banner},'PUT',images);
assert.equal((await call('avatar',active,{jpeg:avatar},'PUT',{...env,REQUIRE_IMAGES:'enabled'})).status,400);
assert.equal((await call('avatar',active,{jpeg:avatar},'PUT',{...env,IMAGES:{input(){throw Error()}}})).status,400);
const image=await call('banner');
assert.equal(image.headers.get('Content-Type'),'image/jpeg');
assert.equal(image.headers.get('X-Content-Type-Options'),'nosniff');
console.log('Body boundaries, malformed input, JPEG limits and binding adapter OK');

const g={name:'Local',format:'Modern',cover:'Forest',plans:{},deck:{main:[{name:'Forest',quantity:60}],sideboard:[]}};
{
 const partial={...g,cover:'',deck:{main:[{name:'Forest',quantity:1}],sideboard:[]},plans:{'mod-p01':{play:null,draw:{in:[],out:[]},note:'Privado'}}};
 assert.equal((await call('drafts')).status,401);
 const first=await value('drafts',active,partial);
 const unchanged={...g,plans:{'mod-p02':{in:[],out:[]}}};
 const race=await Promise.all([call('drafts',active,unchanged),call('drafts',active,unchanged)]);
 assert.deepEqual(race.map(r=>r.status).sort(),[201,409]);
 const second=await race.find(r=>r.ok).json();
 const summaries=await value('drafts',active);
 assert.equal(summaries.length,2);
 const preview=summaries.find(row=>row.id===first.id);
 assert.equal(preview.cover,'Forest');
 assert.equal(preview.planCount,1);
 assert(!('deck' in preview||'plans' in preview||'invites' in preview));
 assert.equal((await value('drafts?id='+first.id,active)).plans['mod-p01'].note,'Privado');
 assert.deepEqual(await value('drafts',admin),[]);
 assert.equal((await call('drafts?id='+first.id,admin)).status,404);
 for(const method of ['PUT','DELETE'])assert.equal((await call('drafts',admin,{...g,...first},method)).status,409);
 assert.equal((await value('guides',active)).length,0);
 assert(!(await value('community')).some(d=>d.name===g.name));
 const lists=[];
 const emptySplit={...g,inPlans:true,plans:{'mod-p01':{play:null,draw:null}}};
 lists.push(await value('drafts',active,emptySplit));
 for(let i=1;i<4;i++)lists.push(await value('drafts',active,{...g,name:'Lista '+i}));
 const listRace=await Promise.all([call('drafts',active,g),call('drafts',active,g)]);
 assert.deepEqual(listRace.map(r=>r.status).sort(),[201,409]);
 lists.push(await listRace.find(r=>r.ok).json());
 assert.match((await listRace.find(r=>!r.ok).json()).error,/5 borradores sin emparejamientos/);
 const all=await value('drafts',active);
 assert.equal(all.length,7);
 assert.equal(all.filter(d=>d.planCount===0).length,5);
 assert.deepEqual(await value('drafts',admin),[]);
 const blocked=await call('drafts',active,{...partial,...lists[0]},'PUT');
 assert.equal(blocked.status,409);
 assert.match((await blocked.json()).error,/2 borradores con emparejamientos/);
 assert.deepEqual((await value('drafts?id='+lists[0].id,active)).plans,emptySplit.plans);
 assert.equal((await call('drafts',active,{...g,...first},'PUT')).status,409);
 lists[1]=await value('drafts',active,{...g,...lists[1],name:'Lista editada'},'PUT');
 const same=await value('drafts',active,{...unchanged,...second},'PUT');
 await value('drafts',active,same,'DELETE');
 const moved=await value('drafts',active,{...partial,...lists[0]},'PUT');
 lists[0]=await value('drafts',active,{...g,...moved},'PUT');
 Object.assign(second,await value('drafts',active,unchanged));
 for(const list of lists)await value('drafts',active,list,'DELETE');
 const edit=await value('drafts',active,{...g,...first},'PUT');
 assert.equal((await call('drafts',active,{...g,...first},'PUT')).status,409);
 assert.equal((await call('guides',active,{...partial,draftId:first.id,updated:edit.updated})).status,400);
 const publish={...g,draftId:edit.id,updated:edit.updated};
 assert.equal((await call('guides',admin,publish)).status,409);
 assert.equal((await call('guides',active,{...publish,updated:first.updated})).status,409);
 assert.equal((await value('drafts',active)).length,2);
 const published=await value('guides',active,publish);
 assert.equal((await call('guides',active,publish)).status,409);
 assert.equal((await value('guides',active)).length,1);
 assert.equal((await value('drafts',active)).length,1);
 await value('guides',active,{id:published.id},'DELETE');
 await value('drafts',active,second,'DELETE');
 assert.deepEqual(await value('drafts',active),[]);
 console.log('Private drafts: quota, isolation, unfinished plans, conflict checks, delete and atomic publish OK');
}
for(let i=0;i<11;i++)await value('guides',active,{...g,name:'Local '+i});
await value('guides',admin,{...g,name:'Other'});
const privateName=randomUUID();
await value('profile/decklist',active,{firstname:privateName,lastname:''});
async function all(path,session,size){
 const rows=[];
 let cursor;
 do{
  const res=await call(path+(path.includes('?')?'&':'?')+'limit='+size+(cursor?'&cursor='+cursor:''),session);
  assert.equal(res.status,200);
  const out=await res.json(),items=out.guides||out.rows||out;
  assert(items.length<=size);
  rows.push(...items);
  cursor=res.headers.get('X-Next-Cursor');
  assert(rows.length<500);
 }while(cursor);
 return rows;
}
const summaries=await all('community?summary=1&catalog=1','',3);
assert.equal(new Set(summaries.map(g=>g.id)).size,12);
assert.equal(summaries.length,12);
assert(summaries.every(g=>!('deck' in g||'plans' in g||'email' in g||'firstname' in g)));
assert(!JSON.stringify(summaries).includes(privateName));
assert.deepEqual((await value('community?id='+summaries[0].id))[0].deck,g.deck);
assert.equal((await all('guides',active,3)).length,11);
assert.equal((await all('guides',admin,2)).length,1);
assert.equal((await all('admin/users',admin,2)).flatMap(u=>u.guides).length,12);
assert.equal((await call('community?limit=999')).status,400);
assert.equal((await call('community?cursor=invalid')).status,400);
for(let i=0;i<5;i++){
 const id='test-'+i;
 db.prepare('INSERT INTO profiles(owner,name,public_id) VALUES(?,?,?)').run(id,'Tie',id);
 db.prepare('INSERT INTO follows VALUES(?,?)').run('legacy',id);
 db.prepare('INSERT INTO follows VALUES(?,?)').run(id,'legacy');
}
assert.equal(new Set((await all('players',active,2)).map(p=>p.id)).size,5);
const notices=await all('notifications',active,2);
assert.equal(notices.length,6);
assert.equal(new Set(notices.map(n=>n.id)).size,6);
await value('notifications',active,{id:notices[0].id,seen:true});
await value('notifications',active,{id:notices[1].id});
assert.equal((await value('notifications?count=1',active)).unread,5);
for(const who of [admin,active,active,''])await value('visit',who,{visit:randomUUID()});
assert.deepEqual((await all('admin/visits',admin,1)).map(r=>r.visits),[2,1,1]);
for(const [sql,index] of [
 ['SELECT id FROM guides ORDER BY created DESC,id DESC LIMIT 8','guide_page'],
 ["SELECT id FROM guides WHERE owner='legacy' ORDER BY created DESC,id DESC LIMIT 8",'owned_page'],
 ["SELECT id FROM notifications WHERE recipient='legacy' ORDER BY created DESC,id DESC LIMIT 80",'inbox_page']
])assert(db.prepare('EXPLAIN QUERY PLAN '+sql).all().some(p=>p.detail.includes(index)));
// Published user plans must remain complete, editable only by the owner and
// independent of optional identity details, even after cursor pagination.
const own=(await value('guides',active))[0];
const swaps={in:[{name:'Island',quantity:1}],out:[{name:'Forest',quantity:1}]};
const update={...own,expectedSavedAt:own.savedAt,owner:created.owner,email:privateName,
 deck:{...g.deck,sideboard:swaps.in},plans:{'mod-p01':{play:swaps,draw:{in:[],out:[]}}}};
assert.equal((await call('guides','',update,'PUT')).status,401);
assert.equal((await call('guides',admin,update,'PUT')).status,403);
assert.equal((await call('guides',admin,{id:own.id},'DELETE')).status,403);
assert.equal((await call('guides',active,{...update,plans:{'mod-p01':{in:[],out:swaps.out}}},'PUT')).status,400);
assert.equal((await call('guides',active,{...update,deck:{main:[{name:'Forest',quantity:61}],sideboard:[{name:'Island',quantity:15}]},plans:{'mod-p01':{in:[],out:swaps.out}}},'PUT')).status,400);
assert.equal((await call('guides',active,{...update,plans:{'mod-p01':{in:[{name:'Island',quantity:2}],out:[]}}},'PUT')).status,400);
await value('guides',active,update,'PUT');
assert.equal((await call('guides',active,{...update,plans:{}},'PUT')).status,409);
const [shared]=await value('community?id='+own.id);
assert.deepEqual(shared.plans,update.plans);
assert(!shared.mine&&!shared.owner&&!shared.email&&!shared.savedAt&&!JSON.stringify(shared).includes(privateName));
assert((await value('community?id='+own.id,active))[0].mine);
for(const interactive of [true,false]){
 const pdf=Buffer.from(guidePDF(guide(shared),interactive));
 assert(pdf.includes('%PDF-')&&!pdf.includes(privateName));
}
assert.equal((await value('community?summary=1&id='+own.id))[0].planCount,1);
await value('favorite',admin,{id:own.id,favorite:true});
await value('follow',admin,{id:own.id,follow:true});
await value('rating',admin,{id:own.id,score:5});
const lookup=global.fetch;
try{
 global.fetch=async path=>call(path.slice(5),admin);
 const list=await api('GET',null,'/api/community?summary=1&catalog=1&limit=2');
 assert.equal(list.guides.length,12);
 assert.equal(list.guides.filter(g=>g.following).length,11);
 assert.deepEqual(list.guides.filter(g=>g.favorite).map(g=>g.id),[own.id]);
 const summary=socialSummary(list.guides.map(guide));
 assert.equal(summary.recent.length,12);
 assert.equal(summary.ranking[0].count,11);
 assert.equal(summary.ranking[0].average,5);
 assert.equal((await api('GET',null,'/api/admin/users?limit=2')).find(u=>u.name==='Legacy').guides.length,11);
}finally{global.fetch=lookup}
for(const item of await all('notifications',active,2)){
 if(!notices.some(n=>n.id===item.id))await value('notifications',active,{id:item.id});
}
console.log('Public user plans, private fields, owner-only edits, conflicts, PDFs, favorites and rankings OK');
console.log('Keyset pagination, client merging, public summaries, isolation and query plans OK');

// Invitations are private until the recipient accepts. The creator retains ownership.
{
 const player=(await value('profile',admin)).id;
 const invitee=await value('register','',{name:'Partner',password:randomUUID()});
 const second=(await value('profile',invitee.session)).id;
 await value('follow',active,{playerId:player,follow:true});
 const source=await value('guides',active,{...g,invites:[player,second]});
 assert.equal(source.sent,1);
 const id=source.id,info=async token=>(await value('community?id='+id,token))[0];
 const members=()=>value('members?id='+id,active);
 const notice=async token=>(await all('notifications',token,1)).find(n=>n.guide===id);
 const first=await notice(admin);
 assert(first&&first.name==='Legacy'&&first.title===g.name);
 assert.equal((await value('notifications?count=1',admin)).unread,(await value('notifications',admin)).length);
 assert(!(await notice(invitee.session)));
 assert.equal((await value('coauthors')).length,0);
 assert(!(await info(admin)).shared);
 assert.equal((await call('guides',admin,{...g,id},'PUT')).status,403);
 assert.equal((await call('members?id='+id,admin)).status,403);
 const reply=(token,item,action)=>call('members',token,{invitation:item.id,action});
 assert.equal((await reply(active,first,'accept')).status,409);
 assert.equal((await reply(admin,first,'reject')).status,200);
 assert.equal((await members()).length,0);
 const sendSide=(id,playerId,token=active)=>call('shares',token,{id,playerId});
 assert.equal((await sendSide(id,player,'')).status,401);
 assert.equal((await sendSide(id,second)).status,404);
 assert.equal((await sendSide('draft-'+randomUUID(),player)).status,404);
 assert.equal((await sendSide('https://example.org',player)).status,404);
 assert.equal((await sendSide(id,player)).status,201);
 const received=(await all('notifications',admin,1)).find(n=>n.sharedSide===id);
 assert(received&&received.name==='Legacy'&&received.title===g.name&&received.score===null);
 assert(!(await value('notifications',invitee.session)).some(n=>n.sharedSide));
 assert.equal((await members()).length,0);
 assert(!(await info(admin)).shared);
 assert.equal((await call('guides',admin,{...g,id},'PUT')).status,403);
 await value('notifications',active,{id:received.id});
 assert((await value('notifications',admin)).some(n=>n.id===received.id));
 await value('notifications',admin,{id:received.id});
 assert(!(await value('notifications',admin)).some(n=>n.id===received.id));
 assert.equal((await sendSide('mod-d02',player)).status,201);
 const template=(await value('notifications',admin)).find(n=>n.sharedSide==='mod-d02');
 assert.equal(template.name,'Legacy');
 await value('notifications',admin,{id:template.id});
 console.log('Read-only shares: follow checks, public sides, templates, inbox isolation and no editing rights OK');
 assert.equal((await call('members',active,{id,playerId:second})).status,409);
 await value('members',active,{id,playerId:player});
 const next=await notice(admin);
 assert(next.id!==first.id);
 assert.equal((await call('members',active,{id,playerId:player})).status,409);
 assert.equal((await all('notifications',admin,1)).filter(n=>n.guide===id).length,1);
 assert.match(next.id,/^invite-[a-f0-9]{32}$/);
 assert.equal((await reply(admin,first,'accept')).status,409);
 await value('notifications',admin,{id:next.id,seen:true});
 assert.equal((await reply(admin,next,'accept')).status,200);
 assert(!(await notice(admin)));
 const access=await info(admin);
 assert(access.shared&&!access.mine&&access.savedAt);
 assert.equal((await call('members',admin,{id,playerId:second})).status,403);
 assert.equal((await call('guides',admin,{id},'DELETE')).status,403);
 await value('guides',admin,{...g,id,name:'Shared',expectedSavedAt:access.savedAt},'PUT');
 assert.equal((await info(active)).name,'Shared');
 assert((await info(active)).mine);
 assert.equal((await call('guides',active,{...g,id,expectedSavedAt:access.savedAt},'PUT')).status,409);
 await value('follow',active,{playerId:second,follow:true});
 await value('members',active,{id,playerId:second});
 assert.equal((await reply(invitee.session,await notice(invitee.session),'accept')).status,200);
 const authors=await all('coauthors','',1);
 assert.deepEqual(authors.map(p=>p.name).sort(),['Partner','Tester']);
 assert(authors.every(p=>p.guide===id&&!p.owner&&!p.email&&!p.invitation));
 await value('members',active,{id,invitation:next.id},'DELETE');
 assert.equal((await call('guides',admin,{...g,id,expectedSavedAt:(await info(active)).savedAt},'PUT')).status,403);
 assert.equal((await value('coauthors')).length,1);
 await value('guides',active,{id},'DELETE');
 assert.equal((await value('coauthors')).length,0);
 console.log('Shared plans: invitation privacy, rejection, acceptance, credits, conflicts and revocation OK');
}
{
 const message='Probar otra carta\n'+randomUUID();
 const send=(token,content=message,id=own.id)=>call('suggestions',token,{id,message:content,recipient:created.owner});
 assert.equal((await send('')).status,401);
 assert.equal((await send(active)).status,400);
 assert.equal((await send(admin,'   ')).status,400);
 assert.equal((await send(admin,'x'.repeat(2001))).status,400);
 assert.equal((await send(admin)).status,201);
 await value('rating',admin,{id:own.id,score:4});
 const inbox=await all('notifications',active,2);
 const note=inbox.find(n=>n.suggestion===message);
 assert(note&&note.name==='Tester'&&note.guide===own.id&&note.title===own.name);
 assert(inbox.some(n=>n.guide===own.id&&n.score===4&&!n.name));
 assert(!(await value('notifications',admin)).some(n=>n.suggestion===message));
 assert(!JSON.stringify(await value('community?id='+own.id)).includes(message));
 assert(!JSON.stringify(events).includes(message));
 await value('notifications',admin,{id:note.id});
 assert.equal((await value('notifications',active,{id:note.id,seen:true})).expiresIn,172800000);
 for(const n of inbox)if(n.guide===own.id)await value('notifications',active,{id:n.id});
 assert(!(await value('notifications',active)).some(n=>n.suggestion));
 console.log('Private suggestions, recipient isolation, rating updates and dismissal OK');
}
const privateText=randomUUID();
for(let i=0;i<5;i++)await value('feedback',active,{message:privateText});
assert.equal((await call('feedback',active,{message:privateText})).status,429);
const minute=60000,base=now;
now+=29*minute;
assert(await profile(admin));
now+=minute;
assert(!await profile(admin));
const passive=(await signin()).session;
now+=90*minute-1;
await value('activity',active,{});
await value('notifications?count=1',passive);
now+=31*minute;
assert(!await profile(passive));
assert(await profile(active));
for(let h=3;h<12;h++){
 now=base+h*60*minute;
 await value('activity',active,{});
}
now=base+12*60*minute;
assert(!await profile(active));
now=base+48*60*minute;
const fresh=(await signin()).session;
assert.equal((await value('notifications?count=1',fresh)).unread,4);
assert.equal((await all('notifications',fresh,1)).length,4);
await value('logout',fresh,{});
assert(!await profile(fresh));
for(const type of ['register','login','session','logout','profile/password','admin/activation','admin/users:read','authorization','rate_limit'])
 assert(events.some(e=>e.category===type),type);
for(const reason of ['idle','absolute'])assert(events.some(e=>e.reason===reason&&e.outcome==='expired'));
const logs=JSON.stringify(events);
for(const v of [privateName,privateText,legacy,salt,upgraded.verifier,active,admin,strong,adminKey,weak,avatar,banner])
 assert(!logs.includes(v));
assert(events.every(e=>Object.keys(e).every(k=>['utc','category','actor','outcome','reason','correlation'].includes(k))));
const headers=(await worker.fetch(new Request('https://test.site/'),env)).headers;
assert(headers.has('Content-Security-Policy-Report-Only')&&!headers.has('Strict-Transport-Security'));
assert.equal(headers.get('Referrer-Policy'),'no-referrer');
db.close();
console.log('Idle vs absolute expiry, notification retention, redacted events and headers OK');
