/* What the page needs to redraw, worked out wherever the sim runs (on the page with no worker, in the worker otherwise).
   - terrain(): the cells whose terrain changed since the last call. It compares the grids with shadow copies, 32 bits at a
     time, so no sim code has to report its writes. null means "everything" (a new colony or a load: new arrays).
   - overlayS()/overlayU(): the surface pheromone overlay and the underground water, quantised to bytes, for the page's
     low-rate overlay layers. Cosmetic only: the sim never reads them back.
   Nothing here touches the page. */
import {pherActive,waterBits} from './fields.js';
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
/* v1.7.1: both overlays only work on the parts of the grid that can hold anything (fields.js keeps that per block of
   scent and per row segment of water). A part with nothing in it comes out as all 0, so it is skipped when this output
   buffer already holds 0 there, and zeroed once when it doesn't. Each output buffer remembers which of its parts may hold
   something other than 0 (callers keep two buffers and alternate). An output buffer seen for the first time, or a grid
   whose state is unknown (a new colony or a load), gets every cell, as before. The result is the same, cell for cell. */
const outNZ=new WeakMap();   // output buffer -> Uint8Array: its parts that may hold a nonzero value
function nzOf(out,n){let m=outNZ.get(out);if(!m||m.length!==n){m=new Uint8Array(n).fill(1);outNZ.set(out,m)}return m}
let pblk=null;
const cellS=(home,food,alarm,rFood,i)=>{
  const h=home[i],f=food[i],al=alarm[i],rf=rFood[i];
  if(h<=.01&&f<=.01&&al<=.01&&rf<=.05)return 0;
  return(rf>.05?q(rf,1,.5):0)|(h>.01?q(h,1.3,.72):0)<<8|(f>.01?q(f,1.1,.8):0)<<16|(al>.01?q(al,1.5,.85):0)<<24;
};
/* surface: per cell one u32 = 4 bytes of overlay strength (rival food, home, food, alarm), in the order they are drawn */
export function overlayS(out){
  const {home,food,alarm,rFood}=sim,N=sim.N,W=sim.W,H=sim.H;
  const nb=Math.ceil(W/16)*Math.ceil(H/16);if(!pblk||pblk.length<nb)pblk=new Uint8Array(nb);
  const pa=pherActive(pblk);
  if(!pa||out.length!==N){for(let i=0;i<N;i++)out[i]=cellS(home,food,alarm,rFood,i);outNZ.delete(out);return out}
  const {bw,bh,BS}=pa,nz=nzOf(out,bw*bh);
  for(let b=0;b<bw*bh;b++){
    const on=pblk[b];if(!on&&!nz[b])continue;
    const x0=(b%bw)*BS,y0=((b/bw)|0)*BS,x1=Math.min(W,x0+BS),y1=Math.min(H,y0+BS);let any=0;
    if(!on){for(let y=y0;y<y1;y++)out.fill(0,y*W+x0,y*W+x1);nz[b]=0;continue}
    for(let y=y0;y<y1;y++)for(let i=y*W+x0,e=y*W+x1;i<e;i++){const v=cellS(home,food,alarm,rFood,i);out[i]=v;any|=v}
    nz[b]=any?1:0;
  }
  return out;
}
/* underground: water depth per cell, 0..255 (only open cells hold water) */
export function overlayU(out){
  const w=sim.water,N=sim.N,W=sim.W,H=sim.H;
  if(out.length!==N){for(let i=0;i<N;i++){const v=w[i];out[i]=v>.0154?(v>=1/1.3?255:(v*1.3*255+.5)|0):0}return out}
  const u=waterBits(),BS=16,sbw=Math.ceil(W/BS),nz=nzOf(out,sbw*H);   // a segment of 16 cells whose bits are all 0 holds no water
  for(let y=0;y<H;y++)for(let sx=0;sx<sbw;sx++){
    const k=y*sbw+sx,i0=y*W+sx*BS,i1=y*W+Math.min(W,sx*BS+BS);
    let on=0;for(let i=i0;i<i1;i++)on|=u[i];if(!on&&!nz[k])continue;
    if(!on){out.fill(0,i0,i1);nz[k]=0;continue}
    let any=0;for(let i=i0;i<i1;i++){const v=w[i],o=v>.0154?(v>=1/1.3?255:(v*1.3*255+.5)|0):0;out[i]=o;any|=o}
    nz[k]=any?1:0;
  }
  return out;
}
