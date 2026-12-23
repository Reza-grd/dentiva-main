import { supabase } from './supabase.js';
import { getTodayLocal } from '../utils/dateUtils';

export const CASE_CATEGORIES = [
  { value: 'ortodonti', label: 'Ortodonti (Behel / Aligner)' },
  { value: 'implan', label: 'Implan Gigi' },
  { value: 'endodonti', label: 'Endodonti (PSA / Saluran Akar)' },
  { value: 'prostodonti', label: 'Prostodonti (Crown / Bridge / Gigi Tiruan)' },
  { value: 'estetika', label: 'Estetika (Veneer / Bleaching)' },
  { value: 'periodonti', label: 'Periodonti (Perawatan Gusi)' },
  { value: 'bedah', label: 'Bedah Mulut' },
  { value: 'lainnya', label: 'Lainnya' },
];

export const PAYMENT_SCHEMES = [
  { value: 'cicilan', label: 'Cicilan Bertahap' },
  { value: 'per_kunjungan', label: 'Bayar Per Kunjungan' },
  { value: 'lunas', label: 'Lunas di Awal' },
];

export const CASE_STATUS_LABELS = {
  draft: 'Draf',
  disetujui: 'Disetujui',
  berjalan: 'Berjalan',
  selesai: 'Selesai',
  batal: 'Dibatalkan',
};

export const STAGE_STATUS_LABELS = {
  rencana: 'Rencana',
  dijadwalkan: 'Dijadwalkan',
  selesai: 'Selesai',
  dilewati: 'Dilewati',
};

export const INSTALLMENT_STATUS_LABELS = {
  belum_bayar: 'Belum Bayar',
  sebagian: 'Sebagian',
  lunas: 'Lunas',
  batal: 'Batal',
};

/**
 * Tambah bulan ke tanggal YYYY-MM-DD secara aman (clamp hari ke akhir bulan target).
 */
export function tambahBulanIso(tanggalIso, jumlahBulan) {
  const base = tanggalIso && /^\d{4}-\d{2}-\d{2}$/.test(tanggalIso)
    ? tanggalIso
    : getTodayLocal();
  const [y, m, d] = base.split('-').map(Number);
  const targetMonthIndex = (m - 1) + Number(jumlahBulan || 0);
  const targetYear = y + Math.floor(targetMonthIndex / 12);
  const normalizedMonth = ((targetMonthIndex % 12) + 12) % 12;
  const maxDayInTarget = new Date(targetYear, normalizedMonth + 1, 0).getDate();
  const clampedDay = Math.min(d, maxDayInTarget);
  const mm = String(normalizedMonth + 1).padStart(2, '0');
  const dd = String(clampedDay).padStart(2, '0');
  return `${targetYear}-${mm}-${dd}`;
}

/**
 * Helper murni: hitung ringkasan nilai, terbayar, sisa paket, dan kesesuaian jadwal termin.
 */
export function hitungSisa(paket) {
  if (!paket || typeof paket !== 'object') {
    return {
      totalAgreed: 0,
      totalPaid: 0,
      sisaPaket: 0,
      totalScheduled: 0,
      selisihJadwal: 0,
      persenBayar: 0,
      isJadwalSesuai: true,
    };
  }

  const totalAgreed = paket.total_agreed_idr != null
    ? Math.max(0, Number(paket.total_agreed_idr) || 0)
    : Math.max(0, (Number(paket.total_estimated_idr) || 0) - (Number(paket.discount_idr) || 0));

  const installments = Array.isArray(paket.installments) ? paket.installments : [];
  const activeInstallments = installments.filter(
    (inst) => inst && inst.status !== 'batal' && !inst.dibatalkan
  );

  const paidFromInstallments = activeInstallments.reduce(
    (sum, inst) => sum + Math.max(0, Number(inst.amount_paid_idr) || 0),
    0
  );
  const totalPaid = paket.total_paid_idr != null
    ? Math.max(0, Number(paket.total_paid_idr) || 0)
    : paidFromInstallments;

  const totalScheduled = activeInstallments.reduce(
    (sum, inst) => sum + Math.max(0, Number(inst.amount_due_idr) || 0),
    0
  );

  const sisaPaket = Math.max(0, totalAgreed - totalPaid);
  const selisihJadwal = totalAgreed - totalScheduled;
  const persenBayar = totalAgreed > 0
    ? Math.min(100, Math.round((totalPaid / totalAgreed) * 100))
    : 0;

  return {
    totalAgreed,
    totalPaid,
    sisaPaket,
    totalScheduled,
    selisihJadwal,
    persenBayar,
    isJadwalSesuai: activeInstallments.length === 0 || selisihJadwal === 0,
  };
}

