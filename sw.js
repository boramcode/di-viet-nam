// Network first, so updates always show; falls back to the saved copy offline.
const CACHE = 'dvn-5', AUDIO = 'dvn-audio-1';
const units = Array.from({length: 24}, (_, i) => `content/units/u${String(i+1).padStart(2,'0')}.json`);
const CORE = ['./','index.html','css/app.css','manifest.webmanifest','icons/icon.svg','icons/icon-192.png','audio/manifest.json','content/course.json','content/kit.json','content/real.json',
  ...['main','views','bites','quiz','plan','store','audio','pitch','viet','sync','tonecheck','person'].map(f => `js/${f}.js`), ...units];
self.addEventListener('install', e => e.waitUntil(caches.open(CACHE).then(c => c.addAll(CORE.map(f => new Request(f, {cache:'reload'})))).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('dvn-') && k !== CACHE && k !== AUDIO).map(k => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method === 'GET' && u.origin === location.origin && /\/audio\/.+\.m4a$/.test(u.pathname)) { e.respondWith(sound(e.request)); return; }
  if (e.request.method !== 'GET' || u.origin !== location.origin || e.request.headers.has('range')) return;
  // no-cache asks the server whether each file changed, so an update never mixes old files with new ones.
  e.respondWith(fetch(e.request, {cache:'no-cache'}).then(r => { if (r.ok && r.status === 200) { const c = r.clone(); caches.open(CACHE).then(x => x.put(e.request, c)); } return r; }).catch(() => caches.match(e.request, {ignoreSearch:true}).then(r => r || (e.request.mode === 'navigate' ? caches.match('index.html') : Response.error()))));
});

// Recordings never change under the same name, so they are kept after the first play. Phones ask for them in ranges.
async function sound(req){
  const c = await caches.open(AUDIO); let r = await c.match(req.url);
  if (!r) { r = await fetch(req.url); if (r.status !== 200) return r; await c.put(req.url, r.clone()); }
  const m = /bytes=(\d+)-(\d*)/.exec(req.headers.get('range') || ''); if (!m) return r;
  const b = await r.arrayBuffer(), a = +m[1], z = Math.min(m[2] ? +m[2] : b.byteLength-1, b.byteLength-1);
  return new Response(b.slice(a, z+1), {status:206, headers:{'Content-Type':'audio/mp4', 'Content-Range':`bytes ${a}-${z}/${b.byteLength}`, 'Content-Length':String(z-a+1), 'Accept-Ranges':'bytes'}});
}
