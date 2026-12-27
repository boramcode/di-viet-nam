// Finds the pitch of a voice and compares its shape with the five Southern tones.
import {TONES, TONE_KEYS} from './viet.js';
import {ac, ST} from './audio.js';

// Normalized autocorrelation (McLeod style). Returns Hz, or 0 when unvoiced.
export function detect(buf, sr){
  const N = buf.length; let e = 0; for (let i=0;i<N;i++) e += buf[i]*buf[i];
  if (Math.sqrt(e/N) < .008) return 0;
  const lo = Math.floor(sr/420), hi = Math.min(Math.floor(sr/52), N/2|0), W = N - hi, nsdf = new Float32Array(hi+2);
  let best = 0;
  for (let L=lo; L<=hi; L++){
    let a = 0, m = 0; for (let i=0;i<W;i++){ const x=buf[i], y=buf[i+L]; a += x*y; m += x*x + y*y; }
    nsdf[L] = m ? 2*a/m : 0; if (nsdf[L] > best) best = nsdf[L];
  }
  if (best < .6) return 0;
  for (let L=lo+1; L<hi; L++) if (nsdf[L] > .88*best && nsdf[L] >= nsdf[L-1] && nsdf[L] >= nsdf[L+1]) {
    const a=nsdf[L-1], b=nsdf[L], c=nsdf[L+1], s = (a - c) / (2*(a - 2*b + c) || 1);
    return sr / (L + s);
  }
  return 0;
}
// Cleans a list of {t, f} points: longest voiced stretch, octave slips fixed, smoothed.
export function clean(pts){
  let runs = [], cur = [];
  for (const p of pts) { if (p.f) { if (cur.length && p.t - cur[cur.length-1].t > .09) { runs.push(cur); cur = []; } cur.push({...p}); } }
  if (cur.length) runs.push(cur);
  // A voice often turns creaky at the bottom of a dip and the pitch drops out for a moment. That is still one word, so bridge it.
  runs = runs.filter(r => r.length > 1).reduce((a, r) => { const l = a[a.length-1]; if (l && r[0].t - l[l.length-1].t < .19) l.push(...r); else a.push(r); return a; }, []);
  const r = runs.sort((a,b) => b.length - a.length)[0] || [];
  if (r.length < 6) return [];
  const med = [...r].map(p=>p.f).sort((a,b)=>a-b)[r.length>>1];
  for (const p of r) { while (p.f > med*1.75) p.f /= 2; while (p.f < med/1.9) p.f *= 2; }
  return r.map((p,i) => { const w = r.slice(Math.max(0,i-2), i+3).map(q=>q.f).sort((a,b)=>a-b); return {t:p.t, f:w[w.length>>1]}; });
}
export const median = r => r.map(p=>p.f).sort((a,b)=>a-b)[r.length>>1];
export function resample(r, base, n = 16){            // on the 1–5 scale, with the learner's level tone at 4
  const t0 = r[0].t, t1 = r[r.length-1].t, out = [];
  for (let k=0;k<n;k++){
    const t = t0 + (t1-t0)*(k+.5)/n; let i = r.findIndex(p => p.t >= t); if (i < 1) i = 1;
    const a=r[i-1], b=r[i], f = a.f + (b.f-a.f)*((t-a.t)/((b.t-a.t)||1));
    out.push(4 + 12*Math.log2(f/base)/ST);
  }
  return out;
}
export function template(tone, n = 16){
  const p = TONES[tone].shape; return Array.from({length:n}, (_,k) => { const x=(k+.5)/n*(p.length-1), i=Math.min(Math.floor(x),p.length-2), f=x-i, e=f*f*(3-2*f); return p[i]+(p[i+1]-p[i])*e; });
}
// The numbers that tell the tones apart. Thresholds were set on recorded Southern words, not on textbook shapes.
export function features(line){
  const avg = a => a.reduce((x,y) => x+y, 0)/a.length, n = line.length, s = avg(line.slice(0,3)), e = avg(line.slice(-2));
  let lo = Infinity, at = 0; for (let i=1;i<n-1;i++) { const v = avg(line.slice(i-1, i+2)); if (v < lo) { lo = v; at = i/(n-1); } }
  return {s, e, lo: Math.min(lo, e), at, m: avg(line), move: e - s, climb: e - Math.min(lo, e), dip: s - lo};
}
const pos = x => Math.max(0, x);
// How far a voice is from each tone. 0 means it has everything the tone needs. `stop`: the word ends in c, ch, p or t.
export function misses(line, stop){
  const {s, e, lo, m, move, climb} = features(line);
  return {
    ngang: pos(Math.abs(move) - 1.2) + pos(3.2 - m) + pos(climb - 1),
    huyen: pos(climb - .5)*1.5 + pos(1 + move) + pos(e - 3.2) + pos(s - 5.2),
    sac: (stop && e > 5.2 ? 0 : pos(1 - climb)) + pos(4.5 - e) + pos(2.7 - lo),
    hoi: pos(1.6 - climb) + pos(4.6 - e) + pos(lo - 2.8),
    nang: pos(lo - 2.7) + pos(e - 4.4) + (stop ? 0 : pos(.35 - climb)) + pos(m - 3.8)
  };
}
// Syllables that end in c, ch, p or t only ever carry sắc or nặng.
const pool = stop => stop ? ['sac','nang'] : TONE_KEYS;
export function hear(line, stop){ const d = misses(line, stop); return pool(stop).map(k => ({k, d:d[k]})).sort((a,b) => a.d - b.d); }

