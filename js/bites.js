// The screens for each kind of bite. Each returns nothing and calls done(minutes) when finished.
import {S, save, addCard, grade, today, setNote, setHard, isHard} from './store.js';
import {C, geminiPrompt, tripDate, mountMine, sentences, keepSpeaking} from './plan.js';
import {esc, TONES, TONE_KEYS, contour} from './viet.js';
import {say, playTone, stop, canRecord, recorder} from './audio.js';
import {toneCheck, toneSet} from './tonecheck.js';
import {person} from './person.js';
import {Q, run, vi, fill, speaker, both, icon, pick, shuffle, cardQ, checkpoint, hardQ, hardBtn} from './quiz.js';

const $ = (el, s) => el.querySelector(s), $$ = (el, s) => [...el.querySelectorAll(s)];
const ytUrl = (id, s, more) => `https://www.youtube-nocookie.com/embed/${id}?rel=0&playsinline=1${s ? '&start=' + s : ''}${more || ''}`;
export const player = (id, title, s, more) => `<div class="yt"><iframe src="${ytUrl(id, s, more)}" title="${esc(title)}" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share" referrerpolicy="strict-origin-when-cross-origin" allowfullscreen></iframe></div>`;

// How much English a video has, so nobody meets one that's all in Vietnamese by surprise.
export const VIDEO_LANG = {en:'Taught in English', mix:'Vietnamese conversations, explained in English', sub:'All in Vietnamese, with English on screen', cc:'All in Vietnamese, with English subtitles'};

// **bold** and [[Vietnamese you can tap]]
export const rich = t => esc(fill(t)).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>').replace(/\[\[(.+?)\]\]/g, (_, w) => `<button class="w" lang="vi" data-say="${w}">${w}</button>`);
export const tonesTable = () => `<div class="shapes">${TONE_KEYS.map(k => `<button class="shape" data-hum="${k}">${contour(k, 72, 44)}<b lang="vi">${TONES[k].name}</b><span lang="vi">${TONES[k].ex}</span><small>${esc(TONES[k].desc)}</small></button>`).join('')}</div><p class="hint">Tap a shape to hear just the pitch.</p>`;

// The learner gets the voice their partner doesn't have.
const partVoice = (x, who) => (who === x.you) === (x.voice === 'm') ? 'f' : 'm';

const footer = (label = 'Done') => `<div class="end"><button class="btn go wide" data-done>${label}</button></div>`;

