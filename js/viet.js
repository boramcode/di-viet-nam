// Vietnamese spelling engine: splits a syllable into onset, rime and tone,
// and describes how each part sounds in Southern (Saigon) speech.
const MARK = {'\u0300':'huyen','\u0301':'sac','\u0309':'hoi','\u0303':'nga','\u0323':'nang'};
const MARK_OF = {ngang:'',huyen:'\u0300',sac:'\u0301',hoi:'\u0309',nga:'\u0303',nang:'\u0323'};

// Southern pitch shapes on the usual 1 (low) to 5 (high) scale.
// hỏi and ngã share one shape in the South. Rounded from the pitch of about 100 recorded words.
export const TONES = {
  ngang:{name:'ngang',mark:'no mark',ex:'ma',shape:[4.1,4.1,4.1,4],dur:.46,desc:'Level. Hold your normal, slightly high voice.'},
  huyen:{name:'huyền',mark:'à',ex:'mà',shape:[3.9,3.2,2.5,2.1],dur:.5,desc:'Starts near your level voice, then sinks. Relax and let it go.'},
  sac:{name:'sắc',mark:'á',ex:'má',shape:[3.5,3.5,4.4,5.3],dur:.42,desc:'Rises. Like asking “huh?”'},
  hoi:{name:'hỏi / ngã',mark:'ả ã',ex:'mả',shape:[2.9,1.9,2.9,5.5],dur:.58,desc:'Dips, then climbs back up high.'},
  nang:{name:'nặng',mark:'ạ',ex:'mạ',shape:[3,1.7,1.4,2],dur:.4,desc:'Drops fast and stays low and heavy.'}
};
export const TONE_KEYS = Object.keys(TONES);
export const spoken = t => t === 'nga' ? 'hoi' : t;

export function splitTone(s){
  let tone = 'ngang', out = '';
  for (const c of s.normalize('NFD')) { if (MARK[c]) tone = MARK[c]; else out += c; }
  return {base: out.normalize('NFC'), tone};
}
// Put a tone on a plain syllable, using the usual placement rules.
export function withTone(base, tone){
  const m = MARK_OF[tone]; if (!m) return base;
  const chars = [...base.normalize('NFC')], low = base.toLowerCase();
  let skip = 0;
  if (/^qu/.test(low)) skip = 2; else if (/^gi[aăâeêoôơuư]/.test(low)) skip = 2;
  const v = []; chars.forEach((c,i) => { if (i >= skip && /[aăâeêioôơuưy]/i.test(c)) v.push(i); });
  if (!v.length) return base;
  let at = v.find(i => /[ăâêôơ]/i.test(chars[i]) && !(/ư/i.test(chars[i])));
  if (/ươ/i.test(base)) at = [...low].indexOf('ơ');
  if (at === undefined) at = v.find(i => /ư/i.test(chars[i]));
  if (at === undefined) {
    const closed = v[v.length-1] < chars.length-1;
    if (v.length === 1) at = v[0];
    else if (v.length === 3) at = v[1];
    else at = closed ? v[1] : v[0];   // khỏe, hòa: the older placement, still the common one
  }
  chars[at] = (chars[at] + m).normalize('NFC');
  return chars.join('');
}

const ONSETS = {
  ngh:'ng, as in “sing”, at the front', ng:'ng, as in “sing”, at the front', nh:'ny, as in “canyon”', gh:'g, soft', gi:'y (z in Hanoi)',
  kh:'k with breath, from the throat', ph:'f', th:'t with a puff of air', tr:'ch, no puff', ch:'ch, no puff', qu:'w (kw in Hanoi)',
  b:'b', c:'k with no puff, as in “sky”', d:'y (z in Hanoi)', 'đ':'d', g:'g, soft', h:'h', k:'k with no puff, as in “sky”', l:'l', m:'m', n:'n',
  p:'p with no puff', r:'r (z in Hanoi)', s:'s', t:'t with no puff, as in “stop”', v:'y in relaxed speech, v in careful speech', x:'s'
};
const ONSET_LIST = Object.keys(ONSETS).sort((a,b) => b.length - a.length);
const V = {
  a:'ah, long', 'ă':'ah, short', 'â':'uh, very short', e:'eh', 'ê':'ay, cut short', i:'ee', y:'ee', o:'aw', 'ô':'oh, no glide', 'ơ':'uh, long', u:'oo', 'ư':'oo with a smile',
  ia:'ee → uh', 'iê':'ee → uh', 'yê':'ee → uh', ua:'oo → uh', 'uô':'oo → uh', 'ưa':'ư → uh', 'ươ':'ư → uh',
  oa:'w + ah', 'oă':'w + short ah', oe:'w + eh', 'uâ':'w + short uh', 'uê':'w + ay', uy:'w + ee', 'uơ':'w + uh', 'uyê':'w + ee → uh', uya:'w + ee → uh',
};
const G = { // vowel groups that end in a glide: nothing can follow them
  ai:'ah → ee, long', ay:'ah → ee, short', 'ây':'uh → ee', ao:'ah → oh', au:'ah → oo, short', 'âu':'uh → oo', eo:'eh → oh', 'êu':'ay → oo', iu:'ee → oo',
  oi:'aw → ee', 'ôi':'oh → ee', 'ơi':'uh → ee', ui:'oo → ee', 'ưi':'ư → ee', 'ưu':'ư → oo', 'iêu':'ee → uh → oo', 'yêu':'ee → uh → oo',
  'uôi':'usually said ui: oo → ee', 'ươi':'usually said ưi: ư → ee', 'ươu':'ư → oo', oai:'w + ah → ee', oay:'w + short ah → ee', 'uây':'w + uh → ee', uyu:'w + ee → oo', oao:'w + ah → oh', oeo:'w + eh → oh'
};
const CODAS = ['ng','nh','ch','c','m','n','p','t'];
const VOWELS = Object.keys(V).sort((a,b)=>b.length-a.length);

