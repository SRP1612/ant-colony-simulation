/* What the page needs to redraw, worked out wherever the sim runs (on the page with no worker, in the worker otherwise).
   - terrain(): the cells whose terrain changed since the last call. It compares the grids with shadow copies, 32 bits at a
     time, so no sim code has to report its writes. null means "everything" (a new colony or a load: new arrays).
   - overlayS()/overlayU(): the surface pheromone overlay and the underground water, quantised to bytes, for the page's
     low-rate overlay layers. Cosmetic only: the sim never reads them back.
   Nothing here touches the page. */
import {sim} from './state.js';
export const TER=['soil','rock','roots','fQ','cham','fAmt','mound'];   // the grids the terrain layers are drawn from
export class Tracker{
  constructor(){this.refs=null;this.N=0}
  reset(){this.refs=null}
  terrain(){
    const N=sim.N;let full=!this.refs||this.N!==N;
    if(!full)for(const k of TER)if(this.refs[k]!==sim[k]||(sim[k].byteOffset&3)){full=true;break}
    if(full){
      this.N=N;this.refs={};this.sh={};this.w={};
      for(const k of TER){const g=sim[k];this.refs[k]=g;const s=g.slice();this.sh[k]=s;
        const nw=g.byteLength>>2;this.w[k]=g.byteOffset&3?null:[new Uint32Array(g.buffer,g.byteOffset,nw),new Uint32Array(s.buffer,0,nw),4/g.BYTES_PER_ELEMENT,nw]}
      this.mark=new Uint8Array(N);this.list=new Int32Array(N);return null;
    }
    let n=0;const mark=this.mark,list=this.list;
    for(const k of TER){
      const [a,b,per,nw]=this.w[k];
      for(let w=0;w<nw;w++)if(a[w]!==b[w]){b[w]=a[w];for(let j=w*per,e=j+per;j<e;j++)if(!mark[j]){mark[j]=1;list[n++]=j}}
      const g=sim[k],s=this.sh[k];for(let j=nw*per;j<N;j++)if(g[j]!==s[j]){s[j]=g[j];if(!mark[j]){mark[j]=1;list[n++]=j}}
    }
    for(let i=0;i<n;i++)mark[list[i]]=0;
    return list.subarray(0,n);
  }
}
/* 1-exp(-k*v) as a table over v in [0,16) at 1/64 steps: no Math.exp per cell */
const LUT=new Float32Array(1024);for(let i=0;i<1024;i++)LUT[i]=1-Math.exp(-i/64);
const q=(v,k,m)=>{const j=(v*k*64)|0;return((j>1023?1:LUT[j])*m*255+.5)|0};
/* surface: per cell one u32 = 4 bytes of overlay strength (rival food, home, food, alarm), in the order they are drawn */
export function overlayS(out){
  const {home,food,alarm,rFood}=sim,N=sim.N;
  for(let i=0;i<N;i++){
    const h=home[i],f=food[i],al=alarm[i],rf=rFood[i];
    if(h<=.01&&f<=.01&&al<=.01&&rf<=.05){out[i]=0;continue}
    out[i]=(rf>.05?q(rf,1,.5):0)|(h>.01?q(h,1.3,.72):0)<<8|(f>.01?q(f,1.1,.8):0)<<16|(al>.01?q(al,1.5,.85):0)<<24;
  }
  return out;
}
/* underground: water depth per cell, 0..255 (only open cells hold water) */
export function overlayU(out){
  const w=sim.water,N=sim.N;
  for(let i=0;i<N;i++){const v=w[i];out[i]=v>.0154?(v>=1/1.3?255:(v*1.3*255+.5)|0):0}
  return out;
}
