/* The page's line to the simulation. With no worker the sim runs on this page and `sim` (state.js) is the real thing;
   this module then works out the changes the map layers need, on the spot. (The worker transport plugs in here too.) */
import {chT} from './sim/colony.js';
import {sim} from './sim/state.js';
import {overlayS,overlayU,Tracker} from './sim/track.js';
/* the overlay grids, double-buffered so each pull can be compared with the last: a list of changed cells, or everything */
function ovPair(Ctor,fill){
  let a=null,b=null;
  return{reset(){a=b=null},pull(){
    const N=sim.N;if(!a||a.length!==N){a=new Ctor(N);b=null}
    fill(a);const cur=a;let list=null;
    if(b&&b.length===N){let n=0;const tmp=ovList(N);for(let i=0;i<N&&n<=N>>2;i++)if(cur[i]!==b[i])tmp[n++]=i;if(n<=N>>2)list=tmp.subarray(0,n)}
    a=b||new Ctor(N);b=cur;return{d:cur,list};
  }};
}
let ovBuf=null;const ovList=N=>ovBuf&&ovBuf.length>=N?ovBuf:(ovBuf=new Int32Array(N));
export const localSource=(()=>{
  const tr=new Tracker(),oS=ovPair(Uint32Array,overlayS),oU=ovPair(Uint8Array,overlayU);
  return{
    reset(){tr.reset();oS.reset();oU.reset()},
    terrain:()=>tr.terrain(),
    overlay:v=>(v==='S'?oS:oU).pull(),
    temps:()=>sim.CH.map((h,j)=>h.cells.length?chT(j):27)
  };
})();
export let source=localSource;
export const temps=()=>source.temps();
export const digProg=()=>sim.dprog&&sim.digT>=0?sim.dprog[sim.digT]:0;
