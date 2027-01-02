// The pages: Today, Course, Unit, Practice, Phrasebook, Progress.
import {S, save, resetAll, setPref, setBusy, dropMine, today, addDays, diff, nice, fromIso, weekStart, weekMinutes, minutesOn, strong, hardKeys, setHard, exportCode, importCode, logMinutes, clock, quiet, setQuiet} from './store.js';
import {C, current, calendarUnit, behind, required, isDone, passed, unitPct, coursePct, isBusy, overdue, need, todayList, upcoming, suggest, tripDate, geminiPrompt, introduced, mountMine, link, speaks, saved, dropSpeaking} from './plan.js';
import {esc, TONES, TONE_KEYS, contour, parse, spoken, numToVi} from './viet.js';
import {say, playTone, canListen, canRecord, hasRecorded, keyOf} from './audio.js';
import * as P from './pitch.js';
import {toneCheck, canCheck, wordFor} from './tonecheck.js';
import {isOn, status, lastSync, syncNow, connect, disconnect, copyKey} from './sync.js';
import {person, odd, setOdd} from './person.js';
import {Q, run, vi, fill, speaker, both, icon, pick, shuffle, cardQ, dueNow, hardQ, hardBtn} from './quiz.js';
import {SCREENS, tonesTable, notes, bindNotes, geminiView, review, player, parseFixes, VIDEO_LANG} from './bites.js';

const $ = (el, s) => el.querySelector(s), $$ = (el, s) => [...el.querySelectorAll(s)];
const TYPE = {cards:['cards','Words'], lesson:['book','Lesson'], video:['video','Video'], dialogue:['ear','Listening'], shadow:['mic','Speaking'], say:['mic','Tone check'], dictate:['ear','Listening'], reading:['eye','Reading'], drill:['ear','Ear training'], again:['blocks','Revision'], build:['blocks','Grammar'], gemini:['chat','Gemini Live'], mission:['flag','Mission'], check:['tile','Checkpoint']};
const range = u => `${nice(u.from)} – ${fromIso(u.from).getMonth() === fromIso(u.to).getMonth() ? fromIso(u.to).getDate() : nice(u.to)}`;

// ---- Progress: the same plain, labelled bar on every page ----------------
const progressBar = (label, note, share) => { const pc = Math.round(share*100); return `<div class="prog"><p><b>${label}</b><span>${note}</span><strong>${pc}%</strong></p><div class="track" role="progressbar" aria-label="${label}" aria-valuenow="${pc}" aria-valuemin="0" aria-valuemax="100"><i style="width:${pc}%"></i></div></div>`; };
export const courseBar = () => progressBar('Course progress', `${C.units.filter(passed).length} of ${C.units.length} checkpoints`, coursePct());

const kind = b => b.hush ? [b.type === 'gemini' ? 'chat' : b.type === 'say' ? 'eye' : 'blocks', 'Silent practice'] : b.type === 'lesson' && b.data.g ? ['book', 'Grammar'] : TYPE[b.type];
const biteRow = (b, held) => { const [ic, label] = kind(b); return `<a class="bite${isDone(b) ? ' done' : ''}" href="${link(b)}"><span class="bi">${icon(isDone(b) ? 'check' : ic)}</span><span class="bt"><b>${esc(b.title)}</b><small>${held ? `Checkpoint ${C.byId[b.unit].n} · ` : ''}${label} · ${b.min} min${b.p === 3 ? ' · bonus' : ''}${!held && quiet() && speaks(b) && !b.hush && !isDone(b) ? ' · waiting until you can talk' : ''}</small></span></a>`; };
// The quiet switch, and the speaking it has put aside.
const talkBox = () => {
  const list = saved(), q = quiet(), min = list.reduce((a,b) => a + b.min, 0), n = list.length;
  return `<label class="sw"><input type="checkbox" id="quiet" ${q ? 'checked' : ''}><span><b>I can't talk right now</b><small>${q ? 'Speaking is on hold, and silent practice takes its place. Listening still makes sound, so use headphones. This turns itself off overnight.' : 'Swaps speaking for silent practice, and keeps the speaking for later.'}</small></span></label>${n && !q ? `<a class="feedlink" href="${link(list[0])}">${icon('mic')}<span><b>Catch up on speaking</b><small>${n} saved, about ${min} min. Doing them late works as revision.</small></span></a>` : ''}${n ? `<details class="more"><summary>${q ? `Waiting until you can talk (${n})` : `See ${n === 1 ? 'it' : `all ${n}`}`}</summary>${list.map(b => `<div class="held">${biteRow(b, true)}${S.later[b.id]?.s ? `<button class="x" data-drop="${b.id}" aria-label="Take ${esc(b.title)} off this list">${icon('close')}</button>` : ''}</div>`).join('')}</details>` : ''}`;
};

function paceLine(){
  const n = behind(), cal = calendarUnit(), cur = current(), lead = cur.n - cal.n;
  if (n > 1) return `You're ${n} checkpoints behind.`;
  if (n === 1) return `You're one checkpoint behind.`;
  if (lead === 1 && passed(cal)) return "The last one is done early, so you're free to get ahead.";
  if (lead > 1) return `You're ${lead - 1} checkpoint${lead > 2 ? 's' : ''} ahead. Nice.`;
  return "You're on schedule.";
}
// The plan is a minimum to stay on schedule, never a limit: past it, the bar simply keeps its marker and grows.
const goalBar = () => { const m = Math.round(weekMinutes()), h = m/60, max = Math.max(300, m*1.1), t = m < 60 ? m + ' min' : h.toFixed(1) + ' h'; return `<div class="wk"><div class="wkb" role="img" aria-label="${m} minutes this week"><i style="width:${m/max*100}%"></i><em style="left:${240/max*100}%"></em></div><p>${h >= 4 ? `<b>${t}</b> this week. That's past the plan, and everything extra counts.` : `<b>${t}</b> this week. The plan needs about 3 to 4 hours. Do as much more as you like.`}</p></div>`; };

const plain = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/đ/gi,'d').toLowerCase();
const row = (v, e, n) => `<div class="ph"><button class="pv" data-show="${esc(fill(v))}" data-en="${esc(fill(e))}"><b lang="vi">${esc(fill(v))}</b><span>${esc(fill(e))}</span>${n && S.settings.north ? `<small>North: <span lang="vi">${esc(n)}</span></small>` : ''}</button><div class="sp2">${speaker(v)}${person(v)}</div></div>`;
// Whole words first, so "no" finds không before it finds "noisy". Tone marks are optional.
function lookup(q, max = 60){
  const seen = new Set(), hit = c => { const t = ` ${plain(c.vi + ' ' + c.en + ' ' + c.north).replace(/[^a-z0-9]+/g, ' ')} `; return t.includes(` ${q} `) ? 2 : t.includes(q) ? 1 : 0; };
  return [...C.cards.values(), ...C.kit.groups.flatMap(g => g.items.map(([v,e]) => ({vi:v, en:e, north:''})))].map(c => [hit(c), c]).filter(([h, c]) => h && !seen.has(plain(c.vi)) && seen.add(plain(c.vi))).sort((a,b) => b[0]-a[0]).slice(0, max).map(x => x[1]);
}
const GRAM = ['Sentences','Questions and answers','People and requests','Counting','Time and stories','Small words'];

