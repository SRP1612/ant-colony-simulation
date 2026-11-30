const p=JSON.parse(require('fs').readFileSync(process.argv[2],'utf8'));const S=p.sprites;
const op=f=>f.join('').replace(/\./g,'').length;
const body=f=>f.join('').replace(/[.k]/g,'').length; // non-outline pixels
const flipV=f=>[...f].reverse();
const holes=f=>{const h=f.length,w=f[0].length,out=[];for(let y=1;y<h-1;y++)for(let x=1;x<w-1;x++)if(f[y][x]==='.'&&f[y][x-1]!=='.'&&f[y][x+1]!=='.'&&f[y-1][x]!=='.'&&f[y+1][x]!=='.')out.push(`(${x},${y})`);return out};
for(const [k,d] of Object.entries(S)){if(!d.e)continue;
 const e=d.e[0],se=d.se[0];const same=(a,b)=>a.every((r,i)=>r===b[i]);
 console.log(k.padEnd(18),`opaque e=${op(e)} se=${op(se)} | body(non-k) e=${body(e)} se=${body(se)} | e1==flipV(e0):${same(d.e[1],flipV(e))} e0 symmetric:${same(e,flipV(e))} | enclosed holes e0:${holes(e).join('')||'-'} se0:${holes(se).join('')||'-'}`);}
// identical silhouettes among items
const sil={};for(const [k,d] of Object.entries(S))if(d.frames){const s=d.frames[0].map(r=>r.replace(/[^.]/g,'#')).join('/');(sil[s]=sil[s]||[]).push(k)}
console.log('\nshared item silhouettes:');for(const [s,ks] of Object.entries(sil))if(ks.length>1)console.log(' ',s,'->',ks.join(', '));
// same-template ants
const tpl={};for(const [k,d] of Object.entries(S))if(d.e){const s=JSON.stringify([d.e,d.se]).replace(/[^.k",\[\]]/g,'#');(tpl[s]=tpl[s]||[]).push(k)}
console.log('ant templates:',Object.values(tpl).map(x=>x.join('+')).join(' | '));
// mound vs entrance rim
const hex=h=>[1,3,5].map(i=>parseInt(h.substr(i,2),16));const lum=([r,g,b])=>{const f=v=>{v/=255;return v<=.03928?v/12.92:((v+.055)/1.055)**2.4};return .2126*f(r)+.7152*f(g)+.0722*f(b)};const cr=(a,b)=>{const x=lum(a),y=lum(b);return (Math.max(x,y)+.05)/(Math.min(x,y)+.05)};
const P=p.palette;console.log('rim s vs mound',cr(hex(P.s),[168,128,86]).toFixed(2),' t vs mound',cr(hex(P.t),[168,128,86]).toFixed(2));
for(const c of ['b','d','a','r','m','q','n','u','W'])console.log(`body ${c} ${P[c]} vs tunnel ${cr(hex(P[c]),[54,36,24]).toFixed(2)} chamber ${cr(hex(P[c]),[68,45,31]).toFixed(2)}`);
console.log('tiles/biomes in pack:',!!p.tiles,!!p.biomes,' sounds:',Object.keys(p.sounds||{}).length);
