import { supabase } from './supabase.js';
import { batasWaktuWib } from '../utils/periodeEkspor.js';

const HALAMAN = 1000; // batas baris per permintaan PostgREST

/** Ambil semua baris (berhalaman). `buat()` mengembalikan query baru setiap dipanggil. */
async function ambilSemua(buat, maks = 100000) {
  const hasil = [];
  for (let dari = 0; dari < maks; dari += HALAMAN) {
    const { data, error } = await buat().range(dari, dari + HALAMAN - 1);
    if (error) throw error;
    hasil.push(...(data || []));
    if (!data || data.length < HALAMAN) break;
  }
  return hasil;
}

/**
 * Kumpulkan data untuk Ekspor Lengkap Klinik. RLS tetap berlaku (hanya data klinik sendiri).
 * Tagihan, uang masuk & tindakan diambil lewat fungsi server ekspor_*: Manajer memang tidak boleh membaca
 * tabelnya langsung (dulu lembarnya kosong dan pendapatan tertulis Rp 0, bug F50). Tanpa nama pasien.
 * `onTahap(teks)` untuk menampilkan progres.
 */
export async function kumpulkanDataEkspor(periode, { onTahap } = {}) {
  const { mulai, akhir } = periode;
  const { dari, sebelum } = batasWaktuWib(mulai, akhir);
  const tahap = (t) => onTahap?.(t);

  tahap('Transaksi pembayaran');
  const rentang = { p_start: mulai, p_end: akhir };
  const [pembayaran, uangMasuk] = await Promise.all([
    ambilSemua(() => supabase.rpc('ekspor_transaksi', rentang).order('tanggal_pembayaran').order('id')),
    ambilSemua(() => supabase.rpc('ekspor_uang_masuk', rentang).order('received_at').order('id')),
  ]);

  tahap('Pengeluaran & overhead');
  const [pengeluaran, overhead] = await Promise.all([
    ambilSemua(() => supabase.from('expenses').select('tanggal_expense, kategori, deskripsi, pemasok, nomor_nota, jumlah, sumber')
      .gte('tanggal_expense', mulai).lte('tanggal_expense', akhir).order('tanggal_expense', { ascending: true })),
    ambilSemua(() => supabase.from('overhead_costs').select('nama_biaya, kategori, jumlah_bulanan, aktif, catatan').order('nama_biaya')),
  ]);

  tahap('Tindakan & HPP');
  const tindakan = await ambilSemua(() => supabase.rpc('ekspor_tindakan', rentang).order('tanggal').order('id'));

  tahap('Stok, mutasi & pembelian bahan');
  const [bahanMentah, batch, mutasiMentah, pembelianMentah] = await Promise.all([
    ambilSemua(() => supabase.from('master_bahan').select('id, kode_bahan, nama_bahan, kategori, satuan_dasar, stok_saat_ini, stok_minimum, harga_rata2, is_active').order('nama_bahan')),
    ambilSemua(() => supabase.from('material_batches').select('material_id, tanggal_kadaluarsa').gt('qty_sisa', 0).not('tanggal_kadaluarsa', 'is', null)),
    ambilSemua(() => supabase.from('stok_movements').select('created_at, tipe, jumlah, stok_sebelum, stok_sesudah, harga_saat_itu, referensi_tipe, catatan, master_bahan(nama_bahan)')
      .gte('created_at', dari).lt('created_at', sebelum).order('created_at', { ascending: true })),
    ambilSemua(() => supabase.from('material_purchases').select('tanggal, jumlah_beli, jumlah_dasar, harga_satuan_beli, total_harga, supplier, no_faktur, tanggal_kadaluarsa, master_bahan(nama_bahan)')
      .gte('tanggal', mulai).lte('tanggal', akhir).order('tanggal', { ascending: true })),
  ]);
  const kedaluwarsa = {};
  batch.forEach((b) => { if (!kedaluwarsa[b.material_id] || b.tanggal_kadaluarsa < kedaluwarsa[b.material_id]) kedaluwarsa[b.material_id] = b.tanggal_kadaluarsa; });
  const bahan = bahanMentah.map((b) => ({ ...b, kadaluarsa_terdekat: kedaluwarsa[b.id] || '' }));
  const mutasi = mutasiMentah.map((m) => ({ ...m, nama_bahan: m.master_bahan?.nama_bahan || '' }));
  const pembelian = pembelianMentah.map((b) => ({ ...b, nama_bahan: b.master_bahan?.nama_bahan || '' }));

  tahap('Ringkasan kunjungan');
  const { data: hit } = await supabase.rpc('report_counts', { p_start: mulai, p_end: akhir });
  const hitungan = { kunjungan: Number(hit?.[0]?.visits_in_range) || 0, pasien_baru: Number(hit?.[0]?.patients_new) || 0 };

  return { periode, pembayaran, uangMasuk, pengeluaran, overhead, tindakan, bahan, mutasi, pembelian, hitungan };
}

/** Catat di audit log bahwa ekspor dibuat (siapa, periode). */
export async function catatAuditEkspor(periode, { role }) {
  try {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return;
    await supabase.from('audit_logs').insert([{
      user_id: user.id,
      user_role: role || 'unknown',
      module: 'REPORTS',
      action: 'EXPORT',
      new_value: { jenis: 'ekspor_lengkap', mulai: periode.mulai, akhir: periode.akhir },
      risk_level: 'MEDIUM',
    }]);
  } catch {
    /* audit gagal tidak menghalangi ekspor */
  }
}
