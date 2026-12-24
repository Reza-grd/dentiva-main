import React, { useState } from 'react';
import { ArrowRight, Check, ChevronRight, CircleDashed, Eye, EyeOff, Loader2, UserPlus } from 'lucide-react';
import { userManagementService } from '../../services/userManagementService';
import { userManagementSchema } from '../../utils/validationSchemas';
import { terjemahkanGalat } from '../../utils/galatDatabase';
import { BAGIAN, aturanGaji, ringkasBagian, ringkasBiaya, rupiah, stafDitanya, tindakanDipilih, TUGAS_SENDIRI } from '../../utils/penyiapanKlinik';
import AngkaNaik from '../ui/AngkaNaik';
import { Kolom, Segmen } from './Isian';

/* ── Hasil satu bagian: kartu kecil di pojok, halaman di belakangnya terlihat ── */

const PILIHAN_LATAR = {
  profil: [['/admin/pengaturan?tab=profile', 'Profil Klinik'], ['/admin/jadwal-dokter', 'Jadwal Dokter']],
  keuangan: [['/admin/costing?tab=operasional', 'Biaya Operasional'], ['/admin/penggajian?tab=kompensasi', 'Penggajian & Fee']],
  stok: [['/admin/costing?tab=gudang&sub=bahan', 'Gudang'], ['/admin/costing?tab=resep&sub=bom', 'Resep & HPP']],
};

function barisHasil(bagian, jawaban, hasil) {
  const d = hasil?.ditambah || {};
  const biar = hasil?.dibiarkan || {};
  const sisa = (n, apa) => (n ? [`${n} ${apa} sudah ada, tidak diubah`] : []);
  if (bagian === 'profil') {
    return [
      ...(jawaban.alamat ? ['Alamat klinik terisi'] : []),
      'Jam buka tersimpan. Dipakai otomatis untuk setiap dokter baru',
      ...(jawaban.pasien ? [`${jawaban.pasien} pasien per hari dicatat sebagai perkiraan`] : []),
    ];
  }
  if (bagian === 'layanan') {
    const contoh = tindakanDipilih(jawaban).filter((t) => t.hargaContoh).length;
    return [
      ...(d.tindakan ? [`${d.tindakan} tindakan ada di Master Treatment`] : []), ...sisa(biar.tindakan, 'tindakan'),
      contoh ? `${contoh} harga masih contoh. Saya ingatkan lagi di akhir` : 'Semua harganya sudah Anda periksa',
    ];
  }
  if (bagian === 'keuangan') {
    const gaji = stafDitanya(jawaban).filter((p) => aturanGaji(p, jawaban.gaji[p])?.lengkap);
    return [
      ...(d.biaya ? [`${d.biaya} biaya bulanan tersimpan, total ${rupiah(ringkasBiaya(jawaban).total)}`] : ['Belum ada biaya bulanan yang diisi']),
      ...(gaji.length ? [`Aturan gaji ${gaji.join(' dan ')} siap. Menempel otomatis saat orangnya ditambahkan`] : []),
      ...sisa(biar.biaya, 'biaya'),
    ];
  }
  return [
    ...(d.bahan ? [`${d.bahan} bahan masuk ke Gudang`] : []),
    ...(d.stok ? [`Sisa ${d.stok} bahan dicatat sebagai stok awal`] : []),
    ...(hasil?.belum_diisi?.stok ? [`${hasil.belum_diisi.stok} bahan ditandai belum dihitung. Hitung kapan saja lewat Stok Opname`] : []),
    ...(d.takaran ? [`Takaran bawaan terpasang di ${d.takaran} tindakan`] : []),
    ...sisa(biar.bahan, 'bahan'),
  ];
}

export function LayarHasil({ bagian, jawaban, hasil, latar, bukaLatar }) {
  const baris = barisHasil(bagian, jawaban, hasil);
  return (
    <>
      <ul className="siap-hasil">
        {(baris.length ? baris : ['Tidak ada yang perlu diubah']).map((t, i) => <li key={t} style={{ animationDelay: `${0.15 + i * 0.1}s` }}><i aria-hidden="true"><Check size={13} strokeWidth={3} /></i>{t}</li>)}
      </ul>
      {PILIHAN_LATAR[bagian] && <Segmen kecil label="Lihat halaman" nilai={latar} pilihan={PILIHAN_LATAR[bagian]} onUbah={bukaLatar} />}
    </>
  );
}

