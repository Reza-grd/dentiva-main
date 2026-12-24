/**
 * Keterangan manusiawi untuk satu baris Log Audit Keamanan.
 *
 * Sebelumnya keterangan hanya dilihat dari ada/tidaknya visit_id/patient_id, sehingga mis. pencatatan
 * pembayaran tertulis "Detail rekam medis diakses" dan pembaruan akun staf "Aktivitas sistem"
 * (temuan uji langsung 23 Des 2026, T14). Kini modul (nama tabel) & aksi ikut dibaca.
 */
const LABEL_MODUL = {
  payments: { INSERT: 'Pembayaran dicatat', UPDATE: 'Pembayaran diperbarui', DELETE: 'Pembayaran dihapus' },
  visits: { INSERT: 'Kunjungan dibuat', UPDATE: 'Kunjungan / rekam medis diperbarui', DELETE: 'Kunjungan dihapus' },
  patients: { INSERT: 'Pasien didaftarkan', UPDATE: 'Data pasien diperbarui', DELETE: 'Data pasien dihapus' },
  users: { INSERT: 'Akun staf dibuat', UPDATE: 'Akun staf diperbarui (termasuk catatan masuk)', DELETE: 'Akun staf dihapus' },
  visit_treatments: { INSERT: 'Tindakan dicatat', UPDATE: 'Tindakan diperbarui', DELETE: 'Tindakan dihapus' },
  visit_obat: { INSERT: 'Resep dicatat', UPDATE: 'Resep diperbarui', DELETE: 'Resep dihapus' },
  expenses: { INSERT: 'Pengeluaran dicatat', UPDATE: 'Pengeluaran diperbarui', DELETE: 'Pengeluaran dihapus' },
};

/** Kejadian khusus yang ditulis fungsi server (bukan tambah/ubah/hapus biasa). */
const LABEL_KEJADIAN = {
  CASHIER_SHIFT_CLOSED: 'Shift kasir ditutup', CASHIER_SHIFT_CORRECTED: 'Hitungan kas shift dikoreksi',
  PAYMENT_AMOUNT_CORRECTION: 'Jumlah pembayaran dikoreksi', PAYMENT_CANCELLED_CORRECTION: 'Pembayaran dibatalkan',
  VOID_INSTALLMENT_ALLOCATION: 'Cicilan paket dibatalkan', LAB_COST_EXPENSED: 'Biaya lab dicatat sebagai pengeluaran',
  PAYROLL_FINALIZED: 'Penggajian disetujui dan dikunci', PAYROLL_PAID: 'Penggajian dicatat sebagai pengeluaran',
  SET_MEDICAL_DIRECTOR: 'Dokter Penanggung Jawab Medis ditetapkan', CLINICAL_AUDIT_GENERATED: 'Sampel audit klinis dibuat',
  CLINICAL_AUDIT_COMPLETED: 'Audit klinis selesai', CREATE_USER: 'Akun staf dibuat', EXPORT: 'Data diekspor',
};
const rupiah = (n) => `${Number(n) < 0 ? '-' : ''}Rp ${Math.abs(Number(n)).toLocaleString('id-ID')}`;

const AKSI_LIHAT = new Set(['LIHAT', 'SELECT', 'VIEW', 'READ']);

export function deskripsiLogAudit(log) {
  const modul = String(log?.module || '').trim().toLowerCase();
  const aksi = String(log?.action || '').trim().toUpperCase();

  if (aksi === 'CASHIER_SHIFT_CORRECTED' && log?.previous_value?.variance_idr != null && log?.new_value?.variance_idr != null) {
    return `${LABEL_KEJADIAN[aksi]}: selisih ${rupiah(log.previous_value.variance_idr)} → ${rupiah(log.new_value.variance_idr)}`;
  }
  if (LABEL_KEJADIAN[aksi]) return LABEL_KEJADIAN[aksi];
  if (modul === 'akses_rekam_medis' && aksi === 'CETAK') return 'Rekam medis dicetak';
  if (AKSI_LIHAT.has(aksi) || modul === 'akses_rekam_medis') {
    return log?.visit_id ? 'Detail rekam medis dilihat' : log?.patient_id ? 'Profil pasien dilihat' : 'Data dilihat';
  }
  const label = LABEL_MODUL[modul]?.[aksi];
  if (label) return label;
  if (aksi === 'INSERT') return `Data ${modul || 'sistem'} ditambahkan`;
  if (aksi === 'UPDATE') return `Data ${modul || 'sistem'} diubah`;
  if (aksi === 'DELETE') return `Data ${modul || 'sistem'} dihapus`;
  return 'Aktivitas sistem';
}
