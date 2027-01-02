import {DatabaseSync} from 'node:sqlite';
import {readFileSync as read} from 'node:fs';
import {runInThisContext} from 'node:vm';
import assert from 'node:assert/strict';
import worker from './dist/server/index.js';
const db=new DatabaseSync(':memory:');
db.exec(read('drizzle/0000_guides.sql','utf8'));
db.exec(read('drizzle/0001_profiles.sql','utf8'));
db.exec(read('drizzle/0002_community.sql','utf8'));
db.prepare('INSERT INTO profiles(owner,name) VALUES(?,?)').run('pre-migration','Antes');
db.exec(read('drizzle/0003_profile_details.sql','utf8'));
db.exec(read('drizzle/0004_follows.sql','utf8'));
db.exec(read('drizzle/0005_ratings.sql','utf8'));
db.exec(read('drizzle/0006_catalog_views.sql','utf8'));
db.exec(read('drizzle/0007_site_banner.sql','utf8'));
db.exec(read('drizzle/0008_site_visits.sql','utf8'));
db.exec(read('drizzle/0009_avatars.sql','utf8'));
db.exec(read('drizzle/0010_feedback.sql','utf8'));
db.exec(read('drizzle/0011_notifications.sql','utf8'));
db.exec(read('drizzle/0012_favorites.sql','utf8'));
db.exec(read('drizzle/0013_portrait_notices.sql','utf8'));
db.exec(read('drizzle/0014_welcome_notices.sql','utf8'));
db.exec(read('drizzle/0015_notice_views.sql','utf8'));
db.exec(read('drizzle/0016_decklist_names.sql','utf8'));
db.exec(read('drizzle/0017_security.sql','utf8'));
db.exec(read('drizzle/0018_collaboration.sql','utf8'));
db.exec(read('drizzle/0019_suggestions.sql','utf8'));
db.exec(read('drizzle/0020_post_likes.sql','utf8'));
db.exec(read('drizzle/0021_feedback_replies.sql','utf8'));
db.exec(read('drizzle/0022_feedback_threads.sql','utf8'));
db.exec(read('drizzle/0023_private_drafts.sql','utf8'));
db.exec(read('drizzle/0024_active_minutes.sql','utf8'));
db.exec(read('drizzle/0025_tournaments.sql','utf8'));
db.exec(read('drizzle/0026_tournament_rounds.sql','utf8'));
db.exec(read('drizzle/0027_tournament_format.sql','utf8'));
db.exec(read('drizzle/0028_tournament_cover.sql','utf8'));
db.exec(read('drizzle/0029_tournament_print.sql','utf8'));
db.exec(read('drizzle/0030_tournament_decks.sql','utf8'));
db.exec(read('drizzle/0031_side_shares.sql','utf8'));
db.exec(read('drizzle/0032_removed_decks.sql','utf8'));
db.exec(read('drizzle/0033_tournament_deck_format.sql','utf8'));
db.exec(read('drizzle/0034_tournament_lists.sql','utf8'));
const env={IDENTITY_MODE:'platform',TRUST_PROXY:'cloudflare',audit:()=>{},DB:{batch(stmts){
 db.exec('BEGIN');try{const out=stmts.map(s=>s.run());db.exec('COMMIT');return out}
 catch(e){db.exec('ROLLBACK');throw e}
},prepare(q){return {bind(...v){return {all:()=>({results:db.prepare(q).all(...v)}),run:()=>db.prepare(q).run(...v)}}}}}};
const request=(user,method='GET',body,origin='https://test.site',path='/api/guides',cookie='')=>worker.fetch(new Request('https://test.site'+path,{method,headers:{cookie,'oai-authenticated-user-id':user,Origin:origin,'Content-Type':'application/json'},body:JSON.stringify(body)}),env);
global.history={replaceState(_,title,url){location.hash=url}};global.window=global;global.location={hash:''};global.scrollTo=()=>{};
let nodes=[];
function node(tag){const n={tag,c:[],classList:{add(){},remove(){}},style:{setProperty(k,v){this[k]=v}},append(...x){this.c.push(...x)},prepend(x){this.c.unshift(x)},focus(){},select(){},showModal(){},close(){this.onclose?.()},remove(){},replaceChildren(...children){this.c=children},setAttribute(){},removeAttribute(){},querySelector(t){return nodes.find(x=>x.tag===t)}};nodes.push(n);return n}
const root=node('main');
global.document={body:node('body'),createElement:node,getElementById:t=>t==='app'?root:node(t),querySelector:t=>t==='dialog'?null:t==='.brand svg'?{cloneNode:()=>node('svg')}:{}};
let cookie='';
global.fetch=async(path,opt={})=>{
 const r=await request('',opt.method,opt.body&&JSON.parse(opt.body),undefined,path,cookie);
 if(r.headers.has('set-cookie'))cookie=r.headers.get('set-cookie').split(';')[0];
 return r;
};
for(const file of ['data','catalog','names','tokens','model','import','pdf','metagame','results','pioneer','templates','deck-templates','challenges','app'])runInThisContext(read('docs/'+file+'.js','utf8'));
await new Promise(r=>setTimeout(r,10));
const sampleTokens=deckTokens({main:[{name:'Thraben Inspector',quantity:4}],sideboard:[{name:'Novice Inspector',quantity:2}]});
assert.equal(sampleTokens.length,1);
assert.equal(sampleTokens[0].title,'Clue');
assert.deepEqual(sampleTokens[0].sources.map(s=>s.zone),['Mainboard','Sideboard']);
assert(deckTokens({main:[],sideboard:[{name:'Ajani, Nacatl Pariah'}]}).some(t=>t.title==='Cat Warrior'));
assert.deepEqual(deckTokens({main:[{name:'Lightning Bolt'}],sideboard:[]}),[]);
const by=t=>nodes.filter(n=>n.tag===t);
function checkTxt(deck,ownerId){
 const bar=by('div').find(n=>n.className==='list-actions'),actions=bar.c;
 assert.equal(actions.length,ownerId?3:2);
 if(ownerId){
  assert.equal(actions[2].textContent,'Editar lista');
  assert.equal(actions[2].href,'#editar/'+ownerId);
 }
 assert.equal(actions[0].textContent,'Descargar');
 assert.equal(root.c[root.c.indexOf(bar)+1].className,'list-display');
 assert.equal(root.c[root.c.indexOf(bar)+2].className,'plans deck-list');
 actions[0].onclick();
 const options=by('dialog').at(-1).c.slice(1,-1);
 assert.deepEqual(options.map(n=>n.textContent),['Descargar TXT']);
 assert.equal(actions[1].textContent,'Exportar a decklist.org');
 const [link]=options;
 assert(link.download.endsWith('.txt'));
 link.onclick();
 assert(link&&link.textContent.includes('Descargar TXT'));
 const raw=decodeURIComponent(link.href.split(',')[1]);
 assert.deepEqual(parseDeckText(raw),deck);
}
function visit(hash){nodes=[];location.hash='#'+hash;return onhashchange()}
const profile=(u,name)=>request(u,name?'POST':'GET',name?{name}:undefined,undefined,'/api/profile');
assert.equal((await profile('')).status,200);
assert.equal((await (await profile('pre-migration')).json()).created,null);
{
 const notices=(method='GET',body)=>request('pre-migration',method,body,undefined,'/api/notifications');
 const [item]=await (await notices()).json();
 assert(item.portrait && item.unread);
 assert(db.prepare("SELECT jpeg FROM avatars WHERE owner='pre-migration'").get().jpeg.startsWith('/9j/'));
 assert.equal((await notices('POST',{id:item.id})).status,200);
 assert.deepEqual(await (await notices()).json(),[]);
}
assert.equal((await profile('pre-migration','Después')).status,403);
assert.equal((await (await profile('pre-migration')).json()).name,'Antes');
assert.equal((await (await profile('pre-migration')).json()).created,null);
assert.equal((await profile('a')).status,200);
assert.equal((await request('a')).status,403);
assert(by('a').some(a=>a.textContent==='Registrarse'));
const [betaPill,headline,guestCreate,subtitle]=by('div').filter(n=>n.className==='poster').at(-1).c;
assert.equal(subtitle.textContent,'Descárgala directamente en PDF interactivo para tu móvil o para imprimir.');
assert.equal(betaPill.textContent,'Fase beta');
assert.equal(betaPill.tag,'span');
assert.equal(guestCreate.href,'#registro/crear');
assert.equal(guestCreate.textContent,'Crear Sideboard');
assert.equal(headline.textContent+headline.c[0].textContent,'Crea tu guía de side personalizada');
assert(!by('a').some(a=>a.href==='#crear'));
assert(!by('button').some(b=>b.textContent==='Mis Sideboards'));
visit('crear');
assert.equal(by('textarea').length,0);
assert(!by('button').some(b=>b.textContent==='Mis Sideboards'));
visit('comparar/rakdos');
assert(!by('input').some(i=>i.type==='password'));
assert(by('h1').some(h=>h.textContent==='Comparar Sideboards'));
{
 const source={id:'a',name:'abcdefghij',format:'Modern'};
 const choices=comparisonChoices(source,[source,{...source,id:'b',name:'abcdefgxyz',author:'Otra',format:'Legacy'},
  {...source,id:'c',name:'abcdefwxyz',mine:true},{...source,id:'d',name:'Copia de ABCDEFGHIJ v2'},
  {...source,id:'e',template:true}]);
 assert.deepEqual(choices.map(x=>[x.deck.id,x.score]),[['d',100],['b',70]]);
 assert(!similarArchetypes('abcdefghij','abcdefgxyz'));
}
visit('registro');
by('input')[0].value=' Alicia ';
assert.deepEqual(by('input').map(i=>i.type),['text','password','file']);
assert.equal(by('button').filter(b=>b.className==='avatar-option').length,6);
by('input')[1].value='local-test-password';
await by('form')[0].onsubmit({preventDefault(){}});
assert.equal((await api('GET',null,'/api/profile')).name,'Alicia');
assert.equal(location.hash,'formato/modern');
assert.equal(favoriteFormat([{format:'Pauper'},{format:'Legacy'},{format:'Legacy'}]),'Legacy');
assert.equal(favoriteFormat([{format:'Pauper'},{format:'Legacy'}]),'Pauper');
const firstProfile=await api('GET',null,'/api/profile');
assert(firstProfile.created>0&&firstProfile.created<=Date.now());
assert.equal(firstProfile.email,null);
const savedPortrait=()=>db.prepare('SELECT jpeg FROM avatars JOIN profiles USING(owner) WHERE name=?').get('Alicia').jpeg;
const initialPortrait=savedPortrait();
assert(initialPortrait.startsWith('/9j/')&&read('drizzle/0013_portrait_notices.sql','utf8').includes(initialPortrait));
{
 const inbox=()=>api('GET',null,'/api/notifications');
 const items=await inbox();
 assert.deepEqual(items.map(i=>i.id),['welcome']);
 assert(items[0].unread && items[0].expiresIn===null);
 const seen=()=>api('POST',{id:'welcome',seen:true},'/api/notifications');
 assert.equal((await seen()).expiresIn,172800000);
 db.exec('UPDATE welcome_notices SET seen_at=seen_at-86400000');
 assert((await seen()).expiresIn<=86400000);
 assert.equal((await api('GET',null,'/api/notifications?count=1')).unread,1);
 await api('POST',{id:'welcome'},'/api/notifications');
 assert.deepEqual(await inbox(),[]);
}
visit('perfil');
{
 const top=root.c.find(n=>n.className==='profile-top');
 assert.equal(top.c.at(-1).textContent,'Cerrar sesión');
 assert(root.c.indexOf(top)<root.c.findIndex(n=>n.className==='profile-banner'));
}
assert.deepEqual(by('dd').slice(0,3).map(n=>n.textContent),['0','Sin definir','Sin configurar']);
assert.deepEqual(by('input').map(n=>n.name),['firstname','lastname','currentPassword','newPassword','confirmation']);
await assert.rejects(api('POST',{name:'Nuevo',cover:'Fatal Push'},'/api/profile'));
assert.deepEqual(await api('GET',null,'/api/profile'),firstProfile);
by('button').find(n=>n.className==='edit-profile-cover').onclick();
assert.equal(by('input').length,6);
const coverInput=by('input').at(-1);
coverInput.value='Lightning Bolt';coverInput.oninput();
await by('form').at(-1).onsubmit({preventDefault(){}});
assert.equal((await api('GET',null,'/api/profile')).cover,'Lightning Bolt');
assert.equal((await (await profile('pre-migration')).json()).cover,null);
await assert.rejects(api('POST',{name:'Alicia',cover:42},'/api/profile'));
const prior=cookie;
{
 const own=draftPrefix(firstProfile.id)+'new',other=draftPrefix('other')+'new';
 const memory=new Map([[own,'draft'],[other,'draft'],['unrelated','data']]);
 global.localStorage={get length(){return memory.size},key:i=>[...memory.keys()][i],removeItem:key=>memory.delete(key)};
 location.replace=()=>{};
 global.confirm=()=>true;
 await visit('perfil');
 assert(by('button').some(b=>b.textContent==='Borrar mis borradores'));
 await by('button').find(b=>b.textContent==='Cerrar sesión').onclick();
 assert.deepEqual([...memory.keys()],[other,'unrelated']);
 delete global.localStorage;
 delete global.confirm;
 delete location.replace;
}
assert.equal((await (await request('','GET',undefined,undefined,'/api/profile',prior)).json()).name,null);
await assert.rejects(api('POST',{login:'Alicia',password:'incorrect-password'},'/api/login'));
await api('POST',{login:'Alicia',password:'local-test-password'},'/api/login');
assert(by('h1').some(a=>a.textContent==='Alicia'));
assert.equal(savedPortrait(),initialPortrait);
assert.deepEqual(await api('GET',null,'/api/profile'),{...firstProfile,cover:'Lightning Bolt'});
assert.equal((await (await profile('b')).json()).name,null);
assert.equal((await profile('b','Bruno')).status,200);
visit('mis-guias');
assert.deepEqual(formats,['Modern','Modern15','Legacy','Pauper','Premodern','Pioneer','Standard']);
assert.deepEqual(by('div').filter(n=>['filters signed','order'].includes(n.className)).flatMap(n=>n.c.map(b=>b.textContent)),[...formats.map(formatLabel),'Mis Sideboards']);
assert(by('a').some(a=>a.textContent==='Crear sideboard +'&&a.href==='#crear'));
assert(by('div').some(n=>n.className==='poster'));
assert.equal(by('a').filter(a=>a.className==='hero').length,0);
visit('');
const announcements=document.body.c.filter(n=>n.className==='announcements');
assert.equal(announcements.length,1);
assert(announcements[0].c.some(b=>b.textContent==='Feedback y errores'));
const signedPoster=by('div').find(n=>n.className==='poster');
assert.deepEqual(signedPoster.c.map(n=>n.tag),['span','h1','a','p']);
assert.equal(signedPoster.c[2].textContent,'Crear Sideboard');
const library=runInThisContext('imported');
assert.equal(library.length,39);
assert(!library.some(d=>d.id==='mod-d09'));
assert.equal((await request('')).status,401);
assert.equal((await request('a','POST',{},'https://other.site')).status,403);
assert.equal((await request('b','POST',{})).status,400);
for(let i=0;i<62;i++)assert.equal((await worker.fetch(new Request('https://test.site/art/'+i+'.webp'),env)).status,200);
const peerDeck={id:'mine',name:'Rakdos Midrange',format:'Modern'};
const peerList=(id,name,format='Modern')=>({id,name,format,data:{matchups:[
 {name:'Boros Energy',in:[{quantity:3}]},{name:'Affinity',in:[{quantity:3}]},
 {name:'Test',in:id==='a'?[]:[{quantity:5}]},{name:'Pending',pending:true,in:[]}
]}});
const peerResult=communityStats(peerDeck,[{name:'Boros Energy',count:3},{name:'Affinity',count:10},{name:'Test',count:1},{name:'Pending',count:7}],[
 peerList('mine','Rakdos Midrange'),peerList('a','Copia de Rakdos Midrange v2'),
 peerList('b','Rakdos Midrang'),peerList('c','Rakdos Midrange','Legacy'),peerList('d','Rakdos Burn')
]);
assert.equal(peerResult.lists,2);
assert.deepEqual(peerResult.rows.map(r=>r.average),[3,3,2.5]);
assert.deepEqual(peerResult.rows.map(r=>r.similarity),[1,0.3,0.4]);
assert.equal(peerResult.count,14/3);
assert.equal(communityStats(peerDeck,[],[]).similarity,null);
const comparisonPlans=[
 {plan:{in:[{name:'Lightning Bolt',quantity:2}],out:[{name:'Fatal Push',quantity:2}]}},
 {plan:{in:[],out:[]}}
];
const thisPlan={in:[{name:'Thoughtseize',quantity:1}],out:[{name:'Fatal Push',quantity:1}]};
assert.deepEqual(peerCards(thisPlan,comparisonPlans,'in').map(c=>[c.name,c.count,c.average,c.used]),[['Thoughtseize',1,0,0],['Lightning Bolt',0,1,1]]);
assert.deepEqual(peerCards(thisPlan,comparisonPlans,'out').map(c=>[c.count,c.average,c.used]),[[1,1,1]]);
assert.equal(peerCards(thisPlan,comparisonPlans.slice(0,1),'out')[0].average,2);
const sampleStats=sideboardStats({deck:{main:[{name:"A"},{name:"B"}],sideboard:[{name:"A"},{name:"C"}]},matchups:[{name:"Pending",pending:true},{name:"Zero",in:[],out:[]},{name:"One",in:[{name:"A",quantity:2}],out:[{name:"B",quantity:2}]}]});
assert.deepEqual(sampleStats.outgoing.map(c=>[c.name,c.count,c.plans]),[["B",2,1],["A",0,0]]);
assert.deepEqual(sampleStats.incoming.map(c=>[c.name,c.count,c.plans]),[["A",2,1],["C",0,0]]);
assert.deepEqual(sampleStats.opponents.map(m=>m.count),[2,0]);
let plans=0,rows=0;
for(const d of [{id:'rakdos',name:'Rakdos Midrange',format:'Modern',data:SIDEBOARD_DATA},...library]){
 const fixture=deckTemplates.find(t=>t.id===d.id);
 const original=fixture.data;
 // Exercise the archived populated plans through the same full rendering suite.
 fixture.template=false;fixture.data=d.data;
 visit(d.id);
 assert.equal(d.data.matchups.length,20);
 assert(!by('h2').some(h=>h.textContent.startsWith('Emparejamientos (')));
 assert(by('button').some(b=>b.className==='pdf-download'));
 assert(Buffer.from(guidePDF(d)).toString('latin1').includes('/Count 1 /Kids'));
 assert(Buffer.from(guidePDF(d)).toString('latin1').includes('/MediaBox [0 0 595.28 841.89]'));
 assert.equal(by('img')[0].src,fixture.art);
 assert.equal(by('img').length,1+d.data.matchups.reduce((n,m)=>n+1+m.in.length+m.out.length,0));
 assert(!by('a').some(a=>a.textContent?.startsWith('Metajuego · ')));
 assert(Buffer.from(guidePDF(d,true)).toString('latin1').includes('/Count 21 /Kids'));
 if(d.id==='rakdos'){
  const image={w:4,h:3,bytes:'\xff\xd8\xff\xd9'},first=d.data.matchups[0];
  const art=new Map([[d,image],[first,image],[first.in[0].name,image],[first.out[0].name,image]]);
  const pdf=Buffer.from(guidePDF(d,true,art)).toString('latin1');
  assert.equal(pdf.match(/\/Subtype \/Image/g).length,1);
  assert(pdf.match(/\/Im1 Do/g).length>=25);
  assert.equal(pdf.match(/c h W n/g).length,pdf.match(/\/Im1 Do/g).length);
  assert.equal(pdf.match(/\/Subtype \/Link/g).length,80);
  assert.deepEqual(guidePDF(d,false,art),guidePDF(d));
 }
 const covers=by('a').filter(a=>a.className==='match').map(a=>a.c[0].src);
 assert(by('a').some(a=>a.href==='#'+d.id+'/stats'));
 visit(d.id+'/stats');
 const stats=sideboardStats(d.data);
 assert.equal(by('ol').length,3);
 const visible=[stats.incoming,stats.outgoing,stats.opponents].map(rows=>rows.filter(r=>r.count>0));
 assert.deepEqual(by('ol').map(list=>list.c.length),visible.map(rows=>rows.length));
 const chart=by('ol')[2];
 assert.deepEqual(chart.c.map(row=>row.c[0].style['--height']),visible[2].map(m=>m.count/visible[2][0].count));
 assert.equal(by('div').filter(n=>n.className==='stat-bar').length,visible.flat().length);
 assert.equal(by('ol')[0].c[0].c[0].style['--tone'],'hsl(112 90% 64%)');
 assert.equal(by('ol')[1].c[0].c[0].style['--tone'],'hsl(0 90% 64%)');
 assert.equal(stats.incoming.length,d.data.deck.sideboard.length);
 assert.equal(stats.incoming.reduce((s,c)=>s+c.count,0),d.data.matchups.reduce((s,m)=>s+totalCards(m.in),0));
 assert.equal(stats.outgoing.length,d.data.deck.main.length);
 assert.equal(stats.opponents.length,20);
 assert.equal(stats.outgoing.reduce((s,c)=>s+c.count,0),d.data.matchups.reduce((s,m)=>s+totalCards(m.out),0));
 for(const ranks of [stats.incoming,stats.outgoing,stats.opponents])assert(ranks.every((r,i)=>!i||r.count<=ranks[i-1].count));
 visit(d.id+'/lista');checkTxt(d.data.deck);
 const exportURL=new URL(decklistURL(d));
 assert.equal(exportURL.origin,'https://decklist.org');
 assert.equal(exportURL.searchParams.get('deckname'),d.name);
 assert.deepEqual(parseDeckText(exportURL.searchParams.get('deckmain'),exportURL.searchParams.get('deckside')),d.data.deck);
 assert(by('details').some(n=>n.className.includes('token-picker')));
 assert.deepEqual(by('h1')[0].c.map(n=>n.textContent),[d.name]);
 assert.equal(by('div').filter(n=>n.className==='card-rows').length,2);
 const links=by('a').filter(a=>a.className==='list-card');
 const groups=[...cardGroups(d.data.deck.main),...cardGroups(d.data.deck.sideboard)];
 const cards=groups.flatMap(g=>g.cards);
 assert.equal(cards.length,d.data.deck.main.length+d.data.deck.sideboard.length);
 assert.deepEqual(by('h3').map(h=>h.textContent),groups.map(g=>g.title+' ('+totalCards(g.cards)+')'));
 assert(!groups.some(g=>g.title==='Otras cartas'));
 if(d.id==='mod-d01')assert.deepEqual(cardGroups(d.data.deck.main).map(g=>[g.title,totalCards(g.cards)]),[['Criaturas',28],['Instantáneos',7],['Encantamientos',4],['Tierras',22]]);
 assert.equal(links.length,cards.length);
 links.forEach((a,i)=>{
   assert.equal(a.c[2].textContent,cards[i].name);
   assert.equal(a.c[1].textContent,cards[i].quantity+'×');
   assert.match(a.href,/^https:\/\/scryfall\.com\/card\/[^/]+\/[^/]+\//);
   assert(a.c[0].src);
   rows++;
 });
 if(d.id==='rakdos'){
   const a=links[0];
   global.innerWidth=1280;global.innerHeight=800;
   a.isConnected=true;a.getBoundingClientRect=()=>({top:120,left:40,width:530,height:60});
   a.onpointerenter({pointerType:'mouse',clientX:80,clientY:100});
   a.onpointermove({pointerType:'mouse',clientX:120,clientY:120});
   await new Promise(r=>setTimeout(r,140));
   const img=by('img').at(-1);
   assert.equal(img.className,'floating-card');
   assert(img.src.includes('/large/front/'));
   assert.equal(img.style.left,'136px');
   assert.equal(img.style.top,'12px');
   a.onpointermove({pointerType:'mouse',clientX:1260,clientY:790});
   assert.equal(parseFloat(img.style.left)+335,1244);
   assert(parseFloat(img.style.top)+335*680/488<=789);
   a.onpointermove({pointerType:'mouse',clientX:400,clientY:400});
   assert.equal(img.style.left,'416px');
   assert.equal(parseFloat(img.style.top)+335*680/488/2,400);
   img.remove=()=>{img.removed=true};
   a.onpointerleave();assert(img.removed);
   a.onpointerdown({pointerType:'touch'});
   a.onclick({preventDefault(){}});
   assert.equal(by('dialog').at(-1).c[2].href,a.href);
   const [summary,view]=by('div').find(n=>n.className==='list-display').c;
   assert.equal(summary.c[2].textContent,'Total · '+totalCards(cards));
   assert.deepEqual(view.c.map(n=>n.textContent),['Lista','Stacks']);
   view.c[1].onclick();
   assert.equal(by('a').filter(n=>n.className==='stack-card').length,cards.length);
   assert(!by('div').some(n=>n.className==='stack-tools'));
   view.c[0].onclick();
   assert.equal(by('div').find(n=>n.className==='plans deck-list').c.length,2);
 }
 for(const m of d.data.matchups){
  visit(d.id+'/'+m.id);plans++;
  assert.equal(totalCards(m.in),totalCards(m.out));
  if(!m.in.length)assert(by('small').some(a=>a.textContent.startsWith('Sin cambios')));
  assert.equal(by('p').length,0);
  assert(!by('h2').some(h=>h.textContent==='Plan de partida'));
  const swaps=by('div').find(n=>n.className==='plans swaps');
  assert.deepEqual(swaps.c.map(n=>n.className||n.tag),['in','svg','out']);
  for(const [section,items] of [[swaps.c[0],m.in],[swaps.c[2],m.out]]){
   assert.equal(Number(section.c[0].c[0].textContent),totalCards(items));
   assert.equal(section.c.length,items.length+1);
   items.forEach((card,i)=>{
    const row=section.c[i+1].c[0].c[0];
    assert.equal(row.className,'stack-card');
    assert.equal(row.c[0].textContent,String(card.quantity));
    assert.equal(row.c[1].alt,card.name);
    assert.match(row.c[1].src,/\/normal\//);
   });
  }
  const banner=by('div').find(n=>n.className==='hero deck-banner rival-banner');
  assert.equal(banner.c[0].src,fixture.art);
  assert.equal(banner.c[2].src,covers[d.data.matchups.indexOf(m)]);
  assert.equal(banner.c[1].c.map(n=>n.textContent).join(''),d.name+' VS '+m.name);
  assert.equal(by('button').length,0);
  assert(!by('a').some(a=>a.textContent==='Editar emparejamiento'));
  for(const [k,z] of [['in','sideboard'],['out','main']])for(const c of m[k])assert(d.data.deck[z].find(x=>x.name===c.name)?.quantity>=c.quantity);
  assert.equal(by('img').length,2+m.in.length+m.out.length);
  assert(by('img').every(img=>/^(https:\/\/cards.scryfall.io\/|art\/\d+)/.test(img.src)));
 }
 fixture.template=true;fixture.data=original;
}
function createSide(){
 visit('crear');
 assert(by('button').some(b=>b.textContent==='Añadir amigos al side'));
 const next=by('button').find(b=>b.textContent==='Siguiente');
 const cards=by('button').filter(b=>b.className==='format-card');
 assert.deepEqual(cards.map(b=>b.value),formats);
 assert(next.disabled);
 const field=by('input')[0];field.value='Mi mazo';field.oninput();
 assert(next.disabled);
 cards[0].onclick();assert(!next.disabled);
 nodes=[];next.onclick();
 assert.equal(by('input')[0].value,'Mi mazo');
 assert.deepEqual(by('button').filter(n=>n.className==='deck-format').map(n=>n.value),formats);
}
createSide();
const coverButton=()=>by('button').find(n=>n.className==='deck-cover choose-print');
assert.equal(coverButton().title,'Elige una carta de tu lista para la portada');
const templatePicker=by('details').find(n=>n.className==='stock-picker');
const importsBox=by('div').find(n=>n.className==='deck-imports');
const importToggle=by('button').find(n=>n.className==='imports-toggle');
const metadataBox=by('div').find(n=>n.className==='deck-metadata');
assert.equal(importToggle.textContent,'Más opciones');
const formatChoices=metadataBox.c[0].c;
assert.deepEqual(formatChoices.map(n=>n.value),formats);
assert(!importsBox.hidden&&metadataBox.hidden&&!importToggle.hidden);
assert.equal(by('h1')[0].c[0],by('input')[0]);
importToggle.onclick();
assert(!metadataBox.hidden);
by('input')[0].value='';by('input')[0].oninput();
assert(!templatePicker.hidden);
assert.equal(templatePicker.c[0].textContent,'Nueva plantilla');
assert.equal(by('details').find(n=>n.className.includes('paste')).c[0].textContent,'Importar una lista de texto');
templatePicker.open=true;templatePicker.ontoggle();

for(const f of formats){
 formatChoices.find(option=>option.value===f).onclick();
 const count=f==='Modern15'?10:20;
 assert(!templatePicker.hidden);
 assert.equal(templatePicker.c[1].c.length,count);
 for(const [i,choice] of templatePicker.c[1].c.entries()){
  const lines=choice.c[2].c,t=stockDecks[f][i];
  assert.equal(lines.length,2);
  assert.equal(lines[0].textContent,t.name);
  assert(lines[1].textContent.startsWith(t.place+' · '));
  assert(!/#\d+|\d{4}[/-]\d{2}[/-]\d{2}|\bMTGO\b/.test(lines[1].textContent));
  if(t.event.startsWith('MTGO '))assert.equal(lines[1].textContent,t.place+' · '+t.event.split(' #')[0].slice(5));
 }
 // Stock templates are curated separately from the rolling ranking.
 assert.equal(new Set(stockDecks[f].map(t=>t.name)).size,count);
 for(const t of stockDecks[f]){
  checkDeck(t.deck);assert.equal(totalCards(t.deck.sideboard),15);
  assert(t.deck.main.some(c=>c.name===t.cover));
  if(f==='Modern15'){
   assert(t.url.startsWith('https://www.mtgtop8.com/event?'));
   assert(t.date.startsWith('2015-'));
  }else{
   assert(t.url.startsWith('https://mtgdecks.net/'+f+'/'));
   assert(t.place==='1.º'||/challenge/i.test(t.event));
  }
  assert(read('docs/'+t.art).length);
  for(const rows of Object.values(t.deck)){
   assert.equal(new Set(rows.map(c=>c.name)).size,rows.length);
   for(const c of rows)assert(known.has(normalize(c.name))&&c.quantity>0);
  }
 }
}
formatChoices[0].onclick();
importToggle.onclick();
assert(metadataBox.hidden&&!importToggle.hidden);
importToggle.onclick();
assert(!metadataBox.hidden);
templatePicker.c[1].c[0].onclick();
assert(importsBox.hidden&&metadataBox.hidden&&!importToggle.hidden);
importToggle.onclick();
assert(!importsBox.hidden&&!metadataBox.hidden);
assert.equal(by('input')[0].value,stockDecks.Modern[0].name);
assert.equal(coverButton().value,stockDecks.Modern[0].cover);
assert(!by('a').some(a=>a.href===stockDecks.Modern[0].url));
assert(by('details').every(d=>d.className.includes('stock-picker')));
const editorTotal=()=>by('div').find(n=>n.className==='deck-summary').c.at(-1).textContent;
assert.equal(editorTotal(),'Total · '+(totalCards(stockDecks.Modern[0].deck.main)+15));
const editorTypes=()=>by('div').find(n=>n.className==='deck-summary').c[0].c.map(item=>[item.c[1],Number(item.c[0].textContent)]);
assert.deepEqual(editorTypes(),cardGroups(stockDecks.Modern[0].deck.main).map(({title,cards})=>[title,totalCards(cards)]));
const viewPicker=by('div').find(s=>s.className==='board-toggle deck-view');
assert.deepEqual(viewPicker.c.map(b=>b.textContent),['Lista','Stacks']);
assert(by('div').some(n=>n.className==='plans deck-list'));
viewPicker.c[1].onclick();
const stacks=by('div').find(n=>n.className==='deck-stacks');
assert.equal(stacks.c.at(-1).className,'card-stack sideboard');
assert.equal(stacks.c.at(-1).c[0].c[0].textContent,'15');
const quickTools=stacks.c.at(-1).c[1].c[1];
assert.equal(quickTools.className,'stack-tools');
assert.deepEqual(quickTools.c.map(n=>n.className),['stack-step','choose-print','stack-step']);
assert.equal(quickTools.c[2].disabled,true);
assert.equal(stacks.c.filter(g=>g.className==='card-stack main').length,cardGroups(stockDecks.Modern[0].deck.main).length);
viewPicker.c[0].onclick();
const editorPanels=by('div').find(n=>n.className==='plans deck-list').c;
assert.deepEqual(editorPanels.map(panel=>panel.className),['board main','board side']);
for(const panel of editorPanels){
 const board=panel.c.find(n=>n.className==='card-rows');
 const card=board.c.find(r=>r.className==="edit-row").c[0];
 card.isConnected=true;
 card.onpointerenter({pointerType:"mouse",clientX:120,clientY:100});
 await new Promise(r=>setTimeout(r,140));
 const preview=by("img").at(-1);
 assert.equal(preview.className,"floating-card");
 assert.equal(preview.alt,card.c[1].textContent);
 card.onpointerleave();
}
assert(by('h2').some(h=>h.textContent==='Sideboard · 15'));
global.confirm=()=>false;
templatePicker.c[1].c[1].onclick();
assert.equal(by('input')[0].value,stockDecks.Modern[0].name);
createSide();
assert.deepEqual(mainboardSummary([{name:'Forest',quantity:22},{name:'Lightning Bolt',quantity:4},{name:'Baleful Strix',quantity:3},{name:'Thought-Knot Seer',quantity:2}]),
 {creatures:5,spells:4,lands:22,total:31,colors:{W:0,U:3,B:3,R:4,G:0}});
const btn=t=>by('button').find(b=>b.textContent===t);
by('input')[0].value='Personal';
by('button').find(n=>n.className==='deck-format'&&n.value==='Modern').onclick();
const search=by('input')[1];search.value='Lightning Bol';search.oninput();
const suggestionsBox=by('div').find(d=>d.className==='card-suggestions');
const pickBolt=()=>suggestionsBox.c.find(o=>o.c[1].textContent==='Lightning Bolt').onclick();
assert(!suggestionsBox.hidden);
const boardToggle=by('div').find(d=>d.className==='board-toggle');
assert.deepEqual(boardToggle.c.map(b=>b.textContent),['Main','Sideboard']);
boardToggle.c[1].onclick();pickBolt();
assert.equal(editorTotal(),'Total · 1');
assert(by('h2').some(h=>h.textContent==='Sideboard · 1'));
assert(suggestionsBox.hidden);
by('button').filter(b=>b.textContent==='−').at(-1).onclick();
assert.equal(editorTotal(),'Total · 0');
boardToggle.c[0].onclick();search.value='Lightning Bolt';search.oninput();pickBolt();
assert(by('h2').some(h=>h.textContent==='Mainboard · 1'));
assert.deepEqual(editorTypes(),[['Instantáneos',1]]);
assert.equal(by('div').find(n=>n.className==='deck-summary').c.at(-1).textContent,'Total · 1');
by('button').filter(b=>b.textContent==='−').at(-1).onclick();
by('textarea').forEach((t,i)=>t.value=library[0].data.deck[i?'sideboard':'main'].map(c=>c.quantity+' '+c.name).join('\n'));
await btn('Importar lista').onclick();
coverButton().onclick();
const covers=by('button').filter(n=>n.className==='print-option cover-option');
assert.deepEqual(covers.map(n=>n.c[1].textContent),[...new Set([...library[0].data.deck.main,...library[0].data.deck.sideboard].map(c=>c.name))]);
covers.find(n=>n.c[1].textContent===library[0].cover).onclick();
assert.equal(coverButton().value,library[0].cover);
const nextStep=btn('Siguiente - Editar emparejamientos');
assert.equal(nextStep.c[0].tag,'svg');
nextStep.onclick();
assert.deepEqual(by('div').find(n=>n.className==='board-toggle position-toggle').c.map(n=>n.textContent),['Same','On the play','On the draw']);
assert.equal(by('button').filter(b=>b.className==='rival').length,20);
const columns=()=>by('div').filter(n=>n.className?.startsWith('move-col')).slice(-2);
const drops=()=>by('div').filter(n=>n.className==='plan-targets').at(-1).c;
const save=btn('Publicar Sideboard');
const col=columns()[0];let drag;
const originalArrows=columns().map(c=>c.c.find(r=>r.className==='plan-card').c.slice(1));
let scrollCalls=0;
global.scrollTo=()=>scrollCalls++;
col.c.find(r=>r.className==='plan-card').c[0].ondragstart({dataTransfer:{setData:(k,v)=>drag=v}});
drops()[0].ondrop({preventDefault(){},dataTransfer:{getData:()=>drag}});
assert(save.disabled);
const firstRow=i=>columns()[i].c.find(r=>r.className==='plan-card').c;
assert(!firstRow(0)[2].disabled);
drops()[0].c[1].onclick();
assert(!save.disabled);
for(const [i,z,label,upColor,downColor] of [[0,'main','Out','out','in'],[1,'sideboard','In','in','out']]){
 const [piece,up,down]=firstRow(i);
 const {quantity,name}=cardGroups(library[0].data.deck[z])[0].cards[0];
 assert.equal(up.className,'move-arrow move-'+upColor);
 assert.equal(down.className,'move-arrow move-'+downColor);
 assert.equal(up.textContent,'↑');
 assert.equal(down.textContent,'↓');
 const check=n=>{
  assert.equal(drops()[i].c[0].textContent,'↑ '+label+' · '+n);
  assert.equal(piece.c[1].textContent,(quantity-n)+'× '+name);
  assert.equal(up.disabled,n===quantity);
  assert.equal(down.disabled,n===0);
 };
 check(0);
 for(let n=1;n<=quantity;n++){up.onclick();check(n)}
 for(let n=quantity-1;n>=0;n--){down.onclick();check(n)}
 up.onclick();check(1);
 assert.equal(save.disabled,i===0);
}
assert.equal(scrollCalls,0);
for(const i of [0,1])for(const j of [1,2])assert.equal(firstRow(i)[j],originalArrows[i][j-1]);
global.scrollTo=()=>{};
const picker=by('div').find(n=>n.className==='rivals');
assert.equal(picker.c[0].textContent,'+');
picker.c[0].onclick();
const rivalForm=by('form').at(-1);
const [rivalName,rivalCard]=by('input').slice(-2);
rivalName.value='Test Burn';
rivalCard.value='Imaginary Test Card';rivalCard.oninput();
rivalForm.onsubmit({preventDefault(){}});
assert.equal(picker.c.length,21);
rivalCard.value='Black Lotus';rivalCard.oninput();
assert.equal(by('img').at(-1).src,details('Black Lotus')[1]);
rivalForm.onsubmit({preventDefault(){}});
assert.equal(picker.c.length,22);
assert.equal(picker.c[1].c[1].textContent,'Test Burn');
firstRow(1)[1].onclick();
assert(!save.disabled);
assert.match(by('p').find(n=>n.className==='hint side-warning').textContent,/saca 1 carta/);
firstRow(1)[2].onclick();
firstRow(0)[1].onclick();assert(save.disabled);
firstRow(1)[1].onclick();assert(!save.disabled);
await save.onclick();
const saved=await api();
assert.equal(saved.length,1);
const id=saved[0].id;
const [custom]=saved[0].customRivals;
assert.equal(custom.cover,'Black Lotus');
assert.deepEqual(Object.keys(saved[0].plans),['mod-p01',custom.id]);
assert.equal(guide(saved[0]).data.matchups[0].name,'Test Burn');
for(const interactive of [true,false]){
 const pdf=Buffer.from(guidePDF(guide(saved[0]),interactive)).toString('latin1');
 assert(pdf.includes('Test Burn'));
 assert(pdf.includes('/Count '+(interactive?3:1)+' /Kids'));
}
await assert.rejects(api('PUT',{...saved[0],customRivals:[]}));
await assert.rejects(api('PUT',{...saved[0],customRivals:[custom,custom]}));
{
 const order=['mod-p01',custom.id];
 await api('PUT',{...saved[0],rivalOrder:order});
 const [published]=await (await request('','GET',undefined,undefined,'/api/community')).json();
 assert.deepEqual(guide(published).data.matchups.map(m=>m.id),order);
 assert.equal(rivals(published).length,21);
 for(const rivalOrder of [[custom.id,custom.id],['leg-p01'],['missing'],{}]){
  await assert.rejects(api('PUT',{...saved[0],rivalOrder}));
 }
 await api('PUT',saved[0]);
 const sample={name:'Boros Energy',date:'2026-01-03',id:'101',event:'Modern Challenge 32',place:1};
 assert.equal(recentChallenge([sample],'Boros Energy','Modern',Date.parse('2026-01-04')),sample);
 assert(!recentChallenge([sample],'Boros Energy','Legacy',Date.parse('2026-01-04')));
 assert(!recentChallenge([sample],'Boros Energy','Modern',Date.parse('2026-02-01')));
 assert(!recentChallenge([sample],'Mardu Energy','Modern',Date.parse('2026-01-04')));
}
assert.equal(rivals(saved[0]).length,21);
assert.deepEqual(guide(saved[0]).data.matchups.map(m=>m.id),[custom.id,'mod-p01']);
assert.equal(guide({...saved[0],plans:{}}).data.matchups.length,0);
assert.deepEqual(guide({...saved[0],plans:{'mod-p02':{in:[],out:[]}}}).data.matchups.map(m=>m.id),['mod-p02']);
await visit(id+'/mod-p02');
assert.equal(by('a').filter(a=>a.className==='match').length,2);
assert(!by('h1')[0].c.some(n=>n.textContent===' VS '));
await visit(id);
assert(by('a').some(a=>a.href==='#editar/'+id));
const download=btn('Descargar');
assert.equal(by('button').filter(b=>b.className==='pdf-download').length,1);
download.onclick();
const downloads=by('div').find(n=>n.className==='list-actions');
assert.equal(downloads.c[1].textContent,'Exportar a decklist.org');
const sample=guide(saved[0]);
assert.equal(decklistURL(sample,{firstname:'  ',event:''}),decklistURL(sample));
const params=new URL(decklistURL(sample,{firstname:' Ana ',lastname:'Pérez',event:'RCQ & Open',eventdate:'2027-02-01'})).searchParams;
assert.deepEqual(['firstname','lastname','event','eventdate'].map(k=>params.get(k)),[null,null,null,null]);
assert.deepEqual(by('button').filter(b=>b.className==='pdf-option').map(b=>b.textContent),['A4 para imprimir','PDF interactivo para el móvil']);
btn('Cancelar').onclick();
{
 const before=await api('GET',null,'/api/profile');
 downloads.c[1].onclick();
 const fields=by('input').slice(-4);
 fields.forEach(input=>{input.value=crypto.randomUUID()});
 let url;
 const previous=window.open;
 window.open=target=>{url=new URL(target)};
 by('form').at(-1).onsubmit({preventDefault(){}});
 window.open=previous;
 assert.deepEqual([...url.searchParams.keys()],['deckname','deckmain','deckside']);
 for(const withData of [true,false]){
  downloads.c[1].onclick();
  const values=[' Ana María ','Pérez + Díaz','RCQ & Open #1','2027-02-01'];
  by('input').slice(-4).forEach((input,i)=>input.value=values[i]);
  window.open=target=>{url=new URL(target)};
  by('form').at(-1).onsubmit({preventDefault(){},submitter:by('button').filter(n=>n.textContent===(withData?'Exportar con datos':'Solo mazo')).at(-1)});
  window.open=previous;
  assert.deepEqual(['firstname','lastname','event','eventdate'].map(k=>url.searchParams.get(k)),withData?values.map(v=>v.trim()):[null,null,null,null]);
 }
 assert.deepEqual(await api('GET',null,'/api/profile'),before);
}
assert.deepEqual(root.c[root.c.indexOf(downloads)-1].c.flatMap(n=>n.className==='list-links'?n.c:[n]).map(n=>n.textContent),['Compartir','Comparar','Duplicar en mi perfil','Añadir amigos al side','Ver lista','Editar lista']);
{
 const savedFetch=global.fetch;
 try{
  global.fetch=async path=>path==='/api/players'?Response.json([{id:'one',name:'Ángel'},{id:'two',name:'Laura'}]):savedFetch(path);
  await btn('Añadir amigos al side').onclick();
  const search=by('input').find(x=>x.className==='share-search');
  const rows=by('div').filter(x=>x.className==='share-person');
  search.value='ANGEL';search.oninput();
  assert.deepEqual(rows.map(x=>x.hidden),[false,true]);
  search.value='';search.oninput();
  assert(rows.every(x=>!x.hidden));
  btn('Listo').onclick();
 }finally{global.fetch=savedFetch}
}
assert.deepEqual(by('div').find(n=>n.className==='stars').c.map(b=>b.title),['1 estrella','2 estrellas','3 estrellas','4 estrellas','5 estrellas']);
assert.equal(by('a').find(a=>a.className==='author').href,'#perfil');
assert(by('span').some(n=>n.textContent==='Creado por'));
const direct=by('a').find(a=>a.textContent==='Editar emparejamientos');
assert.equal(root.c[0].className,'side-edit-bar');
assert.equal(root.c[0].c[0],direct);
assert.equal(root.c[0].c[1].className,'back');
assert.equal(root.c[root.c.indexOf(downloads)+2].placeholder,'Buscar rival…');
assert.equal(direct.className,'create edit-matchups');
assert.equal(root.c[root.c.indexOf(downloads)+1].className,'filters side-tabs');
assert.equal(direct.href,'#editar/'+id+'/emparejamientos');
await visit(direct.href.slice(1));
assert.equal(by('input').length,0);
const navigation=by('div').find(d=>d.className==='actions edit-navigation');
assert.equal(root.c.find(n=>n.className==='row edit-head').c.at(-1).c[0],btn('Guardar cambios'));
assert.equal(navigation.c[1].textContent,'Editar lista');
assert.equal(navigation.c[2].textContent,'Añadir amigos al side');
assert.equal(navigation.c[2].title,'Añadir amigos al side');
const backToDeck=navigation.c[0];
assert.equal(backToDeck.textContent,'← Volver al Sideboard');
assert.equal(backToDeck.href,'#'+id);
backToDeck.onclick({preventDefault(){assert.fail('Unchanged deck should navigate')}});
const right=by('div').find(d=>d.className==='plan-right');
assert.equal(right.c[0].className,'match-toolbar');
assert.deepEqual(right.c[0].c[1].c.map(b=>b.textContent),['Restablecer este rival','Marcar sin cambios']);
assert(right.c.find(d=>d.className==='plan-cols'));
assert.equal(btn('Guardar cambios').title,'Cambios guardados');
btn('Restablecer este rival').onclick();
assert.equal(btn('Guardar cambios').title,'Cambios sin guardar');
global.confirm=()=>false;
let prevented=false;
backToDeck.onclick({preventDefault(){prevented=true}});
assert(prevented);
await visit(backToDeck.href.slice(1));
assert.equal(by('h1')[0].textContent,'Personal');
for(const m of guide(saved[0]).data.matchups){
 await visit(id+'/'+m.id);
 if(m.id===custom.id)assert.equal(by('img')[1].src,details(custom.cover)[1]);
 assert.equal(by('h1')[0].c.map(n=>n.textContent).join(''),'Personal VS '+m.name);
 const edit=by('a').find(a=>a.textContent==='Editar emparejamiento');
 assert.equal(edit.className,'create edit-matchups');
 assert.equal(edit.href,direct.href+'/'+m.id);
 await visit(edit.href.slice(1));
 assert.equal(by('div').find(d=>d.className==='match-toolbar').c[0].textContent,m.name);
 assert.equal(drops()[0].c[0].textContent,'↑ Out · '+totalCards(m.out));
}
await visit('editar/'+id+'/emparejamientos/missing');
assert(!by('div').some(d=>d.className==='match-toolbar'));
await visit(id+'/lista');checkTxt(saved[0].deck,id);
assert(!by('a').some(a=>a.textContent==='Editar emparejamiento'));
await visit('editar/'+id);
assert.equal(by('input')[0].value,'Personal');
const directSave=btn('Guardar cambios');
assert.deepEqual(by('div').find(n=>n.className==='actions edit-navigation').c.slice(1).map(n=>n.textContent),['Editar emparejamientos','Añadir amigos al side']);
assert.equal(by('div').find(n=>n.className==='save-actions').c[1],btn('Guardar borrador'));
assert.equal(root.c.find(n=>n.className==='row edit-head').c.at(-1).c[0],directSave);
by('input')[0].value='';await directSave.onclick();
assert(!directSave.disabled);
by('input')[0].value='Personal editado';
btn('+').onclick();
assert.match(directSave.className,/pending-save/);
await directSave.onclick();
assert.equal(directSave.title,'Cambios guardados');
assert(!directSave.disabled);
btn('+').onclick();
assert.equal(directSave.title,'Cambios sin guardar');
btn('−').onclick();
assert.equal(directSave.title,'Cambios guardados');
const [updated]=await api();
assert.equal(updated.id,id);
assert.equal(updated.name,'Personal editado');
assert.equal(totalCards(updated.deck.main),totalCards(saved[0].deck.main)+1);
assert.deepEqual(updated.plans,saved[0].plans);
assert.deepEqual(updated.customRivals,saved[0].customRivals);
await visit('editar/'+id);
assert.equal(by('input')[0].value,'Personal editado');
by('input')[0].value='Personal';
btn('−').onclick();
await btn('Guardar cambios').onclick();
await visit('editar/'+id);
assert.equal(btn('Editar emparejamientos').className,'create edit-matchups next-matchups');
assert.equal(btn('Editar emparejamientos').c[0].tag,'svg');
btn('Editar emparejamientos').onclick();
assert.equal(by('div').find(n=>n.className==='rivals').c[1].c[1].textContent,'✓ Test Burn');
{
 const memory=new Map();
 global.localStorage={getItem:k=>memory.get(k)??null,setItem:(k,v)=>memory.set(k,v),removeItem:k=>memory.delete(k)};
 createSide();
 assert.equal(memory.size,0);
 visit('crear');
 assert.equal(by('input')[0].value,'');
 createSide();
 const pasteList=by('details').find(n=>n.className.includes('paste'));
 by('textarea')[0].value='1 Mountain';
 by('textarea')[1].value='';
 await pasteList.c.at(-1).onclick();
 assert.equal(memory.size,1);
 visit('crear');
 assert.equal(by('input')[0].value,'Mi mazo');
 const [draftKey,rawDraft]=[...memory.entries()][0];
 btn('−').onclick();
 assert.equal(memory.size,0);
 const oldDraft=JSON.parse(rawDraft);
 oldDraft.data.deck.main=[];
 memory.set(draftKey,JSON.stringify(oldDraft));
 visit('crear');
 assert.equal(by('input')[0].value,'');
 assert.equal(memory.size,0);
 await visit('editar/'+id);
 const field=by('input')[0];
 assert(btn('Descartar borrador').hidden);
 field.value='Borrador privado';field.oninput();
 assert.equal(by('div').find(n=>n.className==='save-actions').c[2],btn('Descartar borrador'));
 assert(!btn('Descartar borrador').hidden);
 assert(btn('Guardar cambios').className.includes('pending-save'));
 assert.equal(memory.size,1);
 await visit('editar/'+id);
 assert.equal(by('input')[0].value,'Borrador privado');
 btn('Editar emparejamientos').onclick();
 btn('Restablecer este rival').onclick();
 await visit('editar/'+id+'/emparejamientos');
 assert.equal(by('div').find(n=>n.className==='rivals').c[1].c[1].textContent,'Test Burn');
 assert.equal((await api())[0].name,'Personal');
 global.confirm=()=>true;
 btn('Descartar borrador').onclick();
 global.confirm=()=>false;
 assert.equal(memory.size,0);
 delete global.localStorage;
}
assert.equal((await request('b','PUT',saved[0])).status,403);
{
 const plan={in:[{name:'Island',quantity:1}],out:[]};
 const sample={...saved[0],cover:'Forest',plans:{'mod-p01':plan},
  deck:{main:[{name:'Forest',quantity:60}],sideboard:[{name:'Island',quantity:15}]}};
 assert.match(postSide(sample.deck,plan).warning,/61 en el mazo · 14 en el banquillo/);
 assert.equal(planError(sample),'');
 await api('PUT',sample);
 assert.deepEqual((await api())[0].plans,sample.plans);
 plan.in=[];plan.out=[{name:'Forest',quantity:1}];
 sample.deck.sideboard[0].quantity=14;
 assert.match(planError(sample),/59 en el mazo/);
 await assert.rejects(api('PUT',sample));
 sample.deck.main[0].quantity=61;
 assert.match(postSide(sample.deck,plan).warning,/mete 1 carta/);
 await api('PUT',sample);
 const oneWay=guide((await api())[0]);
 for(const mobile of [false,true])assert(Buffer.from(guidePDF(oneWay,mobile)).includes('Forest'));
 await api('PUT',saved[0]);
}
{
 const card={id:crypto.randomUUID(),set:'ltr',collector_number:'103',name:'Orcish Bowmasters',
   games:['paper'],image_uris:{normal:'mock'},layout:'normal'};
 assert.equal(paperPrinting({...card,layout:'art_series'},card.name),undefined);
 assert.equal(paperPrinting({...card,digital:true},card.name),undefined);
 assert.equal(paperPrinting(card,'Forest'),undefined);
 assert(!Object.values(catalog).some(([n])=>n.includes(' // ')&&n.split(' // ')[0]===n.split(' // ')[1]));
 const printing=paperPrinting(card,card.name);
 const custom=structuredClone(saved[0]);
 custom.deck={main:[{name:'Forest',quantity:60}],sideboard:[{name:card.name,quantity:1}]};
 custom.cover=card.name;
 custom.plans={'mod-p01':{in:[{name:card.name,quantity:1}],out:[]}};
 setDeckPrint(custom.deck,card.name,{...printing,id:'../invalid'});
 await assert.rejects(api('PUT',custom));
 setDeckPrint(custom.deck,card.name,printing);
 await api('PUT',custom);
 const [entry]=await api();
 assert.deepEqual(deckPrint(entry.deck,card.name),printing);
 assert.equal(guide(entry).art,printImage(card.id));
 const [summary]=await api('GET',null,'/api/community?summary=1&id='+entry.id);
 assert.equal(guide(summary).art,printImage(card.id));
 const clone=await api('POST',{...entry,name:'Ejemplo de copia'});
 const [copy]=await api('GET',null,'/api/community?id='+clone.id);
 assert.deepEqual(deckPrint(copy.deck,card.name),printing);
 await api('DELETE',{id:clone.id});
 setDeckPrint(copy.deck,card.name,null);
 assert(!deckPrint(copy.deck,card.name));
 assert.equal(deckPrint(entry.deck,card.name).id,card.id);
 await api('PUT',saved[0]);
}
const broken=structuredClone(saved[0]);broken.plans['mod-p01'].in=[];
await assert.rejects(api('PUT',broken));
{
 const split=structuredClone(saved[0]);
 const shared=split.plans['mod-p01'];
 const plan=split.plans['mod-p01']={play:shared,draw:null};
 assert.match(planError(split),/On the draw/);
 await assert.rejects(api('PUT',split));
 plan.draw={in:shared.in,out:[]};
 assert.equal(planError(split),'');
 await api('PUT',split);
 assert.deepEqual((await api())[0].plans,split.plans);
 plan.draw={in:[],out:shared.out};
 assert.match(planError(split),/On the draw/);
 await assert.rejects(api('PUT',split));
 plan.draw={in:[],out:[]};
 assert.equal(planError(split),'');
 await api('PUT',split);
 const roundTrip=(await api()).find(g=>g.id===id);
 assert.deepEqual(roundTrip.plans,split.plans);
 const d=guide(roundTrip);
 const compared=comparePlans(d.data.matchups,guide(saved[0]).data.matchups);
 assert.equal(compared.find(r=>r.name.endsWith('On the play')).different,false);
 assert.equal(compared.find(r=>r.name.endsWith('On the draw')).different,true);
 for(const key of ['play','draw']){
  const stats=sideboardStats(d.data,key);
  assert.equal(stats.opponents.find(m=>m.id==='mod-p01').count,totalCards(plan[key].in));
 }
 for(const interactive of [false,true]){
  const pdf=Buffer.from(guidePDF(d,interactive)).toString('latin1');
  for(const label of ['On the play','On the draw','Sin cambios'])assert(pdf.includes(label));
  assert(!pdf.includes('[native code]'));
 }
}
await api('PUT',saved[0]);
const rate=(user,score,guideId=id)=>request(user,'POST',{id:guideId,score},undefined,'/api/rating');
assert.equal((await rate('',3)).status,401);
for(const score of [null,false,1.5,-1,0,6,'3'])assert.equal((await rate('b',score)).status,400);
assert.deepEqual(await (await rate('b',5)).json(),{rating:5,ratingCount:1,myRating:5});
assert.deepEqual(await (await rate('b',1)).json(),{rating:1,ratingCount:1,myRating:1});
assert.deepEqual(await (await rate('pre-migration',5)).json(),{rating:3,ratingCount:2,myRating:5});
assert.equal((await rate('b',3,'rakdos')).status,200);
assert.equal((await rate('b',3,'missing')).status,404);
const [pub]=await (await request('','GET',undefined,undefined,'/api/community')).json();
assert.deepEqual(pub.customRivals,[custom]);
assert.equal(pub.myRating,null);
assert.equal(pub.rating,3);
assert(pub.publishedAt>0);
assert.match(pub.authorId,/^[a-f0-9]{32}$/);
visit('perfil/'+pub.authorId);
assert(by('a').some(a=>a.href==='#'+id));
assert(!by('button').some(b=>b.textContent==='Cerrar sesión'));
assert(!('savedAt' in pub)&&!('edited' in pub));
assert(!pub.mine&&!pub.owner&&!pub.email&&pub.author==='Alicia'&&pub.views===1);
visit('mis-guias');
assert.deepEqual(by('a').filter(a=>a.className==='open-guide').map(a=>a.href),['#'+id]);
visit('');
const resultBox=by('div').find(n=>n.className==='deck-results');
assert(by('span').some(n=>n.className==='preview-stars'));
assert(by('span').filter(n=>n.className==='preview-stars').every(n=>n.c.length===5));
const shown=()=>resultBox.c.find(n=>n.className==='library').c.filter(n=>n.className!=='template-divider').map(a=>a.href||a.c[0].href);
assert.equal(shown()[0],'#'+id);
assert(shown().includes('#rakdos'));
assert.deepEqual(by('div').filter(n=>['filters signed','order'].includes(n.className)).flatMap(n=>n.c.map(b=>b.textContent)),[...formats.map(formatLabel),'Mis Sideboards','Mejor valorados','Más visitados','Usuarios seguidos','Favoritos']);
const filterPanel=by('div').find(n=>n.className==='deck-panel');
assert.equal(filterPanel.hidden,true);
by('button').find(n=>n.className==='filter-toggle').onclick();
assert.equal(filterPanel.hidden,false);
const deckSearch=by('input').find(n=>n.className==='deck-search');
deckSearch.value='RÁK DOS';deckSearch.oninput();
assert(shown().includes('#rakdos'));
deckSearch.value='zzzzznone';deckSearch.oninput();
assert.deepEqual(shown(),[]);
deckSearch.value='';deckSearch.oninput();
assert(shown().includes('#rakdos'));
btn('Mis Sideboards').onclick();
assert.equal(location.hash,'#mis-guias');
assert.deepEqual(shown(),['#'+id]);
assert(by('a').some(a=>a.textContent==='Crear sideboard +'));
btn('Legacy').onclick();
assert.equal(location.hash,'#formato/legacy');
assert(shown().every(h=>h.startsWith('#leg-')));
assert.equal(resultBox.c.find(n=>n.className==='library').c.filter(n=>n.className==='template-divider').length,0);
btn('Modern').onclick();
assert.equal(shown()[0],'#'+id);
assert.equal(resultBox.c.find(n=>n.className==='library').c[1].className,'template-divider');
assert.equal(resultBox.c.find(n=>n.className==='library').c.filter(n=>n.className==='template-divider').length,1);
btn('Usuarios seguidos').onclick();
assert.equal(resultBox.c.find(n=>n.className==='library').c.filter(n=>n.className==='template-divider').length,0);
assert.deepEqual(shown(),[]);
btn('Más visitados').onclick();
assert.equal(location.hash,'#formato/modern/visitas');
assert.equal(shown()[0],'#'+id);
assert(shown().includes('#rakdos'));
assert.equal(by('div').filter(n=>n.className==='poster').length,1);
const mixed=await (await request('','GET',undefined,undefined,'/api/community?catalog=1')).json();
assert.equal(mixed.guides[0].id,id);
assert(mixed.stats.some(row=>row.id==='rakdos'&&row.views>0&&row.rating===3));
visit('comunidad');assert(by('a').some(a=>a.href==='#'+id));
assert(by('div').some(n=>n.className==='poster'));
await visit(id);
assert(!btn('Seguir'));
{
 const like=(user,liked,guide=id)=>request(user,'POST',{id:guide,liked},undefined,'/api/like');
 assert.equal((await like('',true)).status,401);
 assert.equal((await like('b','yes')).status,400);
 assert.equal((await like('b',true,'rakdos')).status,404);
 for(let i=0;i<2;i++)assert.deepEqual(await (await like('b',true)).json(),{liked:true,likeCount:1});
 assert.deepEqual(await (await like('pre-migration',true)).json(),{liked:true,likeCount:2});
 for(const user of ['','b']){
  const rows=await (await request(user,'GET',undefined,undefined,'/api/community?summary=1')).json();
  const item=rows.find(g=>g.id===id);
  assert.equal(item.likeCount,2);
  assert.equal(!!item.liked,!!user);
  assert.equal(item.favorite,0);
 }
 for(let i=0;i<2;i++)assert.deepEqual(await (await like('b',false)).json(),{liked:false,likeCount:1});
 assert.deepEqual(await (await like('pre-migration',false)).json(),{liked:false,likeCount:0});
 const star=(user,favorite,guide=id)=>request(user,'POST',{id:guide,favorite},undefined,'/api/favorite');
 const starred=async user=>(await (await request(user,'GET',undefined,undefined,'/api/community')).json()).filter(g=>g.favorite).map(g=>g.id);
 assert.equal((await star('',true)).status,401);
 await assert.rejects(api('POST',{id,favorite:true},'/api/favorite'));
 assert.equal((await star('b',true,'rakdos')).status,404);
 assert.equal((await star('b','yes')).status,400);
 for(let i=0;i<2;i++)assert.deepEqual(await (await star('b',true)).json(),{favorite:true,favoriteCount:1});
 const publicTotal=async()=> (await (await request('','GET',undefined,undefined,'/api/community?id='+id)).json())[0].favoriteCount;
 assert.equal(await publicTotal(),1);
 assert.equal((await (await star('pre-migration',true)).json()).favoriteCount,2);
 assert.equal(await publicTotal(),2);
 assert.equal((await (await star('pre-migration',false)).json()).favoriteCount,1);
 assert.deepEqual(await starred('b'),[id]);
 assert.deepEqual(await starred(''),[]);
 assert.deepEqual(await starred('pre-migration'),[]);
 await star('b',false);
 assert.equal(await publicTotal(),0);
 assert.deepEqual(await starred('b'),[]);
}
const followAuthor=(user,guideId,follow)=>request(user,'POST',{id:guideId,follow},undefined,'/api/follow');
assert.equal((await followAuthor('',id,true)).status,401);
assert.equal((await followAuthor('b','unknown',true)).status,404);
await assert.rejects(api('POST',{id,follow:true},'/api/follow'));
assert.equal((await followAuthor('b',id,true)).status,200);
assert.deepEqual((await (await followAuthor('b',id,true)).json()).ids,[id]);
{
 const inbox=()=>api('GET',null,'/api/notifications');
 assert.equal((await request('','GET',undefined,undefined,'/api/notifications')).status,401);
 const items=await inbox();
 assert.deepEqual(items.filter(x=>x.guide===id).map(x=>x.score).sort(),[1,5]);
 assert.equal(items.filter(x=>x.name==='Bruno').length,1);
 assert(items.every(x=>x.unread&&!x.actor&&!x.recipient));
 const otherInbox=async()=>await (await request('b','GET',undefined,undefined,'/api/notifications')).json();
 assert.deepEqual((await otherInbox()).map(i=>i.id),['welcome']);
 db.prepare('UPDATE welcome_notices SET created=? WHERE owner=?').run(Date.now()-172800000,'b');
 assert.equal((await otherInbox())[0].expiresIn,null);
 await request('b','POST',{id:'welcome',seen:true},undefined,'/api/notifications');
 db.prepare('UPDATE welcome_notices SET seen_at=? WHERE owner=?').run(Date.now()-172800000,'b');
 assert.deepEqual(await otherInbox(),[]);
 assert.equal((await inbox()).length,items.length);
 await request('b','POST',{id:items[0].id},undefined,'/api/notifications');
 assert.equal((await inbox()).length,items.length);
 await api('POST',{id:items[0].id},'/api/notifications');
 assert.deepEqual((await inbox()).map(x=>x.id),items.slice(1).map(x=>x.id));
 assert.equal((await api('GET',null,'/api/notifications?count=1')).unread,items.length-1);
 for(const item of items.slice(1)){
  assert.equal((await api('POST',{id:item.id,seen:true},'/api/notifications')).expiresIn,172800000);
  db.prepare('UPDATE notifications SET seen_at=? WHERE id=?').run(Date.now()-172800000,item.id);
 }
 assert.equal((await api('GET',null,'/api/notifications?count=1')).unread,0);
 await rate('b',1);
 assert.equal((await inbox()).filter(x=>x.unread).length,0);
}
btn('Duplicar en mi perfil').onclick();
by('input').at(-1).value='Copia de Personal';
await by('form').at(-1).onsubmit({preventDefault(){}});
const copy=(await api()).find(g=>g.name==='Copia de Personal');
assert(copy&&copy.id!==id);
const followedBy=async user=>(await (await request(user,'GET',undefined,undefined,'/api/community')).json()).filter(g=>g.following).map(g=>g.id).sort();
assert.deepEqual(await followedBy('b'),[copy.id,id].sort());
assert.deepEqual(await followedBy(''),[]);
assert.deepEqual(await followedBy('pre-migration'),[]);
assert.equal((await followAuthor('b',copy.id,false)).status,200);
assert.deepEqual(await followedBy('b'),[]);
for(const key of ['deck','format','cover','plans','customRivals'])assert.deepEqual(copy[key],saved[0][key]);
visit('perfil');
assert.deepEqual(by('dd').slice(0,2).map(n=>n.textContent),['2','Modern']);
assert.deepEqual(by('a').filter(a=>a.className==='stat-action').map(a=>a.href),['#mis-guias','#formato/modern']);
assert.deepEqual(by('a').filter(a=>a.className==='recent-list').map(a=>a.href),['#'+copy.id,'#'+id]);
assert.deepEqual(by('div').filter(n=>n.className==='recent-date').map(n=>n.c[0].textContent),['Creada','Modificada']);
await api('PUT',{...saved[0],savedAt:1,edited:false});
const recent=(await api('GET',null,'/api/community')).find(g=>g.id===id);
assert(recent.savedAt>copy.savedAt&&recent.edited);
await visit('comparar/'+id);
assert.deepEqual(by('a').filter(a=>a.className==='compare-choice').map(a=>a.href),['#comparar/'+id+'/'+copy.id]);
await visit('comparar/'+id+'/'+copy.id);
assert.equal(by('article').length,2);
assert.equal(by('small').filter(n=>n.className==='state-same').length,2);
assert.equal(by('small').filter(n=>n.className==='state-missing').length,0);
const leftPlan={name:'Boros Energy',in:[{name:'Fatal Push',quantity:2}],out:[{name:'Blood Moon',quantity:2}]};
const rightPlan={name:'boros energy',in:[{name:'Fatal Push',quantity:1},{name:'Lightning Bolt',quantity:1}],out:leftPlan.out};
const [diff,absent]=comparePlans([leftPlan],[rightPlan,{...rightPlan,name:'Extra'}]);
assert.deepEqual(diff.rows.map(r=>r.delta),[1,-1,0]);
assert(diff.different&&!absent.ready&&!absent.different);
assert(!comparePlans([leftPlan],[{...rightPlan,pending:true}])[0].different);
assert(comparePlans([leftPlan],[{...rightPlan,in:[],out:[]}])[0].different);
copy.plans={};await api('PUT',copy);
assert.deepEqual((await api()).find(g=>g.id===id).plans,saved[0].plans);
await api('DELETE',{id:copy.id});
await request('b','DELETE',{id});assert.equal((await api()).length,1);
await api('DELETE',{id});assert.equal((await api()).length,0);

// A personal guide with the same name as a template retains its author and swaps.
{
 const rival=rivals({format:'Modern'})[0];
 const plan={in:[SIDEBOARD_DATA.deck.sideboard[0]],out:[SIDEBOARD_DATA.deck.main[0]]};
 const own=guide({id:'u-synthetic',author:'Desky',format:'Modern',name:'Rakdos Midrange',
   deck:SIDEBOARD_DATA.deck,plans:{[rival.id]:plan}});
 assert.equal(own.author,'Desky');
 assert.equal(templateTitle(own),'Rakdos Midrange');
 assert.deepEqual(own.data.matchups[0].in,plan.in);
 assert.deepEqual(own.data.matchups[0].out,plan.out);
}
assert.equal(new Set(deckTemplates.map(d=>d.id)).size,70);
for(const f of formats)assert.equal(deckTemplates.filter(d=>d.format===f).length,10);
for(const source of deckTemplates){
 visit(source.id);
 assert(by('h1').some(n=>n.textContent==='Plantilla '+source.name));
 assert(by('p').some(n=>n.textContent==='Plantilla de Deck. Duplica la lista para elegir tus In y Out.'));
 assert.deepEqual(source.data.matchups,[]);
 assert(!by('a').some(a=>a.className==='match'||a.href==='#'+source.id+'/stats'));
 btn('Duplicar en mi perfil').onclick();
 await by('form').at(-1).onsubmit({preventDefault(){}});
 const [entry]=await api();
 assert(entry,source.id);
 assert.deepEqual(entry.plans,{});
 assert.deepEqual(entry.deck,source.data.deck);
 assert.equal(entry.cover,source.cover);
 assert(rivals(entry).length);
 if(['Modern15','Premodern'].includes(entry.format)){
  await api('PUT',{...entry,plans:{[rivals(entry)[0].id]:{in:[],out:[]}}});
  assert.equal(guide((await api())[0]).data.matchups.length,1);
 }
 visit(source.id+'/lista');checkTxt(source.data.deck);
 assert.equal(by('h1')[0].c[0].textContent,'Plantilla '+source.name);
 await api('DELETE',{id:entry.id});
}
console.log(rows,'card links OK',plans,'plans OK, account isolation and import OK');
assert.equal(pioneerLists.length,10);
for(const g of pioneerLists){
 visit(g.id);
 assert.equal(by('a').filter(a=>a.className==='match').length,0);
 assert(!root.c.some(n=>n.placeholder==='Buscar rival…'));
 assert.equal(totalCards(g.deck.sideboard),15);
 assert(totalCards(g.deck.main)>=60);
 assert.deepEqual(g.plans,{});
 assert(by('button').some(b=>b.textContent==='Duplicar en mi perfil'));
 visit(g.id+'/lista');checkTxt(g.deck);
 assert(by('a').some(a=>a.href===g.source));
}
assert.equal((await request('b','POST',pioneerLists[0])).status,201);
const custom15={...pioneerLists[0],format:'Modern15',customRivals:[custom],plans:{[custom.id]:{in:[],out:[]}}};
const added15=await request('b','POST',custom15);
assert.equal(added15.status,201);
const id15=(await added15.json()).id;
assert.deepEqual(rivals(custom15).slice(1).map(m=>m.name),metaSnapshot.Modern15.matchups.map(m=>m.name));
assert.equal(rivals(custom15)[0],custom);
assert.equal(rivals(custom15)[1].cover,'meta/tc-twin_exarch.webp');
const ordered15={...custom15,rivalOrder:['tc-zoo','tc-twin_exarch',custom.id],plans:{
 ...custom15.plans,'tc-zoo':{in:[],out:[]},'tc-twin_exarch':{in:[],out:[]}
}};
ordered15.plans['tc-zoo'].note='  Nota de prueba  ';
ordered15.plans['tc-twin_exarch']={play:{in:[],out:[]},draw:{in:[],out:[]},note:'Una nota para ambas posiciones'};
for(const note of [123,'x'.repeat(2001)])assert.equal((await request('b','PUT',{...ordered15,id:id15,plans:{'tc-zoo':{in:[],out:[],note}}})).status,400);
assert.equal((await request('b','PUT',{...ordered15,id:id15})).status,200);
const public15=(await (await request('','GET',undefined,undefined,'/api/community')).json()).find(x=>x.id===id15);
assert.deepEqual(guide(public15).data.matchups.map(r=>r.note),['Nota de prueba','Una nota para ambas posiciones','']);
assert.deepEqual(guide(public15).data.matchups.map(r=>r.name),['Zoo','Twin Exarch',custom.name]);
assert.deepEqual(guide({...public15,tcRows:[]}).data.matchups.map(r=>r.name),['Zoo','Twin Exarch',custom.name]);
assert.equal(rivals({...custom15,customRivals:[{...custom,name:'Zoo'}]}).filter(r=>r.name==='Zoo').length,1);
assert.equal(guide(custom15).data.matchups[0].name,custom.name);
assert.equal((await request('b','PUT',{...custom15,id:id15,name:'Modern15 actualizado'})).status,200);
assert.equal((await request('b','POST',{...custom15,plans:{'mod-p01':{in:[],out:[]}}})).status,400);
await request('b','DELETE',{id:id15});
visit('metagame/modern15');
const tc=metaSnapshot.Modern15;
assert.equal(tc.matchups.reduce((n,m)=>n+m.count,0),tc.total);
assert.equal(by('li').length,tc.matchups.length);
assert(tc.matchups.every(m=>m.source.startsWith('https://www.tcdecks.net/')&&read('docs/meta/tc-'+m.art+'.webp').length));
assert(by('a').some(a=>a.href===tc.source));
visit('metagame/modern15/tournaments');
assert.equal(by('a').filter(a=>a.className==='event-row tc-event'&&a.href.startsWith('https://www.tcdecks.net/deck.php?id=')).length,20);
visit('metagame/modern15/winrates');
assert(by('p').some(p=>p.textContent.includes('para Modern 2015.')));
const trackedFormats=formats.filter(f=>f!=='Modern15');
for(const fmt of trackedFormats){
 visit('metagame/'+fmt.toLowerCase());
 assert.equal(by('li').length,20);
 assert.equal(by('a').filter(a=>a.className==='meta-entry').length,20);
 const rows=metaSnapshot[fmt].matchups;
 const destinations=new Map(by('li').map((li,i)=>[rows[i].name,li.c[0].href]));
 for(const [name,href] of destinations){
  if(href.startsWith('#metagame/'))assert.equal(href,'#metagame/'+fmt.toLowerCase()+'/sideboards/'+encodeURIComponent(name));
 }
 if(fmt==='Modern')assert.equal(destinations.get('Dimir Frog'),'#metagame/modern/sideboards/Dimir%20Frog');
 if(fmt==='Standard')assert.equal(destinations.get('Dimir Midrange'),'#metagame/standard/sideboards/Dimir%20Midrange');

 for(const [i,row] of by('li').entries()){
  const m=rows[i],conversion=row.c[1].c[3];
  assert.deepEqual(row.c[0].c.map(n=>n.tag),['img','div']);
  const winrate=row.c[1].c[2];
  assert.equal(winrate.className==='low-winrate',Number.isFinite(m.winrate)&&m.winrate<50);
  assert.equal(winrate.className==='high-winrate',Number.isFinite(m.winrate)&&m.winrate>50);
  assert.equal(conversion.className==='low-conversion',Number.isFinite(m.conv)&&m.conv<1);
  assert.equal(conversion.className==='high-conversion',Number.isFinite(m.conv)&&m.conv>1);
  assert.equal(conversion.className==='even-stat',m.conv===1);
  assert.equal(winrate.className==='even-stat',m.winrate===50);
  for(const [col,items] of [[row.c[2],m.wins],[row.c[3],m.losses]]){
   assert.equal(col.c.filter(n=>n.className==='pair-slot').length,items.length);
   for(const [j,slot] of col.c.filter(n=>n.className==='pair-slot').entries()){
    assert.deepEqual(slot.c[0].c.map(n=>n.tag),['img','span']);
    assert.equal(slot.c[0].c[1].textContent,items[j].rate+'%');
   }
  }
 }
 const ranking=by('ol').find(list=>list.className==='ranking');
 const displayed=()=>ranking.c.map(li=>li.c[0].c[1].c[0].textContent);
 const original=rows.map(m=>m.name);
 for(const [title,key] of [['Deck','name'],['Winrate','winrate'],['Top 25 % Conv.','conv']]){
  const toggle=by('button').find(b=>b.textContent===title);
  toggle.onclick();
  const expected=rows.slice().sort((a,b)=>key==='name'?a.name.localeCompare(b.name,'es',{numeric:true,sensitivity:'base'}):(b[key]??-1)-(a[key]??-1));
  assert.deepEqual(displayed(),expected.map(m=>m.name));
  toggle.onclick();
  assert.deepEqual(displayed(),original);
 }
 const top=new Set(rows.slice(0,12).map(m=>m.name));
 assert.equal(by('img').length,rows.reduce((n,m)=>n+1+m.wins.length+m.losses.length,0));
 for(const img of by('img')){
  assert(img.src.startsWith('meta/'));
  assert.equal(read('docs/'+img.src).toString('ascii',8,12),'WEBP');
 }
 global.innerWidth=390;global.innerHeight=820;
 const slot=by('li')[0].c[2].c[0],trigger=slot.c[0],opponent=rows[0].wins[0];
 trigger.getBoundingClientRect=()=>({left:320,width:46,top:200,bottom:244});
 slot.onpointerenter({pointerType:'mouse'});
 const popup=slot.c[1];
 assert.equal(popup.c[1].textContent,opponent.name);
 const dest=destinations.get(opponent.name);
 if(dest?.startsWith('#'))assert.equal(popup.c[3].href,dest);
 trigger.onclick({pointerType:'touch'});
 trigger.onclick({pointerType:'touch'});
 assert.equal(slot.c[2].c[1].textContent,opponent.name);
 slot.onkeydown({key:'Escape'});
 assert.equal(by('div').filter(n=>n.className==='meta-head').length,1);
 for(const label of ['Presencia','Tier','Winrate','Top 25 % Conv.','Gana contra','Pierde contra']){
  assert.equal(nodes.filter(n=>n.textContent===label).length,1);
 }
 assert(by('a').some(a=>a.href==='https://mtgdecks.net/'+fmt+'/winrates'));
 for(const m of metaSnapshot[fmt].matchups){
  assert(m.meta>0&&m.meta<100&&/^[ABC]$/.test(m.tier));
  assert(m.winrate>=0&&m.winrate<=100&&m.conv>=0);
  assert(m.source.startsWith('https://mtgdecks.net/'+fmt+'/'));
  for(const [items,dir] of [[m.wins,1],[m.losses,-1]]){
   assert(items.length<=3);
   assert.equal(new Set(items.map(x=>x.name)).size,items.length);
   let lastRank=12;
   for(const x of items){
    assert(x.cover&&x.name!==m.name&&x.n>0&&(x.rate-50)*dir>0);
    if(top.has(x.name))assert.equal(lastRank,12);
    else{
     assert.equal(dir,1);
     assert(x.rank>lastRank);
     if(x.rank<=20)assert.equal(rows[x.rank-1].name,x.name);
     lastRank=x.rank;
    }
   }
  }
 }
}
for(const fmt of trackedFormats){
 const route='metagame/'+fmt.toLowerCase();
 visit(route+'/tournaments');
 const events=by('a').filter(a=>a.className==='event-row');
 assert.equal(events.length,20);
 assert(events.every(a=>a.href.startsWith('https://mtgdecks.net/'+fmt+'/')&&a.target==='_blank'));
 visit(route+'/winrates');
 const {decks,opponents}=resultsSnapshot[fmt].winrates;
 assert.equal(by('tbody')[0].c.length,decks.length);
 assert.equal(by('thead')[0].c[0].c.length,opponents.length+2);
 assert(decks.every(d=>d.scores.length===opponents.length+1&&d.cover&&d.scores[0]));
 const rival=by('select')[0];
 rival.value='1';rival.onchange();
 assert.equal(by('tbody')[0].c[0].c.length,3);
 assert.equal(by('tbody')[0].c[0].c[1].c[0].textContent,decks[0].scores[0][0]+'%');
}
console.log('Navigation OK');
global.fetch=async()=>new Response('',{status:503});
const savedMeta=await (await request('','GET',undefined,undefined,'/api/metagame/pioneer')).json();
assert(savedMeta.snapshot);
for(const view of ['winrates','tournaments']){
 const saved=await (await request('','GET',undefined,undefined,'/api/metagame/standard/'+view)).json();
 assert.deepEqual(saved,{...resultsSnapshot.Standard[view],snapshot:true});
}
assert.deepEqual(savedMeta.matchups,metaSnapshot.Pioneer.matchups);

// Cross-origin sessions must be isolated from the original site's identity.
const pages='https://easysideboard-mtg.github.io';
const pagesRequest=(path,method='GET',body,session='')=>worker.fetch(new Request('https://test.site/api/'+path,{
 method,headers:{Origin:pages,'X-Easy-Session':session,'Content-Type':'application/json',
 'oai-authenticated-user-id':'b',cookie},body:JSON.stringify(body)
}),env);
const preflight=await pagesRequest('login','OPTIONS');
assert.equal(preflight.status,204);
assert.equal(preflight.headers.get('access-control-allow-origin'),pages);
assert.equal((await (await pagesRequest('profile')).json()).name,null);
const reg=await pagesRequest('register','POST',{name:'PagesDemo',password:'only-for-local-tests'});
assert(!reg.headers.has('set-cookie'));
const {session}=await reg.json();
assert(session);
assert.equal((await (await pagesRequest('profile','GET',undefined,session)).json()).name,'PagesDemo');
assert.equal((await pagesRequest('guides','POST',pioneerLists[0],session)).status,201);
assert.equal((await pagesRequest('logout','POST',{},session)).status,200);
assert.equal((await (await pagesRequest('profile','GET',undefined,session)).json()).name,null);
assert.equal((await request('','POST',{},'https://unrelated.github.io','/api/login')).status,403);
const password='only-for-local-tests';
assert.equal((await pagesRequest('register','POST',{name:'pagesdemo',password})).status,409);
assert.equal((await pagesRequest('register','POST',{name:'any@example.org',password})).status,400);
const again=await pagesRequest('login','POST',{login:'PAGESDEMO',password});
const renewed=(await again.json()).session;
assert(renewed);
const accountGuides=await (await pagesRequest('community','GET',undefined,renewed)).json();
assert(accountGuides.some(g=>g.mine&&g.name===pioneerLists[0].name));
assert(!accountGuides.some(g=>'email' in g||'created' in g));
const key=db.prepare('SELECT email FROM accounts WHERE handle=?').get('pagesdemo').email;
assert(!key.includes('@'));
assert.equal((await pagesRequest('login','POST',{login:key,password})).status,401);
db.prepare('UPDATE accounts SET email=? WHERE handle=?').run('legacy@example.org','pagesdemo');
assert.equal((await (await pagesRequest('profile','GET',undefined,renewed)).json()).email,'legacy@example.org');
assert.equal((await pagesRequest('login','POST',{login:'legacy@example.org',password})).status,200);
{
 const names={firstname:'María José',lastname:'García Pérez'};
 const prefs=(data,token)=>pagesRequest('profile/decklist','POST',data,token);
 assert.equal((await prefs(names,'')).status,401);
 assert.equal((await prefs(names,renewed)).status,200);
 const readProfile=async token=>(await pagesRequest('profile','GET',undefined,token)).json();
 assert.equal((await readProfile(renewed)).firstname,names.firstname);
 assert.equal((await readProfile(renewed)).lastname,names.lastname);
 assert(!(await (await pagesRequest('community','GET')).text()).includes(names.lastname));
 assert.equal((await prefs({firstname:'',lastname:''},renewed)).status,200);
 assert.equal((await readProfile(renewed)).firstname,null);
 const other=(await (await pagesRequest('login','POST',{login:'pagesdemo',password})).json()).session;
 const newPassword=crypto.randomUUID();
 const change=(override={},token=renewed)=>pagesRequest('profile/password','POST',{currentPassword:password,newPassword,confirmation:newPassword,...override},token);
 assert.equal((await change({},'')).status,401);
 assert.equal((await change({confirmation:'different'})).status,400);
 assert.equal((await change({currentPassword:'wrong'})).status,403);
 const changed=await change();
 assert.equal(changed.status,200);
 const rotated=(await changed.json()).session;
 assert(rotated&&rotated!==renewed);
 assert.equal((await readProfile(renewed)).name,null);
 assert.equal((await readProfile(rotated)).name,'PagesDemo');
 assert.equal((await readProfile(other)).name,null);
 assert.equal((await pagesRequest('login','POST',{login:'pagesdemo',password})).status,401);
 assert.equal((await pagesRequest('login','POST',{login:'pagesdemo',password:newPassword})).status,200);
 console.log('Decklist privacy, password change and session revocation OK');
}
console.log('Username, persistence, legacy sign-in and Pages API isolation OK');

// Only the configured account with a valid password session may see aggregate counts.
const admEnv={...env};
const adminRequest=async (path,body,session='',method=body?'POST':'GET')=>worker.fetch(new Request('https://test.site/api/'+path,{
 method,headers:{Origin:'https://easysideboard-mtg.github.io','Content-Type':'application/json','X-Easy-Session':session,'CF-Connecting-IP':'test-admin'},body:JSON.stringify(body)
}),admEnv);
const adminKey=crypto.randomUUID();
const setup=await (await adminRequest('register',{name:'Admin',password:adminKey,admin:true})).json();
assert(!(await (await adminRequest('profile',undefined,setup.session)).json()).admin);
admEnv.ADMIN_OWNER=db.prepare("SELECT owner FROM accounts WHERE handle='admin'").get().owner;
admEnv.ADMIN_INITIAL_DIGEST=Buffer.from(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(adminKey))).toString('hex');
const creds={login:'Admin',password:adminKey};
assert.deepEqual(await (await adminRequest('login',creds)).json(),{changeRequired:true});
assert.equal((await adminRequest('login',{...creds,newPassword:adminKey})).status,400);
const newPassword=crypto.randomUUID();
const activated=await (await adminRequest('login',{...creds,newPassword})).json();
assert(activated.session);
assert.equal((await adminRequest('login',creds)).status,401);
assert(!(await (await adminRequest('profile',undefined,setup.session)).json()).admin);
const stats=(await (await adminRequest('profile',undefined,activated.session)).json()).admin;
assert.equal(stats.users,db.prepare('SELECT count(*) AS n FROM profiles').get().n);
assert.equal(stats.guides,db.prepare('SELECT count(*) AS n FROM guides').get().n);
const normal=await (await adminRequest('register',{name:'RegularAccount',password:crypto.randomUUID(),admin:true})).json();
assert(!(await (await adminRequest('profile',undefined,normal.session)).json()).admin);
console.log('Administrator activation and role isolation OK');
assert.equal((await adminRequest('admin/feedback')).status,403);
assert.equal((await adminRequest('admin/feedback',undefined,normal.session)).status,403);
assert.equal((await adminRequest('feedback',{message:'Sin cuenta',name:'Admin'})).status,401);
assert.equal((await adminRequest('feedback',{message:'   '},normal.session)).status,400);
assert.equal((await adminRequest('feedback',{message:'x'.repeat(2001)},normal.session)).status,400);
assert.equal((await adminRequest('feedback',{message:'  Consulta  ',name:'Admin'},activated.session)).status,201);
assert.equal((await adminRequest('feedback',{message:'<b>error</b>',name:'Admin'},normal.session)).status,201);
const inbox=async(path='')=>(await adminRequest('admin/feedback'+path,undefined,activated.session)).json();
assert.deepEqual((await inbox()).rows.map(r=>[r.name,r.message]),[['RegularAccount','<b>error</b>'],['Admin','Consulta']]);
const feedbackEntry=(await inbox()).rows[0].entry;
{
 const reply=(message,session=activated.session,entry=feedbackEntry)=>adminRequest('admin/feedback',{entry,message,recipient:admEnv.ADMIN_OWNER},session);
 const notices=async token=>(await adminRequest('notifications',undefined,token)).json();
 const thread='feedback/thread?entry='+feedbackEntry;
 const readThread=async(suffix='')=>(await (await adminRequest(thread+suffix,undefined,normal.session)).json()).rows[0];
 const respond=(message,entry=feedbackEntry)=>adminRequest('feedback/thread',{entry,message,fromUser:0,recipient:'ignored'},normal.session);
 assert.equal((await adminRequest(thread)).status,401);
 assert.equal((await respond('Antes')).status,404);
 const other=(await inbox()).rows[1].entry;
 assert.equal((await adminRequest('feedback/thread?entry='+other,undefined,normal.session)).status,404);
 assert.equal((await respond('Otro',other)).status,404);
 assert.equal((await reply('test','')).status,403);
 assert.equal((await reply('test',normal.session)).status,403);
 assert.equal((await reply(' ')).status,400);
 assert.equal((await reply('x'.repeat(2001))).status,400);
 assert.equal((await reply('test',activated.session,999999)).status,404);
 assert.equal((await reply('  Respuesta <b>privada</b>  ')).status,201);
 assert((await inbox()).rows[0].repliedAt);
 const note=(await notices(normal.session)).find(n=>n.reply);
 assert.equal(note.reply,'Respuesta <b>privada</b>');
 assert.equal(note.title,'<b>error</b>');
 assert(!(await notices(activated.session)).some(n=>n.reply));
 await adminRequest('notifications',{id:note.id},activated.session);
 assert((await notices(normal.session)).some(n=>n.reply));
 await adminRequest('notifications',{id:note.id,seen:true},normal.session);
 assert((await notices(normal.session)).find(n=>n.reply).expiresIn>0);
 await adminRequest('notifications',{id:note.id},normal.session);
 assert(!(await notices(normal.session)).some(n=>n.reply));
 assert.equal((await reply('Otra respuesta')).status,201);
 assert.equal(note.entry,feedbackEntry);
 assert.deepEqual((await readThread()).replies.map(r=>r.message),[note.reply,'Otra respuesta']);
 assert.equal((await respond('  ')).status,400);
 const sent=await (await respond('Gracias')).json();
 assert.equal(sent.reply.fromUser,1);
 await adminRequest('notifications',{id:sent.reply.id},normal.session);
 assert((await notices(activated.session)).some(n=>n.reply==='Gracias'&&n.fromUser));
 db.prepare('UPDATE feedback_replies SET seen_at=? WHERE id=?').run(Date.now()-49*3600000,sent.reply.id);
 assert(!(await notices(activated.session)).some(n=>n.reply==='Gracias'));
 assert.equal((await inbox()).rows[0].replies.at(-1).message,'Gracias');
 for(let i=0;i<9;i++)assert.equal((await respond('Mensaje '+i)).status,201);
 const latest=await readThread(),past=await readThread('&earlier='+latest.earlier);
 assert.equal(latest.replies.length,10);
 assert.deepEqual(past.replies.map(r=>r.message),[note.reply,'Otra respuesta']);
 assert.equal(latest.replies[0].id,sent.reply.id);
 assert.equal(past.earlier,null);
 console.log('Private feedback history, notifications, access control and pagination OK');
}
for(const token of [activated.session,normal.session]){
 for(let i=0;i<4;i++)assert.equal((await adminRequest('feedback',{message:'test'},token)).status,201);
 assert.equal((await adminRequest('feedback',{message:'limit'},token)).status,429);
}
db.prepare('INSERT INTO feedback(owner,message,created) VALUES(?,?,?)').run(admEnv.ADMIN_OWNER,'test',Date.now());
const firstPage=await inbox();
assert.equal(firstPage.rows.length,10);
assert.equal((await inbox('?before='+firstPage.next)).rows[0].message,'Consulta');
const visits=async()=> (await adminRequest('admin/visits',undefined,activated.session)).json();
assert.equal((await adminRequest('admin/visits')).status,403);
assert.equal((await adminRequest('admin/visits',undefined,normal.session)).status,403);
assert.equal((await adminRequest('visit',{visit:'invalid'})).status,400);
const visitId=crypto.randomUUID();
db.prepare('INSERT INTO site_visits VALUES(?,?,NULL)').run('2000-01-01',visitId);
for(const token of ['',normal.session,normal.session,'']){
 assert.equal((await adminRequest('visit',{visit:visitId,name:'Spoof'},token)).status,200);
}
assert.equal(db.prepare('SELECT count(*) AS n FROM site_visits').get().n,1);
await adminRequest('visit',{visit:crypto.randomUUID(),owner:'fake'});
await adminRequest('visit',{visit:crypto.randomUUID()},normal.session);
const report=await visits();
assert.deepEqual(report.rows.map(({day,name,visits})=>({day,name,visits})),[{day:report.today,name:'RegularAccount',visits:2},{day:report.today,name:null,visits:1}]);
const people=await (await adminRequest('players?q=regular',undefined,activated.session)).json();
assert.equal(people.length,1);
assert.deepEqual(Object.keys(people[0]).sort(),['avatar','cover','following','id','name']);
assert.equal((await adminRequest('players?q=regular')).status,401);
assert.equal((await adminRequest('avatar',{jpeg:'invalid'},normal.session,'PUT')).status,400);
assert.equal((await adminRequest('avatar',{},'','DELETE')).status,401);
const playerId=people[0].id;
assert.equal((await adminRequest('follow',{playerId,follow:true},normal.session)).status,400);
assert.equal((await adminRequest('follow',{playerId,follow:true},activated.session)).status,200);
assert((await (await adminRequest('players',undefined,activated.session)).json()).some(x=>x.id===playerId&&x.following));
assert.equal((await adminRequest('follow',{playerId,follow:false},activated.session)).status,200);
const exampleCreator=(authorId,rating,ratingCount,created)=>({personal:true,author:authorId,raw:{authorId,rating,ratingCount,publishedAt:created}});
{
 const tournament=(format,...scores)=>({format,results:scores.map(score=>({score}))});
 const events=[tournament('Modern','2-0','2-1'),tournament('Modern','0-2'),
  tournament('Legacy','1-1','0-0'),tournament('Modern15','0-1'),tournament(null,'2-0'),
  tournament('Pioneer','0-0'),tournament('Pauper'),tournament('Standard','2-0')];
 assert.deepEqual(tournamentWinrates(events),[
  {format:'Modern',wins:4,losses:3,rate:400/7},
  {format:'Modern15',wins:0,losses:1,rate:0},
  {format:'Legacy',wins:1,losses:1,rate:50},
  {format:'Standard',wins:2,losses:0,rate:100}
 ]);
 assert.deepEqual(tournamentWinrates([]),[]);
 const decks=new Map([['dimir tempo',{name:'Dimir Tempo'}],['burn',{name:'Burn'}]]);
 const history=[{...tournament('Modern','2-0'),deck:' Dimir  Tempo '},
  {...tournament('Legacy','1-2','0-0'),deck:'DIMIR TEMPO'}];
 assert.deepEqual(tournamentWinrates(history,decks),[
  {deck:{name:'Dimir Tempo'},wins:3,losses:2,rate:60},
  {deck:{name:'Burn'},wins:0,losses:0,rate:null}
 ]);
 assert.deepEqual(tournamentWinrates(history).map(r=>r.rate),[100,100/3]);
 assert.deepEqual(tournamentWinrates(history.values(),decks,'Modern'),[
  {deck:{name:'Dimir Tempo'},wins:2,losses:0,rate:100}
 ]);
 assert.deepEqual(tournamentWinrates(history,decks,'Legacy').map(r=>r.rate),[100/3]);
 assert.deepEqual(tournamentWinrates(history,decks,'Modern15'),[]);
 assert.deepEqual(tournamentWinrates([{...tournament('Pauper'),deck:'Burn'}],decks,'Pauper'),[
  {deck:{name:'Burn'},wins:0,losses:0,rate:null}
 ]);
 assert.deepEqual(tournamentWinrates(history,decks,''),tournamentWinrates(history,decks));
}
const social=socialSummary([exampleCreator('A',5,1,1),exampleCreator('A',1,3,2),exampleCreator('B',3,2,3),exampleCreator('C',null,0,4),{personal:false}]);
assert.deepEqual(social.ranking.map(r=>[r.deck.author,r.average,r.count]),[['B',3,1],['A',2,2],['C',null,1]]);
assert.deepEqual(social.recent.map(d=>d.raw.publishedAt),[4,3,2,1]);
const directory=async()=> (await adminRequest('admin/users',undefined,activated.session)).json();
const removeAdmin=(path,data,token=activated.session)=>adminRequest('admin/'+path,data,token,'DELETE');
assert.equal((await adminRequest('admin/users')).status,403);
assert.equal((await adminRequest('admin/users',undefined,normal.session)).status,403);
{
 admEnv.clock=()=>Date.now()+180000;
 const path='admin/tournaments',catalogPath=path+'?decks=1';
 const request=(endpoint,data,method='POST')=>adminRequest(endpoint,data,activated.session,method);
 const draftId='draft-'+crypto.randomUUID();
 const cards={main:[{name:'Island',quantity:60}],sideboard:[{name:'Opt',quantity:2}]};
 const source={format:'Modern',name:'Source',deck:cards};
 const eventData={format:'Modern',name:'Snapshot',deck:'Linked',date:'2027-01-03',rounds:3};
 const linked={format:'Modern',name:'Linked',sourceId:draftId};
 db.prepare('INSERT INTO private_drafts(owner,id,payload,updated) VALUES(?,?,?,?)').run(admEnv.ADMIN_OWNER,draftId,JSON.stringify(source),Date.now());
 assert.equal((await request(catalogPath,{...linked,sourceId:'draft-unknown'})).status,400);
 assert.equal((await request(catalogPath,{...linked,format:'Legacy'})).status,400);
 assert.equal((await request(catalogPath,{...linked,name:'TXT',cardList:cards})).status,400);
 assert.equal((await request(catalogPath,{name:'TXT',format:'Modern',cardList:{main:[],sideboard:[]}})).status,400);
 assert.equal((await request(catalogPath,{name:'TXT',format:'Modern',cardList:cards})).status,201);
 const publicId='u-'+crypto.randomUUID();
 db.prepare('INSERT INTO guides(owner,id,payload,created) VALUES(?,?,?,?)').run('different-owner',publicId,JSON.stringify(source),Date.now());
 const fromSide={...linked,name:'Published',sourceId:publicId};
 assert.equal((await request(catalogPath,fromSide)).status,400);
 db.prepare('UPDATE guides SET owner=? WHERE id=?').run(admEnv.ADMIN_OWNER,publicId);
 assert.equal((await request(catalogPath,fromSide)).status,201);
 const fromPublic=await (await request(path,{...eventData,deck:'Published'})).json();
 assert.equal(fromPublic.hasList,true);
 db.prepare('DELETE FROM guides WHERE id=?').run(publicId);
 db.prepare('DELETE FROM tournaments WHERE id=?').run(fromPublic.id);
 const savedLink=await (await request(catalogPath,linked)).json();
 assert.equal(savedLink.sourceId,draftId);
 cards.main[0].quantity=61;
 db.prepare('UPDATE private_drafts SET payload=? WHERE id=?').run(JSON.stringify(source),draftId);
 const linkedEvent=await (await request(path,eventData)).json();
 assert.equal(linkedEvent.hasList,true);
 assert(!linkedEvent.cardList);
 db.prepare('DELETE FROM private_drafts WHERE id=?').run(draftId);
 const detailPath=path+'?id='+linkedEvent.id;
 assert.equal((await adminRequest(detailPath,undefined,normal.session)).status,403);
 assert.deepEqual((await (await adminRequest(detailPath,undefined,activated.session)).json()).cardList,cards);
 assert.equal((await request(path,{...eventData,id:linkedEvent.id,revision:0,place:'Local'},'PUT')).status,200);
 assert.equal((await request(path,{...eventData,id:linkedEvent.id,revision:1,deck:'TXT'},'PUT')).status,200);
 assert.equal((await (await adminRequest(detailPath,undefined,activated.session)).json()).cardList.main[0].quantity,60);
 db.prepare('DELETE FROM tournaments WHERE id=?').run(linkedEvent.id);
 db.prepare("DELETE FROM tournament_decks WHERE owner=? AND name IN ('Linked','TXT','Published')").run(admEnv.ADMIN_OWNER);
 admEnv.clock=()=>Date.now()+360000;
 const library='admin/tournaments?decks=1';
 const deckData={format:'Modern',name:' Dimir  Tempo ',cover:'Lightning Bolt',coverPrint:{id:crypto.randomUUID(),set:'lea',number:'1'}};
 for(const session of ['',normal.session]){
  assert.equal((await adminRequest(library,undefined,session)).status,403);
  assert.equal((await adminRequest(library,deckData,session)).status,403);
 }
 const saveDeck=data=>adminRequest(library,data,activated.session);
 assert.equal((await saveDeck({name:' ',format:'Modern'})).status,400);
 assert.equal((await saveDeck({...deckData,cover:''})).status,400);
 for(const format of [undefined,'unknown'])assert.equal((await saveDeck({...deckData,format})).status,400);
 const savedDeck=await saveDeck(deckData);
 assert.equal(savedDeck.status,201);
 const stored=await savedDeck.json();
 assert.deepEqual(stored,{...deckData,id:stored.id,name:'Dimir Tempo'});
 assert.equal((await saveDeck({name:'DIMIR tempo',format:'Modern'})).status,409);
 assert.equal((await saveDeck({name:'Burn',format:'Legacy'})).status,201);
 const firstPage=await adminRequest(library+'&limit=1',undefined,activated.session);
 assert.deepEqual((await firstPage.json()).map(d=>d.name),['Burn']);
 const nextPage=await adminRequest(library+'&limit=1&cursor='+firstPage.headers.get('X-Next-Cursor'),undefined,activated.session);
 assert.deepEqual(await nextPage.json(),[stored]);
 const rename=(data,token=activated.session)=>adminRequest(library,data,token,'PUT');
 const editDeck={format:'Pioneer',id:stored.id,original:stored.name,name:'Dimir Control',cover:'Island'};
 assert.equal((await rename(editDeck,normal.session)).status,403);
 assert.equal((await rename({...editDeck,id:99999})).status,409);
 assert.equal((await rename({...editDeck,coverPrint:{id:'invalid'}})).status,400);
 const insertHistory=db.prepare("INSERT INTO tournaments(owner,name,event_date,rounds,deck,cover,cover_print,results) VALUES(?,'Test edit','2026-01-01',1,?,?,?,?)");
 const results=JSON.stringify([{score:'2-1',opponent:'Affinity'}]);
 insertHistory.run(admEnv.ADMIN_OWNER,'DIMIR  Tempo',stored.cover,JSON.stringify(stored.coverPrint),results);
 insertHistory.run(admEnv.ADMIN_OWNER,stored.name,'Opt',null,results);
 insertHistory.run(admEnv.ADMIN_OWNER,'Legacy deck','Forest',null,results);
 const snapshots=()=>db.prepare("SELECT deck,cover,revision,results FROM tournaments WHERE name='Test edit' ORDER BY id").all().map(row=>({...row}));
 assert.equal((await rename({...editDeck,name:'Burn'})).status,409);
 assert.equal((await rename({...editDeck,name:'Legacy deck'})).status,409);
 assert.equal(snapshots()[0].revision,0);
 const renamed=await rename(editDeck);
 assert.equal(renamed.status,200);
 assert.equal((await renamed.json()).format,'Pioneer');
 assert.equal((await adminRequest('admin/tournaments',{name:'Test',date:'2027-01-02',rounds:2,deck:'Dimir Control',format:'Legacy'},activated.session)).status,400);
 assert.equal((await rename(editDeck)).status,409);
 assert.equal((await rename({format:'Legacy',original:'Legacy deck',name:'Elves',cover:'Plains'})).status,200);
 assert.deepEqual(snapshots(),[
  {deck:'Dimir Control',cover:'Island',revision:1,results},
  {deck:'Dimir Control',cover:'Opt',revision:1,results},
  {deck:'Elves',cover:'Plains',revision:1,results}
 ]);
 const deletedDeck={id:stored.id,name:'Dimir Control',original:'Dimir Control'};
 const removeDeck=(body,token=activated.session)=>adminRequest(library,body,token,'DELETE');
 assert.equal((await removeDeck(deletedDeck,normal.session)).status,403);
 assert.equal((await removeDeck({...deletedDeck,id:99999})).status,409);
 assert.equal((await removeDeck(deletedDeck)).status,200);
 assert.equal((await removeDeck(deletedDeck)).status,409);
 assert(!(await (await adminRequest(library,undefined,activated.session)).json()).some(d=>d.id===stored.id));
 const archived=await (await adminRequest('admin/tournaments?rounds=1',undefined,activated.session)).json();
 assert.equal(archived.filter(t=>t.removed&&t.deck==='Dimir Control'&&t.results[0].score==='2-1').length,2);
 assert.equal(archived.filter(t=>!t.removed).length,1);
 db.prepare("DELETE FROM tournaments WHERE name='Test edit'").run();
 delete admEnv.clock;
 const event={format:'Modern',name:' Modern Challenge ',deck:'Dimir',place:'Madrid',date:'2028-02-29',rounds:7};
 const tournaments=(data,token)=>adminRequest('admin/tournaments',data,token);
 for(const token of ['',normal.session]){
  assert.equal((await tournaments(undefined,token)).status,403);
  assert.equal((await tournaments(event,token)).status,403);
 }
 for(const fields of [{cover:'Bolt',coverPrint:{id:'invalid'}},{cover:'a'.repeat(201)},{cover:42},{format:'unknown'},{format:null},{place:'a'.repeat(121)},{deck:''},{name:' '},{name:'a'.repeat(121)},{date:'2027-02-29'},{rounds:0},{rounds:1.5},{rounds:100}]){
  assert.equal((await tournaments({...event,...fields},activated.session)).status,400);
 }
 assert.equal((await tournaments({...event,cover:'Island'},activated.session)).status,400);
 const created=await tournaments(event,activated.session);
 assert.equal(created.status,201);
 const entry=await created.json();
 assert.deepEqual(entry,{id:entry.id,...event,name:'Modern Challenge',cover:'',coverPrint:null,played:0,revision:0,record:{wins:0,losses:0,draws:0}});
 assert.deepEqual(await (await tournaments(undefined,activated.session)).json(),[entry]);
 const update=(body,method='PUT',token=activated.session)=>adminRequest('admin/tournaments',body,token,method);
 const key={id:entry.id,revision:0},first={...key,score:'2-0',opponent:'Burn',round:1};
 assert.equal((await update(first,'PUT',normal.session)).status,403);
 assert.equal((await update({...first,score:'3-0'})).status,400);
 assert.equal((await update({...first,opponent:' '})).status,400);
 assert.equal((await update({...first,round:2})).status,409);
 assert.equal((await update(first)).status,200);
 assert.equal((await update(first)).status,409);
 const scores=['2-0','2-1','1-1','0-0','0-1','1-2','0-2'];
 for(let i=1;i<7;i++)assert.equal((await update({...first,round:i+1,score:scores[i],revision:i})).status,200);
 const detail=()=>adminRequest('admin/tournaments?id='+entry.id,undefined,activated.session);
 assert.deepEqual((await (await detail()).json()).results.map(r=>r.score),scores);
 const history=async()=> (await (await tournaments(undefined,activated.session)).json())[0];
 assert.deepEqual((await history()).record,{wins:2,losses:3,draws:2});
 assert(!('results' in await history()));
 const withRounds=async()=> (await (await adminRequest('admin/tournaments?rounds=1',undefined,activated.session)).json())[0];
 assert.deepEqual((await withRounds()).results,scores.map(score=>({score,opponent:'Burn'})));
 assert.equal((await adminRequest('admin/tournaments?rounds=1',undefined,normal.session)).status,403);
 assert.equal((await update({...first,revision:7,round:8})).status,409);
 assert.equal((await update({...key,...event,revision:7,rounds:6})).status,409);
 // Use a separate minute for the edit/delete cases within the 30-write quota.
 const editTime=Date.now()+60000;
 admEnv.clock=()=>editTime;
 const coverPrint={id:crypto.randomUUID(),set:'lea',number:'1'};
 assert.equal((await saveDeck({name:'Rakdos',format:'Modern15',cover:'Lightning Bolt',coverPrint})).status,201);
 assert.equal((await update({...key,...event,revision:7,cover:'Island'})).status,400);
 assert.equal((await update({...key,...event,revision:7,deck:'Rakdos',format:'Modern15',cover:'Opt'})).status,400);
 assert.equal((await update({...key,...event,revision:7,deck:'Rakdos',place:'Bilbao',format:'Modern15',cover:'Lightning Bolt',coverPrint})).status,200);
 assert.deepEqual((await history()).coverPrint,coverPrint);
 assert.equal((await update({...key,...event,revision:8,deck:'Rakdos',format:'Modern15',coverPrint:null})).status,400);
 assert.equal((await update({...first,revision:8,score:'1-1'})).status,200);
 const edited=await (await detail()).json();
 assert.deepEqual((await history()).record,{wins:1,losses:3,draws:3});
 assert.deepEqual((await withRounds()).results,edited.results);
 assert.deepEqual(edited.coverPrint,coverPrint);
 assert.equal(edited.cover,'Lightning Bolt');assert.equal((await history()).cover,edited.cover);
 assert.equal(edited.format,'Modern15');assert.equal(edited.place,'Bilbao');assert.equal(edited.deck,'Rakdos');assert.equal(edited.results.length,7);assert.equal(edited.results[0].score,'1-1');
 assert.equal((await update({...first,revision:9,score:'1-0'})).status,200);
 const oneZero=await withRounds();
 assert.equal(oneZero.results[0].score,'1-0');
 assert.deepEqual(oneZero.record,{wins:2,losses:3,draws:2});
 assert.deepEqual(tournamentWinrates([{...oneZero,results:oneZero.results.slice(0,1)}]),[
  {format:'Modern15',wins:1,losses:0,rate:100}
 ]);
 const deletion={...key,revision:10,confirmName:edited.name};
 assert.equal((await update(deletion,'DELETE',normal.session)).status,403);
 assert.equal((await update({...deletion,confirmName:'wrong'},'DELETE')).status,409);
 assert.equal((await update(deletion,'DELETE')).status,200);
 assert.equal((await detail()).status,404);
 const savedNames=async()=> (await (await adminRequest(library,undefined,activated.session)).json()).map(row=>row.name);
 assert((await savedNames()).includes('Rakdos'));
 assert((await savedNames()).includes('Dimir'));
 const legacyTournament=await (await tournaments({...event,deck:'Old library'},activated.session)).json();
 assert.equal((await update({id:legacyTournament.id,revision:0,confirmName:legacyTournament.name},'DELETE')).status,200);
 assert((await savedNames()).includes('Old library'));
 assert(!(await savedNames()).includes('Dimir Control'));
 admEnv.clock=()=>Date.now()+240000;
 const jumping=await (await tournaments({...event,rounds:3},activated.session)).json();
 const batch={id:jumping.id,revision:0,edits:[{round:3,score:'1-0',opponent:'Burn'}]};
 assert.equal((await update(batch,'PUT',normal.session)).status,403);
 for(const invalid of [{round:4},{score:'4-1'},{opponent:''},{round:3}]){
  assert.equal((await update({...batch,edits:[...batch.edits,{...batch.edits[0],round:1,...invalid}]})).status,400);
 }
 const jumped=await (await update(batch)).json();
 assert.deepEqual(jumped.results,[null,null,{score:'1-0',opponent:'Burn'}]);
 assert.equal(jumped.played,1);
 assert.deepEqual(jumped.record,{wins:1,losses:0,draws:0});
 assert.equal(tournamentWinrates([jumped])[0].rate,100);
 assert.equal((await update(batch)).status,409);
 assert.equal((await update({...event,id:jumping.id,revision:1,rounds:2})).status,409);
 const complete=await (await update({...batch,revision:1,edits:[
  {round:2,opponent:'Elves',score:'2-1'},{round:3,opponent:'Zoo',score:'1-1'},{round:1,opponent:'Burn',score:'0-2'}
 ]})).json();
 assert.deepEqual(complete.results.map(r=>r.score),['0-2','2-1','1-1']);
 assert.equal(complete.played,3);
 assert.deepEqual(complete.record,{wins:1,losses:1,draws:1});
 assert.equal((await update({id:jumping.id,revision:2,confirmName:jumping.name},'DELETE')).status,200);
 delete admEnv.clock;

}
const me=(await directory()).find(u=>u.self);
assert.equal(me.name,'Admin');
assert.equal((await adminRequest('admin/banner',{jpeg:'invalid'},normal.session,'PUT')).status,403);
assert.equal((await adminRequest('admin/banner',{},normal.session,'DELETE')).status,403);
assert.equal((await adminRequest('admin/banner',{jpeg:'invalid'},activated.session,'PUT')).status,400);
assert.equal((await adminRequest('banner')).status,404);
assert.equal((await removeAdmin('users',{userId:me.id,confirmName:'Admin'})).status,403);
for(const g of pioneerLists.slice(0,2))assert.equal((await adminRequest('guides',g,normal.session)).status,201);
const target=(await directory()).find(u=>u.name==='RegularAccount');
assert.equal(target.guides.length,2);
assert.deepEqual(Object.keys(target).sort(),['avatar','guides','id','minutes','name','self']);
const userId=target.id,guideId=target.guides[0].id;
{
 const active=async()=> (await adminRequest('admin/online',undefined,activated.session)).json();
 assert.equal((await adminRequest('admin/online')).status,403);
 assert.equal((await adminRequest('admin/online',undefined,normal.session)).status,403);
 const start=Date.now();
 admEnv.clock=()=>start;
 assert((await active()).some(r=>r.id===userId&&r.minutes===0));
 assert((await active()).some(r=>r.id===me.id));
 admEnv.clock=()=>start+300001;
 assert(!(await active()).some(r=>r.id===userId));
 assert.equal((await adminRequest('activity',{},normal.session)).status,200);
 assert.equal((await adminRequest('activity',{minutes:900},normal.session)).status,200);
 assert.deepEqual((await active()).filter(r=>r.id===userId),[{id:userId,minutes:1}]);
 admEnv.clock=()=>start+900001;
 assert.equal((await directory()).find(u=>u.id===userId).minutes,1);
 assert.equal((await adminRequest('activity',{},normal.session)).status,200);
 assert.equal((await directory()).find(u=>u.id===userId).minutes,2);
 assert.equal((await directory()).find(u=>u.self).minutes,0);
 assert(!(await (await adminRequest('players',undefined,normal.session)).json()).some(r=>'minutes' in r));
 delete admEnv.clock;
}
assert.equal((await removeAdmin('guides',{userId,guideId},normal.session)).status,403);
const confirmedGuide={userId,guideId,confirmName:target.guides[0].name};
assert.equal((await removeAdmin('guides',{...confirmedGuide,userId:me.id})).status,404);
assert.equal((await removeAdmin('guides',{userId,guideId})).status,400);
assert.equal((await removeAdmin('guides',{...confirmedGuide,confirmName:'wrong'})).status,400);
assert.equal((await directory()).find(u=>u.id===userId).guides.length,2);
assert.equal((await removeAdmin('guides',confirmedGuide)).status,200);
assert.equal((await directory()).find(u=>u.id===userId).guides.length,1);
const victim={userId,confirmName:target.name};
assert.equal((await removeAdmin('users',victim,normal.session)).status,403);
assert.equal((await removeAdmin('users',{...victim,confirmName:'wrong'})).status,400);
const remaining=target.guides[1].id;
await adminRequest('rating',{id:remaining,score:4},activated.session);
await adminRequest('follow',{id:remaining,follow:true},activated.session);
assert.equal((await removeAdmin('users',victim)).status,200);
assert(!(await directory()).some(u=>u.id===userId));
assert.equal((await adminRequest('admin/feedback',{entry:feedbackEntry,message:'test'},activated.session)).status,404);
assert.equal(db.prepare('SELECT count(*) n FROM feedback_replies WHERE entry=?').get(feedbackEntry).n,0);
assert.deepEqual((await visits()).rows,[{day:report.today,name:null,id:null,avatar:null,visits:3}]);
assert.equal((await adminRequest('guides',undefined,normal.session)).status,401);
assert.equal(db.prepare('SELECT count(*) n FROM guides WHERE id=?').get(remaining).n,0);
assert.equal(db.prepare('SELECT count(*) n FROM ratings WHERE guide=?').get(remaining).n,0);
assert.equal(db.prepare('SELECT count(*) n FROM accounts WHERE handle=?').get('regularaccount').n,0);
console.log('Admin directory, deletion and access checks OK');

{
 const sample=(name,publishedAt,format='Modern')=>({name,format,personal:true,raw:{publishedAt}});
 const rows=metagameChoices('abcdefghij','Modern',[sample('abcdefgXYZ',20),sample('abcdefghij',10),
  sample('abcdefXXXX',40),sample('abcdefghij',100,'Legacy'),{...sample('abcdefghij',90),template:true}]);
 assert.deepEqual(rows.map(x=>[x.score,x.created]),[[70,20],[100,10]]);
 visit('metagame/standard/sideboards/Dimir%20Midrange');
 assert(by('a').some(a=>a.className==='compare-choice'&&a.href==='#sta-d06'));
 assert(!by('a').some(a=>a.href==='#mod-d03'));
}
{
 const rows=metagameChoices('Dimir Frog','Modern',[
  {name:'Dimir Midrange',format:'Modern'}, {name:'Dimir Frog',format:'Modern'},
  {name:'Dimir Control',format:'Legacy'}, {name:'UB Control',format:'Modern'},
  {name:'Esper Control',format:'Modern'}, {name:'Dimirx Aggro',format:'Modern'}]);
 assert.deepEqual(rows.map(x=>x.related),['','dimir','dimir']);
 visit('metagame/modern/sideboards/Dimir%20Frog');
 assert(by('a').some(a=>a.className==='compare-choice'&&a.href==='#mod-d03'));
 assert(by('h2').some(n=>n.textContent==='Más sideboards de Dimir'));
}
await import('./security.test.mjs');
