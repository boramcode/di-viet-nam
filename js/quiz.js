// One question at a time. Every practice session on the site runs through here.
import {S, isHard, hardSeen, hardKeys, dueIds, today} from './store.js';
import {C, gaps} from './plan.js';
import {ruby, esc, TONES, TONE_KEYS, splitTone, withTone, parse, spoken, contour, numToVi} from './viet.js';
import {say, playTone, canListen} from './audio.js';
import {person} from './person.js';

export const fill = t => t.replaceAll('{name}', S.settings.name || 'Alex');
export const shuffle = a => { a = [...a]; for (let i=a.length-1;i>0;i--){ const j=Math.random()*(i+1)|0; [a[i],a[j]]=[a[j],a[i]]; } return a; };
export const pick = (a, n = 1) => shuffle(a).slice(0, n);
export const vi = t => ruby(fill(t), S.settings.showTones);
export const icon = n => `<svg class="ic" aria-hidden="true"><use href="#i-${n}"/></svg>`;
// Two wordings, one for each mode. The page's quiet class decides which one shows, so switching never restarts an activity.
export const both = (loud, hushed) => `<span class="loud">${loud}</span><span class="hushed">${hushed}</span>`;
export const speaker = (t, big, north, voice) => `<button class="spk${big?' big':''}" data-say="${esc(fill(t))}"${north ? ' data-north' : ''}${voice ? ` data-voice="${voice}"` : ''} aria-label="Listen">${icon('sound')}</button>`;

function others(card, key, n = 3){
  const same = [...C.cards.values()].filter(c => c.id !== card.id && c.unit === card.unit && c[key] !== card[key]);
  const learned = [...C.cards.values()].filter(c => c.id !== card.id && c[key] !== card[key] && (S.cards[c.id] || c.unit === 'u01'));
  const out = [], seen = new Set([card[key]]);
  for (const c of [...shuffle(same), ...shuffle(learned), ...shuffle([...C.cards.values()])]) { if (out.length === n) break; if (!seen.has(c[key])) { seen.add(c[key]); out.push(c[key]); } }
  return out;
}
// Punctuation and capitals would give the order away. Two sentences in one line keep them, or the order would be a guess.
const bare = v => { if (/[.?!]\s/.test(v)) return v; const s = v.replace(/[.,!?]/g, '').trim(); return /^(Vy|Minh|Lan|Sài|Hà|Tết|Việt|Mỹ|Nam) /.test(s) ? s : s[0].toLowerCase() + s.slice(1); };
// Marks a question, a word or a video as hard. main.js handles the tap. `spec` is what it takes to ask again.
export const hardBtn = (key, spec, label = 'Hard') => `<button class="hd" data-hard="${esc(key)}"${spec ? ` data-spec="${esc(JSON.stringify(spec))}"` : ''} data-label="${esc(label)}" aria-pressed="${isHard(key)}">${icon('flag')}<span>${isHard(key) ? 'Marked hard' : esc(label)}</span></button>`;
const mc = (right, wrong) => { const o = shuffle([right, ...wrong]); return {opts:o, a:o.indexOf(right)}; };

