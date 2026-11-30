// Offline cache for when the app is self-hosted (the claude.ai viewer does not run service workers).
// Bump VERSION with every release so installed copies pick up the new game instead of keeping the old one forever.
const VERSION='1.3.1',C='antsim-'+VERSION,F=['./','./index.html','./manifest.json','./icon.svg','./assets.json'];
self.addEventListener('install',e=>{self.skipWaiting();e.waitUntil(caches.open(C).then(c=>c.addAll(F)))});
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(ks=>Promise.all(ks.filter(k=>k.startsWith('antsim-')&&k!==C).map(k=>caches.delete(k)))).then(()=>self.clients.claim())));
// Network first for the game files (so updates arrive), cache as the offline fallback; everything else (fonts) cache first.
self.addEventListener('fetch',e=>{
  if(e.request.method!=='GET')return;
  const u=new URL(e.request.url),own=u.origin===location.origin;
  if(own)e.respondWith(fetch(e.request).then(r=>{if(r.ok){const cp=r.clone();caches.open(C).then(c=>c.put(e.request,cp))}return r}).catch(()=>caches.match(e.request)));
  else e.respondWith(caches.match(e.request).then(r=>r||fetch(e.request).then(n=>{if(n.ok||n.type==='opaque'){const cp=n.clone();caches.open(C).then(c=>c.put(e.request,cp))}return n})));
});
