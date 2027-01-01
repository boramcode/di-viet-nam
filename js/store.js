// Everything the learner does lives here, in this browser only.
const KEY = 'di-viet-nam-v1';
const blank = () => ({v:1, done:{}, cp:{}, cards:{}, log:{}, busy:{}, mine:[], talks:[], tones:{}, notes:{}, base:0, epoch:0, gone:{}, noteT:{}, busyT:{}, setT:0, say:{}, later:{}, hush:{}, hard:{}, odd:{},
  settings:{name:'', showTones:true, north:true, rate:.85, trip:'', welcomed:false}});
export let S = load();
let saveFail = false;
addEventListener('storage', e => { if (e.key === KEY) S = load(); });   // the same site open in another tab
function load(){
  try { const o = JSON.parse(localStorage.getItem(KEY) || 'null'); if (o && o.v === 1) { const b = blank(); return {...b, ...o, settings:{...b.settings, ...o.settings}}; } } catch {}
  return blank();
}
let onSave = null;
export const whenSaved = f => { onSave = f; };
export function save(){ onSave?.(); try { localStorage.setItem(KEY, JSON.stringify(S)); saveFail = false; } catch { saveFail = true; } return !saveFail; }
export function resetAll(){ S = {...blank(), epoch:Date.now()}; save(); }
// Changes that carry a time, so the newest one wins when two devices meet.
export function setPref(k, v){ S.settings[k] = v; S.setT = Date.now(); save(); }
export function setBusy(id, on){ S.busy[id] = on; S.busyT[id] = Date.now(); save(); }
export function setNote(id, t){ S.notes[id] = t; S.noteT[id] = Date.now(); save(); }
export function dropMine(vi){ S.mine = S.mine.filter(m => m.vi !== vi); delete S.cards['mine:' + vi]; if (S.hard['c:mine:' + vi]) S.hard['c:mine:' + vi] = {t:Date.now(), on:0}; S.gone[vi] = Date.now(); save(); }

// "I can't talk right now" belongs to this device, not to your progress. It ends at 4 in the morning, so a forgotten switch never hides speaking for good.
const QUIET = 'dvn-quiet'; let quietTo = 0; try { quietTo = +localStorage.getItem(QUIET) || 0; } catch {}
export const quiet = () => quietTo > Date.now();
export function setQuiet(on){
  const d = new Date(); if (d.getHours() >= 4) d.setDate(d.getDate()+1); d.setHours(4,0,0,0); quietTo = on ? +d : 0;
  try { localStorage.setItem(QUIET, quietTo); } catch {} document.body.classList.toggle('quiet', on);
}
addEventListener('storage', e => { if (e.key === QUIET) { quietTo = +e.newValue || 0; document.body.classList.toggle('quiet', quiet()); } });

export const pad = n => String(n).padStart(2,'0');
export const iso = d => `${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())}`;
export const fromIso = s => { const [y,m,d] = s.split('-').map(Number); return new Date(y, m-1, d); };
export const today = () => iso(new Date());
export const addDays = (s, n) => { const d = fromIso(s); d.setDate(d.getDate()+n); return iso(d); };
export const diff = (a, b) => Math.round((fromIso(b) - fromIso(a)) / 864e5);
export const nice = (s, o = {month:'short', day:'numeric'}) => fromIso(s).toLocaleDateString('en-US', o);
export const weekStart = s => addDays(s, -((fromIso(s).getDay()+6)%7));

export function logMinutes(min, strand = 'study'){
  const t = today(); const e = S.log[t] || (S.log[t] = {});
  e[strand] = Math.round(((e[strand] || 0) + min) * 10) / 10; save();
}
// Time really spent: it counts while the page is in front and was touched in the last two minutes.
let active = 0, touched = Date.now();
for (const e of ['pointerdown','keydown','scroll','touchmove']) document.addEventListener(e, () => { touched = Date.now(); }, {capture:true, passive:true});
setInterval(() => { if (document.visibilityState === 'visible' && Date.now() - touched < 12e4) active += 5; }, 5000);
export const clock = () => { const a = active, t = Date.now(); return () => ({used:(active-a)/60, passed:(Date.now()-t)/6e4}); };
export const minutesOn = d => Object.values(S.log[d] || {}).reduce((a,b)=>a+b, 0);
export const weekMinutes = (s = today()) => { const w = weekStart(s); let m = 0; for (let i=0;i<7;i++) m += minutesOn(addDays(w,i)); return m; };

