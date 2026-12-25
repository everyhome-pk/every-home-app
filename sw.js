const CACHE = 'eh-my2ysqr3';
const SHELL = ['./', 'index.html', 'ordi.webmanifest', 'ordi-192.png', 'ordi-512.png', 'ordi-maskable-512.png', 'ordi-apple-180.png', 'ordi-badge-96.png'];
// 'reload': a new version always takes the files from the server, never from the browser's own (older) copy.
self.addEventListener('install', e => { e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL.map(u => new Request(u, { cache: 'reload' })))).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE && k !== 'ordi-share').map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
// Notifications sent by W1 (PushAlerts.js) through Firebase: data { title, body, url, tag }.
self.addEventListener('push', e => {
  let d = {};
  try { d = e.data ? e.data.json() : {}; } catch (x) {}
  const m = Object.assign({}, d, d.notification || {}, d.data || {});
  const url = (m.url || './') + (m.p ? ((m.url || './').indexOf('?') === -1 ? '?' : '&') + 'p=' + encodeURIComponent(m.p) : '');
  const urgent = m.urgent === '1' || m.urgent === true;
  e.waitUntil(self.registration.showNotification(m.title || 'ORDI', {
    body: m.body || '', badge: 'ordi-badge-96.png', // no icon: on Android it shows as a second picture on the right (the app's own icon is already on the left)
    tag: m.tag || undefined, renotify: !!m.tag,
    vibrate: urgent ? [250, 120, 250, 120, 400] : [120], requireInteraction: urgent, data: { url: url }
  }));
});
self.addEventListener('notificationclick', e => {
  e.notification.close();
  const url = new URL((e.notification.data && e.notification.data.url) || './', self.registration.scope).href;
  e.waitUntil(clients.matchAll({ type: 'window', includeUncontrolled: true }).then(ws => {
    // a courier page alert opens the courier page (never the ORDI app's window), an app alert the app
    const cp = /courier\.html/.test(url);
    const w = ws.find(x => 'focus' in x && !/admin\.html/.test(x.url) && /courier\.html/.test(x.url) === cp); // never over the Admin Panel
    return w ? w.navigate(url).then(x => (x || w).focus()) : clients.openWindow(url);
  }));
});
self.addEventListener('fetch', e => {
  const req = e.request;
  // a file shared into ORDI (WhatsApp voice message): kept for the app, which then asks which parcel it is for
  if (req.method === 'POST' && /[?&]share=1/.test(req.url)) {
    e.respondWith((async () => {
      try {
        const fd = await req.formData(), f = fd.get('media');
        const c = await caches.open('ordi-share');
        if (f && f.size) await c.put('shared-media', new Response(f, { headers: { 'Content-Type': f.type || 'application/octet-stream', 'X-Name': encodeURIComponent(f.name || 'voice.opus') } }));
      } catch (x) {}
      return Response.redirect(new URL('./?share=1', self.registration.scope).href, 303);
    })());
    return;
  }
  if (req.method !== 'GET' || /script\.google(usercontent)?\.com/.test(req.url)) return;
  // App name and icons: network first, so the phone always gets the current ones (Chrome reads them to update the app).
  // The courier and proof pages too (user 2026-11-25: a phone that had the app open kept showing the old courier page).
  if (/\.(webmanifest|png)(\?|$)|\/(courier|proof|review|admin)\.html/.test(req.url)) {
    e.respondWith(fetch(req, { cache: 'no-cache' }).then(r => {
      if (r.ok) { const copy = r.clone(); caches.open(CACHE).then(c => c.put(req, copy)); }
      return r;
    }).catch(() => caches.match(req, { ignoreSearch: true })));
    return;
  }
  e.respondWith(caches.open(CACHE).then(c => c.match(req, { ignoreSearch: true }).then(hit => {
    const net = fetch(req).then(r => { if (r.ok || r.type === 'opaque') c.put(req, r.clone()); return r; }).catch(() => hit);
    return hit || net;
  })));
});
