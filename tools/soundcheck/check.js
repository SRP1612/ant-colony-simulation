const fs=require('fs');const root=process.argv[2];
const S=JSON.parse(fs.readFileSync(root+'/assets.json','utf8')).sounds||{};
const html=fs.readFileSync(root+'/index.html','utf8')+(fs.existsSync(root+'/src/audio.js')?fs.readFileSync(root+'/src/audio.js','utf8'):'');   // the brief is in the page, the sound cooldowns (CD) in src/audio.js
const brief=html.slice(html.indexOf('Events (how often'),html.indexOf('Keep the frequent'));
const CD=eval('('+html.match(/CD:(\{[^}]*\})/)[1]+')');
const rows=[];
for(const line of brief.split('\n').slice(1)){const m=line.match(/^\s+(\w+)\s+(very often|often in fights|often|sometimes|on demand|rare)\s+(.*)$/);if(!m)continue;
 const [,ev,freq,desc]=m;const lim={};let x;
 if(x=desc.match(/under ([\d.]+) s/))lim.durMax=+x[1];
 if(x=desc.match(/about ([\d.]+) s/))lim.durAbout=+x[1];
 if(x=desc.match(/vol ([\d.]+) or less/))lim.volMax=+x[1];
 const d=S[ev];const flags=[];let sum='-',dur=0,peak=0,sumPeak=0;
 if(!d)flags.push('MISSING');else{const L=Array.isArray(d)?d:[d];
  sum=L.map(r=>`${r.wave[0]=='n'?'noise':r.wave.slice(0,3)} ${r.freq}${r.freqEnd?'>'+r.freqEnd:''}${r.q?' q'+r.q:''}${r.lowpass?' lp'+r.lowpass:''} ${r.dur}s v${r.vol}${(r.repeat||1)>1?' x'+r.repeat:''}${r.delay?' @'+r.delay:''}`).join(' + ');
  for(const r of L){const e=(r.delay||0)+(r.repeat||1)*r.dur+((r.repeat||1)-1)*(r.gap||0);dur=Math.max(dur,e);peak=Math.max(peak,r.vol)}
  sumPeak=L.reduce((a,r)=>a+r.vol,0);
  if(lim.durMax&&dur>lim.durMax)flags.push(`dur ${dur.toFixed(3)}>${lim.durMax}`);
  if(lim.durAbout&&Math.abs(dur-lim.durAbout)/lim.durAbout>.3)flags.push(`dur ${dur.toFixed(2)} vs ~${lim.durAbout}`);
  if(lim.volMax&&peak>lim.volMax)flags.push(`vol ${peak}>${lim.volMax}`);}
 rows.push({ev,freq,cd:CD[ev]||'40*',sum,dur:+dur.toFixed(3),peak,layerSum:+sumPeak.toFixed(2),flags:flags.join('; ')||'ok'});}
console.table(rows);
// worst case: every event at its cooldown rate, voices overlapping; approx RMS-ish linear sum of active amplitude
let amp=0,rate=0;for(const r of rows){if(!S[r.ev])continue;const cd=(CD[r.ev]||40)/1000;const L=Array.isArray(S[r.ev])?S[r.ev]:[S[r.ev]];
 const occ=L.reduce((a,l)=>a+l.vol*(l.repeat||1)*l.dur*0.5,0)/cd; // avg energy-ish linear sum (triangle env ~0.5)
 if(['very often','often','often in fights','sometimes'].includes(r.freq)){amp+=occ;rate+=1/cd}}
console.log('Sim-driven events, saturated at cooldown: plays/s',rate.toFixed(0),' avg summed linear amp',amp.toFixed(2),' x master .7 =',(amp*.7).toFixed(2));
