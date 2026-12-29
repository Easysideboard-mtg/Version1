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
fs.writeFileSync('dist/server/index.js',fs.readFileSync('worker.mjs','utf8')+'\nconst files='+JSON.stringify(files)+';');
