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
/* v1.7.1: a frame is full (everything) or partial: only what the page draws in a single view (opt.view 'S' or 'U').
   A partial frame carries that layer's ants (in sim.ants order), plus the inspected ant or rival wherever it is, and
   only the lists drawn on that layer: on the surface no corpses, root food, worms, repletes or sprouts; underground no
   rivals, aphids, body marks, beetles, spiders, pits, webs or beacon. A list the inspected creature is in always goes.
   The page keeps what a partial frame leaves out as the last full frame had it, so sim.ants still holds every ant (the
   other layer's a moment old: host.js sends a full frame at least 4 times a second, and for a while after the view
   changes, as the flip animation still shows the old layer). Brood and the warm/cool spots always go (small, and the
   page reads their counts in either view). h.inc says which optional parts are in (INC bits). */
export const INC={rivals:1,aphids:2,corpses:4,sdec:8,uFood:16,S:32,U:64};
const SURF={rival:1,beetle:1,spider:1,pit:1,web:1},UNDER={worm:1,replete:1};
/* worker: fills buf (growing it if needed) and returns {buf, h}; opt {view, kind, id, full} (kind/id: the inspected) */
export function packFrame(buf,extra,opt){
  const s=sim,need=frameBytes();if(!buf||buf.byteLength<need)buf=new ArrayBuffer(Math.ceil(need*1.5/4)*4);
  const F=new Float32Array(buf),I=new Int32Array(buf);let o=0;
  const v=opt&&!opt.full&&(opt.view==='S'||opt.view==='U')?opt.view:null,ik=opt&&opt.kind,iid=opt&&opt.id;
  const wS=!v||v==='S'||SURF[ik]===1,wU=!v||v==='U'||UNDER[ik]===1;   // which layer's lists go
  let na=0,nr=0;
  if(!v){for(const a of s.ants){packAnt(F,I,o,a);o+=AW}na=s.ants.length}
  else{const pin=ik==='ant'?iid:-1;for(const a of s.ants)if(a.L===v||a.id===pin){packAnt(F,I,o,a);o+=AW;na++}}
  const rv=!v||v==='S'||ik==='rival';
  if(rv){for(const r of s.rivals){packAnt(F,I,o,r);o+=AW}nr=s.rivals.length}
  for(const b of s.brood){I[o]=b.x|b.y<<16;I[o+1]=b.stage|(b.carried?4:0)|(b.alate?8:0);o+=BW}
  const np=wS?s.aphids.length:0,nc=wU?s.corpses.length:0,nd=wS?s.sdec.length:0,nu=wU?s.uFood.length:0;
  if(wS)for(const p of s.aphids){F[o]=p.x;F[o+1]=p.y;F[o+2]=p.hd;o+=PW}
  if(wU)for(const c of s.corpses){I[o]=c.x|c.y<<16;o+=CW}
  if(wS)for(const d of s.sdec){F[o]=d.x;F[o+1]=d.y;o+=DW}
  if(wU)for(const u of s.uFood){I[o]=u.x|u.y<<16;I[o+1]=(u.k==='meat'?1:0)|(u.amt|0)<<8;o+=UW}
  const col={};for(const k of COLF)col[k]=k==='queenE'?(s.col.queen?s.col.queen.energy:0):s.col[k];
  const h={n:[na,nr,s.brood.length,np,nc,nd,nu],part:v,inc:(rv?INC.rivals:0)|(wS?INC.aphids|INC.sdec|INC.S:0)|(wU?INC.corpses|INC.uFood|INC.U:0),
    simT:s.simT,tickN:s.tickN,digT:s.digT,dprog:s.digT>=0?s.dprog[s.digT]:0,col,rival:{x:s.rival.x,y:s.rival.y,defeated:!!s.rival.defeated},
    spots:s.spots.map(p=>({x:p.x,y:p.y,k:p.k,t:p.t})),...extra};
  if(wS){
    h.beetles=s.beetles.map(b=>({kind:'beetle',id:b.id,x:b.x,y:b.y,ang:b.ang,hp:b.hp,maxhp:b.maxhp,L:'S'}));
    h.spiders=s.spiders.map(o=>({kind:'spider',id:o.id,x:o.x,y:o.y,ang:o.ang,st:o.st,hp:o.hp,maxhp:o.maxhp,L:'S',mv:o.mv}));
    h.pits=s.pits.map(p=>({kind:'pit',id:p.id,x:p.x,y:p.y,r:p.r,fill:p.fill,known:p.known,L:'S'}));
    h.webs=s.webs.map(w=>({kind:'web',id:w.id,x:w.x,y:w.y,t:w.t,hp:w.hp}));
    h.beacon=s.beacon?{...s.beacon}:null;
  }
  if(wU){
    h.worms=s.worms.map(w=>({kind:'worm',id:w.id,x:w.x,y:w.y,ang:w.ang,exposed:w.exposed,hp:w.hp,maxhp:w.maxhp,L:'U'}));
    h.repletes=(s.repletes||[]).map(r=>({kind:'replete',id:r.id,x:r.x,y:r.y,ch:r.ch,amt:r.amt,max:r.max,L:'U'}));   // v1.7
    h.sprouts=(s.sprouts||[]).map(p=>({x:p.x,y:p.y}));
  }
  return{buf,h};
}
/* ---- page side ----
   v1.7.1: ants and rivals are mirrored into pooled objects, overwritten in place by position each frame (no lookup by
   id, no sweep). Each layer has its own pool, so a partial frame rewrites only its layer's. The one ant (or rival) the
   inspector holds is pinned (setInspected, from bridge.js): it is taken out of the pools, so no other ant is ever written
   into it, and gets its own record each frame; when a frame doesn't carry it, it is gone (dead). Creatures keep one page
   object per id, as before. */
