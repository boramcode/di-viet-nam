// Loads the course and turns each unit's content into a list of short "bites".
import {S, today, diff, quiet, save, isHard} from './store.js';

export const C = {course:null, units:[], byId:{}, cards:new Map(), kit:null, bites:new Map(), real:{clips:{}, by:{}, voice:[]}};

export async function loadCourse(){
  const get = async p => { const r = await fetch(p, {cache:'no-cache'}); if (!r.ok) throw new Error(p + ' ' + r.status); return r.json(); };
  C.course = await get('content/course.json');
  const ids = C.course.stages.flatMap(s => s.units);
  const [units, kit, real] = await Promise.all([Promise.all(ids.map(id => get(`content/units/${id}.json`))), get('content/kit.json'), get('content/real.json').catch(() => C.real)]);
  C.kit = kit; C.real = real;
  units.forEach((u, n) => {
    const st = C.course.stages.find(s => s.units.includes(u.id));
    Object.assign(u, C.course.blocks[u.id], {n: n+1, stage: st, days: diff(C.course.blocks[u.id].from, C.course.blocks[u.id].to) + 1});
    for (const c of u.cards) C.cards.set(c[0], {id:c[0], vi:c[0], en:c[1], note:c[2] || '', north:c[3] || '', unit:u.id});
    u.bites = build(u, units[n-2], gaps(n+1).map(g => units[n-g]).filter(x => x?.build?.length)); u.bites.forEach(b => C.bites.set(b.id, b));
    C.byId[u.id] = u;
  });
  C.units = units; mountMine();
}
export function mountMine(){ for (const m of S.mine) C.cards.set('mine:' + m.vi, {id:'mine:' + m.vi, vi:m.vi, en:m.en, note:'Your card', north:'', unit:'mine'}); }

// p: 1 essential (kept in busy blocks), 2 normal plan, 3 bonus.
// strand: Nation's four strands: input, output, study, fluency.
// Lessons come back at growing gaps: about half a week, a week and a half, and three and a half weeks later. The last three units sweep the whole course.
export const gaps = n => n > 21 ? [1,3,7,12,17] : [1,3,7];
function build(u, back, old){
  const L = [], last = u.days, clamp = d => Math.max(1, Math.min(last, d));
  const add = (key, type, day, min, p, strand, title, data) => L.push({id:`${u.id}-${key}`, unit:u.id, type, day:clamp(day), min, p, strand, title, data});
  const size = 6, sets = []; for (let i=0;i<u.cards.length;i+=size) sets.push(u.cards.slice(i, i+size));
  if (sets.length > 1 && sets[sets.length-1].length < 3) { const x = sets.pop(); sets[sets.length-1].push(...x); }
  sets.forEach((s,i) => add('cards'+(i+1), 'cards', i+1, Math.max(3, Math.round(s.length*.7)), 1, 'study', sets.length > 1 ? `New words, set ${i+1} of ${sets.length}` : 'New words', s.map(c => c[0])));
  (u.lessons||[]).forEach((x,i) => add('lesson'+(i+1), 'lesson', x.day, x.min, i && !x.core ? 2 : 1, 'study', x.title, x));
  // k keeps a video's own mark when others are added, moved or taken out around it.
  (u.videos||[]).forEach((x,i) => add('video'+(x.k||i+1), 'video', x.day, Math.max(1, Math.ceil(x.sec/60)), x.core ? 2 : 3, 'input', x.title, x));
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
  if (old.length) {                                      // on the lightest day after the first, so it never lands on a new lesson's heels
    const load = Array(last+1).fill(0); L.forEach(b => { if (b.p < 3) load[b.day] += b.min; });
    let d = last; for (let i=2;i<=last;i++) if (load[i] < load[d]) d = i;
    add('again', 'again', d, 5, u.n > 21 ? 1 : 2, 'study', 'Build on earlier lessons', old.map(x => x.id));
  }
  const ord = {again:-1, cards:0, lesson:1, video:2, drill:3, say:3.5, dialogue:4, reading:5, shadow:6, dictate:6.5, build:7, mission:8, gemini:9, check:10};
  return L.sort((a,b) => a.day - b.day || ord[a.type] - ord[b.type]);
}

export const isBusy = u => S.busy[u.id] ?? u.load === 'light';
export const overdue = u => !S.cp[u.id]?.pass && u.to < today();
// What has to be done in this unit. Being late changes nothing: only the "Busy week" box cuts it to the essentials.
export const need = u => isBusy(u) ? 1 : 2;
export const required = u => u.bites.filter(b => b.p <= need(u));
export const isDone = b => !!(b.hush ? S.hush : S.done)[b.id];
export const link = b => `#${b.hush ? 'hush' : 'bite'}-${b.id}`;

