/* SpriteManager: draws every entity, from the asset pack's pixel maps or the placeholder shapes. */
import {QKEY} from '../config.js';
import {mix,PI,TAU} from '../util/math.js';
/* ===================== SpriteManager =====================
   Every entity is drawn here. An asset pack (see the brief) supplies pixel-map sprites;
   anything missing falls back to the placeholder blocks below. register() still accepts
   PNG sprite sheets: register('ants',img,frameW,frameH,{'forager_3':[col,row]},cellsWide). */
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
export const SpriteManager={
  sheets:{},spr:{},t:0,
  pal:{ant:'#160c07',callow:'#9b6a3c',major:'#6b2414',queen:'#2c130a',queenHi:'#7a3a1e',seed:'#e7c46a',berry:'#d8403a',dirt:'#b08658',egg:'#fbf6ea',larva:'#f1e7cf',pupa:'#e3c99a',corpse:'#4a3a30',waste:'#6e604f',fungus:'#9fd15a',rim:'#a98454',hole:'#1a0f08',rival:'#1c2433',rivalMajor:'#3a2d52',rivalRim:'#7a7584',honeydew:'#e8c252',meat:'#a8402a',aphid:'#88c954',aphidHi:'#d8f5a0',beetle:'#1f242e',beetleHi:'#73829e',wing:'rgba(236,240,248,.78)',leaf:'#5ea83c',cactus_fruit:'#d2407e',fungus_garden:'#e8dcb0',root:'#6e4a2a',worm:'#d98c86',leafAnt:'#5a2416',fireAnt:'#8e2c12',honeypotAnt:'#c87d28',sprout:'#9ad65a',firefly:'#ffe878'},
  /* tile colours for the terrain layers (rendered per cell into ImageData) */
  tiles:null,biomes:null,biome:'forest',species:'harvester',
  setBiome(b){this.biome=BIOME_TILES[b]?b:'forest';this.tiles=JSON.parse(JSON.stringify((this.biomes||BIOME_TILES)[this.biome]))},
  register(name,img,fw,fh,map,cells=3){this.sheets[name]={img,fw,fh,map,cells}},
  blit(c,name,key,x,y,s){const sh=this.sheets[name],f=sh&&sh.map[key];if(!f)return false;const dw=s*sh.cells,dh=dw*sh.fh/sh.fw;c.drawImage(sh.img,f[0]*sh.fw,f[1]*sh.fh,sh.fw,sh.fh,Math.round(x-dw/2),Math.round(y-dh/2),Math.round(dw),Math.round(dh));return true},
  sq(c,x,y,z){const r=Math.max(1,Math.round(z));c.fillRect(Math.round(x-r/2),Math.round(y-r/2),r,r)},
  dir8(a){return((Math.round(a/(PI/4))%8)+8)%8},
  reset(){this.spr={};this.res=1;this.biomes=JSON.parse(JSON.stringify(BIOME_TILES));this.setBiome(this.biome)},
  loadPack(p){
    const errs=[],spr={},pal={},bad=new Set();
    /* format 3 adds "res": 1 to 4 art pixels per third of a cell, so packs can carry 2x-4x more detail at the same on-screen size */
    const res=p.res==null?1:p.res|0;if(!(res>=1&&res<=4))errs.push(`res: must be a whole number from 1 to 4 (used 1)`);
    const R=res>=1&&res<=4?res:1,MAXP=R>1?64:32,MAXS=32*R;this.res=R;
    const np=Object.keys(p.palette||{}).filter(k=>k!=='.').length;if(np>MAXP)errs.push(`palette has ${np} colours; keep it to ${MAXP} or fewer (loaded anyway)`);
    for(const [k,v] of Object.entries(p.palette||{})){
      if([...k].length!==1){errs.push(`palette key "${k}" must be a single character`);continue}
      if(k==='.')continue;
      if(!/^#([0-9a-f]{3}|[0-9a-f]{6}|[0-9a-f]{8})$/i.test(String(v))){errs.push(`palette "${k}": "${v}" is not a hex colour like #a1b2c3`);continue}
      pal[k]=v;
    }
    const mk=(rows,w,h,where)=>{
      if(!Array.isArray(rows)){errs.push(`${where}: should be a list of ${h} strings`);return null}
      if(rows.length!==h)errs.push(`${where}: has ${rows.length} rows, needs ${h}`);
      const cv=document.createElement('canvas');cv.width=w;cv.height=h;const c=cv.getContext('2d');
      rows.slice(0,h).forEach((r,y)=>{
        const ch=[...String(r)];if(ch.length!==w)errs.push(`${where} row ${y+1}: has ${ch.length} characters, needs ${w}`);
        ch.slice(0,w).forEach((k,x)=>{if(k==='.'||k===' ')return;const col=pal[k];if(!col){if(!bad.has(k)){bad.add(k);errs.push(`${where} row ${y+1}: character "${k}" is not in the palette`)}return}c.fillStyle=col;c.fillRect(x,y,1,1)});
      });
      return cv;
    };
    const rot=(src,n)=>{let s=src;for(let i=0;i<n;i++){const d=document.createElement('canvas');d.width=s.height;d.height=s.width;const c=d.getContext('2d');c.imageSmoothingEnabled=false;c.translate(d.width,0);c.rotate(PI/2);c.drawImage(s,0,0);s=d}return s};
    /* v1.4: {"derive":"worker","remap":{"k":"N"}} builds a sprite from another one by swapping palette characters,
       so recolours (rival ants, species variants) cost a few bytes instead of a full drawing. One level deep only. */
    const sprites={};
    for(const [key,def] of Object.entries(p.sprites||{})){
      if(!def||typeof def!=='object'||def.derive==null){sprites[key]=def;continue}
      const base=(p.sprites||{})[def.derive];
      if(!base||typeof base!=='object'||base.derive!=null){errs.push(`sprites.${key}: derive "${def.derive}" must name a sprite in this pack that is not itself derived`);continue}
      const rm=def.remap&&typeof def.remap==='object'?def.remap:{};
      if(Object.keys(rm).some(k=>[...k].length!==1||[...String(rm[k])].length!==1)){errs.push(`sprites.${key}: remap keys and values must be single palette characters`);continue}
      const sw=rows=>Array.isArray(rows)?rows.map(r=>[...String(r)].map(ch=>rm[ch]??ch).join('')):rows;
      const out={w:base.w,h:base.h};for(const f of['e','se','idle','idle_se','frames'])if(Array.isArray(base[f]))out[f]=base[f].map(sw);
      if(base.w!==undefined&&SPR_SIZE[key]&&SPR_SIZE[def.derive]&&(SPR_SIZE[key][0]!==SPR_SIZE[def.derive][0]||SPR_SIZE[key][1]!==SPR_SIZE[def.derive][1]))errs.push(`sprites.${key}: derived from "${def.derive}", which has a different size`);
      sprites[key]=out;
    }
    for(const [key,def] of Object.entries(sprites)){
      if(!ANT_KEYS.includes(key)&&!ITEM_KEYS.includes(key)){errs.push(`sprites.${key}: unknown sprite name, ignored`);continue}
      const want=SPR_SIZE[key],w=def?def.w|0:0,h=def?def.h|0:0,mw=want?Math.max(MAXS,want[0]*R):MAXS,mh=want?Math.max(MAXS,want[1]*R):MAXS;
      if(!(w>=1&&w<=mw&&h>=1&&h<=mh)){errs.push(`sprites.${key}: w and h must be whole numbers from 1 to ${Math.max(mw,mh)}`);continue}
      if(want&&(w!==want[0]*R||h!==want[1]*R))errs.push(`sprites.${key}: is ${w}x${h}, the brief asks for ${want[0]*R}x${want[1]*R}${R>1?` at res ${R}`:''} (drawn anyway)`);
      if(ANT_KEYS.includes(key)){
        const e=(Array.isArray(def.e)?def.e:[]).slice(0,4).map((f,i)=>mk(f,w,h,`${key}.e frame ${i+1}`)).filter(Boolean);
        if(!e.length){errs.push(`sprites.${key}: needs an "e" list with at least one frame`);continue}
        const se=(Array.isArray(def.se)?def.se:[]).slice(0,4).map((f,i)=>mk(f,w,h,`${key}.se frame ${i+1}`)).filter(Boolean);
        if(!se.length)errs.push(`sprites.${key}: no "se" frames, so diagonals reuse "e"`);
        const dirs=[];for(let d=0;d<8;d++)dirs[d]=(d%2&&se.length?se:e).map(f=>rot(f,d>>1));
        spr[key]={w,h,dirs};
        /* optional resting pose: "idle" (east) and "idle_se", 1-2 frames each; the renderer uses it when an ant stands still */
        const ie=(Array.isArray(def.idle)?def.idle:[]).slice(0,2).map((f,i)=>mk(f,w,h,`${key}.idle frame ${i+1}`)).filter(Boolean);
        if(ie.length){const is=(Array.isArray(def.idle_se)?def.idle_se:[]).slice(0,2).map((f,i)=>mk(f,w,h,`${key}.idle_se frame ${i+1}`)).filter(Boolean);
          const idl=[];for(let d=0;d<8;d++)idl[d]=(d%2&&is.length?is:ie).map(f=>rot(f,d>>1));spr[key].idle=idl}
      }else{
        const fr=(Array.isArray(def.frames)?def.frames:[]).slice(0,4).map((f,i)=>mk(f,w,h,`${key} frame ${i+1}`)).filter(Boolean);
        if(fr.length)spr[key]={w,h,frames:fr};else errs.push(`sprites.${key}: needs a "frames" list`);
      }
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
    /* rival species: tint the player's sprites cooler and darker unless the pack supplies its own */
    const tint=(f,c)=>{const d=document.createElement('canvas');d.width=f.width;d.height=f.height;const x=d.getContext('2d');x.drawImage(f,0,0);x.globalCompositeOperation='source-atop';x.fillStyle=c;x.fillRect(0,0,d.width,d.height);return d};
    for(const [rk,bk] of [['rival_worker','worker'],['rival_soldier','soldier']])if(!spr[rk]&&spr[bk])spr[rk]={w:spr[bk].w,h:spr[bk].h,dirs:spr[bk].dirs.map(fs=>fs.map(f=>tint(f,'rgba(24,40,96,.5)'))),gen:true};
    for(const [sk,c] of [['leafcutter_worker','rgba(122,34,14,.42)'],['fire_worker','rgba(206,72,26,.5)'],['honeypot_worker','rgba(214,142,36,.48)']])if(!spr[sk]&&spr.worker)spr[sk]={w:spr.worker.w,h:spr.worker.h,dirs:spr.worker.dirs.map(fs=>fs.map(f=>tint(f,c))),gen:true};
    if(spr.entrance&&!spr.rival_entrance)spr._rival_entrance={w:spr.entrance.w,h:spr.entrance.h,frames:spr.entrance.frames.map(f=>tint(f,'rgba(34,40,80,.45)')),gen:true};
    /* dark ants vanish against dark tunnels, so every directional sprite also gets a 1-pixel pale soil rim (used underground)
       and a soft silhouette (a drop shadow on the surface). Both are built once here, so drawing costs nothing extra to compute. */
    const halo=(f,col,pad,grow)=>{const d=document.createElement('canvas');d.width=f.width+pad*2;d.height=f.height+pad*2;const x=d.getContext('2d');
      if(grow)for(let r=1;r<=pad;r++)for(const [ox,oy] of [[-r,0],[r,0],[0,-r],[0,r]])x.drawImage(f,pad+ox,pad+oy);else x.drawImage(f,pad,pad);
      x.globalCompositeOperation='source-in';x.fillStyle=col;x.fillRect(0,0,d.width,d.height);
      if(grow){x.globalCompositeOperation='source-over';x.drawImage(f,pad,pad)}return d};
    for(const k of ANT_KEYS)if(spr[k]){const s=spr[k],rimOf=L=>L.map(fs=>fs.map(f=>halo(f,'rgba(214,176,128,.62)',R,true))),shOf=L=>L.map(fs=>fs.map(f=>halo(f,'rgba(10,6,2,.32)',0,false)));
      s.rim=rimOf(s.dirs);s.shadow=shOf(s.dirs);if(s.idle){s.idle_rim=rimOf(s.idle);s.idle_shadow=shOf(s.idle)}}
    this.spr=spr;return errs;
  },
  get wk(){if(this._wkS!==this.species||this._wkP!==this.spr){this._wkS=this.species;this._wkP=this.spr;this._wk=this.species==='harvester'||!this.spr[this.species+'_worker']?'worker':this.species+'_worker'}return this._wk},
  /* art pixels snap to whole screen pixels once they are big enough, so sprites stop shimmering as they move.
     res: art pixels per third of a cell (1 = the v2 brief's 3x3 per cell; a "res":2 pack draws 6x6 per cell at the same size) */
  res:1,
  px(s,scale){const k=s/(3*this.res)*scale;return k>=1.5?Math.round(k):k},
  draw(c,key,x,y,s,scale=1,frame=0,dir=-1,variant){
    const sp=this.spr[key];if(!sp)return false;
    /* items with several frames idle-animate at ~2 fps, each spot offset so a heap doesn't pulse in unison */
    if(dir<0&&!frame&&sp.frames.length>1)frame=(this.t*2+Math.abs((x*7.3+y*13.1)|0)%7)|0;   // abs: off-screen left/top gave a negative frame and threw
    const L=dir>=0?(variant&&sp[variant]?sp[variant]:sp.dirs)[dir]:sp.frames,im=L[frame%L.length],k=this.px(s,scale),dw=Math.max(1,Math.round(im.width*k)),dh=Math.max(1,Math.round(im.height*k));
    c.drawImage(im,Math.round(x-dw/2),Math.round(y-dh/2),dw,dh);return true;
  },
  ant(c,a,x,y,s){
    if(a.fz)s*=1+a.fz*.35;   // alates grow as they climb away
    const d=this.dir8(a.ang),al=a.role==='alate',q=a.role==='queen'||al,maj=a.caste==='major';
    const wk=this.wk,key=al?'alate':a.rival?(maj?'rival_soldier':'rival_worker'):q?this.casteKey('queen'):maj?this.casteKey('soldier'):(a.age<45&&this.spr.callow?'callow':wk),sp=this.spr[key];
    if(sp){
      const idle=sp.idle&&(a.L==='U'?!a.mv:a.held>0||a.snip>0||a.tend>0);   // v1.3: optional standing pose when the ant isn't moving
      const fr=idle?((this.t*1.2+a.id*.37)|0):a.mv||a.L==='S'?((this.t*8+a.id*.37)|0):0,vb=idle?'idle':undefined;
      if(a.L==='U'){s*=.72;this.draw(c,key,x,y,s,1,fr,d,idle?'idle_rim':'rim')} // tunnels are 1 cell wide, so packed sprites draw a little smaller underground
      else{const o=Math.max(1,this.px(s,1));this.draw(c,key,x+o,y+o,s,1,fr,d,idle?'idle_shadow':'shadow');
        if(this.nightRim>.05){c.globalAlpha=this.nightRim;this.draw(c,key,x,y,s,1,fr,d,idle?'idle_rim':'rim');c.globalAlpha=1}
        this.draw(c,key,x,y,s,1,fr,d,vb)}
      if(a.carry){const o=Math.max(sp.w,sp.h)/6+.35;this.carried(c,a,x+DX8[d]*s*o,y+DY8[d]*s*o,s)}
      return;
    }
    if(this.blit(c,'ants',a.role+(a.carry?'_carry':'')+'_'+d,x,y,s))return;
    const p=this.pal,dx=DX8[d],dy=DY8[d],b=s*(al?.75:q?.95:maj?.62:.5),g=q?1.55:1.1;
    c.fillStyle=a.rival?(maj?p.rivalMajor:p.rival):q?p.queen:maj?p.major:a.age<45?p.callow:this.species==='leafcutter'?p.leafAnt:this.species==='fire'?p.fireAnt:this.species==='honeypot'?p.honeypotAnt:p.ant;
    this.sq(c,x-dx*b*g,y-dy*b*g,b*(q?1.75:1.15));
    this.sq(c,x,y,b*.8);
    this.sq(c,x+dx*b*.95,y+dy*b*.95,b*(maj?1.2:.85));
    if(q){c.fillStyle=p.queenHi;this.sq(c,x-dx*b*g,y-dy*b*g,b*.55)}
    if(al){c.fillStyle=p.wing;this.sq(c,x-dx*b*.4-dy*b*1.1,y-dy*b*.4+dx*b*1.1,b*1.1);this.sq(c,x-dx*b*.4+dy*b*1.1,y-dy*b*.4-dx*b*1.1,b*1.1)}
    if(a.carry)this.carried(c,a,x+dx*b*1.9,y+dy*b*1.9,s);
  },
  carried(c,a,x,y,s){const key=a.carry===1?(a.ck||(a.cq>1?'berry':'seed')):a.carry===2?'dirt':a.carry===3?(['egg','larva','pupa'][a.cstage??(a.item?a.item.stage:0)]||'egg'):'corpse';if(this.draw(c,key,x,y,s,.8))return;c.fillStyle=this.pal[key];this.sq(c,x,y,s*.48)},
  brood(c,it,x,y,s){const key=['egg','larva','pupa'][it.stage];if(this.draw(c,key,x,y,s))return;c.fillStyle=this.pal[key];const z=s*[.45,.7,.78][it.stage];c.fillRect(Math.round(x-z/2),Math.round(y-z*.6),Math.round(z),Math.round(z*1.25))},
  food(c,q,x,y,s){const key=QKEY[q]||'seed';if(this.draw(c,key,x,y,s))return;c.fillStyle=this.pal[key];this.sq(c,x,y,s*(q===3?1.1:q===2||q===5?.95:q===4?.8:.62))},
  worm(c,w,x,y,s){const d=this.dir8(w.ang);if(this.draw(c,'worm',x,y,s,1,(this.t*3+w.id)|0,d))return;c.fillStyle=this.pal.worm;const dx=DX8[d],dy=DY8[d];for(let j=-2;j<=2;j++)this.sq(c,x+dx*s*j*.55,y+dy*s*j*.55+Math.sin(this.t*4+j)*s*.12,s*.6)},
  root(c,x,y,s){if(this.draw(c,'root',x,y,s))return;c.fillStyle=this.pal.root;this.sq(c,x,y,s*.45)},
  aphid(c,x,y,s){if(this.draw(c,'aphid',x,y,s))return;c.fillStyle=this.pal.aphid;c.fillRect(Math.round(x-s*.55),Math.round(y-s*.35),Math.round(s*1.1),Math.round(s*.7));c.fillStyle=this.pal.aphidHi;this.sq(c,x-s*.2,y-s*.1,s*.3)},
  beetle(c,b,x,y,s){
    const d=this.dir8(b.ang);if(this.draw(c,'beetle',x,y,s,1,(this.t*6+b.id)|0,d))return;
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
    if(this.spr.spider){const of=Math.max(1,this.px(s,1));this.draw(c,'spider',x+of,y+of,s,1,fr,d,'shadow');if(this.nightRim>.05){c.globalAlpha=this.nightRim;this.draw(c,'spider',x,y,s,1,fr,d,'rim');c.globalAlpha=1}this.draw(c,'spider',x,y,s,1,fr,d);return}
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
  /* the entrance crater's outer 1-2 art pixels blend toward this biome's mound and ground colour; built once per pack and biome */
  crater(key){
    const sp=this.spr[key];if(!sp||!sp.frames)return key;
    if(this._crT!==this.tiles||this._crS!==this.spr){this._crT=this.tiles;this._crS=this.spr;delete this.spr._crater_entrance;delete this.spr._crater_entrance_plugged}
    const ck='_crater_'+key;if(this.spr[ck])return ck;
    const T=this.tiles,g=T.mound,L=T.litter[0],tc=[mix(g[0],L[0],.35),mix(g[1],L[1],.35),mix(g[2],L[2],.35)],R=Math.max(1,this.res);
    try{
      this.spr[ck]={w:sp.w,h:sp.h,gen:true,frames:sp.frames.map(f=>{
        const d=document.createElement('canvas');d.width=f.width;d.height=f.height;const x=d.getContext('2d');x.drawImage(f,0,0);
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
let fireGlow=null;
function glowCanvas(){   // a soft warm halo, built once and drawn additively under each firefly
  if(fireGlow)return fireGlow;fireGlow=document.createElement('canvas');fireGlow.width=fireGlow.height=32;
  const x=fireGlow.getContext('2d'),g=x.createRadialGradient(16,16,0,16,16,16);
  g.addColorStop(0,'rgba(255,238,140,.9)');g.addColorStop(.3,'rgba(214,240,96,.38)');g.addColorStop(1,'rgba(160,220,60,0)');x.fillStyle=g;x.fillRect(0,0,32,32);return fireGlow;
}
Object.assign(SpriteManager,{
  /* one fixed frame of an item sprite (draw() would idle-cycle frame 0) */
  frame(c,key,x,y,s,scale,fr){const sp=this.spr[key];if(!sp||!sp.frames)return false;const im=sp.frames[((fr|0)%sp.frames.length+sp.frames.length)%sp.frames.length],k=this.px(s,scale),dw=Math.max(1,Math.round(im.width*k)),dh=Math.max(1,Math.round(im.height*k));
    c.drawImage(im,Math.round(x-dw/2),Math.round(y-dh/2),dw,dh);return true},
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
