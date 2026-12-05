/* Fungsi bersama: konstanta PU, geometri, KMZ, server, peta */
const PU = {
  Jabon: { awalan: 'J', lebar: 30, panjang: 32, lubang: 80, perHa: 10000 / 12, jarak: '4 × 3 m', diagonal: '43,86' },
  Lamtoro: { awalan: 'L', lebar: 25, panjang: 40, lubang: 160, perHa: 1600, jarak: '2,5 × 2,5 m', diagonal: '47,17' }
};
const R_BUMI = 6371008.8, RAD = Math.PI / 180;
const el = id => document.getElementById(id);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const angka = (n, d = 0) => Number(n).toLocaleString('id-ID', { minimumFractionDigits: d, maximumFractionDigits: d });

// proyeksi lokal: x ke timur, y ke utara (meter)
function proyeksi(lat0, lon0) {
  const k = Math.cos(lat0 * RAD);
  return {
    ke: (lat, lon) => [(lon - lon0) * RAD * R_BUMI * k, (lat - lat0) * RAD * R_BUMI],
    balik: (x, y) => [lat0 + y / R_BUMI / RAD, lon0 + x / (R_BUMI * k) / RAD]
  };
}
function jarak_meter(a, b) { const p = proyeksi(a.lat, a.lon); return Math.hypot(...p.ke(b.lat, b.lon)); }
function arah_mata_angin(a, b) {
  const [x, y] = proyeksi(a.lat, a.lon).ke(b.lat, b.lon);
  const d = (Math.atan2(x, y) / RAD + 360) % 360;
  return ['utara', 'timur laut', 'timur', 'tenggara', 'selatan', 'barat daya', 'barat', 'barat laut'][Math.round(d / 45) % 8];
}
// jarak posisi ke luar petak PU (0 bila di dalam petak); titik = tongkat 1
function selisih_dari_petak(titik, pos) {
  const [x, y] = proyeksi(titik.lat, titik.lon).ke(pos.lat, pos.lon);
  const a = titik.azimut * RAD, s = PU[titik.jenis];
  const u = x * Math.sin(a) + y * Math.cos(a), v = x * Math.cos(a) - y * Math.sin(a);
  return Math.hypot(Math.max(-u, 0, u - s.lebar), Math.max(-v, 0, v - s.panjang));
}

function di_dalam_ring(x, y, r) {
  let dalam = false;
  for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
    const [xi, yi] = r[i], [xj, yj] = r[j];
    if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) dalam = !dalam;
  }
  return dalam;
}
function luas_ring(r) {
  let a = 0;
  for (let i = 0, j = r.length - 1; i < r.length; j = i++) a += r[j][0] * r[i][1] - r[i][0] * r[j][1];
  return Math.abs(a / 2);
}
// poligon: {jenis, ring:[luar, lubang...]} dengan koordinat [lon,lat]
function luas_hektar(daftar) {
  return daftar.reduce((t, pg) => {
    const p = proyeksi(pg.ring[0][0][1], pg.ring[0][0][0]);
    const m = pg.ring.map(r => r.map(c => p.ke(c[1], c[0])));
    return t + m.slice(1).reduce((s, r) => s - luas_ring(r), luas_ring(m[0]));
  }, 0) / 10000;
}

