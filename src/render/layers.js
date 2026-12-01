/* v1.4/v1.8: persistent map layers. The terrain of each view lives in its own offscreen canvas at sub-cell resolution
   (SUB = 3x3 art pixels per cell for W<=128, 2x2 for XL/XXL) and is only repainted where cells changed; the pheromone
   overlay (surface) and the water and heat tint (underground) stay at 1x resolution so 10 Hz updates remain tiny.
   Each frame just scales these canvases onto the screen, so per-frame cost stays constant regardless of W*H. */
import {G,S} from '../config.js';
import {paintCell,paintVersion,terr,uterr} from './paint.js';
import {SpriteManager} from './sprites.js';
import {BIO,sim} from '../sim/state.js';
import {clamp,mix} from '../util/math.js';
import {ugCells,ugHintItem,ugHintsAll} from './underground.js';
const RATE=100;   // ms between pulls of terrain changes and overlay grids (10 Hz)
const LE=new Uint8Array(new Uint32Array([0x01020304]).buffer)[0]===0x04;
const SIN=new Float32Array(256);for(let k=0;k<256;k++)SIN[k]=Math.sin(k*Math.PI*2/256);
function pack(r,g,b){
  r=r<0?0:r>255?255:r|0;g=g<0?0:g>255?255:g|0;b=b<0?0:b>255?255:b|0;
  return LE?(0xff000000|(b<<16)|(g<<8)|r):(((r<<24)|(g<<16)|(b<<8)|0xff)>>>0);
}
function hashU(x,y,salt){
  let h=(Math.imul(x+374761393,668265263)^Math.imul(y+1274126177,2246822519)^Math.imul(salt,3266489917))|0;
  h=Math.imul(h^(h>>>13),1274126177);
  return(h^(h>>>16))>>>0;
}
function layer(w,h){
  const c=document.createElement('canvas');c.width=w;c.height=h;const x=c.getContext('2d');
  const img=x.createImageData(w,h),u32=new Uint32Array(img.data.buffer);
  return{c,x,img,u32,x0:w,y0:h,x1:-1,y1:-1};
}
const touch=(L,x,y)=>{if(x<L.x0)L.x0=x;if(x>L.x1)L.x1=x;if(y<L.y0)L.y0=y;if(y>L.y1)L.y1=y};
const touchSub=(L,cx,cy,s)=>{
  const x0=cx*s,y0=cy*s,x1=x0+s-1,y1=y0+s-1;
  if(x0<L.x0)L.x0=x0;if(x1>L.x1)L.x1=x1;if(y0<L.y0)L.y0=y0;if(y1>L.y1)L.y1=y1;
};
function flush(L){if(L.x1<0)return;L.x.putImageData(L.img,0,0,L.x0,L.y0,L.x1-L.x0+1,L.y1-L.y0+1);L.x0=L.img.width;L.y0=L.img.height;L.x1=L.y1=-1}
function all(L){L.x0=0;L.y0=0;L.x1=L.img.width-1;L.y1=L.img.height-1}
export const lay={S:null,U:null,oS:null,oU:null,sky:null,skyFg:null,W:0,H:0,N:0,sub:3};
/* food and root cells as lists, kept from the terrain changes: no per-frame scan of every cell for sprites */
let foodAt=null,rootAt=null;export const foodList={a:new Int32Array(64),n:0},rootList={a:new Int32Array(64),n:0};
function lset(L,at,i,on){
  const p=at[i];
  if(on&&!p){if(L.n===L.a.length){const b=new Int32Array(L.a.length*2);b.set(L.a);L.a=b}L.a[L.n]=i;at[i]=++L.n}
  else if(!on&&p){const j=L.a[--L.n];L.a[p-1]=j;at[j]=p;at[i]=0}
}
/* the change source: set by main.js (src/bridge.js). terrain() -> null (everything) | Int32Array of cells;
   overlay(view) -> {d:Uint32Array|Uint8Array, list:null|Int32Array} or null when nothing new; temps() -> chamber °C */
