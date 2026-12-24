import React, { useState } from 'react';
import {
  Banknote, Building2, Coins, Droplets, FileText, HandCoins, Megaphone, Percent, Plus, ShieldCheck, Sparkles, Stethoscope, Trash2, UserRound, Wifi, Wrench, X, Zap,
} from 'lucide-react';
import { POS_BIAYA } from '../../data/penyiapan/biaya';
import {
  biayaPerBulan, contohFeeDokter, contohGajiStaf, CONTOH, miripGaji, pasienSebulan, ringkasBiaya, rupiah,
} from '../../utils/penyiapanKlinik';
import { Catatan, Centang, IsianAngka, Kolom, Pilihan, Segmen } from './Isian';

const IKON_BIAYA = {
  sewa: Building2, listrik: Zap, air: Droplets, internet: Wifi, kebersihan: Sparkles, pemeliharaan: Wrench, pemasaran: Megaphone, asuransi: ShieldCheck, administrasi: FileText,
};
const PERIODE = [['bulan', 'per bulan'], ['tahun', 'per tahun']];

function BarisBiaya({ Ikon, nama, ket, isi, bolehTahunan, onUbah, onHapus }) {
  const perBulan = biayaPerBulan(isi.nominal ?? null, isi.periode);
  return (
    <li className="siap-biaya" data-dipilih={isi.pakai || undefined}>
      <div className="siap-biaya__atas">
        {onHapus ? <button type="button" className="siap-hapus" onClick={onHapus} aria-label={`Hapus ${nama}`}><Trash2 size={16} /></button>
          : <Centang dipilih={Boolean(isi.pakai)} onUbah={(pakai) => onUbah({ pakai })} label={nama} />}
        <span className="siap-biaya__ikon" aria-hidden="true"><Ikon size={17} /></span>
        <span className="siap-biaya__nama"><b>{nama}</b>{ket && <small>{ket}</small>}</span>
        <IsianAngka nilai={isi.nominal ?? null} awalan="Rp" placeholder="Belum diisi" label={`${nama}, nominal ${isi.periode === 'tahun' ? 'per tahun' : 'per bulan'}`} onUbah={(nominal) => onUbah({ nominal, ...(nominal !== null ? { pakai: true } : {}) })} />
      </div>
      {bolehTahunan && isi.pakai && (
        <div className="siap-biaya__bawah">
          <Segmen kecil label={`Dibayar ${nama}`} nilai={isi.periode || 'bulan'} pilihan={PERIODE} onUbah={(periode) => onUbah({ periode })} />
          {isi.periode === 'tahun' && perBulan !== null && <span>= <b>{rupiah(perBulan)}</b> per bulan</span>}
        </div>
      )}
    </li>
  );
}

export function LayarBiaya({ jawaban, ubah }) {
  const [nama, setNama] = useState('');
  const [galat, setGalat] = useState('');
  const { total, kosong } = ringkasBiaya(jawaban);
  const ubahBiaya = (id, isi) => ubah((j) => ({ biaya: { ...j.biaya, [id]: { ...j.biaya[id], ...isi } } }));
  const ubahLain = (id, isi) => ubah((j) => ({ biayaLain: j.biayaLain.map((x) => (x.id === id ? { ...x, ...isi } : x)) }));
  const tambah = (e) => {
    e.preventDefault();
    const n = nama.trim();
    if (n.length < 2) { setGalat('Tulis nama biayanya dulu.'); return; }
    if (miripGaji(n)) { setGalat('Gaji, honor, dan tunjangan diisi di layar berikutnya. Kalau ditulis di sini juga, nilainya terhitung dua kali.'); return; }
    if ([...POS_BIAYA, ...jawaban.biayaLain].some((x) => x.nama.toLowerCase() === n.toLowerCase())) { setGalat(`${n} sudah ada di daftar.`); return; }
    ubah((j) => ({ biayaLain: [...j.biayaLain, { id: `lain-${Date.now()}`, nama: n, nominal: null, periode: 'bulan' }] }));
    setNama(''); setGalat('');
  };
  return (
    <>
      <ul className="siap-daftar-biaya">
        {POS_BIAYA.map((p) => (
          <BarisBiaya key={p.id} Ikon={IKON_BIAYA[p.id] || Coins} nama={p.nama} ket={p.ket} bolehTahunan={p.bolehTahunan} isi={jawaban.biaya[p.id] || {}} onUbah={(isi) => ubahBiaya(p.id, isi)} />
        ))}
        {jawaban.biayaLain.map((x) => (
          <BarisBiaya
            key={x.id} Ikon={Coins} nama={x.nama} bolehTahunan isi={{ ...x, pakai: true }}
            onUbah={(isi) => { const { pakai: _pakai, ...sisa } = isi; ubahLain(x.id, sisa); }}
            onHapus={() => ubah((j) => ({ biayaLain: j.biayaLain.filter((y) => y.id !== x.id) }))}
          />
        ))}
      </ul>
      <form className="siap-tambah" onSubmit={tambah}>
        <label htmlFor="siap-biaya-lain">Ada biaya bulanan lain?</label>
        <div>
          <input id="siap-biaya-lain" className="siap-teks" value={nama} maxLength={80} placeholder="Misalnya: iuran keamanan" aria-invalid={galat ? true : undefined} onChange={(e) => { setNama(e.target.value); setGalat(''); }} />
          <button type="submit" className="siap-btn siap-btn--garis"><Plus size={16} aria-hidden="true" /> Tambah</button>
        </div>
        {galat && <p className="siap-kolom__galat" role="alert">{galat}</p>}
      </form>
      <div className="siap-total" aria-live="polite">
        <span>Total per bulan{kosong.length > 0 && <small>{kosong.length} biaya belum ada nominalnya, belum ikut dihitung</small>}</span>
        <b>{rupiah(total)}</b>
      </div>
      <Catatan>Gaji tidak perlu ditulis di sini. Gaji diisi sesudah ini supaya tidak terhitung dua kali.</Catatan>
    </>
  );
}

