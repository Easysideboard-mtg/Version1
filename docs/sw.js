// Keep this project isolated from other Pages sites on the same origin.
const cacheName='easysideboard:'+self.registration.scope;
const files=['./','./index.html','./styles.css','./barlow.ttf','./anton.ttf','./duelist.webp','./dci.webp','./planeswalkers.webp','./metagame.js','./results.js','./pioneer.js','./templates.js','./deck-templates.js','./challenges.js','./app.js','./pdf.js','./data.js','./catalog.js','./names.js','./tokens.js','./model.js','./import.js',
  ...Array.from({length:62},(_,i)=>'./art/'+i+'.webp')];
const assets=new Set(files.map(path=>new URL(path,self.location).href));
self.oninstall=e=>e.waitUntil((async()=>{
  const cache=await caches.open(cacheName);
  await cache.addAll(files.map(path=>new Request(new URL(path,self.location),{cache:'reload'})));
  await self.skipWaiting();
})());
self.onactivate=e=>e.waitUntil(self.clients.claim());
self.onfetch=e=>{
  const url=e.request.url.split('#')[0];
  if(e.request.method!=='GET'||(!assets.has(url)&&!url.startsWith(new URL('./meta/',self.location).href)))return;
  // Revalidate public assets on every visit. Never cache requests to the API.
  e.respondWith((async()=>{
    const cache=await caches.open(cacheName);
    try{
      const res=await fetch(e.request,{cache:'no-cache'});
      if(res.ok)await cache.put(url,res.clone()).catch(()=>{});
      if(res.status<500)return res;
      return (await cache.match(url))||res;
    }catch(err){
      const saved=await cache.match(url);
      if(saved)return saved;
      throw err;
    }
  })());
};
