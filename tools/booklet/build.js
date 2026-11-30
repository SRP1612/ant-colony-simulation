// Builds the instruction booklet: docs/booklet/index.html (source, also the web version) -> Ant_Colony_Simulation_Booklet.pdf.
//   node tools/booklet/build.js [repoRoot] [--png <dir>] [--force]
// 1. Brings the source up to date with the game: the version (sw.js), and the generated tables between
//    <!-- gen:NAME --> markers: maps (src/config.js MAPS), goals (src/sim/goals.js GOALS), alerts (src/ui/goals.js ALERTS),
//    presets (src/config.js PRESETS). Places the numbered markers on annotated screenshots from shots/layout.json.
// 2. Prints it with headless Chrome to A5 pages, after checking that nothing on any page overflows (exit 1 if it does,
//    unless --force). --png also saves every page as a PNG (print layout, 2x) for checking by eye.
// Pictures come from tools/booklet/shots.js; run it first when the game's look changes.
const http=require('http'),fs=require('fs'),path=require('path'),{pathToFileURL}=require('url');
const args=process.argv.slice(2),flag=n=>args.includes('--'+n),opt=n=>{const i=args.indexOf('--'+n);return i>=0?args[i+1]:null};
const root=path.resolve(args[0]&&!args[0].startsWith('--')?args[0]:path.join(__dirname,'..','..'));
const puppeteer=require(require.resolve('puppeteer-core',{paths:[path.join(root,'tools','test'),__dirname]}));
const CHROME=process.env.CHROME||'C:/Program Files/Google/Chrome/Application/chrome.exe';
const DIR=path.join(root,'docs','booklet'),SRC=path.join(DIR,'index.html'),PDF=path.join(DIR,'Ant_Colony_Simulation_Booklet.pdf');
const esc=s=>String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
const pct=v=>Math.round(v*100)+'%';

/* what each alert means for the player, by id; the titles and severities are read from the game */
const ALERT_WHEN={
  outbreak:'Disease reached 30%. Clear corpses, give the midden room',
  flood:'Rain is pouring down the open entrance',
  starve:'The granary is empty and workers are weakening',
  queen:'No eggs for a minute outside winter. The card says why',
  crack:'A wide chamber in dry soil is about to fall in',
  raid:'A rival raid column is marching on your nest',
  plug:'Workers sealed the entrance against heavy rain',
  heat:'Desert noon above 104°F: foragers shelter',
  wither:'Leafcutters: the fungus garden is failing'
};

