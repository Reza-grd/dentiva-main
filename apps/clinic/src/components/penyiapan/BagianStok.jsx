import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Check, ChevronDown, ChevronLeft, ChevronRight, Minus, Plus, RefreshCcw, X } from 'lucide-react';
import { SATUAN_PILIHAN } from '../../data/penyiapan/bahan';
import { bahanDipilih, bahanSenama, bahanTampil, galatBahanKetik, takaranKlinik, tulisAngka } from '../../utils/penyiapanKlinik';
import { gerakDikurangi } from '../../utils/gerak';
import { Catatan, IsianAngka, TandaBawaan } from './Isian';

export function LayarBahan({ jawaban, ubah, ada }) {
  const grup = bahanTampil(jawaban, ada);
  const [buka, setBuka] = useState(grup[0]?.id);
  const [nama, setNama] = useState('');
  const [satuan, setSatuan] = useState('buah');
  const [galat, setGalat] = useState('');
  const [kabar, setKabar] = useState('');
  const atur = (daftar, pakai) => ubah((j) => ({ bahan: { ...j.bahan, ...Object.fromEntries(daftar.map((x) => [x.kode, { ...j.bahan[x.kode], pakai }])) } }));
  const tambah = (e) => {
    e.preventDefault();
    const masalah = galatBahanKetik(nama, jawaban, ada);
    if (masalah) { setGalat(masalah); return; }
    const sama = bahanSenama(nama, jawaban.layanan);
    if (sama) { atur([sama], true); setBuka(sama.kelompok); setKabar(`${sama.nama} ada di daftar dan sudah saya centang.`); } else {
      const n = nama.trim();
      ubah((j) => ({ bahanLain: [...j.bahanLain, { kode: `LAIN-${String(j.bahanLain.reduce((m, x) => Math.max(m, Number(x.kode.slice(5)) || 0), 0) + 1).padStart(3, '0')}`, nama: n, satuan, stok: null, harga: null, minimal: null }] }));
      setKabar(`${n} ditambahkan.`);
    }
    setNama(''); setGalat('');
  };
  return (
    <>
      <div className="siap-rak">
        {grup.map((k) => {
          const bisa = k.bahan.filter((x) => !x.sudahAda);
          const pakai = bisa.filter((x) => x.pakai).length;
          const terbuka = buka === k.id;
          return (
            <section key={k.id} data-buka={terbuka || undefined}>
              <button type="button" className="siap-rak__kepala" aria-expanded={terbuka} onClick={() => setBuka(terbuka ? null : k.id)}>
                <span><b>{k.nama}</b><small>{k.ket}</small></span>
                <em data-kosong={!pakai || undefined}>{pakai} dipilih</em>
                <ChevronDown size={17} aria-hidden="true" />
              </button>
              {terbuka && (
                <div className="siap-rak__isi">
                  <div className="siap-keping">
                    {k.bahan.map((x) => (x.sudahAda
                      ? <span key={x.kode} className="siap-keping__ada"><Check size={13} aria-hidden="true" /> {x.nama} sudah ada</span>
                      : (
                        <label key={x.kode} data-dipilih={x.pakai || undefined}>
                          <input type="checkbox" checked={x.pakai} onChange={(e) => atur([x], e.target.checked)} />
                          <i aria-hidden="true">{x.pakai ? <Check size={13} strokeWidth={3} /> : <Plus size={13} />}</i>{x.nama}
                        </label>
                      )))}
                  </div>
                  {bisa.length > 0 && <button type="button" className="siap-tautan" onClick={() => atur(bisa, pakai < bisa.length)}>{pakai < bisa.length ? 'Pilih semua di kelompok ini' : 'Kosongkan kelompok ini'}</button>}
                </div>
              )}
            </section>
          );
        })}
      </div>
      <form className="siap-tambah" onSubmit={tambah}>
        <label htmlFor="siap-bahan-lain">Bahan Anda tidak ada di daftar?</label>
        <div>
          <input id="siap-bahan-lain" className="siap-teks" value={nama} maxLength={80} placeholder="Ketik nama bahannya" aria-invalid={galat ? true : undefined} onChange={(e) => { setNama(e.target.value); setGalat(''); setKabar(''); }} />
          <select className="siap-teks" value={satuan} onChange={(e) => setSatuan(e.target.value)} aria-label="Satuan bahan">{SATUAN_PILIHAN.map((s) => <option key={s}>{s}</option>)}</select>
          <button type="submit" className="siap-btn siap-btn--garis"><Plus size={16} aria-hidden="true" /> Tambah</button>
        </div>
        {galat && <p className="siap-kolom__galat" role="alert">{galat}</p>}
        <p className="siap-kolom__ket" aria-live="polite">{kabar}</p>
        {jawaban.bahanLain.length > 0 && (
          <div className="siap-keping">
            {jawaban.bahanLain.map((x) => (
              <span key={x.kode} className="siap-keping__sendiri">{x.nama}<button type="button" aria-label={`Hapus ${x.nama}`} onClick={() => ubah((j) => ({ bahanLain: j.bahanLain.filter((y) => y.kode !== x.kode) }))}><X size={13} /></button></span>
            ))}
          </div>
        )}
      </form>
    </>
  );
}