/* Grid 100 x 100 m berawal acak; satu PU per kotak yang pusatnya di dalam areal */
function buat_titik_sampel(poligon, jenis, azimut, acak = Math.random) {
  const daftar = poligon.filter(p => p.jenis === jenis);
  if (!daftar.length) return [];
  const p = proyeksi(daftar[0].ring[0][0][1], daftar[0].ring[0][0][0]);
  const bentuk = daftar.map(pg => pg.ring.map(r => r.map(c => p.ke(c[1], c[0]))));
  const dalam = (x, y) => bentuk.some(b => di_dalam_ring(x, y, b[0]) && !b.slice(1).some(h => di_dalam_ring(x, y, h)));
  const semua = bentuk.flatMap(b => b[0]);
  const minX = Math.min(...semua.map(c => c[0])), maxX = Math.max(...semua.map(c => c[0]));
  const minY = Math.min(...semua.map(c => c[1])), maxY = Math.max(...semua.map(c => c[1]));
  const s = PU[jenis], a = azimut * RAD, u = [Math.sin(a), Math.cos(a)], v = [Math.cos(a), -Math.sin(a)];
  const muat = (cx, cy) => {
    for (let i = 0; i <= 6; i++) for (let j = 0; j <= 6; j++) {
      const du = (i / 6 - .5) * (s.lebar + 6), dv = (j / 6 - .5) * (s.panjang + 6); // jarak aman 3 m dari batas
      if (!dalam(cx + u[0] * du + v[0] * dv, cy + u[1] * du + v[1] * dv)) return false;
    }
    return true;
  };
  const geser = [];
  for (let x = -50; x <= 50; x += 5) for (let y = -50; y <= 50; y += 5) geser.push([x, y]);
  geser.sort((m, n) => Math.hypot(...m) - Math.hypot(...n));
  const ox = acak() * 100, oy = acak() * 100, hasil = [];
  for (let y = maxY - oy + 100, b = 0; y >= minY - 100; y -= 100, b++) {
    const baris = [];
    for (let x = minX - 100 + ox; x <= maxX + 100; x += 100) {
      if (!dalam(x, y)) continue;
      const g = geser.find(([dx, dy]) => muat(x + dx, y + dy));
      const cx = x + (g ? g[0] : 0), cy = y + (g ? g[1] : 0);
      const [lat, lon] = p.balik(cx - u[0] * s.lebar / 2 - v[0] * s.panjang / 2, cy - u[1] * s.lebar / 2 - v[1] * s.panjang / 2);
      baris.push({ jenis, lat: +lat.toFixed(7), lon: +lon.toFixed(7), azimut,
        catatan: g ? (Math.hypot(...g) ? 'Digeser ' + Math.round(Math.hypot(...g)) + ' m ke dalam' : '') : 'Petak melewati batas' });
    }
    if (b % 2) baris.reverse(); // urutan jalan zig-zag
    hasil.push(...baris);
  }
  hasil.forEach((t, i) => t.pu = s.awalan + '-' + String(i + 1).padStart(2, '0'));
  return hasil;
}