// Help without leaving the activity: search every word, or reread this unit's lessons.
export function helpBox(u){
  const d = document.createElement('dialog'); d.className = 'dlg wide help';
  d.innerHTML = `<button class="cl" aria-label="Close">${icon('close')}</button><div class="hb"></div>`; document.body.append(d); d.querySelector('.cl').onclick = () => d.close(); d.onclose = () => d.remove(); d.showModal();
  const box = $(d, '.hb'), ls = [...(u ? u.bites.filter(b => b.type === 'lesson') : []), ...C.units.flatMap(x => x === u ? [] : x.bites.filter(b => b.type === 'lesson' && b.data.g))];
  const lesson = b => `<button class="bite" data-l="${b.id}"><span class="bi">${icon('book')}</span><span class="bt"><b>${esc(b.title)}</b>${b.data.g ? `<span class="pat">${esc(b.data.g)}</span>` : ''}</span></button>`;
  const home = (q0 = '') => {
    box.innerHTML = `<h2>Look it up</h2><label class="nt" for="hq">A word, in English or Vietnamese, or a grammar idea</label><input id="hq" type="search" autocomplete="off" placeholder="bill, không, how to ask…"><div class="hr"></div>`;
    const inp = $(box, '#hq'), out = $(box, '.hr');
    const draw = () => { const q = plain(inp.value.trim()), hits = q ? lookup(q, 25) : [], gs = q ? ls.filter(b => plain(`${b.title} ${b.data.g || ''} ${b.data.topic || ''} ${b.data.body.map(k => JSON.stringify(k)).join(' ')}`).includes(q)).slice(0, 5) : [];
      out.innerHTML = q ? (hits.length || gs.length ? hits.map(c => row(c.vi, c.en, c.north)).join('') + (gs.length ? `<h2>Lessons</h2>${gs.map(lesson).join('')}` : '') : '<p>No match. Try one shorter word.</p>') : u ? `<h2>Lessons in this checkpoint</h2>${ls.filter(b => b.unit === u.id).map(lesson).join('')}${u.cards.length ? `<h2>Its words</h2>${u.cards.map(c => row(c[0], c[1], c[3])).join('')}` : ''}` : '';
      $$(out, '[data-l]').forEach(b => b.onclick = () => { const x = C.bites.get(b.dataset.l), q1 = inp.value; box.innerHTML = `<button class="back link">${icon('back')} Back to search</button><div class="hl"></div>`; SCREENS.lesson($(box, '.hl'), x, () => home(q1)); $(box, '.hl [data-done]').textContent = 'Back to search'; $(box, '.back').onclick = () => home(q1); d.scrollTo(0, 0); }); };
    inp.value = q0; inp.oninput = draw; draw();
  };
  home();
}