// ---- When you can't talk --------------------------------------------------
// Speaking turns into a silent version of the same material. That never counts as the spoken one, which stays on the list until you do it.
export const speaks = b => ['shadow','say','gemini','mission'].includes(b.type) && !b.data?.quiet;
const twins = new Map();
export function silent(b){
  if (!speaks(b) || b.type === 'mission') return null;
  if (!twins.has(b.id)) twins.set(b.id, {...b, hush:true, ...(b.type === 'say' ? {title:'Spot the tone marks'} : b.type === 'shadow' ? {title:`In your head: ${b.data.title}`, min:3} : {title:`Type it: ${b.data.title}`})});
  return twins.get(b.id);
}
const fit = bs => { const open = bs.filter(b => !isDone(b)); return quiet() ? open.map(b => speaks(b) ? silent(b) : b).filter(b => b && !isDone(b)) : open; };
export const todo = u => fit(required(u));
// Passing a checkpoint moves you on, so the speaking it left behind goes on a list of its own. s: 1 waiting, 0 taken off by hand.
export function keepSpeaking(u){
  const left = required(u).filter(b => speaks(b) && !isDone(b)); left.forEach(b => { S.later[b.id] ||= {t:Date.now(), s:1}; }); if (left.length) save(); return left.filter(b => S.later[b.id].s).length;
}
export function dropSpeaking(id){ S.later[id] = {t:Date.now(), s:0}; save(); }
// Speaking still owed: that list, plus whatever quiet mode is holding back from today.
export function saved(){
  const u = current(), {day} = todayList();
  return [...C.bites.values()].filter(b => speaks(b) && !isDone(b) && (S.later[b.id]?.s || quiet() && b.unit === u.id && b.day <= day && b.p <= need(u)));
}

export const passed = u => !!S.cp[u.id]?.pass;
export const unitPct = u => { if (passed(u)) return 1; const r = required(u); return r.filter(isDone).length / r.length; };
export const coursePct = () => C.units.reduce((a,u) => a + unitPct(u), 0) / C.units.length;
export const tripDate = () => S.settings.trip || C.course.tripDate;
export const current = () => C.units.find(u => !passed(u)) || C.units[C.units.length-1];
export const calendarUnit = () => { const t = today(); return C.units.find(u => t <= u.to) || C.units[C.units.length-1]; };
export const behind = () => C.units.filter(overdue).length;
export const introduced = () => [...C.cards.values()].filter(c => S.cards[c.id]);