async function buka_kmz(file) {
  const buf = new Uint8Array(await file.arrayBuffer());
  if (!(buf[0] === 0x50 && buf[1] === 0x4b)) return new TextDecoder().decode(buf); // KML biasa
  const dv = new DataView(buf.buffer);
  let e = buf.length - 22;
  while (e >= 0 && dv.getUint32(e, true) !== 0x06054b50) e--;
  if (e < 0) throw new Error('File KMZ rusak');
  let p = dv.getUint32(e + 16, true);
  for (let i = 0; i < dv.getUint16(e + 10, true); i++) {
    const metode = dv.getUint16(p + 10, true), ukuran = dv.getUint32(p + 20, true);
    const n = dv.getUint16(p + 28, true), x = dv.getUint16(p + 30, true), k = dv.getUint16(p + 32, true), lokal = dv.getUint32(p + 42, true);
    const nama = new TextDecoder().decode(buf.subarray(p + 46, p + 46 + n));
    if (/\.kml$/i.test(nama)) {
      const awal = lokal + 30 + dv.getUint16(lokal + 26, true) + dv.getUint16(lokal + 28, true);
      const data = buf.subarray(awal, awal + ukuran);
      if (metode === 0) return new TextDecoder().decode(data);
      return await new Response(new Blob([data]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).text();
    }
    p += 46 + n + x + k;
  }
  throw new Error('Tidak ada KML di dalam KMZ');
}
function baca_poligon_kml(teks) {
  const x = new DOMParser().parseFromString(teks, 'application/xml');
  const anak = (n, t) => [...n.children].find(c => c.localName === t);
  const ring = n => [...n.getElementsByTagNameNS('*', 'coordinates')].map(c => c.textContent.trim().split(/\s+/)
    .map(s => s.split(',').slice(0, 2).map(Number)).filter(c => c.length === 2 && c.every(Number.isFinite)));
  const hasil = [];
  [...x.getElementsByTagNameNS('*', 'Placemark')].forEach(pm => {
    const nama = [];
    for (let n = pm; n && n.nodeType === 1; n = n.parentNode) { const t = anak(n, 'name'); if (t) nama.push(t.textContent.trim()); }
    [...pm.getElementsByTagNameNS('*', 'Polygon')].forEach(pg => {
      const luar = [...pg.getElementsByTagNameNS('*', 'outerBoundaryIs')].flatMap(ring);
      const dalam = [...pg.getElementsByTagNameNS('*', 'innerBoundaryIs')].flatMap(ring);
      if (!luar.length || luar[0].length < 3) return;
      const cocok = nama.find(s => /jabon|lamtoro/i.test(s)) || '';
      hasil.push({ nama: nama[0] || 'Poligon ' + (hasil.length + 1),
        jenis: /jabon/i.test(cocok) ? 'Jabon' : /lamtoro/i.test(cocok) ? 'Lamtoro' : '', ring: [luar[0], ...dalam] });
    });
  });
  return hasil;
}

async function panggil_server(aksi, kode, isi = {}) {
  if (!URL_SERVER) throw new Error('URL server belum diisi di config.js');
  const kontrol = new AbortController(), waktu = setTimeout(() => kontrol.abort(), 60000);
  try {
    const r = await fetch(URL_SERVER, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({ aksi, kode, ...isi }), signal: kontrol.signal });
    const j = await r.json();
    if (!j.ok) throw new Error(j.pesan === 'KODE_SALAH' ? 'Kode akses salah' : j.pesan);
    return j.isi;
  } finally { clearTimeout(waktu); }
}

/* Peta satelit (Leaflet). Bila pustaka belum termuat, dipakai peta garis (SVG). */
const ALAMAT_LEAFLET = 'https://cdn.jsdelivr.net/npm/leaflet@1.9.4/dist/';
const antrean_peta = new Map(), simpanan_peta = {};
let nomor_peta = 0;

function gambar_peta(opsi) {
  const id = ++nomor_peta;
  antrean_peta.set(String(id), opsi);
  // tombol tersembunyi: ketukan pada titik di peta diteruskan ke sini
  return `<div class="wadah-peta" data-peta="${id}">${opsi.titik.map(t => `<span hidden data-pu="${esc(t.pu)}"></span>`).join('')}</div>`;
}

function pasang_peta() {
  document.querySelectorAll('.wadah-peta').forEach(w => {
    w._opsi = w._opsi || antrean_peta.get(w.dataset.peta);
    antrean_peta.delete(w.dataset.peta);
    if (!w._opsi) return;
    const garis = w.querySelector(':scope > svg');
    if (window.L) {
      if (w.querySelector(':scope > .peta')) return;
      garis?.remove(); pasang_satelit(w, w._opsi);
    } else if (!garis) {
      w.insertAdjacentHTML('beforeend', gambar_peta_garis(w._opsi));
      w.onclick = e => { const g = e.target.closest('g[data-pu]'); if (g) pilih_titik(w, g.dataset.pu); };
    }
  });
}
function pilih_titik(wadah, pu) { [...wadah.querySelectorAll(':scope > span[data-pu]')].find(s => s.dataset.pu === pu)?.click(); }