const TIM = [
  ['perawat', 'Perawat gigi', 'Membantu di ruang periksa', HandCoins],
  ['resepsionis', 'Resepsionis', 'Pendaftaran dan kasir', UserRound],
  ['dokter', 'Dokter lain', 'Ikut praktik dan dibayar klinik', Stethoscope],
];
export function LayarTim({ jawaban, ubah }) {
  const alih = (id) => ubah({ tim: jawaban.tim.includes(id) ? jawaban.tim.filter((x) => x !== id) : [...jawaban.tim, id] });
  return (
    <>
      <div className="siap-daftar-pilih" role="group" aria-label="Yang membantu di klinik">
        {TIM.map(([id, judul, ket, Ikon]) => <Pilihan key={id} jenis="checkbox" dipilih={jawaban.tim.includes(id)} onPilih={() => alih(id)} ikon={<Ikon size={22} />} judul={judul} ket={ket} />)}
      </div>
      <Catatan>{jawaban.tim.length ? 'Berikutnya saya tanyakan gajinya satu per satu.' : 'Bekerja sendiri? Langsung lanjut saja, tidak ada gaji yang perlu diisi.'}</Catatan>
    </>
  );
}

const SKEMA = [
  ['persen', 'Persentase tindakan', 'Dibayar dari tindakan yang dikerjakan', Percent],
  ['tetap', 'Gaji tetap', 'Jumlahnya sama setiap bulan', Banknote],
  ['keduanya', 'Gaji tetap dan persentase', 'Ada gaji pokok, ditambah persentase', HandCoins],
];

function ContohFee({ isian }) {
  const c = contohFeeDokter(isian);
  if (!c) return null;
  return (
    <figure className="siap-contoh">
      <figcaption>Contoh hitungan <span>bukan angka klinik Anda</span></figcaption>
      <ol>
        <li><span>Tindakan</span><b>{rupiah(c.harga)}</b></li>
        {c.potongan > 0 && <li data-tanda="−"><span>Bahan dan lab</span><b>{rupiah(c.potongan)}</b></li>}
        <li data-tanda="×"><span>Persentase dokter</span><b>{String(c.persen).replace('.', ',')}%</b></li>
        <li data-tanda="=" data-hasil="true"><span>Untuk dokter</span><b>{rupiah(c.fee)}</b></li>
      </ol>
    </figure>
  );
}

