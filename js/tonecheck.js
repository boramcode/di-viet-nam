// Say a word, see your pitch over the target, and get told what to change.
import {S, save} from './store.js';
import {C} from './plan.js';
import {esc, TONES, TONE_KEYS, parse, spoken} from './viet.js';
import {say, stop, playTone, canRecord, wordFile, VOICE_HZ} from './audio.js';
import * as P from './pitch.js';
import {vi, icon, pick, shuffle} from './quiz.js';

const $ = (el, s) => el.querySelector(s), $$ = (el, s) => [...el.querySelectorAll(s)];
const ends = t => /(c|ch|p|t)$/i.test(t);      // words that stop short
const nm = k => `<b lang="vi">${TONES[k].name}</b>`;

// One-syllable words with a given tone, from the units up to `n`.
export function toneWords(tone, n = 99){
  return [...C.cards.values()].filter(c => c.unit !== 'mine' && C.byId[c.unit].n <= n && /^\p{L}+$/u.test(c.vi)).map(c => ({vi:c.vi, en:c.en, tone:parse(c.vi)?.southTone, n:C.byId[c.unit].n})).filter(w => w.tone === tone);
}
// Five words, one per tone, newest words first.
export function toneSet(n){
  return shuffle(TONE_KEYS).map(k => { const all = toneWords(k, n), now = all.filter(w => w.n === n); return pick(now.length ? now : all.length ? all : [{vi:TONES[k].ex, en:'practice syllable', tone:k}])[0]; });
}

