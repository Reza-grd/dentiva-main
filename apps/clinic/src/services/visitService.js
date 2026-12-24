import { supabase } from './supabase.js';
import { encryptionService } from './encryptionService.js';
import { getTodayLocal } from '../utils/dateUtils.js';
import { terjemahkanGalat } from '../utils/galatDatabase.js';
import { satusehatService } from './satusehatService.js';

async function decryptVisitsList(list) {
  if (!list || list.length === 0) return list;
  const isArray = Array.isArray(list);
  const items = isArray ? list : [list];

  const payloads = [];
  items.forEach(v => {
    // Visit EMR fields
    payloads.push(v.diagnosa || '');
    payloads.push(v.keluhan || '');
    payloads.push(v.pemeriksaan_fisik || '');
    payloads.push(v.terapi || '');
    payloads.push(v.catatan_dokter || '');
    payloads.push(v.kode_icd10 || '');

    // Nested Patient PII fields
    if (v.patient) {
      payloads.push(v.patient.nama_lengkap || '');
      payloads.push(v.patient.no_wa || '');
      payloads.push(v.patient.alamat || '');
    }
  });

  const decrypted = await encryptionService.decryptBatch(payloads);

  let idx = 0;
  items.forEach(v => {
    v.diagnosa = decrypted[idx++];
    v.keluhan = decrypted[idx++];
    v.pemeriksaan_fisik = decrypted[idx++];
    v.terapi = decrypted[idx++];
    v.catatan_dokter = decrypted[idx++];
    v.kode_icd10 = decrypted[idx++] || null;

    if (v.patient) {
      v.patient.nama_lengkap = decrypted[idx++];
      v.patient.no_wa = decrypted[idx++];
      v.patient.alamat = decrypted[idx++];
    }
  });

  return list;
}

const embedBayar = (statusBayar) => (statusBayar && statusBayar !== 'none' ? 'payments!inner' : 'payments');

/** Saringan yang sama untuk daftar dan jumlahnya. */
function saringKunjungan(q, { patientId, patientIds, dokterIdFilter, dateFrom, dateTo, status, statusBayar }) {
  let query = q;
  if (patientId)       query = query.eq('patient_id', patientId);
  if (patientIds)      query = query.in('patient_id', patientIds);
  if (dokterIdFilter)  query = query.eq('dokter_id', dokterIdFilter);
  if (dateFrom)        query = query.gte('tanggal_kunjungan', dateFrom);
  if (dateTo)          query = query.lte('tanggal_kunjungan', dateTo);
  if (status)          query = query.eq('status', status);
  if (statusBayar === 'none') query = query.is('payments', null);
  else if (statusBayar) query = query.eq('payments.status_pembayaran', statusBayar);
  return query;
}

