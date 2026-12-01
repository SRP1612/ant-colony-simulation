/* Frame rendering: the surface and underground views, heaps, labels, the inspector ring.
   v1.7: split view (both views at once, each clipped to its pane), the living horizon over the cross-section (sun, moon
   and stars, side-on silhouettes of the props along the section line, swaying grass, rain splashes), and the new things
   underground: hanging honeypot repletes, granary sprouts, warm chamber glow, digging crumbs and ripples round waders. */
import {fmtDeg} from '../util/units.js';
import {CMI,G,S} from '../config.js';
import {cams,checkSplit,clampCam,dpr,k,ox,oy,P,Q,setCam,updateFit,viewBounds} from './camera.js';
import {beaconPass,fireflyPass,groundPass,rainPass,skyPass,viewRect} from './overlays.js';
import {foodList,lay,rootList,skyState,syncLayers,waterAt} from './layers.js';
import {drawGlow,radialGlow,SpriteManager} from './sprites.js';
import {capOf,midCap} from '../sim/fields.js';
import {drawProps,propRing} from './props.js';
import {drawUG,ugRing} from './underground.js';
import {BIO,sim} from '../sim/state.js';
import {digProg,temps} from '../bridge.js';
import {ctx,cv} from '../ui/dom.js';
import {insp,inspFollow} from '../ui/inspector.js';
import {clamp,jit,mix,PI,TAU} from '../util/math.js';
import {page} from '../view.js';
/* ===================== rendering ===================== */
/* v1.4: the map is drawn from persistent layers (layers.js), and sprites only where the camera can see them */
let vx0=0,vy0=0,vx1=0,vy1=0;   // the visible world rectangle, with a margin for sprite size
function viewWorld(v){const m=3,b=viewBounds(v);vx0=-ox/k-m;vy0=(b.y0-oy)/k-m;vx1=(cv.width-ox)/k+m;vy1=(b.y0+b.h-oy)/k+m}
const vis=(x,y)=>x>=vx0&&x<=vx1&&y>=vy0&&y<=vy1;
/* v1.8: whole-view tints fill only the part of the map that is on screen (the surface's own pane in split view) */
function tintView(c,col){const [x0,y0,w,h]=viewRect();if(w&&h){c.fillStyle=col;c.fillRect(x0,y0,w,h)}}
function drawSurface(c){
  setCam('S');viewWorld('S');
  c.drawImage(lay.S.c,ox,oy,sim.W*k,sim.H*k);
  const wet=sim.col.wet;
  if(wet>.01){c.save();c.globalCompositeOperation='multiply';tintView(c,`rgb(${Math.round(255*(1-.28*wet))},${Math.round(255*(1-.2*wet))},${Math.round(255*(1-.06*wet))})`);c.restore()}   // damp ground darkens
  if(S.overlay)c.drawImage(lay.oS.c,ox,oy,sim.W*k,sim.H*k);
  groundPass(c,vis);   // v1.3: puddles, antlion pits, webs
  drawProps(c);   // v1.4: logs, stones and scenery, under everything that moves
  SpriteManager.entrance(c,P(sim.ex+.5),Q(sim.ey+.5),k,sim.col.plugged);
  if(sim.rival.defeated){c.globalAlpha=.35;SpriteManager.entrance(c,P(sim.rival.x+.5),Q(sim.rival.y+.5),k,false,true);c.globalAlpha=1;for(let j=0;j<7;j++)SpriteManager.pellet(c,'dirt',P(sim.rival.x+.5+jit(j,8)*4),Q(sim.rival.y+.5+jit(j,9)*4),k)}
  else SpriteManager.entrance(c,P(sim.rival.x+.5),Q(sim.rival.y+.5),k,false,true);
  {const L=foodList.a,W=sim.W;for(let n=0;n<foodList.n;n++){const i=L[n],x=i%W,y=(i/W)|0;if(!vis(x,y)||!(sim.fAmt[i]>0))continue;SpriteManager.food(c,sim.fQ[i],P(x+.5+jit(i,1)),Q(y+.5+jit(i,2)),k)}}
  for(const ap of sim.aphids){if(!vis(ap.x,ap.y))continue;SpriteManager.aphid(c,P(ap.x),Q(ap.y),k);if(ap.hd>=2)SpriteManager.pellet(c,'honeydew',P(ap.x+.6),Q(ap.y-.5),k,.6)}
  for(const s of sim.sdec)if(vis(s.x,s.y))SpriteManager.corpse(c,P(s.x),Q(s.y),k);
  skyPass(c,'pre');   // v1.3: night / dusk / overcast light on the ground, before the creatures
  for(const b of sim.beetles)if(vis(b.x,b.y))SpriteManager.beetle(c,b,P(b.x),Q(b.y),k);
  for(const sd of sim.spiders)if(vis(sd.x,sd.y))SpriteManager.spider(c,sd,P(sd.x),Q(sd.y),k);
  for(const r of sim.rivals)if(vis(r.x,r.y))SpriteManager.ant(c,r,P(r.x),Q(r.y),k);
  for(const a of sim.ants)if(a.L==='S'&&a.st!=='fly'&&vis(a.x,a.y))SpriteManager.ant(c,a,P(a.x),Q(a.y),k);
  skyPass(c,'post');   // v1.3: lighter light pass over the creatures too, so ants stay readable at night
  if(sim.col.season==='Winter')tintView(c,'rgba(205,225,255,.16)');   // frost
  else if(sim.col.season==='Autumn')tintView(c,'rgba(210,120,40,.07)');
  if(sim.col.temp>34)tintView(c,`rgba(255,168,70,${Math.min(.16,(sim.col.temp-34)*.012).toFixed(3)})`);   // heat haze
  beaconPass(c,vis);   // v1.7: the Keeper's beacon, above the night tint so it reads in the dark
  fireflyPass(c,vis);   // v1.7: fireflies glow over the dark forest and jungle floor
  for(const a of sim.ants)if(a.st==='fly'&&vis(a.x,a.y))SpriteManager.ant(c,a,P(a.x),Q(a.y),k);   // alates fly above the night/frost tint
  rainPass(c);   // v1.3: slanted streaks and splashes
  drawRing(c,'S');
}
function drawRing(c,v){
  if(!insp||insp.dead||insp.flown||insp.home||(insp.L||'S')!==v)return;
  const rp=insp.kind==='replete';
  const r=insp.kind==='prop'?propRing(insp.p):insp.kind==='ug'?ugRing(insp.it):rp?k*1.5:k*(insp.kind==='beetle'||insp.kind==='worm'||insp.kind==='spider'||insp.kind==='pit'?3.2:insp.role==='queen'||insp.role==='alate'?2.8:2);
  c.strokeStyle='#f1c75b';c.lineWidth=Math.max(2,Math.round(1.6*dpr));c.beginPath();c.arc(P(insp.x+(rp?.5:0)),Q(insp.y+(rp?.42:0)),r,0,TAU);c.stroke();
}
function drawRain(c,top,h){
  const n=Math.round(sim.col.rain*140);if(!n)return;
  const b=viewBounds('U'),x0=Math.max(ox,0),x1=Math.min(ox+sim.W*k,cv.width),y0=Math.max(top,b.y0),y1=Math.min(top+h,b.y0+b.h);if(x1<=x0||y1<=y0)return;
  c.fillStyle='rgba(185,210,240,.55)';const w=Math.max(1,Math.round(k*.3)),l=Math.round(k*1.6);
  for(let j=0;j<n;j++)c.fillRect(Math.round(x0+Math.random()*(x1-x0)),Math.round(y0+Math.random()*(y1-y0)),w,l);   // cosmetic: Math.random, not the sim's rnd
}
/* ---- v1.7: the living horizon over the cross-section ---- */
const hsh=(i,s)=>(((Math.imul(i+1,2654435761)^Math.imul(s+3,40503))>>>0)%10007)/10007;
const rgb=(C,m,a=1)=>`rgba(${Math.min(255,C[0]*m)|0},${Math.min(255,C[1]*m)|0},${Math.min(255,C[2]*m)|0},${a})`;
/* a crisp pixel disc of radius n art pixels of size z; with sh (offset in art pixels) it is a crescent */
function disc(c,cx,cy,n,z,sh){
  const x0=Math.round(cx-(n+.5)*z),y0=Math.round(cy-(n+.5)*z),r2=n*n+n*.8;
  for(let j=-n;j<=n;j++){
    if(!sh){const w=Math.floor(Math.sqrt(Math.max(0,r2-j*j)));c.fillRect(x0+(n-w)*z,y0+(j+n)*z,(2*w+1)*z,z);continue}
    for(let i=-n;i<=n;i++)if(i*i+j*j<=r2&&(i-sh)*(i-sh)+(j+1)*(j+1)>r2*.82)c.fillRect(x0+(i+n)*z,y0+(j+n)*z,z,z);
  }
}
function celestial(c,dl){
  const th=TAU*sim.simT/240+.3,W=sim.W,z=Math.max(1,Math.round(clamp(k*.2,dpr*.75,G*k*.035))),n=4,rn=clamp(sim.col.rain*1.6,0,.85);
  for(const sun of[true,false]){
    const a=sun?th:th+PI,e=Math.sin(a);if(e<-.2)continue;
    const xw=W*(.5-.44*Math.cos(a)),yw=(G-1)-(G-2.4)*Math.max(0,e)*.95+Math.max(0,-e)*3;
    if(xw<vx0-3||xw>vx1+3)continue;
    const x=P(xw),y=Q(yw),R=(n+.5)*z;
    c.globalAlpha=1-rn;
    if(sun){const w=Math.round((1-dl)*16)/16;drawGlow(c,radialGlow('sun'+w,[[0,`rgba(255,${(236-60*w)|0},${(150-60*w)|0},.55)`],[1,'rgba(255,200,120,0)']],64),x,y,R*3.2);   // v1.8: cached glows
      c.fillStyle=dl>.6?'#fff4c2':'#ffcf7a';disc(c,x,y,n,z,0);c.fillStyle=dl>.6?'#ffe48a':'#ffad5c';disc(c,x+z,y+z,n-2,z,0)}
    else if(dl<.7){c.globalAlpha*=clamp((.7-dl)/.25,0,1);drawGlow(c,radialGlow('moon',[[0,'rgba(200,210,255,.25)'],[1,'rgba(200,210,255,0)']],64),x,y,R*2.4);
      c.fillStyle='#e8ecf6';disc(c,x,y,n,z,2)}
  }
  c.globalAlpha=1;
}
/* the props near the section line, kept as a short list (rebuilt when the props change, and every few sim seconds) */
const RIDGE={stone:1,log:1,mushrooms:1,grass_tuft:1};
let ridge=[],ridgeSrc=null,ridgeN=-1,ridgeEy=-1,ridgeT=-1e9;
function ridgeList(){
  const L=sim.props||[];
  if(L!==ridgeSrc||L.length!==ridgeN||sim.ey!==ridgeEy||Math.abs(sim.simT-ridgeT)>3){
    ridgeSrc=L;ridgeN=L.length;ridgeEy=sim.ey;ridgeT=sim.simT;ridge=[];
    for(const p of L)if(RIDGE[p.k]&&Math.abs(p.y-sim.ey)<7)ridge.push(p);
    ridge.sort((a,b)=>Math.abs(b.y-sim.ey)-Math.abs(a.y-sim.ey));   // the far ones first
  }
  return ridge;
}
function silhouettes(c,gy,dl,mh){
  const L=ridgeList();if(!L.length)return;
  const m=.42+.58*dl,t=sim.simT,winter=sim.col.season==='Winter';
  for(const p of L){
    if(p.x<vx0-4||p.x>vx1+4||Math.abs(p.x-sim.ex)<mh*1.6+1)continue;
    const d=Math.abs(p.y-sim.ey)/7,s=k*(1-.35*d),x=P(p.x),y=gy,mm=m*(1-.18*d);
    switch(p.k){
      case 'stone':c.fillStyle=rgb([122,120,114],mm);c.beginPath();c.ellipse(x,y,s*1.2,s*.78,0,PI,TAU);c.fill();
        c.fillStyle=rgb([168,166,158],mm);c.beginPath();c.ellipse(x-s*.35,y-s*.42,s*.4,s*.18,0,0,TAU);c.fill();
        if(p.f===2){c.fillStyle=rgb([92,124,60],mm);c.fillRect(Math.round(x),Math.round(y-s*.72),Math.max(1,Math.round(s*.5)),Math.max(1,Math.round(s*.16)))}break;
      case 'log':{const L2=s*(p.r&1?1.1:2.6),h=s*1.05;c.fillStyle=rgb(p.f===3?[118,104,92]:[96,66,42],mm);c.fillRect(Math.round(x-L2),Math.round(y-h),Math.round(L2*2),Math.round(h));
        c.fillStyle=rgb([196,164,118],mm);c.beginPath();c.ellipse(x+L2,y-h/2,h*.32,h/2,0,0,TAU);c.fill();
        if(p.f!==3){c.fillStyle=rgb([88,132,52],mm);c.fillRect(Math.round(x-L2),Math.round(y-h-Math.max(1,s*.14)),Math.round(L2*1.6),Math.max(1,Math.round(s*.2)))}break}
      case 'mushrooms':if(winter)break;for(let j=0;j<2+((p.f|0)&1);j++){const px=x+(j-.8)*s*.42,hh=s*(.38+.14*(j&1)),ww=Math.max(1,Math.round(s*.13));
        c.fillStyle=rgb([238,226,200],mm);c.fillRect(Math.round(px-ww/2),Math.round(y-hh),ww,Math.round(hh));
        c.fillStyle=rgb(p.f===2?[176,84,56]:[196,150,96],mm);c.beginPath();c.ellipse(px,y-hh,s*.27,s*.2,0,PI,TAU);c.fill()}break;
      case 'grass_tuft':{c.strokeStyle=rgb(p.f>=2?[170,156,96]:[78,134,54],mm);c.lineWidth=Math.max(1,Math.round(s*.1));c.beginPath();
        const sw=Math.sin(t*2.2+p.x)*s*.22;
        for(let j=-2;j<=2;j++){const bx=x+j*s*.12,tx=x+j*s*.3+sw*(1+Math.abs(j)*.25),ty=y-s*(1.05-Math.abs(j)*.18);c.moveTo(bx,y);c.quadraticCurveTo(bx+j*s*.05,y-s*.5,tx,ty)}
        c.stroke();break}
    }
  }
}
function horizon(c,b){
  const top=Math.max(b.y0,oy),bot=Math.min(Q(G),b.y0+b.h);if(bot<=top)return;   // the sky band is off screen
  const {dl,mh}=skyState(),col=sim.col,W=sim.W,t=sim.simT,gy=Q(G-1)+Math.max(1,Math.round(k*.3));
  c.save();c.beginPath();c.rect(0,top,cv.width,bot-top);c.clip();
  /* stars on clear nights, twinkling */
  const night=clamp((.58-col.light)/.12,0,1)*(1-clamp(col.rain/.12,0,1));
  if(night>.02){const n=Math.min(96,Math.round(W/3)+8),z=Math.max(1,Math.round(k*.14));c.fillStyle='#f0eeff';
    for(let i=0;i<n;i++){const sx=hsh(i,21)*W;if(sx<vx0||sx>vx1)continue;const sy=.25+hsh(i,22)*(G-2.4);
      const tw=.5+.5*Math.sin(t*(1.8+hsh(i,24))+i*1.7);c.globalAlpha=night*(.25+.75*tw)*(.4+.6*hsh(i,23));
      const big=hsh(i,25)>.86&&k>=4;c.fillRect(Math.round(P(sx)),Math.round(Q(sy)),z,z);if(big){c.fillRect(Math.round(P(sx))-z,Math.round(Q(sy)),z*3,z);c.fillRect(Math.round(P(sx)),Math.round(Q(sy))-z,z,z*3)}}
    c.globalAlpha=1}
  celestial(c,dl);
  c.drawImage(lay.skyFg.c,ox,oy,W*k,G*k);   // the mound and grass line in front of the sky
  silhouettes(c,gy,dl,mh);
  /* a fringe of grass blades over the mossy cells of the section line */
  if(k>=3&&sim.tA){const mo=BIO().moss,row=sim.ey*W,g=SpriteManager.tiles.grass,x0=Math.max(0,Math.floor(vx0)),x1=Math.min(W-1,Math.ceil(vx1)),R=mh*2+1.5,yb=Q(G-1)+1;
    c.strokeStyle=rgb(g,.75+.55*dl);c.lineWidth=Math.max(1,Math.round(k*.09));c.beginPath();
    for(let x=x0;x<=x1;x++){if(!(sim.tA[row+x]>mo)||Math.abs(x-sim.ex)<R)continue;const sw=Math.sin(t*2.2+x)*k*.12;
      for(const o of[.28,.72]){const bx=P(x+o);c.moveTo(bx,yb);c.lineTo(bx+sw,yb-k*(.42+jit(x,o>.5?31:32)))}}
    c.stroke()}
  /* raindrops splashing on the mound and the grass */
  if(col.rain>.05){const m=Math.round(col.rain*Math.min(W,vx1-vx0)*.3),l=Math.max(1,k*.28);c.strokeStyle=`rgba(214,228,246,${(.3+.35*col.rain).toFixed(2)})`;c.lineWidth=Math.max(1,Math.round(dpr*.75));c.beginPath();
    for(let j=0;j<m;j++){const xw=vx0+Math.random()*(vx1-vx0),dx=Math.abs(Math.round(xw)-sim.ex),hh=mh*(1-(dx/(mh*2+1.5))**2),yw=dx>0&&hh>1?G-hh:G-1,x=P(xw),y=Q(yw)+1;
      c.moveTo(x-l,y-l*.8);c.lineTo(x,y);c.lineTo(x+l,y-l*.8)}   // cosmetic: Math.random
    c.stroke()}
  c.restore();
}
/* soft warm light round the brood nursery and the chambers hung with repletes */
let repC=new Float32Array(8);
function glow(c,x,y,R,a){c.globalAlpha=a;drawGlow(c,radialGlow('chamber',[[0,'rgb(255,190,95)'],[1,'rgba(255,190,95,0)']]),x,y,R);c.globalAlpha=1}   // v1.8: a cached glow, not a gradient per frame
function chamberGlow(c){
  const t=sim.simT,CH=sim.CH,near=ch=>ch&&ch.cells.length&&ch.cx>=vx0-12&&ch.cx<=vx1+12&&ch.cy>=vy0-8&&ch.cy<=vy1+8;
  const pc=CH[sim.col.pref];if(near(pc))glow(c,P(pc.cx+.5),Q(pc.cy+.5),k*(Math.max(pc.rx||3,pc.ry||2)+2.2),.085+.025*Math.sin(t*.9));
  const R=sim.repletes;if(!R||!R.length)return;
  if(repC.length<CH.length)repC=new Float32Array(CH.length*2);repC.fill(0,0,CH.length);
  for(const r of R)if(r.ch>=0&&r.ch<CH.length)repC[r.ch]+=1;
  for(let j=0;j<CH.length;j++)if(repC[j]&&j!==sim.col.pref&&near(CH[j])){const ch=CH[j];glow(c,P(ch.cx+.5),Q(ch.cy+.2),k*(Math.max(ch.rx||3,ch.ry||2)+1.6),Math.min(.12,.06+repC[j]*.008))}
}
/* fill order for stored items: centre of the floor first, so piles grow into heaps */
function heap(ch){
  if(ch._n!==ch.cells.length){let maxY=0;for(const i of ch.cells)maxY=Math.max(maxY,(i/sim.W)|0);
    ch._s=ch.cells.map(i=>[(maxY-((i/sim.W)|0))+Math.abs(i%sim.W+.5-ch.cx)*.45+jit(i,3)*.8,i]).sort((a,b)=>a[0]-b[0]).map(p=>p[1]);ch._n=ch.cells.length}
  return ch._s;
}
function drawUnder(c){
  setCam('U');viewWorld('U');
  const heat=S.overlay?temps():null,b=viewBounds('U'),t=sim.simT;
  c.drawImage(lay.U.c,ox,oy,sim.W*k,sim.H*k);
  c.drawImage(lay.sky.c,ox,oy,sim.W*k,G*k);
  horizon(c,b);   // v1.7: sun, moon, stars, the ground's profile
  drawUG(c);   // v1.5: buried stones, clay, roots, grubs and fossils the tunnels have reached, behind everything that moves
  c.drawImage(lay.oU.c,ox,oy,sim.W*k,sim.H*k);
  chamberGlow(c);
  if(sim.digT>=0&&sim.soil[sim.digT]){const tt=.25+(digProg()||0)*.4,x=sim.digT%sim.W,y=(sim.digT/sim.W)|0;c.fillStyle=`rgba(230,200,150,${tt.toFixed(3)})`;c.fillRect(Math.round(P(x)),Math.round(Q(y)),Math.round(P(x+1))-Math.round(P(x)),Math.round(Q(y+1))-Math.round(Q(y)));   // the cell being dug
    if(vis(x,y)){const st=SpriteManager.tiles.strata[sim.soil[sim.digT]]||[176,134,88],z=Math.max(1,Math.round(k*.16));c.fillStyle=rgb(st,1.12);   // v1.7: crumbs falling from the face
      for(let j=0;j<4;j++){const ph=(t*1.4+j*.27)%1;c.globalAlpha=1-ph;c.fillRect(Math.round(P(x+.5+jit(sim.digT,j+11)*1.6)),Math.round(Q(y+.6+ph*1.3)),z,z)}c.globalAlpha=1}}
  for(const sp of sim.spots){   // warm / cool spots glow through the soil
    if(sp.x<vx0-7||sp.x>vx1+7||sp.y<vy0-7||sp.y>vy1+7)continue;
    c.globalAlpha=Math.min(1,sp.t/10)*.6;drawGlow(c,sp.k>0?radialGlow('warm',[[0,'rgb(255,140,40)'],[1,'rgba(0,0,0,0)']]):radialGlow('cool',[[0,'rgb(160,100,240)'],[1,'rgba(0,0,0,0)']]),P(sp.x),Q(sp.y),k*7);c.globalAlpha=1;
  }
  {const L=rootList.a,W=sim.W;for(let n=0;n<rootList.n;n++){const i=L[n],x=i%W,y=(i/W)|0;if(vis(x,y))SpriteManager.root(c,P(x+.5),Q(y+.5),k)}}
  const lc=sim.col.species==='leafcutter',gf=Math.min(1,(sim.col.food+sim.col.leaf)/Math.max(1,capOf('granary')*5)),mf=Math.min(1,sim.col.midden/Math.max(1,midCap()));
  const W=sim.W;   // v1.8: stored items, fungus and cracks off screen are skipped
  for(const ch of sim.CH){   // every granary and midden fills to the same level, as heaps
    if(ch.role!=='granary'&&ch.role!=='midden'||!ch.cells.length)continue;
    const hp=heap(ch),gr=ch.role==='granary',n=Math.round((gr?(lc?Math.max(.12,gf):gf):mf)*hp.length),kind=gr?(lc?'fungus_garden':'seed'):'waste';
    if(gr&&lc){c.globalAlpha=.4+.6*sim.col.garden;for(let j=0;j<n;j+=2){const i=hp[j],x=i%W,y=(i/W)|0;if(vis(x,y))SpriteManager.pellet(c,kind,P(x+.5+jit(i,1)),Q(y+.4+jit(i,2)*.4),k)}c.globalAlpha=1;
      const nl=Math.min(n,Math.round(sim.col.leaf/2));for(let j=1;j<nl;j+=3){const i=hp[j],x=i%W,y=(i/W)|0;if(vis(x,y))SpriteManager.food(c,4,P(x+.5+jit(i,3)),Q(y+.3),k)}}
    else for(let j=0;j<n;j++){const i=hp[j],x=i%W,y=(i/W)|0;if(vis(x,y))SpriteManager.pellet(c,kind,P(x+.5+jit(i,1)),Q(y+.5+jit(i,2)*.6),k)}
  }
  for(const sp of sim.sprouts||[])if(vis(sp.x,sp.y))SpriteManager.sprout(c,P(sp.x+.5+jit(sp.y*sim.W+sp.x,6)),Q(sp.y+.45),k);   // v1.7: damp seeds sprouting in the granary
  c.lineWidth=Math.max(1,Math.round(k*.16));
  for(const ch of sim.CH){if(!(ch.stress>.3)||!ch.cells.length)continue;   // cracks spread across a ceiling that is about to give
    c.strokeStyle=`rgba(22,12,6,${Math.min(.95,ch.stress).toFixed(2)})`;c.beginPath();
    for(const i of ch.cells){if(sim.soil[i-sim.W]===0)continue;const x=i%sim.W,y=(i/sim.W)|0;if(!vis(x,y))continue;const j=jit(i,7);c.moveTo(P(x+.1),Q(y+.05));c.lineTo(P(x+.5+j),Q(y+.25+ch.stress*.35));c.lineTo(P(x+.9),Q(y+.1))}
    c.stroke();
    if(ch.stress>.6&&(sim.simT*3|0)%2){c.fillStyle='rgba(176,134,88,.9)';const i=ch.cells[(sim.simT*7|0)%ch.cells.length];c.fillRect(Math.round(P(i%sim.W+.5)),Math.round(Q(((i/sim.W)|0)+.2+(sim.simT*2)%1)),Math.max(1,Math.round(k*.3)),Math.max(1,Math.round(k*.3)))}
  }
  const md=heap(sim.CH[CMI]);
  if(sim.col.disease>.08&&md.length){const nf=Math.round(sim.col.disease*md.length);for(let j=0;j<nf;j++){const i=md[(j*7)%md.length],x=i%W,y=(i/W)|0;if(vis(x,y))SpriteManager.pellet(c,'fungus',P(x+.25),Q(y+.3),k,.6)}}
  for(const bb of sim.brood)if(!bb.carried&&vis(bb.x,bb.y)){const i=bb.y*sim.W+bb.x;SpriteManager.brood(c,bb,P(bb.x+.5+jit(i,4)),Q(bb.y+.5+jit(i,5)*.5),k)}
  for(const o of sim.corpses)if(vis(o.x,o.y))SpriteManager.corpse(c,P(o.x+.5),Q(o.y+.5),k);
  for(const u of sim.uFood){if(!vis(u.x,u.y))continue;if(u.k==='meat')SpriteManager.food(c,3,P(u.x+.5),Q(u.y+.5),k);else SpriteManager.pellet(c,'honeydew',P(u.x+.5),Q(u.y+.55),k,.8)}
  for(const w of sim.worms){if(!vis(w.x,w.y))continue;c.globalAlpha=w.exposed?1:.5;SpriteManager.worm(c,w,P(w.x),Q(w.y),k);c.globalAlpha=1}
  for(const r of sim.repletes||[])if(vis(r.x,r.y))SpriteManager.replete(c,r,P(r.x+.5),Q(r.y+.42),k);   // v1.7: honeypot repletes hang from the roof
  for(const a of sim.ants)if(a.L==='U'&&vis(a.x,a.y))SpriteManager.ant(c,a,P(a.x),Q(a.y),k);
  if(k>=5){const W=sim.W;let any=false;c.strokeStyle='rgba(206,228,250,.38)';c.lineWidth=Math.max(1,Math.round(dpr*.75));c.beginPath();   // v1.7: ripples round ants wading through flooded tunnels
    for(const a of sim.ants){if(a.L!=='U'||!vis(a.x,a.y)||waterAt((a.y|0)*W+(a.x|0))<70)continue;const ph=(t*1.2+a.id*.37)%1,R=k*(.35+.45*ph),x=P(a.x),y=Q(a.y)+k*.15;c.moveTo(x+R,y);c.ellipse(x,y,R,R*.4,0,0,TAU);any=true}
    if(any)c.stroke()}
  c.fillStyle='#ff4a3a';for(const a of sim.ants)if(a.L==='U'&&a.trapT>0&&vis(a.x,a.y)&&(sim.simT*4|0)%2)c.fillRect(Math.round(P(a.x)-k*.2),Math.round(Q(a.y)-k*1.6),Math.max(2,Math.round(k*.4)),Math.max(3,Math.round(k*.8)));
  c.font=`500 ${Math.round(13*dpr)}px "Pixelify Sans",system-ui,sans-serif`;c.textAlign='center';c.textBaseline='bottom';c.lineWidth=Math.round(3*dpr);c.lineJoin='round';c.strokeStyle='rgba(27,18,12,.85)';
  const placed=[],fs=Math.round(13*dpr);   // labels never overlap: try above the chamber, then below, else skip
  sim.CH.forEach((ch,j)=>{
    if(!ch.name||ch.cells.length<4)return;
    const isP=j===sim.col.pref,tx=ch.name+(isP?' (brood)':'')+(ch.locked?' · held':'')+(heat?` · ${fmtDeg(heat[j])}`:''),w=c.measureText(tx).width,lx=P(ch.cx+.5);
    for(const ly of [Q(ch.cy-ch.ry-.2),Q(ch.cy+ch.ry+1.4)+fs]){
      const r={x0:lx-w/2-4,x1:lx+w/2+4,y0:ly-fs-2,y1:ly+2};
      if(placed.some(q=>r.x0<q.x1&&r.x1>q.x0&&r.y0<q.y1&&r.y1>q.y0))continue;
      placed.push(r);c.fillStyle=isP?'#f1c75b':'rgba(244,233,216,.85)';c.strokeText(tx,lx,ly);c.fillText(tx,lx,ly);break;
    }
  });
  drawRain(c,oy,(G-1)*k);
  drawRing(c,'U');
}
/* v1.7 split view: the walnut-and-brass strip between the panes */
function divider(c,bS,bU){
  const y0=bS.y0+bS.h,h=bU.y0-y0;if(h<=0)return;const l=Math.max(1,Math.round(dpr*.5));
  c.fillStyle='#3a281a';c.fillRect(0,y0,cv.width,h);
  c.fillStyle='#5b4230';c.fillRect(0,y0,cv.width,l);
  c.fillStyle='rgba(241,199,91,.35)';c.fillRect(0,y0+h-l,cv.width,l);
}
function pane(b,draw){ctx.save();ctx.beginPath();ctx.rect(0,b.y0,cv.width,b.h);ctx.clip();draw(ctx);ctx.restore()}
export function render(now){
  SpriteManager.t=sim.simT;checkSplit();
  ctx.imageSmoothingEnabled=false;ctx.fillStyle='#1b120c';ctx.fillRect(0,0,cv.width,cv.height);
  if(page.camAnim&&(page.view==='U'||page.split)){const cm=cams.U;cm.z+=(page.camAnim.z-cm.z)*.15;cm.px+=(page.camAnim.px-cm.px)*.15;cm.py+=(page.camAnim.py-cm.py)*.15;clampCam(cm,'U');updateFit();if(Math.abs(page.camAnim.px-cm.px)+Math.abs(page.camAnim.py-cm.py)+Math.abs(page.camAnim.z-cm.z)<.05)page.camAnim=null}
  const iv=insp&&(insp.L||'S');
  if(insp&&inspFollow&&!insp.dead&&!insp.flown&&(iv===page.view||page.split&&cams[iv])){const cm=cams[iv];if(cm.z<2.4)cm.z+=(2.5-cm.z)*.08;   /* following zooms in; at fit view there was nothing to follow */
    cm.px+=(insp.x-cm.px)*.15;cm.py+=(insp.y-cm.py)*.15;clampCam(cm,iv)}
  if(page.split){   // v1.7: both views at once, no flip
    page.flip=null;
    syncLayers('S',now);syncLayers('U',now);
    const bS=viewBounds('S'),bU=viewBounds('U');
    pane(bS,drawSurface);pane(bU,drawUnder);divider(ctx,bS,bU);
    return;
  }
  let v=page.view,sy=1;
  if(page.flip){const t=clamp((now-page.flip.t0)/420,0,1);sy=Math.abs(Math.cos(PI*t));v=t<.5?page.flip.from:page.flip.to;if(t>=1)page.flip=null}
  syncLayers(v,now);
  ctx.save();
  if(sy<1){ctx.translate(0,cv.height/2);ctx.scale(1,Math.max(.02,sy));ctx.translate(0,-cv.height/2)}
  v==='S'?drawSurface(ctx):drawUnder(ctx);
  ctx.restore();
}