export let src=null;export const setSource=s=>{src=s;lay.W=0};
let SUB=3,lastPull=-1e9,lastOv={S:-1e9,U:-1e9},pend={S:true,U:true,oS:true,oU:true},moistNow=-1,tilesNow=null,ovNow=null,paintV=-1;
function realloc(){
  const W=sim.W,H=sim.H;SUB=W<=128?3:2;
  lay.W=W;lay.H=H;lay.N=W*H;lay.sub=SUB;
  lay.S=layer(W*SUB,H*SUB);lay.U=layer(W*SUB,H*SUB);
  lay.oS=layer(W,H);lay.oU=layer(W,H);
  lay.sky=layer(W*SUB,G*SUB);lay.skyFg=layer(W*SUB,G*SUB);
  foodAt=new Int32Array(lay.N);rootAt=new Int32Array(lay.N);foodList.n=0;rootList.n=0;
  for(const L of [lay.oS,lay.oU])L.u32.fill(0);
}
const seedSalt=()=>((sim.col&&sim.col.seed?sim.col.seed:1337)&0xffff);
/* ---- surface terrain: feathered moss/litter transitions, biome micro-grain, beveled rocks, sculpted mounds ---- */
function cellS(i,u32,T,mo,bi,salt){
  const W=sim.W,H=sim.H,sub=SUB,SW=W*sub,x=i%W,y=(i/W)|0,bx=x*sub,by=y*sub;
  const r0=terr[i*3],g0=terr[i*3+1],b0=terr[i*3+2];
  const nI=y>0?i-W:i,sI=y<H-1?i+W:i,wI=x>0?i-1:i,eI=x<W-1?i+1:i;
  const rk=sim.rock;
  if(rk[i]===1){
    const nR=y>0&&rk[nI]===1,sR=y<H-1&&rk[sI]===1,wR=x>0&&rk[wI]===1,eR=x<W-1&&rk[eI]===1;
    const adj=(nR?1:0)+(sR?1:0)+(wR?1:0)+(eR?1:0);
    const lum=(r0+g0+b0)/3,rr=T.rock[0]+lum*.35,rg=T.rock[1]+lum*.33,rb=T.rock[2]+lum*.3;
    for(let sy=0;sy<sub;sy++){
      const py=by+sy,row=py*SW,atT=sy===0,atB=sy===sub-1;
      for(let sx=0;sx<sub;sx++){
        const px=bx+sx,atL=sx===0,atR=sx===sub-1;
        /* round outer stone corners cleanly without turning 1-cell boulders into thin '+' crosses */
        if(sub===3){
          if((atT&&atL&&!nR&&!wR)||(atT&&atR&&!nR&&!eR)){u32[row+px]=pack(r0*.86,g0*.86,b0*.87);continue}
          if(adj>=2&&((atB&&atL&&!sR&&!wR)||(atB&&atR&&!sR&&!eR))){u32[row+px]=pack(r0*.72,g0*.72,b0*.74);continue}
        }else if(adj>=2){
          if((atT&&atL&&!nR&&!wR)||(atT&&atR&&!nR&&!eR)){u32[row+px]=pack(r0*.86,g0*.86,b0*.87);continue}
          if((atB&&atL&&!sR&&!wR)||(atB&&atR&&!sR&&!eR)){u32[row+px]=pack(r0*.72,g0*.72,b0*.74);continue}
        }
        const h=hashU(px,py,salt+31);
        let sh=1;
        if(atT&&!nR)sh+=.16;if(atL&&!wR)sh+=.12;
        if(atB&&!sR)sh-=.24;if(atR&&!eR)sh-=.18;
        if(sub===3&&!adj&&atB&&(atL||atR))sh-=.1;   // subtle grounded underside curve on lone boulders
        const gr=((h&15)-7.5)*.95,fl=(h>>>5)&31,sp=fl===0?12:fl===1?-13:0;
        u32[row+px]=pack(rr*sh+gr+sp,rg*sh+gr+sp,rb*sh+gr+sp);
      }
    }
    return;
  }
  const tA=sim.tA,a0=tA?tA[i]:0,isM=a0>mo;
  const nM=tA?tA[nI]>mo:isM,sM=tA?tA[sI]>mo:isM,wM=tA?tA[wI]>mo:isM,eM=tA?tA[eI]>mo:isM;
  const nRock=y>0&&rk[nI]===1,wRock=x>0&&rk[wI]===1;
  const md=sim.mound,m0=md[i],mN=md[nI],mS=md[sI],mW=md[wI],mE=md[eI];
  const hasM=m0>0||mN>0||mS>0||mW>0||mE>0;
  const close=clamp(1-Math.abs(a0-mo)*8,0,1);
  for(let sy=0;sy<sub;sy++){
    const py=by+sy,row=py*SW,atT=sy===0,atB=sy===sub-1;
    for(let sx=0;sx<sub;sx++){
      const px=bx+sx,atL=sx===0,atR=sx===sub-1;
      const h=hashU(px,py,salt+13);
      let r=r0,g=g0,b=b0,subM=isM;
      const dN=atT&&nM!==isM,dS=atB&&sM!==isM,dW=atL&&wM!==isM,dE=atR&&eM!==isM;
      const dC=(dN?1:0)+(dS?1:0)+(dW?1:0)+(dE?1:0);
      if(dC>=2){
        let nr=0,ng=0,nb=0;
        if(dN){nr+=terr[nI*3];ng+=terr[nI*3+1];nb+=terr[nI*3+2]}
        if(dS){nr+=terr[sI*3];ng+=terr[sI*3+1];nb+=terr[sI*3+2]}
        if(dW){nr+=terr[wI*3];ng+=terr[wI*3+1];nb+=terr[wI*3+2]}
        if(dE){nr+=terr[eI*3];ng+=terr[eI*3+1];nb+=terr[eI*3+2]}
        nr/=dC;ng/=dC;nb/=dC;
        const t=((h>>>8)&255)<205?.82:.45;
        r+=((nr-r)*t);g+=((ng-g)*t);b+=((nb-b)*t);
        if(t>.5)subM=!isM;
      }else if(dC===1){
        const nbI=dN?nI:dS?sI:dW?wI:eI,nr=terr[nbI*3],ng=terr[nbI*3+1],nb=terr[nbI*3+2];
        const u=((h>>>8)&255)/255;
        if(u<.26+.28*close){r+=(nr-r)*.78;g+=(ng-g)*.78;b+=(nb-b)*.78;subM=!isM}
        else if(u<.68){r+=(nr-r)*.42;g+=(ng-g)*.42;b+=(nb-b)*.42}
        else{r+=(nr-r)*.14;g+=(ng-g)*.14;b+=(nb-b)*.14}
      }else{
        if(atT&&y>0){r+=(terr[nI*3]-r)*.18;g+=(terr[nI*3+1]-g)*.18;b+=(terr[nI*3+2]-b)*.18}
        if(atB&&y<H-1){r+=(terr[sI*3]-r)*.18;g+=(terr[sI*3+1]-g)*.18;b+=(terr[sI*3+2]-b)*.18}
        if(atL&&x>0){r+=(terr[wI*3]-r)*.18;g+=(terr[wI*3+1]-g)*.18;b+=(terr[wI*3+2]-b)*.18}
        if(atR&&x<W-1){r+=(terr[eI*3]-r)*.18;g+=(terr[eI*3+1]-g)*.18;b+=(terr[eI*3+2]-b)*.18}
      }
      /* biome-specific micro-grain */
      const gh=(h&15)-7.5,fl=(h>>>16)&63;
      if(subM){
        if(bi==='desert'){
          r+=gh*.9;g+=gh;b+=gh*.6;
          if(fl<5){r+=(T.litter[0][0]-r)*.28;g+=(T.litter[0][1]-g)*.28;b+=(T.litter[0][2]-b)*.28}
          else if(fl<7){r+=7;g+=8;b+=2}
        }else if(bi==='jungle'){
          r+=gh*.55;g+=gh*1.1;b+=gh*.65;
          if(fl<5){r+=4;g+=10;b+=4}
          else if(fl<10){r-=6;g-=9;b-=5}
        }else{
          r+=gh*.7;g+=gh*1.05;b+=gh*.55;
          if(fl<5){r+=6;g+=10;b+=2}
          else if(fl<9){r-=6;g-=8;b-=4}
        }
      }else{
        if(bi==='desert'){
          const rip=SIN[(px*14+py*9)&255]*3.2;
          r+=gh*.9+rip;g+=gh*.8+rip*.85;b+=gh*.65+rip*.6;
          if(fl<6){r+=11;g+=9;b+=6}
          else if(fl<10){r-=8;g-=9;b-=8}
        }else if(bi==='jungle'){
          r+=gh*.75;g+=gh*.65;b+=gh*.5;
          if(fl<6){r-=9;g-=8;b-=6}
          else if(fl<10){r+=8;g+=6;b+=1}
        }else{
          r+=gh*.85;g+=gh*.75;b+=gh*.55;
          if(fl<5){r+=11;g+=6;b-=2}
          else if(fl<9){r-=10;g-=9;b-=7}
        }
      }
      /* sculpted mound dirt texture with feathered skirt and directional slope shading */
      if(hasM){
        let mSub=m0;
        if(atT)mSub=mSub*.68+mN*.32;
        if(atB)mSub=mSub*.68+mS*.32;
        if(atL)mSub=mSub*.68+mW*.32;
        if(atR)mSub=mSub*.68+mE*.32;
        if(mSub>.04){
          const mAmt=Math.min(1,mSub*.38),sl=clamp(((mW-mE)+(mN-mS))*.14,-.18,.18),ms=1+sl;
          const mg=((h>>>4)&15)-7.5;
          const mr=T.mound[0]*ms+mg*1.15,mgc=T.mound[1]*ms+mg*.95,mb=T.mound[2]*ms+mg*.75;
          r+=(mr-r)*mAmt;g+=(mgc-g)*mAmt;b+=(mb-b)*mAmt;
        }
      }
      if((nRock&&atT)||(wRock&&atL)){r*=.8;g*=.8;b*=.82}
      u32[row+px]=pack(r,g,b);
    }
  }
}
/* ---- underground terrain: beveled corners, vaulted ceilings, directional AO, strata & rubble cobbles ---- */
function wallSoil(j1,j2,T){
  const so=sim.soil,s1=so[j1],s2=so[j2];
  let r=0,g=0,b=0,n=0;
  if(s1>=1&&s1<=4){if(!(uterr[j1*3]|uterr[j1*3+1]|uterr[j1*3+2]))paintCell(j1);r+=uterr[j1*3];g+=uterr[j1*3+1];b+=uterr[j1*3+2];n++}
  if(s2>=1&&s2<=4){if(!(uterr[j2*3]|uterr[j2*3+1]|uterr[j2*3+2]))paintCell(j2);r+=uterr[j2*3];g+=uterr[j2*3+1];b+=uterr[j2*3+2];n++}
  if(!n){const c=T.strata[1];return[c[0],c[1],c[2]]}
  return[r/n,g/n,b/n];
}
function cellU(i,u32,T,vm,salt){
  const W=sim.W,H=sim.H,sub=SUB,SW=W*sub,x=i%W,y=(i/W)|0,bx=x*sub,by=y*sub;
  if(y<G){for(let sy=0;sy<sub;sy++){const row=(by+sy)*SW;for(let sx=0;sx<sub;sx++)u32[row+bx+sx]=0}return}
  const so=sim.soil,s=so[i],ch=sim.cham;
  const nIn=y>G,sIn=y<H-1,wIn=x>0,eIn=x<W-1;
  const nA=nIn&&so[i-W]===0,sA=sIn&&so[i+W]===0,wA=wIn&&so[i-1]===0,eA=eIn&&so[i+1]===0;
  if(s){
    if(s>=1&&s<=4)paintCell(i);
    const br=uterr[i*3],bg=uterr[i*3+1],bb=uterr[i*3+2];
    const rt=sim.roots,rubble=!!(rt&&rt[i]===2);
    const nwA=nIn&&wIn&&so[i-W-1]===0,neA=nIn&&eIn&&so[i-W+1]===0;
    const swA=sIn&&wIn&&so[i+W-1]===0,seA=sIn&&eIn&&so[i+W+1]===0;
    const airC=(nA?1:0)+(sA?1:0)+(wA?1:0)+(eA?1:0);
    const canBevel=!rubble&&(sub===3||airC<4);
    const isDes=sim.col&&sim.col.biome==='desert';
    /* neighbour strata for organic feathered strata transitions */
    const nS=nIn?so[i-W]:s,sS=sIn?so[i+W]:s,wS=wIn?so[i-1]:s,eS=eIn?so[i+1]:s;
    const nDiff=!rubble&&nS>=1&&nS<=4&&nS!==s&&!(rt&&rt[i-W]===2);
    const sDiff=!rubble&&sS>=1&&sS<=4&&sS!==s&&!(rt&&rt[i+W]===2);
    const wDiff=!rubble&&wS>=1&&wS<=4&&wS!==s&&!(rt&&rt[i-1]===2);
    const eDiff=!rubble&&eS>=1&&eS<=4&&eS!==s&&!(rt&&rt[i+1]===2);
    const anyStrata=nDiff||sDiff||wDiff||eDiff;
    for(let sy=0;sy<sub;sy++){
      const py=by+sy,row=py*SW,atT=sy===0,atB=sy===sub-1;
      for(let sx=0;sx<sub;sx++){
        const px=bx+sx,atL=sx===0,atR=sx===sub-1;
        /* bevel outer protruding 90° soil corners into adjacent tunnel/chamber color */
        if(canBevel){
          let cav=null,cm=1;
          if(atT&&atL&&nA&&wA){cav=(ch[i-W]>=0||ch[i-1]>=0)?T.chamber:T.tunnel;cm=.96}
          else if(atT&&atR&&nA&&eA){cav=(ch[i-W]>=0||ch[i+1]>=0)?T.chamber:T.tunnel;cm=.96}
          else if(atB&&atL&&sA&&wA){cav=(ch[i+W]>=0||ch[i-1]>=0)?T.chamber:T.tunnel;cm=.9}
          else if(atB&&atR&&sA&&eA){cav=(ch[i+W]>=0||ch[i+1]>=0)?T.chamber:T.tunnel;cm=.9}
          if(cav){
            const hg=((hashU(px,py,salt+7)&7)-3.5)*.7;
            u32[row+px]=pack(cav[0]*cm+hg,cav[1]*cm+hg*.9,cav[2]*cm+hg*.8);
            continue;
          }
        }
        const h=hashU(px,py,salt);
        if(rubble){
          /* packed rubble pillar: distinct staggered cobble stones with dark mortar crevices */
          const cRow=py>>1,off=(cRow&1)?1:0,ly=py&1,lx=(px+off)%3;
          const chs=hashU(((px+off)/3)|0,cRow,salt+19);
          const tint=((chs&15)-7.5)*1.45;
          let cm=lx===0?(ly===1?.54:.66):ly===0?(lx===1?1.28:1.1):(lx===1?.95:.78);
          if((sA&&atB)||(wA&&atL)||(eA&&atR))cm*=.86;
          const v=vm*cm;
          u32[row+px]=pack(br*v+tint,bg*v+tint*.95,bb*v+tint*.9);
          continue;
        }
        let cr=br,cg=bg,cb=bb;
        /* organic feathered strata boundaries so geological layers don't stair-step */
        if(anyStrata){
          const dN=atT&&nDiff,dS=atB&&sDiff,dW=atL&&wDiff,dE=atR&&eDiff;
          const dC=(dN?1:0)+(dS?1:0)+(dW?1:0)+(dE?1:0);
          if(dC>=2){
            let nr=0,ng=0,nb=0;
            const addNb=j=>{if(!(uterr[j*3]|uterr[j*3+1]|uterr[j*3+2]))paintCell(j);nr+=uterr[j*3];ng+=uterr[j*3+1];nb+=uterr[j*3+2]};
            if(dN)addNb(i-W);if(dS)addNb(i+W);if(dW)addNb(i-1);if(dE)addNb(i+1);
            const t=((h>>>11)&255)<196?.76:.42;
            cr+=(nr/dC-cr)*t;cg+=(ng/dC-cg)*t;cb+=(nb/dC-cb)*t;
          }else if(dC===1){
            const j=dN?i-W:dS?i+W:dW?i-1:i+1;
            if(!(uterr[j*3]|uterr[j*3+1]|uterr[j*3+2]))paintCell(j);
            const u=((h>>>11)&255)/255;
            const t=u<.34?.72:u<.72?.36:.12;
            cr+=(uterr[j*3]-cr)*t;cg+=(uterr[j*3+1]-cg)*t;cb+=(uterr[j*3+2]-cb)*t;
          }
        }
        /* multi-step directional wall shading & ambient occlusion */
        let sh=1,warmR=0,warmG=0;
        if(sA){
          if(atB)sh*=.56;
          else if(sub===3&&sy===1)sh*=.78;
          else if(sub===2)sh*=.8;
          else sh*=.91;
        }
        if(nA){
          if(atT){sh*=.94;warmR=7;warmG=4}
          else if(sub===3&&sy===1)sh*=.82;
          else if(sub===2)sh*=.86;
          else sh*=.92;
        }
        if(wA){
          if(atL)sh*=.65;
          else if(sub===3&&sx===1)sh*=.84;
          else if(sub===2)sh*=.88;
          else sh*=.94;
        }
        if(eA){
          if(atR)sh*=.65;
          else if(sub===3&&sx===1)sh*=.84;
          else if(sub===2)sh*=.88;
          else sh*=.94;
        }
        if(nwA&&!nA&&!wA){if(atT&&atL)sh*=.75;else if((atT&&sx===1)||(atL&&sy===1))sh*=.9}
        if(neA&&!nA&&!eA){if(atT&&atR)sh*=.75;else if((atT&&sx===sub-2)||(atR&&sy===1))sh*=.9}
        if(swA&&!sA&&!wA){if(atB&&atL)sh*=.72;else if((atB&&sx===1)||(atL&&sy===sub-2))sh*=.89}
        if(seA&&!sA&&!eA){if(atB&&atR)sh*=.72;else if((atB&&sx===sub-2)||(atR&&sy===sub-2))sh*=.89}
        if(sh<.48)sh=.48;
        if(y===G&&atT)sh*=.84;
        /* deterministic sub-pixel soil grain, pebbles & sedimentary strata */
        let gr=((h&15)-7.5)*1.05;
        if(s>=2){
          const freq=s===4?42:32,amp=s===4?5.5:s===3?4.5:2.5;
          gr+=SIN[(py*freq+((SIN[(px*4)&255]*26)|0))&255]*amp;
        }
        const fl=(h>>>5)&63;
        if(fl<2)gr+=(s===4||isDes)?13:10;
        else if(fl===2||(s===1&&fl===3))gr-=12;
        const v=vm*sh;
        u32[row+px]=pack(cr*v+gr+warmR,cg*v+gr*.92+warmG,cb*v+gr*.82);
      }
    }
  }else{
    const isCh=ch[i]>=0,baseC=isCh?T.chamber:T.tunnel;
    const nSol=nIn&&so[i-W]>0&&so[i-W]<9;
    const sSol=!sIn||(so[i+W]>0&&so[i+W]<9);
    const wSol=!wIn||(so[i-1]>0&&so[i-1]<9);
    const eSol=!eIn||(so[i+1]>0&&so[i+1]<9);
    const solC=(nSol?1:0)+(sSol?1:0)+(wSol?1:0)+(eSol?1:0);
    const canRnd=sub===3||solC<4;
    for(let sy=0;sy<sub;sy++){
      const py=by+sy,row=py*SW,atT=sy===0,atB=sy===sub-1;
      for(let sx=0;sx<sub;sx++){
        const px=bx+sx,atL=sx===0,atR=sx===sub-1;
        /* round inner concave 90° cavity corners with shaded wall-soil */
        if(canRnd){
          let wc=null,fm=.62;
          if(atT&&atL&&nSol&&wSol){wc=wallSoil(i-W,wIn?i-1:i-W,T);fm=.58}
          else if(atT&&atR&&nSol&&eSol){wc=wallSoil(i-W,eIn?i+1:i-W,T);fm=.58}
          else if(atB&&atL&&sSol&&wSol){wc=wallSoil(sIn?i+W:i-1,wIn?i-1:i+W,T);fm=.78}
          else if(atB&&atR&&sSol&&eSol){wc=wallSoil(sIn?i+W:i+1,eIn?i+1:i+W,T);fm=.78}
          if(wc){
            const hg=((hashU(px,py,salt)&7)-3.5)*.9,v=vm*fm;
            const wr=wc[0]*v+hg,wg=wc[1]*v+hg*.9,wb=wc[2]*v+hg*.8;
            u32[row+px]=pack(wr*.78+baseC[0]*.22,wg*.78+baseC[1]*.22,wb*.78+baseC[2]*.22);
            continue;
          }
        }
        const h=hashU(px,py,salt+7);
        const gr=((h&7)-3.5)*.85;
        let mul=1;
        if(nSol&&atT)mul*=.85;
        else if(sSol&&atB)mul*=1.06;
        if((wSol&&atL)||(eSol&&atR))mul*=.92;
        if(isCh&&solC===0)mul*=1.04;
        u32[row+px]=pack(baseC[0]*mul+gr,baseC[1]*mul+gr*.9,baseC[2]*mul+gr*.8);
      }
    }
  }
}
function fullTerrain(){
  const T=SpriteManager.tiles,uS=lay.S.u32,uU=lay.U.u32,vm=1-S.moist/100*.25;
  const mo=BIO().moss,bi=sim.col?sim.col.biome:'forest',salt=seedSalt();
  for(let i=0;i<lay.N;i++){cellS(i,uS,T,mo,bi,salt);cellU(i,uU,T,vm,salt);lset(foodList,foodAt,i,sim.fAmt[i]>0);lset(rootList,rootAt,i,sim.roots[i]===1&&i>=G*sim.W)}
  all(lay.S);all(lay.U);moistNow=S.moist;tilesNow=T;paintV=paintVersion;
}
function dirtyTerrain(list){
  const T=SpriteManager.tiles,uS=lay.S.u32,uU=lay.U.u32,vm=1-S.moist/100*.25,W=sim.W,H=sim.H;
  const mo=BIO().moss,bi=sim.col?sim.col.biome:'forest',salt=seedSalt();
  for(let k=0;k<list.length;k++){
    const i=list[k],x=i%W,y=(i/W)|0;
    cellS(i,uS,T,mo,bi,salt);touchSub(lay.S,x,y,SUB);
    if(x>0){cellS(i-1,uS,T,mo,bi,salt);touchSub(lay.S,x-1,y,SUB)}
    if(x<W-1){cellS(i+1,uS,T,mo,bi,salt);touchSub(lay.S,x+1,y,SUB)}
    if(y>0){cellS(i-W,uS,T,mo,bi,salt);touchSub(lay.S,x,y-1,SUB)}
    if(y<H-1){cellS(i+W,uS,T,mo,bi,salt);touchSub(lay.S,x,y+1,SUB)}
    for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++){
      const nx=x+dx,ny=y+dy;if(nx<0||nx>=W||ny<0||ny>=H)continue;
      cellU(ny*W+nx,uU,T,vm,salt);touchSub(lay.U,nx,ny,SUB);
    }   // occlusion & corner bevels reach the neighbours
    lset(foodList,foodAt,i,sim.fAmt[i]>0);lset(rootList,rootAt,i,sim.roots[i]===1&&i>=G*W);
    if(ovU){ovCellU(i,ovU[i],lay.oU.img.data,T);touch(lay.oU,x,y)}   // a fresh tunnel cell can hold water or join a heated chamber
  }
}
/* ---- overlays ---- */
const OS=[[176,124,255],[70,160,255],[255,206,64],[255,64,48]];
function ovCellS(i,v,d){
  const p=i*4;if(!v){d[p+3]=0;return}
  let keep=1,r=0,g=0,b=0;
  for(let k=0;k<4;k++){const t=((v>>>(k*8))&255)/255;if(!t)continue;const C=OS[k];r=r*(1-t)+C[0]*t;g=g*(1-t)+C[1]*t;b=b*(1-t)+C[2]*t;keep*=1-t}
  const a=1-keep;d[p]=r/a;d[p+1]=g/a;d[p+2]=b/a;d[p+3]=a*255+.5;
}
let heatT=null,heatOn=false;
function ovCellU(i,w,d,T){
  const p=i*4;if((i/sim.W|0)<G||sim.soil[i]!==0){d[p+3]=0;return}
  let keep=1,r=0,g=0,b=0;const add=(C,t)=>{r=r*(1-t)+C[0]*t;g=g*(1-t)+C[1]*t;b=b*(1-t)+C[2]*t;keep*=1-t};
  const c=sim.cham[i];
  if(heatOn&&c>=0&&heatT&&heatT[c]!=null){const dT=heatT[c]-27,h=clamp(Math.abs(dT)/12,0,.55);if(h>0)add(dT>0?[255,110,50]:[150,90,230],h)}
  if(w)add(T.water,w/255*.85);
  if(i===sim.entI&&sim.col.plugged)add(T.plug,1);
  if(keep>=1){d[p+3]=0;return}
  const a=1-keep;d[p]=r/a;d[p+1]=g/a;d[p+2]=b/a;d[p+3]=a*255+.5;
}
let ovS=null,ovU=null,plugNow=null;
/* v1.7: the underground water level of cell i (0-255, from the last overlay pull), for ripples round wading ants */
export const waterAt=i=>ovU?ovU[i]:0;
function pullOverlay(v){
  const o=src.overlay(v);if(!o)return;
  const N=lay.N,L=v==='S'?lay.oS:lay.oU,d=L.img.data,T=SpriteManager.tiles,W=sim.W;
  if(v==='S'){ovS=o.d;if(!o.list){for(let i=0;i<N;i++)ovCellS(i,ovS[i],d);all(L)}else for(const i of o.list){ovCellS(i,ovS[i],d);touch(L,i%W,(i/W)|0)}}
  else{ovU=o.d;if(!o.list){for(let i=0;i<N;i++)ovCellU(i,ovU[i],d,T);all(L)}else for(const i of o.list){ovCellU(i,ovU[i],d,T);touch(L,i%W,(i/W)|0)}}
}
/* heat tint: whole chambers, redrawn when a chamber's temperature has moved by a tenth of a degree */
function heatPass(){
  const on=!!S.overlay,t=src.temps(),pl=!!(sim.col&&sim.col.plugged);
  let ch=on!==heatOn||pl!==plugNow||!heatT||!t||heatT.length!==t.length;
  if(!ch)for(let j=0;j<t.length;j++)if(Math.abs(t[j]-heatT[j])>.1){ch=true;break}
  if(!ch)return;
  heatOn=on;heatT=t?t.slice():null;plugNow=pl;
  const d=lay.oU.img.data,T=SpriteManager.tiles,W=sim.W;
  for(const h of sim.CH)for(const i of h.cells){ovCellU(i,ovU?ovU[i]:0,d,T);touch(lay.oU,i%W,(i/W)|0)}
  ovCellU(sim.entI,ovU?ovU[sim.entI]:0,d,T);touch(lay.oU,sim.entI%W,(sim.entI/W)|0);
}
/* sky rows above the cross-section: light, rain, the mound's hump; cheap (G rows), redrawn when they change.
   v1.7: two layers. lay.sky is the backdrop (a gradient per biome: indigo night, peach-gold dawn, rose-amber dusk, a
   clear blue day, pale azure over the desert, humid teal over the jungle); lay.skyFg is the ground in front of it (the
   mound with a lit rim and a dark entrance throat, the grass line), so render.js can put the sun, moon and stars between. */
