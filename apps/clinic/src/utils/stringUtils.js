/**
 * Escapes/strips PostgREST-significant characters from a raw search term
 * before it's placed inside .ilike() / .or() strings.
 * Handles `,` `(` `)` `%` `*` and others that might break the filter syntax.
 * 
 * @param {string} term 
 * @returns {string} sanitized term
 */
export const sanitizeSearchTerm = (term) => {
  if (!term) return '';
  // Remove PostgREST significant characters that break .or() strings or .ilike() patterns
  return term.replace(/[,()%*"]/g, '').trim();
};

/** Nama panggilan untuk sapaan: kata pertama setelah gelar ("drg. Sinta Maharani, Sp.Ort" → "Sinta"). */
const GELAR_DEPAN = /^(drg|dr|prof|ir|h|hj|ns|apt|bd|ners|tn|ny|nn|sdr|sdri|bpk|ibu)\.?$/i;
export const namaPanggilan = (fullName) => {
  const kata = String(fullName || '').replace(/,.*$/, '').trim().split(/\s+/).filter(Boolean);
  const n = (kata.find((w) => !GELAR_DEPAN.test(w)) || '').replace(/[^\p{L}'-]/gu, '');
  return n ? n.charAt(0).toUpperCase() + n.slice(1) : '';
};

/**
 * Isian angka bulat dari formulir → angka atau null. Kosong/tidak valid = null, tetapi 0 tetap 0
 * (dulu `parseInt(...) || null` mengubah umur bayi 0 tahun menjadi kosong; audit 23 Des 2026, U2).
 */
export const bilanganBulatAtauNull = (nilai) => {
  if (nilai === '' || nilai === null || nilai === undefined) return null;
  const n = parseInt(nilai, 10);
  return Number.isFinite(n) ? n : null;
};

/**
 * Ringkas galat validasi formulir menjadi satu pesan yang menyebut isian mana yang perlu diperbaiki,
 * bukan pesan umum "lengkapi data" (permintaan pemilik 23 Des 2026).
 *   { nama_lengkap: 'Nama lengkap wajib diisi' } → 'Nama lengkap wajib diisi.'
 *   { a: 'X wajib diisi', b: 'Format Y tidak valid' } → 'Ada 2 isian yang perlu diperbaiki: X wajib diisi; Format Y tidak valid.'
 */
export const ringkasGalatFormulir = (errors) => {
  const pesan = Object.values(errors || {}).filter(Boolean).map((m) => String(m).replace(/[.\s]+$/, ''));
  if (pesan.length === 0) return '';
  if (pesan.length === 1) return `${pesan[0]}.`;
  return `Ada ${pesan.length} isian yang perlu diperbaiki: ${pesan.join('; ')}.`;
};

/** Gulir & fokus ke kolom formulir pertama yang bergalat (berdasarkan atribut name). */
export const fokusKolomGalat = (errors) => {
  const kunci = Object.keys(errors || {})[0];
  if (!kunci || typeof document === 'undefined') return;
  setTimeout(() => {
    const el = document.querySelector(`[name="${kunci}"]`);
    if (!el) return;
    el.scrollIntoView?.({ behavior: 'smooth', block: 'center' });
    el.focus?.({ preventScroll: true });
  }, 80);
};
