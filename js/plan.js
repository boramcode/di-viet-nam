// Loads the course and turns each unit's content into a list of short "bites".
import {S, today, diff} from './store.js';

export const C = {course:null, units:[], byId:{}, cards:new Map(), kit:null, bites:new Map()};

export async function loadCourse(){
  const get = async p => { const r = await fetch(p); if (!r.ok) throw new Error(p + ' ' + r.status); return r.json(); };
  C.course = await get('content/course.json');
  const ids = C.course.stages.flatMap(s => s.units);
  const [units, kit] = await Promise.all([Promise.all(ids.map(id => get(`content/units/${id}.json`))), get('content/kit.json')]);
  C.kit = kit;
  units.forEach((u, n) => {
    const st = C.course.stages.find(s => s.units.includes(u.id));
    Object.assign(u, C.course.blocks[u.id], {n: n+1, stage: st, days: diff(C.course.blocks[u.id].from, C.course.blocks[u.id].to) + 1});
    for (const c of u.cards) C.cards.set(c[0], {id:c[0], vi:c[0], en:c[1], note:c[2] || '', north:c[3] || '', unit:u.id});
    u.bites = build(u, units[n-2]); u.bites.forEach(b => C.bites.set(b.id, b));
    C.byId[u.id] = u;
  });
  C.units = units; mountMine();
}
export function mountMine(){ for (const m of S.mine) C.cards.set('mine:' + m.vi, {id:'mine:' + m.vi, vi:m.vi, en:m.en, note:'Your card', north:'', unit:'mine'}); }

// p: 1 essential (kept in busy blocks), 2 normal plan, 3 bonus.
// strand: Nation's four strands: input, output, study, fluency.
function build(u, back){
  const L = [], last = u.days, clamp = d => Math.max(1, Math.min(last, d));
  const add = (key, type, day, min, p, strand, title, data) => L.push({id:`${u.id}-${key}`, unit:u.id, type, day:clamp(day), min, p, strand, title, data});
  const size = 6, sets = []; for (let i=0;i<u.cards.length;i+=size) sets.push(u.cards.slice(i, i+size));
  if (sets.length > 1 && sets[sets.length-1].length < 3) { const x = sets.pop(); sets[sets.length-1].push(...x); }
  sets.forEach((s,i) => add('cards'+(i+1), 'cards', i+1, Math.max(3, Math.round(s.length*.7)), 1, 'study', sets.length > 1 ? `New words, set ${i+1} of ${sets.length}` : 'New words', s.map(c => c[0])));
  (u.lessons||[]).forEach((x,i) => add('lesson'+(i+1), 'lesson', x.day, x.min, i ? 2 : 1, 'study', x.title, x));
  (u.videos||[]).forEach((x,i) => add('video'+(i+1), 'video', x.day, Math.max(1, Math.ceil(x.sec/60)), x.core ? 2 : 3, 'input', x.title, x));
  if (u.dialogue) { add('dialogue', 'dialogue', u.dialogue.day, 4, 1, 'input', `Listen: ${u.dialogue.title}`, u.dialogue); add('shadow', 'shadow', u.dialogue.day+1, 5, 2, 'fluency', `Shadow: ${u.dialogue.title}`, u.dialogue); }
  if (u.drill) add('drill', 'drill', u.drill.day, u.drill.min, 2, 'study', u.drill.title, u.drill);
  if (u.north) add('north', 'drill', u.north.day, u.north.min, 2, 'input', u.north.title, {...u.north, kind:'north'});
  if (back?.dialogue) add('replay', 'shadow', 2, 4, 2, 'fluency', `From memory: ${back.dialogue.title}`, {...back.dialogue, blind:true});
  if (u.n > 1 && u.cards.length) add('say', 'say', 2, 3, 2, 'output', 'Say the tones', null);
  if (u.n > 1 && u.dialogue) add('dictate', 'dictate', 3, 4, 2, 'input', 'Listen and rebuild', null);
  if (u.reading) add('reading', 'reading', u.reading.day, 4, 2, 'input', `Read: ${u.reading.title}`, u.reading);
  if (u.build?.length) add('build', 'build', last, 3, 2, 'output', 'Build sentences', u.build);
  (u.gemini||[]).forEach((x,i,a) => add('gemini'+(i+1), 'gemini', x.day, x.min, i === a.length-1 ? 1 : 2, i === a.length-1 ? 'output' : 'fluency', `Gemini Live: ${x.title}`, x));
  if (u.mission) add('mission', 'mission', u.mission.day, u.mission.min, u.mission.core ? 1 : 3, 'output', `Mission: ${u.mission.title}`, u.mission);
  add('check', 'check', last, 6, 1, 'fluency', 'Checkpoint', null);
  const ord = {cards:0, lesson:1, video:2, drill:3, say:3.5, dialogue:4, reading:5, shadow:6, dictate:6.5, build:7, mission:8, gemini:9, check:10};
  return L.sort((a,b) => a.day - b.day || ord[a.type] - ord[b.type]);
}