export const Q = {
  read: c => ({kind:'mc', card:c.id, ask:'What does this mean?', big:vi(c.vi), voice:c.vi, after:true, ...mc(c.en, others(c,'en'))}),
  hear: c => canListen() ? ({kind:'mc', card:c.id, ask:'What did you hear?', voice:c.vi, auto:true, hide:c.vi, ...mc(c.en, others(c,'en'))}) : Q.read(c),
  recall: c => ({kind:'mc', card:c.id, ask:'How do you say this?', big:`<span class="en">${esc(fill(c.en))}</span>`, voice:c.vi, after:true, viet:true, ...mc(c.vi, others(c,'vi'))}),
  speak: c => ({kind:'say', card:c.id, ask:'Say it out loud', mute:'Say it in your head and move your lips', big:`<span class="en">${esc(fill(c.en))}</span>`, vi:c.vi}),
  sayIt: ([v, en]) => ({kind:'say', ask:'Say it out loud', mute:'Say it in your head and move your lips', big:`<span class="en">${esc(fill(en))}</span>`, vi:v, en}),
  // Same letters, different tone marks.
  spell(c){
    const words = fill(c.vi).split(' '), idx = shuffle(words.map((_,i)=>i)).find(i => /^\p{L}+$/u.test(words[i]) && parse(words[i])); if (idx === undefined) return Q.read(c);
    const {base, tone} = splitTone(words[idx].toLowerCase()), stop = /(p|t|c|ch)$/.test(base);
    const keys = shuffle(stop ? ['sac','nang'] : ['ngang','huyen','sac','hoi','nang']).filter(k => k !== tone && !(tone === 'nga' && k === 'hoi'));
    const caps = x => words[idx][0] === words[idx][0].toLowerCase() ? x : x[0].toUpperCase() + x.slice(1); // a capital would give the answer away
    const wrong = keys.slice(0,3).map(k => words.map((w,i) => i === idx ? caps(withTone(base, k)) : w).join(' '));
    return {kind:'mc', card:c.id, ask:'Which tone marks are right?', big:`<span class="en">${esc(fill(c.en))}</span>`, voice:c.vi, after:true, viet:true, ...mc(fill(c.vi), wrong)};
  },
  text: ([ask, opts, a, why], src) => { const o = shuffle(opts); return {kind:'mc', ask, opts:o, a:o.indexOf(opts[a]), why, src}; },
  build: ([v, en]) => ({kind:'build', ask:'Put it in order', big:`<span class="en">${esc(fill(en))}</span>`, vi:v, en}),
  // Hear a sentence and put it together.
  dictate: ([v, en]) => canListen() ? {kind:'build', listen:true, ask:'Listen, then rebuild what you heard', voice:v, en, vi:bare(v)} : Q.build([v, en]),
  // A line from a lesson or a conversation, as tiles.
  line: ([v, en]) => ({...Q.build([bare(v), en]), voice:v}),
  north: c => ({kind:'mc', hanoi:c.id, ask:'What did the Hanoi speaker say?', voice:c.north, north:true, auto:true, why:`${c.north}. In the South: ${c.vi}.`, ...mc(c.en, others(c,'en'))}),
  tone(k = TONE_KEYS[Math.random()*5|0]){ return {kind:'tone', ask:'Which shape did you hear?', tone:k, voiceN:Math.random()*5|0}; },
  pair([a, b]){ const i = Math.random()*2|0; return {kind:'mc', ask:'Which one did you hear?', voice:[a,b][i], auto:true, viet:true, opts:[a,b], a:i, drill:true}; },
  number(max, n){
    if (n) return Q.count(n, n <= 99); if (max <= 99) n = Math.random() < .4 ? [15,21,25,31,35,41,45,51,55,61,75,81,95][Math.random()*13|0] : (Math.random()*98|0)+1;
    else { const r = Math.random(); n = r < .4 ? ((Math.random()*19|0)+1)*5e3 : r < .85 ? ((Math.random()*180|0)+20)*5e3 : ((Math.random()*18|0)+2)*1e5; if (n > max*2) n = max; }
    return Q.count(n, max <= 99);
  },
  count: (n, small) => ({kind:'num', ask: small ? 'Type the number you hear' : 'Type the price you hear', n, vi:numToVi(n), voice:numToVi(n), auto:true})
};
// First meeting is recognition, later reviews ask for recall and speech.
export const cardQ = c => { const r = S.cards[c.id]?.r || 0; return r === 0 ? pick([Q.hear, Q.read])[0](c) : r === 1 ? pick([Q.recall, Q.spell, Q.hear])[0](c) : pick([Q.speak, Q.speak, Q.recall, Q.spell])[0](c); };

