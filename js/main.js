import {S, save, today, logMinutes, clock, quiet, setQuiet, isHard, setHard, HARD_DAYS} from './store.js';
import {C, loadCourse, passed, upcoming, introduced, todo, link, speaks, silent, saved, isDone} from './plan.js';
import {esc} from './viet.js';
import {say, stop, playTone} from './audio.js';
import {icon, shuffle, both, dueNow} from './quiz.js';
import {person} from './person.js';
import {SCREENS, SILENT, review} from './bites.js';
import {VIEWS, scrollFeed, courseBar, helpBox} from './views.js';
import {startSync} from './sync.js';

const app = document.getElementById('app'), nav = document.getElementById('nav');
const TABS = {today:'today', course:'course', unit:'course', practice:'practice', tones:'practice', sound:'practice', numbers:'practice', gemini:'practice', videos:'practice', mine:'practice', grammar:'practice', hard:'practice', people:'practice', phrases:'phrases', progress:'progress'};

function route(){
  stop(); document.querySelectorAll('dialog[open]').forEach(d => d.close());
  const h = decodeURIComponent(location.hash.slice(1)) || 'today', [name] = h.split('-'), arg = h.slice(name.length + 1);
  document.body.classList.toggle('full', ['bite','hush','review','scroll'].includes(name)); document.body.classList.toggle('quiet', quiet()); document.body.dataset.v = name;
  nav.querySelectorAll('a').forEach(a => a.toggleAttribute('aria-current', a.dataset.k === TABS[name]));
  const el = document.createElement('div'); el.className = 'view v-' + name; app.replaceChildren(el); scrollTo(0, 0);
  if (name === 'bite') return playBite(el, arg);
  if (name === 'hush') return playBite(el, arg, true);
  if (name === 'review') return playReview(el, +arg || 0);
  if (name === 'scroll') return scrollFeed(el, go);
  (VIEWS[name] || VIEWS.today)(el, go, arg);
}
export function go(h){ if (h && location.hash !== h) location.hash = h; else route(); }

// Every activity carries the quiet switch. `onQuiet` runs when switching changes what should be on the page.
function shell(el, back, label, onQuiet, u){
  el.innerHTML = `<header class="ph"><a class="cl" href="${back}" aria-label="Close">${icon('close')}</a><span>${esc(label)}</span><button class="qt" data-help>${icon('help')} Help</button><button class="qt" data-mute aria-pressed="${quiet()}">${icon('mute')} Can't talk</button></header><p class="hushed qn">Quiet mode: mouth the words instead.</p><main class="stage1"></main>`;
  el.querySelector('[data-help]').onclick = () => helpBox(u); const q = el.querySelector('[data-mute]'); q.onclick = () => { setQuiet(!quiet()); q.setAttribute('aria-pressed', quiet()); onQuiet?.(); };
  return el.querySelector('main');
}
// There is always something to go on to; `more` runs in place of a link when the next round is on the same page.
function finish(box, title, msg, next, back, more){
  stop(); box.innerHTML = `<div class="fin">${title}<p>${esc(msg)}</p>${more ? `<button class="btn go wide" data-more>${esc(more[0])}</button>` : ''}${next ? `<a class="btn${more ? '' : ' go'} wide" href="${link(next)}">Next: ${esc(next.title)}<small> ${next.min} min</small></a>` : more ? '' : '<a class="btn go wide" href="#scroll">Keep scrolling in Vietnamese</a>'}<a class="btn wide" href="#today">Back to Today</a>${back ? `<a class="link" href="${back}">See the unit</a>` : ''}</div>`; if (more) box.querySelector('[data-more]').onclick = more[1]; scrollTo(0,0);
}
function playBite(el, id, hush){
  const spoken = C.bites.get(id), b = hush ? spoken && silent(spoken) : spoken; if (!b) return go('#today');
  const u = C.byId[b.unit], main = shell(el, history.length > 1 ? '#unit-' + u.id : '#today', `${u.n}. ${u.title}`, () => { if (hush && !quiet()) go('#bite-' + id); else if (!hush && quiet() && speaks(b)) route(); }, u), time = clock();
  if (!hush && quiet() && speaks(b)) return wait(main, b);
  (hush ? SILENT : SCREENS)[b.type](main, b, (min, msg) => {
    if (!el.isConnected) return;
    const {used, passed:gone} = time(), spent = Math.max(min || .5, used, b.type === 'gemini' ? Math.min(gone, 60) : min ? 0 : Math.min(gone, b.min*2)); logMinutes(spent, b.strand);
    if (b.type !== 'check' || passed(u)) (hush ? S.hush : S.done)[b.id] ||= {t:Date.now()}; save();
    const rest = todo(u), after = rest.find(x => x.day >= b.day) || rest[0], n2 = S.later[b.id]?.s && !quiet() ? saved()[0] || upcoming(1)[0] : after || upcoming(1)[0];
    if (hush && !isDone(spoken)) msg = `${msg || 'Done.'} You still get to say this one out loud when you can talk.`;
    finish(main, b.type === 'check' ? `<span class="bi won">${icon('check')}</span><h1>Checkpoint ${u.n} ${S.cp[u.id]?.soft ? 'done' : 'passed'}</h1>${courseBar()}` : '<h1>Done</h1>', msg || `${Math.max(1, Math.round(spent))} minute${Math.round(spent) > 1 ? 's' : ''} logged.`, n2, '#unit-' + u.id);
  });
}
// A speaking activity opened in quiet mode.
function wait(main, b){
  const s = silent(b), n = upcoming(1)[0];
  main.innerHTML = `<div class="fin"><h1>This one needs your voice</h1><p>It'll still be here when you can talk. ${s ? 'Until then, you can practice the same thing silently.' : 'Until then, there\'s plenty you can do quietly.'}</p>${s ? `<a class="btn go wide" href="${link(s)}">${esc(s.title)}<small> ${s.min} min</small></a>` : ''}${n && n !== s ? `<a class="btn${s ? '' : ' go'} wide" href="${link(n)}">Something else: ${esc(n.title)}<small> ${n.min} min</small></a>` : ''}<button class="link" data-loud>I can talk now</button></div>`;
  main.querySelector('[data-loud]').onclick = () => { setQuiet(false); route(); };
}
function playReview(el, n){
  const ids = dueNow(), main = shell(el, '#today', 'Reviews');
  const round = (take, extra) => { const time = clock(); main.innerHTML = ''; review(main, take, (m, msg) => {
    logMinutes(Math.max(.5, time().used), 'study'); const left = dueNow();
    finish(main, extra ? '<h1>Practiced</h1>' : '<h1>Reviewed</h1>', msg + (left.length ? ` ${left.length} still due today.` : extra ? '' : ' All clear for today.'), upcoming(1)[0], null, left.length ? [`Review ${Math.min(30, left.length)} more`, () => round(left.slice(0, 30))] : ['Practice more cards', () => round(early(), true)]);
  }, extra); };
  // Nothing due: the least settled words first. Right answers here don't change the schedule, wrong ones bring the card back today.
  const early = () => shuffle(introduced().map(c => c.id).sort((x,y) => S.cards[x].i - S.cards[y].i).slice(0, 60)).slice(0, 20);
  if (ids.length) return round(ids.slice(0, n ? Math.min(n, 30) : 30));
  if (introduced().length >= 4) return finish(main, '<h1>Nothing due</h1>', 'You can still practice. It won\'t disturb the review schedule.', upcoming(1)[0], null, ['Practice 20 cards', () => round(early(), true)]);
  finish(main, '<h1>Nothing due</h1>', 'Learn a set of new words first. They come back here for review.', upcoming(1)[0]);
}

