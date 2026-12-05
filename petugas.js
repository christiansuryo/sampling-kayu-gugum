/* Aplikasi petugas lapangan */
const KONDISI = [['sehat', 'Sehat', '#1D4ED8'], ['merana', 'Merana', '#B45309'], ['mati', 'Mati', '#B91C1C'], ['kosong', 'Kosong', '#4B5563']];
const NAMA_TIPE = { awal: 'AWAL HITUNG', akhir: 'AKHIR HITUNG', sehat: 'SEHAT', merana: 'MERANA', mati: 'MATI', kosong: 'KOSONG' };
const S = { akun: null, data: null, kirim: [], draf: null, layar: 'masuk', jenis: 'Jabon', tujuan: '', dekat: false, pos: null, tipeFoto: '', sinkron: false, galat: '' };

/* ---------- penyimpanan di HP ---------- */
const dbSiap = new Promise((ya, gagal) => {
  const r = indexedDB.open('sampling-kayu', 1);
  r.onupgradeneeded = () => r.result.createObjectStore('kv');
  r.onsuccess = () => ya(r.result); r.onerror = () => gagal(r.error);
});
async function db(mode, aksi) {
  const d = await dbSiap;
  return new Promise((ya, gagal) => {
    const tx = d.transaction('kv', mode), r = aksi(tx.objectStore('kv'));
    tx.oncomplete = () => ya(r.result); tx.onerror = tx.onabort = () => gagal(tx.error);
  });
}
const baca = k => db('readonly', s => s.get(k));
const tulis = (k, v) => db('readwrite', s => s.put(v, k));
const hapus = k => db('readwrite', s => s.delete(k));
const kunci_awalan = a => db('readonly', s => s.getAllKeys(IDBKeyRange.bound(a, a + '￿')));
const id_baru = () => Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 10);

let antreanSimpan = Promise.resolve();
function simpan_draf() {
  const d = S.draf; if (!d) return;
  antreanSimpan = antreanSimpan.then(() => tulis('draf:' + d.periode + ':' + d.pu, d))
    .catch(() => pesan('Gagal menyimpan di HP. Cek ruang penyimpanan.'));
  return antreanSimpan;
}
let tPesan;
function pesan(t) { el('pesan').textContent = t; el('pesan').hidden = false; clearTimeout(tPesan); tPesan = setTimeout(() => el('pesan').hidden = true, 3500); }

/* ---------- data ---------- */
async function muat_antrean() { S.kirim = await Promise.all((await kunci_awalan('kirim:')).map(baca)); }
async function ambil_data() {
  const isi = await panggil_server('data', S.akun.kode);
  S.data = isi; await tulis('data', isi);
}
async function sinkronkan(manual) {
  if (S.sinkron || !S.akun) return;
  if (!navigator.onLine) { if (manual) pesan('Belum ada sinyal'); return; }
  S.sinkron = true; S.galat = ''; segarkan();
  try {
    await muat_antrean();
    for (const k of S.kirim.slice()) {
      for (const f of k.foto) {
        if (f.terkirim) continue;
        await panggil_server('foto', S.akun.kode, { foto: f });
        f.terkirim = true; f.data = ''; // foto sudah ada di server
        await tulis('kirim:' + k.hasil.id, k);
      }
      await panggil_server('hasil', S.akun.kode, { hasil: k.hasil, idFoto: k.foto.map(f => f.id) });
      if (S.data?.periode?.id === k.hasil.periode && !S.data.selesai.includes(k.hasil.pu)) { S.data.selesai.push(k.hasil.pu); await tulis('data', S.data); }
      await hapus('kirim:' + k.hasil.id);
    }
    await ambil_data();
    if (manual) pesan('Data sudah terkirim dan diperbarui');
  } catch (e) {
    S.galat = e.name === 'TypeError' || e.name === 'AbortError' ? 'Sinyal lemah, data tetap tersimpan di HP' : e.message;
    if (manual) pesan(S.galat);
  } finally { await muat_antrean(); S.sinkron = false; segarkan(); }
}
const titik_jenis = () => S.data.periode.titik.filter(t => t.jenis === S.jenis);
function selesai_set() {
  const s = new Set(S.data.selesai || []);
  S.kirim.filter(k => k.hasil.periode === S.data.periode.id).forEach(k => s.add(k.hasil.pu));
  return s;
}
const titik_aktif = () => S.data.periode.titik.find(t => t.pu === S.tujuan);