// Every question has a key, so it can be marked as hard and asked again another day.
export const keyOf = q => q.card ? 'c:' + q.card : q.hanoi ? 'north:' + q.hanoi : q.kind === 'tone' ? 'tone:' + q.tone : q.kind === 'num' ? 'num:' + q.n : q.drill ? 'pair:' + q.opts.join('|') : q.kind === 'mc' ? 'q:' + (q.about || '') + q.ask : 's:' + (q.voice || q.vi);
const specOf = q => q.card || q.hanoi || q.drill || q.kind === 'tone' || q.kind === 'num' ? null : q.kind === 'mc' ? {ask:(q.about || '') + q.ask, opts:q.opts, a:q.a, why:q.why, src:q.src} : {en:q.en};
export function hardQ(key){
  const i = key.indexOf(':'), k = key.slice(0, i), v = key.slice(i+1), s = S.hard[key]?.q || {}, card = C.cards.get(v);
  if (k === 'c') return card ? cardQ(card) : null;
  if (k === 'north') return card?.north ? Q.north(card) : null;
  if (k === 'tone') return TONES[v] ? Q.tone(v) : null;
  if (k === 'pair') return Q.pair(v.split('|'));
  if (k === 'num') return Q.number(0, +v);
  if (k === 'q') return s.opts ? Q.text([s.ask, s.opts, s.a, s.why], s.src) : null;
  if (k === 's' && s.en) { const n = v.split(' ').length; return n < 3 || n > 10 ? Q.sayIt([v, s.en]) : pick([Q.sayIt, Q.line, Q.dictate])[0]([v, s.en]); }
  return null;
}
// What to review now: marked questions that aren't cards first, then the cards. '!' tells them apart.
export const dueNow = () => [...hardKeys().filter(k => S.hard[k].d <= today() && !(k.startsWith('c:') && S.cards[k.slice(2)]) && hardQ(k)).map(k => '!' + k), ...dueIds().filter(i => C.cards.has(i))];

