/* v1.4: one uniform grid over the surface for neighbour queries: fights (encounters), and spiders looking for a lone
   forager (findPrey, preyLone). Cells of 3x3 tiles hold typed-array linked lists of surface ants, so a query looks at a
   few cells instead of every ant, and nothing is allocated per tick. Each cell keeps the ants in sim.ants order and
   remembers each ant's index then, so loops and tie-breaks visit ants in the same order the old full scans did. */
import {sim} from './state.js';
export const GC=3;
export const grid={gw:0,gh:0,head:new Int32Array(0),next:new Int32Array(0),item:[],slot:new Int32Array(0),stamp:-1};
/* rebuilds the grid from where the surface ants are now; `stamp` lets callers skip a rebuild when nothing has moved */
export function buildGrid(stamp){
  const g=grid,gw=Math.ceil(sim.W/GC)+1,gh=Math.ceil(sim.H/GC)+1,n=sim.ants.length;
  if(g.gw!==gw||g.gh!==gh||g.head.length!==gw*gh){g.gw=gw;g.gh=gh;g.head=new Int32Array(gw*gh)}
  g.head.fill(-1);
  if(g.next.length<n){g.next=new Int32Array(n*2);g.slot=new Int32Array(n*2)}
  let m=0;const it=g.item;
  for(let k=n-1;k>=0;k--){   // backwards, inserting at the head: each list ends up in sim.ants order
    const a=sim.ants[k];if(a.L!=='S')continue;
    const bx=(a.x/GC)|0,by=(a.y/GC)|0;if(bx<0||by<0||bx>=gw||by>=gh)continue;   // alates flying off the map
    const c=by*gw+bx;it[m]=a;g.slot[m]=k;g.next[m]=g.head[c];g.head[c]=m;m++;
  }
  for(let j=m;j<it.length;j++)it[j]=null;   // no stale links to dead ants
  g.stamp=stamp;
}
/* a new colony or a load: tick numbers start over, so a grid stamped earlier must not be taken for this tick's */
export function resetGrid(){grid.stamp=-1}
/* v1.7.1: Math.hypot(dx,dy) < r, > r and >= r, exactly as written, without the hypot in the hot loops. dx*dx+dy*dy
   and the hypot are both within a few ulps of the true distance (squared), so outside a band of 1e-9 round r^2 the
   squared distance gives the same answer; inside it, Math.hypot decides, as before. NaN, Infinity and 0 come out the
   same too. */
const LO=1-1e-9,HI=1+1e-9;
export function hypLT(dx,dy,r){const d2=dx*dx+dy*dy,r2=r*r;return d2<r2*LO?true:d2>r2*HI?false:Math.hypot(dx,dy)<r}
export function hypGT(dx,dy,r){const d2=dx*dx+dy*dy,r2=r*r;return d2>r2*HI?true:d2<r2*LO?false:Math.hypot(dx,dy)>r}
export function hypGE(dx,dy,r){const d2=dx*dx+dy*dy,r2=r*r;return d2>r2*HI?true:d2<r2*LO?false:Math.hypot(dx,dy)>=r}
/* the nearest of a few points by Math.hypot with ties to the first, as `d=Math.hypot(px-ax,py-ay);if(d<bd){bd=d;best=p}`
   from bd=bd0: near.start(ax,ay,bd0), then near.try(p,px,py) for each candidate in order; near.best is the winner and
   near.d() its distance, the very number the loop would have left in bd */
export const near={best:null,bd:0,bd2:0,ax:0,ay:0,bx:0,by:0,
  start(ax,ay,bd0){this.best=null;this.bd=bd0;this.bd2=bd0*bd0;this.ax=ax;this.ay=ay},
  try(p,px,py){const dx=px-this.ax,dy=py-this.ay,d2=dx*dx+dy*dy;
    if(d2>this.bd2*HI)return;                                        // farther: hypot can't be smaller
    if(d2<this.bd2*LO){this.best=p;this.bd=-1;this.bd2=d2;this.bx=px;this.by=py;return}   // nearer: its hypot is smaller (bd worked out when asked)
    const bd=this.d(),d=Math.hypot(dx,dy);if(d<bd){this.best=p;this.bd=d;this.bd2=d2;this.bx=px;this.by=py}},   // a near tie: exactly as before
  d(){if(this.bd<0)this.bd=Math.hypot(this.bx-this.ax,this.by-this.ay);return this.bd}};
/* the grid cell index for a position, or -1 off the grid */
export function cellAt(x,y){const bx=(x/GC)|0,by=(y/GC)|0;return bx<0||by<0||bx>=grid.gw||by>=grid.gh?-1:by*grid.gw+bx}