document.addEventListener('click', e => {
  const s = e.target.closest('[data-say]'); if (s) { say(s.dataset.say, {north:'north' in s.dataset, voice:s.dataset.voice}); return; }
  const h = e.target.closest('[data-hum]'); if (h) { playTone(h.dataset.hum, Math.random()*5|0); return; }
  const o = e.target.closest('[data-sound]'); if (o) { const d = document.createElement('dialog'); d.className = 'dlg wide'; d.innerHTML = `<button class="cl" aria-label="Close">${icon('close')}</button><div></div>`; document.body.append(d); VIEWS.sound(d.lastElementChild, go, o.dataset.sound); d.querySelector('.back').remove(); d.querySelector('.cl').onclick = () => d.close(); d.onclose = () => d.remove(); d.showModal(); return; }
  const p = e.target.closest('[data-show]'); if (p) { const d = document.createElement('dialog'); d.className = 'dlg show'; d.innerHTML = `<button class="cl" aria-label="Close">${icon('close')}</button><p class="sv" lang="vi">${esc(p.dataset.show)}</p><p>${esc(p.dataset.en)}</p><button class="btn go" data-say="${esc(p.dataset.show)}">${icon('sound')} Play</button>${person(p.dataset.show, 'Hear a person')}`; document.body.append(d); d.querySelector('.cl').onclick = () => d.close(); d.onclose = () => d.remove(); d.showModal(); }
});
function toast(text, ms){ document.querySelector('.toast')?.remove(); const t = document.createElement('div'); t.className = 'toast'; t.setAttribute('role','status'); t.textContent = text; document.body.append(t); setTimeout(() => t.remove(), ms); }
const paintHard = (k, on) => document.querySelectorAll('[data-hard]').forEach(x => { if (x.dataset.hard === k) { x.setAttribute('aria-pressed', on); x.lastElementChild.textContent = on ? 'Marked hard' : x.dataset.label; } });
document.addEventListener('hardoff', e => { paintHard(e.detail, false); toast(`Right on ${HARD_DAYS} different days, so it's off your hard list.`, 4000); });
// Marking something as hard never counts as a miss. It only brings it back sooner.
document.addEventListener('click', e => {
  const b = e.target.closest('[data-hard]'); if (!b) return; const k = b.dataset.hard, on = !isHard(k);
  setHard(k, on, b.dataset.spec && JSON.parse(b.dataset.spec)); paintHard(k, on);
  toast(on ? 'Marked as hard. It comes back tomorrow.' : 'Taken off your hard list.', 2500);
});
let warned = false;
document.addEventListener('novoice', () => { if (warned) return; warned = true; toast('This device has no Vietnamese voice. On a Mac, add one in System Settings › Accessibility › Spoken Content. On Android, install Vietnamese in the text-to-speech settings.', 9000); });
document.addEventListener('keydown', e => { if (e.target.matches('input,textarea,select') || e.metaKey || e.ctrlKey || e.altKey) return; const n = +e.key; if (n >= 1 && n <= 5) app.querySelectorAll('.q .opt:not(:disabled)')[n-1]?.click(); });

try { await loadCourse(); addEventListener('hashchange', route); route(); try { sessionStorage.removeItem('dvn-mend'); } catch {} startSync(() => { if (!document.body.classList.contains('full') && !document.querySelector('dialog[open]') && !document.activeElement?.matches?.('input,textarea,select')) { const y = scrollY; route(); scrollTo(0, y); } }); }
catch (err) { console.error(err); app.innerHTML = '<div class="in page"><h1>The course didn\'t load</h1><p>If you opened this file directly, start it through the small server instead. The README has the one-line command. Otherwise, check your connection and reload.</p></div>'; }
if ('serviceWorker' in navigator && (location.protocol === 'https:' )) navigator.serviceWorker.register('sw.js').catch(() => {});