// Runs questions inside `el`. onAnswer(q, ok), onEnd({right, total, missed}).
export function run(el, qs, {onAnswer, onEnd, retry = true} = {}){
  const list = [...qs]; let i = 0, right = 0; const total = qs.length, missed = [];
  const next = () => { if (i >= list.length) return onEnd?.({right, total, missed}); show(list[i++]); };
  const settle = (q, ok) => {
    if (!q.again) { if (ok) right++; else missed.push(q); onAnswer?.(q, ok); }
    if (!q.again && hardSeen(keyOf(q), ok)) document.dispatchEvent(new CustomEvent('hardoff', {detail:keyOf(q)}));
    if (!ok && retry && !q.again) list.push({...q, again:true});
  };
  function frame(q, body){
    el.innerHTML = `<div class="q"><div class="qbar"><i style="width:${Math.round((i-1)/list.length*100)}%"></i></div>
      <div class="qh"><p class="ask">${q.again ? 'Once more. ' : ''}${q.mute ? both(q.ask, q.mute) : esc(q.ask).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>')}</p>${hardBtn(keyOf(q), specOf(q))}</div>${q.big ? `<div class="qbig">${q.big}</div>` : ''}${body}<div class="fb" aria-live="polite"></div></div>`;
  }
  const fb = html => { const f = el.querySelector('.fb'); f.innerHTML = html + `<button class="btn go" data-next>Continue</button>`; const b = f.querySelector('[data-next]'); b.onclick = next; b.focus({preventScroll:true}); f.scrollIntoView({block:'nearest', behavior:'smooth'}); };
  // Asking for the answer counts as a miss, so the question comes back.
  const stuck = f => { const b = el.querySelector('[data-stuck]'); if (b) b.onclick = () => { b.remove(); f(); }; };
  const STUCK = '<button class="link" data-stuck>I\'m stuck, show me</button>', gone = () => el.querySelector('[data-stuck]')?.remove();
  function show(q){
    if (q.kind === 'mc') {
      frame(q, `${q.auto ? `<div class="qbig">${speaker(q.voice, true, q.north)}</div>` : ''}<div class="opts">${q.opts.map((o,k) => `<button class="opt" data-k="${k}">${q.viet ? vi(o) : esc(fill(o))}</button>`).join('')}</div>${STUCK}`);
      if (q.auto) say(fill(q.voice), {north:q.north});
      const answer = k => {
        const ok = k === q.a; gone(); el.querySelectorAll('.opt').forEach((x,j) => { x.disabled = true; if (j === q.a) x.classList.add('ok'); else if (j === k) x.classList.add('no'); });
        settle(q, ok); if (q.after) say(fill(q.voice));
        const c = q.card && C.cards.get(q.card);
        fb(`<p class="${ok?'yes':'nope'}">${ok ? 'Right.' : k < 0 ? 'Here\'s the answer.' : 'Not this time.'}</p>${c ? `<div class="recap">${vi(c.vi)} ${speaker(c.vi)} ${q.north ? '' : person(c.vi)}<span>${esc(fill(c.en))}</span>${c.note ? `<small>${esc(c.note)}</small>` : ''}</div>` : q.why ? `<p>${esc(q.why)}</p>` : ''}`);
      };
      el.querySelectorAll('.opt').forEach(b => b.onclick = () => answer(+b.dataset.k)); stuck(() => answer(-1));
    } else if (q.kind === 'say') {
      frame(q, `<button class="btn go" data-rev>Show me</button>`);
      el.querySelector('[data-rev]').onclick = e => {
        e.target.remove(); say(fill(q.vi)); const f = el.querySelector('.fb');
        f.innerHTML = `<div class="recap big">${vi(q.vi)} ${speaker(q.vi)} ${person(q.vi)}</div><p class="ask2">Did you have it, tones included?</p><div class="row2"><button class="btn" data-g="0">Not yet</button><button class="btn go" data-g="1">Yes</button></div>`;
        f.querySelectorAll('[data-g]').forEach(b => b.onclick = () => { settle(q, b.dataset.g === '1'); next(); });
      };
    } else if (q.kind === 'build') {
      const words = fill(q.vi).split(' '), pool = shuffle(words.map((w,k) => ({w,k}))), used = [];
      if (q.listen) say(q.voice);
      frame(q, `${q.listen ? `<div class="qbig">${speaker(q.voice, true)}</div>` : ''}<div class="slots" aria-label="Your sentence"></div><div class="pool"></div><button class="btn go" data-chk disabled>Check</button>${STUCK}`);
      const draw = () => {
        el.querySelector('.slots').innerHTML = used.map((x,j) => `<button class="tok" data-j="${j}" lang="vi">${esc(x.w)}</button>`).join('');
        el.querySelector('.pool').innerHTML = pool.map((x,j) => `<button class="tok${used.includes(x)?' gone':''}" data-p="${j}" lang="vi" ${used.includes(x)?'disabled':''}>${esc(x.w)}</button>`).join('');
        const ck = el.querySelector('[data-chk]'); if (ck) ck.disabled = used.length !== words.length;
        el.querySelectorAll('[data-j]').forEach(b => b.onclick = () => { used.splice(+b.dataset.j,1); draw(); });
        el.querySelectorAll('[data-p]').forEach(b => b.onclick = () => { used.push(pool[+b.dataset.p]); draw(); });
      };
      draw();
      const check = () => {
        const ok = used.map(x=>x.w).join(' ') === words.join(' '); el.querySelector('[data-chk]').remove(); gone(); el.querySelectorAll('.tok').forEach(b => b.disabled = true);
        el.querySelector('.slots').classList.add(ok ? 'ok' : 'no'); settle(q, ok); say(fill(q.voice || q.vi));
        fb(`<p class="${ok?'yes':'nope'}">${ok ? `Right. ${both('Now say it once.', 'Now mouth it once.')}` : `Here is the usual order. ${both('Say it once.', 'Mouth it once.')}`}</p><div class="recap">${vi(q.voice || q.vi)} ${speaker(q.voice || q.vi)} ${person(q.voice || q.vi)}${q.listen ? `<span>${esc(fill(q.en))}</span>` : ''}</div>`);
      };
      el.querySelector('[data-chk]').onclick = check; stuck(check);
    } else if (q.kind === 'tone') {
      frame(q, `<div class="qbig"><button class="spk big" data-tone aria-label="Play the tone">${icon('sound')}</button></div><div class="tones5">${TONE_KEYS.map(k => `<button class="opt tn" data-k="${k}">${contour(k, 52, 30)}<b>${TONES[k].name}</b><small>${TONES[k].mark}</small></button>`).join('')}</div>${STUCK}`);
      const play = () => playTone(q.tone, q.voiceN); el.querySelector('[data-tone]').onclick = play; play();
      const answer = k => {
        const ok = k === q.tone; gone(); el.querySelectorAll('.tn').forEach(x => { x.disabled = true; if (x.dataset.k === q.tone) x.classList.add('ok'); else if (x.dataset.k === k) x.classList.add('no'); });
        const st = S.tones[q.tone] || (S.tones[q.tone] = {n:0, ok:0}); st.n++; if (ok) st.ok++; settle(q, ok);
        fb(`<p class="${ok?'yes':'nope'}">${ok ? 'Right.' : `It was ${TONES[q.tone].name}.`} ${esc(TONES[q.tone].desc)}</p>`);
        if (!ok) setTimeout(play, 250);
      };
      el.querySelectorAll('.tn').forEach(b => b.onclick = () => answer(b.dataset.k)); stuck(() => answer(null));
    } else if (q.kind === 'num') {
      frame(q, `<div class="qbig">${speaker(q.vi, true)}</div><form class="numf"><input id="num-in" inputmode="numeric" autocomplete="off" aria-label="Your number" placeholder="0"><button class="btn go">Check</button></form>${STUCK}`);
      say(q.vi); const f = el.querySelector('form'), inp = f.querySelector('input'); inp.focus({preventScroll:true});
      const mark = v => { const ok = v === q.n; gone(); f.querySelector('button').remove(); inp.disabled = true; settle(q, ok);
        fb(`<p class="${ok?'yes':'nope'}">${ok ? 'Right.' : `It was ${q.n.toLocaleString('en-US')}.`}</p><div class="recap">${vi(q.vi)} ${speaker(q.vi)}</div>`); };
      f.onsubmit = e => { e.preventDefault(); if (inp.value.trim()) mark(+inp.value.replace(/\D/g,'')); }; stuck(() => mark(null));
    }
  }
  next();
}