export const VIEWS = {
  today(el, go){
    const {u, now, ahead} = todayList(), due = dueNow().length, trip = diff(today(), tripDate()), list = now.length ? now : upcoming(5), more = now.length ? upcoming(now.length + 5).filter(b => !now.includes(b)) : [];
    const allDone = !list.length;
    el.innerHTML = `<section class="band"><div class="in"><div class="hello"><p class="date">${fromIso(today()).toLocaleDateString('en-US', {weekday:'long', month:'long', day:'numeric'})}</p><h1>${trip > 0 ? `${trip} days to Vietnam` : trip === 0 ? 'Today is the day' : 'Welcome back'}</h1><p>Checkpoint ${u.n} of ${C.units.length}: <a href="#unit-${u.id}">${esc(u.title)}</a>. ${overdue(u) ? 'It was due' : 'Finish it by'} ${fromIso(u.to).toLocaleDateString('en-US',{weekday:'long'})}, ${nice(u.to)}. ${paceLine()}</p></div>${courseBar()}</div></section>
      <div class="in two"><section class="gap"><h2>How long have you got?</h2><div class="chips" role="group" aria-label="Minutes available">${[2,5,10,20,0].map(m => `<button class="chip" data-m="${m}" aria-pressed="false">${m ? m + ' min' : 'No limit'}</button>`).join('')}</div><div class="sug" aria-live="polite"></div>${talkBox()}
      <a class="feedlink" href="#scroll">${icon('scroll')}<span><b>Scroll in Vietnamese</b><small>Same thumb movement as Reels, for as long as you like</small></span></a></section>
      <section><h2>${allDone ? 'All done here' : now.length ? 'Today' : ahead ? 'A head start' : 'Today is done. Keep going'}</h2>${due ? `<a class="bite" href="#review"><span class="bi">${icon('cards')}</span><span class="bt"><b>Review ${due} card${due > 1 ? 's' : ''}</b><small>Spaced repetition · ${Math.max(1, Math.ceil(due/6))} min</small></span></a>` : ''}${list.map(b => biteRow(b)).join('')}${allDone && !due ? '<p>You finished the whole course. The feed, the Tone lab and Gemini Live never run out.</p>' : ''}${more.length ? `<details class="more"><summary>Want to do more today?</summary>${more.map(b => biteRow(b)).join('')}</details>` : ''}${goalBar()}${status.state === 'key' ? '<p class="nope"><a href="#progress">Sync has stopped. Connect it again.</a></p>' : ''}</section></div>`;
    const pickM = m => { try { localStorage.setItem('dvn-gap', m); } catch {} $$(el, '.chip').forEach(c => c.setAttribute('aria-pressed', +c.dataset.m === m)); const s = suggest(m, due), box = $(el, '.sug');
      const [href, t, sub] = s.kind === 'review' ? [`#review-${s.n}`, `Review ${s.n} card${s.n > 1 ? 's' : ''}`, m ? 'The best use of a short gap' : 'First up, then one activity after another'] : s.kind === 'scroll' ? ['#scroll', 'Scroll in Vietnamese', 'A few cards, no commitment'] : [link(s.b), s.b.title, m ? `${kind(s.b)[1]} · ${s.b.min} min` : 'First up, then one activity after another'];
      box.innerHTML = `<a class="start" href="${href}"><span><small>${esc(sub)}</small><b>${esc(t)}</b></span>${icon('play')}</a>`; };
    let m0 = 5; try { m0 = +(localStorage.getItem('dvn-gap') ?? 5); } catch {}
    $$(el, '.chip').forEach(c => c.onclick = () => pickM(+c.dataset.m)); pickM([0,2,5,10,20].includes(m0) ? m0 : 5);
    $(el, '#quiet').onchange = e => { setQuiet(e.target.checked); VIEWS.today(el, go); $(el, '#quiet').focus(); };
    $$(el, '[data-drop]').forEach(b => b.onclick = () => { dropSpeaking(b.dataset.drop); VIEWS.today(el, go); });
    if (!S.settings.welcomed) welcome(el, () => go());
  },

  course(el){
    el.innerHTML = `<div class="in page"><h1>The course</h1><p class="lead">24 checkpoints, two a week, Monday–Thursday and Friday–Sunday. ${paceLine()}</p>
      ${courseBar()}
      ${C.course.stages.map((s,i) => `<section class="stage"><h2>${esc(s.title)}</h2><p>${esc(s.goal)}</p><div class="ulist">${s.units.map(id => { const u = C.byId[id], r = required(u), left = r.filter(b => !isDone(b)).reduce((a,b) => a+b.min, 0); return `<a class="urow${passed(u) ? ' ok' : ''}${overdue(u) ? ' late' : ''}" href="#unit-${id}"><span class="bi">${passed(u) ? icon('check') : u.n}</span><span><b>${esc(u.title)}</b><small>${range(u)} · ${esc(u.why)}</small></span><em>${passed(u) ? 'Passed ' + S.cp[u.id].score + '%' : overdue(u) ? 'Overdue' : left + ' min left' + (isBusy(u) ? ', light' : '')}</em></a>`; }).join('')}</div></section>`).join('')}
      <section class="stage"><h2>After the trip</h2><p>There's room for more. Each unit is one small content file, so new stages can be added without touching the site's code.</p></section></div>`;
  },

  unit(el, go, id){
    const u = C.byId[id]; if (!u) return go('#course');
    const busy = isBusy(u), lv = need(u), byDay = Array.from({length:u.days}, (_,i) => u.bites.filter(b => b.day === i+1 && b.p <= lv)), extra = u.bites.filter(b => b.p > lv), prev = C.units[u.n-2], next = C.units[u.n];
    const mins = required(u).reduce((a,b) => a+b.min, 0);
    el.innerHTML = `<div class="in page"><a class="back" href="#course">${icon('back')} Course</a><header class="uh"><div><p class="date">${range(u)} · ${esc(u.why)}</p><h1>${u.n}. ${esc(u.title)}</h1><p>${mins} minutes over ${u.days} days, plus daily reviews.${passed(u) ? ` <b>Passed with ${S.cp[u.id].score}%.</b>` : ''}</p></div></header>${passed(u) ? '' : (r => progressBar('This checkpoint', `${r.filter(isDone).length} of ${r.length} activities`, unitPct(u)))(required(u))}
      <h2>By the end you can</h2><ul class="can">${u.can.map(c => `<li>${esc(c)}</li>`).join('')}</ul>
      <label class="sw"><input type="checkbox" id="busy" ${busy ? 'checked' : ''}><span><b>Busy week: essentials only</b><small>Turn on for midterms, travel or catching up. Everything else moves to optional.</small></span></label>
      ${byDay.map((bs,i) => bs.length ? `<section class="day"><h2>${fromIso(addDays(u.from, i)).toLocaleDateString('en-US',{weekday:'long', month:'short', day:'numeric'})}</h2>${bs.map(b => biteRow(b)).join('')}</section>` : '').join('')}
      ${extra.length ? `<section class="day"><h2>Optional extras</h2>${extra.map(b => biteRow(b)).join('')}</section>` : ''}
      ${u.cards.length ? `<section class="day"><h2>Words in this unit</h2><div class="wl">${u.cards.map(c => `<div>${vi(c[0])}<div class="sp2">${speaker(c[0])}${person(c[0])}</div><span>${esc(fill(c[1]))}</span></div>`).join('')}</div></section>` : ''}
      <section class="day">${notes(u.id)}</section>
      <nav class="pn">${prev ? `<a class="btn" href="#unit-${prev.id}">${icon('back')} ${prev.n}. ${esc(prev.title)}</a>` : '<span></span>'}${next ? `<a class="btn" href="#unit-${next.id}">${next.n}. ${esc(next.title)}</a>` : ''}</nav></div>`;
    bindNotes(el); $(el, '#busy').onchange = e => { setBusy(u.id, e.target.checked); VIEWS.unit(el, go, id); };
  },

  practice(el){
    const due = dueNow().length, hard = hardKeys().length, seen = introduced().length;
    const items = [['#review','cards', due ? `Review ${due} due card${due>1?'s':''}` : 'Reviews', due ? 'The most valuable minutes on this site' : 'Nothing due, but you can practice ahead'],['#hard','flag','Marked as hard', hard ? `${hard} saved. Practice them any time` : 'Tap Hard on any question and it\'s saved here'],['#scroll','scroll','Scroll in Vietnamese','Quick cards in a feed, for as long as you like'],['#grammar','blocks','Grammar','Every pattern in one place, with practice'],['#tones','wave','Tone lab','Hear the tones, test your ear and get your voice checked'],['#people','person','Real people','Hear teachers say your words, and check this site\'s voice'],['#sound','eye','Sound it out','Type any word and see how to read it'],['#numbers','hash','Number dictation','Prices and numbers at speed'],['#gemini','chat','Gemini Live library','Every conversation prompt, plus a free-talk one'],['#videos','video','Video library','All course videos in one place'],['#mine','pen','My cards',`${S.mine.length} of your own. Add words you meet`]];
    el.innerHTML = `<div class="in page"><h1>Practice</h1><p class="lead">For any gap in the day. None of this is required, and all of it counts. ${seen ? `You've met ${seen} words so far.` : ''}</p><div class="grid">${items.map(([h,i,t,s]) => `<a class="pc" href="${h}">${icon(i)}<b>${t}</b><small>${s}</small></a>`).join('')}</div></div>`;
  },

  // Every word next to a real person saying it, so the computer voice never has to be taken on trust.
  people(el, go){
    const bad = odd(), word = k => [...C.cards.values()].find(c => keyOf(fill(c.vi)) === k), here = current().n;
    const list = u => `<div class="wl">${u.cards.map(c => `<div>${vi(c[0])}<div class="sp2">${speaker(c[0])}${person(c[0])}</div><span>${esc(fill(c[1]))}</span></div>`).join('')}</div>`;
    el.innerHTML = `<div class="in page"><a class="back" href="#practice">${icon('back')} Practice</a><h1>Real people</h1><p class="lead">This site's voice is computer-made. ${icon('person')} plays a real person saying the same word, usually a few seconds of a Southern teacher's video. Where the two differ, copy the person.</p>
      ${bad.length ? `<section class="day"><h2>Marked as sounding wrong</h2><div class="wl one">${bad.map(k => { const c = word(k); return `<div><span class="hv" lang="vi">${esc(c ? fill(c.vi) : k)}</span><div class="sp2">${speaker(c ? c.vi : k)}${person(c ? c.vi : k)}</div><button class="x" data-ok="${esc(k)}" aria-label="Take this off the list">${icon('close')}</button><span>${c ? esc(fill(c.en)) : ''}</span></div>`; }).join('')}</div><button class="btn" data-copy>Copy this list</button><p class="hint">Paste it to Claude to have those recordings replaced.</p></section>` : ''}
      ${C.units.map(u => u.cards.length ? `<details class="day"${u.n === here ? ' open' : ''}><summary>${u.n}. ${esc(u.title)}</summary>${list(u)}</details>` : '').join('')}</div>`;
    $$(el, '[data-ok]').forEach(b => b.onclick = () => { setOdd(b.dataset.ok, false); VIEWS.people(el, go); });
    const cp = $(el, '[data-copy]'); if (cp) cp.onclick = async () => { const t = 'These recordings sound wrong: ' + bad.join(', '); try { await navigator.clipboard.writeText(t); cp.textContent = 'Copied'; } catch { cp.insertAdjacentHTML('afterend', `<textarea class="ta" readonly>${esc(t)}</textarea>`); } };
  },

  // Every pattern the course teaches, and a quiz on the ones already met.
  grammar(el, go){
    const G = C.units.flatMap(u => u.bites.filter(b => b.type === 'lesson' && b.data.g)), met = G.filter(b => isDone(b) || passed(C.byId[b.unit]));
    el.innerHTML = `<div class="in page"><a class="back" href="#practice">${icon('back')} Practice</a><h1>Grammar</h1><p class="lead">Vietnamese grammar is mostly word order and small words. Verbs never change. These ${G.length} patterns cover the course, and each one arrives in its checkpoint. You can look one up any time.</p>
      <div class="z">${met.length ? `<button class="btn go" data-q>Practice the ${met.length === 1 ? 'one' : met.length} you've met</button>` : '<p class="hint">Mixed practice opens here once you finish your first grammar lesson, in checkpoint 2.</p>'}</div>
      ${GRAM.map(t => `<section class="day"><h2>${t}</h2>${G.filter(b => b.data.topic === t).map(b => `<a class="bite${isDone(b) ? ' done' : ''}" href="${link(b)}"><span class="bi">${icon(isDone(b) ? 'check' : 'book')}</span><span class="bt"><b>${esc(b.title)}</b><span class="pat">${esc(b.data.g)}</span><small>Checkpoint ${C.byId[b.unit].n} · ${b.min} min</small></span></a>`).join('')}</section>`).join('')}</div>`;
    const q = $(el, '[data-q]'); if (q) q.onclick = () => {
      const z = $(el, '.z'), time = clock(), lines = met.flatMap(b => b.data.body.filter(k => k[0] === 'ex' && !/[…–\/{]/.test(k[1]) && k[1].split(' ').length > 2 && k[1].split(' ').length < 10)), asks = met.flatMap(b => b.data.body.filter(k => k[0] === 'check'));
      $$(el, '.day').forEach(d => d.hidden = true); run(z, shuffle([...pick(asks, 5).map(k => ({...Q.text([k[1], k[2], k[3]]), why:k[4]})), ...pick(lines, 5).map(k => Q.line([k[1], k[2]]))]), {onEnd: r => { logMinutes(Math.max(.3, time().used), 'study'); VIEWS.grammar(el, go); $(el, '.z').insertAdjacentHTML('afterbegin', `<p class="yes">${r.right} of ${r.total} right first time.</p>`); }});
    };
  },

  tones(el){
    let tab = 'hear';
    el.innerHTML = `<div class="in page"><a class="back" href="#practice">${icon('back')} Practice</a><h1>Tone lab</h1><div class="seg" role="tablist">${[['hear','Hear'],['quiz','Quiz'],['speak','Speak']].map(([k,t]) => `<button role="tab" data-t="${k}">${t}</button>`).join('')}</div><div class="tb"></div></div>`;
    const box = $(el, '.tb');
    const show = t => { tab = t; $$(el, '[data-t]').forEach(b => b.setAttribute('aria-selected', b.dataset.t === t)); ({hear, quiz, speak})[t](); };
    const hear = () => { box.innerHTML = `<p>These are Southern shapes: five, not six. The sound is made by the page from the pitch pattern alone, so you can hear the melody without the word.</p>${tonesTable()}<h2>The same shapes in a real voice</h2>${player('4V3dwSakqOU','Southern Vietnamese tones and practice')}<h2>The confusing pair: huyền and nặng</h2>${player('s6BEOk27paI','Differentiate mà and mạ in Vietnamese')}`; };
    const quiz = () => { box.innerHTML = '<div class="z"></div>'; const st = TONE_KEYS.map(k => [k, S.tones[k]?.n ? S.tones[k].ok / S.tones[k].n : .5]).sort((a,b) => a[1]-b[1]); const time = clock();
      run($(box,'.z'), shuffle([...TONE_KEYS, ...TONE_KEYS, st[0][0], st[0][0], st[1][0]]).map(k => Q.tone(k)), {onEnd: r => { save(); logMinutes(Math.max(.3, time().used), 'study'); box.innerHTML = `<div class="fin"><h2>${r.right} of ${r.total}</h2><div class="acc">${TONE_KEYS.map(k => { const s = S.tones[k] || {n:0,ok:0}, p = s.n ? Math.round(s.ok/s.n*100) : 0; return `<div><span lang="vi">${TONES[k].name}</span><i><b style="width:${p}%"></b></i><em>${s.n ? p + '%' : 'no data'}</em></div>`; }).join('')}</div><button class="btn go" data-r>Again</button></div>`; $(box,'[data-r]').onclick = quiz; }}); };
    const speak = () => { const st = TONE_KEYS.filter(k => S.say[k]?.n >= 3).sort((x,y) => S.say[x].ok/S.say[x].n - S.say[y].ok/S.say[y].n); box.innerHTML = `${st.length > 1 ? `<p>Your weakest tone so far is <b lang="vi">${TONES[st[0]].name}</b> (${Math.round(S.say[st[0]].ok/S.say[st[0]].n*100)}% right).</p>` : ''}<div class="z"></div>`; toneCheck($(box,'.z')); };
    show(tab); $$(el, '[data-t]').forEach(b => b.onclick = () => show(b.dataset.t));
  },

  sound(el, go, word){
    el.innerHTML = `<div class="in page"><a class="back" href="#practice">${icon('back')} Practice</a><h1>Sound it out</h1><p>Paste a word from a menu, a sign or a text. Each syllable splits into first sound, vowel, ending and tone, read the Southern way.</p><form class="numf"><input id="snd" lang="vi" autocomplete="off" autocapitalize="off" aria-label="Vietnamese text" placeholder="cà phê sữa đá"><button class="btn go">Read it</button></form><div class="so"></div></div>`;
    const inp = $(el, '#snd'), out = $(el, '.so');
    const draw = t => { const ws = t.trim().split(/\s+/).filter(Boolean).slice(0, 24); out.innerHTML = !ws.length ? '' : `<div class="bigcard">${vi(t)}${speaker(t, true)}<div class="bcf">${person(t, 'Hear a person')}</div></div>` + ws.map(w => { const p = parse(w.replace(/[^\p{L}]/gu,'')); return p ? `<div class="syl"><div class="sh"><b lang="vi">${esc(w)}</b>${contour(p.tone, 60, 34)}</div><dl>${p.onset ? `<div><dt lang="vi">${p.onset}-</dt><dd>${p.onsetHint}</dd></div>` : ''}<div><dt lang="vi">${p.vowel}</dt><dd>${p.vowelHint}</dd></div>${p.coda ? `<div><dt lang="vi">-${p.coda}</dt><dd>${p.codaHint}</dd></div>` : ''}<div><dt>tone</dt><dd><b lang="vi">${TONES[p.southTone].name}</b>. ${esc(TONES[p.southTone].desc)}</dd></div></dl>${canRecord() ? `<button class="link" data-check="${esc(w.replace(/[^\p{L}]/gu,''))}">Check my tone</button>` : ''}<div class="tc"></div></div>` : `<div class="syl"><b>${esc(w)}</b><p>This doesn't look like a standard Vietnamese syllable. It may be a name or a borrowed word, or a tone mark may be missing.</p></div>`; }).join(''); };
    $(el, 'form').onsubmit = e => { e.preventDefault(); draw(inp.value); };
    out.addEventListener('click', e => { const b = e.target.closest('[data-check]'); if (b) { b.hidden = true; toneCheck(b.nextElementSibling, {word: wordFor(b.dataset.check.toLowerCase())}); } });
    if (word) { inp.value = word; } else inp.value = 'cà phê sữa đá'; draw(inp.value);
  },

  numbers(el){
    el.innerHTML = `<div class="in page narrow"><a class="back" href="#practice">${icon('back')} Practice</a><h1>Number dictation</h1><div class="z"><p>How big?</p><div class="chips">${[[99,'Up to 99'],[1e6,'Prices']].map(([m,t]) => `<button class="chip" data-x="${m}">${t}</button>`).join('')}</div></div></div>`;
    const z = $(el,'.z'); $$(el,'[data-x]').forEach(b => b.onclick = () => { const m = +b.dataset.x, time = clock(); run(z, Array.from({length:10}, () => Q.number(m)), {onEnd: r => { logMinutes(Math.max(.3, time().used),'fluency'); z.innerHTML = `<div class="fin"><h2>${r.right} of ${r.total}</h2><a class="btn go" href="#practice">Done</a></div>`; }}); });
  },

  gemini(el, go){
    const cur = current(); const free = {title:'Free talk', role:'a friendly Saigon local a little older than me', goal:'Chat about whatever comes up: my day, food, the trip, your life in Saigon. Keep the topics changing.', must:['Sao vậy?','Còn anh?','Thiệt hả?'], push:'Teach me one everyday Southern expression per conversation.', min:10};
    el.innerHTML = `<div class="in page"><a class="back" href="#practice">${icon('back')} Practice</a><h1>Gemini Live library</h1><p>Every prompt lists the words you've covered up to that unit, so the conversation stays at your level.</p><section class="day"><h2>Any time</h2><button class="bite" data-free><span class="bi">${icon('chat')}</span><span class="bt"><b>Free talk</b><small>10 min · uses everything up to checkpoint ${cur.n}</small></span></button></section>${C.units.filter(u => u.gemini?.length).map(u => `<section class="day"><h2>${u.n}. ${esc(u.title)}</h2>${u.bites.filter(b => b.type === 'gemini').map(b => biteRow(b)).join('')}</section>`).join('')}</div>`;
    $(el,'[data-free]').onclick = () => { el.innerHTML = `<div class="in page narrow"><a class="back" href="#practice">${icon('back')} Practice</a><div class="z"></div></div>`; geminiView($(el,'.z'), cur, free, geminiPrompt(cur, free, S.settings.name, quiet()), 10, m => { logMinutes(m || 10, 'fluency'); go('#today'); }, quiet()); scrollTo(0,0); };
  },

  videos(el){
    const vs = C.units.flatMap(u => (u.videos||[]).map((v,i) => ({...v, u, id:`${u.id}-video${v.k||i+1}`})));
    el.innerHTML = `<div class="in page"><a class="back" href="#practice">${icon('back')} Practice</a><h1>Video library</h1><p>${vs.length} videos, nearly all from Southern-accent teachers. Under each one you can see how much English it has. The later ones assume the words you've learned by then.</p>${C.units.filter(u => u.videos?.length).map(u => `<section class="day"><h2>${u.n}. ${esc(u.title)}</h2><div class="vg">${vs.filter(v => v.u === u).map(v => `<a href="#bite-${v.id}"><img loading="lazy" src="https://i.ytimg.com/vi/${v.yt}/mqdefault.jpg" alt="" width="320" height="180"><b>${esc(v.title)}</b><small>${esc(v.ch)} · ${Math.max(1,Math.round(v.sec/60))} min<br>${VIDEO_LANG[v.lang]}</small></a>`).join('')}</div></section>`).join('')}</div>`;
  },

  // Everything marked as hard, and practice on just that.
  hard(el, go){
    const ks = hardKeys(), vid = k => [...C.bites.values()].find(b => b.type === 'video' && 'v:' + b.data.yt === k), vids = ks.filter(k => k.startsWith('v:') && vid(k)), qs = ks.filter(k => !k.startsWith('v:') && hardQ(k)), n = Math.min(12, qs.length);
    const label = k => { const i = k.indexOf(':'), t = k.slice(0, i), v = k.slice(i+1), s = S.hard[k].q || {}, c = C.cards.get(v);
      return t === 'c' ? [vi(c.vi), c.en, c.vi] : t === 'north' ? [vi(c.north), `${c.en} (Northern word)`, c.north, true] : t === 's' ? [vi(v), s.en, v] : t === 'tone' ? [`<b lang="vi">${TONES[v].name}</b>`, 'Hearing this tone'] : t === 'pair' ? [vi(v.replace('|', ' / ')), 'Telling these two apart'] : t === 'num' ? [vi(numToVi(+v)), (+v).toLocaleString('en-US'), numToVi(+v)] : [`<b>${esc(s.ask).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>')}</b>`, s.opts[s.a]]; };
    el.innerHTML = `<div class="in page narrow"><a class="back" href="#practice">${icon('back')} Practice</a><h1>Marked as hard</h1><p class="lead">Tap <b>Hard</b> on any question or new word and it lands here. It comes back the next day and more often after that, and leaves the list once you get it right on three different days. Marking something never lowers a score.</p>
      ${n ? `<button class="btn go" data-start>${qs.length === 1 ? 'Practice it' : qs.length > n ? `Practice ${n} of them` : `Practice all ${n}`}</button>` : ''}<div class="z"></div>
      <div class="wl one">${qs.map(k => { const [a, b, s, north] = label(k); return `<div><span class="hv">${a}</span>${s ? speaker(s, false, north) : '<i></i>'}<button class="x" data-off="${esc(k)}" aria-label="Take this off the list">${icon('close')}</button><span>${esc(fill(b || ''))}${C.bites.has(S.hard[k].q?.src) ? ` <a href="#bite-${S.hard[k].q.src}">Go back to it</a>` : ''}</span></div>`; }).join('') || (vids.length ? '' : '<p>Nothing here yet.</p>')}</div>
      ${vids.length ? `<h2>Videos to try again</h2><p>Give each one a few checkpoints before you go back to it.</p>${vids.map(k => { const q = S.hard[k].q; return `<div class="held"><a class="bite" href="#bite-${vid(k).id}"><span class="bi">${icon('video')}</span><span class="bt"><b>${esc(q.title)}</b><small>Skipped at checkpoint ${q.n}</small></span></a><button class="x" data-off="${esc(k)}" aria-label="Take this video off the list">${icon('close')}</button></div>`; }).join('')}` : ''}</div>`;
    $$(el, '[data-off]').forEach(b => b.onclick = () => { setHard(b.dataset.off, false); VIEWS.hard(el, go); });
    const st = $(el, '[data-start]'); if (st) st.onclick = () => {
      const time = clock(), z = $(el, '.z'); st.remove(); $$(el, '.wl, .held, h2').forEach(x => x.hidden = true);
      run(z, shuffle(qs).slice(0, 12).map(hardQ), {onEnd: r => { logMinutes(Math.max(.3, time().used), 'study'); VIEWS.hard(el, go); $(el, '.z').insertAdjacentHTML('afterbegin', `<p class="yes">${r.right} of ${r.total} right first time.</p>`); }});
    };
  },

  mine(el, go){
    el.innerHTML = `<div class="in page narrow"><a class="back" href="#practice">${icon('back')} Practice</a><h1>My cards</h1><p>Add words you meet in videos, on signs or in conversation. They join your reviews tomorrow.</p><label class="nt" for="fixes">One per line, as <b>Vietnamese = English</b></label><textarea id="fixes" rows="4" placeholder="con mèo = cat"></textarea><button class="btn go" data-add>Add cards</button><p class="made" aria-live="polite"></p><div class="wl">${[...S.mine].reverse().map(m => `<div>${vi(m.vi)}${speaker(m.vi)}<span>${esc(m.en)}</span><button class="x" data-del="${esc(m.vi)}" aria-label="Remove card">${icon('close')}</button></div>`).join('') || '<p>No cards yet.</p>'}</div></div>`;
    $(el,'[data-add]').onclick = async () => { const m = parseFixes($(el,'#fixes').value); if (!m.length) { $(el,'.made').textContent = 'I couldn\'t find a new line in the form Vietnamese = English.'; return; } S.mine.push(...m); mountMine(); const {addCard} = await import('./store.js'); m.forEach(x => addCard('mine:' + x.vi)); save(); VIEWS.mine(el, go); };
    $$(el,'[data-del]').forEach(b => b.onclick = () => { const v = b.dataset.del; dropMine(v); C.cards.delete('mine:' + v); VIEWS.mine(el, go); });
  },

  phrases(el){
    const all = [...C.cards.values()];
    el.innerHTML = `<div class="in page"><h1>Phrasebook</h1><p class="lead">Your trip kit first, then every word in the course. Tap a phrase to show it full screen to someone.</p><label class="nt" for="find">Search Vietnamese or English</label><input id="find" type="search" autocomplete="off" placeholder="bill, bathroom, ngon…"><div class="kit">${C.kit.groups.map(g => `<section><h2>${esc(g.title)}</h2>${g.items.map(([v,e]) => row(v,e)).join('')}</section>`).join('')}</div><div class="found" hidden></div><section class="allw"><h2>All ${all.length} course words</h2>${C.units.filter(u => u.cards.length).map(u => `<details><summary>${u.n}. ${esc(u.title)}</summary>${u.cards.map(c => row(c[0],c[1],c[3])).join('')}</details>`).join('')}</section></div>`;
    $(el,'#find').oninput = e => { const q = plain(e.target.value.trim()), f = $(el,'.found'); $(el,'.kit').hidden = $(el,'.allw').hidden = !!q; f.hidden = !q; if (q) { const r = lookup(q); f.innerHTML = r.length ? r.map(c => row(c.vi, c.en, c.north)).join('') : '<p>No match. Try a shorter word, or add it under My cards.</p>'; } };
  },

  progress(el, go){
    const wk = []; const s0 = weekStart(C.course.start); for (let w = s0; w <= weekStart(tripDate()); w = addDays(w, 7)) wk.push([w, Math.round(weekMinutes(w))]);
    const mx = 300, tot = Object.keys(S.log).reduce((a,d) => a + minutesOn(d), 0), st = {input:0, output:0, study:0, fluency:0}; for (const d in S.log) for (const k in S.log[d]) if (k in st) st[k] += S.log[d][k];
    const sum = Object.values(st).reduce((a,b)=>a+b,0), days = [...Array(7)].filter((_,i) => minutesOn(addDays(weekStart(today()), i)) > 0).length;
    const names = {input:'Listening and reading', output:'Speaking and writing', study:'Words, sounds, grammar', fluency:'Fast practice with known words'};
    el.innerHTML = `<div class="in page"><h1>Progress</h1>${courseBar()}<div class="nums"><div><b>${introduced().length}</b><span>words met</span></div><div><b>${strong()}</b><span>words that stuck (a week or more)</span></div><div><b>${(tot/60).toFixed(1)}</b><span>hours in total</span></div><div><b>${days}<i>/7</i></b><span>days this week</span></div></div>
      <h2>Minutes per week</h2><div class="bars">${wk.map(([w,m]) => `<div class="${w === weekStart(today()) ? 'cur' : ''}"><span>${m || ''}</span><i style="height:${Math.max(m ? 3 : 1, Math.min(100, m/mx*100))}%"></i><small>${nice(w,{month:'numeric',day:'numeric'})}</small></div>`).join('')}</div>
      <h2>Balance</h2>${sum ? `<p>A good course splits time roughly evenly across four kinds of practice.</p><div class="acc">${Object.entries(st).map(([k,v]) => `<div><span>${names[k]}</span><i><b style="width:${v/sum*100}%"></b></i><em>${Math.round(v/sum*100)}%</em></div>`).join('')}</div>` : '<p>Your split between listening, speaking, study and fast practice shows up here after the first few bites.</p>'}
      ${S.talks.length ? `<h2>Conversations</h2>${[...S.talks].reverse().slice(0,8).map(t => `<details><summary>${nice(t.d)}: ${esc(t.title)}</summary><p class="pre">${esc(t.fixes || 'No corrections saved.')}</p></details>`).join('')}` : ''}
      <h2>Settings</h2><div class="set">
        <label for="s-name">Your name, for dialogues and prompts</label><input id="s-name" value="${esc(S.settings.name)}" autocomplete="off" placeholder="Alex">
        <label for="s-trip">Departure date</label><input id="s-trip" type="date" value="${esc(tripDate())}">
        <label for="s-rate">Voice speed</label><select id="s-rate">${[[.65,'Slow'],[.85,'Clear'],[1,'Normal']].map(([v,t]) => `<option value="${v}" ${S.settings.rate === v ? 'selected' : ''}>${t}</option>`).join('')}</select>
        <label class="sw"><input type="checkbox" id="s-tones" ${S.settings.showTones ? 'checked' : ''}><span><b>Pitch lines above words</b><small>Turn off once you can read tones without help</small></span></label>
        <label class="sw"><input type="checkbox" id="s-north" ${S.settings.north ? 'checked' : ''}><span><b>Show Northern alternatives</b></span></label><p class="saved" aria-live="polite"></p></div>
      <h2 id="sync">Phone and laptop</h2><div class="sync"></div><details><summary>Move progress by hand</summary><p>Copy a backup here and restore it on the other device. Restoring merges the two, so nothing is lost.</p><div class="row2 l"><button class="btn" data-copy>Copy backup</button><button class="btn" data-file>Download backup</button></div><label class="nt" for="imp">Paste a backup</label><textarea id="imp" rows="3"></textarea><button class="btn" data-imp>Restore and merge</button><p class="made" aria-live="polite"></p></details>
      <h2>How this course works</h2>${about()}
      <h2>Start over</h2><button class="btn" data-reset>Erase my progress</button></div>`;
    syncBox($(el,'.sync'));
    const msg = t => $(el,'.made').textContent = t, set = (id, k, f) => $(el, id).onchange = e => { setPref(k, f(e.target)); $(el,'.saved').textContent = 'Saved.'; };
    set('#s-name','name', t => t.value.trim().slice(0,30)); set('#s-rate','rate', t => +t.value); set('#s-tones','showTones', t => t.checked); set('#s-north','north', t => t.checked); set('#s-trip','trip', t => t.value === C.course.tripDate ? '' : t.value);
    $(el,'[data-copy]').onclick = async () => { try { await navigator.clipboard.writeText(exportCode()); msg('Backup copied. On an iPhone and Mac with the same Apple Account, you can paste it straight onto the other one.'); } catch { $(el,'#imp').value = exportCode(); $(el,'#imp').select(); msg('Copy the selected text by hand.'); } };
    $(el,'[data-file]').onclick = () => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([exportCode()], {type:'application/json'})); a.download = `di-viet-nam-${today()}.json`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); };
    $(el,'[data-imp]').onclick = () => { try { importCode($(el,'#imp').value); mountMine(); VIEWS.progress(el, go); $(el,'.made').closest('details').open = true; $(el,'.made').textContent = 'Restored and merged.'; } catch { msg('That doesn\'t look like a backup from this site. Copy the whole text and try again.'); } };
    const rs = $(el,'[data-reset]'); rs.onclick = async () => { if (rs.dataset.sure) { resetAll(); await syncNow(); location.hash = '#today'; location.reload(); } else { rs.dataset.sure = 1; rs.classList.add('danger'); rs.textContent = isOn() ? 'Tap again to erase everything, on every synced device' : 'Tap again to erase everything'; setTimeout(() => { delete rs.dataset.sure; rs.classList.remove('danger'); rs.textContent = 'Erase my progress'; }, 4000); } };
  }
};

