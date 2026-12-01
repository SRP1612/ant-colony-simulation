/* SpriteManager: draws every entity, from the asset pack's pixel maps or the placeholder shapes. */
import {QKEY} from '../config.js';
import {mix,PI,TAU} from '../util/math.js';
/* ===================== SpriteManager =====================
   Every entity is drawn here. An asset pack (see the brief) supplies pixel-map sprites;
   anything missing falls back to the placeholder blocks below. register() still accepts
   PNG sprite sheets: register('ants',img,frameW,frameH,{'forager_3':[col,row]},cellsWide).
   v1.8: loadPack() rasterises every frame into Uint32 pixel buffers, builds the 8 turns, idle poses, rims, shadows and
   the pre-composited surface frame ("surf": drop shadow + body, one drawImage per ant) in those buffers, and packs them
   all into a few shared 512x512 atlas pages (see packAtlas). A packed frame is a small descriptor {img,sx,sy,sw,sh,w,h, bw,bh,pl,pt,sm}:
   img is the atlas page, (sx,sy,sw,sh) its cell, bw/bh the body box inside it (pl/pt pixels from its left/top: a rim or
   a surf frame is bigger than the body it surrounds), sm asks for smooth scaling. Frames that are plain canvases (the
   entrance crater, the title art, tests that inject their own) draw exactly the same way.
   "antsim-assets/4" adds res up to 8, unlimited palettes with 2-character tokens ("palWidth": 2), 8 walk / 4 idle
   frames, PNG or WebP "sheets" with [x, y(, w, h)] frame rectangles, explicit pre-lit "dirs", and smooth rotation. */
const DX8=[1,.71,0,-.71,-1,-.71,0,.71],DY8=[0,.71,1,.71,0,-.71,-1,-.71];
/* built-in ground colours per biome; a pack's "biomes" (v2) or "tiles" (v1, forest) override them */
export const BIOME_TILES={
  forest:{moss:[[92,110,52],[62,128,44]],litter:[[104,78,52],[128,92,56]],rock:[96,94,90],mound:[168,128,86],grass:[78,112,46],
    strata:[null,[92,64,44],[124,90,58],[150,94,62],[188,158,110]],tunnel:[54,36,24],chamber:[68,45,31],water:[64,118,176],plug:[150,112,74]},
  desert:{moss:[[158,148,86],[132,136,74]],litter:[[206,166,112],[224,184,126]],rock:[156,124,98],mound:[214,172,116],grass:[138,142,76],
    strata:[null,[196,152,98],[176,114,72],[148,78,54],[218,186,134]],tunnel:[74,44,28],chamber:[92,56,36],water:[58,128,168],plug:[194,148,96]},
  jungle:{moss:[[42,112,54],[28,88,46]],litter:[[68,52,36],[84,62,42]],rock:[82,88,82],mound:[122,88,56],grass:[44,118,56],
    strata:[null,[58,42,28],[86,62,40],[116,72,48],[142,114,78]],tunnel:[38,26,18],chamber:[50,34,24],water:[48,114,156],plug:[108,78,50]}};
/* v1.3 contract (handoff/v1.3_contract.md): spider, species soldiers/queens, antlion pit, web; v1.7: honeypot castes */
export const ANT_KEYS=['worker','callow','soldier','queen','rival_worker','rival_soldier','beetle','alate','leafcutter_worker','fire_worker','worm','spider','leafcutter_soldier','fire_soldier','leafcutter_queen','fire_queen',
  'honeypot_worker','honeypot_soldier','honeypot_queen'];
export const ITEM_KEYS=['seed','berry','dirt','egg','larva','pupa','corpse','waste','fungus','entrance','entrance_plugged','rival_entrance','aphid','honeydew','meat','leaf','fungus_garden','cactus_fruit','root','antlion_pit','web',
  /* v1.4 contract: terrain props scattered by world generation on bigger maps */
  'log','stone','pebbles','twig','leaf_litter','mushrooms','grass_tuft',
  /* v1.5 contract: things buried in the soil, placed by underground world generation */
  'buried_stone','boulder','fossil','root_mass','grub','clay',
  /* v1.6: the title screen's banner art (up to 4 frames, cycled at 2 fps) */
  'title_art',
  /* v1.7: living honeypot replete, keeper rally flag, granary sprout, nocturnal firefly */
  'replete','rally_flag','sprout','firefly'];
/* sizes at res 1, from the brief; a res-N pack multiplies both by N */
const SPR_SIZE={worker:[9,9],callow:[9,9],soldier:[11,11],queen:[15,15],rival_worker:[9,9],rival_soldier:[11,11],beetle:[11,11],alate:[13,13],leafcutter_worker:[9,9],fire_worker:[9,9],worm:[9,9],
  spider:[13,13],leafcutter_soldier:[11,11],fire_soldier:[11,11],leafcutter_queen:[15,15],fire_queen:[15,15],antlion_pit:[9,9],web:[9,9],
  honeypot_worker:[9,9],honeypot_soldier:[11,11],honeypot_queen:[15,15],replete:[9,9],rally_flag:[6,9],sprout:[3,4],firefly:[3,3],
  log:[18,9],stone:[9,9],pebbles:[6,6],twig:[12,6],leaf_litter:[9,9],mushrooms:[6,6],grass_tuft:[6,6],
  title_art:[96,48],buried_stone:[9,9],boulder:[18,12],fossil:[9,9],root_mass:[12,12],grub:[6,6],clay:[9,9],
  seed:[3,3],berry:[3,3],dirt:[3,3],egg:[3,3],larva:[3,3],pupa:[3,4],corpse:[4,3],waste:[3,3],fungus:[3,3],entrance:[9,9],entrance_plugged:[9,9],rival_entrance:[9,9],aphid:[4,3],honeydew:[3,3],meat:[4,4],leaf:[4,3],fungus_garden:[4,4],cactus_fruit:[4,4],root:[3,3]};
export const REQ_KEYS=['worker','soldier','queen','seed','berry','dirt','egg','larva','pupa','corpse','waste','fungus','entrance','entrance_plugged'];
function same(a,b){if(b===null)return a===null;if(typeof b==='number')return typeof a==='number'&&a>=0&&a<=255;return Array.isArray(a)&&a.length===b.length&&a.every((x,i)=>same(x,b[i]))}

/* ---- pixel rasters: {w,h,d:Uint32Array}, one RGBA pixel per word (straight alpha, as ImageData holds it) ---- */
const LE=new Uint8Array(new Uint32Array([1]).buffer)[0]===1;
const PK=LE?(r,g,b,a)=>(a<<24|b<<16|g<<8|r)>>>0:(r,g,b,a)=>(r<<24|g<<16|b<<8|a)>>>0;
const CR=LE?v=>v&255:v=>v>>>24,CG=LE?v=>v>>>8&255:v=>v>>>16&255,CB=LE?v=>v>>>16&255:v=>v>>>8&255,CA=LE?v=>v>>>24:v=>v&255;
const ras=(w,h,d)=>({w,h,d:d||new Uint32Array(w*h)});
function hex32(s){s=String(s).slice(1);if(s.length===3)s=s.replace(/./g,'$&$&')+'ff';else if(s.length===6)s+='ff';const n=parseInt(s,16);return PK(n>>>24&255,n>>>16&255,n>>>8&255,n&255)}
/* a quarter turn clockwise, as the old canvas rotate(PI/2) did */
function rot90(s){const W=s.w,H=s.h,o=ras(H,W),d=s.d,od=o.d;for(let y=0;y<H;y++){const X=H-1-y;for(let x=0;x<W;x++)od[x*H+X]=d[y*W+x]}return o}
function rotN(s,n){for(let i=0;i<(n&3);i++)s=rot90(s);return s}
/* canvas 'source-atop' with a translucent colour: recolour toward c, keep the alpha */
function tintR(s,c){const o=ras(s.w,s.h),d=s.d,od=o.d,[r,g,b,a]=c;for(let i=0;i<d.length;i++){const v=d[i],A=CA(v);if(A)od[i]=PK(mix(CR(v),r,a)+.5|0,mix(CG(v),g,a)+.5|0,mix(CB(v),b,a)+.5|0,A)}return o}
/* the silhouette in one colour (canvas 'source-in') */
function silR(s,c){const o=ras(s.w,s.h),d=s.d,od=o.d,[r,g,b,a]=c;for(let i=0;i<d.length;i++){const A=CA(d[i]);if(A)od[i]=PK(r,g,b,A*a+.5|0)}return o}
/* straight-alpha 'source-over' of one pixel */
function overPx(dv,sv){const sa=CA(sv);if(sa===255||!CA(dv))return sv;if(!sa)return dv;const as=sa/255,ad=CA(dv)/255*(1-as),ao=as+ad;
  return PK((CR(sv)*as+CR(dv)*ad)/ao+.5|0,(CG(sv)*as+CG(dv)*ad)/ao+.5|0,(CB(sv)*as+CB(dv)*ad)/ao+.5|0,ao*255+.5|0)}
