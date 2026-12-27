// Keeps phone and laptop together through one unlisted gist in the learner's own GitHub account.
// Every sync is pull, merge, push, so nothing is lost when both devices were used offline.
import {exportCode, importCode, whenSaved} from './store.js';
import {mountMine} from './plan.js';

const KEY = 'dvn-sync', FILE = 'di-viet-nam-progress.json', API = 'https://api.github.com';
let cfg = read(), timer = 0, running = null, pulling = false, dirty = false, changed = () => {};
export const status = {state: cfg ? 'wait' : 'off', msg: ''};

function read(){ try { const c = JSON.parse(localStorage.getItem(KEY) || 'null'); return c?.token ? c : null; } catch { return null; } }
function write(){ try { cfg ? localStorage.setItem(KEY, JSON.stringify(cfg)) : localStorage.removeItem(KEY); } catch {} }
function tell(state, msg = ''){ status.state = state; status.msg = msg; document.dispatchEvent(new CustomEvent('sync')); }
export const isOn = () => !!cfg;
export const lastSync = () => cfg?.at || 0;

async function api(path, opt = {}, token = cfg.token){
  const r = await fetch(API + path, {cache:'no-store', ...opt, headers:{Accept:'application/vnd.github+json', Authorization:'Bearer ' + token, ...(opt.body ? {'Content-Type':'application/json'} : {})}});
  if (!r.ok) throw Object.assign(new Error('GitHub ' + r.status), {code:r.status});
  return r.json();
}
// The same content always gives the same text, whatever order it was saved in.
const flat = v => Array.isArray(v) ? '[' + v.map(flat).join() + ']' : v && typeof v === 'object' ? '{' + Object.keys(v).sort().map(k => JSON.stringify(k) + ':' + flat(v[k])).join() + '}' : JSON.stringify(v);
const same = (a, b) => { try { return flat(JSON.parse(a)) === flat(JSON.parse(b)); } catch { return false; } };
const files = () => JSON.stringify({files:{[FILE]:{content:exportCode()}}});

async function find(token){
  for (let p = 1; p <= 5; p++) {
    const l = await api(`/gists?per_page=100&page=${p}`, {}, token), g = l.find(x => x.files?.[FILE]);
    if (g) return g.id; if (l.length < 100) break;
  }
  return null;
}
async function pull(id){
  const f = (await api('/gists/' + id)).files?.[FILE]; if (!f) return null;
  return f.truncated ? (await fetch(f.raw_url, {cache:'no-store'})).text() : f.content;
}

async function once(){
  tell('busy'); dirty = false;
  if (!cfg.gist) cfg.gist = await find(cfg.token);
  let remote = null;
  if (cfg.gist) { try { remote = await pull(cfg.gist); } catch (e) { if (e.code !== 404) throw e; cfg.gist = null; } }
  if (remote) {
    const before = exportCode(); pulling = true;
    try { importCode(remote); } catch { /* unreadable copy: this device's version replaces it below */ } finally { pulling = false; }
    if (!same(before, exportCode())) { mountMine(); changed(); }
  }
  if (!cfg.gist) cfg.gist = (await api('/gists', {method:'POST', body:JSON.stringify({description:'Đi Việt Nam: course progress', public:false, ...JSON.parse(files())})})).id;
  else if (!remote || !same(remote, exportCode())) await api('/gists/' + cfg.gist, {method:'PATCH', body:files()});
  cfg.at = Date.now(); write(); tell('ok');
}
export function syncNow(){
  if (!cfg) return Promise.resolve();
  clearTimeout(timer);
  return running ||= once().catch(e => {
    dirty = true;
    if (e.code === 401 || e.code === 403 && !/rate/i.test(e.message)) tell('key', 'GitHub no longer accepts the key. Make a new one and connect again.');
    else tell('wait', navigator.onLine === false ? "You're offline. It will sync when you're back." : "Couldn't reach GitHub. It will try again by itself.");
  }).finally(() => { running = null; if (dirty && status.state === 'ok') later(); });
}
const later = (ms = 8000) => { clearTimeout(timer); timer = setTimeout(syncNow, ms); };

// Checks the key first, so a bad one is never stored.
export async function connect(token){
  token = token.trim(); if (!token) throw new Error('Paste the key first.');
  let id; try { id = await find(token); } catch (e) { throw new Error(e.code ? 'GitHub didn\'t accept that key. Copy the whole key and try again.' : 'Couldn\'t reach GitHub. Check your connection.'); }
  cfg = {token, gist:id, at:0};
  try { await once(); } catch (e) { cfg = null; write(); tell('off'); throw new Error(e.code === 403 || e.code === 404 ? 'That key can\'t save. Give it the Gists permission, set to read and write.' : 'Couldn\'t save to GitHub. Try again.'); }
}
export const copyKey = () => navigator.clipboard.writeText(cfg?.token || '');
export function disconnect(){ clearTimeout(timer); cfg = null; write(); tell('off'); }

export function startSync(onChange){
  changed = onChange;
  whenSaved(() => { if (cfg && !pulling) { dirty = true; if (!running) later(); } });
  document.addEventListener('visibilitychange', () => {
    if (!cfg) return;
    if (document.visibilityState === 'visible') { if (dirty || Date.now() - (cfg.at || 0) > 30000) syncNow(); return; }
    // Leaving: send what is new right away. The other device merges, so a skipped pull is safe.
    if (dirty && cfg.gist && !running) { const body = files(); clearTimeout(timer); api('/gists/' + cfg.gist, {method:'PATCH', body, keepalive: new Blob([body]).size < 60000}).then(() => { dirty = false; }).catch(() => {}); }
  });
  addEventListener('online', () => { if (cfg) syncNow(); });
  if (cfg) syncNow();
}
