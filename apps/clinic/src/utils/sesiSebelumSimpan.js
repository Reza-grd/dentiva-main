import { supabase } from '../services/supabase';

/**
 * Pastikan sesi masih hidup dan milik akun yang membuka form SEBELUM menyimpan.
 *
 * Uji SATUSEHAT 22 Des 2026: keluar di satu tab/perangkat mencabut sesi lain; tab yang
 * masih terbuka baru tahu saat /auth/v1/user membalas 403 di tengah penyimpanan RM,
 * sehingga sebagian data tersimpan dan sebagian gagal. Pemeriksaan ini menghentikan
 * penyimpanan lebih awal dengan pesan yang jelas.
 *
 * Galat jaringan sementara TIDAK memblokir (alur simpan menangani galatnya sendiri).
 *
 * @param {string|null|undefined} userIdForm id pengguna saat form dibuka (userProfile.id)
 * @returns {Promise<{ ok: true } | { ok: false, alasan: 'berakhir'|'berganti', pesan: string }>}
 */
export async function periksaSesiSebelumSimpan(userIdForm, klien = supabase) {
  const auth = klien?.auth;
  if (!auth || typeof auth.getUser !== 'function') return { ok: true };
  let hasil;
  try {
    hasil = await auth.getUser();
  } catch {
    return { ok: true };
  }
  const error = hasil?.error;
  const idSesi = hasil?.data?.user?.id || null;
  if (error) {
    const sementara = error.name === 'AuthRetryableFetchError' || error.status === 0 || (error.status >= 500);
    if (sementara) return { ok: true };
    return {
      ok: false,
      alasan: 'berakhir',
      pesan: 'Sesi Anda sudah berakhir (mungkin keluar dari tab atau perangkat lain). Data BELUM disimpan — jangan tutup halaman ini, masuk ulang di tab baru, lalu simpan kembali.',
    };
  }
  if (!idSesi) {
    return {
      ok: false,
      alasan: 'berakhir',
      pesan: 'Sesi Anda sudah berakhir (mungkin keluar dari tab atau perangkat lain). Data BELUM disimpan — jangan tutup halaman ini, masuk ulang di tab baru, lalu simpan kembali.',
    };
  }
  if (userIdForm && idSesi !== userIdForm) {
    return {
      ok: false,
      alasan: 'berganti',
      pesan: 'Akun yang masuk sudah berganti di tab lain. Data BELUM disimpan — muat ulang halaman dan masuk dengan akun yang benar.',
    };
  }
  return { ok: true };
}
