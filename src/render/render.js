/* Frame rendering: the surface and underground views, heaps, labels, the inspector ring. */
import {fmtDeg} from '../util/units.js';
import {CMI,G,S} from '../config.js';
import {cams,clampCam,dpr,k,ox,oy,P,Q,setCam,updateFit} from './camera.js';
import {groundPass,rainPass,skyPass} from './overlays.js';
import {foodList,lay,rootList,syncLayers} from './layers.js';
import {SpriteManager} from './sprites.js';
import {capOf,midCap} from '../sim/fields.js';
import {drawProps,propRing} from './props.js';
import {drawUG,ugRing} from './underground.js';
import {sim} from '../sim/state.js';
import {digProg,temps} from '../bridge.js';
import {ctx,cv} from '../ui/dom.js';
import {insp,inspFollow} from '../ui/inspector.js';
import {clamp,jit,mix,PI,TAU} from '../util/math.js';
import {page} from '../view.js';
/* ===================== rendering ===================== */
/* v1.4: the map is drawn from persistent layers (layers.js), and sprites only where the camera can see them */
let vx0=0,vy0=0,vx1=0,vy1=0;   // the visible world rectangle, with a margin for sprite size
function viewWorld(){const m=3;vx0=-ox/k-m;vy0=-oy/k-m;vx1=(cv.width-ox)/k+m;vy1=(cv.height-oy)/k+m}
const vis=(x,y)=>x>=vx0&&x<=vx1&&y>=vy0&&y<=vy1;
function drawSurface(c){
  setCam('S');viewWorld();
  c.drawImage(lay.S.c,ox,oy,sim.W*k,sim.H*k);
  const wet=sim.col.wet;
  if(wet>.01){c.save();c.globalCompositeOperation='multiply';c.fillStyle=`rgb(${Math.round(255*(1-.28*wet))},${Math.round(255*(1-.2*wet))},${Math.round(255*(1-.06*wet))})`;c.fillRect(ox,oy,sim.W*k,sim.H*k);c.restore()}   // damp ground darkens
  if(S.overlay)c.drawImage(lay.oS.c,ox,oy,sim.W*k,sim.H*k);
  groundPass(c);   // v1.3: puddles, antlion pits, webs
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
  if(sim.col.season==='Winter'){c.fillStyle='rgba(205,225,255,.16)';c.fillRect(ox,oy,sim.W*k,sim.H*k)}   // frost
  else if(sim.col.season==='Autumn'){c.fillStyle='rgba(210,120,40,.07)';c.fillRect(ox,oy,sim.W*k,sim.H*k)}
  if(sim.col.temp>34){c.fillStyle=`rgba(255,168,70,${Math.min(.16,(sim.col.temp-34)*.012).toFixed(3)})`;c.fillRect(ox,oy,sim.W*k,sim.H*k)}   // heat haze
  for(const a of sim.ants)if(a.st==='fly'&&vis(a.x,a.y))SpriteManager.ant(c,a,P(a.x),Q(a.y),k);   // alates fly above the night/frost tint
  rainPass(c);   // v1.3: slanted streaks and splashes
  drawRing(c,'S');
}
function drawRing(c,v){
  if(!insp||insp.dead||insp.flown||insp.home||(insp.L||'S')!==v)return;
  const r=insp.kind==='prop'?propRing(insp.p):insp.kind==='ug'?ugRing(insp.it):k*(insp.kind==='beetle'||insp.kind==='worm'||insp.kind==='spider'||insp.kind==='pit'?3.2:insp.role==='queen'||insp.role==='alate'?2.8:2);
  c.strokeStyle='#f1c75b';c.lineWidth=Math.max(2,Math.round(1.6*dpr));c.beginPath();c.arc(P(insp.x),Q(insp.y),r,0,TAU);c.stroke();
}
function drawRain(c,top,h){
  const n=Math.round(sim.col.rain*140);if(!n)return;
  const x0=Math.max(ox,0),x1=Math.min(ox+sim.W*k,cv.width),y0=Math.max(top,0),y1=Math.min(top+h,cv.height);if(x1<=x0||y1<=y0)return;
  c.fillStyle='rgba(185,210,240,.55)';const w=Math.max(1,Math.round(k*.3)),l=Math.round(k*1.6);
  for(let j=0;j<n;j++)c.fillRect(Math.round(x0+Math.random()*(x1-x0)),Math.round(y0+Math.random()*(y1-y0)),w,l);   // cosmetic: Math.random, not the sim's rnd
}
/* fill order for stored items: centre of the floor first, so piles grow into heaps */
function heap(ch){
  if(ch._n!==ch.cells.length){let maxY=0;for(const i of ch.cells)maxY=Math.max(maxY,(i/sim.W)|0);
    ch._s=ch.cells.map(i=>[(maxY-((i/sim.W)|0))+Math.abs(i%sim.W+.5-ch.cx)*.45+jit(i,3)*.8,i]).sort((a,b)=>a[0]-b[0]).map(p=>p[1]);ch._n=ch.cells.length}
  return ch._s;
}
function drawUnder(c){
  setCam('U');viewWorld();
  const heat=S.overlay?temps():null;
  c.drawImage(lay.U.c,ox,oy,sim.W*k,sim.H*k);
  c.drawImage(lay.sky.c,ox,oy,sim.W*k,G*k);
  drawUG(c);   // v1.5: buried stones, clay, roots, grubs and fossils the tunnels have reached, behind everything that moves
  c.drawImage(lay.oU.c,ox,oy,sim.W*k,sim.H*k);
  if(sim.digT>=0&&sim.soil[sim.digT]){const t=.25+(digProg()||0)*.4,x=sim.digT%sim.W,y=(sim.digT/sim.W)|0;c.fillStyle=`rgba(230,200,150,${t.toFixed(3)})`;c.fillRect(Math.round(P(x)),Math.round(Q(y)),Math.round(P(x+1))-Math.round(P(x)),Math.round(Q(y+1))-Math.round(Q(y)))}   // the cell being dug
  for(const sp of sim.spots){   // warm / cool spots glow through the soil
    const R=k*7,gx=P(sp.x),gy=Q(sp.y),a=Math.min(1,sp.t/10)*.6,gr2=c.createRadialGradient(gx,gy,0,gx,gy,R);
    gr2.addColorStop(0,sp.k>0?`rgba(255,140,40,${a})`:`rgba(160,100,240,${a})`);gr2.addColorStop(1,'rgba(0,0,0,0)');c.fillStyle=gr2;c.fillRect(gx-R,gy-R,R*2,R*2);
  }
  {const L=rootList.a,W=sim.W;for(let n=0;n<rootList.n;n++){const i=L[n],x=i%W,y=(i/W)|0;if(vis(x,y))SpriteManager.root(c,P(x+.5),Q(y+.5),k)}}
  const lc=sim.col.species==='leafcutter',gf=Math.min(1,(sim.col.food+sim.col.leaf)/Math.max(1,capOf('granary')*5)),mf=Math.min(1,sim.col.midden/Math.max(1,midCap()));
  for(const ch of sim.CH){   // every granary and midden fills to the same level, as heaps
    if(ch.role!=='granary'&&ch.role!=='midden'||!ch.cells.length)continue;
    const hp=heap(ch),gr=ch.role==='granary',n=Math.round((gr?(lc?Math.max(.12,gf):gf):mf)*hp.length),kind=gr?(lc?'fungus_garden':'seed'):'waste';
    if(gr&&lc){c.globalAlpha=.4+.6*sim.col.garden;for(let j=0;j<n;j+=2){const i=hp[j];SpriteManager.pellet(c,kind,P(i%sim.W+.5+jit(i,1)),Q(((i/sim.W)|0)+.4+jit(i,2)*.4),k)}c.globalAlpha=1;
      const nl=Math.min(n,Math.round(sim.col.leaf/2));for(let j=1;j<nl;j+=3){const i=hp[j];SpriteManager.food(c,4,P(i%sim.W+.5+jit(i,3)),Q(((i/sim.W)|0)+.3),k)}}
    else for(let j=0;j<n;j++){const i=hp[j];SpriteManager.pellet(c,kind,P(i%sim.W+.5+jit(i,1)),Q(((i/sim.W)|0)+.5+jit(i,2)*.6),k)}
  }
  c.lineWidth=Math.max(1,Math.round(k*.16));
  for(const ch of sim.CH){if(!(ch.stress>.3))continue;   // cracks spread across a ceiling that is about to give
    c.strokeStyle=`rgba(22,12,6,${Math.min(.95,ch.stress).toFixed(2)})`;c.beginPath();
    for(const i of ch.cells){if(sim.soil[i-sim.W]===0)continue;const x=i%sim.W,y=(i/sim.W)|0,j=jit(i,7);c.moveTo(P(x+.1),Q(y+.05));c.lineTo(P(x+.5+j),Q(y+.25+ch.stress*.35));c.lineTo(P(x+.9),Q(y+.1))}
    c.stroke();
    if(ch.stress>.6&&(sim.simT*3|0)%2){c.fillStyle='rgba(176,134,88,.9)';const i=ch.cells[(sim.simT*7|0)%ch.cells.length];c.fillRect(Math.round(P(i%sim.W+.5)),Math.round(Q(((i/sim.W)|0)+.2+(sim.simT*2)%1)),Math.max(1,Math.round(k*.3)),Math.max(1,Math.round(k*.3)))}
  }
  const md=heap(sim.CH[CMI]);
  if(sim.col.disease>.08){const nf=Math.round(sim.col.disease*md.length);for(let j=0;j<nf;j++){const i=md[(j*7)%md.length];SpriteManager.pellet(c,'fungus',P(i%sim.W+.25),Q(((i/sim.W)|0)+.3),k,.6)}}
  for(const b of sim.brood)if(!b.carried&&vis(b.x,b.y)){const i=b.y*sim.W+b.x;SpriteManager.brood(c,b,P(b.x+.5+jit(i,4)),Q(b.y+.5+jit(i,5)*.5),k)}
  for(const o of sim.corpses)if(vis(o.x,o.y))SpriteManager.corpse(c,P(o.x+.5),Q(o.y+.5),k);
  for(const u of sim.uFood){if(!vis(u.x,u.y))continue;if(u.k==='meat')SpriteManager.food(c,3,P(u.x+.5),Q(u.y+.5),k);else SpriteManager.pellet(c,'honeydew',P(u.x+.5),Q(u.y+.55),k,.8)}
  for(const w of sim.worms){if(!vis(w.x,w.y))continue;c.globalAlpha=w.exposed?1:.5;SpriteManager.worm(c,w,P(w.x),Q(w.y),k);c.globalAlpha=1}
  for(const a of sim.ants)if(a.L==='U'&&vis(a.x,a.y))SpriteManager.ant(c,a,P(a.x),Q(a.y),k);
  c.fillStyle='#ff4a3a';for(const a of sim.ants)if(a.L==='U'&&a.trapT>0&&vis(a.x,a.y)&&(sim.simT*4|0)%2)c.fillRect(Math.round(P(a.x)-k*.2),Math.round(Q(a.y)-k*1.6),Math.max(2,Math.round(k*.4)),Math.max(3,Math.round(k*.8)));
  c.font=`500 ${Math.round(13*dpr)}px "Pixelify Sans",system-ui,sans-serif`;c.textAlign='center';c.textBaseline='bottom';c.lineWidth=Math.round(3*dpr);c.lineJoin='round';c.strokeStyle='rgba(27,18,12,.85)';
  const placed=[],fs=Math.round(13*dpr);   // labels never overlap: try above the chamber, then below, else skip
  sim.CH.forEach((ch,j)=>{
    if(!ch.name||ch.cells.length<4)return;
    const isP=j===sim.col.pref,t=ch.name+(isP?' (brood)':'')+(heat?` · ${fmtDeg(heat[j])}`:''),w=c.measureText(t).width,lx=P(ch.cx+.5);
    for(const ly of [Q(ch.cy-ch.ry-.2),Q(ch.cy+ch.ry+1.4)+fs]){
      const r={x0:lx-w/2-4,x1:lx+w/2+4,y0:ly-fs-2,y1:ly+2};
      if(placed.some(q=>r.x0<q.x1&&r.x1>q.x0&&r.y0<q.y1&&r.y1>q.y0))continue;
      placed.push(r);c.fillStyle=isP?'#f1c75b':'rgba(244,233,216,.85)';c.strokeText(t,lx,ly);c.fillText(t,lx,ly);break;
    }
  });
  drawRain(c,oy,(G-1)*k);
  drawRing(c,'U');
}
export function render(now){
  SpriteManager.t=sim.simT;
  ctx.imageSmoothingEnabled=false;ctx.fillStyle='#1b120c';ctx.fillRect(0,0,cv.width,cv.height);
  if(page.camAnim&&page.view==='U'){const cm=cams.U;cm.z+=(page.camAnim.z-cm.z)*.15;cm.px+=(page.camAnim.px-cm.px)*.15;cm.py+=(page.camAnim.py-cm.py)*.15;clampCam(cm);updateFit();if(Math.abs(page.camAnim.px-cm.px)+Math.abs(page.camAnim.py-cm.py)+Math.abs(page.camAnim.z-cm.z)<.05)page.camAnim=null}
  if(insp&&inspFollow&&!insp.dead&&!insp.flown&&(insp.L||'S')===page.view){const cm=cams[page.view];if(cm.z<2.4)cm.z+=(2.5-cm.z)*.08;   /* following zooms in; at fit view there was nothing to follow */
    cm.px+=(insp.x-cm.px)*.15;cm.py+=(insp.y-cm.py)*.15;clampCam(cm)}
  let v=page.view,sy=1;
  if(page.flip){const t=clamp((now-page.flip.t0)/420,0,1);sy=Math.abs(Math.cos(PI*t));v=t<.5?page.flip.from:page.flip.to;if(t>=1)page.flip=null}
  syncLayers(v,now);
  ctx.save();
  if(sy<1){ctx.translate(0,cv.height/2);ctx.scale(1,Math.max(.02,sy));ctx.translate(0,-cv.height/2)}
  v==='S'?drawSurface(ctx):drawUnder(ctx);
  ctx.restore();
}