/**
 * Helper murni: bagi rata total biaya ke dalam N termin tiap intervalBulan bulan.
 * Pembulatan ke ribuan terdekat; selisih dimasukkan ke termin terakhir agar total persis sama.
 */
export function bagiRataTermin(total, n, tanggalMulai, intervalBulan = 1) {
  const totalInt = Math.round(Number(total) || 0);
  const count = Math.floor(Number(n) || 0);
  const stepBulan = Math.max(0, Math.floor(Number(intervalBulan ?? 1)));

  if (totalInt <= 0 || count <= 0) {
    return [];
  }

  const startIso = tanggalMulai && /^\d{4}-\d{2}-\d{2}$/.test(tanggalMulai)
    ? tanggalMulai
    : getTodayLocal();

  if (count === 1) {
    return [{
      installment_no: 1,
      label: 'Pelunasan',
      amount_due_idr: totalInt,
      due_date: startIso,
    }];
  }

  // Pembulatan ke ribuan; jika membuat termin terakhir <= 0, turunkan ke floor ribuan atau floor satuan
  let baseAmount = Math.round((totalInt / count) / 1000) * 1000;
  if (baseAmount <= 0 || baseAmount * (count - 1) >= totalInt) {
    baseAmount = Math.floor((totalInt / count) / 1000) * 1000;
  }
  if (baseAmount <= 0 || baseAmount * (count - 1) >= totalInt) {
    baseAmount = Math.floor(totalInt / count);
  }

  const result = [];
  let accumulated = 0;

  for (let i = 0; i < count; i += 1) {
    const isLast = i === count - 1;
    const amount = isLast ? (totalInt - accumulated) : baseAmount;
    accumulated += amount;
    result.push({
      installment_no: i + 1,
      label: i === 0 ? 'DP / Termin 1' : `Termin ${i + 1}`,
      amount_due_idr: amount,
      due_date: tambahBulanIso(startIso, i * stepBulan),
    });
  }

  return result;
}

