# Prompt Antigravity — LANJUTAN 1: hasil tinjauan Ketua atas B2–B5 + izin mulai Bagian 2

> Salin seluruh blok di bawah ke Antigravity. Aturan §0 dan §0.9 prompt GABUNGAN tetap berlaku.

---

Ketua sudah meninjau `origin/antigravity/B2-B5` (`117cbeb`). Diff bersih (hanya `apps/clinic/src/**` + `docs/tim/serah-terima/**`), kontrak RPC K2–K5 dipakai dengan benar, dan tiga penyelidikan Bagian 2 berkualitas baik. Ada **3 perbaikan wajib** sebelum B2–B5 bisa digabung, lalu Bagian 2 boleh dimulai **paralel** sesuai §0.9.

## A. Perbaikan wajib di `antigravity/B2-B5` (koordinator, satu commit per butir)

**A1 · B3 kasir — tombol "Bayar Termin" pada pembayaran yang sudah lunas/terkunci**
Bukti: `b3-4-kasir-cicilan--light--desktop-1440.png` menampilkan "Pembayaran Telah Dikunci" tetapi tombol "Bayar Termin" tetap aktif. Pembayaran `paid` tidak bisa diubah, jadi termin tidak bisa ditambahkan ke `biaya_tambahan`.
- Bila pembayaran kunjungan sudah `paid`: nonaktifkan "Bayar Termin" dan tampilkan "Pembayaran kunjungan ini sudah lunas. Tagihkan termin pada kunjungan berikutnya." Tombol **"Alokasikan ulang"** tetap tersedia bila ada alokasi gagal pada pembayaran ini, karena RPC hanya memakai sisa `biaya_tambahan` yang belum teralokasi.
- Tes Vitest untuk kondisi ini.

**A2 · B3 kasir — memilih termin menimpa `biaya_tambahan` & `keterangan_tambahan` yang sudah ada**
`PaymentForm.jsx` (`handleSelectInstallment`) mengisi `biaya_tambahan: info.amountIdr`, sehingga biaya tambahan lain (mis. biaya administrasi) hilang. `handleClearInstallment` juga menolkan semuanya.
- Simpan biaya tambahan non-cicilan secara terpisah di state: `biaya_tambahan = biaya_lain + nominal_termin`, keterangan digabung (`"<keterangan lain>; Cicilan <paket> — <termin>"`). Batal pilih hanya mengurangi porsi termin.
- Alokasi ke RPC tetap sebesar nominal termin saja.
- Tes Vitest: biaya lain Rp50.000 + termin Rp1.500.000 → `biaya_tambahan` 1.550.000, alokasi 1.500.000; batal → kembali 50.000.

**A3 · B5 — bukti visual tidak konsisten dengan kontrak (klaim "terverifikasi" tidak tepat)**
Bukti: `b5-4-hitung-penggajian--light--desktop-1440.png` menampilkan gaji Rp3.000.000 + bonus Rp500.000 tetapi "Dibayarkan Rp 0", "Total Dibayarkan Rp 0", "Bonus Manual Rp 0", dan skema `gaji_dan_fee` (nilai yang tidak ada; kontrak K5: `gaji_saja | fee_saja | fee_plus_gaji`). Komponen sudah membaca `net_payout_idr`/`grand_total_idr` dengan benar; masalahnya di data mock.
- Buat fixture mock yang **di-commit** (mis. `apps/clinic/src/test/fixtures/payrollK5.js`) persis sesuai skenario komentar tes `supabase/tests/agent/fase4-penggajian.test.mjs`: 4 staf, dokter 10.840.952, perawat 30.000, resepsionis 3.010.000, manajer 4.000.000, total 17.880.952, beserta rincian per tindakan. Pakai fixture yang sama untuk tes Vitest dan pembuatan tangkapan layar.
- Pastikan label skema menampilkan teks Indonesia ("Gaji + Fee", dst.), bukan nilai mentah. Nilai tak dikenal ditampilkan "Tidak dikenal".
- Ambil ulang **12 tangkapan layar B5**, buka satu per satu, dan periksa **angkanya saling cocok** (gaji + fee + bonus − potongan = dibayarkan; jumlah baris = total). Tulis hasil pemeriksaan angka di `B5.md`.
- Lakukan hal yang sama untuk sampel B2–B4: periksa ulang bahwa angka/status di tangkapan layar konsisten dengan kontrak. Perbaiki bila ada yang janggal dan laporkan.

Setelah A1–A3: gerbang mutu (lint, Vitest relevan, build) → perbarui `B3.md` & `B5.md` → push `antigravity/B2-B5` → laporkan "B2–B5 siap digabung".

## B. Mulai Bagian 2 sekarang (paralel dengan A, sesuai §0.9)

- Agen kedua membuat `antigravity/KV-keuangan-v2` dari `origin/antigravity/B2-B5` (`117cbeb`) di worktree terpisah dan mulai **KV0 + KV1** (backend dulu). Perbaikan A1–A3 akan di-merge koordinator ke cabang KV setelah selesai. A1–A3 hanya menyentuh UI kasir/payroll, sedangkan KV0/KV1 tidak menyentuh berkas itu (koordinator mengawasi).
- Maksimal 2 worktree aktif, satu kunci berat untuk semua.