function overR(dst,src,ox,oy){const W=dst.w,sw=src.w,sd=src.d,dd=dst.d;for(let y=0;y<src.h;y++)for(let x=0;x<sw;x++){const v=sd[y*sw+x];if(CA(v)){const j=(y+oy)*W+x+ox;dd[j]=overPx(dd[j],v)}}}
/* the pale soil rim: the silhouette grown by p pixels in the four directions, in colour c, with the body on top */
function rimR(s,c,p){const W=s.w+2*p,H=s.h+2*p,q=new Float32Array(W*H).fill(1),d=s.d,[r,g,b,a]=c;
  for(let k=1;k<=p;k++)for(const [ox,oy] of [[-k,0],[k,0],[0,-k],[0,k]])for(let y=0;y<s.h;y++)for(let x=0;x<s.w;x++){const A=CA(d[y*s.w+x]);if(A)q[(y+p+oy)*W+x+p+ox]*=1-A/255}
  const o=ras(W,H),od=o.d;for(let i=0;i<od.length;i++)if(q[i]<1)od[i]=PK(r,g,b,(1-q[i])*a*255+.5|0);
  overR(o,s,p,p);return o}
/* the surface frame: the drop shadow one art pixel down and right, the body over it */
function surfR(s,sh){const W=s.w+1,o=ras(W,s.h+1);for(let y=0;y<s.h;y++)o.d.set(sh.d.subarray(y*s.w,(y+1)*s.w),(y+1)*W+1);overR(o,s,0,0);return o}
/* the average colour of the solid pixels, for the low-zoom dashes */
function avgHex(s){let r=0,g=0,b=0,n=0;for(let pass=0;pass<2&&!n;pass++)for(const v of s.d){if(CA(v)<(pass?1:128))continue;r+=CR(v);g+=CG(v);b+=CB(v);n++}
  if(!n)return null;const h=x=>(x/n|0).toString(16).padStart(2,'0');return'#'+h(r)+h(g)+h(b)}
const mkCanvas=(w,h)=>{const c=document.createElement('canvas');c.width=w;c.height=h;return c};
/* every canvas the renderer builds to draw from (atlas pages, prop and buried-item copies, craters, glows) is a software
   canvas. Measured in Chrome: once the main canvas is demoted to software (it is after a run of getImageData readbacks:
   screenshots, tests), any source canvas Chrome had promoted to the GPU costs a texture readback on every draw, which took
   the XL surface from 20 ms to 300+ ms a frame. Software sources are uploaded once and cached on the GPU path. */
export const SW_CANVAS={willReadFrequently:true};
const imgData=r=>new ImageData(new Uint8ClampedArray(r.d.buffer,r.d.byteOffset,r.w*r.h*4),r.w,r.h);
function rasCanvas(r){const c=mkCanvas(r.w,r.h);if(r.w&&r.h)c.getContext('2d',SW_CANVAS).putImageData(imgData(r),0,0);return c}
/* ---- frames: atlas descriptors or plain canvases / images, used the same way everywhere ---- */
export const frameW=f=>f.img?f.w:f.width,frameH=f=>f.img?f.h:f.height;
export function blitFrame(c,f,dx,dy,dw=frameW(f),dh=frameH(f)){if(f.img)c.drawImage(f.img,f.sx,f.sy,f.sw,f.sh,dx,dy,dw,dh);else c.drawImage(f,dx,dy,dw,dh)}
export function frameCanvas(f){if(!f.img)return f;const c=mkCanvas(f.w,f.h);blitFrame(c.getContext('2d',SW_CANVAS),f,0,0);return c}
/* shelf packer: tallest first, rows across a page, 1 transparent pixel between cells so smoothed scaling never bleeds a
   neighbour in. Each page is written with one putImageData.
   Pages are software canvases (SW_CANVAS) of at most 512x512 (1 MB): uploaded once and cached on the GPU path, drawn
   directly on the software path, and small enough to stay in Chrome's GPU image cache. */
const PAGE=512;
function packAtlas(list){
  const items=[...new Set(list)].filter(f=>f._r),pages=[];let area=0,maxW=1;
  for(const f of items){area+=(f.w+1)*(f.h+1);if(f.w+1<=PAGE)maxW=Math.max(maxW,f.w+1)}
  const SW=Math.min(PAGE,Math.max(maxW,Math.ceil(Math.sqrt(area*1.08))));   // square-ish when it all fits on one page
  items.sort((a,b)=>b.h-a.h||b.w-a.w);let pg=null;
  for(const f of items){
    if(f.w+1>PAGE||f.h+1>PAGE){f.img=rasCanvas(f._r);continue}   // too big for a page: a canvas of its own
    if(pg&&pg.x+f.w+1>SW){pg.y+=pg.sh;pg.x=0;pg.sh=0}
    if(!pg||pg.y+f.h+1>PAGE){pg={x:0,y:0,sh:0,w:0,it:[]};pages.push(pg)}
    f.sx=pg.x;f.sy=pg.y;pg.it.push(f);pg.x+=f.w+1;pg.sh=Math.max(pg.sh,f.h+1);pg.w=Math.max(pg.w,pg.x);
  }
  const out=pages.map(p=>{const W=p.w,H=p.y+p.sh,buf=new Uint32Array(W*H);
    for(const f of p.it){const r=f._r;for(let y=0;y<r.h;y++)buf.set(r.d.subarray(y*r.w,(y+1)*r.w),(f.sy+y)*W+f.sx)}
    const cv=rasCanvas(ras(W,H,buf));for(const f of p.it)f.img=cv;return cv});
  for(const f of items)delete f._r;
  return out;
}
/* a PNG / WebP sheet (data: URL or a path next to the page), decoded to a raster */
function loadSheet(src){return new Promise((ok,no)=>{const im=new Image();
  im.onload=()=>{try{const w=im.naturalWidth,h=im.naturalHeight;if(!w||!h)throw new Error('the image is empty');if(w>8192||h>8192)throw new Error(`the image is ${w}x${h}; keep sheets to 8192x8192 or smaller`);
    const x=mkCanvas(w,h).getContext('2d',{willReadFrequently:true});x.drawImage(im,0,0);const d=x.getImageData(0,0,w,h).data;ok(ras(w,h,new Uint32Array(d.buffer,d.byteOffset,w*h)))}
    catch(e){no(new Error(/secur|taint|cross/i.test(e.message)?'the image comes from another site, so its pixels cannot be read':e.message))}};
  im.onerror=()=>no(new Error(`could not load "${src.length>64?src.slice(0,61)+'...':src}"`));im.src=src})}
