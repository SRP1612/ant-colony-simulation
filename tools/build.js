// Builds dist/Ant_Colony_Simulation.html: the whole game as ONE file that works offline from file:// (CSS, JS,
// assets.json and the icon all inline). It replaces tools/make_standalone.py. It also writes the list of game files
// into sw.js, so the service worker caches every src/*.js module.
//   cd tools && npm install && node build.js [--png-pack]  (esbuild is the only dependency, and only for this build;
//                                                          --png-pack compiles assets.json to an antsim-assets/4 PNG sheet;
//                                                          index.html + src/ run on GitHub Pages as they are, unbuilt)
const fs=require('fs'),path=require('path');
const esbuild=require('esbuild');
const root=path.resolve(__dirname,'..'),rd=p=>fs.readFileSync(path.join(root,p),'utf8').replace(/\r\n/g,'\n');   // Windows checkouts may have CRLF

function rep(s,a,b,where){
  const n=s.split(a).length-1;
  if(n!==1)throw new Error(`build: expected exactly one ${JSON.stringify(a.slice(0,60))} in ${where}, found ${n}`);
  return s.replace(a,()=>b);
}

// source edits for the offline file: the art pack is inline instead of fetched, and there is no service worker
const EDITS={
  'src/main.js':[["fetch('assets.json').then(r=>r.ok?r.json():null).then(p=>{if(p)applyPack(p)}).catch(()=>{})","applyPack(window.__ANTSIM_ASSETS)"],
    ["if('serviceWorker' in navigator)navigator.serviceWorker.register('sw.js').catch(()=>{});",""],
    // the sim's worker: a classic worker made from a Blob of the bundled worker code (file:// can't load module workers)
    ["const makeWorker=()=>new Worker(new URL('./sim/worker.js',import.meta.url),{type:'module'});",
     "const makeWorker=()=>{const u=URL.createObjectURL(new Blob([window.__ANTSIM_WORKER],{type:'text/javascript'}));const w=new Worker(u);setTimeout(()=>URL.revokeObjectURL(u),10000);return w};"]],
};

async function main(){
  {const sw=(rd('sw.js').match(/VERSION='([^']+)'/)||[])[1],cf=(rd('src/config.js').match(/VERSION='([^']+)'/)||[])[1];
   if(sw!==cf)throw new Error(`build: sw.js VERSION ${sw} and src/config.js VERSION ${cf} differ: bump both`)}
  const seen=new Set();
  const plugin={name:'offline',setup(b){b.onLoad({filter:/[\\/]src[\\/].*\.js$/},a=>{
    const rel=path.relative(root,a.path).split(path.sep).join('/');let s=fs.readFileSync(a.path,'utf8').replace(/\r\n/g,'\n');
    for(const [x,y] of EDITS[rel]||[]){s=rep(s,x,y,rel);seen.add(rel)}
    return{contents:s,loader:'js'};
  })}};
  const r=await esbuild.build({entryPoints:[path.join(root,'src/main.js')],bundle:true,minify:true,format:'iife',write:false,
    target:'es2020',charset:'utf8',legalComments:'none',plugins:[plugin],logLevel:'warning'});
  for(const k of Object.keys(EDITS))if(!seen.has(k))throw new Error('build: edit target not bundled: '+k);
  const js=r.outputFiles[0].text.replace(/<\/script/gi,'<\\/script');
  const wr=await esbuild.build({entryPoints:[path.join(root,'src/sim/worker.js')],bundle:true,minify:true,format:'iife',write:false,
    target:'es2020',charset:'utf8',legalComments:'none',logLevel:'warning'});
  const wjs=JSON.stringify(wr.outputFiles[0].text).replace(/<\//g,'<\\/');

  const icon='data:image/svg+xml;base64,'+Buffer.from(rd('icon.svg')).toString('base64');
  let rawPack=JSON.parse(rd('assets.json'));
  if(process.argv.includes('--png-pack')){
    const {compilePackToPng}=require('./pack_png.js');
    const beforeKB=(Buffer.byteLength(JSON.stringify(rawPack))/1024).toFixed(1);
    rawPack=compilePackToPng(rawPack);
    const afterKB=(Buffer.byteLength(JSON.stringify(rawPack))/1024).toFixed(1);
    console.log(`png-pack: assets.json ${beforeKB} KB -> ${afterKB} KB (antsim-assets/4 PNG sheet)`);
  }
  const pack=JSON.stringify(rawPack).replace(/<\//g,'<\\/');
  let h=rd('index.html');
  h=rep(h,'<link rel="manifest" href="manifest.json">\n','','index.html');
  h=rep(h,'<link rel="icon" href="icon.svg" type="image/svg+xml">',`<link rel="icon" href="${icon}" type="image/svg+xml">`,'index.html');
  h=rep(h,'<link rel="apple-touch-icon" href="icon.svg">',`<link rel="apple-touch-icon" href="${icon}">`,'index.html');
  {const a='href="docs/booklet/"',n=h.split(a).length-1;if(n<1)throw new Error('build: no booklet link in index.html');
   h=h.split(a).join('href="https://srp1612.github.io/ant-colony-simulation/docs/booklet/"')}   // file:// has no docs/ beside it
  h=rep(h,'<script type="module" src="src/main.js"></script>',
    `<script>window.__ANTSIM_ASSETS=${pack};window.__ANTSIM_WORKER=${wjs};</script>\n<script>\n${js}</script>`,'index.html');
  fs.mkdirSync(path.join(root,'dist'),{recursive:true});
  const out=path.join(root,'dist/Ant_Colony_Simulation.html');fs.writeFileSync(out,h);
  console.log(path.relative(root,out),(fs.statSync(out).size/1024).toFixed(0)+' KB');

  // sw.js: the cached file list, between the markers
  const mods=[];(function walk(d){for(const e of fs.readdirSync(path.join(root,d),{withFileTypes:true})){
    const p=d+'/'+e.name;if(e.isDirectory())walk(p);else if(e.name.endsWith('.js'))mods.push('./'+p)}})('src');
  mods.sort();
  const list=['./','./index.html','./manifest.json','./icon.svg','./assets.json',...mods].map(x=>`'${x}'`).join(',');
  let sw=rd('sw.js');const m=/(\/\/ files:begin \(written by tools\/build\.js\)\n)[\s\S]*?(\n\/\/ files:end)/;
  if(!m.test(sw))throw new Error('build: sw.js has no files:begin/files:end markers');
  const sw2=sw.replace(m,(_,a,b)=>`${a}const F=[${list}];${b}`);
  if(sw2!==sw){fs.writeFileSync(path.join(root,'sw.js'),sw2);console.log('sw.js: file list updated,',mods.length,'modules')}
  else console.log('sw.js: file list already current,',mods.length,'modules');
}
main().catch(e=>{console.error(e.message||e);process.exit(1)});