/* ---------- tampilan ---------- */
function buka(layar) { S.layar = layar; window.scrollTo(0, 0); gambar(); }
function segarkan() { if (S.layar === 'beranda') gambar(); }
function gambar() {
  const m = el('isi');
  el('subjudul').textContent = S.draf && S.layar !== 'beranda' ? `PU ${S.draf.pu} · ${S.draf.jenis}` : S.data?.periode ? 'Periode: ' + S.data.periode.nama : 'Kebun Gunung Gumitir';
  ({ masuk: layar_masuk, beranda: layar_beranda, titik: layar_titik, hitung: layar_hitung, akhir: layar_akhir })[S.layar](m);
}
function layar_masuk(m) {
  m.innerHTML = `<div class="kartu"><b>Masuk (cukup sekali, perlu sinyal)</b></div>
  <label>Nama petugas<input id="nama" value="${esc(S.akun?.nama)}"></label>
  <label>Kode akses petugas<input id="kode" type="password" value="${esc(S.akun?.kode)}"></label>
  <button class="utama" id="masuk">Simpan dan ambil data</button>`;
  el('masuk').onclick = async () => {
    const nama = el('nama').value.trim(), kode = el('kode').value.trim();
    if (!nama || !kode) return pesan('Isi nama dan kode');
    el('masuk').disabled = true;
    try { S.akun = { nama, kode }; await ambil_data(); await tulis('akun', S.akun); buka('beranda'); sinkronkan(); }
    catch (e) { S.akun = null; pesan(e.message); el('masuk').disabled = false; }
  };
}
function layar_beranda(m) {
  const antre = S.kirim.length;
  const status = `<div class="${antre || S.galat ? 'awas' : 'info'} baris"><span><b>${navigator.onLine ? 'Online' : 'Offline'}</b> · ${antre ? antre + ' PU menunggu kirim' : 'tidak ada antrean'}${S.galat ? '<br>' + esc(S.galat) : ''}</span><button id="kirim" ${S.sinkron ? 'disabled' : ''}>${S.sinkron ? 'Mengirim…' : 'Sinkronkan'}</button></div>`;
  const akun = `<button id="ganti">Petugas: ${esc(S.akun.nama)} · ganti</button>`;
  if (!S.data?.periode) {
    m.innerHTML = status + `<div class="kartu"><b>Tidak ada periode aktif.</b><br>Tunggu petugas kantor mengaktifkan, lalu tekan Sinkronkan.</div>` + akun;
  } else {
    const selesai = selesai_set(), daftar = titik_jenis();
    const belum = daftar.filter(t => !selesai.has(t.pu));
    let t = daftar.find(x => x.pu === S.tujuan);
    if (!t || (!S.manual && selesai.has(t.pu))) {
      t = S.pos ? belum.slice().sort((a, b) => jarak_meter(S.pos, a) - jarak_meter(S.pos, b))[0] : belum[0];
      S.tujuan = t?.pu || ''; S.manual = false;
    }
    const poli = S.data.periode.poligon.filter(p => p.jenis === S.jenis);
    m.innerHTML = status + `<div class="dua">${Object.keys(PU).map(j => {
      const d = S.data.periode.titik.filter(x => x.jenis === j);
      return `<button data-jenis="${j}" class="${j === S.jenis ? 'ungu' : ''}">${j} · ${d.filter(x => selesai.has(x.pu)).length}/${d.length}</button>`;
    }).join('')}</div>
    ${poli.length ? gambar_peta({ poligon: poli, titik: daftar, selesai, tujuan: S.tujuan, posisi: S.pos, dekat: S.dekat }) : '<div class="kartu">Belum ada peta untuk jenis ini.</div>'}
    <div class="baris"><span class="kecil">● Selesai ○ Belum · Jingga: tujuan · Biru muda: Anda</span><button id="zoom">${S.dekat ? 'Seluruh areal' : 'Perbesar sekitar saya'}</button></div>
    ${t ? `<div class="kartu baris"><div><span class="besar">PU ${esc(t.pu)}</span><div class="kecil">${selesai.has(t.pu) ? 'Sudah diperiksa' : 'Belum diperiksa'} · ketuk titik lain untuk ganti</div></div><div style="text-align:right">${S.pos ? `<span class="besar">${angka(jarak_meter(S.pos, t))} m</span><div class="kecil">arah ${arah_mata_angin(S.pos, t)}</div>` : '<div class="kecil">Menunggu GPS…</div>'}</div></div>
    ${kartu_arah(S.pos, t)}
    <button class="utama" id="menuju">Menuju PU ${esc(t.pu)}</button>` : '<div class="info">Semua PU jenis ini sudah diperiksa.</div>'}` + akun;
    m.querySelectorAll('[data-jenis]').forEach(b => b.onclick = () => { S.jenis = b.dataset.jenis; S.tujuan = ''; S.manual = false; gambar(); });
    m.querySelectorAll('[data-pu]').forEach(g => g.onclick = () => { S.tujuan = g.dataset.pu; S.manual = true; gambar(); });
    el('zoom').onclick = () => { if (!S.pos) return pesan('Menunggu GPS'); S.dekat = !S.dekat; gambar(); };
    if (t) el('menuju').onclick = () => mulai_pu(t);
    perbarui_arah();
  }
  el('kirim').onclick = () => sinkronkan(true);
  el('ganti').onclick = () => buka('masuk');
}
async function mulai_pu(t) {
  if (selesai_set().has(t.pu) && !confirm('PU ini sudah diperiksa. Periksa lagi?')) return;
  const periode = S.data.periode.id;
  S.draf = await baca('draf:' + periode + ':' + t.pu) || { id: id_baru(), periode, pu: t.pu, jenis: t.jenis, titik: t, jumlah: { sehat: 0, merana: 0, mati: 0, kosong: 0, tambahan: 0 }, foto: [], keterangan: '', mulai: '', gpsManual: false };
  await tulis('aktif', 'draf:' + periode + ':' + t.pu);
  buka(S.draf.foto.some(f => f.tipe === 'awal') ? 'hitung' : 'titik');
}
async function ke_beranda() { await simpan_draf(); await hapus('aktif'); S.draf = null; buka('beranda'); }

