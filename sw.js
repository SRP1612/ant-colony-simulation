// Offline cache for when the app is self-hosted (the claude.ai viewer does not run service workers).
// Bump VERSION with every release so installed copies pick up the new game instead of keeping the old one forever.
const VERSION='1.8.0',C='antsim-'+VERSION;
// files:begin (written by tools/build.js)
const F=['./','./index.html','./manifest.json','./icon.svg','./assets.json','./src/audio.js','./src/bridge.js','./src/config.js','./src/main.js','./src/render/camera.js','./src/render/layers.js','./src/render/overlays.js','./src/render/paint.js','./src/render/props.js','./src/render/render.js','./src/render/sprites.js','./src/render/underground.js','./src/settings.js','./src/sim/ants.js','./src/sim/colony.js','./src/sim/combat.js','./src/sim/commands.js','./src/sim/creatures.js','./src/sim/debug.js','./src/sim/dig.js','./src/sim/fields.js','./src/sim/goals.js','./src/sim/grid.js','./src/sim/hooks.js','./src/sim/host.js','./src/sim/index.js','./src/sim/inspect.js','./src/sim/predators.js','./src/sim/rival.js','./src/sim/save.js','./src/sim/savefile.js','./src/sim/species.js','./src/sim/state.js','./src/sim/summary.js','./src/sim/track.js','./src/sim/wire.js','./src/sim/worker.js','./src/ui/dom.js','./src/ui/goals.js','./src/ui/hud.js','./src/ui/inspector.js','./src/ui/minimap.js','./src/ui/pack.js','./src/ui/share.js','./src/ui/sheet.js','./src/ui/slots.js','./src/ui/stats.js','./src/ui/title.js','./src/ui/tools.js','./src/util/math.js','./src/util/rng.js','./src/util/units.js','./src/view.js','./src/world/noise.js','./src/world/props.js','./src/world/terrain.js','./src/world/underground.js','./src/world/worldgen.js'];
// files:end
self.addEventListener('install',e=>{self.skipWaiting();e.waitUntil(caches.open(C).then(c=>c.addAll(F)))});
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(ks=>Promise.all(ks.filter(k=>k.startsWith('antsim-')&&k!==C).map(k=>caches.delete(k)))).then(()=>self.clients.claim())));
// Network first for the game files (so updates arrive), cache as the offline fallback; everything else (fonts) cache first.
// v1.7: offline, an address with a query (?seed=… world links, ?worker=1) falls back to the cached file without it,
// and any page navigation falls back to the cached index.html.
const offline=req=>caches.match(req).then(r=>r||caches.match(req,{ignoreSearch:true})).then(r=>r||(req.mode==='navigate'?caches.match('./index.html'):undefined));
self.addEventListener('fetch',e=>{
  if(e.request.method!=='GET')return;
  const u=new URL(e.request.url),own=u.origin===location.origin;
  if(own&&u.pathname.includes('/docs/'))return;   // the booklet (a 5 MB PDF) stays out of the offline cache
  if(own)e.respondWith(fetch(e.request).then(r=>{if(r.ok){const cp=r.clone();caches.open(C).then(c=>c.put(e.request,cp))}return r}).catch(()=>offline(e.request)));
  else e.respondWith(caches.match(e.request).then(r=>r||fetch(e.request).then(n=>{if(n.ok||n.type==='opaque'){const cp=n.clone();caches.open(C).then(c=>c.put(e.request,cp))}return n})));
});
