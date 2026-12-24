// Önce ağ (güncel sürüm), ağ yoksa önbellek (atölyede internetsiz çalışma).
const C = 'saft-v7', FILES = ['./', 'index.html', 'style.css', 'manifest.webmanifest', 'fonts/Inter-Regular.ttf', 'fonts/Inter-Bold.ttf', 'icons/icon.svg', 'icons/icon-192.png', 'icons/icon-512.png', ...['app', 'calc', 'charts', 'demo', 'insight', 'pdf', 'pdfreport', 'report', 'store', 'view3d', 'xlsx'].map(f => `js/${f}.js`)];
self.addEventListener('install', e => e.waitUntil(caches.open(C).then(c => c.addAll(FILES)).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(n => n.startsWith('saft-') && n !== C).map(n => caches.delete(n)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith((async () => {
    const c = await caches.open(C), hit = await c.match(e.request, { ignoreSearch: true });
    const net = fetch(e.request).then(r => { if (r.ok) c.put(e.request, r.clone()); return r; });
    if (!hit) return net;
    net.catch(() => {});
    return Promise.race([net.catch(() => hit), new Promise(r => setTimeout(r, 2500, hit))]);
  })());
});