// ---- Spaced repetition -------------------------------------------------
// i interval in days, e ease, d due date, r successful reviews in a row, l lapses
const MAX_GAP = 21;
export function addCard(id){ if (!S.cards[id]) S.cards[id] = {i:0, e:2.3, d:addDays(today(),1), r:0, l:0, t:Date.now()}; }
export function grade(id, g, trip){
  const c = S.cards[id] || (S.cards[id] = {i:0, e:2.3, d:today(), r:0, l:0});
  const t = today();
  if (g === 0) { c.l++; c.r = 0; c.i = 0; c.e = Math.max(1.5, c.e - .2); c.d = t; }
  else {
    c.r++;
    if (c.r === 1) c.i = g === 2 ? 3 : 1;
    else if (c.r === 2) c.i = g === 2 ? 6 : 3;
    else c.i = Math.round(Math.max(c.i, 1) * c.e * (g === 2 ? 1.3 : 1));
    if (g === 2) c.e = Math.min(2.8, c.e + .1);
    c.i = Math.min(isHard('c:' + id) ? Math.min(Math.ceil(c.i/2), 4) : c.i, MAX_GAP);
    c.d = addDays(t, c.i);
    // Every card comes back once in the two weeks before the trip, spread out so no day piles up.
    if (trip) { const from = addDays(trip, -14); if (t < from && c.d > addDays(trip, -3)) c.d = addDays(from, Math.floor(Math.random()*12)); }
  }
  c.t = Date.now(); save(); return c;
}
export const dueIds = () => { const t = today(); return Object.keys(S.cards).filter(k => S.cards[k].d <= t).sort((a,b) => S.cards[a].d < S.cards[b].d ? -1 : 1); };
// ---- Marked as hard -----------------------------------------------------
// The key is 'c:' and a card, or the question itself ('s:' a sentence, 'q:' a text question, 'tone:', 'pair:', 'num:', 'north:'), or 'v:' and a video.
// on: 1 marked, 0 taken off. n: later days it was answered right. last: the day of the latest try. d: the day it comes back. q: what is needed to ask it again.
export const isHard = k => !!S.hard[k]?.on;
export function setHard(k, on, q){
  const t = today(); S.hard[k] = on ? {t:Date.now(), on:1, n:0, last:t, d:addDays(t, 1), ...(q ? {q} : {})} : {t:Date.now(), on:0};
  const c = on && k.startsWith('c:') && S.cards[k.slice(2)]; if (c && c.d > addDays(t, 1)) { c.d = addDays(t, 1); c.i = Math.min(c.i, 2); c.t = Date.now(); }
  save();
}
// Right on three later days takes it off the list by itself. Returns true when that happens.
export const HARD_DAYS = 3;
export function hardSeen(k, ok){
  const h = S.hard[k]; if (!h?.on) return false; const t = today();
  if (!ok) { h.n = 0; h.d = addDays(t, 1); } else if (h.last !== t) { h.n++; h.d = addDays(t, h.n * 2); }
  h.last = t; h.t = Date.now(); const off = h.n >= HARD_DAYS; if (off) S.hard[k] = {t:Date.now(), on:0}; save(); return off;
}
export const hardKeys = () => Object.keys(S.hard).filter(k => S.hard[k].on).sort((a,b) => S.hard[b].t - S.hard[a].t);

export const strong = () => Object.values(S.cards).filter(c => c.i >= 7).length;

// ---- Backup and sync ----------------------------------------------------
export const exportCode = () => JSON.stringify(S);
export function importCode(txt){
  const o = JSON.parse(txt); if (!o || o.v !== 1 || typeof o.done !== 'object' || typeof o.cards !== 'object') throw new Error('Not a progress backup');
  const b = blank(), n = {...b, ...o, settings:{...b.settings, ...o.settings}};
  // Erasing on one device counts everywhere: the later start wins.
  if ((n.epoch||0) < (S.epoch||0)) return;
  if ((n.epoch||0) > (S.epoch||0)) { S = n; save(); return; }
  // Merge, never overwrite: keep whatever is further along on either device.
  for (const k in n.done) if (!S.done[k] || n.done[k].t < S.done[k].t) S.done[k] = n.done[k];
  for (const k in n.cp) if (!S.cp[k] || (n.cp[k].pass && !S.cp[k].pass) || n.cp[k].score > S.cp[k].score) S.cp[k] = n.cp[k];
  for (const k in n.cards) if (!S.cards[k] || (n.cards[k].t || 0) > (S.cards[k].t || 0)) S.cards[k] = n.cards[k];
  for (const d in n.log) { const a = S.log[d] || {}; for (const s in n.log[d]) a[s] = Math.max(a[s] || 0, n.log[d][s]); S.log[d] = a; }
  for (const k in n.tones) if (!S.tones[k] || n.tones[k].n > S.tones[k].n) S.tones[k] = n.tones[k];
  for (const k in n.say) if (!S.say[k] || n.say[k].n > S.say[k].n) S.say[k] = n.say[k];
  for (const k in n.later) if (!S.later[k] || n.later[k].t > S.later[k].t) S.later[k] = n.later[k];
  for (const k in n.hush) S.hush[k] ||= n.hush[k];
  for (const k in n.hard) if (!S.hard[k] || n.hard[k].t > S.hard[k].t) S.hard[k] = n.hard[k];
  for (const k in n.odd) if (!S.odd[k] || n.odd[k].t > S.odd[k].t) S.odd[k] = n.odd[k];
  for (const k in n.notes) if (!S.notes[k] && !S.noteT[k] || (n.noteT[k]||0) > (S.noteT[k]||0)) { S.notes[k] = n.notes[k]; S.noteT[k] = n.noteT[k] || 0; }
  for (const k in n.gone) S.gone[k] = Math.max(S.gone[k]||0, n.gone[k]);
  const seen = new Set(S.mine.map(m => m.vi)); for (const m of n.mine) if (m && typeof m.vi === 'string' && !seen.has(m.vi)) S.mine.push(m);
  S.mine = S.mine.filter(m => !(S.gone[m.vi] >= (m.t||0))); for (const v in S.gone) if (!S.mine.some(m => m.vi === v)) delete S.cards['mine:' + v];
  const ts = new Set(S.talks.map(x => x.t)); for (const x of n.talks) if (x && !ts.has(x.t)) S.talks.push(x);
  S.talks.sort((x,y) => x.t - y.t); S.base ||= n.base;
  for (const k in n.busy) if (!(k in S.busy) || (n.busyT[k]||0) > (S.busyT[k]||0)) { S.busy[k] = n.busy[k]; S.busyT[k] = n.busyT[k] || 0; }
  if (!S.settings.welcomed || n.setT > S.setT) { S.settings = {...S.settings, ...n.settings, welcomed: S.settings.welcomed || n.settings.welcomed}; S.setT = n.setT; }
  save();
}
