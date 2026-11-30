// Golden-run test: a fixed seed, fixed settings and N fixed ticks with no UI must give a byte-identical save snapshot.
// The same cases run in the browser (run.js, or this file on its own) and in plain Node (node_sim.js), and all must
// match the hashes in golden.json.
//   node golden.js <folder>            check the browser against golden.json
//   node golden.js <folder> --record   (re)record golden.json from the browser
const fs=require('fs'),path=require('path'),crypto=require('crypto');

const TICKS=1800*6;   // 6 sim-minutes at the fixed 1/30 s step
const ASPECT=1.8;     // map height = width x 1.8, so the result never depends on the window
const SETTINGS={foodRate:40,decay:40,moist:25,speed:1,aggr:30,season:'auto',predators:true,overlay:true};
const SEEDS=[1,20261129,0xC0FFEE];
const COMBOS=[['harvester','forest','M'],['leafcutter','jungle','M'],['fire','desert','M']];
const CASES=[];for(const seed of SEEDS)for(const [species,biome,map] of COMBOS)CASES.push({name:`${seed}_${species}_${biome}_${map}`,seed,species,biome,map});
const GOLDEN=path.join(__dirname,'golden.json');

// Canonical text of a snapshot: typed arrays become their bytes in hex; the camera is view state, not sim, so it is left out.
// This function also runs inside the page, so it must not use Node APIs.
// v1.5: run and F (save.js, the resume state a load used to miss) are left out too, so the v1.4 hashes still apply; the
// drift test (drift.js) hashes the whole snapshot.
function canon(snap,all){
  delete snap.cams;if(!all){delete snap.run;delete snap.F}
  const H='0123456789abcdef';
  return JSON.stringify(snap,(k,v)=>{
    if(!ArrayBuffer.isView(v))return v;
    const u=new Uint8Array(v.buffer,v.byteOffset,v.byteLength);let s='';
    for(let i=0;i<u.length;i++)s+=H[u[i]>>4]+H[u[i]&15];
    return{ta:v.constructor.name,hex:s};
  });
}
const sha256=s=>crypto.createHash('sha256').update(s,'utf8').digest('hex');

// One case, given the antsim API (window.antsim in the browser, the sim modules in Node). Returns the canonical text.
// Also runs inside the page.
function runCase(A,c,ticks,settings,aspect){
  A.headless=true;A.setSpeed&&A.setSpeed(0);Object.assign(A.S,settings,{map:c.map});
  A.init('balanced',{species:c.species,biome:c.biome,seed:c.seed,aspect});
  for(let i=0;i<ticks;i++)A.tick(1/30);
  const st=A.state;
  return{text:canon(A.snapshot()),ants:st.ants.length,brood:st.brood.length,food:Math.round(st.col.food),simT:Math.round(st.simT)};
}

// browser side: one fresh page per case (run.js gives every case its own page)
async function runInPage(pg,c){
  const r=await pg.evaluate(async(c,ticks,settings,aspect,canonSrc,runSrc)=>{
    const canon=eval('('+canonSrc+')'),runCase=eval('('+runSrc+')');
    const t0=performance.now(),r=runCase(window.antsim,c,ticks,settings,aspect);
    const d=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(r.text));
    r.hash=[...new Uint8Array(d)].map(b=>b.toString(16).padStart(2,'0')).join('');r.bytes=r.text.length;delete r.text;r.ms=Math.round(performance.now()-t0);
    return r;
  },c,TICKS,SETTINGS,ASPECT,canon.toString(),runCase.toString());
  return r;
}
function loadGolden(){try{return JSON.parse(fs.readFileSync(GOLDEN,'utf8'))}catch(e){return null}}
function compare(name,hash){
  const g=loadGolden(),want=g&&g.cases.find(x=>x.name===name);
  return want?{match:want.hash===hash,want:want.hash}:{match:false,want:'(not recorded)'};
}
module.exports={TICKS,ASPECT,SETTINGS,CASES,canon,sha256,runCase,runInPage,loadGolden,compare,GOLDEN};

if(require.main===module)(async()=>{
  const http=require('http'),puppeteer=require('puppeteer-core');
  const root=path.resolve(process.argv[2]||'../..'),record=process.argv.includes('--record');
  const types={'.html':'text/html','.json':'application/json','.js':'text/javascript','.svg':'image/svg+xml'};
  const srv=http.createServer((q,r)=>{const u=decodeURIComponent(q.url.split('?')[0]),f=path.join(root,u==='/'?'index.html':u);
    fs.readFile(f,(e,b)=>{if(e){r.writeHead(404);r.end();return}r.writeHead(200,{'content-type':types[path.extname(f)]||'application/octet-stream'});r.end(b)})});
  await new Promise(r=>srv.listen(0,r));const port=srv.address().port;
  const br=await puppeteer.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe',headless:'new',args:['--no-first-run']});
  const out=[];let bad=0;
  for(const c of CASES){
    const pg=await br.newPage();const errs=[];pg.on('pageerror',e=>errs.push(e.message));
    await pg.setViewport({width:390,height:844,deviceScaleFactor:2,isMobile:true,hasTouch:true});
    await pg.goto(`http://localhost:${port}/index.html`,{waitUntil:'load'});await new Promise(r=>setTimeout(r,1200));
    const r=await runInPage(pg,c);await pg.close();
    const cmp=compare(c.name,r.hash);if(!record&&!cmp.match)bad++;
    out.push({...c,...r,errors:errs});console.error(c.name,r.hash.slice(0,16),record?'':cmp.match?'match':'MISMATCH (want '+cmp.want.slice(0,16)+')',`${r.ms} ms`,r.ants,'ants');
  }
  await br.close();srv.close();
  if(record){fs.writeFileSync(GOLDEN,JSON.stringify({note:'Golden-run hashes: see golden.js. Re-record only when the simulation is meant to change.',ticks:TICKS,aspect:ASPECT,settings:SETTINGS,
    cases:out.map(o=>({name:o.name,seed:o.seed,species:o.species,biome:o.biome,map:o.map,hash:o.hash,ants:o.ants,brood:o.brood,food:o.food,simT:o.simT}))},null,1)+'\n');console.error('recorded',GOLDEN)}
  console.log(bad?`GOLDEN: ${bad} mismatch(es)`:record?'GOLDEN: recorded':'GOLDEN: all match');process.exit(bad?1:0);
})();
