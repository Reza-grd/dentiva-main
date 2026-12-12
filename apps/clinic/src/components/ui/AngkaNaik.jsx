import React, { useLayoutEffect, useState } from 'react';
import { gerakDikurangi, uiHalus } from '../../utils/gerak';

const DURASI = 400;
const POLA = /^(\D*)(\d{1,3}(?:\.\d{3})*|\d+)$/; // "248", "1.250", "Rp 3.100.000"

/**
 * Angka yang naik halus sekali saat pertama tampil, hanya pada tampilan halus.
 * Nilai yang bukan angka bulat positif (mis. "-", "-Rp 5.000", "12,5%") langsung ditampilkan.
 * Jangan dipakai untuk angka di kasir atau formulir medis.
 */
export default function AngkaNaik({ nilai }) {
  const [sementara, setSementara] = useState(null);

  useLayoutEffect(() => {
    const cocok = POLA.exec(String(nilai ?? ''));
    const akhir = cocok && !cocok[1].includes('-') ? Number(cocok[2].replace(/\./g, '')) : 0;
    if (!akhir || !uiHalus() || gerakDikurangi() || document.visibilityState !== 'visible') return undefined;

    const mulai = performance.now();
    let bingkai = 0;
    const langkah = (kini) => {
      const x = Math.min(1, Math.max(0, (kini - mulai) / DURASI));
      if (x >= 1) { setSementara(null); return; }
      setSementara(cocok[1] + Math.round(akhir * (1 - (1 - x) ** 3)).toLocaleString('id-ID'));
      bingkai = requestAnimationFrame(langkah);
    };
    setSementara(`${cocok[1]}0`);
    bingkai = requestAnimationFrame(langkah);
    // Tab yang disembunyikan menghentikan requestAnimationFrame: pastikan nilai asli tetap tampil.
    const jaga = setTimeout(() => { cancelAnimationFrame(bingkai); setSementara(null); }, DURASI + 200);
    return () => { cancelAnimationFrame(bingkai); clearTimeout(jaga); };
    // Sengaja hanya saat pertama tampil; pembaruan berikutnya langsung memakai nilai baru.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return <>{sementara ?? nilai}</>;
}