### Keputusan Ketua atas penyelidikan (pakai sebagai kontrak)

**KV1 — `payment_receipts` (usulan Peneliti 3 diterima, dengan ketentuan):**
1. Uang efektif per pembayaran = `CASE WHEN status_pembayaran = 'cancelled' THEN 0 ELSE GREATEST(LEAST(COALESCE(jumlah_bayar,0), COALESCE(total_bayar,0)), 0) END`. Pemicu `AFTER INSERT OR UPDATE` mencatat **delta** (baru − lama); delta 0 → keluar tanpa menulis apa pun.
2. **Delta negatif tidak ditolak** (karena `save_visit_payment` mengizinkan pembatalan baris `partial`). Delta negatif dicatat otomatis sebagai baris `source = 'koreksi'` dengan `amount_idr < 0`, plus `audit_logs` risiko `MEDIUM`. Constraint: `amount_idr > 0` untuk `source = 'kasir'`, `amount_idr < 0` untuk `'koreksi'`. Laporan kas = jumlah semua baris.
3. Metode: izinkan keenam metode lama (`cash, transfer, qris, debit, credit, insurance`). Tutup kasir: `expected_cash` dari `cash`; kolom lain `expected_non_tunai_per_metode jsonb` atau kolom per metode. Pilih salah satu dan dokumentasikan.
4. Backfill idempoten (`NOT EXISTS`) untuk `paid` **dan** `partial`; `received_at = COALESCE(tanggal_pembayaran, created_at, now())`; `received_by` nullable.
5. Laporan kas **tidak boleh** menjumlahkan `payment_receipts` dan `treatment_plan_installment_payments` (alokasi termin adalah pembagian uang yang sudah ada di receipts, bukan uang baru).

**KV2 — atribusi recall (usulan Peneliti 2 diterima, dengan ketentuan):**
1. Tambah `recall_jadwal.ditangani_oleh` + `ditangani_at` (diisi saat staf mengubah status/menjadwalkan; tidak pernah di-reset oleh `recall_wa_jawab`/`recall_harian`). **Ubah fungsi lama lewat migrasi baru** (`create or replace`) dan pastikan `db:recall` & `db:recall-wa` tetap lulus tanpa mengubah tesnya.
2. `visits.recall_handled_by`, `visits.recall_jadwal_id`, `visits.recall_contact_id` + indeks unik parsial seperti usulan. Atribusi otomatis lewat pemicu saat kunjungan `completed`: prioritas `recall_jadwal` (yang ditangani staf), lalu `recall_contacts` 30 hari yang belum diklaim. Hanya staf berperan **resepsionis** yang mendapat atribusi bonus. Bot/cron tidak.
3. Bonus `recall_arrival_flat` dihitung dari kunjungan `completed`, tidak dihapus, `recall_handled_by` terisi, **dan** kunjungan itu punya pembayaran dengan uang masuk > 0 di periode (pasien benar-benar datang dan bertransaksi). Bila klinik ingin tanpa syarat bayar, jadikan opsi aturan `require_payment boolean default true`.

**KV3 — sumber tunggal laba rugi (usulan Peneliti 1 diterima, dengan 3 aturan tambahan):**
1. **Bahan tidak dicampur per baris:** bila periode punya snapshot bahan (> 0), HPP bahan = snapshot, dan pengeluaran kategori 'Bahan & Alat Habis Pakai' hanya ditampilkan sebagai memo "pembelian stok". Bila snapshot = 0, HPP bahan = pengeluaran kategori itu. Tampilkan basis yang dipakai.
2. **Gaji:** bila ada `payroll_runs` periode `disetujui/dibayar`, SDM = payroll, dan **semua** pengeluaran kategori 'Gaji' (sumber apa pun) dikeluarkan dari OPEX sebagai memo. Bila tidak ada payroll, SDM = pengeluaran kategori 'Gaji'.
3. Laporan P&L menampilkan catatan basis: uang masuk = kas; bahan dari snapshot = basis tindakan. Penjelasan singkat untuk owner, tanpa istilah teknis.
4. Temuan `ai-assistant/agent.ts` (mencatat nota bahan ke dua tabel) dan `ai_cashflow_projection`: **jangan diubah** (di luar izin Anda, `supabase/functions/**`). Ketua yang menanganinya. Cukup cantumkan di `KV3.md`.

### Urutan & titik tinjau
KV0 ∥ KV1 → push backend "siap ditinjau" → KV2 → KV3 (KV4 boleh paralel dengan KV3). Setiap push backend menyertakan hasil **seluruh** tes lama (`db:smoke`, `db:agent`, `db:audit`, `db:keamanan-k1`, `db:fase1`–`db:fase4`, `db:recall`, `db:recall-wa`) dengan angka lulus/gagal.
