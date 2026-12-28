/* Markly service worker: keeps the whole app on the device for offline use. (c) BYK. All Rights Reserved. */
const VERSION = 'markly-1.0.0';
const INBOX = 'markly-inbox';

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(VERSION);
    const list = await (await fetch('precache.json', { cache: 'no-store' })).json();
    await cache.addAll(list.core.map(u => new Request(u, { cache: 'reload' })));
    // Larger libraries: try each one, a failure does not stop the install
    await Promise.all(list.lazy.map(u => cache.add(new Request(u, { cache: 'reload' })).catch(() => null)));
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    for (const k of await caches.keys()) if (k !== VERSION && k !== INBOX) await caches.delete(k);
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', event => {
  const req = event.request;
  const url = new URL(req.url);
  if (req.method === 'POST' && url.pathname.endsWith('/share-target')) { event.respondWith(shareTarget(req)); return; }
  if (req.method !== 'GET' || url.origin !== location.origin) return;
  if (req.mode === 'navigate') {
    event.respondWith((async () => {
      const c = await caches.open(VERSION);
      return (await c.match('./index.html')) || (await c.match('./')) || fetch(req);
    })());
    return;
  }
  event.respondWith((async () => {
    const c = await caches.open(VERSION);
    const hit = await c.match(req, { ignoreSearch: true });
    if (hit) return hit;
    try {
      const res = await fetch(req);
      if (res.ok && res.type === 'basic') c.put(req, res.clone());
      return res;
    } catch (e) {
      return new Response('Offline and not cached', { status: 503, statusText: 'Offline' });
    }
  })());
});

async function shareTarget(req) {
  try {
    const form = await req.formData();
    const inbox = await caches.open(INBOX);
    const base = new URL('./', self.registration.scope).href;
    let n = 0;
    for (const f of form.getAll('files')) {
      if (!f || typeof f === 'string') continue;
      await inbox.put(base + 'inbox/file-' + Date.now() + '-' + (n++), new Response(f, { headers: { 'content-type': f.type || 'application/octet-stream', 'x-name': encodeURIComponent(f.name || 'shared.md') } }));
    }
    const text = { title: form.get('title') || '', text: form.get('text') || '', url: form.get('url') || '' };
    if (!n && (text.text || text.url)) await inbox.put(base + 'inbox/text', new Response(JSON.stringify(text), { headers: { 'content-type': 'application/json' } }));
  } catch (e) { }
  return Response.redirect(new URL('./?shared=1', self.registration.scope).href, 303);
}
