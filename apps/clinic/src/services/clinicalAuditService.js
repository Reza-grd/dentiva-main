import { supabase } from './supabase.js';
import { encryptionService } from './encryptionService.js';
import logger from '../utils/logger.js';

export const CHECKLIST_INDIKATOR_KV4 = [
  {
    key: 'diagnosis_sesuai_tindakan',
    label: 'Diagnosis sesuai tindakan',
    keterangan: 'Diagnosis (ICD-10 / klinis) konsisten dengan tindakan yang dilakukan.',
  },
  {
    key: 'consent_tindakan_berisiko',
    label: 'Informed consent tindakan berisiko',
    keterangan: 'Persetujuan tindakan tertulis tersedia untuk prosedur berisiko/invasif.',
  },
  {
    key: 'rencana_disetujui_pasien',
    label: 'Rencana perawatan disetujui pasien',
    keterangan: 'Pasien memahami dan menyetujui rencana perawatan beserta estimasi biayanya.',
  },
  {
    key: 'dokumentasi_lengkap',
    label: 'Dokumentasi SOAP & odontogram lengkap',
    keterangan: 'Keluhan, pemeriksaan objektif, diagnosis, tindakan, dan instruksi tercatat rapi.',
  },
];

export function hitungSkorChecklist(checklist = {}) {
  let diisi = 0;
  let benar = 0;
  for (const ind of CHECKLIST_INDIKATOR_KV4) {
    const val = checklist?.[ind.key];
    if (val === true || val === false) {
      diisi += 1;
      if (val === true) benar += 1;
    }
  }
  if (diisi === 0) return null;
  return Math.round((benar / CHECKLIST_INDIKATOR_KV4.length) * 100);
}

export function normalizePeriodMonthKv4(input) {
  if (!input) return null;
  const s = String(input).trim();
  if (/^\d{4}-\d{2}$/.test(s)) return `${s}-01`;
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return `${s.slice(0, 7)}-01`;
  return s;
}

export const clinicalAuditService = {
  /**
   * Khusus Dokter Penanggung Jawab Medis: memilih hingga 5 kunjungan completed acak
   * (idempoten per bulan, prioritas bukan kunjungan dokter PJ sendiri).
   */
  async pilihAuditAcak(periodMonth = null) {
    try {
      const { data, error } = await supabase.rpc('pilih_audit_acak', {
        p_period_month: normalizePeriodMonthKv4(periodMonth),
      });
      if (error) throw error;
      // Nama pasien tersimpan terenkripsi; dibuka lewat jalur resmi (F36).
      const items = Array.isArray(data?.items) ? data.items : [];
      const nama = items.length ? await encryptionService.decryptBatch(items.map((x) => x.nama_pasien || '')) : [];
      return {
        success: true,
        data: {
          period_month: data?.period_month || normalizePeriodMonthKv4(periodMonth),
          sudah_ada: Boolean(data?.sudah_ada),
          jumlah_dipilih: Number(data?.jumlah_dipilih) || 0,
          items: items.map((x, i) => ({ ...x, nama_pasien: nama[i] || x.nama_pasien })),
        },
      };
    } catch (error) {
      logger.error('Gagal memilih audit acak 5 RM:', error);
      return { success: false, error: error.message || 'Gagal memilih sampel audit rekam medis' };
    }
  },

  /**
   * Khusus Dokter Penanggung Jawab Medis: menyimpan checklist 4 indikator + catatan.
   * Jika selesai = true, seluruh 4 indikator wajib bernilai boolean (true/false).
   */
  async simpanHasilAudit({ auditId, checklist, catatan = null, selesai = false } = {}) {
    try {
      const { data, error } = await supabase.rpc('simpan_hasil_audit_klinis', {
        p_audit_id: auditId,
        p_checklist: checklist || {},
        p_catatan: catatan?.trim() || null,
        p_selesai: Boolean(selesai),
      });
      if (error) throw error;
      return { success: true, data };
    } catch (error) {
      logger.error('Gagal menyimpan hasil audit klinis:', error);
      return { success: false, error: error.message || 'Gagal menyimpan hasil audit klinis' };
    }
  },

  /**
   * Khusus Admin atau Dokter PJ Medis: ringkasan agregat skor bulanan & 4 persentase kepatuhan.
   * 100% bebas PHI (tanpa visit_id, nama pasien, No. RM, nama dokter, atau catatan klinis).
   */
  async ringkasanAuditAdmin(months = 6) {
    try {
      const { data, error } = await supabase.rpc('ringkasan_audit_klinis_admin', {
        p_months: Number(months) || 6,
      });
      if (error) throw error;
      return {
        success: true,
        data: {
          rentang_bulan: Number(data?.rentang_bulan) || Number(months) || 6,
          dari_bulan: data?.dari_bulan || null,
          sampai_bulan: data?.sampai_bulan || null,
          bulanan: Array.isArray(data?.bulanan) ? data.bulanan : [],
        },
      };
    } catch (error) {
      logger.error('Gagal memuat ringkasan audit klinis admin:', error);
      return { success: false, error: error.message || 'Gagal memuat ringkasan audit klinis' };
    }
  },
};

export default clinicalAuditService;
