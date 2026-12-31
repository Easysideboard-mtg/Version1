import fs from 'node:fs';
const files={};
for(const name of fs.readdirSync('docs',{recursive:true})){
 const file='docs/'+name;
 if(!fs.statSync(file).isFile())continue;
 const type={js:'text/javascript',html:'text/html',css:'text/css',webp:'image/webp',ttf:'font/ttf',txt:'text/plain'}[name.split('.').pop()];
 if(name==='.nojekyll'||name==='guia.pdf')continue; // Publicados directamente por GitHub Pages.
 if(!type)throw Error(name);
 files['/'+name]=[type,fs.readFileSync(file,['image/webp','font/ttf'].includes(type)?'base64':'utf8')];
}
fs.mkdirSync('dist/server',{recursive:true});
fs.cpSync('drizzle','dist/drizzle',{recursive:true});
const policy=fs.readFileSync('policy.sha256','utf8').trim().split('\n');
if(new Set(policy).size<3000||policy.some(h=>!/^[0-9a-f]{64}$/.test(h)))throw Error('Invalid offline policy');
// Reuse the six trusted portraits already shipped for existing profiles.
const portraits=[...fs.readFileSync('drizzle/0013_portrait_notices.sql','utf8')
 .matchAll(/SELECT owner,created,'(\/9j\/[A-Za-z0-9+/=]+)'/g)].map(m=>m[1]);
if(new Set(portraits).size!==6||portraits.length!==6)throw Error('Missing default portraits');
const compatibility=fs.readFileSync('vendor/fallback.js','utf8');
fs.writeFileSync('dist/server/index.js',compatibility+'\nconst defaultPortraits='+JSON.stringify(portraits)+';\nconst blockedPasswords=new Set('+JSON.stringify(policy)+');\n'+fs.readFileSync('worker.mjs','utf8')+'\nconst files='+JSON.stringify(files)+';');