const pools={S:[],U:[],R:[]},outs={S:[],U:[]},objsBy={};
let pin=null,pinRiv=false,pinSeen=false;
function unpackAnt(F,I,o,a){
  const b=I[o+7];a.id=I[o+6];a.x=F[o];a.y=F[o+1];a.ang=F[o+2];a.age=F[o+3];a.energy=F[o+4];a.fz=F[o+5];
  a.L=b&1?'U':'S';a.role=ROLES[(b>>1)&15];a.caste=CASTES[(b>>5)&3];a.carry=(b>>7)&7;a.ck=CKS[(b>>10)&7];a.cq=b&1<<21?2:1;a.mv=b&1<<13?1:0;
  a.held=b&1<<14?1:0;a.snip=b&1<<15?1:0;a.tend=b&1<<16?1:0;a.st=b&1<<17?'fly':b&1<<22?'home':'';a.trapT=b&1<<18?1:0;a.raid=b&1<<19?1:0;a.rival=!!(b&1<<20);a.cstage=(b>>23)&3;
  a.dead=false;return a;
}
const mk=()=>({id:0,x:0,y:0,ang:0,age:0,energy:0,fz:0,L:'S',role:'',caste:'',carry:0,ck:'',cq:1,mv:0,held:0,snip:0,tend:0,st:'',trapT:0,raid:0,rival:false,cstage:0,dead:false});
/* the ant or rival record at o: the pinned object when it is the inspected one, else the next pooled object of its kind */
function slot(F,I,o,riv,at){
  if(pin&&pinRiv===riv&&I[o+6]===pin.id){pinSeen=true;return unpackAnt(F,I,o,pin)}
  const P=riv?pools.R:I[o+7]&1?pools.U:pools.S;if(P.length<=at)P.push(mk());return unpackAnt(F,I,o,P[at]);
}
/* the inspector now holds o (null: nothing): pins it if it is one of the pooled ants or rivals */
export function setInspected(o){
  if(o===pin)return;pin=null;pinSeen=false;
  if(!o||o.kind)return;   // creatures (beetles, spiders, ...) already keep one object per id
  for(const P of [pools.S,pools.U,pools.R]){const k=P.indexOf(o);if(k>=0)P[k]=mk()}   // the pool never writes another ant into it
  pin=o;pinRiv=!!o.rival;pinSeen=true;
}
/* creatures (few): same page object per id, fields copied over; ones gone since the last time their list came are dead */
let stamp=0;
function keep(name,list,src){
  const m0=objsBy[name]||(objsBy[name]=new Map());list.length=0;stamp++;
  for(const o of src){const key=o.id;let m=m0.get(key);if(!m){m={};m0.set(key,m)}Object.assign(m,o);m._s=stamp;m.dead=false;list.push(m)}
  for(const [k,m] of m0)if(m._s!==stamp){m.dead=true;m0.delete(k)}
}
function pool(list,n,make){while(list.length<n)list.push(make());list.length=n;return list}
export function unpackFrame(buf,h){
  const s=sim,F=new Float32Array(buf),I=new Int32Array(buf),[na,nr,nb,np,nc,nd,nu]=h.n,part=h.part||null,inc=h.inc??127;let o=0;
  if(!Array.isArray(s.ants))s.ants=[];if(!Array.isArray(s.rivals))s.rivals=[];
  pinSeen=false;
  /* ants: each layer's list is rebuilt from the records, except the layer a partial frame leaves out (kept as it was;
     the only record from that layer is the inspected ant's) */
  const kept=part==='S'?'U':part==='U'?'S':null,at={S:0,U:0},len={S:0,U:0};
  for(let k=0;k<na;k++,o+=AW){
    const L=I[o+7]&1?'U':'S';
    if(L===kept){if(pin&&!pinRiv&&I[o+6]===pin.id){unpackAnt(F,I,o,pin);pinSeen=true}continue}
    const a=slot(F,I,o,false,at[L]);if(a!==pin)at[L]++;outs[L][len[L]++]=a;
  }
  for(const L of ['S','U'])if(L!==kept){const l=outs[L];for(let k=len[L];k<l.length;k++)l[k]=null;l.length=len[L]}
  if(kept&&pin&&!pinRiv){const K=outs[kept],j=K.indexOf(pin);   // the inspected ant in the kept list: only while it is alive on that layer
    if(pinSeen&&pin.L===kept){if(j<0)K.push(pin)}else if(j>=0)K.splice(j,1)}
  {const A=s.ants,oS=outs.S,oU=outs.U;let n=0;A.length=oS.length+oU.length;for(const a of oS)A[n++]=a;for(const a of oU)A[n++]=a}
  if(inc&INC.rivals){let iR=0;s.rivals.length=nr;for(let k=0;k<nr;k++,o+=AW){const r=slot(F,I,o,true,iR);if(r!==pin)iR++;s.rivals[k]=r}}
  if(pin&&!pinSeen&&(!pinRiv||inc&INC.rivals))pin.dead=true;   // not in a frame that would have carried it: gone
  pool(s.brood,nb,()=>({}));for(let k=0;k<nb;k++){const b=s.brood[k],v=I[o],f=I[o+1];b.x=v&0xffff;b.y=v>>>16;b.stage=f&3;b.carried=!!(f&4);b.alate=!!(f&8);o+=BW}
  if(inc&INC.aphids){pool(s.aphids,np,()=>({}));for(let k=0;k<np;k++){const p=s.aphids[k];p.x=F[o];p.y=F[o+1];p.hd=F[o+2];o+=PW}}
  if(inc&INC.corpses){pool(s.corpses,nc,()=>({}));for(let k=0;k<nc;k++){const c=s.corpses[k],v=I[o];c.x=v&0xffff;c.y=v>>>16;o+=CW}}
  if(inc&INC.sdec){pool(s.sdec,nd,()=>({}));for(let k=0;k<nd;k++){const d=s.sdec[k];d.x=F[o];d.y=F[o+1];o+=DW}}
  if(inc&INC.uFood){pool(s.uFood,nu,()=>({}));for(let k=0;k<nu;k++){const u=s.uFood[k],v=I[o],f=I[o+1];u.x=v&0xffff;u.y=v>>>16;u.k=f&1?'meat':'honeydew';u.amt=f>>8;o+=UW}}
  if(inc&INC.S){keep('beetle',s.beetles,h.beetles||[]);keep('spider',s.spiders,h.spiders||[]);keep('pit',s.pits,h.pits||[]);keep('web',s.webs,h.webs||[]);s.beacon=h.beacon||null}
  if(inc&INC.U){keep('worm',s.worms,h.worms||[]);if(!Array.isArray(s.repletes))s.repletes=[];keep('replete',s.repletes,h.repletes||[]);   // v1.7
    const sp=h.sprouts||[];if(!Array.isArray(s.sprouts))s.sprouts=[];pool(s.sprouts,sp.length,()=>({}));for(let k=0;k<sp.length;k++){s.sprouts[k].x=sp[k].x;s.sprouts[k].y=sp[k].y}}
  s.spots=h.spots;s.simT=h.simT;s.tickN=h.tickN;s.digT=h.digT;s.dprogV=h.dprog;
  if(s.col){Object.assign(s.col,h.col);if(s.col.queen)s.col.queen.energy=h.col.queenE}
  if(s.rival)Object.assign(s.rival,h.rival);
}
export function resetMirror(){pools.S.length=0;pools.U.length=0;pools.R.length=0;outs.S.length=0;outs.U.length=0;for(const k in objsBy)objsBy[k].clear();pin=null;pinSeen=false;sim.repletes=[];sim.sprouts=[];sim.beacon=null}
