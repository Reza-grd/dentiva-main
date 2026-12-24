/** Nama modul & kejadian Log Audit dalam Bahasa Indonesia (F8, F58). */
const MODUL = {
  TREATMENTS: 'Harga & data tindakan', TREATMENT_MATERIALS: 'Bahan per tindakan', TIER_WEIGHTS: 'Bobot tier',
  MASTER_BAHAN: 'Daftar bahan', MATERIAL_PURCHASES: 'Stok masuk', STOK_OPNAME: 'Stok opname', EXPENSES: 'Pengeluaran',
  OVERHEAD_COSTS: 'Biaya operasional', CLINIC_SETTINGS: 'Pengaturan klinik', CLINIC_KPI_THRESHOLDS: 'Target kinerja',
  CLINIC_BONUS_RULES: 'Aturan bonus', STAFF_COMPENSATION_PROFILES: 'Gaji & fee staf', STAFF_FEE_TIERS: 'Tingkat fee staf',
  STAFF_TREATMENT_FEE_RULES: 'Override fee', DOCTOR_SCHEDULES: 'Jadwal dokter', RECALL_SOP: 'SOP recall',
  SOAP_TEMPLATES: 'Templat SOAP', CONSENT_TEMPLATES: 'Templat persetujuan', TREATMENT_EDUCATION_TEMPLATES: 'Edukasi tindakan',
};
/** Modul kejadian (bukan perubahan kolom), jadi keterangannya dari deskripsiLogAudit. */
const MODUL_KEJADIAN = {
  FINANCE: 'Keuangan', REPORTS: 'Laporan', CLINICAL: 'Audit klinis', CLINIC: 'Klinik', PAYROLL: 'Penggajian',
  USER_MANAGEMENT: 'Kelola pengguna', PATIENTS: 'Pasien', VISITS: 'Kunjungan', PAYMENTS: 'Pembayaran', USERS: 'Akun staf',
};
const AKSI = { INSERT: 'Ditambah', CREATE: 'Ditambah', UPDATE: 'Diubah', DELETE: 'Dihapus', HARD_DELETE: 'Dihapus', SOFT_DELETE: 'Dinonaktifkan',
  EXPORT: 'Diekspor', LIHAT: 'Dilihat', CETAK: 'Dicetak', CREATE_USER: 'Ditambah' };
const PERAN = { admin: 'Manajer', owner: 'Owner', dokter: 'Dokter', resepsionis: 'Resepsionis' };
const RISIKO = { LOW: 'Rendah', MEDIUM: 'Sedang', HIGH: 'Tinggi', CRITICAL: 'Kritis' };
const bersih = (s) => String(s || '').replace(/_/g, ' ').toLowerCase();

export const modulPerubahan = (modul) => Boolean(MODUL[String(modul || '').toUpperCase()]);
export const namaModul = (modul) => MODUL[String(modul || '').toUpperCase()] || MODUL_KEJADIAN[String(modul || '').toUpperCase()] || bersih(modul) || '-';
export const namaAksi = (aksi) => AKSI[String(aksi || '').toUpperCase()] || (aksi ? 'Kejadian' : '-');
/** Seperti namaAksi, tetapi aksi yang belum punya nama tetap ditulis apa adanya (halaman Audit Log penuh). */
export const namaAksiRinci = (aksi) => AKSI[String(aksi || '').toUpperCase()] || bersih(aksi) || '-';
export const namaPeran = (peran) => PERAN[peran] || bersih(peran) || '-';
/** Saringan PostgREST untuk kotak "Cari modul": cocok dengan nama Indonesia maupun kode modulnya. */
export const saringanModul = (kata, tambahan = {}) => {
  const k = String(kata || '').replace(/[^\p{L}\p{N}_ &-]/gu, '').trim().toLowerCase();
  if (!k) return '';
  const semua = { ...MODUL, ...MODUL_KEJADIAN, ...tambahan };
  const kode = Object.keys(semua).filter((m) => semua[m].toLowerCase().includes(k));
  return [`module.ilike."%${k.replace(/ /g, '_')}%"`, ...kode.map((m) => `module.ilike."${m}"`)].join(',');
};
export const namaRisiko = (r) => RISIKO[r] || r || '-';

const PENANDA = ['nama_treatment', 'nama_bahan', 'nama_biaya', 'nama', 'title', 'judul', 'key', 'deskripsi', 'kode_treatment', 'kode_bahan', 'kategori'];
const LEWATI = new Set(['id', 'clinic_id', 'created_at', 'created_by', 'updated_by', 'diubah_oleh', 'updated_at']);
const tulis = (v) => {
  if (v === null || v === undefined || v === '') return 'kosong';
  if (typeof v === 'boolean') return v ? 'ya' : 'tidak';
  if (typeof v === 'number') return v.toLocaleString('id-ID');
  const t = typeof v === 'object' ? JSON.stringify(v) : String(v);
  return t.length > 60 ? `${t.slice(0, 57)}…` : t;
};

/** Ringkasan "nama: kolom lama → baru" untuk catatan perubahan. */
export function ringkasPerubahan(log) {
  const lama = log?.previous_value || {}; const baru = log?.new_value || {};
  const semua = { ...lama, ...baru };
  const penanda = PENANDA.find((k) => semua[k]);
  const kolom = Object.keys(semua).filter((k) => k !== penanda && !LEWATI.has(k) && !k.endsWith('_id'));
  // Pada perubahan, nilai baru juga membawa kolom pengenal; yang berubah hanya kolom yang ada di nilai lama.
  const berubah = log?.previous_value && log?.new_value
    ? kolom.filter((k) => k in lama && JSON.stringify(lama[k]) !== JSON.stringify(baru[k])).map((k) => `${bersih(k)} ${tulis(lama[k])} → ${tulis(baru[k])}`)
    : kolom.filter((k) => semua[k] !== null && semua[k] !== '').map((k) => `${bersih(k)} ${tulis(semua[k])}`);
  const isi = berubah.slice(0, 4).join('; ') + (berubah.length > 4 ? `; dan ${berubah.length - 4} lainnya` : '');
  return [penanda ? tulis(semua[penanda]) : '', isi].filter(Boolean).join(': ') || '-';
}