export const isBusy = u => S.busy[u.id] ?? u.load === 'light';
export const overdue = u => !S.cp[u.id]?.pass && u.to < today();
// What has to be done in this unit right now.
export const need = u => (isBusy(u) || overdue(u)) ? 1 : 2;
export const required = u => u.bites.filter(b => b.p <= need(u));
export const isDone = b => !!S.done[b.id];
export const passed = u => !!S.cp[u.id]?.pass;
export const unitPct = u => { if (passed(u)) return 1; const r = required(u); return r.filter(isDone).length / r.length; };
export const coursePct = () => C.units.reduce((a,u) => a + unitPct(u), 0) / C.units.length;
export const tripDate = () => S.settings.trip || C.course.tripDate;
export const current = () => C.units.find(u => !passed(u)) || C.units[C.units.length-1];
export const calendarUnit = () => { const t = today(); return C.units.find(u => t <= u.to) || C.units[C.units.length-1]; };
export const behind = () => C.units.filter(overdue).length;
export const introduced = () => [...C.cards.values()].filter(c => S.cards[c.id]);

// Whole sentences for listening practice: five from this unit, three from the last few.
export function sentences(u){
  const from = x => [...(x.dialogue?.lines || []).map(l => [l[1], l[2]]), ...(x.reading?.lines || []), ...(x.build || []), ...x.lessons.flatMap(l => l.body.filter(k => k[0] === 'ex').map(k => [k[1], k[2]]))]
    .filter(([v]) => { const n = v.split(' ').length; return n >= 3 && n <= 8 && !/[{…\/:\d]/.test(v) && !/[.?!]\s/.test(v); });
  const mix = a => a.map(x => [Math.random(), x]).sort((p,q) => p[0]-q[0]).map(x => x[1]), old = C.units.slice(Math.max(0, u.n-4), u.n-1).flatMap(from);
  return [...mix(from(u)).slice(0, 8 - Math.min(3, old.length)), ...mix(old).slice(0, 3)];
}

export function todayList(){
  const u = current(), t = today(), day = t < u.from ? 1 : Math.min(u.days, diff(u.from, t) + 1);
  const left = required(u).filter(b => !isDone(b));
  const now = left.filter(b => b.day <= day);
  return {u, day, now: now.length ? now : [], later: left.filter(b => b.day > day), ahead: t < u.from};
}
// Best thing to do in the time available.
export function suggest(min, due){
  const {now, later} = todayList(), all = [...now, ...later.filter(b => b.type !== 'check' || !now.length && later.length === 1)];
  if (min <= 2) return due ? {kind:'review', n:Math.min(due, 10)} : {kind:'scroll'};
  if (due >= 12 && min <= 5) return {kind:'review', n:Math.min(due, 24)};
  const fit = all.filter(b => b.min <= min + 1);
  if (fit.length) return {kind:'bite', b: min >= 10 ? fit.reduce((a,b) => b.min > a.min && b.day <= a.day ? b : a, fit[0]) : fit[0]};
  return due ? {kind:'review', n:Math.min(due, min*5)} : {kind:'scroll'};
}

// Text pasted into Gemini. Built from the unit plus everything learned so far.
export function geminiPrompt(u, g, name){
  const known = [], end = C.units.indexOf(u);
  for (let i=0;i<=end;i++) for (const c of C.units[i].cards) known.push(c[0].replace('{name}', name || '…'));
  const core = known.slice(-90), who = name ? `My name is ${name}. ` : '';
  const lvl = u.n <= 5 ? 'an absolute beginner' : u.n <= 11 ? 'a beginner who can order food and ask simple questions' : u.n <= 17 ? 'an upper beginner who can talk about daily life' : 'a strong beginner getting ready to travel';
  return `Let's do a spoken Vietnamese role-play. ${who}I am ${lvl}, learning SOUTHERN (Saigon) Vietnamese for a trip in March.

YOUR ROLE: ${g.role}.
THE SCENE: ${g.goal}

HOW TO SPEAK
- Use Southern words and, if you can, a Southern accent: ly, tô, muỗng, mắc, ngàn, heo, quẹo, má, nha, vậy, hả. Avoid cốc, bát, thìa, đắt, nghìn, lợn, rẽ, nhé.
- One or two short sentences per turn, then stop and wait for me. Speak slowly and clearly.
- Stay in role and in Vietnamese. Use pronouns that fit our ages.
- Mostly use words from my list. Add at most one new word every few turns, and make its meaning clear from context.

HOW TO HELP
- Give me time. If I'm stuck for about eight seconds, offer a short English hint, not the answer.
- Correct only mistakes that would confuse a real person. Say the right version, have me repeat it once, then carry on.
- If a word came out as a different word because of my tone, tell me which word you heard.
- ${g.push}

I SHOULD TRY TO USE: ${g.must.join(' | ')}

WORDS I KNOW: ${core.join(', ')}

WHEN I SAY "kết thúc", stop the role-play and tell me in English:
1. Two things I did well.
2. Up to three corrections, each on its own line, exactly like this: Vietnamese sentence = English meaning
3. One phrase to learn for next time, in the same format.

Start now, in role, with your first line.`;
}
