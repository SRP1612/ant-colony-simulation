// Usage: node tools/soundcheck/check.js [repoRoot | assets.json]
// Parses the sound event table from handoff/brief_v3.txt (or index.html) and EVENTS / CD / AMB_KEYS
// from src/audio.js (handling CRLF cleanly), then audits all 38 sound events and 6 ambience beds.
const fs = require('fs');
const path = require('path');

const arg = process.argv[2] || '.';
const st = fs.statSync(arg);
const root = st.isDirectory() ? arg : path.dirname(path.resolve(arg));
const packPath = st.isDirectory() ? path.join(root, 'assets.json') : arg;

const pack = JSON.parse(fs.readFileSync(packPath, 'utf8'));
const S = pack.sounds || {};
const A = pack.ambience || {};

const readNorm = p => fs.existsSync(p) ? fs.readFileSync(p, 'utf8').replace(/\r\n/g, '\n') : '';
const audioSrc = readNorm(path.join(root, 'src', 'audio.js'));
const briefFile = readNorm(path.join(root, 'handoff', 'brief_v3.txt'));
const indexHtml = readNorm(path.join(root, 'index.html'));
const srcText = (briefFile || indexHtml) + '\n' + audioSrc;

// Parse EVENTS, AMB_KEYS, WAVES, and CD (including Object.assign(AudioManager.CD, ...)) from src/audio.js
const parseStrList = (txt, key) => {
  const m = txt.match(new RegExp(key + '\\s*:\\s*\\[([\\s\\S]*?)\\]'));
  return m ? [...m[1].matchAll(/'(\w+)'/g)].map(x => x[1]) : [];
};
const EVENTS = parseStrList(srcText, 'EVENTS');
const AMB_KEYS = parseStrList(srcText, 'AMB_KEYS');
const WAVES = new Set(['sine', 'square', 'triangle', 'sawtooth', 'noise']);