export function LayarGajiDokter({ jawaban, ubah }) {
  const g = jawaban.gaji.dokter;
  const ganti = (isi) => ubah((j) => ({ gaji: { ...j.gaji, dokter: { ...j.gaji.dokter, ...isi } } }));
  const pakaiFee = g.skema === 'persen' || g.skema === 'keduanya';
  const pakaiGaji = g.skema === 'tetap' || g.skema === 'keduanya';
  return (
    <>
      <div className="siap-daftar-pilih" role="radiogroup" aria-label="Cara dokter dibayar">
        {SKEMA.map(([id, judul, ket, Ikon]) => <Pilihan key={id} nama="skema" dipilih={g.skema === id} onPilih={() => ganti({ skema: id })} ikon={<Ikon size={21} />} judul={judul} ket={ket} />)}
      </div>
      {g.skema && (
        <div className="siap-rinci" key={g.skema}>
          {pakaiGaji && <Kolom label="Gaji per bulan" htmlFor="siap-gaji-dokter"><IsianAngka id="siap-gaji-dokter" nilai={g.gaji} awalan="Rp" placeholder="Belum diisi" onUbah={(gaji) => ganti({ gaji })} /></Kolom>}
          {pakaiFee && (
            <>
              <Kolom label="Berapa persen untuk dokter?" htmlFor="siap-persen"><IsianAngka id="siap-persen" nilai={g.persen} desimal maks={100} akhiran="%" placeholder="Belum diisi" onUbah={(persen) => ganti({ persen })} /></Kolom>
              <div className="siap-kolom">
                <span className="siap-kolom__label" id="siap-potong">Biaya bahan dan lab dipotong dulu?</span>
                <Segmen label="Biaya bahan dan lab dipotong dulu?" nilai={g.potong === false ? 'tidak' : 'ya'} pilihan={[['ya', 'Ya, dipotong dulu'], ['tidak', 'Tidak, dari harga penuh']]} onUbah={(v) => ganti({ potong: v === 'ya' })} />
              </div>
              <ContohFee isian={g} />
            </>
          )}
        </div>
      )}
      <Catatan>Berlaku untuk semua dokter yang Anda tambahkan. Bila ada yang berbeda, ubah nanti di Penggajian & Fee. {pakaiFee && 'Persentase dihitung dari uang yang sudah dibayar pasien.'}</Catatan>
    </>
  );
}

const SEBUTAN = { perawat: 'perawat', resepsionis: 'resepsionis' };
export function LayarGajiStaf({ jawaban, ubah, peran }) {
  const g = jawaban.gaji[peran];
  const sebutan = SEBUTAN[peran];
  const ganti = (isi) => ubah((j) => ({ gaji: { ...j.gaji, [peran]: { ...j.gaji[peran], ...isi } } }));
  const tambahan = g.tambahan || 'tidak';
  const sebulan = pasienSebulan(jawaban.pasien, jawaban.jam.hari.length) || CONTOH.tindakanSebulan;
  const c = contohGajiStaf(g, sebulan);
  return (
    <>
      <Segmen label={`Ada ${sebutan}?`} nilai={g.ada} pilihan={[['ada', `Ada ${sebutan}`], ['tidak', 'Tidak ada']]} onUbah={(ada) => ganti({ ada })} />
      {g.ada === 'ada' && (
        <div className="siap-rinci">
          <Kolom label="Gaji per bulan" htmlFor="siap-gaji-staf"><IsianAngka id="siap-gaji-staf" nilai={g.gaji} awalan="Rp" placeholder="Belum diisi" onUbah={(gaji) => ganti({ gaji })} /></Kolom>
          <div className="siap-kolom">
            <span className="siap-kolom__label">Ada tambahan di luar gaji?</span>
            <Segmen label="Tambahan di luar gaji" nilai={tambahan} pilihan={[['tidak', 'Tidak'], ['pasien', 'Per pasien'], ['tindakan', 'Per tindakan']]} onUbah={(v) => ganti({ tambahan: v })} />
          </div>
          {tambahan !== 'tidak' && <Kolom label={`Tambahan untuk setiap ${tambahan}`} htmlFor="siap-tambahan"><IsianAngka id="siap-tambahan" nilai={g.nominal} awalan="Rp" placeholder="Belum diisi" onUbah={(nominal) => ganti({ nominal })} /></Kolom>}
          {c && c.jenis && (
            <figure className="siap-contoh">
              <figcaption>Contoh sebulan <span>dengan {c.kali.toLocaleString('id-ID')} {c.jenis}</span></figcaption>
              <ol>
                <li><span>Gaji</span><b>{rupiah(c.gaji)}</b></li>
                <li data-tanda="+"><span>{c.kali.toLocaleString('id-ID')} {c.jenis} × {rupiah(c.nominal)}</span><b>{rupiah(c.tambahan)}</b></li>
                <li data-tanda="=" data-hasil="true"><span>Diterima</span><b>{rupiah(c.total)}</b></li>
              </ol>
            </figure>
          )}
        </div>
      )}
      <Catatan Ikon={g.ada === 'tidak' ? X : undefined}>
        {g.ada === 'tidak' ? `Tidak ada gaji ${sebutan} yang dihitung. Bisa ditambahkan nanti di Penggajian & Fee.`
          : `Berlaku untuk semua ${sebutan}. Bila ada yang berbeda, ubah nanti di Penggajian & Fee.`}
      </Catatan>
    </>
  );
}
