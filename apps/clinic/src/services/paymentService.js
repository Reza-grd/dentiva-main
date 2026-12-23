import { supabase } from './supabase.js';
import { encryptionService } from './encryptionService.js';
import { getLocalDateRange, getTodayLocal } from '../utils/dateUtils.js';
import { sanitizeSearchTerm } from '../utils/stringUtils.js';
import { patientService } from './patientService.js';

const RINGKASAN_KOSONG = { jumlah: 0, dibatalkan: 0, tagihan_aktif: 0, diterima: 0, piutang: 0 };
const MAKS_PASIEN_CARI = 100;

const normalisasiRingkasan = (r) => (r && typeof r === 'object'
  ? Object.fromEntries(Object.keys(RINGKASAN_KOSONG).map((k) => [k, Number(r[k]) || 0]))
  : null);

/**
 * Rentang tanggal_pembayaran untuk saringan waktu, sebagai instan UTC dari tengah malam waktu PERANGKAT
 * (zona waktu klinik). Batas akhir eksklusif = tengah malam esok hari, sehingga transaksi 23.59 ikut dan
 * 00.00 esok hari tidak (audit 23 Des 2026, U1c).
 */
export function rentangTanggalPembayaran(dateFilter, sekarang = new Date()) {
  if (!dateFilter || dateFilter === 'all') return { dari: null, sampai: null };
  const awal = new Date(sekarang);
  awal.setHours(0, 0, 0, 0);
  // Sesuai label saringan: "7 Hari Terakhir" & "30 Hari Terakhir" termasuk hari ini.
  if (dateFilter === 'week') awal.setDate(awal.getDate() - 6);
  else if (dateFilter === 'month') awal.setDate(awal.getDate() - 29);
  else if (typeof dateFilter === 'number') awal.setDate(awal.getDate() - dateFilter);
  const akhir = new Date(sekarang);
  akhir.setHours(0, 0, 0, 0);
  akhir.setDate(akhir.getDate() + 1);
  return { dari: awal.toISOString(), sampai: akhir.toISOString() };
}

/**
 * Saringan bersama daftar & ringkasan pembayaran. Nama pasien terenkripsi sehingga tidak bisa dicari dengan
 * ILIKE di tabel payments: pasien dicari lewat patientService.searchPatients (nama/No. RM/No. WA), lalu
 * tagihan disaring dengan patient_id. Nomor invoice tetap dicari langsung.
 */
async function saringanPembayaran({ searchTerm, statusFilter, dateFilter }) {
  const { dari, sampai } = rentangTanggalPembayaran(dateFilter);
  const status = statusFilter && statusFilter !== 'all' ? statusFilter : null;
  const term = sanitizeSearchTerm(searchTerm || '');
  if (!term) return { status, dari, sampai, invoice: null, patientIds: null };

  const hasil = await patientService.searchPatients(term);
  const patientIds = hasil?.success
    ? [...new Set((hasil.data || []).map((p) => p.id).filter(Boolean))].slice(0, MAKS_PASIEN_CARI)
    : [];
  return { status, dari, sampai, invoice: term, patientIds: patientIds.length ? patientIds : null };
}