export function LayarJumlah({ jawaban, ubah, ada, kelompokAktif, setKelompok }) {
  const grup = bahanDipilih(jawaban, ada);
  const i = Math.max(0, grup.findIndex((g) => g.id === kelompokAktif));
  const g = grup[i];
  const tabRef = useRef(null);
  useEffect(() => { tabRef.current?.querySelector('[data-dipilih]')?.scrollIntoView?.({ inline: 'center', block: 'nearest', behavior: gerakDikurangi() ? 'auto' : 'smooth' }); }, [i]);
  if (!g) return <Catatan>Belum ada bahan yang dipilih. Kembali untuk memilih, atau lanjut dan isi gudang nanti.</Catatan>;
  const ganti = (x, isi) => ubah((j) => (x.kelompok === 'lain'
    ? { bahanLain: j.bahanLain.map((y) => (y.kode === x.kode ? { ...y, ...isi } : y)) }
    : { bahan: { ...j.bahan, [x.kode]: { ...j.bahan[x.kode], pakai: true, ...isi } } }));
  return (
    <>
      <div className="siap-tab" ref={tabRef} role="group" aria-label="Kelompok bahan">
        {grup.map((k) => {
          const terisi = k.bahan.filter((x) => (x.stok ?? null) !== null).length;
          return (
            <button key={k.id} type="button" aria-pressed={k.id === g.id} data-dipilih={k.id === g.id || undefined} onClick={() => setKelompok(k.id)}>
              {k.nama}<small>{terisi === k.bahan.length ? <Check size={12} aria-label="lengkap" /> : `${terisi}/${k.bahan.length}`}</small>
            </button>
          );
        })}
      </div>
      <ul className="siap-stok" key={g.id}>
        {g.bahan.map((x) => (
          <li key={x.kode}>
            <div className="siap-stok__nama">
              <b>{x.nama}</b>
              <span>
                Ingatkan bila tinggal
                <IsianAngka nilai={x.minimal} desimal label={`Batas minimal ${x.nama}`} placeholder="–" onUbah={(minimal) => ganti(x, { minimal })} />
                {x.satuan}{x.minimalBawaan && <TandaBawaan />}
              </span>
            </div>
            <IsianAngka nilai={x.stok} desimal akhiran={x.satuan} placeholder="Sisa" label={`Sisa ${x.nama} dalam ${x.satuan}`} onUbah={(stok) => ganti(x, { stok })} />
            <IsianAngka nilai={x.harga} awalan="Rp" akhiran={`/${x.satuan}`} placeholder="Harga beli" label={`Harga beli ${x.nama} per ${x.satuan}`} onUbah={(harga) => ganti(x, { harga })} />
          </li>
        ))}
      </ul>
      <Catatan>Belum sempat menghitung? Kosongkan saja. <b>Kosong berarti belum dihitung, bukan habis.</b> Tanpa harga beli, modal dan laba per tindakan belum bisa dihitung.</Catatan>
    </>
  );
}

const GERAK = [
  { id: 'masuk', tanda: '+', Ikon: Plus, judul: 'Bahan dibeli', hasil: 'Stok bertambah', menu: 'Gudang, Stok Masuk', ket: 'Catat jumlah dan harga belinya.', dari: 60, ke: 160, latar: '/admin/costing?tab=gudang&sub=masuk' },
  { id: 'pakai', tanda: '−', Ikon: Minus, judul: 'Dokter mencatat tindakan', hasil: 'Stok berkurang sendiri', menu: 'Otomatis', ket: 'Sesuai takaran tiap tindakan. Tidak perlu dicatat lagi.', dari: 160, ke: 158, latar: '/admin/costing?tab=gudang&sub=kartu' },
  { id: 'opname', tanda: '=', Ikon: RefreshCcw, judul: 'Jumlah di rak berbeda', hasil: 'Stok dibetulkan', menu: 'Gudang, Stok Opname', ket: 'Hitung di rak, lalu tulis jumlah yang benar.', dari: 158, ke: 150, latar: '/admin/costing?tab=gudang&sub=opname' },
];