const RIVAL=[24,40,96,.5],RIM=[214,176,128,.62],SHADOW=[10,6,2,.32];
const SPECIES_TINT=[['leafcutter_worker',[122,34,14,.42]],['fire_worker',[206,72,26,.5]],['honeypot_worker',[214,142,36,.48]]];
/* the sprite lists an ant draws from, walking or standing */
const VW={b:'dirs',rim:'rim',shadow:'shadow',surf:'surf'},VI={b:'idle',rim:'idle_rim',shadow:'idle_shadow',surf:'idle_surf'};
const DASH_RIM='rgba(214,176,128,.62)';
export const SpriteManager={
  sheets:{},spr:{},t:0,atlas:[],style:'pixel',_tok:0,
  /* v1.8: resolves with every problem once a pack's sheets are decoded and drawn into the atlas (at once for packs without sheets) */
  ready:Promise.resolve([]),onReady:null,
  pal:{ant:'#160c07',callow:'#9b6a3c',major:'#6b2414',queen:'#2c130a',queenHi:'#7a3a1e',seed:'#e7c46a',berry:'#d8403a',dirt:'#b08658',egg:'#fbf6ea',larva:'#f1e7cf',pupa:'#e3c99a',corpse:'#4a3a30',waste:'#6e604f',fungus:'#9fd15a',rim:'#a98454',hole:'#1a0f08',rival:'#1c2433',rivalMajor:'#3a2d52',rivalRim:'#7a7584',honeydew:'#e8c252',meat:'#a8402a',aphid:'#88c954',aphidHi:'#d8f5a0',beetle:'#1f242e',beetleHi:'#73829e',wing:'rgba(236,240,248,.78)',leaf:'#5ea83c',cactus_fruit:'#d2407e',fungus_garden:'#e8dcb0',root:'#6e4a2a',worm:'#d98c86',leafAnt:'#5a2416',fireAnt:'#8e2c12',honeypotAnt:'#c87d28',sprout:'#9ad65a',firefly:'#ffe878'},
  /* tile colours for the terrain layers (rendered per cell into ImageData) */
  tiles:null,biomes:null,biome:'forest',species:'harvester',
  setBiome(b){this.biome=BIOME_TILES[b]?b:'forest';this.tiles=JSON.parse(JSON.stringify((this.biomes||BIOME_TILES)[this.biome]))},
  register(name,img,fw,fh,map,cells=3){this.sheets[name]={img,fw,fh,map,cells}},
  blit(c,name,key,x,y,s){const sh=this.sheets[name],f=sh&&sh.map[key];if(!f)return false;const dw=s*sh.cells,dh=dw*sh.fh/sh.fw;c.drawImage(sh.img,f[0]*sh.fw,f[1]*sh.fh,sh.fw,sh.fh,Math.round(x-dw/2),Math.round(y-dh/2),Math.round(dw),Math.round(dh));return true},
  sq(c,x,y,z){const r=Math.max(1,Math.round(z));c.fillRect(Math.round(x-r/2),Math.round(y-r/2),r,r)},
  dir8(a){return((Math.round(a/(PI/4))%8)+8)%8},
  reset(){this._tok++;this.spr={};this.atlas=[];this.res=1;this.style='pixel';this.ready=Promise.resolve([]);this.biomes=JSON.parse(JSON.stringify(BIOME_TILES));this.setBiome(this.biome)},
  /* async form: waits for the pack's sheets and returns every problem, sync and async */
  async loadPackAsync(p){this.loadPack(p);return await this.ready},
  loadPack(p){
    const tok=++this._tok,errs=[],pal=new Map(),bad=new Set(),v4=p.format==='antsim-assets/4';
    /* format 3 adds "res": 1 to 4 art pixels per third of a cell, so packs can carry 2x-4x more detail at the same on-screen size; format 4 allows up to 8 */
    const RMAX=v4?8:4,res=p.res==null?1:p.res|0;if(!(res>=1&&res<=RMAX))errs.push(`res: must be a whole number from 1 to ${RMAX} (used 1)`);
    const R=res>=1&&res<=RMAX?res:1,MAXP=v4?Infinity:R>1?64:32,MAXS=32*R,MAXF=v4?8:4,MAXI=v4?4:2;this.res=R;
    this.style=p.style==='smooth'?'smooth':'pixel';
    /* v4: "palWidth": 2 reads the rows two characters per pixel, so a palette can hold hundreds of colours */
    let PW=1;if(p.palWidth!=null&&p.palWidth!==1){if(v4&&p.palWidth===2)PW=2;else errs.push(v4?'palWidth: must be 1 or 2 (used 1)':'palWidth: needs "format": "antsim-assets/4" (used 1)')}
    const toks=PW===1?s=>[...s]:s=>{const c=[...s],o=[];for(let i=0;i<c.length;i+=2)o.push(c[i]+(c[i+1]??''));return o};
    const clear=PW===1?k=>k==='.'||k===' ':k=>/^[. ]+$/.test(k);
    const np=Object.keys(p.palette||{}).filter(k=>PW===1?k!=='.':!clear(k)).length;if(np>MAXP)errs.push(`palette has ${np} colours; keep it to ${MAXP} or fewer (loaded anyway)`);
    for(const [k,v] of Object.entries(p.palette||{})){
      if([...k].length!==PW){errs.push(PW===1?`palette key "${k}" must be a single character`:`palette key "${k}" must be ${PW} characters`);continue}
      if(PW===1?k==='.':clear(k))continue;
      if(!/^#([0-9a-f]{3}|[0-9a-f]{6}|[0-9a-f]{8})$/i.test(String(v))){errs.push(`palette "${k}": "${v}" is not a hex colour like #a1b2c3`);continue}
      pal.set(k,hex32(v));
    }
    const isRect=f=>Array.isArray(f)&&f.length>0&&typeof f[0]==='number';
    const isFrame=f=>Array.isArray(f)&&(!f.length||typeof f[0]==='string'||typeof f[0]==='number');
    /* v1.4: {"derive":"worker","remap":{"k":"N"}} builds a sprite from another one by swapping palette characters,
       so recolours (rival ants, species variants) cost a few bytes instead of a full drawing. One level deep only.
       v4: deriving from a sheet sprite swaps the pixels that are exactly those palette colours. */
    const sprites={};
    for(const [key,def] of Object.entries(p.sprites||{})){
      if(!def||typeof def!=='object'||def.derive==null){sprites[key]=def;continue}
      const base=(p.sprites||{})[def.derive];
      if(!base||typeof base!=='object'||base.derive!=null){errs.push(`sprites.${key}: derive "${def.derive}" must name a sprite in this pack that is not itself derived`);continue}
      const rm=def.remap&&typeof def.remap==='object'?def.remap:{};
      if(Object.keys(rm).some(k=>[...k].length!==PW||[...String(rm[k])].length!==PW)){errs.push(PW===1?`sprites.${key}: remap keys and values must be single palette characters`:`sprites.${key}: remap keys and values must be ${PW}-character palette tokens`);continue}
      const sw=f=>Array.isArray(f)&&typeof f[0]==='string'?f.map(r=>toks(String(r)).map(ch=>rm[ch]??ch).join('')):f;
      const out={w:base.w,h:base.h};for(const f of['e','se','idle','idle_se','frames'])if(Array.isArray(base[f]))out[f]=base[f].map(sw);
      for(const f of['dirs','idle_dirs'])if(Array.isArray(base[f]))out[f]=base[f].map(L=>isFrame(L)?sw(L):Array.isArray(L)?L.map(sw):L);
      for(const f of['sheet','rotate'])if(base[f]!=null)out[f]=base[f];
      if(base.sheet!=null&&Object.keys(rm).length)out._px=Object.entries(rm);
      if(base.w!==undefined&&SPR_SIZE[key]&&SPR_SIZE[def.derive]&&(SPR_SIZE[key][0]!==SPR_SIZE[def.derive][0]||SPR_SIZE[key][1]!==SPR_SIZE[def.derive][1]))errs.push(`sprites.${key}: derived from "${def.derive}", which has a different size`);
      sprites[key]=out;
    }
    /* v4 sheets: {"id": {"src": "data:image/png;base64,..." or "art/ants.png", "smooth": false}} */
    let sheetDefs=null;
    if(p.sheets!=null){if(typeof p.sheets!=='object'||Array.isArray(p.sheets))errs.push('sheets: should be an object like {"ants": {"src": "ants.png"}}');
      else{sheetDefs={};for(const [id,sd] of Object.entries(p.sheets)){const src=typeof sd==='string'?sd:sd&&typeof sd==='object'?sd.src:null;
        if(typeof src!=='string'||!src){errs.push(`sheets.${id}: needs a "src" (a data: URL or the path of a PNG or WebP)`);continue}
        sheetDefs[id]={src,smooth:!!(sd&&sd.smooth)}}}}
    const sizeOf=(key,def)=>{
      const want=SPR_SIZE[key],w=def?def.w|0:0,h=def?def.h|0:0,mw=want?Math.max(MAXS,want[0]*R):MAXS,mh=want?Math.max(MAXS,want[1]*R):MAXS;
      if(!(w>=1&&w<=mw&&h>=1&&h<=mh)){errs.push(`sprites.${key}: w and h must be whole numbers from 1 to ${Math.max(mw,mh)}`);return null}
      if(want&&(w!==want[0]*R||h!==want[1]*R))errs.push(`sprites.${key}: is ${w}x${h}, the brief asks for ${want[0]*R}x${want[1]*R}${R>1?` at res ${R}`:''} (drawn anyway)`);
      return[w,h];
    };
    /* one sprite's frames as rasters (problems go to sink) */
    const parse=(key,def,w,h,sheet,sink)=>{
      const px=def._px?def._px.map(([a,b])=>[pal.get(a),pal.get(b)]).filter(([a,b])=>a!==undefined&&b!==undefined):null;
      const rows=(rws,where)=>{
        if(!Array.isArray(rws)){sink.push(`${where}: should be a list of ${h} strings`);return null}
        if(rws.length!==h)sink.push(`${where}: has ${rws.length} rows, needs ${h}`);
        const r=ras(w,h),d=r.d;
        rws.slice(0,h).forEach((row,y)=>{
          const ch=toks(String(row));if(ch.length!==w)sink.push(PW===1?`${where} row ${y+1}: has ${ch.length} characters, needs ${w}`:`${where} row ${y+1}: has ${ch.length} pixels (${PW} characters each), needs ${w}`);
          for(let x=0,n=Math.min(w,ch.length);x<n;x++){const k=ch[x];if(clear(k))continue;const v=pal.get(k);
            if(v===undefined){if(!bad.has(k)){bad.add(k);sink.push(`${where} row ${y+1}: character "${k}" is not in the palette`)}continue}d[y*w+x]=v}
        });
        return r;
      };
      const rect=(rc,where)=>{
        if(!sheet){sink.push(`${where}: [x, y] rectangles need the sprite to name a "sheet"`);return null}
        const [sx,sy,fw=w,fh=h]=rc;
        if(![sx,sy,fw,fh].every(Number.isInteger)||fw<1||fh<1||rc.length>4){sink.push(`${where}: should be [x, y] or [x, y, w, h] in whole pixels`);return null}
        if(sx<0||sy<0||sx+fw>sheet.w||sy+fh>sheet.h){sink.push(`${where}: [${rc.join(', ')}] runs outside the ${sheet.w}x${sheet.h} sheet`);return null}
        const r=ras(fw,fh);for(let y=0;y<fh;y++)r.d.set(sheet.d.subarray((sy+y)*sheet.w+sx,(sy+y)*sheet.w+sx+fw),y*fw);
        if(px&&px.length)for(let i=0;i<r.d.length;i++){const v=r.d[i];for(const [a,b] of px)if(v===a){r.d[i]=b;break}}
        return r;
      };
      const mk=(f,where)=>isRect(f)?rect(f,where):rows(f,where);
      const list=(L,n,label)=>(Array.isArray(L)?L:[]).slice(0,n).map((f,i)=>mk(f,`${key}${label?'.'+label:''} frame ${i+1}`)).filter(Boolean);
      const sm=!!(sheet&&sheet.smooth);
      if(ANT_KEYS.includes(key)){
        /* v4: "dirs" lists 8 (or 16) directions, east first and clockwise, each a frame list, drawn as authored (no turning) */
        const dl=(D,label,n)=>{if(D==null)return null;
          if(!Array.isArray(D)||(D.length!==8&&D.length!==16)){sink.push(`sprites.${key}: "${label}" must list 8 or 16 directions, east first and clockwise (ignored)`);return null}
          const o=D.map((L,d)=>list(isFrame(L)?[L]:L,n,`${label}[${d}]`));if(o.some(L=>!L.length)){sink.push(`sprites.${key}: every "${label}" direction needs at least one frame (ignored)`);return null}return o};
        const dirs=dl(def.dirs,'dirs',MAXF),e=list(def.e,MAXF,'e');
        if(!e.length&&!dirs){sink.push(`sprites.${key}: needs an "e" list with at least one frame`);return null}
        /* v4: "rotate": "smooth" (or a "style": "smooth" pack) turns the east frame continuously instead of snapping to 8 directions */
        const smooth=def.rotate==='smooth'||this.style==='smooth'&&!dirs&&def.rotate!=='snap';
        const se=list(def.se,MAXF,'se');
        if(!se.length&&!dirs&&!smooth)sink.push(`sprites.${key}: no "se" frames, so diagonals reuse "e"`);
        /* optional resting pose: "idle" (east) and "idle_se", 1-2 frames each (4 in v4); the renderer uses it when an ant stands still */
        const ie=list(def.idle,MAXI,'idle'),is=ie.length?list(def.idle_se,MAXI,'idle_se'):[],idirs=dl(def.idle_dirs,'idle_dirs',MAXI);
        return{ant:1,w,h,e:e.length?e:dirs[0],se,dirs,ie,is,idirs,smooth,sm};
      }
      const fr=list(def.frames,MAXF,null);
      if(!fr.length){sink.push(`sprites.${key}: needs a "frames" list`);return null}
      return{w,h,frames:fr,sm};
    };
    const raw={},later=[];
    for(const [key,def] of Object.entries(sprites)){
      if(!ANT_KEYS.includes(key)&&!ITEM_KEYS.includes(key)){errs.push(`sprites.${key}: unknown sprite name, ignored`);continue}
      const wh=sizeOf(key,def);if(!wh)continue;
      if(def.sheet!=null){if(!sheetDefs||!sheetDefs[def.sheet]){errs.push(`sprites.${key}: sheet "${def.sheet}" is not listed in "sheets"`);continue}later.push([key,def,wh]);continue}
      const r=parse(key,def,wh[0],wh[1],null,errs);if(r)raw[key]=r;
    }
    const B=JSON.parse(JSON.stringify(BIOME_TILES)),F=BIOME_TILES.forest;
    const tset=(dst,src,where)=>{for(const [k,v] of Object.entries(src)){
      if(!(k in F)){errs.push(`${where}.${k}: unknown tile name, ignored`);continue}
      if(!same(v,F[k])){errs.push(`${where}.${k}: must match the default's shape, ${JSON.stringify(F[k])}`);continue}
      dst[k]=v}};
    if(p.tiles&&typeof p.tiles==='object')tset(B.forest,p.tiles,'tiles');   // v1 packs: "tiles" recolours the forest
    if(p.biomes!=null){if(typeof p.biomes!=='object'||Array.isArray(p.biomes))errs.push('biomes: should be an object with forest, desert and jungle tables');
      else for(const [b,t] of Object.entries(p.biomes)){if(!B[b]){errs.push(`biomes.${b}: unknown biome, use forest, desert or jungle`);continue}if(!t||typeof t!=='object'){errs.push(`biomes.${b}: should be a table like "tiles"`);continue}tset(B[b],t,`biomes.${b}`)}}
    this.biomes=B;this.setBiome(this.biome);
    const apply=()=>{const {spr,pages}=this._assemble(raw,R);this.spr=spr;this.atlas=pages};
    apply();
    if(!later.length){this.ready=Promise.resolve(errs);return errs}
    /* sheets decode asynchronously: the ASCII sprites (and placeholders) draw at once, the sheet sprites join when ready */
    this.ready=(async()=>{
      const e2=[],sh={},ids=[...new Set(later.map(([,d])=>d.sheet))];
      await Promise.all(ids.map(async id=>{try{sh[id]=await loadSheet(sheetDefs[id].src);sh[id].smooth=sheetDefs[id].smooth}catch(e){e2.push(`sheets.${id}: ${e.message}`)}}));
      if(tok!==this._tok)return[...errs,...e2];   // another pack (or a reset) came in meanwhile
      for(const [key,def,[w,h]] of later)if(sh[def.sheet]){const r=parse(key,def,w,h,sh[def.sheet],e2);if(r)raw[key]=r}
      apply();
      try{this.onReady&&this.onReady(e2)}catch(e){console.error(e)}
      return[...errs,...e2];
    })();
    return errs;
  },
  /* rasters -> the sprite table: turns, rival and species tints, rims, shadows, surface frames, all packed into the atlas */
  _assemble(raw,R){
    const spr={},list=[],memo=new Map();
    const D=(r,m)=>{let f=memo.get(r);if(f)return f;f={img:null,sx:0,sy:0,sw:r.w,sh:r.h,w:r.w,h:r.h,bw:r.w,bh:r.h,pl:0,pt:0,sm:false,_r:r,...m};memo.set(r,f);list.push(f);return f};
    const by=(fn)=>{const M=new Map();return f=>{let o=M.get(f);if(!o)M.set(f,o=fn(f));return o}};
    const dirsOf=(e,se)=>{const o=[];for(let d=0;d<8;d++)o[d]=(d%2&&se.length?se:e).map(f=>rotN(f,d>>1));return o};
    for(const [key,q] of Object.entries(raw)){
      const m={sm:q.sm};
      if(q.ant){
        const s={w:q.w,h:q.h,dirs:(q.dirs||dirsOf(q.e,q.se)).map(fs=>fs.map(r=>D(r,m)))};
        if(q.smooth){s.smooth=true;if(q.dirs)s.dirs[0]=q.e.map(r=>D(r,m))}
        const IL=q.idirs||(q.ie.length?dirsOf(q.ie,q.is):null);if(IL)s.idle=IL.map(fs=>fs.map(r=>D(r,m)));
        spr[key]=s;
      }else if(key==='title_art')spr[key]={w:q.w,h:q.h,frames:q.frames.map(rasCanvas)};   // ui/title.js draws these canvases whole
      else spr[key]={w:q.w,h:q.h,frames:q.frames.map(r=>D(r,m))};
    }
    /* rival species: tint the player's sprites cooler and darker unless the pack supplies its own */
    const tints=new Map(),tint=(L,c)=>{let T=tints.get(c);if(!T)tints.set(c,T=by(f=>D(tintR(f._r,c),{sm:f.sm})));return L.map(fs=>fs.map(T))};
    const gen=(b,dirs)=>Object.assign({w:b.w,h:b.h,dirs,gen:true},b.smooth?{smooth:true}:{});
    for(const [rk,bk] of [['rival_worker','worker'],['rival_soldier','soldier']])if(!spr[rk]&&spr[bk])spr[rk]=gen(spr[bk],tint(spr[bk].dirs,RIVAL));
    for(const [sk,c] of SPECIES_TINT)if(!spr[sk]&&spr.worker)spr[sk]=gen(spr.worker,tint(spr.worker.dirs,c));
    if(spr.entrance&&!spr.rival_entrance)spr._rival_entrance={w:spr.entrance.w,h:spr.entrance.h,frames:tint([spr.entrance.frames],[34,40,80,.45])[0],gen:true};
    /* dark ants vanish against dark tunnels, so every directional sprite also gets an R-pixel pale soil rim (used underground)
       and a soft silhouette (the drop shadow on the surface), and "surf", the shadow and body in one frame. All built once here. */
    const rimD=by(f=>D(rimR(f._r,RIM,R),{sm:f.sm,bw:f.w,bh:f.h,pl:R,pt:R})),shD=by(f=>D(silR(f._r,SHADOW),{sm:f.sm})),
      sfD=by(f=>D(surfR(f._r,shD(f)._r),{sm:f.sm,bw:f.w,bh:f.h})),each=(L,fn)=>L.map(fs=>fs.map(fn));
    for(const k of ANT_KEYS)if(spr[k]){const s=spr[k];
      s.rim=each(s.dirs,rimD);s.shadow=each(s.dirs,shD);s.surf=each(s.dirs,sfD);
      if(s.idle){s.idle_rim=each(s.idle,rimD);s.idle_shadow=each(s.idle,shD);s.idle_surf=each(s.idle,sfD)}
      s.dot=avgHex(s.dirs[0][0]._r)}
    for(const [k,s] of Object.entries(spr))if(s.frames&&s.frames[0]&&s.frames[0]._r)s.dot=avgHex(s.frames[0]._r);
    return{spr,pages:packAtlas(list)};
  },
  get wk(){if(this._wkS!==this.species||this._wkP!==this.spr){this._wkS=this.species;this._wkP=this.spr;this._wk=this.species==='harvester'||!this.spr[this.species+'_worker']?'worker':this.species+'_worker'}return this._wk},
  /* art pixels snap to whole screen pixels once they are big enough, so sprites stop shimmering as they move.
     res: art pixels per third of a cell (1 = the v2 brief's 3x3 per cell; a "res":2 pack draws 6x6 per cell at the same size) */
  res:1,
  px(s,scale){const k=s/(3*this.res)*scale;return k>=1.5&&this.style!=='smooth'?Math.round(k):k},
  /* one frame with its body box centred on x,y, k screen pixels per art pixel. Pixel art stays crisp; high-res art scaled
     down (res 3+ below .85), smooth sheets and smooth-style packs are filtered so thin lines don't drop out */
  put(c,im,x,y,k){
    let fw,fh,bw,bh,pl,pt;if(im.img){fw=im.w;fh=im.h;bw=im.bw;bh=im.bh;pl=im.pl;pt=im.pt}else{fw=bw=im.width;fh=bh=im.height;pl=pt=0}
    const dw=Math.max(1,Math.round(fw*k)),dh=Math.max(1,Math.round(fh*k)),dx=Math.round(x-Math.max(1,Math.round(bw*k))/2)-Math.round(pl*k),dy=Math.round(y-Math.max(1,Math.round(bh*k))/2)-Math.round(pt*k);
    if((im.sm||this.style==='smooth'||k<.85&&this.res>=3)&&!c.imageSmoothingEnabled){c.imageSmoothingEnabled=true;blitFrame(c,im,dx,dy,dw,dh);c.imageSmoothingEnabled=false}
    else blitFrame(c,im,dx,dy,dw,dh);
  },
  /* the same, turned to angle a about its body centre (v4 "rotate": "smooth"), always filtered */
  putRot(c,im,x,y,k,a){
    let fw,fh,bw,bh,pl,pt;if(im.img){fw=im.w;fh=im.h;bw=im.bw;bh=im.bh;pl=im.pl;pt=im.pt}else{fw=bw=im.width;fh=bh=im.height;pl=pt=0}
    const was=c.imageSmoothingEnabled;c.translate(x,y);c.rotate(a);c.imageSmoothingEnabled=true;
    blitFrame(c,im,-(bw/2+pl)*k,-(bh/2+pt)*k,fw*k,fh*k);c.imageSmoothingEnabled=was;c.rotate(-a);c.translate(-x,-y);
  },
  draw(c,key,x,y,s,scale=1,frame=0,dir=-1,variant,ang){
    const sp=this.spr[key];if(!sp)return false;let L;
    if(dir>=0){const V=variant&&sp[variant]?sp[variant]:sp.dirs;if(!V)return false;
      if(sp.smooth&&ang!=null){const E=V[0];this.putRot(c,E[((frame|0)%E.length+E.length)%E.length],x,y,this.px(s,scale),ang);return true}
      L=V.length===16?V[(dir*2)%16]:V[dir%V.length]}
    else{L=sp.frames||sp.dirs&&sp.dirs[0];if(!L||!L.length)return false;
      /* items with several frames idle-animate at ~2 fps, each spot offset so a heap doesn't pulse in unison */
      if(!frame&&L.length>1)frame=(this.t*2+Math.abs((x*7.3+y*13.1)|0)%7)|0}   // abs: off-screen left/top gave a negative frame and threw
    const n=L.length;this.put(c,L[((frame|0)%n+n)%n],x,y,this.px(s,scale));return true;
  },
  antCol(a,maj){const p=this.pal,q=a.role==='queen'||a.role==='alate';return a.rival?(maj?p.rivalMajor:p.rival):q?p.queen:maj?p.major:a.age<45?p.callow:this.species==='leafcutter'?p.leafAnt:this.species==='fire'?p.fireAnt:this.species==='honeypot'?p.honeypotAnt:p.ant},
  fill(c,col){if(c.fillStyle!==col)c.fillStyle=col},
  /* low zoom (fit view on the big maps, thousands of ants a few pixels long): a two-square dash in the ant's colour,
     facing its way, a pale rim underground, a dot for what it carries. Plain fillRects, no image draws. */
  dash(c,a,x,y,s,d,sp,maj,U){
    const z=Math.max(1,Math.round(s*(maj?.62:.5))),h=z/2,o=s*.32,dx=DX8[d]*o,dy=DY8[d]*o;
    const x0=Math.round(x-dx-h),y0=Math.round(y-dy-h),x1=Math.round(x+dx-h),y1=Math.round(y+dy-h);
    if(U){c.fillStyle=DASH_RIM;const l=Math.min(x0,x1)-1,t=Math.min(y0,y1)-1;c.fillRect(l,t,Math.max(x0,x1)+z+1-l,Math.max(y0,y1)+z+1-t)}
    this.fill(c,sp&&sp.dot||this.antCol(a,maj));c.fillRect(x0,y0,z,z);if(x1!==x0||y1!==y0)c.fillRect(x1,y1,z,z);
    if(a.carry){const ck=this.carriedKey(a),cs=this.spr[ck],w=Math.max(1,Math.round(s*.3));this.fill(c,cs&&cs.dot||this.pal[ck]||this.pal.dirt);c.fillRect(Math.round(x+DX8[d]*s*.8-w/2),Math.round(y+DY8[d]*s*.8-w/2),w,w)}
  },
  ant(c,a,x,y,s){
    if(a.fz)s*=1+a.fz*.35;   // alates grow as they climb away
    const d=this.dir8(a.ang),al=a.role==='alate',q=a.role==='queen'||al,maj=a.caste==='major',U=a.L==='U';
    const wk=this.wk,key=al?'alate':a.rival?(maj?'rival_soldier':'rival_worker'):q?this.casteKey('queen'):maj?this.casteKey('soldier'):(a.age<45&&this.spr.callow?'callow':wk),sp=this.spr[key];
    if(!q&&(s<2.2||sp&&sp.w*this.px(U?s*.72:s,1)<=5)){this.dash(c,a,x,y,s,d,sp,maj,U);return}
    if(sp){
      const idle=sp.idle&&(U?!a.mv:a.held>0||a.snip>0||a.tend>0);   // v1.3: optional standing pose when the ant isn't moving
      const fr=idle?((this.t*1.2+a.id*.37)|0):a.mv||a.L==='S'?((this.t*8+a.id*.37)|0):0,V=idle?VI:VW,rim=!U&&this.nightRim>.05&&s>=3;
      if(sp.smooth){   // v4 smooth rotation: the east frame, turned
        const E=n=>{const L=(sp[n]||sp[V.b]||sp.dirs)[0];return L[fr%L.length]};
        if(U){s*=.72;this.putRot(c,E(V.rim),x,y,this.px(s,1),a.ang)}
        else{const k=this.px(s,1),o=Math.max(1,k);this.putRot(c,E(V.shadow),x+o,y+o,k,a.ang);if(rim){c.globalAlpha=this.nightRim;this.putRot(c,E(V.rim),x,y,k,a.ang);c.globalAlpha=1}this.putRot(c,E(V.b),x,y,k,a.ang)}
        if(a.carry){const o=Math.max(sp.w,sp.h)/6+.35;this.carried(c,a,x+Math.cos(a.ang)*s*o,y+Math.sin(a.ang)*s*o,s)}
        return;
      }
      const di=sp.dirs.length===16?((Math.round(a.ang/(PI/8))%16)+16)%16:d,at=n=>{const W=sp[n]||sp[V.b]||sp.dirs,L=W[W.length===16?di:d];return L[fr%L.length]};   // a hand-built sprite may lack rim/surf
      if(U){s*=.72;this.put(c,at(V.rim),x,y,this.px(s,1))} // tunnels are 1 cell wide, so packed sprites draw a little smaller underground
      else{const k=this.px(s,1);
        if(!rim)this.put(c,at(V.surf),x,y,k);   // v1.8: shadow and body in one draw
        else{const o=Math.max(1,k);this.put(c,at(V.shadow),x+o,y+o,k);c.globalAlpha=this.nightRim;this.put(c,at(V.rim),x,y,k);c.globalAlpha=1;this.put(c,at(V.b),x,y,k)}}
      if(a.carry){const o=Math.max(sp.w,sp.h)/6+.35;this.carried(c,a,x+DX8[d]*s*o,y+DY8[d]*s*o,s)}
      return;
    }
    if(this.blit(c,'ants',a.role+(a.carry?'_carry':'')+'_'+d,x,y,s))return;
    const p=this.pal,dx=DX8[d],dy=DY8[d],b=s*(al?.75:q?.95:maj?.62:.5),g=q?1.55:1.1;
    c.fillStyle=this.antCol(a,maj);
    this.sq(c,x-dx*b*g,y-dy*b*g,b*(q?1.75:1.15));
    this.sq(c,x,y,b*.8);
    this.sq(c,x+dx*b*.95,y+dy*b*.95,b*(maj?1.2:.85));
    if(q){c.fillStyle=p.queenHi;this.sq(c,x-dx*b*g,y-dy*b*g,b*.55)}
    if(al){c.fillStyle=p.wing;this.sq(c,x-dx*b*.4-dy*b*1.1,y-dy*b*.4+dx*b*1.1,b*1.1);this.sq(c,x-dx*b*.4+dy*b*1.1,y-dy*b*.4-dx*b*1.1,b*1.1)}
    if(a.carry)this.carried(c,a,x+dx*b*1.9,y+dy*b*1.9,s);
  },
  carriedKey(a){return a.carry===1?(a.ck||(a.cq>1?'berry':'seed')):a.carry===2?'dirt':a.carry===3?(['egg','larva','pupa'][a.cstage??(a.item?a.item.stage:0)]||'egg'):'corpse'},
  carried(c,a,x,y,s){const key=this.carriedKey(a);if(this.draw(c,key,x,y,s,.8))return;c.fillStyle=this.pal[key];this.sq(c,x,y,s*.48)},
  brood(c,it,x,y,s){const key=['egg','larva','pupa'][it.stage];if(this.draw(c,key,x,y,s))return;c.fillStyle=this.pal[key];const z=s*[.45,.7,.78][it.stage];c.fillRect(Math.round(x-z/2),Math.round(y-z*.6),Math.round(z),Math.round(z*1.25))},
  food(c,q,x,y,s){const key=QKEY[q]||'seed';if(this.draw(c,key,x,y,s))return;c.fillStyle=this.pal[key];this.sq(c,x,y,s*(q===3?1.1:q===2||q===5?.95:q===4?.8:.62))},
  worm(c,w,x,y,s){const d=this.dir8(w.ang);if(this.draw(c,'worm',x,y,s,1,(this.t*3+w.id)|0,d,undefined,w.ang))return;c.fillStyle=this.pal.worm;const dx=DX8[d],dy=DY8[d];for(let j=-2;j<=2;j++)this.sq(c,x+dx*s*j*.55,y+dy*s*j*.55+Math.sin(this.t*4+j)*s*.12,s*.6)},
  root(c,x,y,s){if(this.draw(c,'root',x,y,s))return;c.fillStyle=this.pal.root;this.sq(c,x,y,s*.45)},
  aphid(c,x,y,s){if(this.draw(c,'aphid',x,y,s))return;c.fillStyle=this.pal.aphid;c.fillRect(Math.round(x-s*.55),Math.round(y-s*.35),Math.round(s*1.1),Math.round(s*.7));c.fillStyle=this.pal.aphidHi;this.sq(c,x-s*.2,y-s*.1,s*.3)},
  beetle(c,b,x,y,s){
    const d=this.dir8(b.ang);if(this.draw(c,'beetle',x,y,s,1,(this.t*6+b.id)|0,d,undefined,b.ang))return;
    const p=this.pal,dx=DX8[d],dy=DY8[d];c.fillStyle=p.beetle;
    this.sq(c,x-dx*s*.3,y-dy*s*.3,s*2.3);this.sq(c,x+dx*s*1.2,y+dy*s*1.2,s*1.1);
    c.fillStyle=p.beetleHi;this.sq(c,x-dx*s*.5-dy*s*.5,y-dy*s*.5+dx*s*.5,s*.6);
  },
  pellet(c,kind,x,y,s,scale=1){if(this.draw(c,kind,x,y,s,scale))return;c.fillStyle=this.pal[kind]||this.pal.dirt;this.sq(c,x,y,s*.6*scale)},
  corpse(c,x,y,s){if(this.draw(c,'corpse',x,y,s))return;c.fillStyle=this.pal.corpse;this.sq(c,x-s*.25,y,s*.45);this.sq(c,x+s*.25,y,s*.4)},
  entrance(c,x,y,s,plugged,riv){if(this.draw(c,riv?(this.spr.rival_entrance?'rival_entrance':'_rival_entrance'):this.crater(plugged?'entrance_plugged':'entrance'),x,y,s))return;c.fillStyle=riv?this.pal.rivalRim:this.pal.rim;c.fillRect(Math.round(x-s*1.6),Math.round(y-s*1.6),Math.round(s*3.2),Math.round(s*3.2));c.fillStyle=plugged?this.pal.dirt:this.pal.hole;c.fillRect(Math.round(x-s),Math.round(y-s),Math.round(s*2),Math.round(s*2))}
};
SpriteManager.reset();
/* ===================== v1.3 content: sprites (species castes, predators, crater tint) =====================
   Species soldiers and queens fall back to 'soldier' / 'queen'. Spider, antlion pit and web use the pack's art when it has
   them, else the tasteful placeholder shapes below. The entrance crater's outer skirt is pre-tinted toward the biome's ground. */
Object.assign(SpriteManager,{
  nightRim:0,   // set each surface frame by skyPass(): a faint pale rim so ants stay readable at night
  casteKey(c){const k=this.species+'_'+c;return this.species!=='harvester'&&this.spr[k]?k:c},
  spider(c,o,x,y,s){
    const d=this.dir8(o.ang),eat=o.st==='eat',fr=eat?0:(this.t*(o.st==='lunge'?16:o.st==='flee'?12:5)+o.id)|0;
    if(this.spr.spider){const sp=this.spr.spider,of=Math.max(1,this.px(s,1)),rim=this.nightRim>.05&&s>=3,A=sp.smooth?o.ang:undefined;
      if(!rim&&sp.surf&&!sp.smooth){this.draw(c,'spider',x,y,s,1,fr,d,'surf');return}   // v1.8: shadow and body in one draw
      this.draw(c,'spider',x+of,y+of,s,1,fr,d,'shadow',A);if(rim){c.globalAlpha=this.nightRim;this.draw(c,'spider',x,y,s,1,fr,d,'rim',A);c.globalAlpha=1}this.draw(c,'spider',x,y,s,1,fr,d,undefined,A);return}
    const wig=eat?0:Math.sin(this.t*(o.st==='lunge'?30:10)+o.id)*.22;s*=1.3;   // placeholder: a little bigger than a soldier
    c.save();c.translate(Math.round(x),Math.round(y));c.rotate(o.ang);
    c.fillStyle='rgba(10,6,2,.3)';c.beginPath();c.ellipse(-s*.2+s*.18,s*.18,s*1.45,s*.75,0,0,TAU);c.fill();
    c.strokeStyle='#24170f';c.lineWidth=Math.max(1,s*.16);c.lineCap='round';c.lineJoin='round';c.beginPath();
    for(let side=-1;side<=1;side+=2)for(let j=0;j<4;j++){
      const th=side*(.62+j*.62)+(j%2?wig:-wig)*side,bx=s*(.42-j*.16),by=side*s*.18,kx=bx+Math.cos(th)*s*.95,ky=by+Math.sin(th)*s*.95,t2=th+side*(j<2?-.55:.55);
      c.moveTo(bx,by);c.lineTo(kx,ky);c.lineTo(kx+Math.cos(t2)*s*.85,ky+Math.sin(t2)*s*.85);
    }
    c.stroke();
    c.fillStyle='#3d2a1c';c.beginPath();c.ellipse(-s*.72,0,s*.86,s*.62,0,0,TAU);c.fill();      // abdomen
    c.fillStyle='#7a5a3c';c.beginPath();c.ellipse(-s*.72,0,s*.6,s*.14,0,0,TAU);c.fill();         // pale dorsal stripe
    c.fillStyle='#2e1f14';c.beginPath();c.ellipse(s*.38,0,s*.52,s*.44,0,0,TAU);c.fill();        // cephalothorax
    c.fillStyle='#8a6a48';c.fillRect(Math.round(s*.1),Math.round(-s*.06),Math.max(1,Math.round(s*.5)),Math.max(1,Math.round(s*.12)));
    c.fillStyle='#f0e2b0';const e=Math.max(1,Math.round(s*.16));c.fillRect(Math.round(s*.72),Math.round(-s*.2),e,e);c.fillRect(Math.round(s*.72),Math.round(s*.2-e),e,e);
    c.restore();
  },
  pit(c,p,x,y,s){
    const f=p.fill||0;
    if(this.spr.antlion_pit){c.globalAlpha=1-f*.75;this.draw(c,'antlion_pit',x,y,s*(1-f*.35));c.globalAlpha=1;return}
    const T=this.tiles,L=T.litter[1],R=s*1.9*(1-f*.4),g=c.createRadialGradient(x,y,0,x,y,R);
    g.addColorStop(0,`rgba(28,18,10,${.98-f*.6})`);g.addColorStop(.18,`rgba(${L[0]*.38|0},${L[1]*.32|0},${L[2]*.28|0},${.95-f*.5})`);g.addColorStop(.5,`rgba(${L[0]*.7|0},${L[1]*.64|0},${L[2]*.56|0},${.8-f*.4})`);
    g.addColorStop(.78,`rgba(${Math.min(255,L[0]*1.12)|0},${Math.min(255,L[1]*1.1)|0},${Math.min(255,L[2]*1.05)|0},.55)`);g.addColorStop(1,'rgba(0,0,0,0)');
    c.fillStyle=g;c.beginPath();c.arc(x,y,R,0,TAU);c.fill();
    if(f<.6&&s>=4){   // slope ridges and the antlion's jaws at the bottom
      c.strokeStyle='rgba(30,18,10,.28)';c.lineWidth=Math.max(1,s*.07);c.beginPath();c.arc(x,y,R*.55,.3,2.6);c.moveTo(x+R*.33,y);c.arc(x,y,R*.33,0,TAU*.4);c.stroke();
      c.strokeStyle='#d9c48e';c.lineWidth=Math.max(1,s*.1);const o=Math.sin(this.t*2+p.id)*.25;c.beginPath();
      c.arc(x-s*.12,y,s*.2,-1.2-o,.4);c.moveTo(x+s*.12+s*.2*Math.cos(PI-.4),y+s*.2*Math.sin(PI-.4));c.arc(x+s*.12,y,s*.2,PI-.4,PI+1.2+o);c.stroke();
    }
  },
  web(c,w,x,y,s){
    const a=Math.min(1,w.t/8)*(.2+.1*Math.max(0,w.hp));
    if(this.spr.web){c.globalAlpha=Math.min(1,a*1.6);this.draw(c,'web',x,y,s);c.globalAlpha=1;return}
    const R=s*1.45;c.strokeStyle=`rgba(232,238,248,${a.toFixed(3)})`;c.lineWidth=Math.max(1,s*.06);c.beginPath();
    for(let j=0;j<8;j++){const t=j/8*TAU+w.id;c.moveTo(x,y);c.lineTo(x+Math.cos(t)*R,y+Math.sin(t)*R)}
    for(const r of [.35,.65,.95]){for(let j=0;j<=8;j++){const t=j/8*TAU+w.id,px=x+Math.cos(t)*R*r,py=y+Math.sin(t)*R*r;j?c.lineTo(px,py):c.moveTo(px,py)}}
    c.stroke();
  },
  /* the entrance crater's outer 1-2 art pixels blend toward this biome's mound and ground colour; built once per pack and biome
     (plain canvases: only two of them, and tools/test/run.js reads their pixels) */
  crater(key){
    const sp=this.spr[key];if(!sp||!sp.frames)return key;
    if(this._crT!==this.tiles||this._crS!==this.spr){this._crT=this.tiles;this._crS=this.spr;delete this.spr._crater_entrance;delete this.spr._crater_entrance_plugged}
    const ck='_crater_'+key;if(this.spr[ck])return ck;
    const T=this.tiles,g=T.mound,L=T.litter[0],tc=[mix(g[0],L[0],.35),mix(g[1],L[1],.35),mix(g[2],L[2],.35)],R=Math.max(1,this.res);
    try{
      this.spr[ck]={w:sp.w,h:sp.h,gen:true,frames:sp.frames.map(f=>{
        const d=mkCanvas(frameW(f),frameH(f)),x=d.getContext('2d',SW_CANVAS);blitFrame(x,f,0,0);
        const w=d.width,h=d.height,im=x.getImageData(0,0,w,h),px=im.data,op=new Uint8Array(w*h);for(let i=0;i<w*h;i++)op[i]=px[i*4+3]>8?1:0;
        for(let yy=0;yy<h;yy++)for(let xx=0;xx<w;xx++){const i=yy*w+xx;if(!op[i])continue;let dm=R+2;
          for(let dy=-R-1;dy<=R+1;dy++)for(let dx=-R-1;dx<=R+1;dx++){const X=xx+dx,Y=yy+dy;if(X<0||Y<0||X>=w||Y>=h||!op[Y*w+X]){const dd=Math.max(Math.abs(dx),Math.abs(dy));if(dd<dm)dm=dd}}
          if(dm<=R+1){const t=.5*(1-(dm-1)/(R+1));px[i*4]=mix(px[i*4],tc[0],t);px[i*4+1]=mix(px[i*4+1],tc[1],t);px[i*4+2]=mix(px[i*4+2],tc[2],t);if(dm===1)px[i*4+3]*=.86}}
        x.putImageData(im,0,0);return d})};
    }catch(e){return key}
    return ck;
  }
});
/* ===================== v1.7: honeypot repletes, the Keeper's rally flag, granary sprouts, fireflies =====================
   The pack's sprites when it has them, else small placeholder shapes. All cosmetic animation runs off SpriteManager.t. */
/* v1.8: soft radial glows, each built once as a small canvas and drawn scaled (smoothed), instead of a new gradient per frame */
const glows=new Map();
export function radialGlow(key,stops,n=128){
  let g=glows.get(key);if(g)return g;if(glows.size>64)glows.clear();
  g=mkCanvas(n,n);const x=g.getContext('2d',SW_CANVAS),gr=x.createRadialGradient(n/2,n/2,0,n/2,n/2,n/2);for(const [o,col] of stops)gr.addColorStop(o,col);
  x.fillStyle=gr;x.fillRect(0,0,n,n);glows.set(key,g);return g;
}
export function drawGlow(c,img,x,y,R){if(!(R>0))return;const was=c.imageSmoothingEnabled;c.imageSmoothingEnabled=true;c.drawImage(img,x-R,y-R,R*2,R*2);c.imageSmoothingEnabled=was}
const glowCanvas=()=>radialGlow('firefly',[[0,'rgba(255,238,140,.9)'],[.3,'rgba(214,240,96,.38)'],[1,'rgba(160,220,60,0)']],32);   // a soft warm halo, drawn additively under each firefly
Object.assign(SpriteManager,{
  /* one fixed frame of an item sprite (draw() would idle-cycle frame 0) */
  frame(c,key,x,y,s,scale,fr){const sp=this.spr[key];if(!sp||!sp.frames||!sp.frames.length)return false;const n=sp.frames.length;this.put(c,sp.frames[((fr|0)%n+n)%n],x,y,this.px(s,scale));return true},
  /* a living honeypot worker hanging from the chamber roof; it swells with what it holds. Anchored at the top (the roof) */
  replete(c,r,x,y,s){
    const f=Math.min(1,Math.max(0,(r.amt??6)/(r.max||8))),sc=.78+.22*f,sp=this.spr.replete;
    if(sp&&sp.frames){const full=sp.h*this.px(s,1),dh=sp.h*this.px(s,sc);return this.draw(c,'replete',x,y-full/2+dh/2,s,sc)}
    const top=y-s*.42,R=s*(.24+.2*f)*1.0,gy=top+s*.3+R,lw=Math.max(1,Math.round(s*.08));
    c.strokeStyle='#3a1e0c';c.lineWidth=lw;c.beginPath();   // legs gripping the roof
    for(const d of[-1,1]){c.moveTo(x+d*s*.08,top+s*.2);c.lineTo(x+d*s*.3,top);c.moveTo(x+d*s*.08,top+s*.24);c.lineTo(x+d*s*.38,top+s*.08)}c.stroke();
    c.fillStyle='#5a2e12';c.fillRect(Math.round(x-s*.11),Math.round(top+s*.08),Math.max(1,Math.round(s*.22)),Math.max(1,Math.round(s*.24)));   // head and thorax
    c.fillStyle=`rgba(226,150,40,${(.62+.2*f).toFixed(2)})`;c.beginPath();c.ellipse(x,gy,R*.92,R,0,0,TAU);c.fill();   // the swollen gaster
    c.fillStyle='rgba(120,60,16,.55)';for(let j=1;j<3;j++)c.fillRect(Math.round(x-R*.8),Math.round(gy-R+j*R*.62),Math.max(1,Math.round(R*1.6)),Math.max(1,Math.round(s*.05)));   // dark bands
    const gl=.35+.25*Math.sin(this.t*1.6+(r.id||0));c.fillStyle=`rgba(255,236,170,${gl.toFixed(2)})`;c.fillRect(Math.round(x-R*.45),Math.round(gy-R*.55),Math.max(1,Math.round(R*.35)),Math.max(1,Math.round(R*.35)));   // glint
    return true;
  },
  /* the Keeper's beacon: a twig pin with a fluttering pennant (berry red for a rally, gold for a trail) */
  flag(c,b,x,y,s){
    if(this.frame(c,'rally_flag',x,y,s,1,(this.t*4)|0))return true;
    const h=s*2.4,bx=Math.round(x-s*.3),by=Math.round(y+h/2),w=Math.max(1,Math.round(s*.18)),fl=Math.sin(this.t*7)*s*.12;
    c.fillStyle='rgba(10,6,2,.3)';c.fillRect(bx+w,by-Math.round(s*.1),Math.round(s*.6),Math.max(1,Math.round(s*.18)));
    c.fillStyle='#7a5434';c.fillRect(bx,Math.round(by-h),w,Math.round(h));   // the twig
    c.fillStyle=b&&b.kind==='trail'?'#f1c75b':'#d8403a';c.beginPath();c.moveTo(bx+w,by-h);c.lineTo(bx+w+s*.95,by-h+s*.32+fl);c.lineTo(bx+w,by-h+s*.72);c.closePath();c.fill();
    c.fillStyle='#f6e7b0';c.fillRect(bx-Math.round(w*.5),Math.round(by-h-w),w*2,w*2);   // pin head
    return true;
  },
  /* a pale shoot from a damp stored seed */
  sprout(c,x,y,s){
    if(this.draw(c,'sprout',x,y,s))return true;
    const w=Math.max(1,Math.round(s*.12)),h=Math.round(s*.5),bx=Math.round(x),by=Math.round(y+s*.2);
    c.fillStyle='#c9a86a';c.fillRect(bx-w,by,w*3,w*2);   // the seed coat
    c.fillStyle='#7fc04a';c.fillRect(bx,by-h,w,h);
    c.fillStyle=this.pal.sprout;c.fillRect(bx-w*3,by-h-w,w*3,w*2);c.fillRect(bx+w,by-h-w*2,w*3,w*2);
    return true;
  },
  /* a firefly and its soft glow; phase 0..1 is how brightly it is lit right now */
  firefly(c,x,y,s,phase){
    const a=Math.max(0,Math.min(1,phase));
    if(a>.04){const R=Math.max(4,s*(1.1+.7*a));c.save();c.globalCompositeOperation='lighter';c.globalAlpha=a*.75;c.drawImage(glowCanvas(),Math.round(x-R),Math.round(y-R),Math.round(R*2),Math.round(R*2));c.restore()}
    if(this.frame(c,'firefly',x,y,s,1,(this.t*4+x*.13)|0))return true;
    const z=Math.max(1,Math.round(s*.22));c.fillStyle='#3a3020';c.fillRect(Math.round(x-z),Math.round(y-z/2),z,z);
    c.fillStyle=a>.3?this.pal.firefly:'#b4b060';c.fillRect(Math.round(x),Math.round(y-z/2),z,z);
    return true;
  }
});
