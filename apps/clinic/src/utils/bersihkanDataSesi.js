const SESSION_EXACT_KEYS = [
  'dentiva-ai-chat',
  'dentiva-denti-widget',
];

const SESSION_PREFIXES = [
  'Dentiva_draft_rm_',
];

const LOCAL_EXACT_KEYS = [
  'clinic_settings',
  'Dentiva_clinic_settings',
  'dentiva-denti-nickname',
];

/**
 * Menghapus draf rekam medis, riwayat percakapan Eira/AI, dan cache pengaturan klinik
 * dari penyimpanan peramban saat pengguna keluar atau sesi berakhir/kedaluwarsa.
 */
export function bersihkanDataSesi(
  sessionStore = typeof sessionStorage !== 'undefined' ? sessionStorage : null,
  localStore = typeof localStorage !== 'undefined' ? localStorage : null
) {
  if (sessionStore) {
    try {
      const toRemove = [];
      for (let i = 0; i < sessionStore.length; i += 1) {
        const key = sessionStore.key(i);
        if (!key) continue;
        if (
          SESSION_EXACT_KEYS.includes(key) ||
          SESSION_PREFIXES.some((prefix) => key.startsWith(prefix))
        ) {
          toRemove.push(key);
        }
      }
      toRemove.forEach((key) => sessionStore.removeItem(key));
    } catch {
      /* penyimpanan sesi tidak tersedia */
    }
  }

  if (localStore) {
    try {
      LOCAL_EXACT_KEYS.forEach((key) => localStore.removeItem(key));
    } catch {
      /* penyimpanan lokal tidak tersedia */
    }
  }
}