const SKYDAY={forest:[[92,156,222],[184,218,238]],desert:[[128,176,224],[226,228,212]],jungle:[[64,142,156],[172,214,196]]};
const NIGHT=[[12,14,38],[38,38,78]],DAWN=[[226,150,128],[255,206,140]],DUSK=[[176,98,116],[250,160,92]],RAIN=[118,126,138];
let skyKey='';
export function skyState(){
  const L=sim.col.light,dl=clamp((L-.4)/.6,0,1),warm=L<.985?clamp(1-Math.abs(L-.76)/.2,0,1):0,dawn=Math.cos(Math.PI*2*sim.simT/240+.3)>0;
  return{dl,warm,dawn,rn:sim.col.rain*.6,mh:Math.min(G-1.5,Math.sqrt(sim.col.mound||0)*.45)};
}
function sky(){
  const T=SpriteManager.tiles,{dl,warm,dawn,rn,mh}=skyState(),bi=sim.col.biome,pl=!!sim.col.plugged;
  const sub=SUB,W=sim.W,SW=W*sub,GH=G*sub;
  const key=`${dl.toFixed(2)}|${warm.toFixed(2)}|${dawn}|${rn.toFixed(2)}|${mh.toFixed(2)}|${W}|${sub}|${bi}|${pl}|${sim.ex}|${sim.ey}`;
  if(key===skyKey&&tilesNow===T)return;skyKey=key;
  const uSky=lay.sky.u32,uFg=lay.skyFg.u32,D=SKYDAY[bi]||SKYDAY.forest,WM=dawn?DAWN:DUSK,lt=.62+.38*dl;
  /* smooth sub-cell sky gradient across G*SUB rows */
  for(let py=0;py<GH;py++){
    const t=py/(GH-1),wt=warm*(.3+.45*t);
    const r=mix(mix(mix(mix(NIGHT[0][0],NIGHT[1][0],t),mix(D[0][0],D[1][0],t),dl),mix(WM[0][0],WM[1][0],t),wt),RAIN[0],rn);
    const g=mix(mix(mix(mix(NIGHT[0][1],NIGHT[1][1],t),mix(D[0][1],D[1][1],t),dl),mix(WM[0][1],WM[1][1],t),wt),RAIN[1],rn);
    const b=mix(mix(mix(mix(NIGHT[0][2],NIGHT[1][2],t),mix(D[0][2],D[1][2],t),dl),mix(WM[0][2],WM[1][2],t),wt),RAIN[2],rn);
    uSky.fill(pack(r,g,b),py*SW,(py+1)*SW);
  }
  uFg.fill(0);
  const sh=(C,m)=>[C[0]*m,C[1]*m,C[2]*m],gLt=.6+.4*dl;
  const mound=sh(T.mound,lt),rimL=sh(T.mound,Math.min(1.4,lt*1.26)),rimR=sh(T.mound,Math.min(1.28,lt*1.14));
  const grass=sh(T.grass,gLt),grassHi=sh(T.grass,Math.min(1.3,gLt*1.18)),grassLo=sh(T.grass,gLt*.78);
  const sandBase=sh(T.litter[0],.55+.45*dl),throat=[T.tunnel[0]*.68,T.tunnel[1]*.66,T.tunnel[2]*.64],plug=sh(T.plug,lt);
  const exC=sim.ex+.5,halfW=mh*2+1.5,th=Math.max(1,mh*.94),mo=BIO().moss,rowOff=sim.ey*W,tA=sim.tA,salt=seedSalt();
  const invSub=1/sub;
  for(let px=0;px<SW;px++){
    const wx=(px+.5)*invSub,dx=Math.abs(wx-exC),u=dx/halfW,hh=u<1?mh*(1-u*u):0;
    const cx=(px*invSub)|0,isM=tA?tA[rowOff+cx]>mo:true,gh=hashU(px,91,salt);
    let grassH;
    if(bi==='desert'){
      grassH=1+((isM||(gh&7)<2)?1:0)+((sub===3&&isM&&(gh&15)===0)?1:0);
    }else if(bi==='jungle'){
      grassH=sub===3?(isM?3+((gh&3)===0?1:0):2+(gh&1)):(isM?2+(gh&1):2);
    }else{
      grassH=sub===3?(isM?2+((gh%3)===0?2:(gh&1)):1+(gh&1)+((gh&4)?1:0)):(isM?2+((gh&3)===0?1:0):1+(gh&1));
    }
    const maxH=Math.max(hh*sub,dx<=.52?th*sub:0,grassH);
    const topPy=Math.max(0,GH-Math.ceil(maxH)-1);
    for(let py=topPy;py<GH;py++){
      const hCell=(GH-.5-py)*invSub,idx=py*SW+px;
      const tw=.52-.2*clamp(hCell/Math.max(.8,th),0,1);
      if(dx<=tw&&hCell<=th){
        if(pl){
          const mg=((hashU(px,py,salt+59)&15)-7.5)*.7,pc=hCell+invSub>th?sh(plug,1.18):sh(plug,.84);
          uFg[idx]=pack(pc[0]+mg,pc[1]+mg*.9,pc[2]+mg*.8);
        }else{
          const tf=clamp(hCell/Math.max(.8,th),0,1);
          let mul=.92-.38*tf;
          if(dx>tw-.16)mul*=.78;
          const tg=((hashU(px,py,salt+61)&7)-3.5)*.5;
          uFg[idx]=pack(mix(T.tunnel[0],throat[0],tf)*mul+tg,mix(T.tunnel[1],throat[1],tf)*mul+tg*.9,mix(T.tunnel[2],throat[2],tf)*mul+tg*.8);
        }
        continue;
      }
      if(hCell<=hh){
        const isRim=hCell+invSub>hh,mg=((hashU(px,py,salt+53)&15)-7.5)*.9;
        if(isRim){
          const rc=wx<=exC?rimL:rimR;
          uFg[idx]=pack(rc[0]+mg*.7,rc[1]+mg*.6,rc[2]+mg*.5);
        }else{
          const frac=hCell/Math.max(.1,hh);
          let sm=frac<.42?.84+.16*(frac/.42):1;
          if(wx>exC+.5)sm*=.93;
          uFg[idx]=pack(mound[0]*sm+mg,mound[1]*sm+mg*.9,mound[2]*sm+mg*.75);
        }
        continue;
      }
      const fromBot=GH-py;
      if(fromBot<=grassH&&dx>.5){
        const gHash=((hashU(px,py,salt+71)&15)-7.5)*.8;
        if(bi==='desert'&&fromBot===1&&!isM){
          uFg[idx]=pack(sandBase[0]+gHash,sandBase[1]+gHash*.9,sandBase[2]+gHash*.7);
        }else{
          const gc=fromBot===grassH&&grassH>=2?grassHi:fromBot===1?grassLo:grass;
          uFg[idx]=pack(gc[0]+gHash*.7,gc[1]+gHash,gc[2]+gHash*.6);
        }
      }
    }
  }
  all(lay.sky);flush(lay.sky);all(lay.skyFg);flush(lay.skyFg);
}
/* once per frame, before drawing view v: bring the layers up to date (terrain and overlays at most 10 times a second) */
export function syncLayers(v,now){
  if(!src||!sim.W)return;
  if(lay.W!==sim.W||lay.H!==sim.H||lay.N!==sim.N){realloc();src.reset();lastPull=-1e9;lastOv.S=lastOv.U=-1e9;ovS=ovU=null;heatT=null;skyKey=''}
  const T=SpriteManager.tiles,full=tilesNow!==T||moistNow!==S.moist||paintV!==paintVersion;
  /* terrain: once per RATE for both views (split view calls this twice a frame, the second call finds nothing to do) */
  if(now-lastPull>=RATE||pend[v]||full||ovNow!==S.overlay){
    lastPull=now;
    const list=src.terrain();
    if(!list||full){fullTerrain();if(ovU)pullOverlay('U')}else if(list.length)dirtyTerrain(list);
    {const ch=src.ug?src.ug():[];   // v1.5: buried things seen or gone since the last pull: their soil hint changes
      if(ch===null){ugHintsAll();fullTerrain()}else if(ch.length){const T2=SpriteManager.tiles,uU=lay.U.u32,vm=1-S.moist/100*.25,salt=seedSalt();
        for(const id of ch){const it=sim.ug[id];if(!it)continue;ugHintItem(it);ugCells(it,(i,x,y)=>{if(sim.soil[i]>=1&&sim.soil[i]<=4)paintCell(i);cellU(i,uU,T2,vm,salt);touchSub(lay.U,x,y,SUB)})}}}
    if(ovNow!==S.overlay){ovNow=S.overlay;pend.S=pend.U=true}
  }
  /* overlays: per view, so both are kept fresh when both are on screen */
  if(now-lastOv[v]>=RATE||pend[v]){
    lastOv[v]=now;pend[v]=false;
    if(v==='S'&&S.overlay)pullOverlay('S');
    if(v==='U'){pullOverlay('U');heatPass()}
  }
  flush(lay.S);flush(lay.U);flush(lay.oS);flush(lay.oU);
  if(v==='U')sky();
}
export const forceSync=()=>{pend.S=pend.U=true};