// Whole sentences for listening practice: half from this unit, half from earlier ones.
export function sentences(u){
  const from = x => [...(x.dialogue?.lines || []).map(l => [l[1], l[2]]), ...(x.reading?.lines || []), ...(x.build || []), ...x.lessons.flatMap(l => l.body.filter(k => k[0] === 'ex').map(k => [k[1], k[2]]))]
    .filter(([v]) => { const n = v.split(' ').length; return n >= 3 && n <= 8 && !/[{…\/:\d]/.test(v) && !/[.?!]\s/.test(v); });
  const mix = a => a.map(x => [Math.random(), x]).sort((p,q) => p[0]-q[0]).map(x => x[1]), old = gaps(u.n).map(g => C.units[u.n-1-g]).filter(Boolean).flatMap(from);
  return [...mix(from(u)).slice(0, 8 - Math.min(4, old.length)), ...mix(old).slice(0, 4)];
}

export function todayList(){
  const u = current(), t = today(), day = t < u.from ? 1 : Math.min(u.days, diff(u.from, t) + 1);
  const left = todo(u);
  const now = left.filter(b => b.day <= day);
  return {u, day, now: now.length ? now : [], later: left.filter(b => b.day > day), ahead: t < u.from};
}
// Everything not done yet, in a sensible order: this unit, its extras, then the units after it. There is always a next thing until the course ends.
export function upcoming(n = 1){
  const {u, now, later} = todayList(), out = [...now, ...later.filter(b => b.type !== 'check'), ...fit(u.bites.filter(b => b.p > need(u))), ...later.filter(b => b.type === 'check')];
  for (let i = u.n; i < C.units.length && out.length < n; i++) if (!passed(C.units[i])) out.push(...todo(C.units[i]));
  if (out.length < n) out.push(...fit(C.units.flatMap(x => x.bites)).filter(b => !out.includes(b)));
  return [...new Set(out)].slice(0, n);
}
// Best thing to do in the time available. 0 means no limit.
export function suggest(min, due){
  if (!min) { const b = upcoming(1)[0]; return due ? {kind:'review', n:due} : b ? {kind:'bite', b} : {kind:'scroll'}; }
  const {now, later} = todayList(), all = [...now, ...later.filter(b => b.type !== 'check' || !now.length && later.length === 1)];
  if (min <= 2) return due ? {kind:'review', n:Math.min(due, 10)} : {kind:'scroll'};
  if (due >= 12 && min <= 5) return {kind:'review', n:Math.min(due, 24)};
  const fit = all.filter(b => b.min <= min + 1);
  if (fit.length) return {kind:'bite', b: min >= 10 ? fit.reduce((a,b) => b.min > a.min && b.day <= a.day ? b : a, fit[0]) : fit[0]};
  return due ? {kind:'review', n:Math.min(due, min*5)} : {kind:'scroll'};
}

// Text pasted into Gemini. Built from the unit plus everything learned so far. `typed` is the version for when you can't talk.
export function geminiPrompt(u, g, name, typed){
  const known = [], end = C.units.indexOf(u);
  for (let i=0;i<=end;i++) for (const c of C.units[i].cards) known.push(c[0].replace('{name}', name || '…'));
  // Older words to work in: the ones marked as hard or missed most, then a few from each earlier unit that is due to come back.
  const any = a => a.map(x => [Math.random(), x]).sort((p,q) => p[0]-q[0]).map(x => x[1]), old = C.units.slice(0, Math.max(0, end)).flatMap(x => x.cards.map(c => c[0])).filter(w => !w.includes('{'));
  const slips = w => (isHard('c:' + w) ? 100 : 0) + (S.cards[w]?.l || 0), weak = old.filter(slips).sort((a,b) => slips(b) - slips(a)).slice(0, 4), back = [...new Set([...weak, ...gaps(u.n).flatMap(x => any((C.units[end-x]?.cards || []).map(c => c[0]).filter(w => !w.includes('{'))).slice(0, 2))])].slice(0, 9);
  const who = name ? `My name is ${name}. ` : '';
  const lvl = u.n <= 5 ? 'an absolute beginner' : u.n <= 11 ? 'a beginner who can order food and ask simple questions' : u.n <= 17 ? 'an upper beginner who can talk about daily life' : 'a strong beginner getting ready to travel';
  return `Let's do a Vietnamese role-play ${typed ? "by text chat. I can't talk out loud right now, so I'll type and you type back" : 'out loud'}. ${who}I am ${lvl}, learning SOUTHERN (Saigon) Vietnamese for a trip in March.

YOUR ROLE: ${g.role}.
THE SCENE: ${g.goal}

HOW TO ${typed ? 'WRITE' : 'SPEAK'}
- Use Southern words${typed ? '' : ' and, if you can, a Southern accent'}: ly, tô, muỗng, mắc, ngàn, heo, quẹo, má, nha, vậy, hả. Avoid cốc, bát, thìa, đắt, nghìn, lợn, rẽ, nhé.
- One or two short sentences per turn, then stop and wait for me.${typed ? '' : ' Speak slowly and clearly.'}
- Stay in role and in Vietnamese. Use pronouns that fit our ages.
- Mostly use words from my list. Add at most one new word every few turns, and make its meaning clear from context.

HOW TO HELP
${typed ? "- If I type a question mark on its own, I'm stuck. Give me a short English hint, not the answer." : "- Give me time. If I'm stuck for about eight seconds, offer a short English hint, not the answer."}
- Correct only mistakes that would confuse a real person. Say the right version, have me repeat it once, then carry on.
${typed ? '- If I leave out tone marks or get one wrong, write my sentence back once with the right marks, then carry on.' : `- Listen to my voice itself, not only the words. When one of my tones is clearly wrong, tell me which word it sounded like, say the right one, have me repeat it once, then carry on. One tone fix per turn at most.
- If you aren't sure about a tone, don't guess. In the South, hỏi and ngã sound the same, so never correct one for the other.`}
- ${g.push}${typed ? ' Skip any part of this that needs you to hear me.' : ''}

I SHOULD TRY TO USE: ${g.must.join(' | ')}
${back.length ? `
OLDER WORDS TO BRING BACK: ${back.join(' | ')}
Steer the talk so I need at least three of these. Don't say them for me first.
` : ''}
WORDS I KNOW: ${known.join(', ')}

WHEN I ${typed ? 'TYPE' : 'SAY'} "kết thúc", stop the role-play and tell me in English:
1. Two things I did well.
2. Up to three corrections, each on its own line, exactly like this: Vietnamese sentence = English meaning. Include anything I said that was correct but that people in Saigon would say another way.${typed ? '' : ' Include words where my tone was off.'}
3. One phrase to learn for next time, in the same format.${typed ? '' : "\n4. Which tone I should work on most, from what you heard. If you couldn't hear my tones well enough, say so."}

Start now, in role, with your first line.`;
}
