import { supabase } from './supabase.js';

export const SATUSEHAT_OUTBOX_SAFE_COLUMNS =
  'id, resource_type, status, attempt_count, last_attempt_at, next_retry_at, last_error, satusehat_resource_id, trigger_source, related_visit_id, created_at, updated_at';

/**
 * Ambil pesan galat asli dari Edge Function. supabase-js hanya memberi
 * "Edge Function returned a non-2xx status code"; isi sebenarnya ({ error })
 * ada di `error.context` (objek Response). Uji SATUSEHAT 22 Des 2026.
 */
export async function pesanGalatFungsi(error, data) {
  const dariBody = (body) => {
    if (!body) return null;
    if (typeof body === 'string') {
      const teks = body.trim();
      // Halaman HTML (mis. 502 dari proxy) tidak berguna untuk pengguna.
      return teks && !teks.startsWith('<') ? teks.slice(0, 300) : null;
    }
    const isi = body.error ?? body.message ?? body.msg;
    if (typeof isi === 'string') return isi.trim() || null;
    if (isi && typeof isi.message === 'string') return isi.message;
    return null;
  };
  const dariData = dariBody(data);
  if (dariData) return dariData;
  const ctx = error?.context;
  if (ctx && typeof ctx === 'object') {
    try {
      const salinan = typeof ctx.clone === 'function' ? ctx.clone() : ctx;
      if (typeof salinan.json === 'function') {
        const body = await salinan.json();
        const pesan = dariBody(body);
        if (pesan) return pesan;
      }
    } catch {
      try {
        if (typeof ctx.text === 'function') {
          const pesan = dariBody(await ctx.text());
          if (pesan) return pesan;
        }
      } catch { /* abaikan: body sudah terbaca / bukan teks */ }
    }
  }
  if (typeof error === 'string') return error;
  return error?.message || 'Terjadi kesalahan saat menghubungi server';
}

/** Panggil Edge Function SATUSEHAT dan kembalikan { success, data | error } dengan pesan asli. */
async function panggilFungsi(nama, body, label, ambil = (d) => d?.data) {
  try {
    const opsi = body === undefined ? undefined : { body };
    const { data, error } = await supabase.functions.invoke(nama, opsi);
    if (error) {
      const pesan = await pesanGalatFungsi(error, data);
      console.error(`${label}:`, pesan);
      return { success: false, error: pesan };
    }
    return { success: true, data: ambil(data) };
  } catch (error) {
    const pesan = await pesanGalatFungsi(error);
    console.error(`${label}:`, pesan);
    return { success: false, error: pesan };
  }
}

export const satusehatService = {
  /**
   * Trigger Edge Function synchronization for Organization
   */
  syncOrganization(clinicId) {
    return panggilFungsi('satusehat-sync', { action: 'syncOrganization', clinicId }, 'Error syncing SatuSehat organization');
  },

  /**
   * Trigger Edge Function synchronization for Location
   */
  syncLocation(locationId) {
    return panggilFungsi('satusehat-sync', { action: 'syncLocation', locationId }, 'Error syncing SatuSehat location');
  },

  /**
   * Trigger Edge Function synchronization for Practitioner (Doctor)
   */
  syncPractitioner(userId) {
    return panggilFungsi('satusehat-sync', { action: 'syncPractitioner', userId }, 'Error syncing SatuSehat practitioner');
  },

  /**
   * Trigger Edge Function synchronization for Patient
   */
  syncPatient(patientId) {
    return panggilFungsi('satusehat-sync', { action: 'syncPatient', patientId }, 'Error syncing SatuSehat patient');
  },

  /**
   * Trigger Edge Function synchronization for Clinical Visit (Encounter, Condition, etc.)
   */
  syncVisit(visitId) {
    return panggilFungsi('satusehat-sync-visit', { visitId }, 'Error syncing clinical visit data to SatuSehat');
  },

  /**
   * Fetch Outbox Logs for Clinic Dashboard
   */
  async getOutboxLogs(clinicId) {
    try {
      const { data, error } = await supabase
        .from('satusehat_outbox')
        // Tanpa payload/related_patient_id/triggered_by: kolom itu tidak diberikan ke klien (K1 · HIGH-1).
        .select(SATUSEHAT_OUTBOX_SAFE_COLUMNS)
        .eq('clinic_id', clinicId)
        .order('created_at', { ascending: false });

      if (error) throw error;
      return { success: true, data: data || [] };
    } catch (error) {
      console.error('Error fetching SatuSehat outbox logs:', error);
      return { success: false, error: error.message || error };
    }
  },

  /**
   * Manual Retry for failed_permanent or failed_retryable outbox items (Admin only)
   * Resets status to 'pending' and attempt_count to 0 so the processor picks it up
   */
  async retryOutboxItem(outboxId) {
    try {
      const { data, error } = await supabase
        .from('satusehat_outbox')
        .update({
          status: 'pending',
          attempt_count: 0,
          next_retry_at: new Date().toISOString(),
          updated_at: new Date().toISOString()
        })
        .eq('id', outboxId)
        .select('id, status')
        .single();

      if (error) throw error;
      return { success: true, data };
    } catch (error) {
      console.error('Error retrying outbox item:', error);
      return { success: false, error: error.message || error };
    }
  },

  /**
   * Manually trigger Outbox Processor Edge Function
   */
  processOutboxQueue() {
    return panggilFungsi('satusehat-outbox-processor', undefined, 'Error executing outbox processor', (d) => d);
  }
};
