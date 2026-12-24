import React from 'react';
import { Check, Phone, Store, User, Users, UsersRound } from 'lucide-react';
import { HARI_PANJANG, HARI_PENDEK, UKURAN, URUTAN_HARI, pasienSebulan, ringkasJam } from '../../utils/penyiapanKlinik';
import { Catatan, Kolom, Penghitung, Pilihan, TandaBawaan } from './Isian';

const Terisi = ({ Ikon, label, nilai }) => (
  <li><span className="siap-terisi__ikon" aria-hidden="true"><Ikon size={17} /></span><span><small>{label}</small><b>{nilai}</b></span><Check size={16} aria-label="Sudah terisi" /></li>
);

export function LayarAlamat({ jawaban, ubah, ada }) {
  return (
    <>
      <ul className="siap-terisi">
        {ada.nama && <Terisi Ikon={Store} label="Nama klinik" nilai={ada.nama} />}
        {ada.telepon && <Terisi Ikon={Phone} label="Telepon" nilai={ada.telepon} />}
      </ul>
      {ada.alamat ? (
        <Kolom label="Alamat" ket="Sudah terisi, jadi tidak diubah dari sini. Ubah di Pengaturan, Profil Klinik.">
          <p className="siap-tetap">{ada.alamat}</p>
        </Kolom>
      ) : (
        <Kolom label="Alamat lengkap" htmlFor="siap-alamat">
          <textarea
            id="siap-alamat" className="siap-teks" rows={3} maxLength={300} value={jawaban.alamat} autoComplete="street-address"
            onChange={(e) => ubah({ alamat: e.target.value })} placeholder="Jalan dan nomor, kecamatan, kota"
          />
        </Kolom>
      )}
      {!ada.telepon && (
        <Kolom label="Nomor telepon klinik" htmlFor="siap-telepon">
          <input
            id="siap-telepon" className="siap-teks" type="tel" inputMode="tel" maxLength={20} value={jawaban.telepon} autoComplete="tel"
            onChange={(e) => ubah({ telepon: e.target.value.replace(/[^\d+ -]/g, '') })} placeholder="0812…"
          />
        </Kolom>
      )}
    </>
  );
}

export function LayarJam({ jawaban, ubah }) {
  const { jam } = jawaban;
  const ganti = (isi) => ubah({ jam: { ...jam, ...isi, diubah: true } });
  const alihHari = (h) => ganti({ hari: jam.hari.includes(h) ? jam.hari.filter((x) => x !== h) : [...jam.hari, h] });
  const berbeda = Object.keys(jam.beda || {}).length > 0;
  const buka = URUTAN_HARI.filter((h) => jam.hari.includes(h));
  const jamHari = (h) => jam.beda?.[h] || { mulai: jam.mulai, selesai: jam.selesai };
  return (
    <>
      <fieldset className="siap-hari">
        <legend>Hari buka {!jam.diubah && <TandaBawaan />}</legend>
        <div>
          {URUTAN_HARI.map((h) => (
            <label key={h} data-dipilih={jam.hari.includes(h) || undefined}>
              <input type="checkbox" checked={jam.hari.includes(h)} onChange={() => alihHari(h)} aria-label={HARI_PANJANG[h]} />
              <span aria-hidden="true">{HARI_PENDEK[h]}</span>
            </label>
          ))}
        </div>
      </fieldset>
      <div className="siap-jam">
        <Kolom label="Buka" htmlFor="siap-buka"><input id="siap-buka" type="time" className="siap-teks" value={jam.mulai} onChange={(e) => ganti({ mulai: e.target.value })} /></Kolom>
        <span aria-hidden="true">–</span>
        <Kolom label="Tutup" htmlFor="siap-tutup"><input id="siap-tutup" type="time" className="siap-teks" value={jam.selesai} onChange={(e) => ganti({ selesai: e.target.value })} /></Kolom>
      </div>
      <label className="siap-sakelar">
        <input
          type="checkbox" checked={berbeda} disabled={!buka.length}
          onChange={(e) => ganti({ beda: e.target.checked ? { [buka[buka.length - 1]]: { mulai: jam.mulai, selesai: jam.selesai } } : {} })}
        />
        <i aria-hidden="true" />
        <span>Ada hari yang jamnya berbeda</span>
      </label>
      {berbeda && (
        <ul className="siap-beda">
          {buka.map((h) => (
            <li key={h} data-beda={jam.beda?.[h] ? true : undefined}>
              <span>{HARI_PANJANG[h]}</span>
              {['mulai', 'selesai'].map((k) => (
                <input
                  key={k} type="time" className="siap-teks" value={jamHari(h)[k]} aria-label={`${HARI_PANJANG[h]}, jam ${k === 'mulai' ? 'buka' : 'tutup'}`}
                  onChange={(e) => ganti({ beda: { ...jam.beda, [h]: { ...jamHari(h), [k]: e.target.value } } })}
                />
              ))}
            </li>
          ))}
        </ul>
      )}
      <Catatan><b>{ringkasJam(jam)}.</b> Berlaku untuk semua dokter, termasuk yang ditambahkan nanti. Setiap dokter tetap bisa dibedakan di Jadwal Dokter.</Catatan>
    </>
  );
}

const IKON_UKURAN = { sendiri: User, kecil: Users, besar: UsersRound };
export function LayarUkuran({ jawaban, ubah }) {
  return (
    <div className="siap-daftar-pilih" role="radiogroup" aria-label="Ukuran klinik">
      {UKURAN.map((u) => {
        const Ikon = IKON_UKURAN[u.id];
        return <Pilihan key={u.id} nama="ukuran" dipilih={jawaban.ukuran === u.id} onPilih={() => ubah({ ukuran: u.id })} ikon={<Ikon size={22} />} judul={u.nama} ket={u.ket} />;
      })}
    </div>
  );
}

export function LayarPasien({ jawaban, ubah }) {
  const sebulan = pasienSebulan(jawaban.pasien, jawaban.jam.hari.length);
  return (
    <>
      <Penghitung nilai={jawaban.pasien} onUbah={(n) => ubah({ pasien: n || null })} label="perkiraan pasien per hari" satuan="pasien per hari" />
      <div className="siap-cepat" aria-label="Pilihan cepat">
        {[5, 10, 15, 20, 30].map((n) => (
          <button key={n} type="button" data-dipilih={jawaban.pasien === n || undefined} onClick={() => ubah({ pasien: n })}>{n}</button>
        ))}
        <button type="button" data-dipilih={jawaban.pasien === null || undefined} onClick={() => ubah({ pasien: null })}>Belum tahu</button>
      </div>
      <Catatan>
        {sebulan ? <><b>Sekitar {sebulan.toLocaleString('id-ID')} pasien sebulan.</b> Angka ini membagi sewa, listrik, dan biaya lain ke tiap tindakan.</>
          : 'Tidak apa-apa bila belum tahu. Biaya bulanan belum bisa dibagi ke tiap tindakan sampai angka ini diisi.'}
      </Catatan>
    </>
  );
}