function pasang_satelit(wadah, { poligon, titik, selesai = new Set(), tujuan = '', posisi = null, dekat = false, lebar = 360, tinggi = 330 }) {
  // peta yang sama dipakai ulang agar geseran dan zoom tidak hilang saat layar digambar ulang
  const kunci = [titik.length === 1 ? titik[0].pu : titik[0]?.jenis || poligon[0]?.jenis, titik.length, tinggi].join('|');
  const daftar = simpanan_peta[kunci] = simpanan_peta[kunci] || [];
  let p = daftar.find(x => !x.node.isConnected);
  if (!p) {
    const node = document.createElement('div');
    node.className = 'peta'; node.style.aspectRatio = lebar + ' / ' + tinggi;
    wadah.appendChild(node);
    const ubin = (url, kredit, asli) => L.tileLayer(url, { attribution: kredit, maxNativeZoom: asli, maxZoom: 20, crossOrigin: 'anonymous' });
    const satelit = ubin('https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}', 'Citra &copy; Esri', 18);
    const jalan = ubin('https://tile.openstreetmap.org/{z}/{x}/{y}.png', '&copy; OpenStreetMap', 19);
    const peta = L.map(node, { layers: [satelit], maxZoom: 20, zoomSnap: .25 });
    L.control.layers({ 'Satelit': satelit, 'Peta jalan': jalan }, null, { collapsed: false }).addTo(peta);
    L.control.scale({ imperial: false }).addTo(peta);
    p = { node, peta, lapis: L.layerGroup().addTo(peta), tanda: '', pos: null };
    daftar.push(p);
  } else wadah.appendChild(p.node);
  const peta = p.peta;
  peta.invalidateSize({ animate: false });
  wadah.insertAdjacentHTML('beforeend', html_mawar());

  const t = titik.find(x => x.pu === tujuan);
  const batas = [...poligon.flatMap(pg => pg.ring[0].map(c => [c[1], c[0]])), ...titik.map(x => [x.lat, x.lon])];
  const dekatkan = dekat && posisi;
  const dasar = dekatkan ? 'dekat|' + tujuan : 'areal|' + (batas.length ? L.latLngBounds(batas).toBBoxString() : '') + '|' + !!posisi;
  const pindah = dekatkan && p.pos && jarak_meter(p.pos, posisi) > 8;
  if (p.tanda !== dasar || pindah) {
    let lihat = batas;
    if (dekatkan) lihat = [[posisi.lat, posisi.lon], t ? [t.lat, t.lon] : [posisi.lat, posisi.lon]];
    else if (posisi && batas.length && jarak_meter(posisi, { lat: batas[0][0], lon: batas[0][1] }) < 3000) lihat = [...batas, [posisi.lat, posisi.lon]];
    if (lihat.length) peta.fitBounds(lihat, { padding: [28, 28], maxZoom: 19, animate: false });
    p.tanda = dasar; p.pos = posisi ? { ...posisi } : null;
  }

  p.lapis.clearLayers();
  poligon.forEach(pg => L.polygon(pg.ring.map(r => r.map(c => [c[1], c[0]])), { color: '#FFD60A', weight: 2.5, fillOpacity: .12, interactive: false }).addTo(p.lapis));
  if (posisi && t) {
    const garis = [[posisi.lat, posisi.lon], [t.lat, t.lon]];
    L.polyline(garis, { color: '#fff', weight: 6, interactive: false }).addTo(p.lapis);
    L.polyline(garis, { color: '#C2410C', weight: 3, dashArray: '7 6', interactive: false }).addTo(p.lapis);
  }
  titik.forEach(x => {
    const pilih = x.pu === tujuan, ukuran = pilih ? 30 : 22;
    L.marker([x.lat, x.lon], { zIndexOffset: pilih ? 1000 : 0, title: x.pu, icon: L.divIcon({
      className: 'tanda-pu' + (pilih ? ' pilih' : selesai.has(x.pu) ? ' sudah' : ''), html: String(Number(x.pu.split('-')[1])), iconSize: [ukuran, ukuran] }) })
      .on('click', () => pilih_titik(p.node.parentElement, x.pu)).addTo(p.lapis);
  });
  if (posisi) {
    const a0 = arah_sekarang();
    L.marker([posisi.lat, posisi.lon], { interactive: false, keyboard: false, zIndexOffset: 500, icon: L.divIcon({ className: 'kerucut-hadap', iconSize: [120, 120],
      html: `<svg viewBox="-60 -60 120 120" width="120" height="120" style="transform:rotate(${a0 ?? 0}deg);display:${a0 === null ? 'none' : 'block'}"><path d="M0 0 L-24 -52 A57 57 0 0 1 24 -52 Z" fill="#38BDF8" fill-opacity=".45"/></svg>` }) }).addTo(p.lapis);
    if (posisi.akurasi) L.circle([posisi.lat, posisi.lon], { radius: posisi.akurasi, color: '#38BDF8', weight: 1, fillOpacity: .18, interactive: false }).addTo(p.lapis);
    L.circleMarker([posisi.lat, posisi.lon], { radius: 8, color: '#fff', weight: 3, fillColor: '#0284C7', fillOpacity: 1, interactive: false }).addTo(p.lapis);
  }
}