export function LayarAlur({ bukaLatar }) {
  const [aktif, setAktif] = useState(0);
  const [jumlah, setJumlah] = useState(GERAK[0].dari);
  const g = GERAK[aktif];
  useEffect(() => {
    if (gerakDikurangi()) { setJumlah(g.ke); return undefined; }
    setJumlah(g.dari);
    const mulai = performance.now() + 450;
    let raf = requestAnimationFrame(function langkah(kini) {
      const x = Math.min(1, Math.max(0, (kini - mulai) / 700));
      setJumlah(Math.round(g.dari + (g.ke - g.dari) * (1 - (1 - x) ** 3)));
      if (x < 1) raf = requestAnimationFrame(langkah);
    });
    return () => cancelAnimationFrame(raf);
  }, [g]);
  return (
    <>
      <div className="siap-lemari" aria-live="polite">
        <div className="siap-lemari__kotak" aria-hidden="true">
          <span style={{ height: `${Math.round((jumlah / 200) * 100)}%` }} />
          {[0, 1, 2].map((n) => <i key={n} />)}
        </div>
        <div className="siap-lemari__angka">
          <small>Contoh: sarung tangan periksa</small>
          <b>{jumlah} <span>pasang</span></b>
          <em data-jenis={g.id} key={g.id}>{g.tanda === '=' ? 'dibetulkan jadi 150' : `${g.tanda}${Math.abs(g.ke - g.dari)} pasang`}</em>
        </div>
      </div>
      <div className="siap-alur" role="group" aria-label="Cara stok bergerak">
        {GERAK.map((x, n) => (
          <button key={x.id} type="button" aria-pressed={n === aktif} data-jenis={x.id} data-dipilih={n === aktif || undefined} onClick={() => { setAktif(n); bukaLatar(x.latar); }}>
            <span className="siap-alur__ikon" aria-hidden="true"><x.Ikon size={18} strokeWidth={2.4} /></span>
            <span className="siap-alur__teks"><b>{x.judul}</b><span>{x.hasil}. {x.ket}</span></span>
            <span className="siap-alur__menu">{x.menu}</span>
          </button>
        ))}
      </div>
      <Catatan>Ketuk tiap baris untuk melihat tempatnya di Biaya & Modal.</Catatan>
    </>
  );
}

export function LayarTakaran({ jawaban, ada }) {
  const daftar = useMemo(() => {
    const semua = takaranKlinik(jawaban, ada);
    // Yang paling mudah dikenali lebih dulu: tambal, cabut, karang gigi.
    const dulu = ['RST-001', 'EKS-002', 'PRV-001', 'EKS-001', 'ORT-002', 'EST-002'];
    return [...dulu.map((k) => semua.find((t) => t.kode === k)).filter(Boolean), ...semua.filter((t) => !dulu.includes(t.kode))];
  }, [jawaban, ada]);
  const [i, setI] = useState(0);
  const t = daftar[Math.min(i, daftar.length - 1)];
  if (!t) return <Catatan>Belum ada tindakan atau bahan yang bisa dicocokkan. Takaran bisa diisi nanti di Biaya & Modal, Resep & HPP.</Catatan>;
  return (
    <>
      <div className="siap-takaran">
        <header>
          <button type="button" onClick={() => setI((v) => (v - 1 + daftar.length) % daftar.length)} aria-label="Tindakan sebelumnya"><ChevronLeft size={18} /></button>
          <div aria-live="polite"><small>Contoh {i + 1} dari {daftar.length} tindakan</small><b>{t.nama}</b></div>
          <button type="button" onClick={() => setI((v) => (v + 1) % daftar.length)} aria-label="Tindakan berikutnya"><ChevronRight size={18} /></button>
        </header>
        <ul key={t.kode}>{t.isi.map((b) => <li key={b.kode}><span>{b.nama}</span><b>{tulisAngka(b.jumlah)} {b.satuan}</b></li>)}</ul>
        <footer><TandaBawaan teks="Bawaan Dentiva, periksa dulu" /></footer>
      </div>
      <Catatan nada="waspada">Setiap klinik punya kebiasaan sendiri. Ubah takaran ini kapan saja di <b>Biaya & Modal, Resep & HPP, Resep Bahan</b>. Kalau tidak cocok, sisa stok di Dentiva akan berbeda dengan di rak.</Catatan>
    </>
  );
}
