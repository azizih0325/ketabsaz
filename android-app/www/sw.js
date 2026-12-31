const C = 'bookmaker-v6.15.0';
const A = ['index.html', 'style.css', 'app.js', 'zip.js', 'persian.js', 'sha256.js', 'qr.js', 'backup-crypto.js', 'sanitize.js', 'template.js', 'apkbuilder.js', 'pdfjs.js', 'pdfworker.js', 'pako.js', 'bookgen.js', 'exporters.js', 'manifest.json', 'fonts/vazir-r.woff2', 'fonts/vazir-b.woff2'];
self.addEventListener('install', e => { e.waitUntil(caches.open(C).then(c => c.addAll(A)).catch(()=>{})); self.skipWaiting(); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(k => Promise.all(k.filter(x => x !== C).map(x => caches.delete(x))))); });
self.addEventListener('fetch', e => { e.respondWith(caches.match(e.request).then(r => r || fetch(e.request))); });
