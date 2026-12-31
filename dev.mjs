import http from 'node:http';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
import worker from './dist/server/index.js';
const db=new DatabaseSync(':memory:');
db.exec(readFileSync('drizzle/0000_guides.sql','utf8'));
db.exec(readFileSync('drizzle/0001_profiles.sql','utf8'));
db.exec(readFileSync('drizzle/0002_community.sql','utf8'));
db.exec(readFileSync('drizzle/0003_profile_details.sql','utf8'));
db.exec(readFileSync('drizzle/0004_follows.sql','utf8'));
db.exec(readFileSync('drizzle/0005_ratings.sql','utf8'));
db.exec(readFileSync('drizzle/0006_catalog_views.sql','utf8'));
db.exec(readFileSync('drizzle/0007_site_banner.sql','utf8'));
db.exec(readFileSync('drizzle/0008_site_visits.sql','utf8'));
db.exec(readFileSync('drizzle/0009_avatars.sql','utf8'));
db.exec(readFileSync('drizzle/0010_feedback.sql','utf8'));
db.exec(readFileSync('drizzle/0011_notifications.sql','utf8'));
db.exec(readFileSync('drizzle/0012_favorites.sql','utf8'));
db.exec(readFileSync('drizzle/0013_portrait_notices.sql','utf8'));
db.exec(readFileSync('drizzle/0014_welcome_notices.sql','utf8'));
db.exec(readFileSync('drizzle/0015_notice_views.sql','utf8'));
db.exec(readFileSync('drizzle/0016_decklist_names.sql','utf8'));
const env={DB:{batch(stmts){
 db.exec('BEGIN');try{const out=stmts.map(s=>s.run());db.exec('COMMIT');return out}
 catch(e){db.exec('ROLLBACK');throw e}
},prepare(q){return {bind(...v){return {all:()=>({results:db.prepare(q).all(...v)}),run:()=>db.prepare(q).run(...v)}}}}}};
const port=process.env.PORT||Number(process.argv[process.argv.indexOf('--port')+1])||4173;
http.createServer(async(req,res)=>{
 const parts=[];for await(const part of req)parts.push(part);
 const headers={...req.headers,'oai-authenticated-user-id':'local-demo'};
 const request=new Request('http://'+headers.host+req.url,{headers,method:req.method,body:parts.length?Buffer.concat(parts):undefined});
 const out=await worker.fetch(request,env);
 res.writeHead(out.status,Object.fromEntries(out.headers));res.end(Buffer.from(await out.arrayBuffer()));
}).listen(port,'0.0.0.0');