// The checkpoint: this unit, a few older cards, and one read or listened text.
export function checkpoint(u){                                 // about a third of the questions are from earlier units
  let own = u.cards.map(c => C.cards.get(c[0]));
  const n = u.n, older = [...C.cards.values()].filter(c => c.unit !== 'mine' && C.byId[c.unit] && C.byId[c.unit].n < n);
  const weak = older.filter(c => S.cards[c.id]).sort((a,b) => (isHard('c:' + b.id) - isHard('c:' + a.id)) || (S.cards[b.id].l - S.cards[a.id].l) || Math.random()-.5);
  const mixed = [...weak.slice(0,2), ...pick(older, 8)].filter((c,i,a) => a.indexOf(c) === i);
  const qs = [];
  if (own.length >= 8) { const p = pick(own, 9); qs.push(...p.slice(0,3).map(Q.hear), ...p.slice(3,5).map(Q.recall), ...p.slice(5,7).map(Q.speak), ...p.slice(7,9).map(Q.spell), ...mixed.slice(0,5).map((c,i) => (i % 2 ? Q.speak : Q.recall)(c))); }
  else { const p = [...pick(own, 4), ...pick(older, 12)]; const f = [Q.hear, Q.recall, Q.speak, Q.spell]; qs.push(...p.slice(0,12).map((c,i) => f[i%4](c))); }
  if (u.build) qs.push(...pick(u.build, 2).map(Q.build)); const past = pick(gaps(n).map(g => C.units[n-1-g]?.build).filter(b => b?.length))[0]; if (past) qs.push(Q.build(pick(past)[0]));
  const t = [...(u.dialogue?.q || []).map(q => [`In the conversation “${u.dialogue.title}”: ${q[0]}`, q[1], q[2]])]; if (t.length) qs.push(Q.text(pick(t)[0]));
  if (n <= 10) qs.push(Q.tone());
  return shuffle(qs);
}