export const treatmentPlanCaseService = {
  /**
   * Ambil semua paket rencana perawatan pasien beserta tahapan & termin (khusus dokter).
   */
  async getCasesByPatient(patientId) {
    try {
      const { data, error } = await supabase
        .from('treatment_plan_cases')
        .select(`
          *,
          stages:treatment_plan_stages(*),
          installments:treatment_plan_installments(*)
        `)
        .eq('patient_id', patientId)
        .order('created_at', { ascending: false });

      if (error) throw error;

      const sorted = (data || []).map((c) => ({
        ...c,
        stages: [...(c.stages || [])].sort((a, b) => (a.stage_order || 0) - (b.stage_order || 0)),
        installments: [...(c.installments || [])].sort((a, b) => (a.installment_no || 0) - (b.installment_no || 0)),
      }));

      return { success: true, data: sorted };
    } catch (error) {
      console.error('Gagal memuat paket rencana perawatan:', error);
      return { success: false, error: error.message };
    }
  },

  /**
   * Ambil satu paket rencana perawatan beserta tahapan & termin.
   */
  async getCaseById(caseId) {
    try {
      const { data, error } = await supabase
        .from('treatment_plan_cases')
        .select(`
          *,
          stages:treatment_plan_stages(*),
          installments:treatment_plan_installments(*)
        `)
        .eq('id', caseId)
        .single();

      if (error) throw error;

      return {
        success: true,
        data: {
          ...data,
          stages: [...(data.stages || [])].sort((a, b) => (a.stage_order || 0) - (b.stage_order || 0)),
          installments: [...(data.installments || [])].sort((a, b) => (a.installment_no || 0) - (b.installment_no || 0)),
        },
      };
    } catch (error) {
      console.error('Gagal memuat detail paket:', error);
      return { success: false, error: error.message };
    }
  },

  async createCase(payload) {
    try {
      const { data, error } = await supabase
        .from('treatment_plan_cases')
        .insert([payload])
        .select()
        .single();

      if (error) throw error;
      return { success: true, data };
    } catch (error) {
      console.error('Gagal membuat paket rencana perawatan:', error);
      return { success: false, error: error.message };
    }
  },

  async updateCase(caseId, updates) {
    try {
      const { data, error } = await supabase
        .from('treatment_plan_cases')
        .update(updates)
        .eq('id', caseId)
        .select()
        .single();

      if (error) throw error;
      return { success: true, data };
    } catch (error) {
      console.error('Gagal memperbarui paket rencana perawatan:', error);
      return { success: false, error: error.message };
    }
  },

  async deleteCase(caseId) {
    try {
      const { error } = await supabase
        .from('treatment_plan_cases')
        .delete()
        .eq('id', caseId);

      if (error) throw error;
      return { success: true };
    } catch (error) {
      console.error('Gagal menghapus paket rencana perawatan:', error);
      return { success: false, error: error.message };
    }
  },

  // --- Tahapan (treatment_plan_stages) ---

  async createStage(payload) {
    try {
      const { data, error } = await supabase
        .from('treatment_plan_stages')
        .insert([payload])
        .select()
        .single();

      if (error) throw error;
      return { success: true, data };
    } catch (error) {
      console.error('Gagal menambah tahap perawatan:', error);
      return { success: false, error: error.message };
    }
  },

  async updateStage(stageId, updates) {
    try {
      const { data, error } = await supabase
        .from('treatment_plan_stages')
        .update(updates)
        .eq('id', stageId)
        .select()
        .single();

      if (error) throw error;
      return { success: true, data };
    } catch (error) {
      console.error('Gagal memperbarui tahap perawatan:', error);
      return { success: false, error: error.message };
    }
  },

  async deleteStage(stageId) {
    try {
      const { error } = await supabase
        .from('treatment_plan_stages')
        .delete()
        .eq('id', stageId);

      if (error) throw error;
      return { success: true };
    } catch (error) {
      console.error('Gagal menghapus tahap perawatan:', error);
      return { success: false, error: error.message };
    }
  },

  /**
   * Tukar urutan dua tahap secara aman terhadap constraint unique (case_id, stage_order)
   * menggunakan nomor urutan sementara (200).
   */
  async swapStageOrder(stageA, stageB) {
    try {
      const tempOrder = 200;
      const orderA = stageA.stage_order;
      const orderB = stageB.stage_order;

      const r1 = await supabase
        .from('treatment_plan_stages')
        .update({ stage_order: tempOrder })
        .eq('id', stageA.id);
      if (r1.error) throw r1.error;

      const r2 = await supabase
        .from('treatment_plan_stages')
        .update({ stage_order: orderA })
        .eq('id', stageB.id);
      if (r2.error) throw r2.error;

      const r3 = await supabase
        .from('treatment_plan_stages')
        .update({ stage_order: orderB })
        .eq('id', stageA.id);
      if (r3.error) throw r3.error;

      return { success: true };
    } catch (error) {
      console.error('Gagal menukar urutan tahap:', error);
      return { success: false, error: error.message };
    }
  },

  // --- Termin cicilan (treatment_plan_installments) ---

  async createInstallment(payload) {
    try {
      const { data, error } = await supabase
        .from('treatment_plan_installments')
        .insert([payload])
        .select()
        .single();

      if (error) throw error;
      return { success: true, data };
    } catch (error) {
      console.error('Gagal menambah termin cicilan:', error);
      return { success: false, error: error.message };
    }
  },

  async createInstallmentsBulk(items) {
    try {
      const { data, error } = await supabase
        .from('treatment_plan_installments')
        .insert(items)
        .select();

      if (error) throw error;
      return { success: true, data: data || [] };
    } catch (error) {
      console.error('Gagal membuat jadwal termin:', error);
      return { success: false, error: error.message };
    }
  },

  async updateInstallment(installmentId, updates) {
    try {
      const { data, error } = await supabase
        .from('treatment_plan_installments')
        .update(updates)
        .eq('id', installmentId)
        .select()
        .single();

      if (error) throw error;
      return { success: true, data };
    } catch (error) {
      console.error('Gagal memperbarui termin cicilan:', error);
      return { success: false, error: error.message };
    }
  },

  async deleteInstallment(installmentId) {
    try {
      const { error } = await supabase
        .from('treatment_plan_installments')
        .delete()
        .eq('id', installmentId);

      if (error) throw error;
      return { success: true };
    } catch (error) {
      console.error('Gagal menghapus termin cicilan:', error);
      return { success: false, error: error.message };
    }
  },

  /**
   * Ambil riwayat alokasi pembayaran cicilan untuk daftar installment_id.
   */
  async getInstallmentAllocations(installmentIds) {
    if (!Array.isArray(installmentIds) || installmentIds.length === 0) {
      return { success: true, data: [] };
    }
    try {
      const { data, error } = await supabase
        .from('treatment_plan_installment_payments')
        .select('id, installment_id, payment_id, amount_idr, processed_by, created_at, voided_at, void_reason')
        .in('installment_id', installmentIds)
        .order('created_at', { ascending: false });

      if (error) throw error;
      return { success: true, data: data || [] };
    } catch (error) {
      console.error('Gagal memuat riwayat alokasi cicilan:', error);
      return { success: false, error: error.message };
    }
  },

  /**
   * Ambil foto klinis pasien yang ditautkan ke paket rencana perawatan ini.
   */
  async getPhotosByCase(caseId) {
    try {
      const { data, error } = await supabase
        .from('patient_media')
        .select('*')
        .eq('treatment_plan_case_id', caseId)
        .order('taken_at', { ascending: true, nullsFirst: false })
        .order('created_at', { ascending: true });

      if (error) throw error;
      return { success: true, data: data || [] };
    } catch (error) {
      console.error('Gagal memuat foto paket:', error);
      return { success: false, error: error.message };
    }
  },

  // --- RPC Kontrak K3 ---

  async bayarCicilan({ installmentId, paymentId, amountIdr }) {
    try {
      const { data, error } = await supabase.rpc('bayar_cicilan_rencana', {
        p_installment_id: installmentId,
        p_payment_id: paymentId,
        p_amount_idr: Math.round(Number(amountIdr) || 0),
      });
      if (error) throw error;
      return { success: true, data };
    } catch (error) {
      console.error('Gagal mengalokasikan pembayaran cicilan:', error);
      return { success: false, error: error.message };
    }
  },

  async batalkanAlokasi({ alokasiId, alasan }) {
    try {
      const { data, error } = await supabase.rpc('batalkan_alokasi_cicilan', {
        p_alokasi_id: alokasiId,
        p_alasan: alasan,
      });
      if (error) throw error;
      return { success: true, data };
    } catch (error) {
      console.error('Gagal membatalkan alokasi cicilan:', error);
      return { success: false, error: error.message };
    }
  },

  async getRencanaUntukKasir(patientId) {
    try {
      const { data, error } = await supabase.rpc('rencana_untuk_kasir', {
        p_patient_id: patientId,
      });
      if (error) throw error;
      return { success: true, data: Array.isArray(data) ? data : [] };
    } catch (error) {
      console.error('Gagal memuat rencana untuk kasir:', error);
      return { success: false, error: error.message };
    }
  },

  async getCicilanJatuhTempo(sampaiTanggal = null) {
    try {
      const params = sampaiTanggal ? { p_sampai: sampaiTanggal } : {};
      const { data, error } = await supabase.rpc('cicilan_jatuh_tempo', params);
      if (error) throw error;
      return { success: true, data: Array.isArray(data) ? data : [] };
    } catch (error) {
      console.error('Gagal memuat daftar cicilan jatuh tempo:', error);
      return { success: false, error: error.message };
    }
  },

  async getRingkasanPiutangRencana() {
    try {
      const { data, error } = await supabase.rpc('ringkasan_piutang_rencana');
      if (error) throw error;
      return { success: true, data };
    } catch (error) {
      console.error('Gagal memuat ringkasan piutang rencana:', error);
      return { success: false, error: error.message };
    }
  },
};
