import { useEffect, useRef } from 'react';
import { supabase } from '../services/supabase';

/** Jenis akses rekam medis yang sah untuk pencatatan audit UU PDP & Permenkes 24/2022. */
export const JENIS_AKSES_RM = new Set(['lihat', 'cetak', 'ekspor', 'unduh']);

/**
 * Catat akses data sensitif rekam medis pasien melalui RPC `catat_akses_rekam_medis`.
 * Fire-and-forget: tidak pernah melempar error, tidak menampilkan toast,
 * dan tidak boleh mengganggu alur klinis apabila pencatatan gagal.
 *
 * @param {string | null | undefined} patientId
 * @param {'lihat' | 'cetak' | 'ekspor' | 'unduh'} jenis
 */
export function catatAksesRekamMedis(patientId, jenis) {
  if (!patientId || typeof patientId !== 'string' || !patientId.trim()) return;
  if (!JENIS_AKSES_RM.has(jenis)) return;

  try {
    const req = supabase.rpc('catat_akses_rekam_medis', {
      p_patient_id: patientId,
      p_jenis: jenis,
    });
    if (req && typeof req.then === 'function') {
      req.then(() => {}, () => {});
    }
  } catch {
    // Sengaja diabaikan: kegagalan audit akses tidak boleh menghambat layanan klinis.
  }
}

/**
 * Hook ringan untuk mencatat aksi `lihat` saat layar profil/rekam medis dibuka.
 * Tahan terhadap mount ganda React StrictMode: `patientId` yang sama hanya
 * dicatat 1 kali selama komponen terpasang, dan dicatat ulang jika `patientId` berubah.
 *
 * @param {string | null | undefined} patientId
 * @param {boolean} [aktif=true] - Set `false` pada mode simulasi atau saat akses belum sah.
 */
export function useCatatLihatRekamMedis(patientId, aktif = true) {
  const terakhirTercatatRef = useRef(null);

  useEffect(() => {
    if (!aktif || !patientId) return;
    if (terakhirTercatatRef.current === patientId) return;
    terakhirTercatatRef.current = patientId;
    catatAksesRekamMedis(patientId, 'lihat');
  }, [patientId, aktif]);
}
