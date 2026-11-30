// Usage: node check.js <assets.json> [--draw]
const fs=require('fs');
const p=JSON.parse(fs.readFileSync(process.argv[2],'utf8'));const DRAW=process.argv.includes('--draw');
const REQ={worker:[9,9,1],soldier:[11,11,1],queen:[15,15,1],seed:[3,3],berry:[3,3],dirt:[3,3],egg:[3,3],larva:[3,3],pupa:[3,4],corpse:[4,3],waste:[3,3],fungus:[3,3],entrance:[9,9],entrance_plugged:[9,9]};
const OPT={callow:[9,9,1],rival_entrance:[9,9],beetle:[11,11,1],alate:[13,13,1],aphid:[4,3],honeydew:[3,3],meat:[4,4],rival_worker:[9,9,1],rival_soldier:[11,11,1],leafcutter_worker:[9,9,1],fire_worker:[9,9,1],worm:[9,9,1],leaf:[4,3],fungus_garden:[4,4],cactus_fruit:[4,4],root:[3,3]};
const fallback={callow:'worker sprite',rival_entrance:'tinted entrance',beetle:'placeholder squares',alate:'placeholder squares',aphid:'placeholder rect',honeydew:'placeholder square',meat:'placeholder square',rival_worker:'tinted worker',rival_soldier:'tinted soldier',leafcutter_worker:'tinted worker',fire_worker:'tinted worker',worm:'placeholder squares',leaf:'placeholder square',fungus_garden:'placeholder square',cactus_fruit:'placeholder square',root:'placeholder square'};
const pal=p.palette||{};const hex=h=>{h=h.replace('#','');if(h.length===3)h=[...h].map(c=>c+c).join('');return[0,2,4].map(i=>parseInt(h.substr(i,2),16))};
const lum=([r,g,b])=>{const f=v=>{v/=255;return v<=.03928?v/12.92:((v+.055)/1.055)**2.4};return .2126*f(r)+.7152*f(g)+.0722*f(b)};
const cr=(a,b)=>{const x=lum(a),y=lum(b);return (Math.max(x,y)+.05)/(Math.min(x,y)+.05)};
console.log('palette size:',Object.keys(pal).filter(k=>k!=='.').length,'(max 32)');
const errs=[];const S=p.sprites||{};
const BG={moss1:[92,110,52],moss2:[62,128,44],litter1:[104,78,52],litter2:[128,92,56],pebble:[122,120,116],tunnel:[54,36,24],chamber:[68,45,31],topsoil:[92,64,44],loam:[124,90,58],clay:[150,94,62],sand:[188,158,110],
 d_moss:[158,148,86],d_litter:[224,184,126],d_tunnel:[74,44,28],d_clay:[148,78,54],d_sand:[218,186,134],j_moss:[42,112,54],j_litter:[68,52,36],j_tunnel:[38,26,18],j_chamber:[50,34,24],j_topsoil:[58,42,28]};
