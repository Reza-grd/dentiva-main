import React, { useMemo, useState } from 'react';
import { BadgeCheck, ChevronDown } from 'lucide-react';
import { LAYANAN } from '../../data/penyiapan/layanan';
import { bahanTampil, tindakanTampil } from '../../utils/penyiapanKlinik';
import IkonLayanan from './IkonLayanan';
import { Catatan, Centang, IsianAngka, Pilihan, TandaBawaan } from './Isian';

export function LayarLayanan({ jawaban, ubah }) {
  const alih = (id) => ubah({ layanan: jawaban.layanan.includes(id) ? jawaban.layanan.filter((x) => x !== id) : LAYANAN.map((l) => l.id).filter((x) => x === id || jawaban.layanan.includes(x)) });
  const jumlah = useMemo(() => ({
    tindakan: tindakanTampil(jawaban).reduce((s, g) => s + g.sering.length + g.lain.length, 0),
    bahan: bahanTampil(jawaban).reduce((s, g) => s + g.bahan.length, 0),
  }), [jawaban]);
  return (
    <>
      <div className="siap-layanan" role="group" aria-label="Layanan klinik">
        {LAYANAN.map((l) => (
          <Pilihan key={l.id} jenis="checkbox" dipilih={jawaban.layanan.includes(l.id)} onPilih={() => alih(l.id)} ikon={<IkonLayanan id={l.id} />} judul={l.nama} ket={l.ket} />
        ))}
      </div>
      {jawaban.layanan.length > 0 && (
        <Catatan><b>{jumlah.tindakan} tindakan dan {jumlah.bahan} bahan</b> yang cocok saya siapkan untuk Anda periksa.</Catatan>
      )}
    </>
  );
}

function BarisTindakan({ t, ubahTindakan }) {
  if (t.sudahAda) {
    return <li className="siap-tindakan" data-ada="true"><span className="siap-tindakan__nama">{t.nama_treatment}</span><span className="siap-tindakan__ada">Sudah ada</span></li>;
  }
  const kosong = t.pakai && t.harga === null;
  return (
    <li className="siap-tindakan" data-mati={!t.pakai || undefined}>
      <Centang dipilih={t.pakai} onUbah={(pakai) => ubahTindakan(t.kode, { pakai })} label={`Pakai ${t.nama_treatment}`} />
      <span className="siap-tindakan__nama">
        {t.nama_treatment}
        {t.pakai && (t.hargaContoh ? <TandaBawaan teks="Harga contoh" ket="Contoh dari Dentiva. Cocokkan dengan harga klinik Anda." /> : <span className="siap-tanda" data-nada="baik">Harga Anda</span>)}
      </span>
      <IsianAngka
        nilai={t.harga} awalan="Rp" label={`Harga ${t.nama_treatment}`} disabled={!t.pakai} galat={kosong} placeholder="Isi harga"
        onUbah={(harga) => ubahTindakan(t.kode, { harga, diperiksa: true })}
      />
    </li>
  );
}

function KelompokTindakan({ g, ubahTindakan, ubahBanyak }) {
  const [buka, setBuka] = useState(false);
  const semua = [...g.sering, ...g.lain].filter((t) => !t.sudahAda);
  const contoh = semua.filter((t) => t.pakai && t.hargaContoh);
  const lainPakai = g.lain.filter((t) => t.pakai && !t.sudahAda).length;
  return (
    <section className="siap-kelompok" aria-label={g.nama}>
      <header>
        <span className="siap-kelompok__ikon"><IkonLayanan id={g.id} size={20} /></span>
        <h3>{g.nama}</h3>
        {contoh.length > 0
          ? <button type="button" className="siap-tautan" onClick={() => ubahBanyak(contoh)}><BadgeCheck size={15} aria-hidden="true" /> Harganya sudah cocok</button>
          : semua.length > 0 && <span className="siap-kelompok__beres"><BadgeCheck size={15} aria-hidden="true" /> Sudah diperiksa</span>}
      </header>
      <ul>{g.sering.map((t) => <BarisTindakan key={t.kode} t={t} ubahTindakan={ubahTindakan} />)}</ul>
      {g.lain.length > 0 && (
        <>
          <button type="button" className="siap-lipat" aria-expanded={buka} onClick={() => setBuka((v) => !v)}>
            <span>{buka ? 'Sembunyikan tindakan lain' : <><b>{lainPakai} tindakan lain</b> ikut disiapkan dengan harga contoh</>}</span>
            <ChevronDown size={16} aria-hidden="true" />
          </button>
          {buka && <ul>{g.lain.map((t) => <BarisTindakan key={t.kode} t={t} ubahTindakan={ubahTindakan} />)}</ul>}
        </>
      )}
    </section>
  );
}

export function LayarHarga({ jawaban, ubah, ada }) {
  const grup = tindakanTampil(jawaban, ada);
  const adaLama = grup.flatMap((g) => [...g.sering, ...g.lain]).filter((t) => t.sudahAda).length;
  const ubahTindakan = (kode, isi) => ubah((j) => ({ tindakan: { ...j.tindakan, [kode]: { ...j.tindakan[kode], ...isi } } }));
  const ubahBanyak = (daftar) => ubah((j) => ({ tindakan: { ...j.tindakan, ...Object.fromEntries(daftar.map((t) => [t.kode, { ...j.tindakan[t.kode], diperiksa: true }])) } }));
  return (
    <>
      <Catatan nada="waspada">Semua harga di bawah adalah <b>contoh</b>, bukan harga pasar. Ganti dengan harga klinik Anda. Yang belum sempat diperiksa akan saya ingatkan lagi.</Catatan>
      {adaLama > 0 && <Catatan>{adaLama} tindakan sudah ada di klinik Anda. Harganya tidak saya ubah.</Catatan>}
      {grup.map((g) => <KelompokTindakan key={g.id} g={g} ubahTindakan={ubahTindakan} ubahBanyak={ubahBanyak} />)}
    </>
  );
}
