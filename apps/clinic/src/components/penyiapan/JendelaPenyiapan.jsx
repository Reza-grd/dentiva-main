import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useLocation, useNavigate } from 'react-router-dom';
import { ArrowLeft, ArrowRight, Check, Eye, Loader2, PanelRightOpen, X } from 'lucide-react';
import DentiMascot, { useDentiDirector, DENTI_DURATIONS } from '../mascot/DentiMascot';
import { useAuth } from '../../contexts/AuthContext';
import { useClinicSettingsOptional } from '../../contexts/ClinicSettingsContext';
import { penyiapanService } from '../../services/penyiapanService';
import { getGreeting } from '../../utils/dateUtils';
import { namaPanggilan } from '../../utils/stringUtils';
import { gerakDikurangi } from '../../utils/gerak';
import {
  BAGIAN, bagianBerikut, bahanDipilih, galatJam, isiBagian, layarAwalBagian, layarBagian, layarLanjutan, LAYAR, lengkapiJawaban, perluDiperiksa, tindakanDipilih,
} from '../../utils/penyiapanKlinik';
import { lewatiTur, mulaiTur } from '../tour/eiraTourState';
import { segarkanLatar } from './penyiapanState';
import { LayarManajer, LayarPeran, LayarPilih } from './LayarKenalan';
import { LayarAlamat, LayarJam, LayarPasien, LayarUkuran } from './BagianProfil';
import { LayarHarga, LayarLayanan } from './BagianLayanan';
import { LayarBiaya, LayarGajiDokter, LayarGajiStaf, LayarTim } from './BagianKeuangan';
import { LayarAlur, LayarBahan, LayarJumlah, LayarTakaran } from './BagianStok';
import { LayarHasil, LayarLanjut, LayarProses, LayarRingkasan, LayarSiap, LayarUndang } from './LayarAkhir';
import './penyiapan.css';

const KENALAN = ['kenalan.peran', 'kenalan.manajer', 'kenalan.pilih'];
const tunda = (ms) => new Promise((r) => { setTimeout(r, ms); });