(function siapkan_peta_satelit() {
  document.head.insertAdjacentHTML('beforeend', `<style>.wadah-peta{position:relative;z-index:0;isolation:isolate}div.peta{overflow:hidden}div.peta.leaflet-container{background:#334155}.leaflet-control-layers label{display:block;color:#17142B;font-size:12px;padding:3px 0}.leaflet-control-layers input{width:auto;min-height:0;padding:0;margin:0 6px 0 0}
.mawar-kompas{position:absolute;right:8px;bottom:30px;width:64px;height:64px;z-index:900;pointer-events:none}.mawar-kompas svg{position:absolute;inset:0;width:100%;height:100%}.kerucut-hadap svg{display:block}
.kartu-arah{background:#fff;border:1px solid #E3E0F0;border-radius:14px;padding:10px 12px;display:flex;align-items:center;gap:12px}.kartu-arah.lurus{border:2px solid #4B2BD6}.kartu-arah svg{flex:none}
.tanda-pu{display:flex!important;align-items:center;justify-content:center;border-radius:50%;background:#fff;border:2px solid #4B2BD6;color:#17142B;font:800 11px system-ui,sans-serif;box-shadow:0 1px 5px rgba(0,0,0,.6)}
.tanda-pu.sudah{background:#4B2BD6;color:#fff;border-color:#fff}.tanda-pu.pilih{background:#C2410C;color:#fff;border-color:#fff;font-size:13px}</style>`);
  const css = Object.assign(document.createElement('link'), { rel: 'stylesheet', crossOrigin: 'anonymous', href: ALAMAT_LEAFLET + 'leaflet.css' });
  const js = Object.assign(document.createElement('script'), { crossOrigin: 'anonymous', src: ALAMAT_LEAFLET + 'leaflet.js' });
  let siap = 0;
  css.onload = js.onload = () => { if (++siap === 2) pasang_peta(); };
  css.integrity = 'sha256-p4NxAoJBhIIN+hmNHrzRCf9tD/miZyoHS5obTRR9BMY=';
  js.integrity = 'sha256-20nQCchB9co0qIjJZRGuk2/Z9VM+kNiyxNV1lvTlZBo=';
  document.head.append(css, js);
  new MutationObserver(() => { if (antrean_peta.size) pasang_peta(); }).observe(document.documentElement, { childList: true, subtree: true });
})();

