import React, { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { useAuth } from '../../contexts/AuthContext';
import { penyiapanService } from '../../services/penyiapanService';
import { akunBaru, turSedangJalan } from '../tour/eiraTourState';
import {
  PENYIAPAN_EVENT, sedangJalan, setelGiliran, setelStatusPenyiapan, sudahDitutup, tandaiDitutup, tandaiJalan, tandaiSambutan, usePenyiapan,
} from './penyiapanState';

const JendelaPenyiapan = lazy(() => import('./JendelaPenyiapan'));
const BATAS_TUNGGU = 6000;

/**
 * Menentukan kapan penyiapan klinik tampil.
 * - Otomatis: hanya manajer, akun baru, dan server menyatakan kliniknya masih kosong. Klinik lama tidak diganggu.
 * - Atas permintaan: kapan saja lewat bukaPenyiapan() (kartu dashboard, Pengaturan).
 * Jendelanya sendiri baru diunduh ketika benar-benar dibuka.
 */
export default function PemicuPenyiapan() {
  const { user, userProfile } = useAuth();
  const { pathname } = useLocation();
  const { giliran } = usePenyiapan();
  const [awal, setAwal] = useState(null); // status dari server; ada isinya = jendela terbuka
  const [memuat, setMemuat] = useState(false);
  const [galat, setGalat] = useState('');
  const diperiksa = useRef(null);
  const manajer = userProfile?.role === 'admin';
  const diAdmin = pathname.startsWith('/admin');

  const buka = useCallback((data, cara) => {
    tandaiSambutan(user);
    tandaiJalan(user, true);
    setelGiliran('terbuka');
    setAwal({ ...data, cara });
  }, [user]);

  // Pemeriksaan otomatis, sekali per akun.
  useEffect(() => {
    if (!user || !userProfile || diperiksa.current === user.id) return undefined;
    if (!manajer || !akunBaru(user) || turSedangJalan(user)) {
      diperiksa.current = user.id;
      setelGiliran('bebas');
      return undefined;
    }
    if (!diAdmin) { setelGiliran('ditunda'); return undefined; } // mis. sedang di halaman pembayaran: tunggu sampai kembali
    diperiksa.current = user.id;
    setelGiliran('memeriksa');
    let batal = false;
    let beres = false;
    const batas = setTimeout(() => { batal = true; beres = true; setelGiliran('bebas'); }, BATAS_TUNGGU);
    penyiapanService.ambilStatus().then((r) => {
      if (batal) return;
      beres = true;
      clearTimeout(batas);
      if (!r.success || !r.data.boleh) { setelStatusPenyiapan(r.tersedia === false ? 'tidak-ada' : null); setelGiliran('bebas'); return; }
      setelStatusPenyiapan(r.data.status);
      if (sedangJalan(user)) { buka(r.data, 'teruskan'); return; }
      if (r.data.status === 'berjalan') {
        if (sudahDitutup(user)) setelGiliran('ditunda');
        else buka(r.data, 'lanjutkan');
        return;
      }
      if (r.data.status === 'belum' && r.data.kosong) { buka(r.data, 'baru'); return; }
      setelGiliran('bebas');
    });
    return () => { batal = true; clearTimeout(batas); if (!beres) diperiksa.current = null; };
    // Hanya diulang bila akunnya berganti atau manajer kembali ke halaman klinik.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.id, userProfile?.role, diAdmin]);

  // Dibuka sendiri dari dashboard atau Pengaturan.
  useEffect(() => {
    if (!manajer) return undefined;
    const minta = async () => {
      if (memuat || giliran === 'terbuka') return;
      setMemuat(true);
      setGalat('');
      const r = await penyiapanService.ambilStatus();
      setMemuat(false);
      if (!r.success || !r.data.boleh) { setGalat(r.error || 'Penyiapan hanya untuk akun manajer klinik.'); return; }
      setelStatusPenyiapan(r.data.status);
      buka(r.data, r.data.status === 'belum' ? 'baru' : 'lanjutkan');
    };
    window.addEventListener(PENYIAPAN_EVENT, minta);
    return () => window.removeEventListener(PENYIAPAN_EVENT, minta);
  }, [manajer, memuat, giliran, buka]);

  /** @param {'selesai'|'dilewati'|'berjalan'} status keadaan penyiapan saat jendela ditutup */
  const tutup = useCallback((status) => {
    tandaiJalan(user, false);
    setelStatusPenyiapan(status);
    if (status === 'berjalan') tandaiDitutup(user);
    setAwal(null);
    setelGiliran(status === 'berjalan' ? 'ditunda' : 'bebas');
  }, [user]);

  if (!manajer) return null;
  if (galat) {
    return (
      <div role="alert" className="fixed bottom-20 left-1/2 z-[70] flex w-[min(28rem,calc(100vw-2rem))] -translate-x-1/2 items-start gap-3 rounded-2xl border border-border bg-card p-4 text-sm text-text-primary shadow-xl md:bottom-6">
        <span className="flex-1">{galat}</span>
        <button type="button" className="font-semibold text-accent-primary" onClick={() => setGalat('')}>Tutup</button>
      </div>
    );
  }
  if (!awal) return null;
  return (
    <Suspense fallback={null}>
      <JendelaPenyiapan awal={awal} onTutup={tutup} />
    </Suspense>
  );
}