// GitHub makes the key, the learner pastes it, and it stays on this device.
const KEYURL = 'https://github.com/settings/personal-access-tokens/new?name=Di+Viet+Nam+sync&description=Lets+my+Vietnamese+course+save+progress&expires_in=180&gists=write';
const ago = t => { const m = Math.round((Date.now()-t)/6e4); return m < 1 ? 'just now' : m < 60 ? `${m} minute${m > 1 ? 's' : ''} ago` : new Date(t).toLocaleString('en-US', {month:'short', day:'numeric', hour:'numeric', minute:'2-digit'}); };
function syncBox(box){
  const draw = () => {
    if (!box.isConnected) return document.removeEventListener('sync', draw);
    if (isOn() && status.state !== 'key') {
      box.innerHTML = `<p><b>Sync is on and automatic.</b> You never need to press anything. ${status.state === 'busy' ? 'Syncing now…' : status.state === 'ok' ? `Last synced ${ago(lastSync())}.` : esc(status.msg || 'Waiting to sync.')} Your progress follows you to every device that uses the same key.</p><div class="row2 l"><button class="btn" data-now>Sync now</button><button class="btn" data-off>Turn off here</button></div><p class="hint">Setting up another device? <button class="link" data-ck>Copy the key</button> and paste it there. Treat it like a password.</p>`;
      $(box,'[data-ck]').onclick = async e => { const b = e.target; try { await copyKey(); b.textContent = 'Copied'; } catch { b.textContent = 'Copying was blocked'; } };
      $(box,'[data-now]').onclick = () => syncNow(); $(box,'[data-off]').onclick = () => { disconnect(); draw(); };
      return;
    }
    if ($(box,'#s-key')) return;
    box.innerHTML = `${status.state === 'key' ? `<p class="nope">${esc(status.msg)}</p>` : '<p>Right now, progress is saved in this browser only. Turn on sync once on each device. After that it\'s automatic: it runs when you open the site, a few seconds after you do something, and when you leave.</p>'}
      <ol class="steps"><li><b>Make a key on GitHub.</b> The form is already filled in. Scroll down and tap Generate token.<a class="btn" href="${KEYURL}" target="_blank" rel="noopener">${icon('ext')} Open GitHub</a></li><li><b>Paste the key here.</b><label class="nt" for="s-key">GitHub key</label><input id="s-key" type="password" autocomplete="off" spellcheck="false" placeholder="github_pat_…"><button class="btn go" data-con>Turn on sync</button><p class="smsg" aria-live="polite"></p></li><li><b>Do step 2 on your other device</b> with the same key. On a phone, add the site to your Home Screen first, then connect from there.</li></ol>
      <p class="hint">The key can only touch gists, which are small notes on GitHub. It stays on this device. Your progress goes into one unlisted gist in your account: it isn't searchable, but anyone who had its exact link could read it.</p>`;
    $(box,'[data-con]').onclick = async e => { const b = e.currentTarget, m = $(box,'.smsg'), k = $(box,'#s-key').value; b.disabled = true; m.textContent = 'Connecting…'; try { await connect(k); box.innerHTML = ''; draw(); } catch (x) { if (m.isConnected) { m.textContent = x.message; b.disabled = false; } } };
  };
  document.addEventListener('sync', draw); draw();
}