const surfaceOnly=new Set(['entrance','entrance_plugged','rival_entrance','beetle','aphid','alate','cactus_fruit','leaf']);
const underOnly=new Set(['worm','root','egg','larva','pupa','fungus_garden','waste']);
function frames(k,d){if(d.e)return [...d.e.map((f,i)=>['e'+i,f]),...(d.se||[]).map((f,i)=>['se'+i,f])];return (d.frames||[]).map((f,i)=>['f'+i,f])}
const used=new Set();
for(const [k,spec] of Object.entries({...REQ,...OPT})){
  const d=S[k];if(!d){if(REQ[k])errs.push(`MISSING REQUIRED ${k}`);continue}
  if(d.w!==spec[0]||d.h!==spec[1])errs.push(`${k}: size ${d.w}x${d.h}, brief says ${spec[0]}x${spec[1]}`);
  if(spec[2]&&!d.e)errs.push(`${k}: directional but no "e"`);if(spec[2]&&!d.se)errs.push(`${k}: no "se"`);
  for(const [n,f] of frames(k,d)){if(f.length!==d.h)errs.push(`${k}.${n}: ${f.length} rows`);f.forEach((r,y)=>{if([...r].length!==d.w)errs.push(`${k}.${n} row${y+1}: len ${r.length}`);for(const c of r){if(c==='.')continue;used.add(c);if(!pal[c])errs.push(`${k}.${n}: unknown char ${c}`)}})}
}
for(const k of Object.keys(S))if(!REQ[k]&&!OPT[k])errs.push(`unknown sprite ${k}`);
console.log('errors:',errs.length?errs:'none');
console.log('unused palette keys:',Object.keys(pal).filter(c=>!used.has(c)).join(' ')||'none');
console.log('optional missing:',Object.keys(OPT).filter(k=>!S[k]).map(k=>`${k} -> ${fallback[k]}`).join('; ')||'none');
console.log('extra frames ignored for items:',Object.entries(S).filter(([k,d])=>d.frames&&d.frames.length>1).map(([k,d])=>k+':'+d.frames.length).join(' ')||'none');
// contrast of edge pixels (opaque pixel with transparent/out-of-bounds 4-neighbour)
console.log('\nEDGE CONTRAST (median WCAG ratio of silhouette-edge pixels vs bg; * = <1.6, i.e. edge nearly vanishes)');
const bgk=Object.keys(BG);
for(const [k,d] of Object.entries(S)){const f=d.e?d.e[0]:d.frames[0];const edge=[];
  for(let y=0;y<d.h;y++)for(let x=0;x<d.w;x++){const c=f[y][x];if(c==='.')continue;const t=(xx,yy)=>xx<0||yy<0||xx>=d.w||yy>=d.h||f[yy][xx]==='.';if(t(x-1,y)||t(x+1,y)||t(x,y-1)||t(x,y+1))edge.push(c)}
  const row=bgk.filter(b=>!(surfaceOnly.has(k)&&/tunnel|chamber|soil|loam|clay|sand/.test(b)&&!/litter/.test(b))&&!(underOnly.has(k)&&/moss|litter|pebble/.test(b))).map(b=>{const rs=edge.map(c=>cr(hex(pal[c]),BG[b])).sort((a,b)=>a-b);const m=rs[rs.length>>1];return `${b}:${m.toFixed(1)}${m<1.6?'*':''}`});
  const cnt={};edge.forEach(c=>cnt[c]=(cnt[c]||0)+1);
  console.log(`${k.padEnd(17)} edge chars ${JSON.stringify(cnt)}\n   ${row.join(' ')}`)}
// frame differences
console.log('\nFRAME DIFFS');
for(const [k,d] of Object.entries(S)){for(const fam of ['e','se','frames']){const L=d[fam];if(!L||L.length<2)continue;let n=0;for(let y=0;y<d.h;y++)for(let x=0;x<d.w;x++)if(L[0][y][x]!==L[1][y][x])n++;console.log(`${k}.${fam}: ${L.length} frames, f0 vs f1 differ in ${n} px`)}}
if(DRAW){const rot=f=>{const h=f.length,w=f[0].length,o=[];for(let x=0;x<w;x++){let s='';for(let y=h-1;y>=0;y--)s+=f[y][x];o.push(s)}return o};
  for(const [k,d] of Object.entries(S)){console.log(`\n== ${k} ${d.w}x${d.h}`);const fs=d.e?[['e0',d.e[0]],['e1',d.e[1]],['se0',d.se&&d.se[0]],['se1',d.se&&d.se[1]],['sw(se0 rot)',d.se&&rot(d.se[0])]]:d.frames.map((f,i)=>['f'+i,f]);
   const ok=fs.filter(x=>x[1]);console.log(ok.map(x=>x[0].padEnd(d.w*2+3)).join(''));for(let y=0;y<Math.max(d.w,d.h);y++)console.log(ok.map(([n,f])=>(f[y]||'').split('').map(c=>c==='.'?'  ':c+c).join('').padEnd(d.w*2)+' | ').join(''))}}
