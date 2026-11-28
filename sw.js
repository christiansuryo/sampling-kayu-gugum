// Naikkan angka versi bila file aplikasi diganti
const VERSI = 'sampling-v1';
const BERKAS = ['./', 'index.html', 'kantor.html', 'gaya.css', 'config.js', 'umum.js', 'petugas.js', 'kantor.js', 'manifest.webmanifest', 'icon-192.png', 'icon-512.png'];
self.addEventListener('install', e => e.waitUntil(caches.open(VERSI).then(c => c.addAll(BERKAS)).then(() => c_logo()).then(() => self.skipWaiting())));
function c_logo() { return caches.open(VERSI).then(c => c.add('logo.png')).catch(() => {}); }
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(n => n.startsWith('sampling-') && n !== VERSI).map(n => caches.delete(n)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  // ambil dari jaringan (maks. 4 detik), jika gagal pakai simpanan
  const jaringan = fetch(e.request).then(r => { if (r.ok) { const s = r.clone(); caches.open(VERSI).then(c => c.put(e.request, s)); } return r; });
  const simpanan = () => caches.match(e.request, { ignoreSearch: true });
  e.respondWith(Promise.race([jaringan, new Promise((_, g) => setTimeout(g, 4000))]).catch(() => simpanan().then(r => r || jaringan)));
});
