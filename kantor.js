/* Halaman petugas kantor */
let R = null, B = { poligon: [], titik: [], luas: {}, azimut: { Jabon: 0, Lamtoro: 0 } };
let tPesan;
function pesan(t) { el('pesan').textContent = t; el('pesan').hidden = false; clearTimeout(tPesan); tPesan = setTimeout(() => el('pesan').hidden = true, 4500); }
const server = (aksi, isi) => panggil_server(aksi, el('kode').value.trim(), isi);
async function jalankan(tombol, f) { if (tombol) tombol.disabled = true; try { await f(); } catch (e) { pesan(e.message); } finally { if (tombol) tombol.disabled = false; } }
try { el('verifikator').value = localStorage.getItem('verifikator') || ''; el('kode').value = sessionStorage.getItem('kode') || ''; } catch (e) {}

async function muat(id) {
  const d = el('daftarPeriode');
  d.textContent = 'Memuat…';
  try { R = await server('rekap', { id: id || '' }); }
  catch (e) { d.innerHTML = `<div class="awas">Gagal memuat: ${esc(e.message)}</div>`; throw e; }
  try { sessionStorage.setItem('kode', el('kode').value); localStorage.setItem('verifikator', el('verifikator').value); } catch (e) {}
  d.innerHTML = R.daftar.map(p => {
    const pilih = p.id === R.periode?.id;
    return `<button class="${pilih ? 'ungu' : ''}" aria-pressed="${pilih}" data-periode="${esc(p.id)}">${pilih ? '✓ ' : ''}${esc(p.nama)}${p.aktif ? ' (aktif)' : ''}</button>`;
  }).join('') || '<div class="info">Belum ada periode. Unggah KMZ di bawah, lalu terbitkan.</div>';
  d.querySelectorAll('[data-periode]').forEach(x => x.onclick = () => jalankan(x, () => muat(x.dataset.periode)));
  gambar_rekap();
}
el('muat').onclick = e => jalankan(e.target, () => muat(R?.periode?.id));

