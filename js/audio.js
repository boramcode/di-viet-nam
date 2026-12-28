// Speech, synthetic tones and the microphone.
import {S} from './store.js';
import {TONES} from './viet.js';

let voices = [], recorded = {}, settle = null;
const player = new Audio(); player.preservesPitch = true;    // one element, because phones only unlock the one you tapped
const synth = window.speechSynthesis;
function refresh(){ voices = synth ? synth.getVoices().filter(v => /^vi([-_]|$)/i.test(v.lang)) : []; }
refresh(); synth?.addEventListener?.('voiceschanged', refresh);
export const hasVoice = () => { if (!voices.length) refresh(); return voices.length > 0; };
export const hasRecorded = () => Object.keys(recorded).length > 0;
export const canListen = () => hasVoice() || hasRecorded();
fetch('audio/manifest.json', {cache:'no-cache'}).then(r => r.ok ? r.json() : {}).then(m => { recorded = m || {}; }).catch(() => {});

export const keyOf = t => t.normalize('NFC').toLowerCase().replace(/[…?!.,:;“”"()/·–-]/g,' ').replace(/\s+/g,' ').trim();

export function stop(){ synth?.cancel(); player.pause(); const f = settle; settle = null; f?.(false); }
// File names start with the voice: f and m are Southern, n is Northern. A name in a sentence is left as a pause.
function find(text, {north, voice}){
  const get = t => [recorded[(north ? 'n:' : '') + keyOf(t)] || []].flat(); let a = get(text);
  if (!a.length && (S.settings.name || 'Alex')) a = get(text.replace(S.settings.name || 'Alex', ''));
  const same = a.filter(x => x.startsWith(north ? 'n' : voice || 'f')); const p = same.length ? same : a;   // one voice for words; the man only plays the other person in a conversation
  return p[Math.random()*p.length|0];
}
// The Southern female recording of a word, and that voice's level pitch in Hz.
export const VOICE_HZ = 229;
export const wordFile = t => { const f = find(t, {voice:'f'}); return f?.startsWith('f') ? 'audio/' + f : null; };
// Resolves when finished. Uses a recording when there is one, otherwise the device voice.
export function say(text, opt = {}){
  stop();
  const rate = opt.rate ?? S.settings.rate, file = find(text, opt);
  if (file) return new Promise(res => {
    settle = res; const end = ok => () => { if (settle === res) settle = null; res(ok); };
    player.src = 'audio/' + file; player.playbackRate = player.defaultPlaybackRate = (rate < .7 ? .72 : rate < 1 ? .9 : 1) * (file[0] === 'm' ? .88 : 1);   // the man's recordings run faster than the woman's
    player.onended = end(true); player.onerror = end(false); player.play().catch(end(false));
  });
  if (!hasVoice()) { document.dispatchEvent(new CustomEvent('novoice')); return Promise.resolve(false); }
  return new Promise(res => {
    const u = new SpeechSynthesisUtterance(text.replace(/…/g, ' ').replace(/\//g, ', '));
    u.voice = voices.find(v => v.localService) || voices[0]; u.lang = 'vi-VN'; u.rate = rate; u.pitch = opt.pitch ?? 1;
    let done = false; const fin = ok => { if (!done) { done = true; clearTimeout(tm); res(ok); } };
    const tm = setTimeout(() => fin(false), 1500 + text.length * 260 / rate);   // some browsers never fire onend
    u.onend = () => fin(true); u.onerror = () => fin(false);
    synth.speak(u);
  });
}

// ---- Tones built from their pitch shape, in several "voices" ------------
let ctx;
export const ac = () => { ctx ||= new (window.AudioContext || window.webkitAudioContext)(); if (ctx.state === 'suspended') ctx.resume(); return ctx; };
export const VOICES = [{f:118,s:1},{f:150,s:1.04},{f:205,s:1.14},{f:235,s:1.18},{f:100,s:.96}];
export const ST = 2.2;                                    // semitones per step of the 1–5 scale
export function curve(tone, base, n = 64){                // Hz over time; `base` is the level-tone pitch
  const p = TONES[tone].shape, out = new Float32Array(n);
  for (let k=0;k<n;k++){
    const x = k/(n-1)*(p.length-1), i = Math.min(Math.floor(x), p.length-2), f = x-i, e = f*f*(3-2*f);
    out[k] = base * 2 ** (((p[i] + (p[i+1]-p[i])*e) - 4) * ST / 12);
  }
  return out;
}
// `as`: {line, hz} hums a measured line instead, around the learner's own level pitch.
export function playTone(tone, voice = 0, as){
  const c = ac(), v = VOICES[voice % VOICES.length], T = TONES[tone], t = c.currentTime + .04, dur = T.dur * 1.15;
  const o = c.createOscillator(), out = c.createGain(); o.type = 'sawtooth';
  o.frequency.setValueCurveAtTime(as ? Float32Array.from(as.line, x => as.hz * 2 ** ((x-4)*ST/12)) : curve(tone, v.f), t, dur);
  [[760,9,1],[1180,10,.55],[2600,12,.22]].forEach(([f,q,g]) => {
    const b = c.createBiquadFilter(), a = c.createGain(); b.type='bandpass'; b.frequency.value = f*v.s; b.Q.value = q*.6; a.gain.value = g; o.connect(b); b.connect(a); a.connect(out);
  });
  out.gain.setValueAtTime(0, t); out.gain.linearRampToValueAtTime(.9, t+.04); out.gain.setValueAtTime(.9, t+dur-.09); out.gain.linearRampToValueAtTime(0, t+dur);
  out.connect(c.destination); o.start(t); o.stop(t+dur+.02);
  return new Promise(r => setTimeout(r, (dur+.1)*1000));
}

// ---- Microphone -----------------------------------------------------------
export const canRecord = () => !!(navigator.mediaDevices?.getUserMedia);
export async function recorder(){
  const stream = await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:true, noiseSuppression:true}});
  const rec = new MediaRecorder(stream), bits = [];
  rec.ondataavailable = e => e.data.size && bits.push(e.data);
  rec.start();
  return {stop: () => new Promise(res => {
    rec.onstop = () => { stream.getTracks().forEach(t => t.stop()); res(URL.createObjectURL(new Blob(bits, {type: rec.mimeType}))); };
    rec.stop();
  })};
}
