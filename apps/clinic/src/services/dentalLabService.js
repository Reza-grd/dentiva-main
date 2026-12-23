import { supabase } from './supabase.js';
import { getTodayLocal } from '../utils/dateUtils';

export const PROSTHESIS_TYPES = [
  { value: 'crown', label: 'Crown (Mahkota)' },
  { value: 'bridge', label: 'Bridge (Jembatan)' },
  { value: 'veneer', label: 'Veneer' },
  { value: 'denture_full', label: 'Gigi Tiruan Penuh (Full Denture)' },
  { value: 'denture_partial', label: 'Gigi Tiruan Sebagian (Partial Denture)' },
  { value: 'inlay_onlay', label: 'Inlay / Onlay' },
  { value: 'retainer', label: 'Retainer' },
  { value: 'aligner', label: 'Clear Aligner' },
  { value: 'night_guard', label: 'Night Guard / Splint' },
  { value: 'implant_abutment', label: 'Implant Abutment / Crown' },
  { value: 'lainnya', label: 'Lainnya' },
];

export const PROSTHESIS_NO_TOOTH_REQUIRED = [
  'denture_full',
  'retainer',
  'aligner',
  'night_guard',
];

export const LAB_STATUS_LABELS = {
  draft: 'Draf',
  dikirim: 'Dikirim ke Lab',
  dikerjakan: 'Dikerjakan',
  try_in: 'Try-In',
  revisi: 'Revisi',
  diterima: 'Diterima',
  terpasang: 'Terpasang / Selesai',
  batal: 'Dibatalkan',
};

/**
 * Transisi status yang diizinkan sesuai kontrak server K4 (`ubah_status_order_lab`).
 */
export const TRANSISI_STATUS = {
  draft: ['dikirim', 'batal'],
  dikirim: ['dikerjakan', 'try_in', 'diterima', 'batal'],
  dikerjakan: ['try_in', 'diterima', 'batal'],
  try_in: ['revisi', 'diterima', 'terpasang'],
  revisi: ['dikirim', 'dikerjakan', 'try_in', 'diterima', 'batal'],
  diterima: ['try_in', 'revisi', 'terpasang'],
  terpasang: [],
  batal: [],
};

export const MATERIAL_SUGGESTIONS = [
  'Zirconia Monolithic',
  'Zirconia Layered',
  'E.max (Lithium Disilicate)',
  'PFM (Porcelain Fused to Metal)',
  'Akrilik',
  'Valplast / Flexi',
  'Metal Frame (Co-Cr)',
  'Komposit Indirect',
  'Thermoplastic Clear',
];

export const SHADE_VITA_CLASSICAL = [
  'A1', 'A2', 'A3', 'A3.5', 'A4',
  'B1', 'B2', 'B3', 'B4',
  'C1', 'C2', 'C3', 'C4',
  'D2', 'D3', 'D4',
  'BL1', 'BL2', 'BL3', 'BL4',
];

export const SHADE_VITA_3D = [
  '0M1', '0M2', '0M3',
  '1M1', '1M2',
  '2L1.5', '2L2.5', '2M1', '2M2', '2M3', '2R1.5', '2R2.5',
  '3L1.5', '3L2.5', '3M1', '3M2', '3M3', '3R1.5', '3R2.5',
  '4L1.5', '4L2.5', '4M1', '4M2', '4M3', '4R1.5', '4R2.5',
  '5M1', '5M2', '5M3',
];

/** Pola telepon lab sesuai CHECK server: ^\+?[0-9 ()-]{6,20}$ */
export const LAB_PHONE_REGEX = /^\+?[0-9 ()-]{6,20}$/;

export function isValidLabPhone(phone) {
  if (!phone || !String(phone).trim()) return true; // opsional
  return LAB_PHONE_REGEX.test(String(phone).trim());
}

/**
 * Filter daftar transisi yang boleh dipilih oleh peran tertentu.
 * Resepsionis tidak boleh menandai `terpasang`.
 */
export function getAllowedTransitions(currentStatus, role) {
  const base = TRANSISI_STATUS[currentStatus] || [];
  if (role === 'resepsionis') {
    return base.filter((st) => st !== 'terpasang');
  }
  return base;
}