function gen(html,name,body){
  const re=new RegExp(`(<!-- gen:${name} -->)[\\s\\S]*?(<!-- /gen:${name} -->)`);
  if(!re.test(html))throw new Error(`index.html has no <!-- gen:${name} --> block`);
  return html.replace(re,`$1\n    ${body}\n    $2`);
}
async function update(){
  let h=fs.readFileSync(SRC,'utf8');const before=h,notes=[];
  const ver=(fs.readFileSync(path.join(root,'sw.js'),'utf8').match(/VERSION='([^']+)'/)||[])[1]||'?';
  h=h.replace(/(<span class="ver">)[^<]*(<\/span>)/g,`$1${ver}$2`).replace(/(<span class="year">)[^<]*(<\/span>)/g,`$1${new Date().getFullYear()}$2`);
  const C=await import(pathToFileURL(path.join(root,'src','config.js')).href);
  const G=await import(pathToFileURL(path.join(root,'src','sim','goals.js')).href);
  /* maps: the colony scale is popB() in src/sim/state.js: 1 up to Large, then width/128 */
  h=gen(h,'maps',`<table class="tbl num"><tr><th>Map</th><th>Width</th><th>Colony scale</th></tr>`+Object.values(C.MAPS).map(m=>{
    const [a,b]=m.name.replace(')','').split(' ('),SC=m.w/64,B=SC>2?SC/2:1;
    return `\n      <tr><td>${esc(a)} · ${esc(b[0].toUpperCase()+b.slice(1))}</td><td>${m.w} cells</td><td>×${B}</td></tr>`}).join('')+'</table>');
  h=gen(h,'goals',`<table class="tbl wrap compact"><tr><th>Goal</th><th>How to help</th></tr>`+G.GOALS.map(g=>`\n      <tr><td>${esc(g.title)}</td><td>${esc(g.hint)}</td></tr>`).join('')+'</table>');
  /* alerts: parsed from the page module (it needs a DOM, so it isn't imported) */
  const ug=fs.readFileSync(path.join(root,'src','ui','goals.js'),'utf8'),A=[...ug.matchAll(/\{id:'(\w+)',sev:(\d)[\s\S]*?title:'([^']+)'/g)].map(m=>({id:m[1],sev:+m[2],title:m[3]}));
  for(const a of A)if(!ALERT_WHEN[a.id])notes.push(`alert "${a.id}" has no description in build.js ALERT_WHEN`);
  h=gen(h,'alerts',`<table class="tbl wrap"><tr><th>Banner</th><th>When</th></tr>`+A.map(a=>`\n          <tr><td><span style="color:${a.sev>1?'#c0392b':'#9a6a10'}">${a.sev>1?'!':'·'}</span> ${esc(a.title)}</td><td>${esc(ALERT_WHEN[a.id]||'')}</td></tr>`).join('')+'</table>');
  h=gen(h,'presets',`<table class="tbl wrap"><tr><th>Scenario</th><th>Setup</th><th>Sliders</th></tr>`+Object.values(C.PRESETS).map(p=>{
    const s=p.s,start=C.SEASONS[Math.floor(p.start*4)%4];
    return `\n      <tr><td>${esc(p.name)}</td><td>${esc(p.desc)}${p.soldiers!==5?` ${p.soldiers} soldiers to start.`:''}</td><td class="small">food ${s.foodRate} · decay ${s.decay} · moist ${s.moist} · rivals ${s.aggr} · ${start}</td></tr>`}).join('')+'</table>');
  /* markers on annotated shots: on the top-left corner of the control they point at, so its label stays readable */
  let L={};try{L=JSON.parse(fs.readFileSync(path.join(DIR,'shots','layout.json'),'utf8'))}catch(e){notes.push('no shots/layout.json: run tools/booklet/shots.js')}
  h=h.replace(/<i class="mk" data-at="([\w.]+)"[^>]*>/g,(m,at)=>{const [a,b]=at.split('.'),r=L[a]&&L[a][b];
    if(!r||r[1]==null){notes.push(`marker ${at}: not in layout.json`);return m}
    return `<i class="mk" data-at="${at}" style="left:${(r[0]*100+1).toFixed(1)}%;top:${(r[1]*100+.6).toFixed(1)}%">`});
  if(h!==before)fs.writeFileSync(SRC,h);
  return{ver,changed:h!==before,notes};
}

(async()=>{
  const up=await update();
  for(const n of up.notes)console.error('note:',n);
  const MIME={'.html':'text/html','.js':'text/javascript','.json':'application/json','.svg':'image/svg+xml','.png':'image/png','.jpg':'image/jpeg','.css':'text/css','.pdf':'application/pdf'};
  const srv=http.createServer((q,r)=>{const p=decodeURIComponent(q.url.split('?')[0]),f=path.join(root,p);fs.readFile(f,(e,b)=>{if(e){r.writeHead(404);r.end();return}r.writeHead(200,{'content-type':MIME[path.extname(f)]||'application/octet-stream'});r.end(b)})});
  await new Promise(r=>srv.listen(0,r));
  const br=await puppeteer.launch({executablePath:CHROME,headless:'new'});
  const pg=await br.newPage();const errs=[];
  pg.on('pageerror',e=>errs.push(String(e.message||e)));pg.on('requestfailed',q=>errs.push('failed: '+q.url()));
  pg.on('response',r=>{if(r.status()>=400)errs.push(`${r.status()}: ${r.url()}`)});
  await pg.emulateMediaType('print');await pg.setViewport({width:600,height:900,deviceScaleFactor:2});
  await pg.goto(`http://localhost:${srv.address().port}/docs/booklet/index.html`,{waitUntil:'networkidle0'});
  await pg.evaluate(async()=>{await document.fonts.ready;await Promise.all([...document.images].map(i=>i.complete?0:new Promise(r=>{i.onload=i.onerror=r})))});
  const fonts=await pg.evaluate(()=>['Pixelify Sans','Nunito'].filter(f=>!document.fonts.check(`700 16px "${f}"`)));
  if(fonts.length)errs.push('fonts not loaded: '+fonts.join(', ')+' (the PDF needs the network for Google Fonts)');
  /* overflow: any element whose box leaves the page, or reaches into the page-number corner */
  const over=await pg.evaluate(()=>{const out=[];
    document.querySelectorAll('section.page').forEach((p,i)=>{const R=p.getBoundingClientRect(),n=i+1,bad=[];
      if(p.scrollHeight>p.clientHeight+1)bad.push(`content ${p.scrollHeight-p.clientHeight}px too tall`);
      for(const e of p.querySelectorAll('.body *')){if(!e.offsetParent&&e.tagName!=='TD')continue;const r=e.getBoundingClientRect();if(!r.width||!r.height)continue;
        if(r.bottom>R.bottom-40+.5&&!p.classList.contains('notes')){bad.push(`${e.tagName.toLowerCase()}.${e.className||''} "${(e.textContent||e.alt||'').trim().slice(0,40)}" ends ${Math.round(r.bottom-(R.bottom-40))}px into the footer`);break}
        if(r.right>R.right+.5||r.left<R.left-.5){bad.push(`${e.tagName.toLowerCase()} "${(e.textContent||'').trim().slice(0,30)}" sticks out sideways`);break}}
      if(bad.length)out.push({page:n,id:p.id,bad})});return out});
  const nPages=await pg.evaluate(()=>document.querySelectorAll('section.page').length);
  if(opt('png')){const dir=path.resolve(opt('png'));fs.mkdirSync(dir,{recursive:true});
    const secs=await pg.$$('section.page');for(let i=0;i<secs.length;i++)await secs[i].screenshot({path:path.join(dir,`page${String(i+1).padStart(2,'0')}.png`)})}
  let wrote=false;
  let pdfPages=null;
  if(!over.length||flag('force')){await pg.pdf({path:PDF,preferCSSPageSize:true,printBackground:true});wrote=true;
    pdfPages=(fs.readFileSync(PDF).toString('latin1').match(/\/Type\s*\/Page[^s]/g)||[]).length;   // one sheet per section, or something spilled
    if(pdfPages!==nPages)errs.push(`the PDF has ${pdfPages} pages for ${nPages} booklet pages: something spilled onto an extra sheet`)}
  await br.close();srv.close();
  const rep={version:up.ver,sourceUpdated:up.changed,pages:nPages,pdfPages,pdf:wrote?path.relative(root,PDF).split(path.sep).join('/'):null,pdfKB:wrote?Math.round(fs.statSync(PDF).size/1024):null,overflow:over,errors:errs,notes:up.notes};
  console.log(JSON.stringify(rep,null,1));
  process.exit(over.length||errs.length?1:0);
})();