// hasil terbaru per PU
function terbaru() {
  const m = new Map();
  R.hasil.slice().sort((a, b) => String(a.selesai).localeCompare(String(b.selesai))).forEach(h => m.set(h.pu, h));
  return [...m.values()].sort((a, b) => a.pu.localeCompare(b.pu, 'id', { numeric: true }));
}
function statistik(jenis, hasil) {
  const s = PU[jenis], luas = R.periode.luas[jenis], d = hasil.filter(h => h.jenis === jenis && h.status !== 'Periksa ulang');
  const jml = k => d.reduce((t, h) => t + Number(h[k]), 0);
  const n = d.length, luasPU = s.lebar * s.panjang / 10000;
  const x = d.map(h => Number(h.sehat) + Number(h.merana) + Number(h.tambahan));
  const rata = n ? x.reduce((a, b) => a + b, 0) / n : 0;
  const sd = n > 1 ? Math.sqrt(x.reduce((a, b) => a + (b - rata) ** 2, 0) / (n - 1)) : 0;
  const N = luas / luasPU, lubang = jml('lubang');
  return { jenis, luas, n, target: R.periode.titik.filter(t => t.jenis === jenis).length, standar: luas * s.perHa,
    persen: lubang ? (jml('sehat') + jml('merana')) / lubang * 100 : null, populasi: n ? rata / luasPU * luas : null,
    galat: n > 1 && rata ? 2 * (sd / rata) / Math.sqrt(n) * Math.sqrt(Math.max(0, 1 - n / N)) * 100 : null,
    kondisi: ['sehat', 'merana', 'mati', 'kosong'].map(k => lubang ? jml(k) / lubang * 100 : 0) };
}
const waktu = s => s ? new Date(s).toLocaleString('id-ID', { dateStyle: 'short', timeStyle: 'short' }) : '';
function gambar_rekap() {
  const k = el('rekap');
  if (!R.periode) { k.innerHTML = '<div class="kartu">Belum ada periode. Unggah KMZ di bawah.</div>'; return; }
  const P = R.periode, hasil = terbaru(), st = Object.keys(PU).map(j => statistik(j, hasil)).filter(s => s.target);
  const sah = hasil.filter(h => h.status !== 'Periksa ulang'), selesai = new Set(sah.map(h => h.pu));
  const kartu = (a, b, c) => `<div class="kartu"><div class="kecil">${a}</div><div class="besar">${b}</div><div class="kecil">${c}</div></div>`;
  const nil = (v, d = 0, a = '') => v === null ? '-' : angka(v, d) + a;
  k.innerHTML = `<div style="display:flex;flex-direction:column;gap:10px">
  <div class="kartu baris"><div><b>Periode: ${esc(P.nama)}</b><div class="kecil">${P.aktif ? 'Aktif' : 'Ditutup'}</div></div><button class="tanpa-cetak ${P.aktif ? '' : 'ungu'}" id="status">${P.aktif ? 'Tutup periode' : 'Aktifkan kembali'}</button></div>
  <div class="kisi tanpa-cetak">${kartu('PU selesai', `${selesai.size} / ${P.titik.length}`, '')}${kartu('Menunggu verifikasi', hasil.filter(h => h.status === 'Menunggu').length + ' PU', 'Diperiksa petugas kantor')}${kartu('Perlu dicek', hasil.filter(h => h.perluCek && h.status === 'Menunggu').length + ' PU', 'GPS > 30 m atau lubang berbeda')}</div>
  <div class="kartu gulir"><table><tr><th>Jenis</th><th>Luas (ha)</th><th>PU</th><th>Persen hidup</th><th>Populasi standar</th><th>Perkiraan hidup</th><th>Capaian</th><th>Margin error ±</th><th>Sehat / Merana / Mati / Kosong</th></tr>
  ${st.map(s => `<tr><td>${s.jenis}</td><td>${angka(s.luas, 2)}</td><td>${s.n} / ${s.target}</td><td>${nil(s.persen, 1, '%')}</td><td>${angka(s.standar)}</td><td><b>${nil(s.populasi)}</b></td><td>${s.populasi === null ? '-' : angka(s.populasi / s.standar * 100, 1) + '%'}</td><td>${nil(s.galat, 1, '%')}</td><td>${s.n ? s.kondisi.map(v => angka(v, 1) + '%').join(' / ') : '-'}</td></tr>`).join('')}</table>
  <div class="kecil">Perkiraan hidup = rata-rata (sehat + merana + tambahan) per PU ÷ luas PU × luas areal. Margin error pada tingkat keyakinan ±95%.</div></div>
  <div class="kisi tanpa-cetak">${st.map(s => `<div class="kartu"><b>Peta ${s.jenis}</b>${gambar_peta({ poligon: P.poligon.filter(p => p.jenis === s.jenis), titik: P.titik.filter(t => t.jenis === s.jenis), selesai, lebar: 480, tinggi: 360 })}<div class="kecil">Titik terisi = sudah diperiksa</div></div>`).join('')}</div>
  <div class="kartu gulir"><div class="baris"><b>Hasil per PU</b><span class="tanpa-cetak"><button id="csv">Unduh CSV</button> <button class="utama" id="cetak">Cetak laporan</button></span></div>
  <table><tr><th>PU</th><th>Waktu</th><th>Petugas</th><th>Sehat</th><th>Merana</th><th>Mati</th><th>Kosong</th><th>Tambahan</th><th>Lubang</th><th>Perlu dicek</th><th>Keterangan</th><th>Status</th><th class="tanpa-cetak">Aksi</th></tr>
  ${hasil.map(h => `<tr><td>${esc(h.pu)}</td><td>${waktu(h.selesai)}</td><td>${esc(h.petugas)}</td><td>${esc(h.sehat)}</td><td>${esc(h.merana)}</td><td>${esc(h.mati)}</td><td>${esc(h.kosong)}</td><td>${esc(h.tambahan)}</td><td>${esc(h.lubang)}</td><td>${esc(h.perluCek)}</td><td>${esc(h.keterangan)}</td><td>${esc(h.status)}${h.verifikator ? '<br>' + esc(h.verifikator) : ''}</td>
  <td class="tanpa-cetak"><button data-foto="${esc(h.id)}">Foto (${R.foto.filter(f => f.idHasil === h.id).length})</button> <button class="ungu" data-ok="${esc(h.id)}">Verifikasi</button> <button data-ulang="${esc(h.id)}">Periksa ulang</button></td></tr>`).join('') || '<tr><td colspan="13">Belum ada hasil</td></tr>'}</table></div>
  <div class="cetak"><div class="baris" style="margin-top:24px;align-items:flex-start;padding:0 60px"><div>Petugas Lapangan<br><br><br><br>(……………………………)</div><div>Jember, ${new Date().toLocaleDateString('id-ID', { dateStyle: 'long' })}<br>Verifikator, Petugas Kantor<br><br><br><br>(${esc(el('verifikator').value) || '……………………………'})</div></div></div></div>`;
  el('status').onclick = e => jalankan(e.target, async () => { if (!confirm(P.aktif ? 'Tutup periode ini?' : 'Aktifkan periode ini? Periode lain ditutup.')) return; await server('status_periode', { id: P.id, aktif: !P.aktif }); await muat(P.id); });
  el('cetak').onclick = () => print();
  el('csv').onclick = () => unduh_csv(hasil);
  k.querySelectorAll('[data-ok],[data-ulang]').forEach(b => b.onclick = () => jalankan(b, async () => {
    const nama = el('verifikator').value.trim(); if (!nama) throw new Error('Isi nama verifikator di atas');
    if (b.dataset.ulang && !confirm('Tandai PU ini untuk diperiksa ulang di lapangan?')) return;
    await server('verifikasi', { id: b.dataset.ok || b.dataset.ulang, verifikator: nama, status: b.dataset.ulang ? 'Periksa ulang' : 'Terverifikasi' });
    await muat(P.id);
  }));
  k.querySelectorAll('[data-foto]').forEach(b => b.onclick = () => buka_galeri(b.dataset.foto));
}
async function buka_galeri(id) {
  const h = R.hasil.find(x => x.id === id);
  el('judulGaleri').textContent = 'Foto PU ' + h.pu; el('isiGaleri').innerHTML = ''; el('galeri').showModal();
  for (const f of R.foto.filter(x => x.idHasil === id)) {
    const d = document.createElement('div');
    d.innerHTML = `<b>${esc(f.tipe)} ${esc(f.urutan)}</b> <span class="kecil">selisih ${f.selisih === '' ? '-' : esc(f.selisih) + ' m'}</span><div>Memuat…</div>`;
    el('isiGaleri').appendChild(d);
    try { d.lastChild.innerHTML = `<img src="${await server('ambil_foto', { id: f.id })}" alt="Foto ${esc(f.tipe)}">`; } catch (e) { d.lastChild.textContent = e.message; }
  }
}
el('tutup').onclick = () => el('galeri').close();
function unduh_csv(hasil) {
  const k = ['pu', 'jenis', 'selesai', 'petugas', 'sehat', 'merana', 'mati', 'kosong', 'tambahan', 'lubang', 'selisihMaks', 'perluCek', 'keterangan', 'status', 'verifikator'];
  const sel = v => '"' + String(v ?? '').replace(/^[=+@-]/, "'$&").replace(/"/g, '""') + '"';
  unduh('hasil-sampling.csv', '﻿' + [k.join(';'), ...hasil.map(h => k.map(x => sel(h[x])).join(';'))].join('\r\n'), 'text/csv');
}
function unduh(nama, isi, tipe) { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([isi], { type: tipe })); a.download = nama; a.click(); }

