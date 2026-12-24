import React, { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { Check, Info, Minus, Plus } from 'lucide-react';
import { bacaAngka, bacaDesimal, tulisAngka } from '../../utils/penyiapanKlinik';

/** Tanda bahwa isian berasal dari Dentiva, bukan dari klinik. */
export const TandaBawaan = ({ teks = 'Bawaan', ket = 'Diisi oleh Dentiva. Boleh Anda ubah.' }) => (
  <span className="siap-tanda" title={ket}>{teks}<span className="sr-only">. {ket}</span></span>
);

export const Catatan = ({ children, nada = 'info', Ikon = Info }) => (
  <div className="siap-catatan" data-nada={nada}><Ikon size={16} aria-hidden="true" /><div>{children}</div></div>
);

/** Kotak pilihan besar. `jenis` radio = satu jawaban, checkbox = boleh beberapa. */
export function Pilihan({ jenis = 'radio', dipilih, onPilih, ikon, judul, ket, tanda, nama, ...sisa }) {
  return (
    <label className="siap-pilih" data-dipilih={dipilih || undefined} {...sisa}>
      <input type={jenis} name={nama} checked={dipilih} onChange={(e) => onPilih(e.target.checked)} />
      {ikon && <span className="siap-pilih__ikon">{ikon}</span>}
      <span className="siap-pilih__teks">
        <span className="siap-pilih__judul">{judul}{tanda}</span>
        {ket && <span className="siap-pilih__ket">{ket}</span>}
      </span>
      <span className="siap-pilih__centang" data-jenis={jenis} aria-hidden="true"><Check size={13} strokeWidth={3} /></span>
    </label>
  );
}

/** Tombol pilihan berjajar (satu jawaban), mis. "per bulan | per tahun". */
export function Segmen({ label, nilai, pilihan, onUbah, kecil = false }) {
  const nama = useId();
  return (
    <div className="siap-segmen" data-kecil={kecil || undefined} role="radiogroup" aria-label={label}>
      {pilihan.map(([v, teks]) => (
        <label key={v} data-dipilih={nilai === v || undefined}>
          <input type="radio" name={nama} checked={nilai === v} onChange={() => onUbah(v)} />
          <span>{teks}</span>
        </label>
      ))}
    </div>
  );
}

/** Centang kecil untuk baris daftar. */
export const Centang = ({ dipilih, onUbah, label }) => (
  <label className="siap-centang" data-dipilih={dipilih || undefined}>
    <input type="checkbox" checked={dipilih} onChange={(e) => onUbah(e.target.checked)} aria-label={label} />
    <span aria-hidden="true"><Check size={13} strokeWidth={3} /></span>
  </label>
);

/**
 * Isian angka: titik ribuan muncul sendiri, papan angka di ponsel, kosong tetap kosong (null).
 * `awalan` mis. "Rp", `akhiran` mis. "pasien". `desimal` mengizinkan koma.
 */
export function IsianAngka({ nilai, onUbah, awalan, akhiran, desimal = false, label, id, placeholder = '', besar = false, galat = false, maks, ...sisa }) {
  const [teks, setTeks] = useState(() => tulisAngka(nilai));
  const ref = useRef(null);
  const kanan = useRef(null); // banyak digit di kanan kursor, supaya kursor tidak meloncat saat titik ribuan muncul
  const baca = desimal ? bacaDesimal : bacaAngka;
  // Nilai diubah dari luar (mis. tombol tambah/kurang atau draf dimuat): samakan teksnya.
  useEffect(() => { setTeks((t) => (baca(t) === (nilai ?? null) ? t : tulisAngka(nilai))); }, [nilai, baca]);
  useLayoutEffect(() => {
    if (kanan.current === null || !ref.current || document.activeElement !== ref.current) return;
    let pos = teks.length;
    for (let sisa = kanan.current; pos > 0 && sisa > 0; pos -= 1) if (/\d/.test(teks[pos - 1])) sisa -= 1;
    kanan.current = null;
    ref.current.setSelectionRange(pos, pos);
  }, [teks]);
  const ganti = (e) => {
    const mentah = e.target.value;
    kanan.current = desimal ? null : mentah.slice(e.target.selectionStart ?? mentah.length).replace(/\D/g, '').length;
    let n = baca(mentah);
    if (n !== null && maks !== undefined && n > maks) n = maks;
    setTeks(desimal && n !== null && n === baca(mentah) ? mentah.replace(/[^\d.,]/g, '') : tulisAngka(n));
    onUbah(n);
  };
  return (
    <span className="siap-isian" data-besar={besar || undefined} data-galat={galat || undefined}>
      {awalan && <span className="siap-isian__awalan" aria-hidden="true">{awalan}</span>}
      <input
        ref={ref} id={id} type="text" inputMode={desimal ? 'decimal' : 'numeric'} autoComplete="off" value={teks} placeholder={placeholder}
        aria-label={label} aria-invalid={galat || undefined} onChange={ganti} onBlur={() => setTeks(tulisAngka(nilai))} {...sisa}
      />
      {akhiran && <span className="siap-isian__akhiran">{akhiran}</span>}
    </span>
  );
}

export function Kolom({ label, ket, children, tanda, htmlFor, galat }) {
  return (
    <div className="siap-kolom">
      <label className="siap-kolom__label" htmlFor={htmlFor}>{label}{tanda}</label>
      {children}
      {galat ? <p className="siap-kolom__galat" role="alert">{galat}</p> : ket && <p className="siap-kolom__ket">{ket}</p>}
    </div>
  );
}

/** Angka besar dengan tombol kurang/tambah. */
export function Penghitung({ nilai, onUbah, label, satuan, langkah = 1, min = 1, maks = 300 }) {
  const geser = (d) => onUbah(Math.min(maks, Math.max(min, (nilai ?? 0) + d)));
  return (
    <div className="siap-hitung">
      <button type="button" onClick={() => geser(-langkah)} disabled={(nilai ?? 0) <= min} aria-label={`Kurangi ${label}`}><Minus size={20} /></button>
      <div>
        <IsianAngka nilai={nilai} onUbah={onUbah} label={label} placeholder="–" maks={maks} besar />
        <span>{satuan}</span>
      </div>
      <button type="button" onClick={() => geser(langkah)} disabled={(nilai ?? 0) >= maks} aria-label={`Tambah ${label}`}><Plus size={20} /></button>
    </div>
  );
}