/**
 * Apakah status tujuan mewajibkan catatan alasan minimal 5 huruf.
 */
export function requiresStatusNote(targetStatus) {
  return targetStatus === 'revisi' || targetStatus === 'batal';
}

/**
 * Parse YYYY-MM-DD ke timestamp UTC tengah malam agar perhitungan selisih hari deterministik.
 */
function parseIsoDayUtc(iso) {
  if (!iso) return null;
  const str = String(iso).slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(str)) return null;
  const [y, m, d] = str.split('-').map(Number);
  return Date.UTC(y, m - 1, d);
}

/**
 * Helper murni: apakah order lab berstatus kritis terhadap jadwal kontrol atau terlambat.
 * Kritis jika status aktif di lab ('dikirim'|'dikerjakan'|'revisi') dan:
 * - sudah lewat estimated_ready_date (terlambat), ATAU
 * - estimated_ready_date kurang dari 2 hari sebelum tanggalKontrol (atau sesudahnya).
 */
export function isKritis(order, tanggalKontrol = null, todayIso = null) {
  if (!order || !['dikirim', 'dikerjakan', 'revisi'].includes(order.status)) {
    return false;
  }
  const readyMs = parseIsoDayUtc(order.estimated_ready_date);
  const todayMs = parseIsoDayUtc(todayIso || getTodayLocal());
  const controlMs = parseIsoDayUtc(tanggalKontrol || order.next_visit_date);

  if (readyMs != null && todayMs != null && readyMs < todayMs) {
    return true;
  }
  if (readyMs != null && controlMs != null) {
    const diffDays = (controlMs - readyMs) / (1000 * 60 * 60 * 24);
    if (diffDays < 2) return true;
  }
  return false;
}

/**
 * Helper murni: apakah order terlambat dari perkiraan siap.
 */
export function isTerlambat(order, todayIso = null) {
  if (!order || !['dikirim', 'dikerjakan', 'revisi'].includes(order.status)) {
    return false;
  }
  const readyMs = parseIsoDayUtc(order.estimated_ready_date);
  const todayMs = parseIsoDayUtc(todayIso || getTodayLocal());
  return readyMs != null && todayMs != null && readyMs < todayMs;
}

