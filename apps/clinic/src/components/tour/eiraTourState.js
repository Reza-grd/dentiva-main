/**
 * Konstanta dan helper ringan untuk status tur pengenalan Eira.
 * Dipisah dari EiraTour.jsx dan tourSteps.js agar TopBar, PilihPaketModal,
 * dan DentiGuideWidget tidak menarik seluruh bundel tur + maskot secara statis.
 */
export const TUR_VERSI = 2;
export const TUR_EVENT = 'dentiva:tur';
/** `langsung: true` = lompati sambutan (Eira sudah berkenalan, mis. sesudah penyiapan klinik). */
export const mulaiTur = (opsi = {}) => window.dispatchEvent(new CustomEvent(TUR_EVENT, { detail: { langsung: opsi?.langsung === true } }));
/** Catat bahwa pengguna memilih tidak ikut tur sekarang, sehingga tidak ditawarkan lagi otomatis. */
export const TUR_LEWATI_EVENT = 'dentiva:tur-lewati';
export const lewatiTur = () => window.dispatchEvent(new CustomEvent(TUR_LEWATI_EVENT));

export const KUNCI_JALAN = 'dentiva-tur-jalan';
/** Tur sedang terbuka di tab ini (tetap terbaca sesudah halaman dimuat ulang). */
export const turSedangJalan = (user) => {
  try { return JSON.parse(sessionStorage.getItem(KUNCI_JALAN) || 'null')?.uid === user?.id; } catch { return false; }
};

const HARI_BARU = 30;
const kunciLokal = (id) => `dentiva-tur-v${TUR_VERSI}:${id}`;

export const sudahTur = (user) => {
  if (!user) return true;
  if ((user.user_metadata?.tur_dentiva?.v || 0) >= TUR_VERSI) return true;
  try { return Boolean(localStorage.getItem(kunciLokal(user.id))); } catch { return false; }
};

export const akunBaru = (user) => {
  const dibuat = Date.parse(user?.created_at || '');
  return Number.isFinite(dibuat) && Date.now() - dibuat < HARI_BARU * 864e5;
};
