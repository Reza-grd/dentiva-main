import { supabase } from './supabase.js';

export const consentService = {
  /**
   * Ambil daftar templat informed consent (bawaan Dentiva + milik klinik).
   */
  async getTemplates({ includeInactive = false } = {}) {
    try {
      let query = supabase
        .from('consent_templates')
        .select('*')
        .order('clinic_id', { ascending: true, nullsFirst: true })
        .order('title', { ascending: true });

      if (!includeInactive) {
        query = query.eq('is_active', true);
      }

      const { data, error } = await query;
      if (error) throw error;
      return { success: true, data: data || [] };
    } catch (error) {
      console.error('Error fetching consent templates:', error);
      return { success: false, error: error.message };
    }
  },

  /**
   * Tambah templat consent milik klinik.
   */
  async createTemplate(payload) {
    try {
      const { data, error } = await supabase
        .from('consent_templates')
        .insert([payload])
        .select()
        .single();

      if (error) throw error;
      return { success: true, data };
    } catch (error) {
      console.error('Error creating consent template:', error);
      return { success: false, error: error.message };
    }
  },

  /**
   * Perbarui templat consent milik klinik.
   */
  async updateTemplate(id, updates) {
    try {
      const { data, error } = await supabase
        .from('consent_templates')
        .update(updates)
        .eq('id', id)
        .select()
        .single();

      if (error) throw error;
      return { success: true, data };
    } catch (error) {
      console.error('Error updating consent template:', error);
      return { success: false, error: error.message };
    }
  },

  /**
   * Hapus templat consent milik klinik.
   */
  async deleteTemplate(id) {
    try {
      const { error } = await supabase
        .from('consent_templates')
        .delete()
        .eq('id', id);

      if (error) throw error;
      return { success: true };
    } catch (error) {
      console.error('Error deleting consent template:', error);
      return { success: false, error: error.message };
    }
  },

  /**
   * Simpan Informed Consent v2/v3 lewat RPC simpan_consent_v2.
   * Hash SHA-256, signed_at, dan doctor_name ditentukan server.
   * Mendukung keputusan ('setuju' | 'tolak'), konsekuensi, petugas_pendamping,
   * dijelaskan_pada (ISO timestamp), serta Saksi 2 (witness2_name & witness2_signature_data).
   */
  async saveConsentV2(payload) {
    try {
      const rpcPayload = {
        ...payload,
        keputusan: payload?.keputusan === 'tolak' ? 'tolak' : 'setuju',
        ...(payload?.konsekuensi !== undefined ? { konsekuensi: payload.konsekuensi } : {}),
        ...(payload?.petugas_pendamping !== undefined
          ? { petugas_pendamping: payload.petugas_pendamping }
          : {}),
        ...(payload?.dijelaskan_pada !== undefined
          ? { dijelaskan_pada: payload.dijelaskan_pada }
          : {}),
        ...(payload?.witness2_name !== undefined ? { witness2_name: payload.witness2_name } : {}),
        ...(payload?.witness2_signature_data !== undefined
          ? { witness2_signature_data: payload.witness2_signature_data }
          : {}),
      };
      const { data, error } = await supabase.rpc('simpan_consent_v2', { p: rpcPayload });
      if (error) throw error;
      return { success: true, data };
    } catch (error) {
      console.error('Error saving consent v2:', error);
      return { success: false, error: error.message };
    }
  },

  /**
   * Periksa keaslian hash SHA-256 consent v2 lewat RPC verifikasi_consent.
   */
  async verifyConsent(id) {
    try {
      const { data, error } = await supabase.rpc('verifikasi_consent', { p_id: id });
      if (error) throw error;
      return { success: true, data };
    } catch (error) {
      console.error('Error verifying consent:', error);
      return { success: false, error: error.message };
    }
  },

  /**
   * Ambil ringkasan status consent pasien (tanpa isi/tanda tangan; untuk dokter & resepsionis).
   */
  async getConsentSummary(patientId) {
    try {
      const { data, error } = await supabase.rpc('ringkasan_consent_pasien', {
        p_patient_id: patientId,
      });
      if (error) throw error;
      return { success: true, data: data || [] };
    } catch (error) {
      console.error('Error fetching consent summary:', error);
      return { success: false, error: error.message };
    }
  },

  /**
   * Save a new informed consent (kompatibilitas v1 — tidak dipakai UI baru).
   */
  async saveConsent(consentData) {
    try {
      const { data, error } = await supabase
        .from('informed_consents')
        .insert([consentData])
        .select()
        .single();

      if (error) throw error;
      return { success: true, data };
    } catch (error) {
      console.error('Error saving consent:', error);
      return { success: false, error: error.message };
    }
  },

  /**
   * Get all consents for a patient (khusus dokter).
   */
  async getConsentsByPatient(patientId) {
    try {
      const { data, error } = await supabase
        .from('informed_consents')
        .select('*')
        .eq('patient_id', patientId)
        .order('created_at', { ascending: false });

      if (error) throw error;
      return { success: true, data: data || [] };
    } catch (error) {
      console.error('Error fetching patient consents:', error);
      return { success: false, error: error.message };
    }
  },

  /**
   * Delete a consent (hanya berlaku untuk consent v1; v2 ditolak database).
   */
  async deleteConsent(id) {
    try {
      const { error } = await supabase
        .from('informed_consents')
        .delete()
        .eq('id', id);

      if (error) throw error;
      return { success: true };
    } catch (error) {
      console.error('Error deleting consent:', error);
      return { success: false, error: error.message };
    }
  },

  /**
   * Save SatuSehat consent status
   */
  async saveSatuSehatConsent(patientId, consentGiven, notes = '') {
    try {
      const { data: { user } } = await supabase.auth.getUser();
      const { data, error } = await supabase
        .from('satusehat_consents')
        .insert([{
          patient_id: patientId,
          consent_given: consentGiven,
          consent_date: new Date().toISOString(),
          recorded_by: user?.id,
          notes: notes
        }])
        .select()
        .single();

      if (error) throw error;
      return { success: true, data };
    } catch (error) {
      console.error('Error saving SatuSehat consent:', error);
      return { success: false, error: error.message };
    }
  },

  /**
   * Get latest SatuSehat consent status for a patient
   */
  async getLatestSatuSehatConsent(patientId) {
    try {
      const { data, error } = await supabase
        .from('satusehat_consents')
        .select('*')
        .eq('patient_id', patientId)
        .order('created_at', { ascending: false })
        .limit(1);

      if (error) throw error;
      return { success: true, data: data[0] || null };
    } catch (error) {
      console.error('Error fetching latest SatuSehat consent:', error);
      return { success: false, error: error.message };
    }
  }
};
