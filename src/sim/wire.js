/* The render snapshot the worker ships to the page each frame: one ArrayBuffer (transferred, then handed back, so two
   buffers take turns and nothing is allocated per frame) with fixed-size records, plus a small header object.
   packFrame() runs in the worker and reads the real sim; unpackFrame() runs on the page and fills the page's copy of
   `sim` (state.js), so the renderer and the UI read the same names in both modes. Ants and rivals keep the same page
   object for the same id from frame to frame (the inspector holds on to one); brood, aphids and the like are pooled. */
import {sim} from './state.js';
export const ROLES=['queen','nurse','excavator','forager','scout','soldier','alate','rival_worker','rival_soldier'];
export const CASTES=['minor','major','queen','alate'];
export const CKS=['','seed','berry','meat','leaf','cactus_fruit','honeydew'];
const RI=Object.fromEntries(ROLES.map((r,i)=>[r,i])),CI=Object.fromEntries(CASTES.map((r,i)=>[r,i])),KI=Object.fromEntries(CKS.map((r,i)=>[r,i]));
/* words (32-bit) per record */
const AW=8,BW=2,PW=3,CW=1,DW=2,UW=2;
/* the per-frame part of col: what the renderer, the HUD and the sounds read every frame */
const COLF=['wet','rain','light','plugged','season','temp','mound','biome','species','food','leaf','garden','midden','disease','pref','queenE','sandbox','repleteFood'];   // v1.7: sandbox, repleteFood
export function frameBytes(){const s=sim;return 4*(AW*(s.ants.length+s.rivals.length)+BW*s.brood.length+PW*s.aphids.length+CW*s.corpses.length+DW*s.sdec.length+UW*s.uFood.length)+64}
/* bit 23-24 (v1.7): the stage of carried brood (0 egg, 1 larva, 2 pupa) while carry is 3 */
function packAnt(F,I,o,a){
  const cst=a.carry===3?(a.item?a.item.stage:(a.cstage||0)):0;
  F[o]=a.x;F[o+1]=a.y;F[o+2]=a.ang;F[o+3]=a.age||0;F[o+4]=a.energy??1;F[o+5]=a.fz||0;I[o+6]=a.id|0;
  I[o+7]=(a.L==='U'?1:0)|(RI[a.role]??3)<<1|(CI[a.caste]??0)<<5|(a.carry&7)<<7|(KI[a.ck]??0)<<10|(a.mv?1<<13:0)|(a.held>0?1<<14:0)|(a.snip>0?1<<15:0)|(a.tend>0?1<<16:0)
    |(a.st==='fly'?1<<17:0)|(a.trapT>0?1<<18:0)|(a.raid?1<<19:0)|(a.rival?1<<20:0)|(a.cq>1?1<<21:0)|(a.st==='home'?1<<22:0)|(cst&3)<<23;
}
/* worker: fills buf (growing it if needed) and returns {buf, h} */
export function packFrame(buf,extra){
  const s=sim,need=frameBytes();if(!buf||buf.byteLength<need)buf=new ArrayBuffer(Math.ceil(need*1.5/4)*4);
  const F=new Float32Array(buf),I=new Int32Array(buf);let o=0;
  for(const a of s.ants){packAnt(F,I,o,a);o+=AW}
  for(const r of s.rivals){packAnt(F,I,o,r);o+=AW}
  for(const b of s.brood){I[o]=b.x|b.y<<16;I[o+1]=b.stage|(b.carried?4:0)|(b.alate?8:0);o+=BW}
  for(const p of s.aphids){F[o]=p.x;F[o+1]=p.y;F[o+2]=p.hd;o+=PW}
  for(const c of s.corpses){I[o]=c.x|c.y<<16;o+=CW}
  for(const d of s.sdec){F[o]=d.x;F[o+1]=d.y;o+=DW}
  for(const u of s.uFood){I[o]=u.x|u.y<<16;I[o+1]=(u.k==='meat'?1:0)|(u.amt|0)<<8;o+=UW}
  const col={};for(const k of COLF)col[k]=k==='queenE'?(s.col.queen?s.col.queen.energy:0):s.col[k];
  const h={n:[s.ants.length,s.rivals.length,s.brood.length,s.aphids.length,s.corpses.length,s.sdec.length,s.uFood.length],
    simT:s.simT,tickN:s.tickN,digT:s.digT,dprog:s.digT>=0?s.dprog[s.digT]:0,col,rival:{x:s.rival.x,y:s.rival.y,defeated:!!s.rival.defeated},
    beetles:s.beetles.map(b=>({kind:'beetle',id:b.id,x:b.x,y:b.y,ang:b.ang,hp:b.hp,maxhp:b.maxhp,L:'S'})),
    spiders:s.spiders.map(o=>({kind:'spider',id:o.id,x:o.x,y:o.y,ang:o.ang,st:o.st,hp:o.hp,maxhp:o.maxhp,L:'S',mv:o.mv})),
    pits:s.pits.map(p=>({kind:'pit',id:p.id,x:p.x,y:p.y,r:p.r,fill:p.fill,known:p.known,L:'S'})),
    webs:s.webs.map(w=>({kind:'web',id:w.id,x:w.x,y:w.y,t:w.t,hp:w.hp})),
    worms:s.worms.map(w=>({kind:'worm',id:w.id,x:w.x,y:w.y,ang:w.ang,exposed:w.exposed,hp:w.hp,maxhp:w.maxhp,L:'U'})),
    spots:s.spots.map(p=>({x:p.x,y:p.y,k:p.k,t:p.t})),
    repletes:(s.repletes||[]).map(r=>({kind:'replete',id:r.id,x:r.x,y:r.y,ch:r.ch,amt:r.amt,max:r.max,L:'U'})),   // v1.7
    sprouts:(s.sprouts||[]).map(p=>({x:p.x,y:p.y})),beacon:s.beacon?{...s.beacon}:null,...extra};
  return{buf,h};
}
/* ---- page side ---- */
const antsById=new Map(),rivById=new Map(),objsById=new Map();let stamp=0;
function unpackAnt(F,I,o,map,isRiv){
  const id=I[o+6];let a=map.get(id);if(!a){a={id};map.set(id,a)}
  const b=I[o+7];a.x=F[o];a.y=F[o+1];a.ang=F[o+2];a.age=F[o+3];a.energy=F[o+4];a.fz=F[o+5];
  a.L=b&1?'U':'S';a.role=ROLES[(b>>1)&15];a.caste=CASTES[(b>>5)&3];a.carry=(b>>7)&7;a.ck=CKS[(b>>10)&7];a.cq=b&1<<21?2:1;a.mv=b&1<<13?1:0;
  a.held=b&1<<14?1:0;a.snip=b&1<<15?1:0;a.tend=b&1<<16?1:0;a.st=b&1<<17?'fly':b&1<<22?'home':'';a.trapT=b&1<<18?1:0;a.raid=b&1<<19?1:0;a.rival=!!(b&1<<20);a.cstage=(b>>23)&3;
  a._s=stamp;a.dead=false;return a;
}
function sweep(map){for(const [id,a] of map)if(a._s!==stamp){a.dead=true;map.delete(id)}}   // gone since the last frame
/* creatures (few): same page object per id, fields copied over */
function keep(list,src){list.length=0;for(const o of src){const key=o.kind+o.id;let m=objsById.get(key);if(!m){m={};objsById.set(key,m)}Object.assign(m,o);m._s=stamp;m.dead=false;list.push(m)}}
function pool(list,n,make){while(list.length<n)list.push(make());list.length=n;return list}
export function unpackFrame(buf,h){
  const s=sim,F=new Float32Array(buf),I=new Int32Array(buf),[na,nr,nb,np,nc,nd,nu]=h.n;let o=0;stamp++;
  if(!Array.isArray(s.ants))s.ants=[];if(!Array.isArray(s.rivals))s.rivals=[];
  s.ants.length=na;for(let k=0;k<na;k++){s.ants[k]=unpackAnt(F,I,o,antsById,false);o+=AW}
  s.rivals.length=nr;for(let k=0;k<nr;k++){s.rivals[k]=unpackAnt(F,I,o,rivById,true);o+=AW}
  sweep(antsById);sweep(rivById);
  pool(s.brood,nb,()=>({}));for(let k=0;k<nb;k++){const b=s.brood[k],v=I[o],f=I[o+1];b.x=v&0xffff;b.y=v>>>16;b.stage=f&3;b.carried=!!(f&4);b.alate=!!(f&8);o+=BW}
  pool(s.aphids,np,()=>({}));for(let k=0;k<np;k++){const p=s.aphids[k];p.x=F[o];p.y=F[o+1];p.hd=F[o+2];o+=PW}
  pool(s.corpses,nc,()=>({}));for(let k=0;k<nc;k++){const c=s.corpses[k],v=I[o];c.x=v&0xffff;c.y=v>>>16;o+=CW}
  pool(s.sdec,nd,()=>({}));for(let k=0;k<nd;k++){const d=s.sdec[k];d.x=F[o];d.y=F[o+1];o+=DW}
  pool(s.uFood,nu,()=>({}));for(let k=0;k<nu;k++){const u=s.uFood[k],v=I[o],f=I[o+1];u.x=v&0xffff;u.y=v>>>16;u.k=f&1?'meat':'honeydew';u.amt=f>>8;o+=UW}
  keep(s.beetles,h.beetles);keep(s.spiders,h.spiders);keep(s.pits,h.pits);keep(s.webs,h.webs);keep(s.worms,h.worms);
  if(!Array.isArray(s.repletes))s.repletes=[];keep(s.repletes,h.repletes||[]);   // v1.7
  {const sp=h.sprouts||[];if(!Array.isArray(s.sprouts))s.sprouts=[];pool(s.sprouts,sp.length,()=>({}));for(let k=0;k<sp.length;k++){s.sprouts[k].x=sp[k].x;s.sprouts[k].y=sp[k].y}}
  s.beacon=h.beacon||null;
  for(const [k,m] of objsById)if(m._s!==stamp){m.dead=true;objsById.delete(k)}
  s.spots=h.spots;s.simT=h.simT;s.tickN=h.tickN;s.digT=h.digT;s.dprogV=h.dprog;
  if(s.col){Object.assign(s.col,h.col);if(s.col.queen)s.col.queen.energy=h.col.queenE}
  if(s.rival)Object.assign(s.rival,h.rival);
}
export function resetMirror(){antsById.clear();rivById.clear();objsById.clear();sim.repletes=[];sim.sprouts=[];sim.beacon=null}