/** Judul dan kalimat Eira di tiap layar. */
const NASKAH = {
  'kenalan.peran': { judul: ({ nama }) => `${getGreeting().replace(/ (.)/, (x) => x.toLowerCase())}${nama ? `, ${nama}` : ''}. Saya Eira.`, isi: 'Di Dentiva ada tiga peran. Setiap peran punya akun dan menu sendiri.', gerak: 'welcome' },
  'kenalan.manajer': { judul: 'Akun ini untuk manajer', isi: 'Dari sini Anda mengatur jalannya klinik.', gerak: 'point' },
  'kenalan.pilih': { judul: 'Klinik ini mau disiapkan bagaimana?', isi: 'Bisa berhenti kapan saja. Isiannya tersimpan dan dilanjutkan dari tempat terakhir.', gerak: 'listen' },
  lanjut: { judul: ({ nama }) => `Selamat datang kembali${nama ? `, ${nama}` : ''}.`, isi: 'Isian Anda masih tersimpan. Kita lanjutkan dari tempat terakhir.', gerak: 'wave' },
  'profil.alamat': { judul: 'Di mana alamat klinik Anda?', isi: 'Tampil di kwitansi, resep, dan surat.', gerak: 'listen' },
  'profil.jam': { judul: 'Kapan klinik buka?', isi: 'Jam ini menjadi jadwal praktik dokter dan pilihan jam saat pasien membuat janji.', gerak: 'nod' },
  'profil.ukuran': { judul: 'Seberapa besar kliniknya?', isi: 'Supaya saya hanya menanyakan yang perlu.', gerak: 'curious' },
  'profil.pasien': { judul: 'Kira-kira berapa pasien sehari?', isi: 'Perkiraan saja sudah cukup.', gerak: 'think' },
  'layanan.pilih': { judul: 'Layanan apa saja yang ada di klinik?', isi: 'Pilih semua yang sesuai. Tindakan dan bahan mengikuti pilihan ini.', gerak: 'point' },
  'layanan.harga': { judul: 'Cocokkan harganya', isi: 'Yang paling sering dipakai saya taruh di atas.', gerak: 'nod' },
  'keuangan.biaya': { judul: 'Apa saja biaya setiap bulan?', isi: 'Isi yang Anda tahu. Yang kosong bisa menyusul.', gerak: 'money' },
  'keuangan.tim': { judul: 'Siapa yang membantu Anda?', isi: 'Pilih yang dibayar oleh klinik.', gerak: 'curious' },
  'keuangan.dokter': { judul: 'Bagaimana dokter dibayar?', isi: 'Dentiva menghitungnya sendiri setiap bulan.', gerak: 'listen' },
  'keuangan.perawat': { judul: 'Bagaimana dengan perawat gigi?', isi: 'Gaji bulanan, dan tambahan bila ada.', gerak: 'nod' },
  'keuangan.resepsionis': { judul: 'Terakhir soal gaji: resepsionis', isi: 'Caranya sama dengan perawat.', gerak: 'nod' },
  'stok.pilih': { judul: 'Bahan apa yang Anda pakai?', isi: 'Yang umum sudah saya pilihkan. Tambah atau kurangi sesuai isi lemari Anda.', gerak: 'point' },
  'stok.jumlah': { judul: 'Sekarang tersisa berapa?', isi: 'Tulis jumlah yang ada di klinik saat ini.', gerak: 'search' },
  'stok.alur': { judul: 'Begini stok bergerak', isi: 'Hanya tiga hal yang mengubah jumlah bahan.', gerak: 'idea' },
  'stok.takaran': { judul: 'Bahan berkurang sesuai takaran ini', isi: 'Setiap tindakan punya daftar bahan yang terpakai.', gerak: 'think' },
  ringkasan: { judul: 'Coba lihat sekali lagi', isi: 'Semua bisa diubah lagi nanti dari menu masing-masing.', gerak: 'nod' },
  proses: { judul: 'Sebentar, saya rapikan dulu', isi: 'Bagian yang tidak saya tanyakan diisi dengan bawaan Dentiva.', gerak: 'loading' },
  siap: { judul: ({ nama }) => `Klinik siap${nama ? `, ${nama}` : ''}.`, isi: 'Pasien pertama sudah bisa didaftarkan. Ini yang masih perlu Anda lihat.', gerak: 'celebrate' },
  undang: { judul: 'Tambah anggota tim', isi: 'Akunnya langsung bisa dipakai masuk.', gerak: 'listen' },
};
const HASIL = { profil: 'Profil klinik tersimpan', layanan: 'Layanan dan harga tersimpan', keuangan: 'Keuangan tersimpan', stok: 'Bahan dan stok tersimpan' };

/** Yang harus benar sebelum lanjut dari satu layar; null = boleh lanjut. */
function galatLayar(layar, jawaban, ada) {
  if (layar === 'profil.jam') return galatJam(jawaban.jam);
  if (layar === 'profil.ukuran' && !jawaban.ukuran) return 'Pilih salah satu dulu.';
  if (layar === 'layanan.pilih' && !jawaban.layanan.length) return 'Pilih paling sedikit satu layanan.';
  if (layar === 'layanan.harga') {
    const kosong = tindakanDipilih(jawaban, ada).find((t) => t.harga === null);
    if (kosong) return `${kosong.nama_treatment} belum ada harganya. Isi harganya, atau hapus centangnya.`;
  }
  return null;
}

