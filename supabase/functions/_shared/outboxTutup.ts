/**
 * Keputusan sebelum pemroses antrean SATUSEHAT mencoba ulang satu item Condition/Procedure/
 * MedicationRequest/Observation/Composition.
 *
 * Temuan uji langsung 23 Des 2026 (T2): item Observation duplikat milik kunjungan yang sudah dihapus
 * tidak pernah disentuh ulang (data odontogramnya sudah tidak ada), tetapi tetap dihitung "sukses"
 * oleh pemroses setiap 5 menit dan berstatus failed_retryable selamanya.
 */
export type KeputusanAntrean =
  | { aksi: 'lanjut' }
  | { aksi: 'sukses'; resourceId: string }
  | { aksi: 'tutup'; alasan: string };

export function putuskanItemAntrean(
  visit: { deleted_at?: string | null } | null | undefined,
  kembaranSuksesId?: string | null,
): KeputusanAntrean {
  // Baris antrean lain dengan identifier yang sama sudah terkirim: sumbernya sudah ada di SATUSEHAT.
  if (kembaranSuksesId) return { aksi: 'sukses', resourceId: kembaranSuksesId };
  if (visit?.deleted_at) {
    return { aksi: 'tutup', alasan: 'Kunjungan sudah dihapus; tidak dikirim ulang ke SATUSEHAT' };
  }
  return { aksi: 'lanjut' };
}