function about(){
  return `<details><summary>Why the Southern accent?</summary><p>Most Vietnamese speakers in the Bay Area have Southern roots, so you can practice here before you fly. Southern speech also has five spoken tones instead of six. Speakers across the country understand it. You learn Northern words by ear in checkpoint 21, and the Northern version sits next to each card.</p></details>
  <details><summary>Why short bites?</summary><p>Spread-out practice beats cramming for language learning. <a href="https://onlinelibrary.wiley.com/doi/abs/10.1111/lang.12479" target="_blank" rel="noopener">A 2022 meta-analysis of 48 experiments</a> covers the evidence. Cards come back after 1 day, 3 days, about a week, and then longer, and every card returns once just before the trip.</p></details>
  <details><summary>How does revision work?</summary><p>In four ways. Words come back as cards after 1 day, 3 days, about a week, two weeks, and then every three weeks. Lessons come back in “Build on earlier lessons”, about half a week, a week and a half, and three and a half weeks after you first saw them. Older words are steered back into your Gemini talks, and older conversations return with the text hidden. About a third of each checkpoint is older material.</p></details>
  <details><summary>What if I can't talk?</summary><p>Tap “I can't talk right now” on Today, or “Can't talk” at the top of any activity. Speaking turns into silent practice of the same material, and the spoken version waits until you can do it, even after you pass the checkpoint. Moving your lips is worth it: in <a href="https://pubmed.ncbi.nlm.nih.gov/20438265/" target="_blank" rel="noopener">a set of memory experiments</a>, people remembered words better after silently mouthing them than after only reading them. It doesn't replace speaking, so clear the list when you get a private minute.</p></details>
  <details><summary>What if I get stuck?</summary><p>Tap “I'm stuck” under any question to see the answer. It counts as missed, so it comes back later. Tap “Hard” to see a question or word more often without it counting against you, and find everything you marked under Practice. The Help button at the top of every activity searches all the words and lessons without losing your place.</p></details>
  <details><summary>Why the tone training?</summary><p>Identifying sounds across many voices reliably improves perception, and tones respond well, according to <a href="https://www.cambridge.org/core/journals/studies-in-second-language-acquisition/article/high-variability-phonetic-training-hvpt-a-metaanalysis-of-l2-perceptual-training-studies/6ABB8C1F32D88D53EA8D05A4565E76F6" target="_blank" rel="noopener">a meta-analysis of this method</a>. That's why the quiz switches voices.</p></details>
  <details><summary>Why repeat the same story three times?</summary><p>Retelling the same thing in less time each round builds speed without new words getting in the way. Many Gemini prompts use it.</p></details>
  <details><summary>What can I expect by March?</summary><p>The plan adds up to about 35 to 40 hours, and you can do as much more as you like. The plan alone is enough to order, bargain, introduce yourself, get around, make small talk and fix misunderstandings. It isn't enough for fast group conversation or the news. For English speakers, Vietnamese is a long road, and this is a strong first stretch.</p></details>
  <details><summary>About the voice on this site</summary><p>${hasRecorded() ? 'Three computer-made voices. A Southern woman says every word and phrase, so there\'s one pronunciation to copy. A Southern man is the other person in conversations. A Northern woman says the Northern words. They aren\'t real people. Software has checked every recording for the right words and tones, but it can miss things. Tap the person next to any word to hear a teacher say it, and if the two differ, copy the teacher. For text without a recording, your device\'s own Vietnamese voice fills in, and that one is usually Northern.' : 'Tapping a word uses your device\'s Vietnamese voice, which has a Northern accent on Apple devices. Use it for rhythm and vowels. For the Southern sound of d, gi, v, final n and t, and the hỏi/ngã tone, trust the videos and the Tone lab.'}</p></details>`;
}