export default function JendelaPenyiapan({ awal, onTutup }) {
  const { userProfile } = useAuth();
  const pengaturan = useClinicSettingsOptional?.();
  const navigate = useNavigate();
  const { pathname, search } = useLocation();
  const nama = namaPanggilan(userProfile?.full_name);
  const eira = useDentiDirector('idle');
  const { sequence, play } = eira;

  const [jawaban, setJawaban] = useState(() => lengkapiJawaban(awal.draf));
  const [status, setStatus] = useState(awal.bagian || {});
  const [ada, setAda] = useState(awal.ada);
  const [layar, setLayar] = useState(() => {
    if (awal.cara === 'baru') return 'kenalan.peran';
    const j = lengkapiJawaban(awal.draf);
    const tujuan = awal.status === 'selesai' ? 'ringkasan' : layarLanjutan(awal.layar, j, awal.bagian);
    // Dulu memilih "nanti", sekarang membukanya sendiri: tidak perlu ditanya lagi.
    if (awal.status === 'dilewati' && KENALAN.includes(tujuan)) return layarAwalBagian('profil');
    if (awal.cara === 'teruskan' || !awal.layar || awal.status !== 'berjalan') return tujuan;
    return KENALAN.includes(tujuan) ? tujuan : 'lanjut';
  });
  const lanjutKe = useRef(layarLanjutan(awal.layar, lengkapiJawaban(awal.draf), awal.bagian));
  const [mundur, setMundur] = useState(false);
  const [dariRingkasan, setDariRingkasan] = useState(awal.status === 'selesai');
  const [kelompok, setKelompok] = useState(null);
  const [hasil, setHasil] = useState({});
  const [menyimpan, setMenyimpan] = useState(false);
  const [galat, setGalat] = useState('');
  const [gagalSimpan, setGagalSimpan] = useState(false);
  const [tanyaTutup, setTanyaTutup] = useState(false);
  const [intip, setIntip] = useState(false);
  const [beresProses, setBeresProses] = useState(0);
  const [langkahAkhir, setLangkahAkhir] = useState(null);
  const [undang, setUndang] = useState(false);
  const [tim, setTim] = useState([]);

  const jendela = useRef(null);
  const judulRef = useRef(null);
  const isiRef = useRef(null);
  const sibuk = useRef(false);

  const info = LAYAR[layar] || {};
  const bagian = info.bagian;
  const letak = info.letak || 'tengah';
  const daftarLayar = useMemo(() => (bagian ? layarBagian(bagian, jawaban) : []), [bagian, jawaban]);
  const posisi = daftarLayar.indexOf(layar);
  const tempatSimpan = posisi >= 0 && posisi === daftarLayar.length - 1;
  const naskah = undang ? NASKAH.undang : info.hasil ? { judul: HASIL[bagian], isi: '', gerak: 'thumbsup' } : NASKAH[layar] || {};
  const judul = typeof naskah.judul === 'function' ? naskah.judul({ nama }) : naskah.judul;
  const periksa = useMemo(() => perluDiperiksa(jawaban, status, ada), [jawaban, status, ada]);

  const ubah = useCallback((isi) => {
    setGalat('');
    setJawaban((j) => ({ ...j, ...(typeof isi === 'function' ? isi(j) : isi) }));
  }, []);

  /* ── Simpan kemajuan (tanpa mengubah data klinik) ── */
  const catat = useCallback((tujuan, extra = {}) => penyiapanService.simpanKemajuan({
    status: 'berjalan', layar: tujuan, bagian: extra.bagian || status, draf: jawaban, ...extra,
  }), [status, jawaban]);

  const pergi = useCallback((tujuan, { balik = false, bagianBaru } = {}) => {
    setMundur(balik); setGalat(''); setGagalSimpan(false); setTanyaTutup(false); setIntip(false);
    setLayar(tujuan);
    if (!['lanjut', 'proses', 'siap'].includes(tujuan) && !(KENALAN.includes(tujuan) && !Object.keys(status).length && awal.status === 'belum')) {
      catat(tujuan, bagianBaru ? { bagian: bagianBaru } : {});
    }
  }, [catat, status, awal.status]);

  /* ── Halaman di belakang mengikuti layar ── */
  const ke = useRef(navigate);
  ke.current = navigate; // `navigate` berganti tiap pindah halaman; jangan sampai memutar ulang efek di bawah
  const bukaLatar = useCallback((tujuan) => {
    if (`${window.location.pathname}${window.location.search}` !== tujuan) ke.current(tujuan, { replace: true });
  }, []);
  useEffect(() => { if (info.latar) bukaLatar(info.latar); }, [layar, info.latar, bukaLatar]);

  /* ── Gerak Eira: satu gestur per layar ── */
  useEffect(() => {
    const g = naskah.gerak;
    if (!g) return;
    if (layar === 'kenalan.peran') sequence([['idle', 400], ['welcome', DENTI_DURATIONS.welcome], ['bow', DENTI_DURATIONS.bow]]);
    else sequence([[g, DENTI_DURATIONS[g] ?? 2400]]);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [layar, undang, sequence]);

  /* ── Aplikasi di belakang tidak bisa dipakai selama jendela terbuka, kecuali saat mengintip ── */
  useEffect(() => {
    const akar = document.getElementById('root');
    document.documentElement.dataset.penyiapan = letak;
    if (akar && !intip) akar.setAttribute('inert', '');
    return () => { akar?.removeAttribute('inert'); delete document.documentElement.dataset.penyiapan; };
  }, [letak, intip]);

  /* Tinggi jendela di tengah dan di pojok mengikuti isinya, supaya tidak ada ruang kosong. */
  useLayoutEffect(() => {
    const j = jendela.current;
    const isi = isiRef.current?.firstElementChild;
    if (!j || !isi || typeof ResizeObserver === 'undefined') return undefined;
    const ukur = () => {
      const g = getComputedStyle(isiRef.current);
      const lain = [...j.children].filter((x) => x !== isiRef.current && getComputedStyle(x).position !== 'absolute').reduce((t, x) => t + x.offsetHeight, 0);
      j.style.setProperty('--isi', `${Math.ceil(isi.offsetHeight + parseFloat(g.paddingTop) + parseFloat(g.paddingBottom) + lain + 2)}px`);
    };
    const amati = new ResizeObserver(ukur);
    amati.observe(isi);
    ukur();
    return () => amati.disconnect();
  }, [layar, undang, intip]);

  /* Pindah layar: baca dari atas dan umumkan judulnya. */
  useLayoutEffect(() => {
    isiRef.current?.scrollTo?.({ top: 0 });
    judulRef.current?.focus({ preventScroll: true });
  }, [layar, undang, kelompok]);
  useEffect(() => { if (galat) jendela.current?.querySelector('[data-galat-layar]')?.scrollIntoView?.({ block: 'nearest', behavior: gerakDikurangi() ? 'auto' : 'smooth' }); }, [galat]);

  /* ── Menutup ── */
  const tutup = useCallback((s) => { eira.settle(); onTutup(s); }, [eira, onTutup]);
  const pilihNanti = useCallback(() => {
    penyiapanService.simpanKemajuan({ status: 'dilewati', layar: null, bagian: status, draf: jawaban });
    navigate('/admin', { replace: true });
    tutup('dilewati');
  }, [jawaban, status, navigate, tutup]);
  const akhiri = useCallback((tur) => {
    navigate('/admin', { replace: true });
    tutup('selesai');
    if (tur) setTimeout(() => mulaiTur({ langsung: true }), 350); else lewatiTur();
  }, [navigate, tutup]);
  const mintaTutup = useCallback(() => {
    if (layar === 'proses' || sibuk.current) return;
    if (undang) { setUndang(false); return; }
    if (layar === 'siap') { akhiri(false); return; }
    if (awal.status === 'selesai') { tutup('selesai'); return; }
    if (KENALAN.includes(layar) && awal.status === 'belum') { pilihNanti(); return; }
    if (layar === 'lanjut') { tutup('berjalan'); return; }
    setTanyaTutup(true);
  }, [layar, undang, awal.status, akhiri, tutup, pilihNanti]);

  /* ── Simpan satu bagian utuh ── */
  const simpan = useCallback(async () => {
    if (sibuk.current) return;
    sibuk.current = true;
    setMenyimpan(true); setGalat(''); setGagalSimpan(false);
    const r = await penyiapanService.simpanBagian(bagian, isiBagian(bagian, jawaban, ada));
    if (r.success && bagian === 'profil') await pengaturan?.refreshSettings?.(); // halaman di belakang membaca alamat dari sini
    sibuk.current = false;
    setMenyimpan(false);
    if (!r.success) { setGalat(r.error); setGagalSimpan(true); play('worried', 2600); return; }
    const baru = { ...status, [bagian]: 'selesai' };
    setStatus(baru);
    setHasil((h) => ({ ...h, [bagian]: r.data.hasil || r.data }));
    segarkanLatar();
    pergi(`${bagian}.hasil`, { bagianBaru: baru });
  }, [bagian, jawaban, ada, status, pengaturan, pergi, play]);

  const keBagianBerikut = useCallback((dari, statusBaru) => {
    const b = dariRingkasan ? null : bagianBerikut(statusBaru, dari) || bagianBerikut(statusBaru);
    pergi(b ? layarAwalBagian(b) : 'ringkasan', { bagianBaru: statusBaru });
  }, [dariRingkasan, pergi]);

  const lewati = useCallback(() => {
    const baru = status[bagian] === 'selesai' ? status : { ...status, [bagian]: 'dilewati' };
    setStatus(baru);
    keBagianBerikut(bagian, baru);
  }, [bagian, status, keBagianBerikut]);

  const pergiBagian = useCallback((b) => { setDariRingkasan(true); setKelompok(null); pergi(layarAwalBagian(b)); }, [pergi]);

  const selesaikan = useCallback(async () => {
    setGalat(''); setBeresProses(0); setLangkahAkhir(null);
    setMundur(false); setLayar('proses');
    const jeda = gerakDikurangi() ? 150 : 650;
    const [r] = await Promise.all([penyiapanService.selesaikan(), tunda(jeda)]);
    if (!r.success) { setLayar('ringkasan'); setGalat(r.error); setGagalSimpan(true); return; }
    setLangkahAkhir(r.data);
    for (let n = 1; n <= 3; n += 1) { setBeresProses(n); await tunda(jeda); } // eslint-disable-line no-await-in-loop
    segarkanLatar();
    setLayar('siap');
  }, []);

  /* ── Kelompok bahan dihitung satu per satu sebelum lanjut ── */
  const grupBahan = useMemo(() => (layar === 'stok.jumlah' ? bahanDipilih(jawaban, ada) : []), [layar, jawaban, ada]);
  const nomorKelompok = Math.max(0, grupBahan.findIndex((g) => g.id === kelompok));

  const lanjut = useCallback(() => {
    if (layar === 'kenalan.peran') { pergi('kenalan.manajer'); return; }
    if (layar === 'kenalan.manajer') { pergi('kenalan.pilih'); return; }
    if (layar === 'lanjut') { pergi(lanjutKe.current); return; }
    if (layar === 'ringkasan') { selesaikan(); return; }
    if (info.hasil) { keBagianBerikut(bagian, status); return; }
    const masalah = galatLayar(layar, jawaban, ada);
    if (masalah) { setGalat(masalah); return; }
    if (layar === 'stok.jumlah' && grupBahan[nomorKelompok + 1]) { setKelompok(grupBahan[nomorKelompok + 1].id); catat(layar); return; }
    if (tempatSimpan) { simpan(); return; }
    pergi(daftarLayar[posisi + 1]);
  }, [layar, info.hasil, bagian, status, jawaban, ada, grupBahan, nomorKelompok, tempatSimpan, daftarLayar, posisi, pergi, selesaikan, keBagianBerikut, simpan, catat]);

  const bisaKembali = KENALAN.indexOf(layar) > 0 || (posisi >= 0 && layar !== 'profil.alamat') || (posisi === 0 && dariRingkasan) || info.hasil || (layar === 'profil.alamat' && awal.status !== 'selesai');
  const kembali = useCallback(() => {
    if (KENALAN.indexOf(layar) > 0) { pergi(KENALAN[KENALAN.indexOf(layar) - 1], { balik: true }); return; }
    if (info.hasil) { pergi(daftarLayar[daftarLayar.length - 1] || layarBagian(bagian, jawaban).slice(-1)[0], { balik: true }); return; }
    if (layar === 'stok.jumlah' && nomorKelompok > 0) { setMundur(true); setKelompok(grupBahan[nomorKelompok - 1].id); return; }
    if (posisi > 0) { pergi(daftarLayar[posisi - 1], { balik: true }); return; }
    if (dariRingkasan) { pergi('ringkasan', { balik: true }); return; }
    const i = BAGIAN.findIndex((b) => b.id === bagian);
    pergi(i > 0 ? layarBagian(BAGIAN[i - 1].id, jawaban).slice(-1)[0] : 'kenalan.pilih', { balik: true });
  }, [layar, info.hasil, daftarLayar, posisi, bagian, jawaban, dariRingkasan, nomorKelompok, grupBahan, pergi]);

  /* ── Papan ketik: fokus tetap di jendela, Escape menutup ── */
  const onKey = (e) => {
    if (e.key === 'Escape') { e.stopPropagation(); if (tanyaTutup) setTanyaTutup(false); else mintaTutup(); return; }
    if (e.key !== 'Tab') return;
    const wadah = tanyaTutup ? jendela.current.querySelector('.siap__tanya') : jendela.current;
    const bisa = [...wadah.querySelectorAll('button, input, select, textarea, a[href]')].filter((x) => !x.disabled && x.offsetParent !== null);
    if (!bisa.length) return;
    const pertama = bisa[0], terakhir = bisa[bisa.length - 1];
    if (e.shiftKey && (document.activeElement === pertama || !wadah.contains(document.activeElement) || document.activeElement === judulRef.current)) { e.preventDefault(); terakhir.focus(); } else if (!e.shiftKey && document.activeElement === terakhir) { e.preventDefault(); pertama.focus(); }
  };

  const isiLayar = () => {
    const p = { jawaban, ubah, ada };
    if (undang) {
      return (
        <LayarUndang
          ada={ada} onBatal={() => setUndang(false)}
          onSelesai={(orang) => { setTim((t) => [...t, orang]); setAda((a) => ({ ...a, dokter: a.dokter + (orang.peran === 'dokter' ? 1 : 0) })); setUndang(false); play('thumbsup', 2600); segarkanLatar(); }}
        />
      );
    }
    switch (layar) {
      case 'kenalan.peran': return <LayarPeran />;
      case 'kenalan.manajer': return <LayarManajer />;
      case 'kenalan.pilih': return <LayarPilih onBantu={() => pergi(layarAwalBagian(bagianBerikut(status) || 'profil'))} onSendiri={() => pilihNanti()} onNanti={() => pilihNanti()} />;
      case 'lanjut': return <LayarLanjut status={status} bagianKini={LAYAR[lanjutKe.current]?.bagian} />;
      case 'profil.alamat': return <LayarAlamat {...p} />;
      case 'profil.jam': return <LayarJam {...p} />;
      case 'profil.ukuran': return <LayarUkuran {...p} />;
      case 'profil.pasien': return <LayarPasien {...p} />;
      case 'layanan.pilih': return <LayarLayanan {...p} />;
      case 'layanan.harga': return <LayarHarga {...p} />;
      case 'keuangan.biaya': return <LayarBiaya {...p} />;
      case 'keuangan.tim': return <LayarTim {...p} />;
      case 'keuangan.dokter': return <LayarGajiDokter {...p} />;
      case 'keuangan.perawat': return <LayarGajiStaf {...p} peran="perawat" />;
      case 'keuangan.resepsionis': return <LayarGajiStaf {...p} peran="resepsionis" />;
      case 'stok.pilih': return <LayarBahan {...p} />;
      case 'stok.jumlah': return <LayarJumlah {...p} kelompokAktif={kelompok} setKelompok={setKelompok} />;
      case 'stok.alur': return <LayarAlur bukaLatar={bukaLatar} />;
      case 'stok.takaran': return <LayarTakaran {...p} />;
      case 'ringkasan': return <LayarRingkasan {...p} status={status} periksa={periksa} pergiBagian={pergiBagian} />;
      case 'proses': return <LayarProses langkah={langkahAkhir} beres={beresProses} />;
      case 'siap': return <LayarSiap periksa={periksa} tim={tim} onUndang={() => setUndang(true)} buka={(t) => { if (!t.halaman) { pergiBagian(LAYAR[t.ke].bagian); return; } navigate(t.halaman, { replace: true }); tutup('selesai'); lewatiTur(); }} />;
      default: return <LayarHasil bagian={bagian} jawaban={jawaban} hasil={hasil[bagian]} latar={`${pathname}${search}`} bukaLatar={bukaLatar} />;
    }
  };

  const nomorBagian = BAGIAN.findIndex((b) => b.id === bagian);
  const berikutnya = info.hasil && !dariRingkasan ? BAGIAN.find((b) => b.id === (bagianBerikut(status, bagian) || bagianBerikut(status))) : null;
  const labelUtama = menyimpan ? 'Menyimpan…'
    : gagalSimpan ? 'Coba lagi'
      : layar === 'ringkasan' ? 'Selesaikan penyiapan'
        : layar === 'lanjut' ? 'Lanjutkan'
          : info.hasil ? (berikutnya ? `Lanjut: ${berikutnya.nama}` : 'Lihat ringkasan')
            : layar === 'stok.jumlah' && grupBahan[nomorKelompok + 1] ? `Lanjut: ${grupBahan[nomorKelompok + 1].nama}`
              : tempatSimpan ? 'Simpan bagian ini' : 'Lanjut';
  const adaKaki = !undang && !['kenalan.pilih', 'proses'].includes(layar);
  const maskotBesar = letak === 'tengah' && layar !== 'ringkasan' && !undang;

  return createPortal(
    <div className="siap" data-letak={letak} data-intip={intip || undefined} data-layar={undang ? 'undang' : layar}>
      <div className="siap__tirai" onWheel={(e) => document.getElementById('main-content')?.scrollBy({ top: e.deltaY })} />
      {intip && <button type="button" className="siap__kembali" onClick={() => setIntip(false)}><PanelRightOpen size={18} aria-hidden="true" /> Kembali ke penyiapan</button>}
      <section ref={jendela} className="siap__jendela" role="dialog" aria-modal="true" aria-labelledby="siap-judul" onKeyDown={onKey} hidden={intip}>
        <button type="button" className="siap__x" onClick={mintaTutup} aria-label="Tutup penyiapan" disabled={layar === 'proses'}><X size={19} /></button>

        {letak === 'samping' && (
          <header className="siap__kepala">
            <ol aria-label={`Bagian ${nomorBagian + 1} dari 4`}>
              {BAGIAN.map((b, i) => {
                const isiPersen = status[b.id] === 'selesai' && b.id !== bagian ? 1 : b.id === bagian ? (posisi + 1) / (daftarLayar.length + 1) : 0;
                return <li key={b.id} data-kini={b.id === bagian || undefined} data-lewat={status[b.id] === 'dilewati' || undefined}><i><u style={{ transform: `scaleX(${isiPersen})` }} /></i><span>{i + 1}. {b.singkat}</span></li>;
              })}
            </ol>
          </header>
        )}

        <div ref={isiRef} className="siap__isi" key={`${layar}${undang ? '-undang' : ''}`} data-mundur={mundur || undefined}>
          <div className="siap__gulung">
            <div className="siap__sapa" data-besar={maskotBesar || undefined}>
              <div className="siap__eira" aria-hidden="true"><span /><DentiMascot state={eira.state} size={maskotBesar ? 124 : 62} track={maskotBesar} title="Eira" /></div>
              <div className="siap__kata">
                {layar === 'kenalan.peran' && <p className="siap__label">Selamat datang di Dentiva</p>}
                <h2 id="siap-judul" ref={judulRef} tabIndex={-1}>{judul}</h2>
                {naskah.isi && <p>{naskah.isi}</p>}
              </div>
            </div>
            <div className="siap__badan">{isiLayar()}</div>
            {galat && !undang && <p className="siap-galat" role="alert" data-galat-layar>{galat}</p>}
          </div>
        </div>

        {adaKaki && (
          <footer className="siap__kaki">
            {letak === 'samping' && (
              <p className="siap__halaman"><Eye size={14} aria-hidden="true" /> Di belakang: <b>{info.halaman}</b><button type="button" onClick={() => setIntip(true)}>Intip</button></p>
            )}
            <div className="siap__tombol">
              {bisaKembali && <button type="button" className="siap-btn siap-btn--hantu" onClick={kembali} disabled={menyimpan} aria-label={info.hasil ? 'Ubah lagi' : 'Kembali'}><ArrowLeft size={17} aria-hidden="true" /> <span className="siap__kembali-teks">{info.hasil ? 'Ubah lagi' : 'Kembali'}</span></button>}
              {layar === 'lanjut' && <button type="button" className="siap-btn siap-btn--hantu" onClick={() => tutup('berjalan')}>Nanti saja</button>}
              {letak === 'samping' && <button type="button" className="siap-btn siap-btn--hantu siap__lewati" onClick={lewati} disabled={menyimpan} aria-label="Lewati bagian ini"><b>Lewati<span> bagian ini</span></b></button>}
              {layar === 'siap' ? (
                <>
                  <button type="button" className="siap-btn siap-btn--hantu" onClick={() => akhiri(false)}>Lewati tur</button>
                  <button type="button" className="siap-btn siap-btn--utama" onClick={() => akhiri(true)}>Mulai tur singkat <ArrowRight size={17} aria-hidden="true" /></button>
                </>
              ) : (
                <button type="button" className="siap-btn siap-btn--utama" onClick={lanjut} disabled={menyimpan} aria-busy={menyimpan}>
                  {labelUtama}{menyimpan ? <Loader2 size={17} className="siap-putar" aria-hidden="true" /> : tempatSimpan && !gagalSimpan ? <Check size={17} aria-hidden="true" /> : <ArrowRight size={17} aria-hidden="true" />}
                </button>
              )}
            </div>
            {KENALAN.includes(layar) && <span className="siap__titik" aria-hidden="true">{KENALAN.map((k) => <i key={k} data-kini={k === layar || undefined} />)}</span>}
          </footer>
        )}

        {tanyaTutup && (
          <div className="siap__tanya" role="alertdialog" aria-labelledby="siap-tanya">
            <div>
              <h3 id="siap-tanya">Berhenti dulu?</h3>
              <p>Isian Anda tersimpan. Lanjutkan kapan saja dari kartu <b>Siapkan klinik Anda</b> di Dashboard, atau dari Pengaturan.</p>
              <button type="button" className="siap-btn siap-btn--utama" autoFocus onClick={() => setTanyaTutup(false)}>Lanjut mengisi</button>
              <button type="button" className="siap-btn siap-btn--hantu" onClick={() => { catat(layar); tutup('berjalan'); }}>Tutup dan simpan</button>
            </div>
          </div>
        )}
      </section>
    </div>,
    document.body,
  );
}