function layar_titik(m) {
  const d = S.draf, t = d.titik, s = PU[d.jenis];
  const jarak = S.pos ? jarak_meter(S.pos, t) : null, boleh = jarak !== null && jarak <= 10;
  const ketik = document.activeElement?.id === 'alasan';
  if (ketik) { el('jarak').textContent = jarak === null ? '-' : angka(jarak) + ' m'; return; }
  m.innerHTML = `<b>Datangi titik awal, pasang tali, lalu foto</b>
  ${gambar_peta({ poligon: S.data.periode.poligon.filter(p => p.jenis === d.jenis), titik: [t], tujuan: t.pu, posisi: S.pos, dekat: !!S.pos, tinggi: 250 })}
  ${kartu_arah(S.pos, t)}
  <div class="kartu baris"><div><div class="kecil">Jarak ke titik</div><span class="besar" id="jarak">${jarak === null ? '-' : angka(jarak) + ' m'}</span></div><div><div class="kecil">Akurasi GPS</div><span class="besar">${S.pos ? '±' + angka(S.pos.akurasi) + ' m' : '-'}</span></div></div>
  <div class="kartu">1. Pancang tongkat 1 di titik awal (½ jarak tanam di luar lubang pertama)<br>2. Sisi <b>${s.lebar} m</b> searah baris, arah kompas <b>${angka(t.azimut)}°</b><br>3. Sisi <b>${s.panjang} m</b> ke arah <b>${angka((t.azimut + 90) % 360)}°</b><br>4. Cek diagonal <b>${s.diagonal} m</b> (jarak datar)<br>Isi petak ±<b>${s.lubang} lubang</b> (${s.jarak})</div>
  <button class="utama" id="awal" ${boleh || d.gpsManual ? '' : 'disabled'}>Tali terpasang, ambil foto awal</button>
  ${boleh || d.gpsManual ? '' : '<div class="kecil">Aktif jika jarak ≤ 10 m</div><button id="manual">GPS bermasalah? Lanjut dengan alasan</button>'}
  ${d.gpsManual ? `<label>Alasan GPS bermasalah (wajib)<input id="alasan" value="${esc(d.alasan)}"></label>` : ''}
  <button id="balik">Kembali ke peta</button>`;
  el('awal').onclick = () => { if (d.gpsManual && !d.alasan?.trim()) return pesan('Isi alasan dulu'); ambil_foto('awal'); };
  if (el('manual')) el('manual').onclick = () => { d.gpsManual = true; simpan_draf(); gambar(); };
  if (el('alasan')) el('alasan').oninput = e => { d.alasan = e.target.value; simpan_draf(); };
  el('balik').onclick = ke_beranda;
  perbarui_arah();
}
const foto_tipe = t => S.draf.foto.filter(f => f.tipe === t);
const total_lubang = () => KONDISI.reduce((n, [k]) => n + S.draf.jumlah[k], 0);
const mini = t => `<div class="mini">${foto_tipe(t).map(f => `<button data-hapus="${f.id}" aria-label="Hapus foto"><img src="${f.data}" alt="Foto ${NAMA_TIPE[t]}"></button>`).join('')}</div>`;
function pasang_foto(m) {
  m.querySelectorAll('[data-foto]').forEach(b => b.onclick = () => ambil_foto(b.dataset.foto));
  m.querySelectorAll('[data-hapus]').forEach(b => b.onclick = () => {
    if (!confirm('Hapus foto ini?')) return;
    S.draf.foto = S.draf.foto.filter(f => f.id !== b.dataset.hapus); simpan_draf(); gambar();
  });
}
function layar_hitung(m) {
  const j = S.draf.jumlah, n = total_lubang(), target = PU[S.draf.jenis].lubang;
  m.innerHTML = `<div class="info baris"><b class="besar">${n} / ${target} lubang</b><span>${n <= target ? 'Sisa ' + (target - n) : 'Lebih ' + (n - target)}</span></div>
  <div class="dua">${KONDISI.map(([k, nama, w]) => `<div class="hitung" style="--w:${w}"><div class="baris"><b>${nama}</b><output>${j[k]}</output></div>
    <button class="plus" data-plus="${k}" aria-label="Tambah ${nama}">+</button><button class="minus" data-minus="${k}" aria-label="Kurangi ${nama}">−</button>
    <button class="kam" data-foto="${k}" ${j[k] ? '' : 'disabled'}>📷 Foto ${foto_tipe(k).length}/5</button>${mini(k)}</div>`).join('')}</div>
  <div class="kartu baris"><b style="flex:1">Tanaman tambahan</b><button data-minus="tambahan" aria-label="Kurangi tambahan">−</button><output class="besar">${j.tambahan}</output><button class="ungu" data-plus="tambahan" aria-label="Tambah tambahan">+</button></div>
  <button class="utama" id="lanjut" ${n ? '' : 'disabled'}>Selesai hitung, lanjut foto akhir</button><button id="balik">Simpan sementara, ke peta</button>`;
  m.querySelectorAll('[data-plus]').forEach(b => b.onclick = () => {
    const k = b.dataset.plus; j[k]++; navigator.vibrate?.(30); simpan_draf();
    const perlu = k !== 'tambahan' && j[k] === 1 && !foto_tipe(k).length;
    gambar(); if (perlu) ambil_foto(k);
  });
  m.querySelectorAll('[data-minus]').forEach(b => b.onclick = () => { const k = b.dataset.minus; if (j[k]) j[k]--; simpan_draf(); gambar(); });
  pasang_foto(m);
  el('lanjut').onclick = () => buka('akhir');
  el('balik').onclick = ke_beranda;
}
function kekurangan() {
  const d = S.draf, k = [];
  if (!foto_tipe('awal').length) k.push('foto awal');
  KONDISI.forEach(([c, n]) => { if (d.jumlah[c] && !foto_tipe(c).length) k.push('foto ' + n.toLowerCase()); });
  if (!foto_tipe('akhir').length) k.push('foto akhir');
  if (total_lubang() !== PU[d.jenis].lubang && !d.keterangan.trim()) k.push('keterangan');
  return k;
}
function layar_akhir(m) {
  const d = S.draf, n = total_lubang(), beda = n !== PU[d.jenis].lubang, k = kekurangan();
  m.innerHTML = `<div class="${beda ? 'awas' : 'info'}"><b>Total ${n} / ${PU[d.jenis].lubang} lubang</b> · Hidup ${d.jumlah.sehat + d.jumlah.merana} · Tambahan ${d.jumlah.tambahan}</div>
  <b>Ambil foto di lubang terakhir</b><button class="utama" data-foto="akhir">📷 Foto akhir (${foto_tipe('akhir').length}/1)</button>${mini('akhir')}
  <div class="kartu">Foto awal ${mini('awal')}<button data-foto="awal">Ulang / tambah foto awal</button></div>
  ${KONDISI.map(([c, nm]) => `<div class="kartu"><div class="baris"><b>${nm}: ${d.jumlah[c]}</b>${d.jumlah[c] ? `<button data-foto="${c}">📷 ${foto_tipe(c).length}/5</button>` : '<span class="kecil">tanpa foto</span>'}</div>${d.jumlah[c] ? mini(c) : ''}</div>`).join('')}
  <label>Keterangan ${beda ? '(wajib karena jumlah lubang berbeda)' : '(boleh kosong)'}<textarea id="ket">${esc(d.keterangan)}</textarea></label>
  <button class="utama" id="simpan"></button><button id="balik">Kembali menghitung</button>`;
  const atur = () => { const k = kekurangan(); el('simpan').disabled = !!k.length; el('simpan').textContent = k.length ? 'Belum lengkap: ' + k.join(', ') : 'Simpan PU'; };
  atur();
  el('ket').oninput = e => { d.keterangan = e.target.value; simpan_draf(); atur(); };
  pasang_foto(m);
  el('simpan').onclick = simpan_pu;
  el('balik').onclick = () => buka('hitung');
}
async function simpan_pu() {
  const d = S.draf; if (!d || kekurangan().length) return;
  el('simpan').disabled = true;
  // foto kondisi yang jumlahnya kembali 0 tidak ikut dikirim
  const foto = d.foto.filter(f => f.tipe === 'awal' || f.tipe === 'akhir' || d.jumlah[f.tipe]);
  const maks = Math.max(0, ...foto.map(f => f.selisih === '' ? 0 : f.selisih));
  const lubang = total_lubang();
  const alasan = [];
  if (maks > 30) alasan.push('GPS > 30 m');
  if (lubang !== PU[d.jenis].lubang) alasan.push('Jumlah lubang ' + lubang);
  if (d.gpsManual) alasan.push('GPS manual');
  const hasil = { id: d.id, periode: d.periode, pu: d.pu, jenis: d.jenis, petugas: S.akun.nama, mulai: d.mulai, selesai: new Date().toISOString(),
    ...d.jumlah, lubang, selisihMaks: maks, perluCek: alasan.join('; '),
    keterangan: [d.gpsManual ? 'GPS: ' + d.alasan : '', d.keterangan.trim()].filter(Boolean).join(' | ') };
  try {
    await antreanSimpan;
    await tulis('kirim:' + d.id, { hasil, foto });
  } catch (e) { el('simpan').disabled = false; return pesan('Gagal menyimpan. Cek ruang penyimpanan HP.'); }
  await hapus('draf:' + d.periode + ':' + d.pu); await hapus('aktif');
  S.draf = null; S.tujuan = ''; S.manual = false;
  await muat_antrean(); buka('beranda'); pesan('PU ' + hasil.pu + ' tersimpan di HP'); sinkronkan();
}

