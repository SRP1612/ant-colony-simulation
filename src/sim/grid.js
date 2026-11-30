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
/* the grid cell index for a position, or -1 off the grid */
export function cellAt(x,y){const bx=(x/GC)|0,by=(y/GC)|0;return bx<0||by<0||bx>=grid.gw||by>=grid.gh?-1:by*grid.gw+bx}
