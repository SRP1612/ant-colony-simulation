/* Terrain colour buffers (from the noise layers and soil strata) and the offscreen canvases they are drawn into. */
import {G} from '../config.js';
import {SpriteManager} from './sprites.js';
import {BIO,sim} from '../sim/state.js';
import {clamp,mix} from '../util/math.js';
export let terr;
export let uterr;
export let offS,octS,imgS,offU,octU,imgU;
export function paintSurface(){
  const T=SpriteManager.tiles,mo=BIO().moss;
  for(let i=0;i<sim.N;i++){
    const a=sim.tA[i],b=sim.tB[i],v=sim.tV[i];let c;
    if(a>mo){const t=clamp((a-mo)*4,0,1);c=[mix(T.moss[0][0],T.moss[1][0],t),mix(T.moss[0][1],T.moss[1][1],t),mix(T.moss[0][2],T.moss[1][2],t)]}
    else c=[mix(T.litter[0][0],T.litter[1][0],b),mix(T.litter[0][1],T.litter[1][1],b),mix(T.litter[0][2],T.litter[1][2],b)];
    terr[i*3]=c[0]*v;terr[i*3+1]=c[1]*v;terr[i*3+2]=c[2]*v;
  }
}
export function paintUnder(){for(let i=G*sim.W;i<sim.N;i++){const s=sim.soil[i];if(s>=1&&s<=4)paintCell(i)}}
export function paintCell(i){const T=SpriteManager.tiles,c=T.strata[sim.soil[i]],v=sim.uV[i];if(sim.roots&&sim.roots[i]===2){const r=T.rock,t=(i/sim.W|0)%2?.55:.42;uterr[i*3]=mix(c[0],r[0],t)*v*.85;uterr[i*3+1]=mix(c[1],r[1],t)*v*.85;uterr[i*3+2]=mix(c[2],r[2],t)*v*.85;return}uterr[i*3]=c[0]*v;uterr[i*3+1]=c[1]*v;uterr[i*3+2]=c[2]*v}   // rubble pillars read as packed grey stone
export function allocPaint(){terr=new Uint8ClampedArray(sim.N*3);uterr=new Uint8ClampedArray(sim.N*3)}
export function makeOffscreen(){
  offS=document.createElement('canvas');offS.width=sim.W;offS.height=sim.H;octS=offS.getContext('2d');imgS=octS.createImageData(sim.W,sim.H);
  offU=document.createElement('canvas');offU.width=sim.W;offU.height=sim.H;octU=offU.getContext('2d');imgU=octU.createImageData(sim.W,sim.H);
}