/* ── Lanjutkan dari tempat terakhir ── */

export function LayarLanjut({ status, bagianKini }) {
  return (
    <ol className="siap-kemajuan">
      {BAGIAN.map((b, i) => {
        const s = status[b.id];
        return (
          <li key={b.id} data-status={s || (b.id === bagianKini ? 'kini' : 'belum')}>
            <i aria-hidden="true">{s === 'selesai' ? <Check size={14} strokeWidth={3} /> : i + 1}</i>
            <b>{b.nama}</b>
            <span>{s === 'selesai' ? 'Tersimpan' : s === 'dilewati' ? 'Dilewati' : b.id === bagianKini ? 'Dilanjutkan dari sini' : 'Belum diisi'}</span>
          </li>
        );
      })}
    </ol>
  );
}

/* ── Ringkasan keempat bagian ── */

export function LayarRingkasan({ jawaban, status, ada, periksa, pergiBagian }) {
  return (
    <>
      <ul className="siap-ringkas">
        {BAGIAN.map((b) => {
          const beres = status[b.id] === 'selesai';
          return (
            <li key={b.id} data-beres={beres || undefined}>
              <i aria-hidden="true">{beres ? <Check size={15} strokeWidth={3} /> : <CircleDashed size={17} />}</i>
              <div><b>{b.nama}</b><p>{beres ? ringkasBagian(b.id, jawaban, ada) : 'Dilewati. Klinik tetap bisa jalan, bagian ini masih kosong.'}</p></div>
              <button type="button" className="siap-btn siap-btn--garis" onClick={() => pergiBagian(b.id)} aria-label={`${beres ? 'Ubah' : 'Isi'} ${b.nama}`}>{beres ? 'Ubah' : 'Isi'}</button>
            </li>
          );
        })}
      </ul>
      {periksa.length > 0 && <p className="siap-ringkas__sisa"><b>{periksa.length} hal</b> perlu Anda periksa nanti. Daftarnya saya tampilkan sesudah ini.</p>}
    </>
  );
}

/* ── Proses akhir ── */

const RENCANA = ['Mencocokkan isian yang sudah tersimpan', 'Menyiapkan jadwal kontrol ulang tiap tindakan', 'Mencatat yang masih perlu diperiksa'];
export function LayarProses({ langkah, beres }) {
  return (
    <ul className="siap-proses" aria-live="polite">
      {RENCANA.map((t, i) => (
        <li key={t} data-beres={i < beres || undefined} data-jalan={i === beres || undefined}>
          <i aria-hidden="true">{i < beres ? <Check size={14} strokeWidth={3} /> : i === beres ? <Loader2 size={16} /> : null}</i>
          <span>{t}{i === 1 && i < beres && langkah?.kontrol_ulang > 0 && <small>{langkah.kontrol_ulang} tindakan</small>}</span>
        </li>
      ))}
    </ul>
  );
}

/* ── Klinik siap ── */

export function LayarSiap({ periksa, buka, onUndang, tim }) {
  const [semua, setSemua] = useState(false);
  const tampil = semua ? periksa : periksa.slice(0, 4);
  return (
    <div className="siap-akhir">
      <section aria-labelledby="siap-tugas">
        <h3 id="siap-tugas">Perlu Anda periksa {periksa.length > 0 && <em><AngkaNaik nilai={periksa.length} /></em>}</h3>
        {periksa.length === 0 ? <p className="siap-akhir__kosong">Semuanya sudah terisi.</p> : (
          <ul>
            {tampil.map((p) => (
              <li key={p.id}><button type="button" onClick={() => buka(p)}><span><b>{p.judul}</b><small>{p.ket}</small></span><ChevronRight size={16} aria-hidden="true" /></button></li>
            ))}
          </ul>
        )}
        {periksa.length > 4 && <button type="button" className="siap-tautan" onClick={() => setSemua((v) => !v)}>{semua ? 'Tampilkan lebih sedikit' : `Lihat ${periksa.length - 4} lagi`}</button>}
      </section>
      <section aria-labelledby="siap-tim">
        <h3 id="siap-tim">Undang tim</h3>
        <div className="siap-undang">
          <span aria-hidden="true"><UserPlus size={20} /></span>
          <p>{tim.length ? <><b>{tim.map((t) => t.nama).join(', ')}</b> sudah ditambahkan.</> : 'Dokter dan resepsionis masuk dengan akunnya sendiri. Jadwal dan aturan gajinya menempel otomatis.'}</p>
          <button type="button" className="siap-btn siap-btn--garis" onClick={onUndang}>{tim.length ? 'Tambah lagi' : 'Tambah anggota tim'}</button>
        </div>
        <h3>Diisi klinik sendiri</h3>
        <ul>
          {TUGAS_SENDIRI.map((t) => (
            <li key={t.id}><button type="button" onClick={() => buka(t)}><span><b>{t.judul}</b><small>{t.ket}</small></span><ChevronRight size={16} aria-hidden="true" /></button></li>
          ))}
        </ul>
      </section>
    </div>
  );
}