export const paymentService = {
  async saveVisitPayment(visitId, treatments, medications, payment) {
    const { data, error } = await supabase.rpc('save_visit_payment', {
      p_visit_id: visitId, p_treatments: treatments, p_medications: medications, p_payment: payment,
    });
    return error ? { success: false, error: error.message } : { success: true, data };
  },
  // Daftar pembayaran (per halaman) + ringkasan atas SELURUH hasil saringan (audit 23 Des 2026: U1, U1b, U1c).
  // Daftar dan ringkasan memakai saringan yang sama persis: status, rentang tanggal_pembayaran (zona waktu
  // perangkat klinik), dan pencarian (nomor invoice ATAU pasien yang cocok nama/No. RM/No. WA).
  async getAllPayments({ page = 1, limit = 20, searchTerm = '', statusFilter = 'all', dateFilter = 'all' } = {}) {
    try {
      const offset = (page - 1) * limit;
      const saring = await saringanPembayaran({ searchTerm, statusFilter, dateFilter });

      let query = supabase
        .from('payments')
        .select(`
          *,
          patient:patients!inner(nama_lengkap, no_rm),
          visit:visits(tanggal_kunjungan),
          processed_by_user:users(full_name)
        `, { count: 'exact' });

      if (saring.invoice || saring.patientIds) {
        const syarat = [];
        if (saring.invoice) syarat.push(`invoice_number.ilike.%${saring.invoice}%`);
        if (saring.patientIds?.length) syarat.push(`patient_id.in.(${saring.patientIds.join(',')})`);
        query = query.or(syarat.join(','));
      }
      if (saring.status) query = query.eq('status_pembayaran', saring.status);
      if (saring.dari) query = query.gte('tanggal_pembayaran', saring.dari);
      if (saring.sampai) query = query.lt('tanggal_pembayaran', saring.sampai);

      const [daftar, ringkasanRes] = await Promise.all([
        query.order('tanggal_pembayaran', { ascending: false }).range(offset, offset + limit - 1),
        supabase.rpc('ringkasan_pembayaran', {
          p_status: saring.status,
          p_dari: saring.dari,
          p_sampai: saring.sampai,
          p_invoice: saring.invoice,
          p_patient_ids: saring.patientIds,
        }),
      ]);
      const { data, error, count } = daftar;
      if (error) throw error;
      if (ringkasanRes?.error) console.error('Error fetching payment summary:', ringkasanRes.error);

      // Nama pasien disimpan terenkripsi (PGP:/ENC:) → dekripsi lewat jalur resmi (server hanya membuka untuk peran berhak).
      const rows = data || [];
      const names = await encryptionService.decryptBatch(rows.map((r) => r.patient?.nama_lengkap || ''));
      rows.forEach((r, i) => { if (r.patient) r.patient = { ...r.patient, nama_lengkap: names[i] ?? r.patient.nama_lengkap }; });
      return {
        success: true,
        data: rows,
        count,
        ringkasan: ringkasanRes?.error ? null : normalisasiRingkasan(ringkasanRes?.data),
      };
    } catch (error) {
      console.error('Error fetching payments:', error);
      return { success: false, error: error.message };
    }
  },

  // Get payment by ID
  async getPaymentById(id) {
    try {
      const { data, error } = await supabase
        .from('payments')
        .select(`
          *,
          patient:patients(*),
          visit:visits(*),
          processed_by_user:users(full_name)
        `)
        .eq('id', id)
        .single();

      if (error) throw error;
      return { success: true, data };
    } catch (error) {
      console.error('Error fetching payment:', error);
      return { success: false, error: error.message };
    }
  },

  // Get payment by visit ID
  // BUG FIX: Gunakan .maybeSingle() bukan .single() agar tidak throw error
  // saat belum ada pembayaran (PGRST116). .maybeSingle() mengembalikan null
  // jika tidak ada row, tanpa error.
  async getPaymentByVisitId(visitId) {
    try {
      const { data, error } = await supabase
        .from('payments')
        .select('*')
        .eq('visit_id', visitId)
        .maybeSingle();

      if (error) throw error;
      return { success: true, data: data || null };
    } catch (error) {
      console.error('Error fetching payment by visit:', error);
      return { success: false, error: error.message };
    }
  },

  // Create payment
  async createPayment(paymentData) {
    try {
      const user = (await supabase.auth.getUser()).data.user;

      const { data, error } = await supabase
        .from('payments')
        .insert([{
          ...paymentData,
          processed_by: user?.id
        }])
        .select()
        .single();

      if (error) throw error;
      return { success: true, data };
    } catch (error) {
      console.error('Error creating payment:', error);
      return { success: false, error: error.message };
    }
  },

  // Update payment
  async updatePayment(id, paymentData) {
    try {
      const { data, error } = await supabase
        .from('payments')
        .update(paymentData)
        .eq('id', id)
        .select()
        .single();

      if (error) throw error;
      return { success: true, data };
    } catch (error) {
      console.error('Error updating payment:', error);
      return { success: false, error: error.message };
    }
  },

  // Get payments by date range
  async getPaymentsByDateRange(startDate, endDate, { page = 1, limit = 20 } = {}) {
    try {
      const offset = (page - 1) * limit;
      const { data, error, count } = await supabase
        .from('payments')
        .select(`
          *,
          patient:patients(nama_lengkap, no_rm)
        `, { count: 'exact' })
        .gte('tanggal_pembayaran', startDate)
        .lte('tanggal_pembayaran', endDate)
        .order('tanggal_pembayaran', { ascending: false })
        .range(offset, offset + limit - 1);

      if (error) throw error;
      return { success: true, data, count };
    } catch (error) {
      console.error('Error fetching payments by date:', error);
      return { success: false, error: error.message };
    }
  },

  // Get payment statistics
  async getPaymentStatistics(startDate, endDate) {
    try {
      const { data, error } = await supabase
        .from('payments')
        .select('*')
        .gte('tanggal_pembayaran', startDate)
        .lte('tanggal_pembayaran', endDate);

      if (error) throw error;

      // Pendapatan hanya dari pembayaran LUNAS (pending/batal tidak ikut dihitung).
      const lunas = data.filter((p) => p.status_pembayaran === 'paid');
      const revenue = lunas.reduce((sum, p) => sum + (parseFloat(p.total_bayar) || 0), 0);
      const stats = {
        total_transactions: data.length,
        total_revenue: revenue,
        paid: lunas.length,
        pending: data.filter((p) => p.status_pembayaran === 'pending').length,
        average_transaction: lunas.length > 0 ? revenue / lunas.length : 0,
      };

      return { success: true, data: stats };
    } catch (error) {
      console.error('Error fetching payment statistics:', error);
      return { success: false, error: error.message };
    }
  },

  // Get daily revenue
  async getDailyRevenue(days = 30) {
    try {
      const endDate = getTodayLocal();
      const { start: startDate } = getLocalDateRange(days);

      const { data, error } = await supabase
        .from('v_daily_revenue')
        .select('*')
        .gte('tanggal', startDate)
        .lte('tanggal', endDate)
        .order('tanggal', { ascending: true });

      if (error) throw error;
      return { success: true, data };
    } catch (error) {
      console.error('Error fetching daily revenue:', error);
      return { success: false, error: error.message };
    }
  },

  // Get pending payments
  async getPendingPayments() {
    try {
      const { data, error } = await supabase
        .from('payments')
        .select(`
          *,
          patient:patients(nama_lengkap, no_rm, no_wa),
          visit:visits(tanggal_kunjungan)
        `)
        .eq('status_pembayaran', 'pending')
        .order('tanggal_pembayaran', { ascending: false });

      if (error) throw error;
      return { success: true, data };
    } catch (error) {
      console.error('Error fetching pending payments:', error);
      return { success: false, error: error.message };
    }
  }
};