/* ---------- kompas dan arah hadap ---------- */
const ARAH = { sensor: null, gps: null, izin: '' };
const NAMA_ARAH = ['utara', 'timur laut', 'timur', 'tenggara', 'selatan', 'barat daya', 'barat', 'barat laut'];
const nama_arah = d => NAMA_ARAH[Math.round(d / 45) % 8];
function arah_dari(a, b) { const [x, y] = proyeksi(a.lat, a.lon).ke(b.lat, b.lon); return (Math.atan2(x, y) / RAD + 360) % 360; }
// bila petugas berjalan, arah gerak GPS lebih stabil daripada sensor
function arah_sekarang() { return ARAH.gps && Date.now() - ARAH.gps.saat < 4000 ? ARAH.gps.nilai : ARAH.sensor; }
function html_mawar() {
  const a = arah_sekarang();
  return `<div class="mawar-kompas" aria-label="Kompas"><svg viewBox="-32 -32 64 64"><circle r="30" fill="#fff" fill-opacity=".92" stroke="#17142B" stroke-opacity=".3"/>
  <path d="M0 -25 L5 -9 L-5 -9 Z" fill="#C2410C"/><path d="M0 25 L5 9 L-5 9 Z" fill="#888780"/>
  <text y="-11" text-anchor="middle" font-size="10" font-weight="700" fill="#17142B" font-family="system-ui,sans-serif">U</text>
  <text x="20" y="4" text-anchor="middle" font-size="9" fill="#444441" font-family="system-ui,sans-serif">T</text><text y="25" text-anchor="middle" font-size="9" fill="#444441" font-family="system-ui,sans-serif">S</text><text x="-20" y="4" text-anchor="middle" font-size="9" fill="#444441" font-family="system-ui,sans-serif">B</text></svg>
  <svg class="tanda-hadap" viewBox="-32 -32 64 64" style="transform:rotate(${a ?? 0}deg);display:${a === null ? 'none' : 'block'}"><rect x="-3" y="-35" width="6" height="11" rx="1.5" fill="#0284C7" stroke="#fff"/></svg></div>`;
}
function kartu_arah(pos, t) {
  if (!pos) return '';
  const az = arah_dari(pos, t), perlu = typeof DeviceOrientationEvent !== 'undefined' && typeof DeviceOrientationEvent.requestPermission === 'function' && ARAH.izin !== 'granted' && ARAH.sensor === null;
  return `<div class="kartu-arah" id="kartuArah" data-az="${az.toFixed(1)}"><svg width="64" height="64" viewBox="-38 -38 76 76" aria-hidden="true"><circle r="35" fill="none" stroke="#C9C5DA"/><g id="panahArah" style="transform-origin:0 0"><path d="M0 -30 L16 -4 L6 -4 L6 24 L-6 24 L-6 -4 L-16 -4 Z" fill="#C2410C"/></g></svg>
  <div style="flex:1;min-width:0"><div id="aksiArah" style="font-size:17px;font-weight:800">-</div><div id="rinciArah" class="kecil">-</div>${perlu ? '<button id="izinKompas" style="margin-top:6px;min-height:40px">Aktifkan kompas</button>' : ''}</div></div>`;
}
function perbarui_arah() {
  const a = arah_sekarang();
  document.querySelectorAll('.tanda-hadap').forEach(e => { e.style.display = a === null ? 'none' : 'block'; e.style.transform = `rotate(${a ?? 0}deg)`; });
  document.querySelectorAll('.kerucut-hadap svg').forEach(e => { e.style.display = a === null ? 'none' : 'block'; e.style.transform = `rotate(${a ?? 0}deg)`; });
  const k = document.getElementById('kartuArah'); if (!k) return;
  if (ARAH.sensor !== null || ARAH.gps) document.getElementById('izinKompas')?.remove();
  const az = Number(k.dataset.az), rel = a === null ? az : ((az - a + 540) % 360) - 180, abs = Math.abs(rel);
  document.getElementById('panahArah').style.transform = `rotate(${rel}deg)`;
  document.getElementById('aksiArah').textContent = a === null ? 'Menuju ' + nama_arah(az) : abs < 15 ? 'Lurus, ikuti arah ini' : (rel > 0 ? 'Putar ke kanan ' : 'Putar ke kiri ') + Math.round(abs) + '°';
  document.getElementById('rinciArah').textContent = a === null ? 'Sensor arah belum terbaca' : 'Menghadap ' + nama_arah(a) + ' · tujuan ke ' + nama_arah(az);
  k.classList.toggle('lurus', a !== null && abs < 15);
}
(function siapkan_kompas() {
  const terima = e => {
    let d = null;
    if (typeof e.webkitCompassHeading === 'number') d = e.webkitCompassHeading;
    else if (e.absolute && typeof e.alpha === 'number') d = 360 - e.alpha;
    if (d === null || isNaN(d)) return;
    d = (d + (screen.orientation?.angle || 0) + 360) % 360;
    if (ARAH.sensor !== null) { const s = ((d - ARAH.sensor + 540) % 360) - 180; d = (ARAH.sensor + s * .3 + 360) % 360; } // haluskan getaran
    ARAH.sensor = d; perbarui_arah();
  };
  addEventListener('deviceorientationabsolute', terima, true);
  addEventListener('deviceorientation', terima, true);
  document.addEventListener('click', e => {
    if (e.target.id !== 'izinKompas') return;
    DeviceOrientationEvent.requestPermission().then(r => { ARAH.izin = r; if (typeof gambar === 'function') gambar(); }).catch(() => {});
  });
  setInterval(perbarui_arah, 1000);
})();