/* ── Tambah anggota tim (memakai layanan dan aturan yang sama dengan Pengguna & Akses) ── */

export function LayarUndang({ ada, onSelesai, onBatal }) {
  const [f, setF] = useState({ role: ada.dokter ? 'resepsionis' : 'dokter', full_name: '', email: '', phone: '', password: '' });
  const [galat, setGalat] = useState({});
  const [gagal, setGagal] = useState('');
  const [mengirim, setMengirim] = useState(false);
  const [lihat, setLihat] = useState(false);
  const isi = (k) => (e) => { setF((v) => ({ ...v, [k]: e.target.value })); setGalat((g) => ({ ...g, [k]: undefined })); };
  const kirim = async (e) => {
    e.preventDefault();
    const cek = userManagementSchema.safeParse(f);
    if (!cek.success) { setGalat(Object.fromEntries(cek.error.issues.map((x) => [x.path[0], x.message]))); return; }
    setMengirim(true); setGagal('');
    const r = await userManagementService.createStaffUser(cek.data);
    setMengirim(false);
    if (!r.success) { setGagal(terjemahkanGalat(r.error) || 'Belum berhasil ditambahkan. Coba lagi.'); return; }
    onSelesai({ nama: f.full_name.trim(), peran: f.role });
  };
  return (
    <form className="siap-form" onSubmit={kirim} noValidate>
      <Segmen label="Peran" nilai={f.role} pilihan={[['dokter', 'Dokter'], ['resepsionis', 'Resepsionis']]} onUbah={(role) => setF((v) => ({ ...v, role }))} />
      <Kolom label="Nama lengkap" htmlFor="siap-u-nama" galat={galat.full_name}><input id="siap-u-nama" className="siap-teks" value={f.full_name} onChange={isi('full_name')} autoComplete="off" placeholder={f.role === 'dokter' ? 'drg. Nama Dokter' : 'Nama resepsionis'} /></Kolom>
      <div className="siap-dua">
        <Kolom label="Email" htmlFor="siap-u-email" galat={galat.email}><input id="siap-u-email" type="email" className="siap-teks" value={f.email} onChange={isi('email')} autoComplete="off" placeholder="nama@email.com" /></Kolom>
        <Kolom label="Nomor WhatsApp" htmlFor="siap-u-wa" galat={galat.phone}><input id="siap-u-wa" type="tel" inputMode="tel" className="siap-teks" value={f.phone} onChange={isi('phone')} autoComplete="off" placeholder="0812…" /></Kolom>
      </div>
      <Kolom label="Password sementara" htmlFor="siap-u-pw" galat={galat.password} ket="Minimal 8 karakter, huruf dan angka. Sampaikan langsung kepada orangnya.">
        <span className="siap-sandi">
          <input id="siap-u-pw" type={lihat ? 'text' : 'password'} className="siap-teks" value={f.password} onChange={isi('password')} autoComplete="new-password" />
          <button type="button" onClick={() => setLihat((v) => !v)} aria-label={lihat ? 'Sembunyikan password' : 'Tampilkan password'}>{lihat ? <EyeOff size={17} /> : <Eye size={17} />}</button>
        </span>
      </Kolom>
      {gagal && <p className="siap-galat" role="alert">{gagal}</p>}
      <div className="siap-form__aksi">
        <button type="button" className="siap-btn siap-btn--hantu" onClick={onBatal}>Kembali</button>
        <button type="submit" className="siap-btn siap-btn--utama" disabled={mengirim}>{mengirim ? 'Menambahkan…' : 'Tambahkan'}{!mengirim && <ArrowRight size={16} aria-hidden="true" />}</button>
      </div>
    </form>
  );
}