export const dentalLabService = {
  // --- Master Lab (dental_labs) ---

  async getLabs({ includeInactive = false } = {}) {
    try {
      let query = supabase
        .from('dental_labs')
        .select('*')
        .order('is_active', { ascending: false })
        .order('name', { ascending: true });
      if (!includeInactive) {
        query = query.eq('is_active', true);
      }
      const { data, error } = await query;
      if (error) throw error;
      return { success: true, data: data || [] };
    } catch (error) {
      console.error('Gagal memuat master lab gigi:', error);
      return { success: false, error: error.message };
    }
  },

  async createLab(payload) {
    try {
      const { data, error } = await supabase
        .from('dental_labs')
        .insert([payload])
        .select()
        .single();
      if (error) throw error;
      return { success: true, data };
    } catch (error) {
      console.error('Gagal menambah lab gigi:', error);
      return { success: false, error: error.message };
    }
  },

  async updateLab(id, updates) {
    try {
      const { data, error } = await supabase
        .from('dental_labs')
        .update(updates)
        .eq('id', id)
        .select()
        .single();
      if (error) throw error;
      return { success: true, data };
    } catch (error) {
      console.error('Gagal memperbarui lab gigi:', error);
      return { success: false, error: error.message };
    }
  },

  async deactivateLab(id) {
    return this.updateLab(id, { is_active: false });
  },

  // --- Order Lab (dental_lab_orders) ---

  async getOrders({ patientId = null, status = null } = {}) {
    try {
      let query = supabase
        .from('dental_lab_orders')
        .select(`
          *,
          lab:dental_labs(id, name, phone, contact_person, default_turnaround_days),
          doctor:users!dental_lab_orders_doctor_id_fkey(id, full_name),
          patient:patients(id, nama_lengkap, no_rm),
          next_visit:visits!dental_lab_orders_next_visit_id_fkey(id, tanggal_kunjungan, jam_kunjungan, status)
        `)
        .order('created_at', { ascending: false });

      if (patientId) query = query.eq('patient_id', patientId);
      if (status && status !== 'all') query = query.eq('status', status);

      const { data, error } = await query;
      if (error) throw error;
      return { success: true, data: data || [] };
    } catch (error) {
      console.error('Gagal memuat daftar order lab:', error);
      return { success: false, error: error.message };
    }
  },

  async getOrdersByNextVisitIds(visitIds = []) {
    if (!Array.isArray(visitIds) || visitIds.length === 0) {
      return { success: true, data: [] };
    }
    try {
      const { data, error } = await supabase
        .from('dental_lab_orders')
        .select('id, order_number, status, estimated_ready_date, next_visit_id, lab:dental_labs(name)')
        .in('next_visit_id', visitIds)
        .not('status', 'in', '(batal,terpasang)');
      if (error) throw error;
      return { success: true, data: data || [] };
    } catch (error) {
      console.error('Gagal memuat status lab untuk jadwal:', error);
      return { success: false, error: error.message };
    }
  },

  async createOrder(payload) {
    try {
      const { data, error } = await supabase
        .from('dental_lab_orders')
        .insert([payload])
        .select()
        .single();
      if (error) throw error;
      return { success: true, data };
    } catch (error) {
      console.error('Gagal membuat order lab:', error);
      return { success: false, error: error.message };
    }
  },

  async updateOrder(id, updates) {
    try {
      const { data, error } = await supabase
        .from('dental_lab_orders')
        .update(updates)
        .eq('id', id)
        .select()
        .single();
      if (error) throw error;
      return { success: true, data };
    } catch (error) {
      console.error('Gagal memperbarui order lab:', error);
      return { success: false, error: error.message };
    }
  },

  async deleteOrder(id) {
    try {
      const { error } = await supabase
        .from('dental_lab_orders')
        .delete()
        .eq('id', id);
      if (error) throw error;
      return { success: true };
    } catch (error) {
      console.error('Gagal menghapus order lab:', error);
      return { success: false, error: error.message };
    }
  },

  async getOrderLogs(orderId) {
    try {
      const { data, error } = await supabase
        .from('dental_lab_order_logs')
        .select('id, order_id, from_status, to_status, changed_by, notes, created_at')
        .eq('order_id', orderId)
        .order('created_at', { ascending: false });
      if (error) throw error;
      return { success: true, data: data || [] };
    } catch (error) {
      console.error('Gagal memuat riwayat status order lab:', error);
      return { success: false, error: error.message };
    }
  },

  // --- RPC Kontrak K4 ---

  async ubahStatusOrder({ orderId, status, catatan = null }) {
    try {
      const { data, error } = await supabase.rpc('ubah_status_order_lab', {
        p_order_id: orderId,
        p_status: status,
        p_catatan: catatan,
      });
      if (error) throw error;
      return { success: true, data };
    } catch (error) {
      console.error('Gagal mengubah status order lab:', error);
      return { success: false, error: error.message };
    }
  },

  async getOrderPeringatan() {
    try {
      const { data, error } = await supabase.rpc('order_lab_peringatan');
      if (error) throw error;
      return { success: true, data: Array.isArray(data) ? data : [] };
    } catch (error) {
      console.error('Gagal memuat peringatan order lab:', error);
      return { success: false, error: error.message };
    }
  },

  async getDaftarOrderAdmin({ dari = null, sampai = null } = {}) {
    try {
      const { data, error } = await supabase.rpc('daftar_order_lab_admin', {
        p_dari: dari,
        p_sampai: sampai,
      });
      if (error) throw error;
      return { success: true, data: Array.isArray(data) ? data : [] };
    } catch (error) {
      console.error('Gagal memuat daftar biaya lab admin:', error);
      return { success: false, error: error.message };
    }
  },

  async catatBiayaKePengeluaran({ orderId, tanggal = null }) {
    try {
      const params = { p_order_id: orderId };
      if (tanggal) params.p_tanggal = tanggal;
      const { data, error } = await supabase.rpc('catat_biaya_lab_ke_pengeluaran', params);
      if (error) throw error;
      return { success: true, data };
    } catch (error) {
      console.error('Gagal mencatat biaya lab ke pengeluaran:', error);
      return { success: false, error: error.message };
    }
  },
};
