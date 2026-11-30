// v1.7 mechanics check, plain Node: honeypot repletes, harvester granary sprouts, fire-ant flood resilience, the leaf
// food tool, the Keeper commands (beacon, ordered raid, chamber role and lock, Sandbox Lab), the trilobite fix and the
// wire format (carried brood stage, repletes, sprouts, beacon). Every scenario that should be deterministic is run twice
// from the same seed and must hash the same; the honeypot and harvester scenarios also save, load and carry on with
// zero drift.
//   node mechanics_check.js <folder>
const path=require('path'),{pathToFileURL}=require('url');
const G=require('./golden.js');
const root=path.resolve(process.argv[2]||'../..'),U=p=>pathToFileURL(path.join(root,p)).href;
let fails=0,passes=0;
const ok=(cond,msg)=>{if(cond){passes++;console.error('  ok  ',msg)}else{fails++;console.error('  FAIL',msg)}};

(async()=>{
  const {api,sim,snapshot,restore}=await import(U('src/sim/index.js'));
  const {CMD}=await import(U('src/sim/commands.js'));
  const SF=await import(U('src/sim/savefile.js'));
  const W=await import(U('src/sim/wire.js'));
  const I=await import(U('src/sim/inspect.js'));
  const UG=await import(U('src/world/underground.js'));
  const {hooks}=await import(U('src/sim/hooks.js'));
  const {CGR,CBD,CMI,G:SKY}=await import(U('src/config.js'));
  const toasts=[],sounds=[];
  hooks.toast=m=>toasts.push(m);hooks.audio={play:n=>sounds.push(n)};
  const DT=1/30,tick=n=>{for(let i=0;i<n;i++)api.tick(DT)};
  const hash=()=>G.sha256(G.canon(snapshot(),true));
  function start(species,biome,seed,map='M',season='Summer'){
    api.headless=true;Object.assign(api.S,G.SETTINGS,{map,season});
    api.init('balanced',{species,biome,seed,aspect:G.ASPECT});toasts.length=0;sounds.length=0;
  }
  /* save -> load -> carry on must equal carrying on (as drift.js), from whatever state the scenario reached */
  async function drift(M){
    const rec=await SF.packSave(snapshot());
    tick(M);const a=hash();
    const d=await SF.unpackSave(rec);restore(d);tick(M);const b=hash();
    restore(d);tick(M);const c=hash();
    return a===b&&b===c;
  }

  /* ---- 1. honeypot repletes ---- */
  console.error('1. honeypot repletes');
  async function honeypot(){
    start('honeypot','desert',3);sim.col.food=220;tick(30*30);
    const n0=sim.repletes.length,made=sim.col.repletesMade;
    ok(n0>0,`well fed: ${n0} repletes hang from deep ceilings`);
    ok(sim.repletes.every(r=>r.kind==='replete'&&r.L==='U'&&r.max===8&&sim.soil[r.y*sim.W+r.x]===0&&sim.soil[(r.y-1)*sim.W+r.x]>0&&(sim.CH[r.ch].cy-SKY)/(sim.H-SKY)>.28),'each sits on an open cell under a solid roof in a deep chamber');
    ok(Math.abs(sim.col.repleteFood-sim.repletes.reduce((s,r)=>s+r.amt,0))<1e-9,`col.repleteFood tracks the stored nectar (${sim.col.repleteFood.toFixed(1)})`);
    ok(sounds.includes('replete'),'the replete sound plays');
    const r0=sim.repletes[0],info=I.inspectInfo(I.findEntity('replete',r0.id));
    ok(info.title==='Honeypot replete'&&info.rows.map(r=>r[0]).join()==='Stored nectar,Fullness,Chamber,Where','inspector: Honeypot replete with its four rows');
    ok(I.kindOf(r0)==='replete','kindOf: replete');
    // famine: the repletes feed the colony
    const stored=sim.col.repleteFood;sim.col.food=0;tick(30*4);
    ok(sim.col.repleteFood<stored-1&&sim.col.food>0,`famine: repletes give back nectar (${stored.toFixed(1)} -> ${sim.col.repleteFood.toFixed(1)}, granary ${sim.col.food.toFixed(1)})`);
    // collapse: a filled replete cell bursts into honeydew
    const r=sim.repletes[0],hd=sim.uFood.filter(u=>u.k==='honeydew').reduce((s,u)=>s+u.amt,0),want=Math.max(1,Math.round(r.amt/2));
    CMD.blockCell(r.x,r.y);
    const hd2=sim.uFood.filter(u=>u.k==='honeydew').reduce((s,u)=>s+u.amt,0);
    ok(!sim.repletes.includes(r)&&hd2-hd===want,`blocked cell: the replete bursts into ${want} honeydew`);
    sim.col.food=120;tick(30*10);
    ok(sim.col.repletesMade>made,'well fed again: new repletes swell');
    return {h:hash(),drift:await drift(900)};
  }
  const h1=await honeypot(),h1b=await honeypot();
  ok(h1.drift,'honeypot: save -> load -> carry on with zero drift');
  ok(h1.h===h1b.h,'honeypot: the same seed gives the same colony');

  /* ---- 2. harvester granary sprouts ---- */
  console.error('2. harvester sprouts');
  async function sprouts(){
    start('harvester','forest',1);tick(30*20);sim.col.food=60;
    const gran=sim.CH[CGR].cells;const f0=sim.col.food,mid0=sim.col.midden;
    for(let s=0;s<6*30;s++){for(const i of gran)sim.water[i]=1;api.tick(DT)}
    const n=sim.sprouts.length;
    ok(n>0&&sim.col.sproutsMade>0,`flooded granary: ${sim.col.sproutsMade} seeds sprouted`);
    ok(sim.sprouts.every(p=>sim.cham[p.y*sim.W+p.x]===CGR&&p.ch===CGR&&p.t<=90),'sprouts sit in the granary');
    ok(sim.col.food<f0,'each sprout spoils stored food');
    ok(sounds.includes('sprout'),'the sprout sound plays');
    ok(sim.events.filter(e=>/sprouting/.test(e.m)).length===1,'logged once per flood');
    const mid=await drift(300);
    tick(30*95);
    ok(sim.sprouts.length===0,`after the flood: all cleared or rotted (${sim.col.sproutsCleared} pulled out by workers)`);
    ok(sim.col.sproutsCleared>0||sim.col.midden>mid0,'cleared sprouts go to the midden');
    return {h:hash(),drift:mid};
  }
  const h2=await sprouts(),h2b=await sprouts();
  ok(h2.drift,'sprouts: save -> load -> carry on with zero drift (mid-flood)');
  ok(h2.h===h2b.h,'sprouts: the same seed gives the same colony');

  /* ---- 3. fire-ant flood resilience ---- */
  console.error('3. fire-ant flood resilience');
  function flood(species){
    start(species,'forest',5);tick(30*5);sim.col.food=0;
    const deep=(SKY+2)*sim.W;for(const a of sim.ants)a.energy=1;
    for(let s=0;s<5*30;s++){for(let i=deep;i<sim.N;i++)if(sim.soil[i]===0)sim.water[i]=.7;api.tick(DT)}
    const U=sim.ants.filter(a=>a.L==='U'&&a.role!=='queen');
    const e=U.reduce((s,a)=>s+a.energy,0)/U.length,pan=U.filter(a=>a.panic>0).length/U.length;
    // brood in a chamber with 2+ nurses, soaked for over 4 s
    sim.nurseIn.fill(5);const nb=sim.brood.length;for(const b of sim.brood){b.wet=5;b.carried=false}
    api.tick(DT);
    return {e,pan,broodKept:sim.brood.length/Math.max(1,nb)};
  }
  const fi=flood('fire'),ha=flood('harvester');
  ok(fi.e>ha.e+.05,`flooded tunnels drain fire ants less (energy ${fi.e.toFixed(2)} vs harvester ${ha.e.toFixed(2)})`);
  ok(fi.pan<ha.pan,`fire ants keep their heads below 85% water (panicking ${Math.round(fi.pan*100)}% vs ${Math.round(ha.pan*100)}%)`);
  ok(fi.broodKept>.9&&ha.broodKept<.1,`fire-ant brood rafts survive a soaking with nurses about (kept ${Math.round(fi.broodKept*100)}% vs ${Math.round(ha.broodKept*100)}%)`);

  /* ---- 4. leafcutter leaf tool ---- */
  console.error('4. leaf tool');
  start('leafcutter','jungle',20261129);
  {const x=sim.ex+9,y=sim.ey+7;let leaf0=0;for(let i=0;i<sim.N;i++)if(sim.fQ[i]===4&&sim.fAmt[i]>0)leaf0++;
    sim.col.leafCells=leaf0;CMD.food(x+.5,y+.5,4);
    let leaf1=0;for(let i=0;i<sim.N;i++)if(sim.fQ[i]===4&&sim.fAmt[i]>0)leaf1++;
    ok(leaf1>leaf0,`CMD.food(x, y, 4) drops leaf fragments (${leaf1-leaf0} new leaf cells)`);
    ok(sim.col.leafCells===leaf1,`col.leafCells follows (${sim.col.leafCells})`);
    let mx=0;for(let i=0;i<sim.N;i++)if(sim.fQ[i]===4)mx=Math.max(mx,sim.fAmt[i]);ok(mx<=8,'a leaf cell holds at most 8');}

  /* ---- 5. Keeper commands ---- */
  console.error('5. Keeper commands');
  function keeper(log){
    start('fire','forest',7);tick(30*30);
    // beacon: trail
    const bx=sim.ex+12,by=sim.ey-6;
    const b=CMD.beacon('trail',bx,by);
    log(b&&sim.beacon.kind==='trail'&&sim.beacon.t===45&&sim.beacon.maxT===45,'beacon trail placed (t = maxT = 45)');
    log(toasts.includes('Explore marker placed: scouts are heading over')&&sounds.includes('beacon'),'toast and beacon sound');
    tick(30*3);log(sim.food[(by|0)*sim.W+(bx|0)]>0,'the explore marker scents the ground');
    CMD.beacon('trail',bx+1,by);log(sim.beacon===null,'tapping the same kind close by lifts it');
    CMD.beacon('trail',bx,by);tick(30*46);log(sim.beacon===null,'it fades after 45 s');
    // beacon: rally
    const rx=sim.ex-10,ry=sim.ey+4;CMD.beacon('rally',rx,ry);
    log(toasts.includes('Rally banner planted: soldiers are converging'),'rally banner toast');
    const near=()=>sim.ants.filter(a=>a.role==='soldier'&&a.L==='S'&&Math.hypot(a.x-rx,a.y-ry)<6).length,n0=near();
    tick(30*25);const n1=near();log(n1>n0&&n1>=2,`soldiers converge on the banner (${n0} -> ${n1})`);
    CMD.beacon(null);log(sim.beacon===null,'beacon(null) clears it');
    // ordered raid
    const R=sim.rival,pop=R.pop;R.pop=0;log(CMD.orderRaid()===false&&toasts.at(-1)==='No rival colony to raid right now','no raid without a rival');R.pop=pop;
    api.S.season='Winter';api.tick(DT);log(CMD.orderRaid()===false&&toasts.at(-1)==='Too cold to march in winter','no raid in winter');api.S.season='Summer';api.tick(DT);
    sim.col.rain=.6;log(CMD.orderRaid()===false&&toasts.at(-1)==='Wait for the storm to pass before marching','no raid in a storm');sim.col.rain=0;
    const sold=sim.ants.filter(a=>a.role==='soldier');const saved=sold.map(a=>a.energy);for(const a of sold)a.energy=.2;
    log(CMD.orderRaid()===false&&toasts.at(-1)==='Need at least 4 rested soldiers to launch a raid','no raid with tired soldiers');
    sold.forEach((a,k)=>a.energy=Math.max(.9,saved[k]));
    log(CMD.orderRaid()===true&&!!sim.col.raid,'ordered raid marches');
    log(CMD.orderRaid()===false&&toasts.at(-1)==='Your raid column is already marching','only one raid at a time');
    tick(30*10);
    // chamber role and lock
    log(CMD.setChamberRole(0,'granary')===false,'the queen chamber keeps its job');
    log(CMD.setChamberRole(CBD,'granary')===true&&sim.CH[CBD].role==='granary'&&sim.CH[CBD].name==='Granary II','Nursery, deep -> Granary II');
    log(sounds.includes('chime'),'chime on reassign');
    log(CMD.setChamberRole(CMI,'spare')===false&&sim.CH[CMI].role==='midden','the last midden cannot be given away');
    log(CMD.setChamberRole(CBD,'nursery')===true&&sim.CH[CBD].name==='Nursery, deep','back to a nursery: its founding name returns');
    log(CMD.toggleChamberLock(CGR)===true&&sim.CH[CGR].locked===true,'lock a chamber');
    const cells=sim.CH[CGR].cells.length;sim.col.food=3000;tick(30*40);
    log(sim.CH[CGR].cells.length===cells&&!sim.digPlan.some(p=>p.ch===CGR&&!p.rubble),`a locked granary is not expanded (${cells} cells)`);
    log(CMD.toggleChamberLock(CGR)===false&&sim.CH[CGR].locked===false,'unlock it');
    // sandbox
    const c0={b:sim.beetles.length,s:sim.spiders.length,w:sim.worms.length,p:sim.pastures.length,pi:sim.pits.length,a:sim.ants.length};
    let meat0=0;for(let i=0;i<sim.N;i++)if(sim.fQ[i]===3)meat0+=sim.fAmt[i];
    CMD.sandbox('beetle');CMD.sandbox('spider',sim.ex+8,sim.ey-8);CMD.sandbox('worm');CMD.sandbox('pasture');CMD.sandbox('pit');CMD.sandbox('meat');CMD.sandbox('workers');
    sim.col.burst=10;sim.col.rain=.8;CMD.sandbox('clear_rain');
    let meat1=0;for(let i=0;i<sim.N;i++)if(sim.fQ[i]===3)meat1+=sim.fAmt[i];
    log(sim.col.sandbox===true,'col.sandbox is set');
    log(sim.beetles.length===c0.b+1&&sim.spiders.length===c0.s+1&&sim.worms.length===c0.w+1,'sandbox: beetle, spider, worm');
    log(sim.pastures.length===c0.p+1&&sim.pits.length===c0.pi+1,'sandbox: pasture, pit');
    log(meat1>meat0+20,'sandbox: a heap of meat');
    log(sim.ants.length===c0.a+20,'sandbox: 20 workers hatch');
    log(sim.col.rain===0&&sim.col.burst===0&&sim.col.shower===null,'sandbox: rain cleared');
    for(let k=0;k<6;k++)CMD.sandbox('beetle');log(sim.beetles.length<=4,'at most 4 beetles');
    tick(30*20);
    return hash();
  }
  const k1=keeper(ok),k2=keeper(()=>{});
  ok(k1===k2,'Keeper commands: the same seed and taps give the same colony');

  /* ---- 6. trilobite + wire ---- */
  console.error('6. fossils and wire');
  ok(UG.FOSSILS[3]==='A fossil trilobite',`FOSSILS[3] is '${UG.FOSSILS[3]}'`);
  start('honeypot','desert',3);sim.col.food=200;tick(30*20);
  sim.sprouts.push({x:sim.ex,y:SKY+3,ch:-1,t:90});CMD.beacon('rally',sim.ex+5,sim.ey+5);
  const nurses=sim.ants.filter(a=>a.L==='U'&&a.role!=='queen').slice(0,4),ids=nurses.map(a=>a.id);
  const br=[0,1,2].map(s=>sim.brood.find(b=>b.stage===s)||{stage:s});
  nurses.forEach((a,k)=>{a.carry=3;if(k<3)a.item=br[k];else{a.item=null;a.cstage=2}});
  const reps=sim.repletes.map(r=>({...r})),bc={...sim.beacon},spr=sim.sprouts.map(p=>({x:p.x,y:p.y}));
  const {buf,h}=W.packFrame(null,{});
  ok(reps.length>0,`${reps.length} repletes to ship`);
  W.resetMirror();W.unpackFrame(buf,h);   // the page side (overwrites this sim: last test)
  const st=ids.map(id=>sim.ants.find(a=>a.id===id).cstage);
  ok(st.join()==='0,1,2,2',`carried brood stage survives the wire (${st.join()})`);
  ok(JSON.stringify(sim.repletes.map(r=>[r.kind,r.id,r.x,r.y,r.ch,r.amt,r.max,r.L]))===JSON.stringify(reps.map(r=>[r.kind,r.id,r.x,r.y,r.ch,r.amt,r.max,r.L])),'repletes survive the wire');
  ok(JSON.stringify(sim.sprouts)===JSON.stringify(spr),'sprouts survive the wire');
  ok(JSON.stringify(sim.beacon)===JSON.stringify(bc),'beacon survives the wire');
  ok(h.col.sandbox===false&&typeof h.col.repleteFood==='number','header col carries sandbox and repleteFood');

  console.log(fails?`MECHANICS: ${fails} of ${fails+passes} checks failed`:`MECHANICS: all ${passes} checks pass`);process.exit(fails?1:0);
})().catch(e=>{console.error(e);process.exit(1)});