/* Peta garis tanpa internet (cadangan) */
function gambar_peta_garis({ poligon, titik, selesai = new Set(), tujuan = '', posisi = null, dekat = false, lebar = 360, tinggi = 330 }) {
  const acuan = titik[0] || { lat: poligon[0].ring[0][0][1], lon: poligon[0].ring[0][0][0] };
  const p = proyeksi(acuan.lat, acuan.lon);
  const t = titik.find(x => x.pu === tujuan);
  let semua = [...poligon.flatMap(pg => pg.ring[0].map(c => p.ke(c[1], c[0]))), ...titik.map(x => p.ke(x.lat, x.lon))];
  const pos = posisi ? p.ke(posisi.lat, posisi.lon) : null;
  if (dekat && pos) {
    const r = Math.max(60, t ? Math.hypot(...p.ke(t.lat, t.lon).map((v, i) => v - pos[i])) * 1.25 : 60);
    semua = [[pos[0] - r, pos[1] - r], [pos[0] + r, pos[1] + r]];
  } else if (pos && Math.hypot(...pos) < 3000) semua.push(pos);
  const xs = semua.map(c => c[0]), ys = semua.map(c => c[1]);
  const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
  const k = Math.min((lebar - 44) / (x1 - x0 || 1), (tinggi - 44) / (y1 - y0 || 1));
  const px = c => [lebar / 2 + (c[0] - (x0 + x1) / 2) * k, tinggi / 2 - (c[1] - (y0 + y1) / 2) * k];
  const titik2 = c => px(c).map(v => v.toFixed(1)).join(',');
  let s = `<svg viewBox="0 0 ${lebar} ${tinggi}" class="peta" role="img" aria-label="Peta areal dan titik PU">`;
  poligon.forEach(pg => s += `<path d="${pg.ring.map(r => 'M' + r.map(c => titik2(p.ke(c[1], c[0]))).join('L') + 'Z').join('')}" fill="#EEEAFE" fill-rule="evenodd" stroke="#4B2BD6" stroke-width="1.5"/>`);
  if (pos && t) s += `<path d="M${titik2(pos)}L${titik2(p.ke(t.lat, t.lon))}" stroke="#C2410C" stroke-width="3" stroke-dasharray="7 5"/>`;
  [...titik].sort((a, b) => (a.pu === tujuan) - (b.pu === tujuan)).forEach(x => {
    const [cx, cy] = px(p.ke(x.lat, x.lon)), pilih = x.pu === tujuan, ok = selesai.has(x.pu);
    s += `<g data-pu="${esc(x.pu)}" style="cursor:pointer"><circle cx="${cx}" cy="${cy}" r="${pilih ? 15 : 11}" fill="${pilih ? '#C2410C' : ok ? '#4B2BD6' : '#fff'}" stroke="${pilih ? '#fff' : '#4B2BD6'}" stroke-width="2"/><text x="${cx}" y="${cy + 4}" font-size="11" font-weight="700" text-anchor="middle" fill="${pilih || ok ? '#fff' : '#17142B'}">${Number(x.pu.split('-')[1])}</text></g>`;
  });
  if (pos) { const [cx, cy] = px(pos); s += `<circle cx="${cx}" cy="${cy}" r="15" fill="#0EA5E9" fill-opacity=".25"/><circle cx="${cx}" cy="${cy}" r="7" fill="#0369A1" stroke="#fff" stroke-width="3"/>`; }
  return s + `<text x="${lebar - 14}" y="18" font-size="13" font-weight="800" text-anchor="middle" fill="#17142B">U ↑</text></svg>`;
}