// list: go through these words, then done(). Without a list: pick any tone, as long as you like.
export function toneCheck(box, {list, done, word} = {}){
  if (!canRecord()) { box.innerHTML = `<p>The tone checker needs a microphone, and this browser doesn't offer one here.</p>${done ? '<button class="btn go wide" data-skip>Skip this one</button>' : ''}`; const s = $(box,'[data-skip]'); if (s) s.onclick = () => done(null, 'Skipped. You can come back to it on a device with a microphone.'); return; }
  let i = 0, right = 0, w = word || list?.[0] || {vi:TONES.sac.ex, en:'practice syllable', tone:'sac'}, tries = [], url = null, tg = null;

  function level(){
    box.innerHTML = `<h2>First, your level voice</h2><p>Every voice is different, so the checker measures yours once. Tap the button and say a long, relaxed <b lang="vi">“maaa”</b> at the pitch you'd use to talk to a friend.</p><button class="btn mic go" data-go>${icon('mic')} Say “maaa”</button><p class="res" aria-live="polite"></p>`;
    $(box,'[data-go]').onclick = async e => { const r = await hear(e.currentTarget); if (!r) return; S.base = Math.round(P.median(r)); save(); main(); $(box,'.res').innerHTML = `<p>Got it. Your level voice is about ${S.base} Hz.</p>`; };
  }
  // Returns the cleaned pitch line, or null after explaining what went wrong.
  async function hear(bt){
    const res = $(box,'.res'), txt = bt.innerHTML; stop(); bt.disabled = true; bt.classList.add('live'); bt.innerHTML = `${icon('mic')} Listening…`; res.textContent = '';
    let r = null; try { r = await P.listen({max:3.5}); } catch { res.textContent = 'I can\'t reach the microphone. Allow it for this site in your browser settings, then try again.'; }
    if (!box.isConnected) return null; bt.disabled = false; bt.classList.remove('live'); bt.innerHTML = txt;
    if (r && !r.length) { res.textContent = 'I didn\'t catch a clear voice. Move closer and hold the vowel a little longer.'; return null; }
    return r;
  }
  // The target is the pitch of the recorded word itself, or a drawn shape when there is no good recording.
  async function target(){
    const me = w, file = wordFile(w.vi); tg = P.template(w.tone); plot(); if (!file) return;
    try { const r = await P.read(file); if (me !== w || !r.length || tries.length) return; const l = P.resample(r, VOICE_HZ); if (P.misses(l, ends(w.vi))[w.tone] < .35) { tg = l; plot(); } } catch {}
  }
  const plot = line => { const top = Math.max(5.4, ...tg, ...(line || [])), X = i => 20 + i*280/15, Y = v => 165 - (v-.4)*150/(top-.4), path = a => a.map((v,i) => `${i?'L':'M'}${X(i).toFixed(1)} ${Math.max(6, Math.min(174, Y(v))).toFixed(1)}`).join(''); $(box,'.plot').innerHTML = `<line x1="14" x2="306" y1="${Y(4)}" y2="${Y(4)}"/><text x="306" y="${Y(4)-5}" text-anchor="end">your level voice</text>` + `<path class="tg" d="${path(tg)}"/>` + (line ? `<path class="you" d="${path(line)}"/>` : ''); $(box,'.key').hidden = !line; };

  function main(){
    tries = []; url = null; const last = list && i === list.length-1;
    box.innerHTML = `${list ? `<div class="qbar"><i style="width:${i/list.length*100}%"></i></div><p class="ask">Word ${i+1} of ${list.length}. Listen, then say it.</p>` : word ? '' : `<div class="opts tp">${TONE_KEYS.map(k => `<button class="opt" data-k="${k}" aria-pressed="${k === w.tone}"><b lang="vi">${TONES[k].ex}</b><small lang="vi">${TONES[k].name}</small></button>`).join('')}</div>`}
      <div class="tw1"><div>${vi(w.vi)}<span class="en">${esc(w.en)}</span></div><button class="btn" data-hear>${icon('sound')} Word</button><button class="btn" data-hum>${icon('wave')} Pitch only</button></div>
      <svg class="plot" viewBox="0 0 320 180" role="img" aria-label="Target pitch and your pitch"></svg><p class="key" hidden><i class="k1"></i> Target <i class="k2"></i> You</p>
      <div class="row2"><button class="btn mic go" data-go>${icon('mic')} Say it</button><button class="btn" data-me disabled>${icon('play')} Compare</button></div>
      <div class="res" aria-live="polite"><p>${esc(TONES[w.tone].desc)}</p></div>
      ${list ? `<button class="btn wide" data-n>${last ? 'Finish' : 'Next word'}</button>` : word ? '' : `<button class="btn wide" data-w>Another word with this tone</button>`}
      <p class="hint">It checks pitch only, one syllable at a time. A quiet room helps. <button class="link" data-cal>Measure my level voice again</button></p>`;
    target();
    $(box,'[data-hear]').onclick = () => say(w.vi); $(box,'[data-hum]').onclick = () => playTone(w.tone, S.base > 165 ? 2 : 0, {line:tg, hz:S.base}); $(box,'[data-cal]').onclick = level;
    $$(box,'[data-k]').forEach(b => b.onclick = () => { const k = b.dataset.k; w = {vi:TONES[k].ex, en:'practice syllable', tone:k}; main(); });
    const nw = $(box,'[data-w]'); if (nw) nw.onclick = () => { const a = toneWords(w.tone).filter(x => x.vi !== w.vi); if (a.length) { w = pick(a)[0]; main(); say(w.vi); } };
    const nx = $(box,'[data-n]'); if (nx) nx.onclick = () => { if (tries.includes(true)) right++; if (++i >= list.length) return done(null, `${right} of ${list.length} tones came out right.`); w = list[i]; main(); say(w.vi); };
    $(box,'[data-me]').onclick = async () => { if (!url) return; stop(); await new Promise(z => { const a = new Audio(url); a.onended = a.onerror = z; a.play().catch(z); }); say(w.vi); };
    $(box,'[data-go]').onclick = async e => {
      const r = await hear(e.currentTarget); if (!r) return; if (url) URL.revokeObjectURL(url); url = r.url || null; $(box,'[data-me]').disabled = !url;
      const line = P.resample(r, S.base), a = P.advise(w.tone, line, r[r.length-1].t - r[0].t, ends(w.vi)); plot(line); tries.push(a.ok);
      const st = S.say[w.tone] || (S.say[w.tone] = {n:0, ok:0}); st.n++; if (a.ok) st.ok++; save();
      $(box,'.res').innerHTML = `<p class="${a.ok ? 'yes' : 'nope'}">${a.ok ? a.fix.length ? `That passes as ${nm(w.tone)}, just about.` : `Yes, that's ${nm(w.tone)}.` : a.heard === w.tone ? `Nearly ${nm(w.tone)}.` : `That came out closer to ${nm(a.heard)}.`}</p>
        ${a.good ? `<p><b>Good:</b> ${a.good}</p>` : ''}${a.fix.map(f => `<p><b>Change:</b> ${f}</p>`).join('')}${a.ok && !a.fix.length ? '<p>Say it twice more the same way, so it sticks.</p>' : ''}
        <p class="dots" aria-label="${tries.filter(Boolean).length} of ${tries.length} tries right">${tries.slice(-8).map(t => `<i class="${t ? 'y' : ''}"></i>`).join('')}</p>`;
    };
  }
  S.base ? main() : level();
}
export const canCheck = t => /^\p{L}+$/u.test(t) && !!parse(t);
export const wordFor = (t, en = '') => ({vi:t, en, tone:spoken(parse(t).tone)});
