import { supabase } from './supabase.js';

/**
 * Simpan Persetujuan Umum (General Consent) KMK 1423/2022 melalui RPC server.
 * @param {object} payload
 */
export async function simpanGeneralConsent(payload) {
  try {
    const { data, error } = await supabase.rpc('simpan_general_consent', { p: payload });
    if (error) throw error;
    return { success: true, data };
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
    return { success: true, data: data || null };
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
