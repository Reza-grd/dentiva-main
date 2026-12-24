import React from 'react';
import { ArrowRight, BarChart3, CalendarClock, Clock3, Compass, Package, Stethoscope, Tags, UsersRound, Wallet } from 'lucide-react';
import TigaPeran from '../tour/TigaPeran';
import { BAGIAN } from '../../utils/penyiapanKlinik';
import { Catatan } from './Isian';

export function LayarPeran() {
  return <TigaPeran saya="admin" alur />;
}

const URUSAN = [
  [CalendarClock, 'Profil dan jadwal', 'Alamat, jam buka, jadwal dokter'],
  [Tags, 'Layanan dan harga', 'Daftar tindakan beserta tarifnya'],
  [Wallet, 'Keuangan dan gaji', 'Biaya bulanan, gaji, fee dokter'],
  [Package, 'Bahan dan stok', 'Sisa bahan dan yang perlu dibeli'],
  [UsersRound, 'Tim', 'Akun dokter dan resepsionis'],
  [BarChart3, 'Laporan', 'Pendapatan, pengeluaran, laba'],
];

export function LayarManajer() {
  return (
    <>
      <ul className="siap-urusan">
        {URUSAN.map(([Ikon, judul, ket]) => (
          <li key={judul}><span aria-hidden="true"><Ikon size={18} /></span><div><b>{judul}</b><p>{ket}</p></div></li>
        ))}
      </ul>
      <Catatan Ikon={Stethoscope}>
        <b>Anda juga praktik sebagai dokter gigi?</b> Rekam medis hanya bisa dibuka akun dokter. Di akhir penyiapan, buat satu akun dokter untuk diri Anda.
      </Catatan>
    </>
  );
}

export function LayarPilih({ onBantu, onSendiri, onNanti }) {
  return (
    <div className="siap-cara">
      <button type="button" className="siap-cara__utama" onClick={onBantu}>
        <span className="siap-cara__label">Disarankan</span>
        <span className="siap-cara__judul">Dibantu Eira <ArrowRight size={18} aria-hidden="true" /></span>
        <span className="siap-cara__ket">Jawab beberapa hal tentang klinik Anda. Sisanya saya isi dengan bawaan yang bisa Anda ubah.</span>
        <span className="siap-cara__bagian">{BAGIAN.map((b, i) => <span key={b.id}><i>{i + 1}</i>{b.nama}</span>)}</span>
      </button>
      <div className="siap-cara__lain">
        <button type="button" onClick={onSendiri}>
          <Compass size={18} aria-hidden="true" />
          <span><b>Atur sendiri</b><span>Isi lewat menu satu per satu. Daftar langkahnya ada di Dashboard.</span></span>
        </button>
        <button type="button" onClick={onNanti}>
          <Clock3 size={18} aria-hidden="true" />
          <span><b>Nanti saja</b><span>Buka lagi kapan saja dari Dashboard atau Pengaturan.</span></span>
        </button>
      </div>
    </div>
  );
}