/* ---------- foto ---------- */
function ambil_foto(tipe) {
  const maks = tipe === 'awal' || tipe === 'akhir' ? 1 : 5;
  if (maks > 1 && foto_tipe(tipe).length >= maks) return pesan(`Sampel foto ${tipe} sudah cukup (5/5)`);
  S.tipeFoto = tipe; tulis('tipeFoto', tipe);
  el('kamera').value = ''; el('kamera').click();
}
el('kamera').onchange = async e => {
  const file = e.target.files[0], d = S.draf, tipe = S.tipeFoto || await baca('tipeFoto');
  if (!file || !d || !tipe) return;
  try {
    const url = URL.createObjectURL(file), img = new Image();
    img.src = url; await img.decode();
    const k = Math.min(1, 1024 / Math.max(img.naturalWidth, img.naturalHeight));
    const c = document.createElement('canvas'); c.width = Math.round(img.naturalWidth * k); c.height = Math.round(img.naturalHeight * k);
    const g = c.getContext('2d'); g.drawImage(img, 0, 0, c.width, c.height); URL.revokeObjectURL(url);
    const pos = S.pos && Date.now() - S.pos.saat < 60000 ? S.pos : null;
    const selisih = !pos ? '' : Math.round(tipe === 'awal' ? jarak_meter(d.titik, pos) : selisih_dari_petak(d.titik, pos));
    const waktu = new Date(), sama = foto_tipe(tipe).length, maks = tipe === 'awal' || tipe === 'akhir' ? 1 : 5;
    const urutan = maks === 1 ? 1 : sama + 1;
    const baris = [`${d.jenis} · PU ${d.pu} · ${NAMA_TIPE[tipe]}${maks > 1 ? ` (foto ${urutan}/5)` : ''}`, 'Kebun Gunung Gumitir',
      pos ? `${pos.lat.toFixed(6)}, ${pos.lon.toFixed(6)} · akurasi ±${Math.round(pos.akurasi)} m` : 'Koordinat tidak tersedia',
      pos ? (tipe === 'awal' ? `Selisih dari titik: ${selisih} m` : `Jarak di luar petak: ${selisih} m`) : 'Selisih: -',
      `${waktu.toLocaleString('id-ID')} · ${S.akun.nama}`];
    const huruf = Math.max(12, Math.round(c.width / 34)), tinggi = huruf * 1.35 * baris.length + huruf;
    g.fillStyle = 'rgba(23,20,43,.78)'; g.fillRect(0, c.height - tinggi, c.width, tinggi);
    g.fillStyle = '#fff'; g.font = `600 ${huruf}px sans-serif`;
    baris.forEach((t, i) => g.fillText(t, huruf * .7, c.height - tinggi + huruf * 1.45 + i * huruf * 1.35, c.width - huruf * 1.4));
    if (maks === 1) d.foto = d.foto.filter(f => f.tipe !== tipe);
    const idF = id_baru();
    d.foto.push({ id: idF, idHasil: d.id, tipe, urutan, nama: `${d.pu}_${tipe}_${urutan}_${idF}`, data: c.toDataURL('image/jpeg', .7),
      lat: pos?.lat ?? '', lon: pos?.lon ?? '', akurasi: pos ? Math.round(pos.akurasi) : '', selisih, waktu: waktu.toISOString() });
    if (tipe === 'awal' && !d.mulai) d.mulai = waktu.toISOString();
    await simpan_draf();
    if (tipe === 'awal' && S.layar === 'titik') buka('hitung'); else gambar();
  } catch (err) { pesan('Foto gagal diproses, ulangi'); }
};

