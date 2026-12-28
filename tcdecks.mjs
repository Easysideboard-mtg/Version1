const root='https://www.tcdecks.net/';
export const formatURL=root+'format.php?format=2015%20Modern';
export function period(now){
 const month=d=>d.toISOString().slice(0,7);
 const start=month(new Date(Date.UTC(now.getUTCFullYear(),now.getUTCMonth()-1,1))),end=month(now);
 return {start,end,source:root+'tierdecks.php?format=2015+Modern&finicio='+start+'&ffinal='+end+'&src=all'};
}
const clean=s=>s.replace(/<[^>]+>/g,' ').replace(/&amp;/g,'&').replace(/&#0?39;|&apos;/g,"'").replace(/&quot;/g,'"').replace(/&nbsp;|\s+/g,' ').trim();
const stamp=now=>({date:now.toISOString().slice(0,10),checkedAt:now.toISOString()});
export function parseTCMeta(html,now){
 const range=period(now);
 if(!html.includes(range.source.slice(root.length).replaceAll('&','&amp;')))throw Error('Periodo TC Decks inesperado');
 const total=Number(html.match(/Metagame Overview[^<]*?\((\d+) decks?\)/i)?.[1]);
 const chart=JSON.parse(html.match(/const chartData\s*=\s*(\[[^;]+\]);/)?.[1]||'[]');
 const points=new Map();
 for(const [,name,n] of html.matchAll(/href="archetype\.php\?archetype=([^"&]+)&amp;format=2015\+Modern&amp;src=all"\s*>[^<]*<\/a>[\s\S]{0,180}?(\d+) pts?\b/g)){
  points.set(decodeURIComponent(name.replaceAll('+',' ')),Number(n));
 }
 if(!total||!points.size||chart.some(d=>!d.label||!Number.isInteger(d.value)||d.value<1)||chart.reduce((n,d)=>n+d.value,0)!==total)throw Error('Resumen incompleto de TC Decks');
 const matchups=chart.map(({label:name,value:count})=>({
  name,count,meta:100*count/total,points:points.get(name)??null,
  source:name==='Rogue'?range.source+'#metagame':root+'archetype.php?'+new URLSearchParams({archetype:name,format:'2015 Modern',src:'all'}),
  art:name.toLowerCase().replace(/[^a-z0-9]+/g,'_')
 })).sort((a,b)=>b.count-a.count||b.points-a.points);
 return {...stamp(now),...range,total,matchups};
}
export function parseTCEvents(html,now){
 if(!html.includes('2015 Modern')||!html.includes('tc-format-events'))throw Error('Formato TC Decks inesperado');
 const events=[];
 for(const [,id,row] of html.matchAll(/data-href="deck\.php\?id=(\d+)">([\s\S]*?)<\/tr>/g)){
  const [name,players,day]=[...row.matchAll(/<a href="deck\.php\?id=\d+">([\s\S]*?)<\/a>/g)].map(m=>clean(m[1]));
  if(!name||!/^\d\d\/\d\d\/\d{4}$/.test(day))throw Error('Torneo incompleto');
  events.push({name,players:parseInt(players)||null,day,url:root+'deck.php?id='+id});
  if(events.length===20)break;
 }
 if(events.length<10)throw Error('Faltan torneos TC Decks');
 return {...stamp(now),source:formatURL,events};
}
