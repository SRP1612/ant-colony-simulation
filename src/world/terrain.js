/* World generation and terrain: noise, surface rocks, soil strata, the starting nest, roots, food and leaf spawns. */
import {CGR,G,SEAS} from '../config.js';
import {hooks} from '../sim/hooks.js';
import {BIO,sim} from '../sim/state.js';
import {clamp,datan2,dcos,dsin,TAU} from '../util/math.js';
import {rnd} from '../util/rng.js';
function noise(sc){
  const gw=Math.ceil(sim.W/sc)+2,gh=Math.ceil(sim.H/sc)+2,g=new Float32Array(gw*gh).map(()=>rnd());
  return(x,y)=>{const fx=x/sc,fy=y/sc,ix=fx|0,iy=fy|0,tx=fx-ix,ty=fy-iy,a=g[iy*gw+ix],b=g[iy*gw+ix+1],c=g[(iy+1)*gw+ix],d=g[(iy+1)*gw+ix+1],sx=tx*tx*(3-2*tx),sy=ty*ty*(3-2*ty);return a+(b-a)*sx+(c-a)*sy+(a-b-c+d)*sx*sy};
}
export const inb=j=>{const x=j%sim.W,y=(j/sim.W)|0;return x>=2&&x<=sim.W-3&&y>=G+3&&y<=sim.H-3};
export const adjAir=j=>sim.NB4.some(o=>sim.soil[j+o]===0);
export function genSurface(){
  const n1=noise(11),n2=noise(4);
  for(let y=0;y<sim.H;y++)for(let x=0;x<sim.W;x++){const i=y*sim.W+x;sim.tA[i]=n1(x,y);sim.tB[i]=n2(x,y);sim.tV[i]=.86+rnd()*.24}
  hooks.paintSurface();
  for(let k=0,n=Math.round(16*sim.SC*sim.SC);k<n;k++){
    const cx=2+rnd()*(sim.W-4),cy=2+rnd()*(sim.H-4),r=.8+rnd()*(k%6===0?2.6:1.2);
    if(Math.hypot(cx-sim.ex,cy-sim.ey)<r+7||Math.hypot(cx-sim.rival.x,cy-sim.rival.y)<r+5)continue;
    for(let y=Math.floor(cy-r);y<=cy+r;y++)for(let x=Math.floor(cx-r);x<=cx+r;x++)if(x>0&&y>0&&x<sim.W-1&&y<sim.H-1&&Math.hypot(x-cx,y-cy)<=r)sim.rock[y*sim.W+x]=1;
  }
}
export function carve(x,y,ch=-1){const i=y*sim.W+x;sim.soil[i]=0;if(sim.roots&&sim.roots[i]){if(sim.roots[i]===1&&sim.col)sim.col.roots--;sim.roots[i]=0}if(ch>=0&&sim.cham[i]!==ch){sim.cham[i]=ch;sim.CH[ch].cells.push(i)}sim.dirty=true}
/* quadratic curve rasterised as a 4-connected path, so ants can always walk it */
function curve(x0,y0,x1,y1,bend){
  const dx=x1-x0,dy=y1-y0,L=Math.hypot(dx,dy)||1,cx=(x0+x1)/2-dy/L*bend,cy=(y0+y1)/2+dx/L*bend,n=Math.ceil(L*2)+2;
  let x=x0,y=y0;carve(x,y);
  for(let s=1;s<=n;s++){
    const t=s/n,u=1-t,tx=s===n?x1:clamp(Math.round(u*u*x0+2*u*t*cx+t*t*x1),2,sim.W-3),ty=s===n?y1:clamp(Math.round(u*u*y0+2*u*t*cy+t*t*y1),G+1,sim.H-3);
    while(x!==tx||y!==ty){if(x!==tx&&(y===ty||rnd()<.5))x+=Math.sign(tx-x);else y+=Math.sign(ty-y);carve(x,y)}
  }
}
function addChamber(name,cx,cy,rx,ry,role){
  const c=sim.CH.length,ph=rnd()*TAU;sim.CH.push({name,cx,cy,rx,ry,cells:[],role});
  for(let y=Math.floor(cy-ry-1);y<=cy+ry+1;y++)for(let x=Math.floor(cx-rx-1);x<=cx+rx+1;x++){
    const dx=(x-cx)/rx,dy=(y-cy)/ry,th=datan2(dy,dx),w=1+.13*dsin(3*th+ph)+.07*dsin(5*th+2*ph);
    if(dx*dx+dy*dy<=w*w&&dy<=.72&&x>=2&&x<=sim.W-3&&y>G+1&&y<=sim.H-3)carve(x,y,c);   // wobbly dome, flat floor
  }
  return c;
}
export function genUnder(){
  const nb=noise(9);
  for(let y=0;y<sim.H;y++)for(let x=0;x<sim.W;x++){
    const i=y*sim.W+x;
    if(y<G){sim.soil[i]=9;continue}
    const d=(y-G)/(sim.H-G)+(nb(x,y*.3)-.5)*.06,s=d<.14?1:d<.38?2:d<.7?3:4;
    sim.soil[i]=s;sim.origS[i]=s;sim.uV[i]=.84+nb((x*1.7)%sim.W,(y*1.7)%sim.H)*.18+rnd()*.1;
  }
  const D=sim.H-G,Y=f=>Math.round(G+f*D),X=o=>Math.round(sim.ex+o*sim.SC),R=v=>v*Math.sqrt(sim.SC);
  addChamber('Queen',X(-7),Y(.8),R(5),R(2.6),'queen');
  addChamber('Nursery, shallow',X(-14),Y(.2),R(5),R(2.4),'nursery');
  addChamber('Nursery, deep',X(13),Y(.6),R(5),R(2.4),'nursery');
  addChamber('Granary',X(14),Y(.34),R(6),R(2.6),'granary');
  addChamber('Midden',X(-25),Y(.47),R(4),R(2.4),'midden');
  const bend=()=>(rnd()<.5?-1:1)*(2.5+rnd()*3)*Math.sqrt(sim.SC);
  const sh=[[sim.ex,G],[sim.ex,Y(.2)],[X(2),Y(.34)],[X(-1),Y(.46)],[X(2),Y(.6)],[X(-1),Y(.8)]];
  for(let k=0;k<sh.length-1;k++)curve(sh[k][0],sh[k][1],sh[k+1][0],sh[k+1][1],k?bend():bend()*.4);
  curve(sim.ex,Y(.2),X(-14),Y(.2),bend());curve(X(2),Y(.34),X(14),Y(.34),bend());curve(X(-1),Y(.46),X(-25),Y(.47),bend());
  curve(X(2),Y(.6),X(13),Y(.6),bend());curve(X(-1),Y(.8),X(-7),Y(.8),bend()*.4);
  if(sim.col.species==='leafcutter')sim.CH[CGR].name='Fungus garden';
  sim.col.rootTips=[];for(let k=0,n=Math.round((3+4*sim.SC)*BIO().roots);k<n;k++){const x=3+((rnd()*(sim.W-6))|0);if(Math.abs(x-sim.ex)<4)continue;const i=(G+1)*sim.W+x;if(sim.soil[i]>=1&&sim.soil[i]<=2){sim.roots[i]=1;sim.col.roots++;sim.col.rootTips.push(i)}}
  for(let t=0;t<Math.round(40*sim.SC*BIO().roots);t++)growRoot();
  hooks.paintUnder();
}
export function pickCell(c){const cs=sim.CH[c]&&sim.CH[c].cells;if(!cs||!cs.length){for(const h of sim.CH)if(h.cells.length)return h.cells[(rnd()*h.cells.length)|0];const j=nearAir(sim.entI);return j<0?sim.entI:j}return cs[(rnd()*cs.length)|0]}
export function spawnFood(near){
  const B=BIO(),berryP=SEAS[sim.col.season||'Spring'].berry*B.berry;
  for(let t=0;t<30;t++){
    let x=3+rnd()*(sim.W-6),y=3+rnd()*(sim.H-6);
    if(near){const a=rnd()*TAU,d=12+rnd()*10*sim.SC;x=clamp(sim.ex+dcos(a)*d,3,sim.W-4);y=clamp(sim.ey+dsin(a)*d,3,sim.H-4)}
    if(Math.hypot(x-sim.ex,y-sim.ey)<11||Math.hypot(x-sim.rival.x,y-sim.rival.y)<8)continue;
    if(rnd()<B.cactus){const j=Math.round(y)*sim.W+Math.round(x);if(!sim.rock[j]){sim.fAmt[j]=Math.min(12,sim.fAmt[j]+8);sim.fQ[j]=5}return} // a rare ripe cactus fruit
    if(rnd()<berryP){ // a few fallen berries, each rich in sugar
      for(let s=0,n=1+((rnd()*3)|0);s<n;s++){const a=rnd()*TAU,d=rnd()*1.8,j=Math.round(y+dsin(a)*d)*sim.W+Math.round(x+dcos(a)*d);if(j>0&&j<sim.N&&!sim.rock[j]){sim.fAmt[j]=Math.min(14,sim.fAmt[j]+10);sim.fQ[j]=2}}
    }else{ // a loose scatter of seeds
      for(let s=0,n=(sim.col.biome==='desert'?4:6)+((rnd()*5)|0);s<n;s++){const a=rnd()*TAU,d=Math.sqrt(rnd())*3.2,j=Math.round(y+dsin(a)*d)*sim.W+Math.round(x+dcos(a)*d);if(j>0&&j<sim.N&&!sim.rock[j]){sim.fAmt[j]=Math.min(8,sim.fAmt[j]+2);if(sim.fQ[j]!==2)sim.fQ[j]=1}}
    }
    return;
  }
}
/* leaves fall on the mossy ground; leafcutters snip them, everyone else ignores them */
export function spawnLeaf(near){
  const mo=BIO().moss;
  for(let t=0;t<40;t++){
    let x=3+rnd()*(sim.W-6),y=3+rnd()*(sim.H-6);
    if(near){const a=rnd()*TAU,d=10+rnd()*10*sim.SC;x=clamp(sim.ex+dcos(a)*d,3,sim.W-4);y=clamp(sim.ey+dsin(a)*d,3,sim.H-4)}
    const i=(y|0)*sim.W+(x|0);if(sim.tA[i]<mo-(near?.08:0)||sim.rock[i]||Math.hypot(x-sim.ex,y-sim.ey)<8||Math.hypot(x-sim.rival.x,y-sim.rival.y)<7)continue;
    for(let s=0,n=4+((rnd()*4)|0);s<n;s++){const a=rnd()*TAU,d=Math.sqrt(rnd())*2.4,j=Math.round(y+dsin(a)*d)*sim.W+Math.round(x+dcos(a)*d);if(j>0&&j<sim.N&&!sim.rock[j]&&(!sim.fAmt[j]||sim.fQ[j]===4)){sim.fAmt[j]=Math.min(6,sim.fAmt[j]+3);sim.fQ[j]=4;sim.col.leafCells++}}
    return;
  }
}
/* woody roots creep down through topsoil and loam */
export function growRoot(){
  const T=sim.col.rootTips;if(!T.length||sim.col.roots>=Math.round(70*sim.SC*BIO().roots))return;
  const k=(rnd()*T.length)|0,i=T[k],x=i%sim.W,dx=rnd()<.6?0:rnd()<.5?-1:1,j=i+sim.W+dx;
  const jx=j%sim.W,jy=(j/sim.W)|0;
  if(sim.soil[j]>=1&&sim.soil[j]<=2&&jx>1&&jx<sim.W-2&&jy>G&&jy<sim.H-2&&!sim.roots[j]&&sim.cham[j]<0){sim.roots[j]=1;sim.col.roots++;if(rnd()<.12&&T.length<40)T.push(j);else T[k]=j}
  else if(rnd()<.3)T.splice(k,1);
}
/* ---- underground tools ---- */
export function nearAir(i){for(let r=1;r<=5;r++)for(let dy=-r;dy<=r;dy++)for(let dx=-r;dx<=r;dx++){const j=i+dy*sim.W+dx;if(j>G*sim.W&&j<sim.N&&sim.soil[j]===0)return j}return -1}