/* ---------- mulai ---------- */
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
let terakhirGambar = 0;
navigator.geolocation?.watchPosition(p => {
  S.pos = { lat: p.coords.latitude, lon: p.coords.longitude, akurasi: p.coords.accuracy, saat: Date.now() };
  if (p.coords.speed > 1 && Number.isFinite(p.coords.heading)) ARAH.gps = { nilai: p.coords.heading, saat: Date.now() };
  if ((S.layar === 'beranda' || S.layar === 'titik') && Date.now() - terakhirGambar > 2000) { terakhirGambar = Date.now(); gambar(); }
}, () => pesan('GPS belum bisa dibaca. Aktifkan lokasi dan izinkan aksesnya.'), { enableHighAccuracy: true, maximumAge: 2000 });
addEventListener('online', () => sinkronkan()); addEventListener('offline', segarkan);
(async () => {
  S.akun = await baca('akun'); S.data = await baca('data'); await muat_antrean();
  const aktif = await baca('aktif');
  if (S.akun && aktif) { S.draf = await baca(aktif); if (S.draf) { S.jenis = S.draf.jenis; S.tujuan = S.draf.pu; } }
  buka(!S.akun ? 'masuk' : S.draf ? (S.draf.foto.some(f => f.tipe === 'awal') ? 'hitung' : 'titik') : 'beranda');
  navigator.storage?.persist?.();
  sinkronkan();
})();
