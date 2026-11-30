import { supabase } from './supabase.js';
import logger from '../utils/logger.js';

export const URUTAN_METODE_NON_TUNAI = ['transfer', 'qris', 'debit', 'credit', 'insurance'];

export const LABEL_METODE_PEMBAYARAN = {
  cash: 'Tunai',
  transfer: 'Transfer Bank',
  qris: 'QRIS',
  debit: 'Kartu Debit',
  credit: 'Kartu Kredit',
  insurance: 'Asuransi',
};

export const PETA_NON_TUNAI_KOSONG = {
  transfer: 0,
  qris: 0,
  debit: 0,
  credit: 0,
  insurance: 0,
};

const normalisasiPetaNonTunai = (raw) => {
  const src = raw && typeof raw === 'object' ? raw : {};
  return {
    transfer: Number(src.transfer) || 0,
    qris: Number(src.qris) || 0,
    debit: Number(src.debit) || 0,
    credit: Number(src.credit) || 0,
    insurance: Number(src.insurance) || 0,
  };
};

export const hitungTotalNonTunai = (peta) => {
  const norm = normalisasiPetaNonTunai(peta);
  return URUTAN_METODE_NON_TUNAI.reduce((sum, key) => sum + norm[key], 0);
};

export const cashierShiftService = {
  /**
   * Membuka shift kasir baru untuk tanggal tertentu (default hari ini WIB).
   */
  async bukaKasir({ openingCashIdr = 0, shiftDate = null, catatan = null } = {}) {
    try {
      const { data, error } = await supabase.rpc('buka_kasir', {
        p_opening_cash_idr: Number(openingCashIdr) || 0,
        p_shift_date: shiftDate || null,
        p_catatan: catatan?.trim() || null,
      });
      if (error) throw error;
      return { success: true, data };
    } catch (error) {
      logger.error('Gagal membuka shift kasir:', error);
      return { success: false, error: error.message || 'Gagal membuka shift kasir' };
    }
  },

  /**
   * Menutup dan mengunci shift kasir aktif. Selisih != 0 wajib disertai catatan.
   */
  async tutupKasir({ actualCashIdr, catatan = null, shiftId = null } = {}) {
    try {
      const { data, error } = await supabase.rpc('tutup_kasir', {
        p_actual_cash_idr: Number(actualCashIdr),
        p_catatan: catatan?.trim() || null,
        p_shift_id: shiftId || null,
      });
      if (error) throw error;
      return { success: true, data };
    } catch (error) {
      logger.error('Gagal menutup shift kasir:', error);
      return { success: false, error: error.message || 'Gagal menutup shift kasir' };
    }
  },

  /**
   * Koreksi shift kasir yang sudah ditutup (khusus admin + catatan minimal 5 karakter).
   */
  async koreksiShiftKasir({ shiftId, actualCashIdr, catatan } = {}) {
    try {
      const { data, error } = await supabase.rpc('koreksi_shift_kasir', {
        p_shift_id: shiftId,
        p_actual_cash_idr: Number(actualCashIdr),
        p_catatan: catatan?.trim() || '',
      });
      if (error) throw error;
      return { success: true, data };
    } catch (error) {
      logger.error('Gagal mengoreksi shift kasir:', error);
      return { success: false, error: error.message || 'Gagal mengoreksi shift kasir' };
    }
  },

  /**
   * Mengambil daftar shift kasir terbaru (terbuka maupun sudah ditutup).
   */
  async getShifts({ limit = 14 } = {}) {
    try {
      const { data, error } = await supabase
        .from('cashier_shifts')
        .select('*')
        .order('shift_date', { ascending: false })
        .order('opened_at', { ascending: false })
        .limit(limit);
      if (error) throw error;

      const normalized = (data || []).map((row) => ({
        ...row,
        opening_cash_idr: Number(row.opening_cash_idr) || 0,
        expected_cash_idr: Number(row.expected_cash_idr) || 0,
        actual_cash_idr: row.actual_cash_idr !== null && row.actual_cash_idr !== undefined
          ? Number(row.actual_cash_idr)
          : null,
        variance_idr: row.variance_idr !== null && row.variance_idr !== undefined
          ? Number(row.variance_idr)
          : null,
        expected_non_tunai_per_metode: normalisasiPetaNonTunai(row.expected_non_tunai_per_metode),
      }));

      return { success: true, data: normalized };
    } catch (error) {
      logger.error('Gagal memuat daftar shift kasir:', error);
      return { success: false, error: error.message || 'Gagal memuat daftar shift kasir', data: [] };
    }
  },

  /**
   * Menghitung pratinjau penerimaan tunai & non-tunai per metode dari payment_receipts
   * pada jendela shift (sejak openedAt s/d akhir shiftDate WIB) untuk ditampilkan sebelum
   * tombol Tutup Kasir ditekan. Perhitungan final tetap dilakukan otoritatif di server oleh RPC tutup_kasir.
   */
  async getLiveShiftSummary(shiftDate, openingCashIdr = 0, openedAt = null) {
    try {
      const startIso = openedAt || `${shiftDate}T00:00:00+07:00`;
      const endIso = `${shiftDate}T23:59:59.999+07:00`;

      const { data, error } = await supabase
        .from('payment_receipts')
        .select('amount_idr, metode_pembayaran')
        .gte('received_at', startIso)
        .lte('received_at', endIso);
      if (error) throw error;

      let cashReceipts = 0;
      const nonTunai = { ...PETA_NON_TUNAI_KOSONG };

      for (const row of data || []) {
        const amount = Number(row.amount_idr) || 0;
        const metode = String(row.metode_pembayaran || 'cash').toLowerCase();
        if (metode === 'cash') {
          cashReceipts += amount;
        } else if (Object.prototype.hasOwnProperty.call(nonTunai, metode)) {
          nonTunai[metode] += amount;
        }
      }

      const opening = Number(openingCashIdr) || 0;
      const totalNonTunai = hitungTotalNonTunai(nonTunai);

      return {
        success: true,
        data: {
          shift_date: shiftDate,
          cash_receipts_idr: cashReceipts,
          expected_cash_idr: opening + cashReceipts,
          expected_non_tunai_per_metode: nonTunai,
          total_non_tunai_idr: totalNonTunai,
          total_penerimaan_idr: cashReceipts + totalNonTunai,
        },
      };
    } catch (error) {
      logger.error('Gagal memuat ringkasan penerimaan shift:', error);
      return {
        success: false,
        error: error.message || 'Gagal memuat ringkasan penerimaan shift',
        data: {
          shift_date: shiftDate,
          cash_receipts_idr: 0,
          expected_cash_idr: Number(openingCashIdr) || 0,
          expected_non_tunai_per_metode: { ...PETA_NON_TUNAI_KOSONG },
          total_non_tunai_idr: 0,
          total_penerimaan_idr: 0,
        },
      };
    }
  },

  /**
   * Menandai / menghapus klaim termin cicilan K3 pada tagihan pending/partial (RPC F2)
   * agar nominal termin tidak terhitung ganda di laporan umur piutang (report_ar_aging).
   * Kirim amountIdr = 0 untuk menghapus klaim bila pilihan termin dibatalkan.
   */
  async klaimTerminTagihan({ paymentId, installmentId, amountIdr = 0 } = {}) {
    try {
      const { data, error } = await supabase.rpc('klaim_termin_tagihan', {
        p_payment_id: paymentId,
        p_installment_id: installmentId,
        p_amount_idr: Number(amountIdr) || 0,
      });
      if (error) throw error;
      return { success: true, data };
    } catch (error) {
      logger.error('Gagal menyimpan klaim termin tagihan:', error);
      return { success: false, error: error.message || 'Gagal menandai termin pada tagihan' };
    }
  },

  /**
   * Mengambil laporan umur piutang (AR aging) & collection ratio dari RPC report_ar_aging.
   * Admin hanya menerima agregat; resepsionis juga menerima daftar_piutang untuk penagihan.
   */
  async getArAging(asOf = null) {
    try {
      const { data, error } = await supabase.rpc('report_ar_aging', {
        p_as_of: asOf || null,
      });
      if (error) throw error;

      const payload = data && typeof data === 'object' ? data : {};
      const r = payload.ringkasan || {};
      const b = payload.buckets || {};

      const normBucket = (key) => ({
        jumlah: Number(b[key]?.jumlah) || 0,
        total_idr: Number(b[key]?.total_idr) || 0,
      });

      return {
        success: true,
        data: {
          as_of: payload.as_of || asOf || null,
          ringkasan: {
            total_piutang_idr: Number(r.total_piutang_idr) || 0,
            total_piutang_tagihan_idr: Number(r.total_piutang_tagihan_idr) || 0,
            total_piutang_cicilan_idr: Number(r.total_piutang_cicilan_idr) || 0,
            jumlah_item: Number(r.jumlah_item) || 0,
            total_tagihan_periode_idr: Number(r.total_tagihan_periode_idr) || 0,
            total_uang_masuk_periode_idr: Number(r.total_uang_masuk_periode_idr) || 0,
            collection_ratio_persen: Number(r.collection_ratio_persen) || 0,
          },
          buckets: {
            '0-30': normBucket('0-30'),
            '31-60': normBucket('31-60'),
            '61-90': normBucket('61-90'),
            '>90': normBucket('>90'),
          },
          daftar_piutang: Array.isArray(payload.daftar_piutang)
            ? payload.daftar_piutang.map((item) => ({
                ...item,
                umur_hari: Number(item.umur_hari) || 0,
                total_tagihan_idr: Number(item.total_tagihan_idr) || 0,
                sudah_bayar_idr: Number(item.sudah_bayar_idr) || 0,
                sisa_piutang_idr: Number(item.sisa_piutang_idr) || 0,
              }))
            : [],
        },
      };
    } catch (error) {
      logger.error('Gagal memuat laporan umur piutang (AR):', error);
      return { success: false, error: error.message || 'Gagal memuat laporan piutang' };
    }
  },
};

export default cashierShiftService;
