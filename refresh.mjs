import {parseMetagame,parseResults} from './worker.mjs';
import {readFileSync,writeFileSync,mkdirSync,existsSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {setTimeout as wait} from 'node:timers/promises';

const seed=process.argv.includes('--seed');
const read=(file,prefix)=>JSON.parse(readFileSync(file,'utf8').trim().slice(prefix.length,-1));
const meta=read('docs/metagame.js','const metaSnapshot=');
const results=read('docs/results.js','const resultsSnapshot=');
mkdirSync('live',{recursive:true});
let failures=0;
for(const fmt of Object.keys(meta)){
 const file='live/'+fmt+'.json';
 const previous=existsSync(file)?JSON.parse(readFileSync(file,'utf8')):{};
 const next={meta:meta[fmt],...results[fmt],...previous};
 const pages={};
 for(const page of ['','winrates','tournaments']){
  try{
   if(process.env.MTG_FIXTURES)pages[page]=readFileSync(process.env.MTG_FIXTURES+'/'+fmt+page,'utf8');
   else{
    await wait(1200);
    pages[page]=execFileSync('curl',['-fsSL','--max-time','35','--retry','2','--retry-delay','5','-A','EasySideboard/1.0 (metagame refresh)','https://mtgdecks.net/'+fmt+(page?'/'+page:'')],{encoding:'utf8',maxBuffer:12e6});
   }
  }catch{console.error(fmt,page||'meta','download failed')}
 }
 for(const view of ['meta','winrates','tournaments']){
  try{
   const data=view==='meta'?parseMetagame(fmt,pages[''],pages.winrates):parseResults(fmt,view,pages[view]);
   if(view==='meta'&&data.matchups.some(d=>!d.name||!(d.meta>0&&d.meta<=100)||![d.winrate,d.conv].every(Number.isFinite)))throw Error('Missing metrics');
   if(view==='tournaments'&&data.events.length<10)throw Error('Incomplete events');
   if(view==='winrates'&&(data.decks.length<20||data.opponents.length<10))throw Error('Incomplete matrix');
   data.checkedAt=new Date().toISOString();
   next[view]=data;
   console.log(fmt,view,data.date);
  }catch(e){failures++;console.error(fmt,view,e.message)}
 }
 writeFileSync(file,JSON.stringify(next)+'\n');
 meta[fmt]=next.meta;
 results[fmt]={winrates:next.winrates,tournaments:next.tournaments};
}
if(failures)process.exitCode=1;
else if(seed){
 writeFileSync('docs/metagame.js','const metaSnapshot='+JSON.stringify(meta)+';\n');
 writeFileSync('docs/results.js','const resultsSnapshot='+JSON.stringify(results)+';\n');
}
