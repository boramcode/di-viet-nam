// A real person saying a word: the exact seconds of a Southern teacher's video, listed in content/real.json.
import {S, save} from './store.js';
import {C} from './plan.js';
import {esc} from './viet.js';
import {stop, keyOf} from './audio.js';
import {fill, icon} from './quiz.js';

const has = k => !!C.real.clips[k];
// Nobody says the whole phrase? Then its longest parts that somebody does say.
function parts(k){
  const w = k.split(' '), out = [];
  for (let i = 0; i < w.length;) { let n = w.length - i; while (n && !(n < w.length && has(w.slice(i, i+n).join(' ')))) n--; if (n) { out.push(w.slice(i, i+n).join(' ')); i += n; } else i++; }
  return [...new Set(out)];
}
const clean = t => keyOf(fill(t)), card = k => [...C.cards.values()].find(c => keyOf(c.vi) === k);
export const person = (t, text) => `<button class="${text ? 'link' : 'spk prs'}" data-person="${esc(fill(t))}"${text ? '' : ' aria-label="Hear a person say it"'}>${text ? esc(text) : icon('person')}</button>`;
export const odd = () => Object.keys(S.odd).filter(k => S.odd[k].on).sort((a,b) => S.odd[b].t - S.odd[a].t);
export const setOdd = (k, on) => { S.odd[k] = {t:Date.now(), on:on ? 1 : 0}; save(); };

const src = ([id, a, z]) => `https://www.youtube-nocookie.com/embed/${id}?start=${a}&end=${z}&autoplay=1&playsinline=1&rel=0&hl=en`;
const WHERE = ['', 'The clip has a few other words too. Listen near the start.', 'The clip has a few other words too. Listen near the middle.', 'The clip has a few other words too. Listen near the end.'];

export function personBox(text){
  stop(); const d = document.createElement('dialog'); d.className = 'dlg wide person'; document.body.append(d);
  const top = clean(text); let k = top, n = 0;
  const draw = () => {
    const clips = C.real.clips[k] || [], c = clips[n], ps = has(top) ? [] : parts(top), mine = S.odd[top]?.on, shown = k === top ? text : k, q = encodeURIComponent(k), cd = card(k);
    d.innerHTML = `<button class="cl" aria-label="Close">${icon('close')}</button><h2 lang="vi">${esc(shown)}</h2>${cd ? `<p class="en">${esc(fill(cd.en))}</p>` : ''}
      ${ps.length ? `<p>No one says the whole phrase in these videos. Here are the parts that someone does say.</p><div class="pts">${ps.map(p => `<button class="w" lang="vi" data-part="${esc(p)}" aria-pressed="${p === k}">${esc(p)}</button>`).join('')}</div>` : ''}
      ${c ? `<div class="yt"><iframe src="${src(c)}" title="A teacher saying ${esc(shown)}" allow="autoplay; encrypted-media; picture-in-picture" referrerpolicy="strict-origin-when-cross-origin" allowfullscreen></iframe></div><p class="hint">${esc(C.real.by[c[0]])}${C.real.voice.includes(c[0]) ? ', voice only' : ''}. ${WHERE[c[3] || 0]}</p><div class="row2"><button class="btn" data-again>Play again</button>${clips.length > 1 ? `<button class="btn" data-more>Another clip (${n+1} of ${clips.length})</button>` : ''}</div>`
        : !ps.length ? '<p>No one says this in the course videos. Try the links below.</p>' : ''}
      <div class="cmp"><span>This site's voice</span><button class="btn" data-say="${esc(shown)}">${icon('sound')} Play</button><button class="hd" data-odd aria-pressed="${!!mine}">${icon('flag')}<span>${mine ? 'Marked as sounding wrong' : 'Sounds wrong'}</span></button></div>
      <p class="hint">More people: <a href="https://youglish.com/pronounce/${q}/vietnamese" target="_blank" rel="noopener">YouGlish</a> or <a href="https://forvo.com/search/${q}/vi/" target="_blank" rel="noopener">Forvo</a>. Both mix accents, so a word may sound Northern there.</p>`;
    const on = (s, f) => { const b = d.querySelector(s); if (b) b.onclick = f; }, fr = d.querySelector('iframe');
    on('.cl', () => d.close());
    on('[data-again]', () => { stop(); fr.src = src(c); }); on('[data-more]', () => { n = (n+1) % clips.length; draw(); });
    on('.cmp [data-say]', () => { if (fr) fr.src = fr.src.replace('&autoplay=1', ''); });
    on('[data-odd]', e => { const b = e.currentTarget, y = !S.odd[top]?.on; setOdd(top, y); b.setAttribute('aria-pressed', y); b.lastElementChild.textContent = y ? 'Marked as sounding wrong' : 'Sounds wrong'; });
    d.querySelectorAll('[data-part]').forEach(b => b.onclick = () => { k = b.dataset.part; n = 0; draw(); });
  };
  if (!has(top)) { const p = parts(top); if (p.length) k = p[0]; }
  draw(); d.onclose = () => { stop(); d.remove(); }; d.showModal();
}
document.addEventListener('click', e => { const b = e.target.closest('[data-person]'); if (b) personBox(b.dataset.person); });
