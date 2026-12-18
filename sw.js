// Generato da scripts/vite-ipad.ts: tiene l'app in memoria per usarla senza internet.
// I dati (gli schemi) NON passano di qui: restano in IndexedDB sul dispositivo.
const CACHE="edith-0.2.25-61ce57905839";
const FILES=["./","index.html","manifest.webmanifest","edith.png","apple-touch-icon.png","icona-192.png","icona-512.png","assets/pdf.worker.min-CIqJB0yW.mjs","assets/index-BWI1EXqu.css","assets/index-XWM5Gd3o.js","assets/index-C14ykaWW.js","assets/pdf-AVAxhmeW.js","assets/pdf.worker.min-Bv8u2HKX.js","assets/pdfDocument-BVzhsZV3.js","assets/html2canvas.esm-QH1iLAAe.js","assets/purify.es-CAi2OJFm.js","assets/index.es-XW6hm1--.js","assets/index.es-Dpovn9_0.js","assets/pdf.worker-D2VP_09N.js"];
self.addEventListener('install',e=>{e.waitUntil(caches.open(CACHE).then(c=>c.addAll(FILES)).then(()=>self.skipWaiting()))});
self.addEventListener('activate',e=>{e.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith('edith-')&&k!==CACHE).map(k=>caches.delete(k)))).then(()=>self.clients.claim()))});
self.addEventListener('fetch',e=>{
 const r=e.request;
 if(r.method!=='GET'||new URL(r.url).origin!==location.origin)return;
 if(r.mode==='navigate'){e.respondWith(caches.match('index.html',{cacheName:CACHE}).then(m=>m||fetch(r)));return}
 e.respondWith(caches.match(r,{cacheName:CACHE}).then(m=>m||fetch(r)));
});
