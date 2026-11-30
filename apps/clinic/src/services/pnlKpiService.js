import { supabase } from './supabase.js';
import logger from '../utils/logger.js';

export const AMBANG_KPI_DEFAULT = {
  collection_ratio_min_pct: 98,
  bahan_ratio_max_pct: 8,
  lab_ratio_max_pct: 10,
  sdm_ratio_max_pct: 45,
  overhead_ratio_max_pct: 65,
  case_acceptance_min_pct: 80,
  aging_lancar_min_pct: 75,
};

export const LABEL_BASIS_BAHAN = {
  snapshot_tindakan: 'HPP bahan dari catatan pemakaian per tindakan',
  pengeluaran_stok: 'HPP bahan dari pengeluaran pembelian bahan',
  kosong: 'Belum ada catatan biaya bahan',
};

export const LABEL_BASIS_SDM = {
  payroll_disetujui: 'Gaji dari daftar penggajian disetujui',
  pengeluaran_gaji: 'Gaji dari catatan pengeluaran Gaji',
  estimasi_payroll_draft: 'Perkiraan dari draf penggajian (belum disetujui)',
  kosong: 'Belum ada catatan penggajian atau gaji',
};

export const pnlKpiService = {
  /**
   * Mengambil laporan Laba Rugi berjenjang (P&L) berbasis sumber tunggal (SSOT).
   */
  async getPnl(startDate = null, endDate = null) {
    try {
      const { data, error } = await supabase.rpc('report_pnl', {
        p_start: startDate || null,
        p_end: endDate || null,
      });
      if (error) throw error;
      return { success: true, data };
    } catch (error) {
      logger.error('Gagal memuat laporan laba rugi:', error);
      return { success: false, error: error.message || 'Gagal memuat laporan laba rugi' };
    }
  },

  /**
   * Mengambil 7 indikator KPI kesehatan klinik beserta status lampu & ambangnya.
   */
  async getKpi(startDate = null, endDate = null) {
    try {
      const { data, error } = await supabase.rpc('report_kpi', {
        p_start: startDate || null,
        p_end: endDate || null,
      });
      if (error) throw error;
      return { success: true, data };
    } catch (error) {
      logger.error('Gagal memuat laporan KPI klinik:', error);
      return { success: false, error: error.message || 'Gagal memuat laporan KPI klinik' };
    }
  },

  /**
   * Memuat laporan Laba Rugi dan KPI secara bersamaan untuk periode yang sama.
   */
  async getPnlAndKpi(startDate = null, endDate = null) {
    const [pnlRes, kpiRes] = await Promise.all([
      this.getPnl(startDate, endDate),
      this.getKpi(startDate, endDate),
    ]);
    if (!pnlRes.success) {
      return { success: false, error: pnlRes.error };
    }
    if (!kpiRes.success) {
      return { success: false, error: kpiRes.error };
    }
    return {
      success: true,
      data: {
        pnl: pnlRes.data,
        kpi: kpiRes.data,
      },
    };
  },

  /**
   * Menyimpan pengaturan ambang target 7 KPI milik klinik (khusus admin).
   */
  async simpanAmbangKpi(ambang = {}) {
    try {
      const { data, error } = await supabase.rpc('simpan_ambang_kpi', {
        p_collection_ratio_min_pct: Number(ambang.collection_ratio_min_pct),
        p_bahan_ratio_max_pct: Number(ambang.bahan_ratio_max_pct),
        p_lab_ratio_max_pct: Number(ambang.lab_ratio_max_pct),
        p_sdm_ratio_max_pct: Number(ambang.sdm_ratio_max_pct),
        p_overhead_ratio_max_pct: Number(ambang.overhead_ratio_max_pct),
        p_case_acceptance_min_pct: Number(ambang.case_acceptance_min_pct),
        p_aging_lancar_min_pct: Number(ambang.aging_lancar_min_pct),
      });
      if (error) throw error;
      return { success: true, data };
    } catch (error) {
      logger.error('Gagal menyimpan ambang KPI klinik:', error);
      return { success: false, error: error.message || 'Gagal menyimpan ambang KPI klinik' };
    }
  },
};
