/**
 * Ambil baris pembayaran sebuah kunjungan dari hasil embed PostgREST.
 *
 * `payments.visit_id` UNIQUE (unique_visit_payment), sehingga PostgREST mengembalikan embed
 * `payments(...)` sebagai OBJEK tunggal, bukan array. Kode lama membaca `visit.payments?.[0]`
 * sehingga status lunas tidak pernah terbaca (temuan uji langsung 23 Des 2026, T13).
 * Fungsi ini menerima kedua bentuk agar aman bila relasi berubah.
 *
 * @param {object} visit
 * @returns {object|null}
 */
export function pembayaranKunjungan(visit) {
  const p = visit?.payments;
  if (!p) return null;
  if (Array.isArray(p)) return p[0] || null;
  return typeof p === 'object' ? p : null;
}

/** Status pembayaran kunjungan ('paid' | 'pending' | 'partial' | ... ) atau null bila belum ada. */
export function statusPembayaranKunjungan(visit) {
  return pembayaranKunjungan(visit)?.status_pembayaran ?? null;
}