/* ---------- menyiapkan periode ---------- */
el('kmz').onchange = e => jalankan(null, async () => {
  const f = e.target.files[0]; if (!f) return;
  const poligon = baca_poligon_kml(await buka_kmz(f));
  if (!poligon.length) throw new Error('Tidak ada poligon di file ini');
  B = { poligon, titik: [], luas: {}, azimut: { Jabon: 0, Lamtoro: 0 } }; hitung_luas(); gambar_susun();
});
el('salin').onclick = () => {
  if (!R?.periode) return pesan('Muat data periode dulu');
  const P = R.periode;
  B = { poligon: P.poligon, titik: P.titik.map(t => ({ ...t })), luas: { ...P.luas }, azimut: {} };
  Object.keys(PU).forEach(j => B.azimut[j] = P.titik.find(t => t.jenis === j)?.azimut || 0); gambar_susun();
};
function hitung_luas() { Object.keys(PU).forEach(j => B.luas[j] = +luas_hektar(B.poligon.filter(p => p.jenis === j)).toFixed(2)); }
function gambar_susun() {
  const s = el('susun');
  s.innerHTML = `<div style="display:flex;flex-direction:column;gap:10px;margin-top:10px">
  <div class="gulir"><table><tr><th>Poligon</th><th>Luas (ha)</th><th>Jenis</th></tr>${B.poligon.map((p, i) => `<tr><td>${esc(p.nama)}</td><td>${angka(luas_hektar([p]), 2)}</td><td><select data-poli="${i}"><option value="">Abaikan</option>${Object.keys(PU).map(j => `<option ${p.jenis === j ? 'selected' : ''}>${j}</option>`).join('')}</select></td></tr>`).join('')}</table></div>
  <div class="kisi">${Object.keys(PU).map(j => `<div class="kartu"><b>${j}</b><label>Luas areal untuk perhitungan (ha)<input type="number" step="0.01" min="0" data-luas="${j}" value="${B.luas[j]}"></label><label>Arah baris tanam, derajat kompas (0 = utara, 90 = timur)<input type="number" min="0" max="359" data-arah="${j}" value="${B.azimut[j]}"></label></div>`).join('')}</div>
  <button class="ungu" id="buat">Buat / acak ulang titik PU</button>
  ${B.titik.length ? `<div class="kisi">${Object.keys(PU).filter(j => B.titik.some(t => t.jenis === j)).map(j => `<div><b>${j}: ${B.titik.filter(t => t.jenis === j).length} PU</b> <span class="kecil">(acuan 1 PU/ha: ±${Math.round(B.luas[j])})</span>${gambar_peta({ poligon: B.poligon.filter(p => p.jenis === j), titik: B.titik.filter(t => t.jenis === j), lebar: 480, tinggi: 360 })}</div>`).join('')}</div>
  <div class="gulir"><table><tr><th>PU</th><th>Latitude</th><th>Longitude</th><th>Catatan</th><th>Aksi</th></tr>${B.titik.map((t, i) => `<tr><td>${t.pu}</td><td>${t.lat}</td><td>${t.lon}</td><td>${esc(t.catatan)}</td><td><button data-buang="${i}">Hapus</button></td></tr>`).join('')}</table></div>
  <div class="kisi"><button id="ekspor">Unduh titik (KML)</button><label>Nama periode<input id="nama" placeholder="Pasca Investasi 2026"></label><button class="utama" id="terbit">Terbitkan ke HP petugas</button></div>` : ''}</div>`;
  s.querySelectorAll('[data-poli]').forEach(x => x.onchange = () => { B.poligon[x.dataset.poli].jenis = x.value; B.titik = []; hitung_luas(); gambar_susun(); });
  s.querySelectorAll('[data-luas]').forEach(x => x.onchange = () => { B.luas[x.dataset.luas] = Number(x.value) || 0; gambar_susun(); });
  s.querySelectorAll('[data-arah]').forEach(x => x.onchange = () => { B.azimut[x.dataset.arah] = ((Number(x.value) || 0) % 360 + 360) % 360; B.titik = []; gambar_susun(); });
  el('buat').onclick = () => { B.titik = Object.keys(PU).flatMap(j => buat_titik_sampel(B.poligon, j, B.azimut[j])); gambar_susun(); if (!B.titik.length) pesan('Pilih jenis pada poligon dulu'); };
  s.querySelectorAll('[data-buang]').forEach(x => x.onclick = () => { B.titik.splice(x.dataset.buang, 1); gambar_susun(); });
  if (el('ekspor')) el('ekspor').onclick = () => unduh('titik-pu.kml', '<?xml version="1.0" encoding="UTF-8"?><kml xmlns="http://www.opengis.net/kml/2.2"><Document>' + B.titik.map(t => `<Placemark><name>${t.pu}</name><description>${esc(t.jenis + ' ' + t.catatan)}</description><Point><coordinates>${t.lon},${t.lat},0</coordinates></Point></Placemark>`).join('') + '</Document></kml>', 'application/vnd.google-earth.kml+xml');
  if (el('terbit')) el('terbit').onclick = e => jalankan(e.target, async () => {
    const nama = el('nama').value.trim(); if (!nama) throw new Error('Isi nama periode');
    const kurang = Object.keys(PU).find(j => B.titik.some(t => t.jenis === j) && !(B.luas[j] > 0));
    if (kurang) throw new Error('Isi luas ' + kurang);
    if (!confirm(`Terbitkan ${B.titik.length} titik PU? Periode lain akan ditutup.`)) return;
    const r = await server('terbitkan', { nama, titik: B.titik, luas: B.luas, poligon: B.poligon.filter(p => p.jenis) });
    B.titik = []; el('susun').innerHTML = ''; await muat(r.id); pesan('Periode terbit. Minta petugas menekan Sinkronkan.');
  });
}
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js');
