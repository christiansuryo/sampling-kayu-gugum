// Naikkan angka versi bila file aplikasi diganti
const VERSI = 'sampling-v8';
const BERKAS = ['./', 'index.html', 'kantor.html', 'gaya.css', 'config.js', 'umum.js', 'petugas.js', 'kantor.js', 'manifest.webmanifest', 'icon-192.png', 'icon-512.png'];
self.addEventListener('install', e => e.waitUntil(caches.open(VERSI).then(c => c.addAll(BERKAS)).then(() => c_logo()).then(() => c_peta()).then(() => self.skipWaiting())));
function c_logo() { return caches.open(VERSI).then(c => c.add('logo.png')).catch(() => {}); }
const PUSTAKA = ['https://cdn.jsdelivr.net/npm/leaflet@1.9.4/dist/leaflet.js', 'https://cdn.jsdelivr.net/npm/leaflet@1.9.4/dist/leaflet.css'];
function c_peta() { return caches.open(VERSI).then(c => c.addAll(PUSTAKA)).catch(() => {}); }
// potongan peta yang pernah dilihat disimpan agar tampil lagi tanpa sinyal
const UBIN = 'peta-ubin', MAKS_UBIN = 1500, SUMBER_UBIN = ['server.arcgisonline.com', 'tile.openstreetmap.org'];
async function simpanan_dulu(req, nama, maks) {
  const c = await caches.open(nama), ada = await c.match(req.url);
  if (ada) return ada;
  const r = await fetch(req);
  if (r.ok) c.put(req.url, r.clone()).then(async () => { if (!maks) return; const k = await c.keys(); await Promise.all(k.slice(0, Math.max(0, k.length - maks)).map(x => c.delete(x))); }).catch(() => {});
  return r;
}
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(n => n.startsWith('sampling-') && n !== VERSI).map(n => caches.delete(n)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method === 'GET' && SUMBER_UBIN.includes(u.hostname)) return e.respondWith(simpanan_dulu(e.request, UBIN, MAKS_UBIN));
  if (e.request.method === 'GET' && PUSTAKA.includes(u.href)) return e.respondWith(simpanan_dulu(e.request, VERSI));
  if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  // ambil dari jaringan (maks. 4 detik), jika gagal pakai simpanan
  const jaringan = fetch(e.request).then(r => { if (r.ok) { const s = r.clone(); caches.open(VERSI).then(c => c.put(e.request, s)); } return r; });
  const simpanan = () => caches.match(e.request, { ignoreSearch: true });
  e.respondWith(Promise.race([jaringan, new Promise((_, g) => setTimeout(g, 4000))]).catch(() => simpanan().then(r => r || jaringan)));
});
