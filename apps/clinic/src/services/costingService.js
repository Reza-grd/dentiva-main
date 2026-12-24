import { supabase } from './supabase.js';
import logger from '../utils/logger.js';

export const costingService = {
  // ==========================================
  // BIAYA OPERASIONAL (OVERHEAD)
  // ==========================================
  async getOverheadCosts() {
    try {
      const { data, error } = await supabase
        .from('overhead_costs')
        .select('*')
        .order('kategori', { ascending: true })
        .order('nama_biaya', { ascending: true });
      if (error) throw error;
      return { success: true, data: data ?? [] };
    } catch (error) {
      logger.error('Error fetching overhead costs:', error);
      return { success: false, error: error.message };
    }
  },

  async upsertOverheadCost(payload) {
    try {
      const { data, error } = await supabase
        .from('overhead_costs')
        .upsert(payload)
        .select()
        .single();
      if (error) throw error;
      return { success: true, data };
    } catch (error) {
      logger.error('Error upserting overhead cost:', error);
      return { success: false, error: error.message };
    }
  },

  async deleteOverheadCost(id) {
    try {
      const { error } = await supabase
        .from('overhead_costs')
        .delete()
        .eq('id', id);
      if (error) throw error;
      return { success: true };
    } catch (error) {
      logger.error('Error deleting overhead cost:', error);
      return { success: false, error: error.message };
    }
  },

  /**
   * Target biaya bulan itu. Bulan yang belum diatur memakai target terakhir sebelumnya (aturan server yang sama);
   * hasilnya memakai periode yang diminta dan `diteruskan_dari` = bulan asalnya, tanpa menulis apa pun.
   */
  async getMonthlyOverheadTarget(periode) {
    try {
      // periode format YYYY-MM-01
      const { data, error } = await supabase
        .from('overhead_monthly_target')
        .select('*')
        .lte('periode', periode)
        .order('periode', { ascending: false })
        .limit(1)
        .maybeSingle();
      if (error) throw error;
      if (!data || data.periode === periode) return { success: true, data };
      return { success: true, data: { ...data, id: null, periode, diteruskan_dari: data.periode } };
    } catch (error) {
      logger.error('Error fetching monthly overhead target:', error);
      return { success: false, error: error.message };
    }
  },

  async setMonthlyOverheadTarget(periode, totalOverhead, totalWeight, catatan = '') {
    try {
      const { data, error } = await supabase
        .from('overhead_monthly_target')
        .upsert({
          periode,
          total_overhead_bulanan: totalOverhead,
          total_bobot_estimasi: totalWeight,
          catatan
        }, { onConflict: 'clinic_id,periode' }) // unik per klinik
        .select()
        .single();
      if (error) throw error;
      return { success: true, data };
    } catch (error) {
      logger.error('Error setting monthly overhead target:', error);
      return { success: false, error: error.message };
    }
  },

  // ==========================================
  // RESEP BAHAN PER PERAWATAN (BOM)
  // ==========================================
  async getTreatmentMaterials(treatmentId) {
    try {
      const { data, error } = await supabase
        .from('treatment_materials')
        .select(`
          *,
          master_bahan (
            nama_bahan,
            satuan_dasar,
            harga_rata2,
            stok_saat_ini
          )
        `)
        .eq('treatment_id', treatmentId)
        .order('created_at', { ascending: true });
      if (error) throw error;
      return { success: true, data };
    } catch (error) {
      logger.error('Error fetching treatment materials:', error);
      return { success: false, error: error.message };
    }
  },

  async upsertTreatmentMaterial(payload) {
    try {
      const { data, error } = await supabase
        .from('treatment_materials')
        .upsert(payload)
        .select()
        .single();
      if (error) throw error;
      return { success: true, data };
    } catch (error) {
      logger.error('Error upserting treatment material:', error);
      return { success: false, error: error.message };
    }
  },

  async deleteTreatmentMaterial(id) {
    try {
      const { error } = await supabase
        .from('treatment_materials')
        .delete()
        .eq('id', id);
      if (error) throw error;
      return { success: true };
    } catch (error) {
      logger.error('Error deleting treatment material:', error);
      return { success: false, error: error.message };
    }
  },

  // ==========================================
  // KALKULASI & LAPORAN
  // ==========================================
  async calculateTreatmentOverheadShare(treatmentId) {
    try {
      // 1. Ambil tier dari treatment
      const { data: treatment, error: treatmentErr } = await supabase
        .from('treatments')
        .select('tier')
        .eq('id', treatmentId)
        .single();
      if (treatmentErr) throw treatmentErr;

      // 2. Ambil bobot dari tier_weights
      const { data: tierWeight, error: tierErr } = await supabase
        .from('tier_weights')
        .select('bobot')
        .eq('tier', treatment?.tier || 'sedang')
        .single();
      if (tierErr) throw tierErr;
      const bobot = tierWeight?.bobot || 1;

      // 3. Ambil target overhead bulan berjalan
      const currentMonth = new Date().toISOString().substring(0, 8) + '01'; // YYYY-MM-01
      const { data: target, error: targetErr } = await supabase
        .from('overhead_monthly_target')
        .select('overhead_per_unit_bobot')
        .lte('periode', currentMonth) // bulan yang belum diatur memakai target terakhir
        .order('periode', { ascending: false })
        .limit(1)
        .maybeSingle();
      if (targetErr) throw targetErr;
      
      const overheadPerUnit = target?.overhead_per_unit_bobot || 0;
      
      return { 
        success: true, 
        data: {
          tier: treatment?.tier,
          bobot: bobot,
          overhead_per_unit: overheadPerUnit,
          estimated_overhead: bobot * overheadPerUnit
        }
      };
    } catch (error) {
      logger.error('Error calculating treatment overhead share:', error);
      return { success: false, error: error.message };
    }
  },

  async getTreatmentCostSnapshot(visitTreatmentId) {
    try {
      const { data, error } = await supabase
        .from('treatment_cost_snapshot')
        .select('*')
        .eq('visit_treatment_id', visitTreatmentId)
        .maybeSingle();
      if (error) throw error;
      return { success: true, data };
    } catch (error) {
      logger.error('Error fetching treatment cost snapshot:', error);
      return { success: false, error: error.message };
    }
  },

  async getProfitabilityReport(startDate, endDate) {
    try {
      const { data, error } = await supabase.rpc('report_profitability_summary', {
        p_start: startDate || null,
        p_end: endDate || null,
      });
      if (error) throw error;

      const payload = data && typeof data === 'object' ? data : {};
      const ringkasan = payload.ringkasan || {};
      const perTindakan = Array.isArray(payload.per_tindakan) ? payload.per_tindakan : [];

      return {
        success: true,
        data: {
          periode: {
            start_date: payload.periode?.start_date || startDate || null,
            end_date: payload.periode?.end_date || endDate || null,
          },
          ringkasan: {
            total_transaksi: Number(ringkasan.total_transaksi) || 0,
            total_kuantitas: Number(ringkasan.total_kuantitas) || 0,
            total_pendapatan_idr: Number(ringkasan.total_pendapatan_idr) || 0,
            total_bahan_idr: Number(ringkasan.total_bahan_idr) || 0,
            total_overhead_idr: Number(ringkasan.total_overhead_idr) || 0,
            total_modal_idr: Number(ringkasan.total_modal_idr) || 0,
            total_margin_idr: Number(ringkasan.total_margin_idr) || 0,
            margin_persen: Number(ringkasan.margin_persen) || 0,
          },
          per_tindakan: perTindakan.map((row) => ({
            treatment_id: row.treatment_id ?? null,
            nama_treatment: row.nama_treatment || 'Tindakan Lainnya',
            kategori: row.kategori || 'Lainnya',
            jumlah_transaksi: Number(row.jumlah_transaksi) || 0,
            total_kuantitas: Number(row.total_kuantitas) || 0,
            total_harga_jual_idr: Number(row.total_harga_jual_idr) || 0,
            total_bahan_idr: Number(row.total_bahan_idr) || 0,
            total_overhead_idr: Number(row.total_overhead_idr) || 0,
            total_modal_idr: Number(row.total_modal_idr) || 0,
            total_margin_idr: Number(row.total_margin_idr) || 0,
            margin_persen: Number(row.margin_persen) || 0,
          })),
        },
      };
    } catch (error) {
      logger.error('Gagal memuat laporan profitabilitas agregat:', error);
      return { success: false, error: error.message || 'Gagal memuat laporan profitabilitas' };
    }
  }
};
