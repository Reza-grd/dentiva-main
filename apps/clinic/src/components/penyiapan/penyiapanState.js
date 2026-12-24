import { useSyncExternalStore } from 'react';

/**
 * Keadaan ringan penyiapan klinik, dipisah dari jendelanya supaya MainLayout, tur Eira, popup paket, dan kartu
 * dashboard tidak ikut memuat seluruh isi penyiapan.
 *
 * Urutan sambutan: penyiapan → tur → pilihan paket. Tur dan popup paket menunggu sampai `giliran` = 'bebas'.
 *   memeriksa : belum diketahui apakah penyiapan perlu tampil (khusus manajer)
 *   terbuka   : jendela penyiapan sedang tampil
 *   ditunda   : penyiapan ditutup sebelum selesai; tur menunggu sampai selesai atau dilewati
 *   bebas     : tidak ada penyiapan yang perlu ditunggu
 */
let keadaan = { giliran: 'memeriksa', status: null, versiLatar: 0 };
const pendengar = new Set();
const ubah = (isi) => {
  keadaan = { ...keadaan, ...isi };
  pendengar.forEach((f) => f());
};
const daftar = (f) => { pendengar.add(f); return () => pendengar.delete(f); };

export const bacaPenyiapan = () => keadaan;
export const setelGiliran = (giliran) => { if (keadaan.giliran !== giliran) ubah({ giliran }); };
export const setelStatusPenyiapan = (status) => { if (keadaan.status !== status) ubah({ status }); };
/** Halaman di belakang jendela dimuat ulang supaya data yang baru disimpan langsung terlihat. */
export const segarkanLatar = () => ubah({ versiLatar: keadaan.versiLatar + 1 });

export const usePenyiapan = () => useSyncExternalStore(daftar, bacaPenyiapan, bacaPenyiapan);

export const PENYIAPAN_EVENT = 'dentiva:penyiapan';
/** Buka penyiapan dari dashboard atau Pengaturan. */
export const bukaPenyiapan = () => window.dispatchEvent(new CustomEvent(PENYIAPAN_EVENT));

/* ── Catatan per sesi masuk (sessionStorage): jangan muncul lagi sesudah ditutup, dan teruskan sesudah muat ulang ── */
const KUNCI_JALAN = 'dentiva-penyiapan-jalan';
const KUNCI_TUTUP = 'dentiva-penyiapan-tutup';
const KUNCI_SAMBUTAN = 'dentiva-sambutan-sesi';
const sesi = (user) => `${user?.id || ''}:${user?.last_sign_in_at || ''}`;
const baca = (k) => { try { return sessionStorage.getItem(k); } catch { return null; } };
const tulis = (k, v) => { try { if (v === null) sessionStorage.removeItem(k); else sessionStorage.setItem(k, v); } catch { /* penyimpanan dimatikan */ } };

export const sedangJalan = (user) => baca(KUNCI_JALAN) === user?.id;
export const tandaiJalan = (user, jalan) => tulis(KUNCI_JALAN, jalan ? user?.id || null : null);
export const sudahDitutup = (user) => baca(KUNCI_TUTUP) === sesi(user);
export const tandaiDitutup = (user) => tulis(KUNCI_TUTUP, sesi(user));

/** Penyiapan atau tur sudah tampil pada sesi masuk ini → popup paket menyusul di sesi masuk berikutnya. */
export const sambutanSudahTampil = (user) => baca(KUNCI_SAMBUTAN) === sesi(user);
export const tandaiSambutan = (user) => tulis(KUNCI_SAMBUTAN, sesi(user));