const CD = {};
for (const m of srcText.matchAll(/(?:CD\s*:\s*\{|Object\.assign\(\s*AudioManager\.CD\s*,\s*\{)([^}]*)\}/g)) {
  for (const kv of m[1].matchAll(/(\w+)\s*:\s*(\d+)/g)) {
    CD[kv[1]] = Number(kv[2]);
  }
}

// Parse brief sound event table (prefer handoff/brief_v3.txt, fallback to index.html)
const briefRaw = briefFile || indexHtml;
const startIdx = briefRaw.indexOf('Events (how often');
const briefTail = startIdx >= 0 ? briefRaw.slice(startIdx) : '';
const endMatch = briefTail.match(/\n(?:Keep |== |<\/script)/);
const briefBlock = endMatch ? briefTail.slice(0, endMatch.index) : briefTail;

const briefMap = new Map();
for (const line of briefBlock.split('\n').slice(1)) {
  const m = line.match(/^\s+(\w+)\s+(very often|often in fights|often|sometimes|on demand|rare)\s+(.+?)\s*$/);
  if (!m) continue;
  briefMap.set(m[1], { freq: m[2], desc: m[3] });
}

const orderedEvents = [...new Set([...briefMap.keys(), ...EVENTS, ...Object.keys(S)])];
const rows = [];
let flagCount = 0;

function checkRecipeList(L, flags) {
  let dur = 0, peak = 0, sumPeak = 0;
  const parts = [];
  for (const r of L) {
    if (!r || typeof r !== 'object') { flags.push('bad recipe'); continue; }
    if (!WAVES.has(r.wave)) flags.push(`bad wave:${r.wave}`);
    if ((r.wave === 'square' || r.wave === 'sawtooth') && !r.lowpass) flags.push(`unfiltered ${r.wave}`);
    if (!(r.dur >= 0.01 && r.dur <= 2)) flags.push(`dur out of range:${r.dur}`);
    if (!(r.vol >= 0 && r.vol <= 1)) flags.push(`vol out of range:${r.vol}`);
    const e = (r.delay || 0) + (r.repeat || 1) * r.dur + ((r.repeat || 1) - 1) * (r.gap || 0);
    dur = Math.max(dur, e);
    peak = Math.max(peak, r.vol);
    sumPeak += r.vol;
    parts.push(
      `${r.wave[0] === 'n' ? 'noise' : r.wave.slice(0, 3)} ${r.freq}${r.freqEnd ? '>' + r.freqEnd : ''}` +
      `${r.q ? ' q' + r.q : ''}${r.lowpass ? ' lp' + r.lowpass : ''} ${r.dur}s v${r.vol}` +
      `${(r.repeat || 1) > 1 ? ' x' + r.repeat : ''}${r.delay ? ' @' + r.delay : ''}`
    );
  }
  return { sum: parts.join(' + '), dur, peak, sumPeak };
}

for (const ev of orderedEvents) {
  const b = briefMap.get(ev);
  const freq = b ? b.freq : '(unlisted)';
  const desc = b ? b.desc : '';
  const lim = {};
  let x;
  if ((x = desc.match(/under ([\d.]+) s/))) lim.durMax = +x[1];
  if ((x = desc.match(/about ([\d.]+) s/))) lim.durAbout = +x[1];
  if ((x = desc.match(/vol (?:<= ?)?([\d.]+)(?: or less)?/))) lim.volMax = +x[1];

  const flags = [];
  if (EVENTS.length && !EVENTS.includes(ev)) flags.push('UNKNOWN_EVENT');
  if (!b) flags.push('NOT_IN_BRIEF');

  const d = S[ev];
  let sum = '-', dur = 0, peak = 0, sumPeak = 0;
  if (!d) {
    flags.push('MISSING');
  } else if (!Array.isArray(d) && typeof d.url === 'string') {
    sum = `url (${d.url.length} chars)`;
  } else {
    const L = Array.isArray(d) ? d : [d];
    ({ sum, dur, peak, sumPeak } = checkRecipeList(L, flags));
    if (lim.durMax && dur > lim.durMax) flags.push(`dur ${dur.toFixed(3)}>${lim.durMax}`);
    if (lim.durAbout && Math.abs(dur - lim.durAbout) / lim.durAbout > 0.3) flags.push(`dur ${dur.toFixed(2)} vs ~${lim.durAbout}`);
    if (lim.volMax && peak > lim.volMax) flags.push(`vol ${peak}>${lim.volMax}`);
  }
  if (flags.length) flagCount += flags.length;
  rows.push({
    ev,
    freq,
    cd: CD[ev] || '40*',
    sum,
    dur: +dur.toFixed(3),
    peak,
    layerSum: +sumPeak.toFixed(2),
    flags: flags.join('; ') || 'ok'
  });
}

console.table(rows);

// Audit ambience beds (v1.3+ contract: forest, desert, jungle, underground, rain, night)
const ambExpected = AMB_KEYS.length ? AMB_KEYS : ['forest', 'desert', 'jungle', 'underground', 'rain', 'night'];
const ambKeysAll = [...new Set([...ambExpected, ...Object.keys(A)])];
const ambRows = [];
for (const k of ambKeysAll) {
  const bed = A[k];
  const flags = [];
  if (!ambExpected.includes(k)) flags.push('UNKNOWN_BED');
  if (!bed || typeof bed !== 'object') {
    flags.push('MISSING');
    flagCount += flags.length;
    ambRows.push({ bed: k, layers: 0, layerVolSum: 0, lfoRates: '-', chirps: 0, flags: flags.join('; ') });
    continue;
  }
  const layers = Array.isArray(bed.layers) ? bed.layers : [];
  const chirps = Array.isArray(bed.chirps) ? bed.chirps : [];
  if (layers.length < 1 || layers.length > 4) flags.push(`layers:${layers.length}`);
  if (chirps.length > 6) flags.push(`chirps:${chirps.length}>6`);
  let volSum = 0;
  const rates = [];
  layers.forEach((l, i) => {
    if (!WAVES.has(l.wave)) flags.push(`L${i} wave:${l.wave}`);
    if ((l.wave === 'square' || l.wave === 'sawtooth') && !l.lowpass) flags.push(`L${i} unfiltered ${l.wave}`);
    if (!(l.vol >= 0 && l.vol <= 0.2)) flags.push(`L${i} vol:${l.vol}>0.2`);
    volSum += l.vol || 0;
    if (l.lfo) {
      if (!(l.lfo.rate >= 0.01 && l.lfo.rate <= 8 && l.lfo.depth >= 0 && l.lfo.depth <= 1)) flags.push(`L${i} bad lfo`);
      rates.push(l.lfo.rate + 'Hz');
    }
  });
  chirps.forEach((c, i) => {
    if (!c || !c.recipe || !Array.isArray(c.every) || c.every.length !== 2 || c.every[0] > c.every[1]) {
      flags.push(`C${i} bad chirp`);
      return;
    }
    const cFlags = [];
    checkRecipeList(Array.isArray(c.recipe) ? c.recipe : [c.recipe], cFlags);
    cFlags.forEach(f => flags.push(`C${i}:${f}`));
  });
  if (flags.length) flagCount += flags.length;
  ambRows.push({
    bed: k,
    layers: layers.length,
    layerVolSum: +volSum.toFixed(3),
    lfoRates: rates.join(', ') || '-',
    chirps: chirps.length,
    flags: flags.join('; ') || 'ok'
  });
}
console.table(ambRows);

// Worst case: every sim-driven event at its cooldown rate, voices overlapping; approx RMS-ish linear sum of active amplitude
let amp = 0, rate = 0;
for (const r of rows) {
  if (!S[r.ev] || (!Array.isArray(S[r.ev]) && S[r.ev].url)) continue;
  const cd = (Number(r.cd) || 40) / 1000;
  const L = Array.isArray(S[r.ev]) ? S[r.ev] : [S[r.ev]];
  const occ = L.reduce((a, l) => a + l.vol * (l.repeat || 1) * l.dur * 0.5, 0) / cd;
  if (['very often', 'often', 'often in fights', 'sometimes'].includes(r.freq)) {
    amp += occ;
    rate += 1 / cd;
  }
}
console.log('Sim-driven events, saturated at cooldown: plays/s', rate.toFixed(0), ' avg summed linear amp', amp.toFixed(2), ' x master .7 =', (amp * 0.7).toFixed(2));
console.log(`Soundcheck summary: ${rows.length} events, ${ambRows.length} ambience beds, ${flagCount} flags.`);
if (flagCount) process.exit(1);