export const SCREENS = {
  lesson(el, b, done){
    const x = b.data; let left = x.body.filter(k => k[0] === 'check').length;
    el.innerHTML = `<article class="lesson"><h1>${esc(x.title)}</h1>${x.body.map((k,i) => {
      if (k[0] === 'p') return `<p>${rich(k[1])}</p>`;
      if (k[0] === 'ex') return `<div class="ex">${vi(k[1])}${speaker(k[1])}<span>${esc(fill(k[2]))}</span>${k[3] ? `<small>${rich(k[3])}</small>` : ''}</div>`;
      if (k[0] === 'tip') return `<p class="tip"><b>Tip.</b> ${rich(k[1])}</p>`;
      if (k[0] === 'tones') return tonesTable();
      if (k[0] === 'table') return `<div class="tw"><table><thead><tr>${k[1].map(h => `<th>${esc(h)}</th>`).join('')}</tr></thead><tbody>${k[2].map(r => `<tr>${r.map(c => `<td>${rich(c)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
      if (k[0] === 'check') return `<fieldset class="chk" data-i="${i}"><legend>${rich(k[1])}</legend>${hardBtn('q:' + k[1], {ask:k[1], opts:k[2], a:k[3], why:k[4], src:b.id})}${k[2].map((o,j) => `<button class="opt" data-j="${j}">${esc(fill(o))}</button>`).join('')}<p class="why" hidden></p></fieldset>`;
      return '';
    }).join('')}</article>${footer('Finish lesson')}`;
    $$(el, '.chk').forEach(f => { const k = x.body[+f.dataset.i]; $$(f, '.opt').forEach(o => o.onclick = () => {
      const j = +o.dataset.j; $$(f, '.opt').forEach((y,n) => { y.disabled = true; if (n === k[3]) y.classList.add('ok'); else if (n === j) y.classList.add('no'); });
      const w = $(f, '.why'); w.hidden = false; w.innerHTML = `<b>${j === k[3] ? 'Right.' : 'Not quite.'}</b> ${rich(k[4] || '')}`;
      if (--left === 0) $(el, '[data-done]').classList.add('pulse');
    }); });
    $(el, '[data-done]').onclick = () => done();
  },

  cards(el, b, done){
    const cs = b.data.map(id => C.cards.get(id)); let i = 0;
    const show = () => {
      if (i >= cs.length) return test();
      const c = cs[i];
      el.innerHTML = `<div class="meet"><div class="qbar"><i style="width:${i/cs.length*50}%"></i></div><p class="ask">New ${i+1} of ${cs.length}. ${both('Listen, then say it twice.', 'Listen, then mouth it twice.')}</p>
        <div class="bigcard">${vi(c.vi)}${speaker(c.vi, true)}<p class="en">${esc(fill(c.en))}</p>${c.note ? `<p class="note">${esc(c.note)}</p>` : ''}${c.north && S.settings.north ? `<p class="north">In the North: <button class="w" lang="vi" data-north data-say="${esc(c.north)}">${esc(c.north)}</button></p>` : ''}<div class="bcf"><button class="link" data-sound="${esc(fill(c.vi))}">Sound it out</button>${person(c.vi, 'Hear a person')}${hardBtn('c:' + c.id)}</div></div>
        <div class="row2"><button class="btn" data-b ${i ? '' : 'disabled'}>Back</button><button class="btn go" data-n>${i === cs.length-1 ? 'Quick test' : 'Next'}</button></div></div>`;
      say(fill(c.vi)); $(el, '[data-n]').onclick = () => { i++; show(); }; $(el, '[data-b]').onclick = () => { i--; show(); };
    };
    const test = () => {
      cs.forEach(c => addCard(c.id)); save();
      run(el, shuffle(cs).map(c => pick([Q.hear, Q.recall, Q.read])[0](c)), {onEnd: r => done(null, `${r.right} of ${r.total} right first time. These words are now in your reviews.`)});
    };
    show();
  },

  video(el, b, done){
    const x = b.data;
    const at = s => `${Math.floor(s/60)}:${String(s%60).padStart(2,'0')}`, more = x.lang === 'cc' ? '&cc_load_policy=1&cc_lang_pref=en' : '', parts = x.parts || [];
    el.innerHTML = `<h1>${esc(x.title)}</h1><p class="by">${esc(x.ch)} · ${at(x.sec)}<br>${VIDEO_LANG[x.lang]}</p>
      ${x.words ? `<h2>Words to know first</h2><div class="vw">${x.words.map(([v, en]) => `<button data-say="${esc(v)}">${icon('sound')}${vi(v)}<span>${esc(en)}</span></button>`).join('')}</div>` : ''}
      ${parts.length ? `<div class="chips pt">${parts.map(([s, t], i) => `<button class="chip" data-at="${s}" aria-pressed="${!i}">${esc(t)}</button>`).join('')}</div>` : ''}${player(x.yt, x.title, parts[0]?.[0], more)}
      <p class="tip"><b>While you watch.</b> ${rich(x.do)}</p><p class="hint">Too fast? Use the gear icon and set speed to 0.75. <a href="https://www.youtube.com/watch?v=${x.yt}" target="_blank" rel="noopener">Open on YouTube</a></p>${footer('I watched it')}<p class="later"><button class="link" data-skip>Too hard for now</button></p>`;
    $(el, '[data-done]').onclick = () => { if (isHard('v:' + x.yt)) setHard('v:' + x.yt, false); done(b.min); };
    $$(el, '[data-at]').forEach(b => b.onclick = () => { stop(); $$(el, '[data-at]').forEach(o => o.setAttribute('aria-pressed', o === b)); $(el, '.yt').outerHTML = player(x.yt, x.title, +b.dataset.at, more + '&autoplay=1'); });
    // It never holds up the checkpoint: the video moves to the hard list, where it waits for a second try.
    $(el, '[data-skip]').onclick = () => { setHard('v:' + x.yt, true, {id:b.id, title:x.title, n:C.byId[b.unit].n}); done(null, 'Skipped for now. It\'s saved under Practice, Marked as hard, for when you know more words.'); };
  },

  dialogue(el, b, done){
    const x = b.data; let live = false, showEn = false;
    el.innerHTML = `<h1>${esc(x.title)}</h1><p class="scene">${esc(x.scene)}</p><div class="tools"><button class="btn go" data-all>${icon('play')} Play all</button><button class="btn" data-en aria-pressed="false">Show English</button></div>
      <ol class="chat">${x.lines.map(([w,v,e],i) => `<li class="${w === x.you ? 'me' : ''}" data-i="${i}"><b>${w === x.you ? 'You' : esc(w)}</b><button class="line" data-say="${esc(fill(v))}" data-voice="${partVoice(x, w)}">${vi(v)}</button><span class="tr" hidden>${esc(fill(e))}</span></li>`).join('')}</ol><p class="hint">First listen without English. Then tap any line to hear it again.</p><div class="qs"></div>`;
    $(el, '[data-en]').onclick = e => { showEn = !showEn; e.target.setAttribute('aria-pressed', showEn); e.target.textContent = showEn ? 'Hide English' : 'Show English'; $$(el, '.tr').forEach(t => t.hidden = !showEn); };
    $(el, '[data-all]').onclick = async e => {
      const bt = e.currentTarget; if (live) { live = false; stop(); return; } live = true; bt.innerHTML = `${icon('close')} Stop`;
      for (const li of $$(el, '.chat li')) { if (!live || !el.isConnected) break; li.classList.add('on'); const l = x.lines[+li.dataset.i]; const ok = await say(fill(l[1]), {voice: partVoice(x, l[0]), pitch: l[0] === x.you ? 1.08 : .88}); li.classList.remove('on'); if (!ok) break; await new Promise(r => setTimeout(r, 250)); }
      live = false; bt.innerHTML = `${icon('play')} Play all`;
    };
    const qs = $(el, '.qs'); run(qs, x.q.map(q => ({...Q.text(q, b.id), about:`In the conversation “${x.title}”: `})), {retry:false, onEnd: () => { live = false; done(); }});
  },

  shadow(el, b, done){
    const x = b.data, L = x.lines; let i = 0, rec = null, recs = {};
    const show = () => {
      if (i >= L.length) return done(null, 'You just spoke a whole conversation.');
      const [w, v, e] = L[i], me = w === x.you;
      el.innerHTML = `<div class="qbar"><i style="width:${i/L.length*100}%"></i></div><p class="ask">${me ? 'Your turn. Say it first, then check.' : `${esc(w)} says`}</p><div class="bigcard">${me ? `<p class="en">${esc(fill(e))}</p><div class="rv" hidden>${vi(v)}${speaker(v, true)}</div>` : x.blind ? `${speaker(v, true, false, partVoice(x, w))}<div class="rv" hidden>${vi(v)}<p class="en">${esc(fill(e))}</p></div><button class="link" data-words>Show the words</button>` : `${vi(v)}${speaker(v, true, false, partVoice(x, w))}<p class="en">${esc(fill(e))}</p>`}</div>
        ${me ? `<div class="rec">${canRecord() ? `<button class="btn mic" data-rec>${icon('mic')} Record</button>` : ''}<button class="btn" data-rev>Show the line</button><button class="btn" data-play hidden>${icon('play')} Hear yourself</button></div>` : ''}
        <div class="row2"><button class="btn" data-b ${i ? '' : 'disabled'}>Back</button><button class="btn go" data-n>${i === L.length-1 ? 'Finish' : 'Next line'}</button></div>`;
      if (!me) say(fill(v), {voice: partVoice(x, w), pitch:.9});
      const wb = $(el, '[data-words]'); if (wb) wb.onclick = () => { $(el, '.rv').hidden = false; wb.remove(); };
      const go = d => { stop(); if (rec) { rec.stop(); rec = null; } i += d; show(); };
      $(el, '[data-n]').onclick = () => go(1); $(el, '[data-b]').onclick = () => go(-1);
      if (me) {
        const reveal = () => { $(el, '.rv').hidden = false; $(el, '[data-rev]').hidden = true; };
        $(el, '[data-rev]').onclick = () => { reveal(); say(fill(v)); };
        const r = $(el, '[data-rec]'), p = $(el, '[data-play]');
        if (r) r.onclick = async () => {
          if (rec) { const url = await rec.stop(); rec = null; recs[i] = url; r.classList.remove('live'); r.innerHTML = `${icon('mic')} Again`; p.hidden = false; reveal(); new Audio(url).play().catch(() => {}); return; }
          try { rec = await recorder(); r.classList.add('live'); r.innerHTML = `${icon('mic')} Stop`; } catch { r.outerHTML = '<p class="hint">The microphone is off for this site. You can still say it out loud.</p>'; }
        };
        p.onclick = async () => { await new Promise(z => { const a = new Audio(recs[i]); a.onended = z; a.onerror = z; a.play().catch(z); }); say(fill(v)); };
      }
    };
    el.innerHTML = `<h1>${esc(x.title)}</h1><p class="scene">${esc(x.scene)}</p>${x.blind ? '<p>You met this conversation a week ago. This time you only <b>hear</b> the other person, the way you will in Vietnam.</p>' : ''}<p>You play <b>${esc(x.you === 'Em' || x.you === 'Con' || x.you === 'Mình' ? 'yourself' : x.you)}</b>. You see your line in English, say it in Vietnamese, then compare. Copy the melody first and the sounds second.</p><p class="hint">Recordings stay on this page and disappear when you leave.</p>${footer('Start')}`;
    $(el, '[data-done]').onclick = show;
  },

  reading(el, b, done){
    const x = b.data;
    el.innerHTML = `<h1>${esc(x.title)}</h1><p class="scene">${esc(x.intro)}</p><ol class="read">${x.lines.map(([v,e]) => `<li><button class="line" data-peek data-say="${esc(fill(v))}">${vi(v)}</button><span class="tr" hidden>${esc(fill(e))}</span></li>`).join('')}</ol><p class="hint">${both('Read a line aloud', 'Read a line with your lips moving')}, then tap it to hear it and see the meaning.</p><div class="qs"></div>`;
    $$(el, '[data-peek]').forEach(l => l.addEventListener('click', () => l.nextElementSibling.hidden = false));
    run($(el, '.qs'), x.q.map(q => ({...Q.text(q, b.id), about:`In “${x.title}”: `})), {retry:false, onEnd: () => done()});
  },

  // The North has its own Tết flower and cake, so those two aren't translations of each other.
  drill(el, b, done){
    const x = b.data, n = 12;
    const qs = x.kind === 'tones' ? shuffle([...TONE_KEYS, ...TONE_KEYS, ...pick(TONE_KEYS, 4)]).map(k => Q.tone(k)) : x.kind === 'numbers' ? Array.from({length:n}, () => Q.number(x.max)) : x.kind === 'north' ? pick([...C.cards.values()].filter(c => c.north && !['hoa mai','bánh tét'].includes(c.id) && C.byId[c.unit]?.n <= C.byId[b.unit].n), 12).map(Q.north) : shuffle([...x.items, ...pick(x.items, 3)]).map(Q.pair);
    const intro = x.kind === 'tones' ? `<p>You'll hear only the pitch, in different voices, from low to high. Listen to the <b>shape</b>, not how high the voice is.</p>${tonesTable()}` : x.kind === 'numbers' ? '<p>Listen, then type the number. Tap the speaker to hear it again.</p>' : x.kind === 'north' ? '<p>You speak Southern, but you may land anywhere. These are Northern words in a Northern voice. You only need to understand them.</p>' : '<p>Two words, one small difference. Say each option quietly before you choose.</p>';
    el.innerHTML = `<h1>${esc(x.title)}</h1>${intro}${footer('Start')}`;
    $(el, '[data-done]').onclick = () => run(el, qs, {onEnd: r => { save(); done(null, `${r.right} of ${r.total} right first time.`); }});
  },

  say(el, b, done){
    el.innerHTML = `<h1>${esc(b.title)}</h1><p>Five words, one for each tone. You get feedback on every try, so try each one two or three times.</p><div class="z"></div>`;
    toneCheck($(el, '.z'), {list: toneSet(C.byId[b.unit].n), done});
  },

  // Earlier lessons again, mixed: a pattern question, sentences to build, and one to say from memory.
  again(el, b, done){
    const us = b.data.map(id => C.byId[id]), many = us.length > 3, short = v => { const n = v.split(' ').length; return n >= 3 && n <= 9 && !/ – |[{…\/]/.test(v); };
    const link = u => u.lessons.map((l,i) => `<a class="link" href="#bite-${u.id}-lesson${i+1}">${esc(l.title)}</a>`).join(', ');
    const qs = shuffle(us.flatMap(u => {
      const body = u.lessons.flatMap(l => l.body), make = shuffle(u.build), k = pick(body.filter(x => x[0] === 'check'))[0], ex = pick(body.filter(x => x[0] === 'ex' && short(x[1])))[0], out = [Q.build(make[0])];
      out.push(Q.sayIt(ex ? [ex[1], ex[2]] : make[2] || make[1] || make[0])); if (!many && make[1]) out.push(Q.build(make[1])); if (!many && k) out.push({...Q.text([k[1], k[2], k[3]]), why:k[4]});
      return out.map(q => ({...q, from:u}));
    }));
    el.innerHTML = `<h1>${esc(b.title)}</h1><p class="lead">These come back on purpose, mixed together and further apart each time. Remembering is the practice, so try before you look anything up.</p><ul class="can">${us.map(u => `<li>${u.n}. ${u.lessons.map(l => esc(l.title)).join(', ')}</li>`).join('')}</ul>${footer('Start')}`;
    $(el, '[data-done]').onclick = () => run(el, qs, {onEnd: r => {
      const msg = `${r.right} of ${r.total} right first time.`; if (!r.missed.length) return done(null, msg);
      const lines = r.missed.filter(q => q.vi), weak = [...new Set(r.missed.map(q => q.from))];
      el.innerHTML = `<div class="fin"><h1>${r.right} of ${r.total}</h1><p>Worth another look: ${weak.map(link).join(', ')}.</p>${lines.length ? `<div class="missed">${lines.map(q => `<div>${vi(q.vi)}${speaker(q.vi)}<span>${q.big.replace(/<[^>]+>/g, '')}</span></div>`).join('')}</div>` : ''}<div class="stack">${lines.length ? `<button class="btn go wide" data-keep>Add ${lines.length === 1 ? 'it' : `these ${lines.length}`} to my reviews</button>` : ''}<button class="btn${lines.length ? '' : ' go'} wide" data-fin>Finish</button></div></div>`;
      const keep = $(el, '[data-keep]'); $(el, '[data-fin]').onclick = () => done(null, msg);
      if (keep) keep.onclick = () => { const made = parseFixes(lines.map(q => `${fill(q.vi)} = ${fill(q.en)}`).join('\n')); made.forEach(m => S.mine.push(m)); mountMine(); made.forEach(m => addCard('mine:' + m.vi)); save(); keep.disabled = true; keep.textContent = 'Added. They come back tomorrow'; };
    }});
  },

  dictate(el, b, done){
    el.innerHTML = `<h1>${esc(b.title)}</h1><p>You hear a whole sentence. Tap the words into the order you heard. Play it as often as you like.</p>${footer('Start')}`;
    $(el, '[data-done]').onclick = () => run(el, sentences(C.byId[b.unit]).map(Q.dictate), {onEnd: r => done(null, `${r.right} of ${r.total} right first time.`)});
  },

  build(el, b, done){ run(el, shuffle(b.data).map(Q.build), {onEnd: () => done()}); },

  mission(el, b, done){
    el.innerHTML = `<h1>${esc(b.data.title)}</h1><p class="lead">${rich(b.data.text)}</p>${notes(b.unit, 'What happened? One thing you said, one thing you missed.')}${footer('I did it')}`;
    bindNotes(el); $(el, '[data-done]').onclick = () => done(b.min);
  },

  gemini(el, b, done){
    const u = C.byId[b.unit], g = b.data; geminiView(el, u, g, geminiPrompt(u, g, S.settings.name), b.min, done);
  },

  check(el, b, done){
    const u = C.byId[b.unit], qs = checkpoint(u);
    el.innerHTML = `<h1>Checkpoint ${u.n}: ${esc(u.title)}</h1><p class="lead">${qs.length} questions from this unit, with a few older words mixed in. You pass at 80%. Be honest on the “say it” questions, because you're the only judge.</p><ul class="can">${u.can.map(c => `<li>${esc(c)}</li>`).join('')}</ul>${footer('Start checkpoint')}`;
    $(el, '[data-done]').onclick = () => run(el, qs, {
      onAnswer: (q, ok) => { if (q.card && !ok) { grade(q.card, 0, tripDate()); } },
      onEnd: r => {
        const sc = Math.round(r.right / r.total * 100), pass = sc >= 80, old = S.cp[u.id], keep = () => { const n = old?.pass ? 0 : keepSpeaking(u); return n ? ` ${n === 1 ? 'One speaking activity is' : `${n} speaking activities are`} saved for when you can talk.` : ''; }, owed = pass ? keep() : '';
        S.cp[u.id] = {score: Math.max(sc, old?.score || 0), pass: pass || !!old?.pass, t: old?.pass ? old.t : Date.now()}; save();
        if (pass) return done(null, `You got ${sc}%.${owed}`);
        el.innerHTML = `<div class="fin"><h1>${sc}%</h1><p>You need 80% to pass. The ${r.missed.length} you missed are in today's reviews. Do those, then try again whenever you like.</p><div class="missed">${r.missed.filter(q => q.card).map(q => { const c = C.cards.get(q.card); return `<div>${vi(c.vi)}<div class="sp2">${speaker(c.vi)}${person(c.vi)}</div><span>${esc(fill(c.en))}</span></div>`; }).join('')}</div>
          <div class="stack"><button class="btn go wide" data-again>Try again now</button><button class="btn wide" data-any>Move on anyway</button></div></div>`;
        $(el, '[data-again]').onclick = () => SCREENS.check(el, b, done);
        $(el, '[data-any]').onclick = () => { const o = keep(); S.cp[u.id].pass = true; S.cp[u.id].soft = true; save(); done(null, `${sc}%. Marked as done. Come back to it when you have time.${o}`); };
      }
    });
  }
};

// The same material with no voice: a conversation as word tiles, tones as marks, a Gemini talk as text.
export const SILENT = {
  shadow(el, b, done){
    const x = b.data, mine = x.lines.map((l,i) => [l, x.lines[i-1]]).filter(([l]) => l[0] === x.you && fill(l[1]).split(' ').length > 1);
    el.innerHTML = `<h1>${esc(b.title)}</h1><p class="scene">${esc(x.scene)}</p><p>You see what the other person says and what you want to answer. Build your line, then mouth it, following the melody.</p>${footer('Start')}`;
    $(el, '[data-done]').onclick = () => run(el, mine.map(([l, p]) => ({...Q.line([l[1], l[2]]), ask:'Build your reply', big:`${p && p[0] !== x.you ? `<div class="prev"><b>${esc(p[0])}</b><span>${vi(p[1])}</span>${speaker(p[1], false, false, partVoice(x, p[0]))}</div>` : ''}<span class="en">${esc(fill(l[2]))}</span>`})), {onEnd: r => done(null, `${r.right} of ${r.total} right first time.`)});
  },
  say(el, b, done){
    const n = C.byId[b.unit].n, all = [...C.cards.values()].filter(c => c.unit !== 'mine' && /^\p{L}+( \p{L}+)?$/u.test(c.vi)), qs = [...pick(all.filter(c => c.unit === b.unit), 6), ...pick(all.filter(c => C.byId[c.unit].n < n), 4)].map(Q.spell);
    el.innerHTML = `<h1>${esc(b.title)}</h1><p>The letters are the same and only the tone marks change. Pick the right word, then mouth it and draw its pitch in the air.</p>${footer('Start')}`;
    $(el, '[data-done]').onclick = () => run(el, shuffle(qs), {onEnd: r => done(null, `${r.right} of ${r.total} right first time.`)});
  },
  gemini(el, b, done){ const u = C.byId[b.unit], g = b.data; geminiView(el, u, g, geminiPrompt(u, g, S.settings.name, true), b.min, done, true); }
};

export const notes = (id, ph = 'Anything you want to remember') => `<label class="nt" for="note-${id}">Your notes</label><textarea id="note-${id}" data-note="${id}" rows="3" placeholder="${esc(ph)}">${esc(S.notes[id] || '')}</textarea>`;
export const bindNotes = el => $$(el, '[data-note]').forEach(t => t.oninput = () => setNote(t.dataset.note, t.value));

// Shared by unit bites and the free-talk library.
export function geminiView(el, u, g, prompt, min, done, typed){
  const end = typed ? 'Type' : 'Say';
  el.innerHTML = `<h1>${esc(g.title)}</h1><p class="lead"><b>Gemini plays</b> ${esc(g.role)}.</p><p>${esc(g.goal)}</p><h2>Try to use</h2><p class="must">${g.must.map(m => /^Everything /.test(m) ? esc(m) : `<button class="w" lang="vi" data-say="${esc(m)}">${esc(m)}</button>`).join(' ')}</p>
    <ol class="steps"><li><b>Copy the prompt.</b><button class="btn go" data-copy>${icon('copy')} Copy prompt</button></li><li><b>Paste it into a new Gemini chat and send it.</b><a class="btn" href="https://gemini.google.com/app" target="_blank" rel="noopener">${icon('ext')} Open Gemini</a></li>${typed ? '<li><b>Type your replies in Vietnamese</b>, right there in the chat. No microphone needed.</li><li><b>Type “kết thúc” when you\'re finished</b> and read the corrections.</li>' : '<li><b>In that same chat on your phone, tap the Live button</b> and start talking.</li><li><b>Say “kết thúc” when you\'re finished.</b> Then end Live and read the corrections in the chat.</li>'}</ol>
    <details><summary>See the full prompt</summary><pre class="prompt" tabindex="0">${esc(prompt)}</pre></details>
    <div class="timer"><button class="btn" data-timer>Start ${min}-minute timer</button><span aria-live="polite"></span></div>
    <p class="hint">${typed ? 'You can type without tone marks, and Gemini will write them back for you. To type them yourself, add the Vietnamese keyboard: on an iPhone in Settings › General › Keyboard › Keyboards, on a Mac in System Settings › Keyboard › Input Sources.' : 'Newer versions of Gemini Live listen to your voice itself, so the prompt asks it to catch wrong tones. Test yours once: say má, mà and mạ in any order and ask which tones it heard. If it gets them wrong, trust the Tone lab, which measures your pitch.'}</p>
    <h2>${typed ? 'Afterwards' : 'After you talk'}</h2><p>Paste Gemini's corrections here, one per line, as <b>Vietnamese = English</b>. Each line becomes a review card.</p>
    <textarea id="fixes" rows="4" placeholder="Em muốn uống cà phê = I want to drink coffee"></textarea><p class="made" aria-live="polite"></p>${footer('Save and finish')}`;
  let tick;
  $(el, '[data-copy]').onclick = async e => { const bt = e.currentTarget; try { await navigator.clipboard.writeText(prompt); bt.innerHTML = `${icon('check')} Copied`; } catch { const d = $(el, 'details'); d.open = true; const r = document.createRange(); r.selectNodeContents($(el, '.prompt')); const s = getSelection(); s.removeAllRanges(); s.addRange(r); bt.textContent = 'Selected. Copy it by hand'; } };
  $(el, '[data-timer]').onclick = e => { let left = min*60; e.target.hidden = true; const o = $(el, '.timer span'); clearInterval(tick); const show = () => { o.textContent = left > 0 ? `${Math.floor(left/60)}:${String(left%60).padStart(2,'0')} left` : `Time. ${end} “kết thúc” when you reach a good stopping point.`; if (left-- <= 0 || !el.isConnected) clearInterval(tick); }; show(); tick = setInterval(show, 1000); };
  $(el, '[data-done]').onclick = () => {
    clearInterval(tick); const txt = $(el, '#fixes').value, made = parseFixes(txt);
    made.forEach(m => { S.mine.push(m); }); mountMine(); made.forEach(m => addCard('mine:' + m.vi));
    S.talks.push({t:Date.now(), d:today(), title:g.title + (typed ? ' (typed)' : ''), fixes:txt.trim().slice(0, 2000)}); save();
    done(min, made.length ? `${made.length} correction${made.length > 1 ? 's' : ''} added to your reviews.` : 'Conversation logged.');
  };
}
export function parseFixes(txt){
  const seen = new Set(S.mine.map(m => m.vi)), out = [];
  for (const line of txt.split('\n')) {
    const m = line.replace(/\*\*|`/g,'').replace(/^\s*(?:[-*•]|\d+[.)])\s*/, '').match(/^(.{1,120}?)\s*=\s*(.{1,160})$/); if (!m) continue;
    const v = m[1].trim().replace(/^["“]|["”]$/g,''), e = m[2].trim().replace(/^["“]|["”]$/g,''); if (!v || !e || seen.has(v)) continue; seen.add(v); out.push({vi:v, en:e, d:today(), t:Date.now()});
  }
  return out;
}

// extra: practice ahead of schedule, where only mistakes change anything.
export function review(el, ids, done, extra){
  const qs = ids.map(id => id[0] === '!' ? hardQ(id.slice(1)) : C.cards.has(id) ? cardQ(C.cards.get(id)) : null).filter(Boolean);
  run(el, qs, {onAnswer: (q, ok) => { if (q.card && (!ok || !extra)) grade(q.card, ok ? 1 : 0, tripDate()); }, onEnd: r => done(null, `${r.right} of ${r.total} right first time.`)});
}
