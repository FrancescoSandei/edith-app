/* Stessa Onda! — service worker: tiene il gioco sul telefono per usarlo anche offline.
   Strategia: risponde subito con la copia salvata e intanto la aggiorna dalla rete,
   così le modifiche (per esempio a domande.js) arrivano dalla volta successiva. */
var CACHE = 'stessa-onda-v1';
var FILE = [
  './', 'index.html', 'stile.css', 'gioco.js', 'domande.js', 'manifest.webmanifest',
  'icone/icona.svg', 'icone/icona-192.png', 'icone/icona-512.png', 'icone/icona-maskable-512.png', 'icone/apple-touch-icon.png'
];

self.addEventListener('install', function (e) {
  e.waitUntil(caches.open(CACHE).then(function (c) { return c.addAll(FILE); }).then(function () { return self.skipWaiting(); }));
});

self.addEventListener('activate', function (e) {
  e.waitUntil(caches.keys().then(function (k) {
    return Promise.all(k.filter(function (n) { return n.indexOf('stessa-onda-') === 0 && n !== CACHE; }).map(function (n) { return caches.delete(n); }));
  }).then(function () { return self.clients.claim(); }));
});

self.addEventListener('fetch', function (e) {
  var r = e.request;
  if (r.method !== 'GET' || new URL(r.url).origin !== location.origin) return;
  var chiave = r.mode === 'navigate' ? 'index.html' : r;
  e.respondWith(caches.open(CACHE).then(function (c) {
    return c.match(chiave, { ignoreSearch: true }).then(function (salvata) {
      var rete = fetch(r).then(function (risp) {
        if (risp && risp.ok && risp.type === 'basic') c.put(chiave, risp.clone());
        return risp;
      }).catch(function () { return salvata; });
      if (salvata) { e.waitUntil(rete.catch(function () { })); return salvata; }
      return rete;
    });
  }));
});