export const visitService = {
  // Get all visits — lengkap dengan dokter, pasien, tindakan, dan payment status
  async getAllVisits({ page = 1, limit = 20 } = {}) {
    try {
      const offset = (page - 1) * limit;
      const { data, error, count } = await supabase
        .from('visits')
        .select(`
          *,
          patient:patients(id, nama_lengkap, no_rm, no_wa),
          dokter:users!dokter_id(id, full_name),
          visit_treatments(
            id, treatment_id, tooth_number, quantity, harga_satuan, subtotal, notes,
            petugas_id, mulai_pada, selesai_pada, alat_medis,
            treatment:treatments(id, nama_treatment, kategori, kode_treatment),
            petugas:users!petugas_id(id, full_name)
          )
        `, { count: 'exact' })
        .is('deleted_at', null)
        .order('tanggal_kunjungan', { ascending: false })
        .range(offset, offset + limit - 1);

      if (error) throw error;
      const decryptedData = await decryptVisitsList(data);
      return { success: true, data: decryptedData, count };
    } catch (error) {
      console.error('Error fetching visits:', error);
      return { success: false, error: error.message };
    }
  },

  // Get all visits with payment info — untuk VisitHistory timeline
  // Status kunjungan, status bayar ('none' = belum ada tagihan) & pasien hasil pencarian disaring di server (F48).
  async getAllVisitsWithPayments({ patientId, patientIds, dokterIdFilter, dateFrom, dateTo, status, statusBayar, page = 1, limit = 20 } = {}) {
    try {
      const offset = (page - 1) * limit;
      let query = supabase
        .from('visits')
        .select(`
          *,
          patient:patients(id, nama_lengkap, no_rm, no_wa),
          dokter:users!dokter_id(id, full_name),
          ${embedBayar(statusBayar)}(id, invoice_number, total_bayar, status_pembayaran, metode_pembayaran, tanggal_pembayaran),
          visit_treatments(
            id, treatment_id, tooth_number, quantity, harga_satuan, subtotal, notes,
            petugas_id, mulai_pada, selesai_pada, alat_medis,
            treatment:treatments(id, nama_treatment, kategori, kode_treatment),
            petugas:users!petugas_id(id, full_name)
          )
        `, { count: 'exact' })
        .is('deleted_at', null)
        .order('tanggal_kunjungan', { ascending: false });

      query = saringKunjungan(query, { patientId, patientIds, dokterIdFilter, dateFrom, dateTo, status, statusBayar });

      // Apply pagination
      query = query.range(offset, offset + limit - 1);

      const { data, error, count } = await query;
      if (error) throw error;
      const decryptedData = await decryptVisitsList(data);
      return { success: true, data: decryptedData, count };
    } catch (error) {
      console.error('Error fetching visits with payments:', error);
      return { success: false, error: error.message };
    }
  },

  // Jumlah kunjungan atas SELURUH hasil saringan, bukan hanya halaman yang tampil (F48)
  async hitungKunjungan(saringan = {}) {
    try {
      const hitung = async (tambahan) => {
        if (tambahan.status && saringan.status && tambahan.status !== saringan.status) return 0;
        if (tambahan.statusBayar && saringan.statusBayar && tambahan.statusBayar !== saringan.statusBayar) return 0;
        const f = { ...saringan, ...tambahan };
        const { count, error } = await saringKunjungan(
          supabase.from('visits').select(f.statusBayar ? `id, ${embedBayar(f.statusBayar)}(id)` : 'id', { count: 'exact', head: true }).is('deleted_at', null), f,
        );
        if (error) throw error;
        return count || 0;
      };
      const [total, completed, ongoing, scheduled, paid, unpaid] = await Promise.all([
        hitung({}), hitung({ status: 'completed' }), hitung({ status: 'ongoing' }), hitung({ status: 'scheduled' }),
        hitung({ statusBayar: 'paid' }), hitung({ status: 'completed', statusBayar: 'none' }),
      ]);
      return { success: true, data: { total, completed, ongoing, scheduled, paid, unpaid } };
    } catch (error) {
      console.error('Error counting visits:', error);
      return { success: false, error: error.message };
    }
  },

  // Get visits by patient
  async getVisitsByPatient(patientId) {
    try {
      const { data, error } = await supabase
        .from('visits')
        .select(`
          *,
          dokter:users!dokter_id(full_name),
          payments(id, invoice_number, total_bayar, status_pembayaran, metode_pembayaran)
        `)
        .is('deleted_at', null)
        .eq('patient_id', patientId)
        .order('tanggal_kunjungan', { ascending: false });

      if (error) throw error;
      const decryptedData = await decryptVisitsList(data);
      return { success: true, data: decryptedData };
    } catch (error) {
      console.error('Error fetching patient visits:', error);
      return { success: false, error: error.message };
    }
  },

  // Get today's visits
  async getTodayVisits() {
    try {
      const today = getTodayLocal();
      const { data, error } = await supabase
        .from('visits')
        .select(`
          *,
          patient:patients(nama_lengkap, no_rm, no_wa),
          dokter:users!dokter_id(full_name),
          payments(status_pembayaran)
        `)
        .is('deleted_at', null)
        .eq('tanggal_kunjungan', today)
        .order('created_at', { ascending: false });

      if (error) throw error;
      const decryptedData = await decryptVisitsList(data);
      return { success: true, data: decryptedData };
    } catch (error) {
      console.error('Error fetching today visits:', error);
      return { success: false, error: error.message };
    }
  },

  // Get visits by date
  async getVisitsByDate(date) {
    try {
      const { data, error } = await supabase
        .from('visits')
        .select(`
          *,
          patient:patients(nama_lengkap, no_rm, no_wa),
          dokter:users!dokter_id(full_name)
        `)
        .is('deleted_at', null)
        .eq('tanggal_kunjungan', date)
        // Urutkan berdasarkan jam_kunjungan (nulls last) agar slot antrean terurut
        .order('jam_kunjungan', { ascending: true, nullsFirst: false });

      if (error) throw error;
      const decryptedData = await decryptVisitsList(data);
      return { success: true, data: decryptedData };
    } catch (error) {
      console.error('Error fetching visits by date:', error);
      return { success: false, error: error.message };
    }
  },

  async getVisitById(visitId) {
    try {
      const { data: visit, error: visitError } = await supabase
        .from('visits')
        .select(`
          *,
          patient:patients(*),
          dokter:users!dokter_id(full_name)
        `)
        .eq('id', visitId)
        .single();

      if (visitError) throw visitError;

      const [treatmentsRes, paymentsRes, diagnosaRes] = await Promise.all([
        supabase
          .from('visit_treatments')
          .select(`
            id, visit_id, treatment_id, tooth_number, quantity, harga_satuan, subtotal, notes,
            petugas_id, mulai_pada, selesai_pada, alat_medis,
            treatment:treatments(id, nama_treatment, kategori, kode_treatment),
            petugas:users!petugas_id(id, full_name)
          `)
          .eq('visit_id', visitId),
        supabase
          .from('payments')
          .select('*')
          .eq('visit_id', visitId)
          .maybeSingle(),
        this.getVisitDiagnosa(visitId),
      ]);

      let treatmentsData = treatmentsRes.data || [];
      if (treatmentsRes.error) {
        const fallbackVt = await supabase
          .from('visit_treatments')
          .select(`
            id, visit_id, treatment_id, tooth_number, quantity, harga_satuan, subtotal, notes,
            petugas_id, mulai_pada, selesai_pada, alat_medis,
            treatment:treatments(id, nama_treatment, kategori, kode_treatment)
          `)
          .eq('visit_id', visitId);
        treatmentsData = fallbackVt.data || [];
      }

      const [decryptedVisit] = await decryptVisitsList([visit]);

      return {
        success: true,
        data: {
          ...decryptedVisit,
          treatments: treatmentsData,
          diagnosa_list: diagnosaRes?.success ? (diagnosaRes.data || []) : [],
          payment: paymentsRes.data || null,
        }
      };
    } catch (error) {
      console.error('Error fetching visit:', error);
      return { success: false, error: error.message };
    }
  },

  async createVisit(visitData) {
    try {
      const user = (await supabase.auth.getUser()).data.user;

      // BUG-B4 FIX: Hapus perhitungan visit_number di frontend (race condition).
      // Trigger set_visit_number() di DB sudah menangani ini secara atomic.
      // Jangan kirim visit_number — biarkan trigger DB yang mengisinya.

      // FIX: Jika visitData sudah menyertakan dokter_id (dipilih resepsionis),
      // gunakan itu. Jika tidak, fallback ke user yang sedang login.
      const finalDokterID = visitData.dokter_id || user?.id;
      // Hapus dokter_id dan visit_number dari payload (keduanya ditangani DB)
      const { dokter_id: _removed, visit_number: _vn, ...visitDataClean } = visitData;

      // Encrypt EMR fields if present
      const encFields = ['diagnosa', 'keluhan', 'pemeriksaan_fisik', 'terapi', 'catatan_dokter'];
      const payloads = [];
      const indices = [];
      encFields.forEach(f => {
        if (visitDataClean[f] !== undefined && visitDataClean[f] !== null) {
          payloads.push(visitDataClean[f]);
          indices.push(f);
        }
      });

      if (payloads.length > 0) {
        const encrypted = await encryptionService.encryptBatch(payloads);
        indices.forEach((f, idx) => {
          visitDataClean[f] = encrypted[idx];
        });
      }

      const { data, error } = await supabase
        .from('visits')
        .insert([{
          status: 'scheduled', // bawaan kolom di database 'completed'; pemanggil boleh menimpanya
          ...visitDataClean,
          dokter_id: finalDokterID,
        }])
        .select()
        .single();

      if (error) throw error;
      const decryptedData = data ? (await decryptVisitsList([data]))[0] : data;
      return { success: true, data: decryptedData };
    } catch (error) {
      console.error('Error creating visit:', error);
      // Uji SATUSEHAT 22 Des 2026: role_id staf kosong → RLS menolak tanpa penjelasan.
      if (/row-level security|permission denied/i.test(error?.message || '')) {
        return {
          success: false,
          error: 'Akun Anda belum berizin membuat kunjungan (peran/izin akun belum lengkap). Minta admin klinik atau tim Dentiva memeriksa peran akun Anda.',
        };
      }
      return { success: false, error: terjemahkanGalat(error.message) };
    }
  },

  /** Ada kunjungan yang sudah dikunci? Bila gagal dibaca dianggap tidak: penguncian tetap dijaga server. */
  async adaYangTerkunci(ids) {
    try {
      const { data } = await supabase.from('visits').select('id').in('id', ids).eq('is_locked', true);
      return Array.isArray(data) && data.length > 0;
    } catch {
      return false;
    }
  },

  // Booking online yang sudah menjadi kunjungan: jamnya tidak dihitung dua kali (F10).
  async tautkanBooking(bookingId, visitId) {
    const { error } = await supabase.from('booking_requests').update({ visit_id: visitId }).eq('id', bookingId);
    if (error) console.error('Error linking booking:', error);
    return { success: !error };
  },

  async updateVisit(visitId, visitData) {
    try {
      const encryptedData = { ...visitData };
      const encFields = ['diagnosa', 'keluhan', 'pemeriksaan_fisik', 'terapi', 'catatan_dokter'];
      const payloads = [];
      const indices = [];
      encFields.forEach(f => {
        if (visitData[f] !== undefined && visitData[f] !== null) {
          payloads.push(visitData[f]);
          indices.push(f);
        }
      });

      if (payloads.length > 0) {
        const encrypted = await encryptionService.encryptBatch(payloads);
        indices.forEach((f, idx) => {
          encryptedData[f] = encrypted[idx];
        });
      }

      const { data, error } = await supabase
        .from('visits')
        .update(encryptedData)
        .eq('id', visitId)
        .select()
        .maybeSingle();

      if (error) throw error;
      const decryptedData = data ? (await decryptVisitsList([data]))[0] : data;

      // Asynchronous / Non-blocking SatuSehat trigger when status becomes completed
      if (decryptedData && decryptedData.status === 'completed') {
        satusehatService.syncVisit(visitId)
          .then(res => {
            if (!res.success) {
              console.warn(`[SATUSEHAT] Auto-sync clinical resources for visit ${visitId} failed:`, res.error);
            }
          })
          .catch(err => {
            console.error(`[SATUSEHAT] Unexpected error during auto-sync for visit ${visitId}:`, err);
          });
      }

      return { success: true, data: decryptedData };
    } catch (error) {
      console.error('Error updating visit:', error);
      return { success: false, error: terjemahkanGalat(error.message) };
    }
  },

  // Convenience: update only status field
  async updateVisitStatus(visitId, status) {
    return this.updateVisit(visitId, { status });
  },

  // Add treatment to visit
  async addTreatmentToVisit(visitId, treatmentData) {
    try {
      const { data, error } = await supabase
        .from('visit_treatments')
        .insert([{
          visit_id: visitId,
          ...treatmentData,
          subtotal: treatmentData.quantity * treatmentData.harga_satuan,
        }])
        .select()
        .single();

      if (error) throw error;
      return { success: true, data };
    } catch (error) {
      console.error('Error adding treatment:', error);
      return { success: false, error: error.message };
    }
  },

  // Remove treatment from visit
  async removeTreatmentFromVisit(visitTreatmentId) {
    try {
      const { error } = await supabase
        .from('visit_treatments')
        .delete()
        .eq('id', visitTreatmentId);

      if (error) throw error;
      return { success: true };
    } catch (error) {
      console.error('Error removing treatment:', error);
      return { success: false, error: error.message };
    }
  },

  // ─────────────────────────────────────────────────────────────────────
  // K-4: Diagnosis Awal / Primer / Sekunder (public.visit_diagnosa)
  // ─────────────────────────────────────────────────────────────────────
  async getVisitDiagnosa(visitId) {
    try {
      const { data, error } = await supabase
        .from('visit_diagnosa')
        .select('id, visit_id, jenis, kode_icd10, keterangan, urutan')
        .eq('visit_id', visitId)
        .order('urutan', { ascending: true });
      if (error) {
        const msg = String(error.message || '');
        if (
          error.code === '42501' ||
          error.status === 403 ||
          /permission denied|row-level security|not authorized|rls/i.test(msg)
        ) {
          return { success: true, data: [], restricted: true };
        }
        throw error;
      }
      return { success: true, data: data || [], restricted: false };
    } catch (error) {
      const msg = String(error?.message || '');
      if (
        error?.code === '42501' ||
        error?.status === 403 ||
        /permission denied|row-level security|not authorized|rls/i.test(msg)
      ) {
        return { success: true, data: [], restricted: true };
      }
      console.error('Error fetching visit diagnosa:', error);
      return { success: false, error: msg, data: [] };
    }
  },

  async simpanDiagnosaKunjungan(visitId, daftar = []) {
    try {
      const pDaftar = (daftar || []).map((d) => ({
        jenis: d.jenis,
        kode_icd10: String(d.kode_icd10 || '').trim().toUpperCase(),
        keterangan: d.keterangan ? String(d.keterangan).trim() : null,
      }));
      const { data, error } = await supabase.rpc('simpan_diagnosa_kunjungan', {
        p_visit_id: visitId,
        p_daftar: pDaftar,
      });
      if (error) throw error;
      return { success: true, data };
    } catch (error) {
      console.error('Error saving visit diagnosa:', error);
      return { success: false, error: error.message };
    }
  },

  // ─────────────────────────────────────────────────────────────────────
  // BUG-M1 FIX: replaceVisitTreatments — atomik delete-then-insert via RPC
  // K-6: ikut kirim petugas_id, mulai_pada, selesai_pada, alat_medis
  // ─────────────────────────────────────────────────────────────────────
  async replaceVisitTreatments(visitId, treatmentsArray) {
    try {
      const vtRows = (treatmentsArray || []).map((t) => ({
        treatment_id: t.treatment_id,
        tooth_number: t.tooth_number || null,
        quantity: t.quantity || 1,
        harga_satuan: parseFloat(t.harga_satuan) || 0,
        subtotal: parseFloat(t.subtotal) || 0,
        notes: t.notes || null,
        petugas_id: t.petugas_id || null,
        mulai_pada: t.mulai_pada || null,
        selesai_pada: t.selesai_pada || null,
        alat_medis: t.alat_medis ? String(t.alat_medis).trim() : null,
      }));

      const { error } = await supabase.rpc('replace_visit_treatments', {
        p_visit_id: visitId,
        p_treatments: vtRows
      });

      if (error) throw error;
      return { success: true };
    } catch (error) {
      console.error('Error replacing visit treatments:', error);
      return { success: false, error: error.message };
    }
  },

  // Delete visit (P-1: periksa jumlah baris terhapus agar tidak melaporkan sukses palsu saat ditolak RLS)
  async deleteVisit(visitId) {
    try {
      const { data, error } = await supabase
        .from('visits')
        .delete()
        .eq('id', visitId)
        .select('id');

      if (error) throw error;
      if (!Array.isArray(data) || data.length === 0) {
        return { success: false, error: 'TIDAK_DIIZINKAN' };
      }
      return { success: true };
    } catch (error) {
      console.error('Error deleting visit:', error);
      return { success: false, error: error.message };
    }
  },

  // Get visit statistics
  async getVisitStatistics(startDate, endDate) {
    try {
      const { data, error } = await supabase
        .from('visits')
        .select('*')
        .gte('tanggal_kunjungan', startDate)
        .lte('tanggal_kunjungan', endDate);

      if (error) throw error;

      const stats = {
        total_visits: data.length,
        completed: data.filter(v => v.status === 'completed').length,
        ongoing: data.filter(v => v.status === 'ongoing').length,
        cancelled: data.filter(v => v.status === 'cancelled').length,
      };

      return { success: true, data: stats };
    } catch (error) {
      console.error('Error fetching visit statistics:', error);
      return { success: false, error: error.message };
    }
  },

  // Get all doctors (for filter dropdown)
  async getAllDoctors() {
    try {
      const { data, error } = await supabase
        .from('users')
        .select('id, full_name')
        .eq('role', 'dokter')
        .eq('is_active', true)
        .order('full_name');

      if (error) throw error;
      return { success: true, data };
    } catch (error) {
      console.error('Error fetching doctors:', error);
      return { success: false, error: error.message };
    }
  },

  // Get active clinic staff (for petugas tindakan dropdown & mapping)
  async getClinicStaff() {
    try {
      const { data, error } = await supabase
        .from('users')
        .select('id, full_name, role')
        .eq('is_active', true)
        .order('full_name');

      if (error) throw error;
      return { success: true, data: data || [] };
    } catch (error) {
      console.error('Error fetching clinic staff:', error);
      return { success: false, error: error.message, data: [] };
    }
  },

  // Lock/Unlock visit (Phase 4 Finalization)
  async toggleLockVisit(visitId, lockStatus, reason = '') {
    try {
      const user = (await supabase.auth.getUser()).data.user;
      const { error } = await supabase
        .from('visits')
        .update({
          is_locked: lockStatus,
          lock_change_reason: reason,
          locked_at: lockStatus ? new Date().toISOString() : null,
          locked_by: lockStatus ? user?.id : null
        })
        .eq('id', visitId);
      
      if (error) throw error;
      return { success: true };
    } catch (error) {
      console.error('Error toggling visit lock:', error);
      return { success: false, error: error.message };
    }
  },
};