// First visit: a name, and how to install on a phone.
function welcome(el, go){
  const d = document.createElement('dialog'); d.className = 'dlg'; d.innerHTML = `<form method="dialog"><h2>Xin chào!</h2><p>What should people call you in the dialogues?</p><label class="nt" for="w-name">Your name</label><input id="w-name" autocomplete="given-name" placeholder="Alex">${location.protocol === 'https:' ? '<p><b>Put this on your phone.</b> On iPhone, open it in Safari, tap Share, then Add to Home Screen. Place it where your social apps are now.</p>' : ''}<button class="btn go wide">Start</button></form>`;
  el.append(d); d.addEventListener('close', () => { const n = d.querySelector('#w-name').value.trim().slice(0,30); S.settings.welcomed = true; if (n) setPref('name', n); else save(); d.remove(); go(); }); d.showModal();
}

// ---- The feed -------------------------------------------------------------
// Endless: a new batch of 12 is added before the last one runs out. Minutes are logged card by card.
export function scrollFeed(el, go){
  const known = introduced().filter(c => c.unit !== 'mine'), pool = known.length >= 6 ? known : [...C.cards.values()].filter(c => c.unit === 'u01');
  const cycle = a => { let left = []; return n => Array.from({length:n}, () => { if (!left.length) left = shuffle(a); return left.pop(); }); };   // everything once before anything repeats
  const words = cycle(pool), facts = cycle(C.kit.facts), shorts = cycle(C.kit.shorts.filter(x => x[3] <= current().n)), items = []; let time = clock();
  el.innerHTML = `<div class="feed" tabindex="0"></div><a class="fx" href="#today" aria-label="Close">${icon('close')}</a>`;
  const feed = $(el, '.feed'), nxt = i => $(feed, `[data-i="${i+1}"]`)?.scrollIntoView({behavior:'smooth'});
  const add = () => {
    const b = words(8).map((c,i) => i % 2 ? {t:'q', c} : {t:'c', c}); facts(2).forEach((f,i) => b.splice(3 + i*4, 0, {t:'f', f})); b.splice(5, 0, {t:'v', s:shorts(1)[0]}); b.splice(8, 0, {t:'tone'});
    for (const x of b) { const i = items.push(x) - 1; feed.insertAdjacentHTML('beforeend', `<section class="fi" data-i="${i}"><div class="fc"></div><small class="fn">${i+1}</small></section>`); io.observe(feed.lastElementChild); }
  };
  const draw = (sec, x, i) => { const b = $(sec, '.fc'); if (sec.dataset.d) return; sec.dataset.d = 1;
    if (x.t === 'c') b.innerHTML = `<p class="ask">${both('Say it, then tap', 'Mouth it, then tap')}</p><button class="line xl" data-say="${esc(fill(x.c.vi))}" data-peek>${vi(x.c.vi)}</button><p class="en pk">${esc(fill(x.c.en))}</p>${x.c.note ? `<p class="note pk">${esc(x.c.note)}</p>` : ''}<div class="bcf">${person(x.c.vi, 'Hear a person')}${hardBtn('c:' + x.c.id)}</div>`, $$(b,'.pk').forEach(p => p.style.visibility = 'hidden'), $(b,'[data-peek]').addEventListener('click', () => $$(b,'.pk').forEach(p => p.style.visibility = ''));
    else if (x.t === 'f') b.innerHTML = `<p class="ask">Good to know</p><p class="fact">${esc(x.f[0])}</p><button class="line xl" data-say="${esc(x.f[1])}">${vi(x.f[1])}</button>`;
    else if (x.t === 'v') { b.innerHTML = `<p class="ask">${esc(x.s[1])}</p><button class="thumb" aria-label="Play ${esc(x.s[1])}"><img src="https://i.ytimg.com/vi/${x.s[0]}/hqdefault.jpg" alt="">${icon('play')}</button><small>${esc(x.s[2])}</small>`; $(b,'.thumb').onclick = e => e.currentTarget.outerHTML = player(x.s[0], x.s[1]); }
    else { const q = x.t === 'tone' ? Q.tone() : pick([Q.read, Q.recall, Q.spell])[0](x.c); if (q.kind === 'tone') { b.innerHTML = '<p class="ask">Ready for a tone?</p><button class="btn go">Play it</button>'; $(b,'button').onclick = () => go1(q); } else go1(q); }
    function go1(q){ run(b, [q], {retry:false, onAnswer: (_, ok) => { if (!ok && q.card) { const c = S.cards[q.card]; if (c) c.d = today(); } save(); }, onEnd: () => { b.innerHTML = '<p class="ask">Next</p>'; nxt(i); }}); }
  };
  const io = new IntersectionObserver(es => es.forEach(e => {
    const i = +e.target.dataset.i;
    if (!e.isIntersecting) { if ($(e.target, 'iframe')) { delete e.target.dataset.d; $(e.target, '.fc').innerHTML = ''; } return; }   // a video stops when you scroll past it
    draw(e.target, items[i], i); if (i > items.length - 8) add();
    if (time().used >= .3) { logMinutes(time().used, 'fluency'); time = clock(); }
  }), {root:feed, threshold:.6});
  add();
}