function codaHint(v, c){
  const front = /^(i|y|ê|uê|uy)$/.test(v);   // not iê, yê, uyê: tiền sounds like tiềng
  const round = /^(o|ô|u)$/.test(v);
  if (c === 'n') return front ? 'n' : 'sounds like ng (n in Hanoi)';
  if (c === 't') return front ? 't, held back' : 'sounds like k, held back (t in Hanoi)';
  if (c === 'nh') return 'n';
  if (c === 'ch') return 't, held back';
  if (c === 'ng') return round ? 'ng, then close your lips' : 'ng';
  if (c === 'c') return round ? 'k, held back, lips closed' : 'k, held back';
  if (c === 'p') return 'p, held back';
  return 'm';
}
// Returns null when the text is not a well-formed Vietnamese syllable.
export function parse(raw){
  const s = raw.toLowerCase().normalize('NFC');
  const {base, tone} = splitTone(s);
  let on = ONSET_LIST.find(o => base.startsWith(o)) || '';
  let rest = base.slice(on.length);
  if (on === 'gi' && !/^[aăâeêoôơuư]/.test(rest)) rest = 'i' + rest;          // gì, gìn
  if (on === 'gi' && /^ê/.test(rest)) rest = 'i' + rest;                       // giết, giếng
  let vowel = '', coda = '', vh = '';
  if (G[rest]) { vowel = rest; vh = G[rest]; }
  else {
    coda = CODAS.find(c => rest.endsWith(c)) || '';
    vowel = coda ? rest.slice(0, -coda.length) : rest;
    if (!V[vowel]) return null;
    vh = V[vowel];
    if (coda === 'nh' || coda === 'ch') { if (vowel === 'a') vh = 'ah, short'; }
    if (vowel === 'iê' && (coda === 'm' || coda === 'p')) vh = 'usually just ee';
  }
  // Stopped syllables (-p -t -c -ch) only take sắc or nặng.
  if (/^(p|t|c|ch)$/.test(coda) && !['sac','nang'].includes(tone)) return null;
  return {raw, onset:on, onsetHint: on ? ONSETS[on] : '', vowel, vowelHint: vh, coda, codaHint: coda ? codaHint(vowel, coda) : '', tone, southTone: spoken(tone)};
}

// Little pitch drawing used above words.
export function contour(tone, w = 26, h = 14){
  const p = TONES[spoken(tone)].shape, n = p.length - 1;
  const pt = p.map((v,i) => [3 + i*(w-6)/n, h - 2.5 - (v-1)*(h-5)/4]);
  let d = `M${pt[0].map(r).join(' ')}`;
  for (let i=0;i<n;i++){ const a=pt[i], b=pt[i+1], mx=(a[0]+b[0])/2; d += `C${r(mx)} ${r(a[1])} ${r(mx)} ${r(b[1])} ${r(b[0])} ${r(b[1])}`; }
  return `<svg class="ct t-${spoken(tone)}" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" aria-hidden="true"><path d="${d}"/></svg>`;
  function r(x){ return Math.round(x*10)/10; }
}
export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));

// Vietnamese text with a pitch line over every syllable.
export function ruby(text, on = true){
  if (!on) return `<span class="vi" lang="vi">${esc(text)}</span>`;
  const out = text.split(/(\s+)/).map(tok => {
    if (!tok.trim()) return ' ';
    const m = tok.match(/^([^\p{L}]*)([\p{L}]+)([^\p{L}]*)$/u);
    const p = m && parse(m[2]);
    return `<span class="sy">${p ? contour(p.tone) : '<i class="ct0"></i>'}<span>${esc(tok)}</span></span>`;
  }).join('');
  return `<span class="vi rb" lang="vi">${out}</span>`;
}

// Southern number reading, up to 999,999,999.
const D = ['không','một','hai','ba','bốn','năm','sáu','bảy','tám','chín'];
export function numToVi(n){
  if (n === 0) return D[0];
  const parts = []; const g = [[1e6,'triệu'],[1e3,'ngàn'],[1,'']];
  let started = false;
  for (const [size, name] of g) {
    const v = Math.floor(n / size) % 1000;
    if (!v) continue;
    parts.push(under1000(v, started) + (name ? ' ' + name : ''));
    started = true;
  }
  return parts.join(' ');
}
function under1000(n, full){
  const h = Math.floor(n/100), t = Math.floor(n/10)%10, u = n%10, o = [];
  if (h || full) o.push(D[h] + ' trăm');
  if (t === 0) { if (u) { if (h || full) o.push('lẻ'); o.push(D[u]); } }
  else if (t === 1) { o.push('mười'); if (u) o.push(u === 5 ? 'lăm' : D[u]); }
  else { o.push(D[t] + ' mươi'); if (u) o.push(u === 1 ? 'mốt' : u === 5 ? 'lăm' : D[u]); }
  return o.join(' ');
}
