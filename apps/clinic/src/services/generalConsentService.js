import { supabase } from './supabase.js';

// Kunci 7 butir persetujuan umum (KMK 1423/2022). Server menyimpannya di kolom
// `butir` (jsonb) dan RPC simpan_general_consent mewajibkan payload `butir` berupa
// objek; komponen memakai bentuk datar (record[key]).
export const BUTIR_GENERAL_CONSENT = [
  'ketentuan_pembayaran',
  'hak_kewajiban',
  'tata_tertib',
  'kebutuhan_penerjemah',
  'kebutuhan_rohaniawan',
  'pelepasan_info_penjamin',
  'pelepasan_info_fasyankes_rujukan',
];

/** Ubah payload datar dari form menjadi kontrak RPC: 7 butir dikumpulkan di `butir`. */
export function keKontrakServer(payload) {
  if (!payload || typeof payload !== 'object') return payload;
  const out = { ...payload };
  const butir = { ...(payload.butir && typeof payload.butir === 'object' ? payload.butir : {}) };
  for (const key of BUTIR_GENERAL_CONSENT) {
    if (Object.prototype.hasOwnProperty.call(out, key)) {
      butir[key] = out[key];
      delete out[key];
    }
  }
  out.butir = butir;
  return out;
}

/** Ratakan record server ({ butir: {...} }) agar komponen bisa membaca record[key]. */
export function ratakanRecord(record) {
  if (!record || typeof record !== 'object') return record;
  const butir = record.butir && typeof record.butir === 'object' ? record.butir : {};
  const out = { ...record };
  for (const key of BUTIR_GENERAL_CONSENT) {
    if (typeof butir[key] === 'boolean') out[key] = butir[key];
  }
  return out;
}

/**
 * Simpan Persetujuan Umum (General Consent) KMK 1423/2022 melalui RPC server.
 * @param {object} payload
 */
export async function simpanGeneralConsent(payload) {
  try {
    const { data, error } = await supabase.rpc('simpan_general_consent', { p: keKontrakServer(payload) });
    if (error) throw error;
    return { success: true, data: ratakanRecord(data) };
  } catch (error) {
    console.error('Error saving general consent:', error);
    return { success: false, error: error.message || 'Gagal menyimpan General Consent' };
  }
}

/**
 * Ambil General Consent aktif terbaru milik pasien melalui RPC server.
 * @param {string} patientId
 */
export async function getGeneralConsentAktif(patientId) {
  if (!patientId) return { success: true, data: null };
  try {
    const { data, error } = await supabase.rpc('general_consent_aktif', {
      p_patient_id: patientId,
    });
    if (error) throw error;
    return { success: true, data: data ? ratakanRecord(data) : null };
  } catch (error) {
    console.error('Error fetching active general consent:', error);
    return { success: false, error: error.message || 'Gagal memuat General Consent', data: null };
  }
}

export const generalConsentService = {
  simpanGeneralConsent,
  getGeneralConsentAktif,
};

export default generalConsentService;