// When a line fits two tones, this decides: the average of 193 recorded Southern words at five points in time, and how those points vary together.
const MEAN = {ngang:[4.37,4.25,4.14,3.93,3.75], huyen:[3.79,3.29,2.76,2.37,2.22], sac:[3.73,3.6,4.4,6.13,6.36], hoi:[3.21,2.62,2.96,5.06,6.16], nang:[3.47,2.51,2.08,2.5,3.08]};
const SPREAD = [[5.95,-3.99,.46,.02,-.94],[-3.99,9.41,-3.36,.55,-1.43],[.46,-3.36,7.25,-4.27,.34],[.02,.55,-4.27,7.68,-3.57],[-.94,-1.43,.34,-3.57,6.26]];
export function likeness(line){
  const avg = a => a.reduce((x,y) => x+y, 0)/a.length, x = [[0,3],[3,7],[7,11],[11,14],[14,16]].map(([a,b]) => Math.min(avg(line.slice(a,b)), 6.5)), o = {};
  for (const k of TONE_KEYS) { const d = x.map((v,i) => v - MEAN[k][i]); let q = 0; for (let i=0;i<5;i++) for (let j=0;j<5;j++) q += d[i]*SPREAD[i][j]*d[j]; o[k] = Math.sqrt(Math.max(0, q)); }
  return o;
}
// grade 2: clearly the target. 1: it passes, but `rival` is close. 0: not the target, `rival` is what it sounds like.
export function judge(target, line, stop){
  const d = misses(line, stop); if (d[target] >= .35) return {grade:0, rival:hear(line, stop).find(r => r.k !== target).k};
  const near = pool(stop).filter(k => k !== target && d[k] < .35); if (!near.length) return {grade:2};
  const q = likeness(line), rival = near.sort((a,b) => q[a] - q[b])[0]; if (stop) return {grade:1, rival};
  const gap = q[target] - q[rival]; return gap < -.5 ? {grade:2} : {grade: gap > .8 ? 0 : 1, rival};
}
// What separates each pair of tones that get mixed up: [target][what it sounded like].
const APART = {
  ngang:{huyen:'keep it level right to the end. It sagged a little.', sac:'don\'t let it rise at the end.', nang:'stay up at your level voice.'},
  huyen:{ngang:'let it fall further, well below your level voice.', nang:'let it sink slowly, with no bounce at the end.'},
  sac:{hoi:'start a bit higher, so it only goes up.', ngang:'rise more at the end.'},
  hoi:{sac:'go lower before you climb.', nang:'climb higher at the end.'},
  nang:{huyen:'drop faster, then stay at the bottom.', hoi:'don\'t climb back up at the end.', ngang:'get much lower.'}
};
// What was right, and at most two things to change.
export function advise(target, line, dur = 1, stop = false){
  const {s, e, lo, at, m, move, climb, dip} = features(line), {grade, rival} = judge(target, line, stop), fix = [], good = [];
  if (target === 'ngang') {
    if (move > 1.2 || climb > 1) fix.push('your voice rose at the end. Hold one note from start to finish, like humming.');
    else if (move < -1.2) fix.push('your voice dropped at the end, the way English sentences do. Keep it up until the word is over.');
    else good.push('you held it steady');
    if (m < 3.2 && move > -1) fix.push('it sat too low. Use the pitch you measured as your level voice.'); else if (m > 5.4) fix.push('it was higher than it needs to be. Relax to your normal talking pitch.');
  } else if (target === 'huyen') {
    if (climb > .5) fix.push('you lifted at the end. Let the sound sink and fade, like a tired sigh.');
    else if (move > -1) fix.push('it stayed too flat. Start near your level voice, then let it slide down.');
    else good.push('it falls all the way');
    if (e > 3.2 && move <= -1) fix.push('let it sink lower before you stop.');
    if (s > 5.2) fix.push('you started too high. Begin near your level voice, already relaxed.');
  } else if (target === 'sac') {
    if (climb < 1 && !(stop && e > 5.2)) fix.push('it needs to rise more. Push up through the end, like a surprised “huh?”');
    else good.push('it rises');
    if (lo < 2.7 && climb >= 1) fix.push(dip > .6 ? 'you dipped low before climbing, which sounds like hỏi. Go straight up.' : 'you started too low. Begin near your level voice, then go up.');
    if (e < 4.5 && climb >= 1) fix.push('finish higher, clearly above your level voice.');
  } else if (target === 'hoi') {
    if (lo > 2.8) fix.push('you didn\'t go low enough first. Drop well under your level voice, then climb. Without that it sounds like sắc.');
    else good.push('you go low first');
    if (climb < 1.6) fix.push('climb back up at the end. Without the climb it sounds like nặng.');
    else if (e < 4.6) fix.push('finish the climb higher, above your level voice.');
    else good.push(lo > 2.8 ? 'it climbs' : 'you climb back up');
    if (at > .8 && climb >= 1.6) fix.push('you turned upward too late. Give the climb about half of the word.');
  } else {
    if (e > 4.4) fix.push('you climbed too far at the end, which turns it into hỏi. Stay near the bottom.');
    if (lo > 2.7) fix.push('it needs to be lower. Drop to the bottom of your comfortable voice.');
    else good.push('it gets low');
    if (m > 3.8 && lo <= 2.7) fix.push('get down sooner. Be low for most of the word.');
    if (!stop && climb < .35 && lo <= 2.7) fix.push('it only slid down, which sounds like huyền. Drop fast, then let it bounce up a tiny bit.');
  }
  if (dur < .12) fix.unshift('that was very short, so the shape had no time to show. Stretch the vowel.');
  if (grade < 2 && !fix.length && APART[target][rival]) fix.push(APART[target][rival]);
  return {grade, ok: grade > 0, heard: grade ? target : rival, rival, good: good.join(', and '), fix: grade === 2 && dur >= .12 ? [] : fix.slice(0, grade ? 1 : 2)};
}
// Reads the pitch of a recorded word: [{t, f}], cleaned like the learner's voice.
export async function read(url){
  const d = await new OfflineAudioContext(1, 48000, 48000).decodeAudioData(await (await fetch(url)).arrayBuffer()), x = d.getChannelData(0), pts = [];
  for (let i=0; i+2048<=x.length; i+=1056) pts.push({t:i/48000, f:detect(x.subarray(i, i+2048), 48000)});
  return clean(pts);
}
// Listens until the voice stops, or for `max` seconds.
export async function listen({max = 3.5, onPoint} = {}){
  const c = ac(), stream = await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:false, noiseSuppression:false, autoGainControl:true}});
  const src = c.createMediaStreamSource(stream), an = c.createAnalyser(); an.fftSize = 2048; src.connect(an);
  const buf = new Float32Array(an.fftSize), pts = [], t0 = performance.now(); let lastVoice = 0, voiced = 0;
  // Also keep the sound, so the learner can compare it with the target.
  let rec = null; const bits = []; try { rec = new MediaRecorder(stream); rec.ondataavailable = e => e.data.size && bits.push(e.data); rec.start(); } catch { rec = null; }
  return new Promise(res => {
    const id = setInterval(() => {
      const t = (performance.now()-t0)/1000; an.getFloatTimeDomainData(buf);
      const f = detect(buf, c.sampleRate); pts.push({t, f}); if (f) { voiced++; lastVoice = t; } onPoint?.({t, f});
      if (t > max || (voiced > 7 && t - lastVoice > .45)) {
        clearInterval(id); src.disconnect(); const out = clean(pts), end = () => { stream.getTracks().forEach(x=>x.stop()); res(out); };
        if (rec) { rec.onstop = () => { if (bits.length) out.url = URL.createObjectURL(new Blob(bits, {type: rec.mimeType})); end(); }; rec.stop(); } else end();
      }
    }, 22);
  });
}
