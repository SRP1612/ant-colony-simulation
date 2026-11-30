/* AudioManager: the built-in synthesiser, pack sounds, positional sound and the ambience beds. */
import {cams,kfit} from './render/camera.js';
import {sim} from './sim/state.js';
import {cv} from './ui/dom.js';
import {clamp} from './util/math.js';
import {page} from './view.js';
/* ===================== AudioManager =====================
   Built-in synthesiser: sounds arrive as short "recipes" in the asset pack (see the brief),
   or as recorded files via {"url": ...}. Silent until a pack supplies sounds. */
export const AudioManager={
  EVENTS:['dig','pick','drop','store','enter','exit','eat','lay','hatch','death','alarm','plug','unplug','rain','place','flip','skirmish','speed','carve','cavein','heat','milk','beetle','flight','snip','raid','worm','collapse',
    /* v1.3 */'fightStart','victory','spider','antlion','milestone','warning',
    /* v1.7 */'beacon','replete','sprout','chime'],
  /* v1.3 ambience beds (played by the soundscape engine): see handoff/v1.3_contract.md */
  AMB_KEYS:['forest','desert','jungle','underground','rain','night'],ambience:{},
  WAVES:['sine','square','triangle','sawtooth','noise'],
  CD:{snip:90,raid:900,worm:600,collapse:800,carve:90,milk:120,beetle:250,heat:150,cavein:300,skirmish:160,dig:110,pick:60,drop:80,store:80,enter:90,exit:90,eat:140,lay:200,hatch:150,death:150,
    alarm:700,rain:1200,place:60,flip:150,speed:60,plug:400,unplug:400,flight:1500,beacon:120,replete:250,sprout:400,chime:80},
  /* which half of the farm each event happens in: sounds from the half you aren't looking at are muffled */
  LAYER:{exit:'S',snip:'S',milk:'S',skirmish:'S',raid:'S',beetle:'S',flight:'S',dig:'U',store:'U',lay:'U',hatch:'U',worm:'U',collapse:'U',carve:'U',cavein:'U',heat:'U',replete:'U',sprout:'U'},
  UI:{place:1,flip:1,speed:1,alarm:1,rain:1,heat:1,carve:1,cavein:1,beacon:1,chime:1},   // player actions: never muffled, never dropped by the voice cap
  MAXV:24,voices:0,
  ctx:null,master:null,fx:null,bus:null,far:null,noiseBuf:null,buf:{},urls:{},synth:{},vol:.7,muted:false,counts:{},last:{},
  unlock(){
    try{
      if(!this.ctx){const C=window.AudioContext||window.webkitAudioContext;if(!C)return;const c=this.ctx=new C();
        /* master chain: (near bus + muffled far bus -> effects volume) and ambience -> highpass -> limiter -> master (mute/fade) */
        this.master=c.createGain();this.master.gain.value=0;   // fades in (soundscape: no click on first unlock)
        const lim=c.createDynamicsCompressor();lim.threshold.value=-14;lim.knee.value=6;lim.ratio.value=8;lim.attack.value=.003;lim.release.value=.15;
        const hp=c.createBiquadFilter();hp.type='highpass';hp.frequency.value=45;
        this.fx=c.createGain();this.fx.gain.value=this.vol;this.fx.connect(hp);
        this.bus=c.createGain();this.bus.connect(this.fx);
        const lp=c.createBiquadFilter();lp.type='lowpass';lp.frequency.value=750;this.far=c.createGain();this.far.gain.value=.4;this.far.connect(lp);lp.connect(this.fx);
        hp.connect(lim);lim.connect(this.master);this.master.connect(c.destination);
        const n=c.createBuffer(1,c.sampleRate,c.sampleRate),d=n.getChannelData(0);for(let i=0;i<d.length;i++)d[i]=Math.random()*2-1;this.noiseBuf=n;
        this._ambInit(hp)}
      if(this.muted){this.mute(true);return}   // e.g. the pack's Play button while sound is off: build the graph but stay silent
      this._wake();this._decode();
    }catch(e){}
  },
  async _decode(){
    for(const [n,u] of Object.entries(this.urls)){
      if(this.buf[n]||!this.ctx)continue;
      try{let ab;if(u.startsWith('data:')){const bin=atob(u.slice(u.indexOf(',')+1)),a=new Uint8Array(bin.length);for(let i=0;i<bin.length;i++)a[i]=bin.charCodeAt(i);ab=a.buffer}else ab=await(await fetch(u)).arrayBuffer();
        this.buf[n]=await this.ctx.decodeAudioData(ab)}catch(e){console.warn('sound',n,e)}
    }
  },
  load(map){Object.assign(this.urls,map);if(this.ctx)this._decode()},
  loadPack(sounds){
    const errs=[];this.synth={};this.buf={};this.urls={};
    for(const [name,def] of Object.entries(sounds||{})){
      if(!this.EVENTS.includes(name)){errs.push(`sounds.${name}: unknown event name, ignored`);continue}
      const L=Array.isArray(def)?def:[def];
      if(L.length===1&&L[0]&&typeof L[0].url==='string'){this.urls[name]=L[0].url;continue}
      const out=[];
      L.forEach((r,i)=>{
        const at=`sounds.${name}${L.length>1?`[${i}]`:''}`;
        if(!r||typeof r!=='object'){errs.push(`${at}: not a recipe object`);return}
        if(!this.WAVES.includes(r.wave))errs.push(`${at}: wave "${r.wave}" is not one of ${this.WAVES.join(', ')}; used sine`);
        const dur=clamp(+r.dur||.1,.01,2);
        out.push({wave:this.WAVES.includes(r.wave)?r.wave:'sine',freq:clamp(+r.freq||440,20,12000),freqEnd:r.freqEnd?clamp(+r.freqEnd,20,12000):0,dur,
          vol:clamp(r.vol==null?.3:+r.vol,0,1),attack:clamp(r.attack==null?.005:+r.attack,.001,dur*.5),q:clamp(+r.q||1,.1,30),
          lowpass:r.lowpass?clamp(+r.lowpass,50,20000):0,repeat:clamp((r.repeat|0)||1,1,8),gap:clamp(+r.gap||0,0,1),delay:clamp(+r.delay||0,0,2)});
      });
      if(out.length)this.synth[name]=out;
    }
    if(this.ctx)this._decode();
    return errs;
  },
  /* checks and stores the pack's "ambience" table; recipes use the sound-recipe fields, plus "lfo" on layers */
  loadAmbience(amb){
    const errs=[];this.ambience={};if(amb==null)return errs;
    if(typeof amb!=='object'||Array.isArray(amb)){errs.push('ambience: should be an object keyed by '+this.AMB_KEYS.join(', '));return errs}
    const rec=(r,at,loop)=>{
      if(!r||typeof r!=='object'){errs.push(`${at}: not a recipe object`);return null}
      if(!this.WAVES.includes(r.wave))errs.push(`${at}: wave "${r.wave}" is not one of ${this.WAVES.join(', ')}; used sine`);
      const o={wave:this.WAVES.includes(r.wave)?r.wave:'sine',freq:clamp(+r.freq||440,20,12000),freqEnd:r.freqEnd?clamp(+r.freqEnd,20,12000):0,
        vol:clamp(r.vol==null?.05:+r.vol,0,loop?.2:.5),q:clamp(+r.q||1,.1,30),lowpass:r.lowpass?clamp(+r.lowpass,50,20000):0};
      if(loop){if(r.vol>.2)errs.push(`${at}: vol ${r.vol} is too loud for a bed that never stops; used 0.2`);
        if(r.lfo!=null){if(typeof r.lfo!=='object')errs.push(`${at}.lfo: should be {"rate":Hz,"depth":0-1}`);else o.lfo={rate:clamp(+r.lfo.rate||.2,.01,8),depth:clamp(+r.lfo.depth||0,0,1)}}}
      else{o.dur=clamp(+r.dur||.1,.01,2);o.attack=clamp(r.attack==null?.005:+r.attack,.001,o.dur*.5);o.repeat=clamp((r.repeat|0)||1,1,8);o.gap=clamp(+r.gap||0,0,1);o.delay=clamp(+r.delay||0,0,2)}
      return o};
    for(const [k,def] of Object.entries(amb)){
      if(!this.AMB_KEYS.includes(k)){errs.push(`ambience.${k}: unknown bed, use ${this.AMB_KEYS.join(', ')}`);continue}
      if(!def||typeof def!=='object'){errs.push(`ambience.${k}: should be {"layers":[...], "chirps":[...]}`);continue}
      const layers=(Array.isArray(def.layers)?def.layers:[]).slice(0,4).map((r,i)=>rec(r,`ambience.${k}.layers[${i}]`,true)).filter(Boolean);
      if(Array.isArray(def.layers)&&def.layers.length>4)errs.push(`ambience.${k}.layers: at most 4 layers; the rest were ignored`);
      const chirps=(Array.isArray(def.chirps)?def.chirps:[]).slice(0,6).map((c,i)=>{const at=`ambience.${k}.chirps[${i}]`;
        if(!c||typeof c!=='object'||!c.recipe){errs.push(`${at}: should be {"recipe":RECIPE or [RECIPE...], "every":[min,max]}`);return null}
        const ev=Array.isArray(c.every)&&c.every.length===2?[clamp(+c.every[0]||4,.5,120),clamp(+c.every[1]||8,.5,240)]:(errs.push(`${at}.every: should be [min seconds, max seconds]; used [4,10]`),[4,10]);
        const rs=(Array.isArray(c.recipe)?c.recipe:[c.recipe]).map((r,j)=>rec(r,`${at}.recipe${Array.isArray(c.recipe)?`[${j}]`:''}`,false)).filter(Boolean);
        return rs.length?{recipe:rs,every:[Math.min(ev[0],ev[1]),Math.max(ev[0],ev[1])],pan:c.pan!==false}:null}).filter(Boolean);
      if(!layers.length&&!chirps.length){errs.push(`ambience.${k}: has no layers or chirps`);continue}
      this.ambience[k]={layers,chirps};
    }
    return errs;
  },
  has(n){return!!(this.synth[n]||this.buf[n]||this.urls[n])},
  play(name,o={}){
    this.counts[name]=(this.counts[name]||0)+1;
    if(this.muted||!this.ctx||this.ctx.state!=='running')return;
    const now=performance.now();if(!o.force&&now-(this.last[name]||0)<(this.CD[name]||40))return;
    const ui=this.UI[name]||o.force;if(!ui&&this.voices>=this.MAXV)return;   // voice cap: busy moments drop ambient chatter, never player actions
    try{
      let L0=o.L||this.LAYER[name],v;try{v=page.view}catch(e){v=null}
      /* soundscape: {x,y,L} in world cells -> stereo pan by screen x, gentle fade with distance from the view */
      let pan=null,pg=1;
      if(!ui&&L0&&Number.isFinite(o.x)&&Number.isFinite(o.y)){const p=this._pos(o.x,o.y,L0);if(p){if(p.far&&this.FAR_SKIP[name])return;pan=p.pan;pg=p.g}}
      this.last[name]=now;
      const dst=!ui&&L0&&v&&L0!==v?this.far:this.bus;
      /* tiny per-play variation so frequent sounds don't machine-gun; ambient events start a few ms apart so peaks don't stack */
      const pv=ui?1:1+(Math.random()-.5)*.12,vv=(ui?1:.82+Math.random()*.18)*pg*(o.gain||1),t0=this.ctx.currentTime+.01+(ui?0:Math.random()*.015)+(+o.delay||0);
      const sn=!this.has(name)&&o.alt&&this.has(o.alt)?o.alt:name;   // o.alt: an older event to use when the pack has no recipe for this one
      const s=this.synth[sn];
      if(s){for(const L of s)for(let r=0;r<L.repeat;r++)this._voice(L,t0+L.delay+r*(L.dur+L.gap),pv,vv,dst,pan);return}
      const b=this.buf[sn];if(b){const src=this.ctx.createBufferSource();src.buffer=b;src.playbackRate.value=pv;const g=this.ctx.createGain();g.gain.value=vv;src.connect(g);const nodes=[g];
        if(pan!=null&&this.ctx.createStereoPanner){const sp=this.ctx.createStereoPanner();sp.pan.value=pan;g.connect(sp);sp.connect(dst);nodes.push(sp)}else g.connect(dst);
        this._track(src,nodes);src.start(t0)}
    }catch(e){}
  },
  _track(src,nodes){this.voices++;src.onended=()=>{this.voices=Math.max(0,this.voices-1);try{src.disconnect();for(const n of nodes)n.disconnect()}catch(e){}}},
  _voice(L,t,pv=1,vv=1,dst=this.bus,pan=null){
    const c=this.ctx;let src,node;const nodes=[];
    if(L.wave==='noise'){src=c.createBufferSource();src.buffer=this.noiseBuf;src.loop=true;const f=c.createBiquadFilter();f.type='bandpass';f.Q.value=L.q;f.frequency.setValueAtTime(L.freq*pv,t);if(L.freqEnd)f.frequency.exponentialRampToValueAtTime(L.freqEnd*pv,t+L.dur);src.connect(f);node=f;nodes.push(f)}
    else{src=c.createOscillator();src.type=L.wave;src.frequency.setValueAtTime(L.freq*pv,t);if(L.freqEnd)src.frequency.exponentialRampToValueAtTime(L.freqEnd*pv,t+L.dur);node=src}
    if(L.lowpass){const lp=c.createBiquadFilter();lp.type='lowpass';lp.frequency.value=L.lowpass;node.connect(lp);node=lp;nodes.push(lp)}
    const g=c.createGain();g.gain.setValueAtTime(.0001,t);g.gain.linearRampToValueAtTime(Math.max(.0002,L.vol*vv),t+L.attack);g.gain.exponentialRampToValueAtTime(.0001,t+L.dur);nodes.push(g);
    node.connect(g);
    if(pan!=null&&c.createStereoPanner){const sp=c.createStereoPanner();sp.pan.value=pan;g.connect(sp);sp.connect(dst);nodes.push(sp)}else g.connect(dst);
    this._track(src,nodes);
    if(L.wave==='noise')src.start(t,Math.random()*.9);else src.start(t);   // random offset: every noise grain is different
    src.stop(t+L.dur+.05);
  },
  /* sound effects volume (the ambience has its own, setAmbience); master only fades for mute and hidden tabs */
  setVolume(v){this.vol=clamp(+v||0,0,1);if(this.fx)this.fx.gain.setTargetAtTime(this.vol,this.ctx.currentTime,.05)},
  /* soundscape: muting fades out, then suspends the AudioContext (battery); unmuting resumes and fades back in */
  mute(m){this.muted=!!m;const c=this.ctx;if(!c)return;clearTimeout(this._susT);
    if(m){this.master.gain.setTargetAtTime(0,c.currentTime,.04);this._susT=setTimeout(()=>{if(this.muted&&c.state==='running')c.suspend().catch(()=>{})},300)}
    else this._wake()},
  _wake(){const c=this.ctx;if(!c||this.muted||document.hidden)return;clearTimeout(this._susT);
    const go=()=>{if(!this.muted&&!document.hidden)this.master.gain.setTargetAtTime(1,c.currentTime,.08)};
    if(c.state!=='running'){const p=c.resume();if(p&&p.then)p.then(go,()=>{});else go()}else go()},

  /* ---------- v1.3 soundscape: positional sound ---------- */
  /* frequent background chatter: skipped when it happens well off-screen */
  FAR_SKIP:{dig:1,pick:1,drop:1,store:1,eat:1,enter:1,exit:1,milk:1,snip:1,skirmish:1,lay:1,hatch:1,fightStart:1},
  /* world cell (x,y) on layer L0 -> {pan, g (gain), far}; uses that layer's camera */
  _pos(x,y,L0){
    let v,c,kk,w,h,ww;try{v=page.view;c=cams[L0];kk=kfit*c.z;w=cv.width/2;h=cv.height/2;ww=sim.W}catch(e){return null}
    if(!c||!(kk>0)||!(w>0)||!(h>0))return null;
    if(L0!==v)return{pan:ww?clamp((x/ww*2-1)*.35,-.35,.35):0,g:1,far:false};   // the other half of the farm: already muffled; pan gently by farm x
    const sx=(x-c.px)*kk/w,sy=(y-c.py)*kk/h,d=Math.hypot(sx,sy*.8);   // 1 = the screen edge, so zooming in pushes things further away
    return{pan:clamp(sx*.7,-.7,.7),g:d<=.8?1:clamp(1-(d-.8)*.45,.22,1),far:d>1.7}
  },

  /* ---------- v1.3 soundscape: ambience beds ----------
     Pack beds (AudioManager.ambience, see handoff/v1.3_contract.md) or the built-in ones below play as looping layers
     plus randomly timed chirps. Mix: biome bed on the surface; underground bed below, with the biome bed muffled under it;
     rain fades with col.rain; night with darkness (col.light); winter is quieter. */
  ambVol:.7,ambHold:false,_beds:[],_amb:null,_ambBuiltin:null,_ambNoise:null,_ambT:null,_ambLast:0,
  BUILTIN_AMB:{
    forest:{layers:[{wave:'noise',freq:900,q:.5,vol:.07,lowpass:3000,lfo:{rate:.07,depth:.6}},{wave:'noise',freq:320,q:.7,vol:.045,lfo:{rate:.13,depth:.5}}],
      chirps:[{recipe:{wave:'sine',freq:3300,freqEnd:4300,dur:.07,vol:.035,attack:.01,repeat:2,gap:.05},every:[4,11]},
        {recipe:[{wave:'sine',freq:2500,freqEnd:1900,dur:.13,vol:.03,attack:.02},{wave:'sine',freq:2300,freqEnd:2800,dur:.09,vol:.022,attack:.01,delay:.18}],every:[7,18]},
        {recipe:{wave:'noise',freq:1800,q:2,dur:.05,vol:.03,attack:.01,lowpass:3500,repeat:3,gap:.03},every:[9,20]}]},
    desert:{layers:[{wave:'noise',freq:1400,q:.4,vol:.065,lowpass:4000,lfo:{rate:.05,depth:.8}},{wave:'noise',freq:200,q:.6,vol:.05,lfo:{rate:.09,depth:.4}}],
      chirps:[{recipe:{wave:'noise',freq:5200,q:9,dur:.7,vol:.03,attack:.25},every:[10,24]},
        {recipe:{wave:'sine',freq:1900,freqEnd:1300,dur:.4,vol:.018,attack:.05,lowpass:2500},every:[25,60]}]},
    jungle:{layers:[{wave:'noise',freq:2600,q:.6,vol:.055,lfo:{rate:.2,depth:.3}},{wave:'noise',freq:500,q:.5,vol:.05,lfo:{rate:.06,depth:.5}}],
      chirps:[{recipe:{wave:'triangle',freq:520,freqEnd:470,dur:.05,vol:.04,attack:.006,lowpass:1500,repeat:3,gap:.06},every:[3,8]},
        {recipe:{wave:'sine',freq:1800,freqEnd:2600,dur:.12,vol:.03,attack:.02,repeat:2,gap:.08},every:[6,14]},
        {recipe:{wave:'square',freq:4200,dur:.035,vol:.007,attack:.004,lowpass:6000,repeat:6,gap:.02},every:[5,12]}]},
    underground:{layers:[{wave:'noise',freq:130,q:.8,vol:.07,lfo:{rate:.04,depth:.5}},{wave:'sine',freq:62,vol:.025,lfo:{rate:.11,depth:.4}}],
      chirps:[{recipe:{wave:'noise',freq:1700,q:2,dur:.03,vol:.03,attack:.004,lowpass:2600,repeat:3,gap:.04},every:[5,14]},
        {recipe:{wave:'sine',freq:1300,freqEnd:700,dur:.07,vol:.025,attack:.004,lowpass:2000},every:[9,22]}]},
    rain:{layers:[{wave:'noise',freq:2200,q:.35,vol:.09,lfo:{rate:.15,depth:.2}},{wave:'noise',freq:700,q:.5,vol:.06}],
      chirps:[{recipe:{wave:'noise',freq:3500,q:3,dur:.015,vol:.04,attack:.002},every:[.5,1.5]}]},
    night:{layers:[{wave:'noise',freq:600,q:.5,vol:.02,lfo:{rate:.05,depth:.5}}],
      chirps:[{recipe:{wave:'sine',freq:4400,dur:.025,vol:.022,attack:.004,repeat:3,gap:.03},every:[.8,2.2]},
        {recipe:{wave:'sine',freq:3900,dur:.03,vol:.018,attack:.004,repeat:4,gap:.035},every:[1.2,3]}]}
  },
  /* ambience volume: the slider's 100% is AMB_TRIM, so the beds sit under the sim's own sounds (they were loud on phones) */
  AMB_TRIM:.5,
  setAmbience(v){this.ambVol=clamp(+v||0,0,1);if(this._amb)this._amb.gain.setTargetAtTime(this.ambVol*this.AMB_TRIM,this.ctx.currentTime,.15)},
  ambNodes(){let n=0;for(const b of this._beds)n+=b.nodes.length;return n},
  _ambInit(post){
    const c=this.ctx;this._amb=c.createGain();this._amb.gain.value=this.ambVol*this.AMB_TRIM;this._amb.connect(post);
    const len=c.sampleRate*4,nb=c.createBuffer(1,len,c.sampleRate),d=nb.getChannelData(0);for(let i=0;i<len;i++)d[i]=Math.random()*2-1;this._ambNoise=nb;
    clearInterval(this._ambT);this._ambT=setInterval(()=>{try{this._ambTick()}catch(e){}},200);
    document.addEventListener('visibilitychange',()=>{if(!this.ctx)return;clearTimeout(this._susT);
      if(document.hidden){this.master.gain.setTargetAtTime(0,this.ctx.currentTime,.03);this._susT=setTimeout(()=>{if(document.hidden&&this.ctx.state==='running')this.ctx.suspend().catch(()=>{})},150)}
      else this._wake()});
  },
  _bedDef(k){
    if(this.ambience[k])return this.ambience[k];
    if(!this._ambBuiltin){const keep=this.ambience;this.loadAmbience(this.BUILTIN_AMB);this._ambBuiltin=this.ambience;this.ambience=keep}
    return this._ambBuiltin[k]||null},
  /* bed key -> {g: level 0..1, m: muffled} for the current view, biome, weather and time of day */
  _ambTargets(){
    let v='S',c=null;try{v=page.view;c=sim.col}catch(e){}
    if(!c||this.ambVol<.005||this.ambHold)return{};   // ambHold: the title screen keeps the beds silent
    const U=v==='U',wi=c.season==='Winter',bio=['forest','desert','jungle'].includes(c.biome)?c.biome:'forest';
    const dk=clamp((.85-(Number.isFinite(c.light)?c.light:1))/.45,0,1),night=dk*dk*(3-2*dk),rain=clamp(+c.rain||0,0,1);
    return{[bio]:{g:(U?.6:1)*(wi?.55:1)*(1-.45*night),m:U},underground:{g:U?1:0,m:false},
      rain:{g:rain*(U?.6:1),m:U},night:{g:night*(wi?.3:1)*(U?.5:1),m:U}}
  },
  _ambTick(){
    const c=this.ctx;if(!c||!this._amb||c.state!=='running'||this.muted)return;
    const now=c.currentTime,dt=clamp(now-(this._ambLast||now),0,2);this._ambLast=now;
    const T=this._ambTargets();
    for(const k in T)if(T[k].g>.01&&!this._beds.some(b=>b.key===k&&b.src===this.ambience&&!b.dying)){const def=this._bedDef(k);if(def)this._bedBuild(k,def)}
    for(const b of this._beds){
      if(b.src!==this.ambience)b.dying=true;   // a new pack (or no pack) was loaded: fade this one out, a fresh bed takes over
      const m=!b.dying&&T[b.key],g=m?m.g:0,tc=b.dying?.8:.35;
      if(Math.abs(g-b.tg)>.004){b.gain.gain.setTargetAtTime(g,now,tc);b.tg=g}
      const mf=m&&m.m?520:16000;if(mf!==b.mf){b.muff.frequency.setTargetAtTime(mf,now,.3);b.mf=mf}
      b.level+=(g-b.level)*(1-Math.exp(-dt/tc));
      if(g<.002&&b.level<.003){b.dead=true;continue}
      b.def.chirps.forEach((ch,i)=>{if(now<b.next[i])return;b.next[i]=now+ch.every[0]+Math.random()*(ch.every[1]-ch.every[0]);
        if(b.level<.04||this.voices>=this.MAXV-4)return;   // chirps yield to the sim's own sounds
        const pan=ch.pan?(Math.random()*2-1)*.8:null,pv=1+(Math.random()-.5)*.1,vv=.7+Math.random()*.3,t0=now+.02;
        for(const L of ch.recipe)for(let r=0;r<L.repeat;r++)this._voice(L,t0+L.delay+r*(L.dur+L.gap),pv,vv,b.gain,pan)});
    }
    for(const b of this._beds)if(b.dead)this._bedKill(b);
    this._beds=this._beds.filter(b=>!b.dead);
  },
  _bedBuild(k,def){
    const c=this.ctx,now=c.currentTime,nodes=[],srcs=[];
    const gain=c.createGain();gain.gain.value=0;const muff=c.createBiquadFilter();muff.type='lowpass';muff.frequency.value=16000;muff.Q.value=.5;
    gain.connect(muff);muff.connect(this._amb);nodes.push(gain,muff);
    for(const L of def.layers){
      let s,n;
      if(L.wave==='noise'){s=c.createBufferSource();s.buffer=this._ambNoise;s.loop=true;const f=c.createBiquadFilter();f.type='bandpass';f.frequency.value=L.freq;f.Q.value=L.q;s.connect(f);n=f;nodes.push(s,f)}
      else{s=c.createOscillator();s.type=L.wave;s.frequency.value=L.freq;n=s;nodes.push(s)}
      srcs.push(s);
      if(L.lowpass){const lp=c.createBiquadFilter();lp.type='lowpass';lp.frequency.value=L.lowpass;n.connect(lp);n=lp;nodes.push(lp)}
      const d=L.lfo?L.lfo.depth:0,lg=c.createGain();lg.gain.value=L.vol*(1-d*.5);n.connect(lg);lg.connect(gain);nodes.push(lg);
      if(d>0){const o=c.createOscillator();o.frequency.value=L.lfo.rate*(.85+Math.random()*.3);const og=c.createGain();og.gain.value=L.vol*d*.5;o.connect(og);og.connect(lg.gain);nodes.push(o,og);srcs.push(o)}
    }
    for(const s of srcs)if(s.buffer)s.start(now,Math.random()*3.9);else s.start(now);
    const b={key:k,src:this.ambience,def,gain,muff,nodes,srcs,level:0,tg:0,mf:16000,dying:false,dead:false,next:def.chirps.map(ch=>now+ch.every[0]*Math.random()+.5)};
    this._beds.push(b);return b},
  _bedKill(b){for(const s of b.srcs)try{s.stop()}catch(e){}for(const n of b.nodes)try{n.disconnect()}catch(e){}b.nodes.length=0;b.srcs.length=0}
};
/* soundscape: cooldowns for the v1.3 events */
Object.assign(AudioManager.CD,{fightStart:700,victory:600});
