# Prompt Antigravity — LANJUTAN 5: hasil tinjauan Ketua atas KV1 revisi, UI KV0/KV1, dan KV2 + mulai KV3/KV4 (4 agen)

> Salin seluruh blok di bawah ke Antigravity. Aturan §0 dan §2.0 GABUNGAN, serta pembagian dan aturan tabrakan LANJUTAN-4, tetap berlaku.

---

## 1. Status tinjauan (`origin/antigravity/KV-keuangan-v2` @ `343ae69`)
Ketua menjalankan ulang seluruh tes di worktree Anda: **semua lulus**.
- DB: smoke 246, agent 25, audit 8, kunci-login 9, migrasi-pasien 7, recall 11, kode-klinik 3, recall-wa 8, keamanan-k1 8, fase1 8, fase2 7, fase3 6, fase4 6, kv0 3, kv1 10, kv2 8. Gagal: 0.
- Vitest: 72/72 berkas, 721/721 tes.
- Aritmetika 16 tangkapan layar juga dihitung ulang dan cocok.
- Cakupan berkas sudah benar: tidak ada `supabase/functions/**` dan tidak ada migrasi lama yang diubah.

Keputusan:
- **UI KV0/KV1: DISETUJUI.**
- **KV2: DISETUJUI**, dengan satu tambahan ringan (T3).
- **KV1 revisi: DISETUJUI dengan 2 perbaikan kecil** (T1, T2). Karena KV1 belum di-deploy, berkas `20261221090000_kv1_kasir_piutang.sql` masih boleh diubah di tempat.

## 2. Perbaikan (Agen A; D meninjau silang)

**T1 · `received_at` penerimaan harus waktu nyata, bukan `tanggal_pembayaran`**
Di `catat_penerimaan_pembayaran()`, delta positif memakai `coalesce(new.tanggal_pembayaran, new.created_at, now())`. Jika `tanggal_pembayaran` berisi tanggal lampau, karena jalur insert/klien atau data lama, uang yang diterima hari ini akan jatuh ke jendela shift yang sudah ditutup atau ke periode gaji yang sudah final. Uang itu **lolos dari tutup kasir mana pun**.
- Baris dari pemicu (`kasir` maupun `koreksi`) memakai `received_at = now()`. **Backfill** tetap memakai `coalesce(tanggal_pembayaran, created_at)` karena memang data historis.
- Tes: shift ditutup jam X, lalu tagihan diperbarui dengan `tanggal_pembayaran` mundur 2 hari dan uang bertambah Rp100.000. Hasil yang diharapkan: receipt baru tercatat di shift berikutnya (`received_at ≥ X`) dan ikut terhitung saat shift itu ditutup.

**T2 · Klaim termin hilang terlalu cepat saat tagihan `paid`**
Pemicu menghapus `payment_installment_claims` saat tagihan menjadi `paid`, padahal alokasi K3 (`bayar_cicilan_rencana`) baru dijalankan **setelah** tagihan lunas. Bila alokasi gagal atau tertunda (kasus tombol "Alokasikan ulang" di A1), termin muncul lagi sebagai piutang penuh, padahal uangnya sudah diterima di tagihan itu.
- Hapus klaim otomatis **hanya** saat tagihan `cancelled` atau saat alokasi K3 tercatat (pemicu `bersihkan_klaim_saat_alokasi_k3` sudah ada). Jangan hapus saat `paid`.
- `report_ar_aging` dan `klaim_termin_tagihan` (perhitungan sisa) menghitung klaim dari tagihan berstatus `pending`, `partial`, **dan `paid`**.
- Tes: tagihan berisi termin Rp1.500.000 menjadi `paid` tanpa alokasi K3. Hasil yang diharapkan: termin itu **tidak** muncul di piutang. Setelah alokasi K3, klaim terhapus dan termin berstatus lunas.

**T3 · KV2: tampilkan koreksi lintas periode, karena fee tidak ditarik kembali (non-clawback)**
Sesuai `KV2.md`, koreksi negatif di bulan berikutnya tidak memotong fee yang sudah dibayar. Admin perlu melihatnya.
- `hitung_payroll_periode` mengembalikan daftar ringkas `koreksi_lintas_periode` berisi `payment_id`, tanggal, `delta_idr`, dan staf terkait. Isinya adalah receipt `koreksi` pada periode ini untuk tagihan yang fee-nya sudah dihitung di periode lalu. **Tanpa nama pasien dan tanpa data klinis.**
- UI payroll menampilkan peringatan "Ada koreksi pembayaran dari periode sebelumnya. Sesuaikan lewat potongan manual bila perlu."
- Tes: 1 skenario (bulan 1 lunas, bulan 2 dibatalkan sebagian). Hasil yang diharapkan: daftar koreksi berisi 1 baris di bulan 2.

## 3. Lanjut paralel: 4 agen

| Agen | Tugas | Cabang |
|---|---|---|
| **A · Koordinator** | T1, T2, lalu menggabungkan semua cabang + `package.json`/CI | `antigravity/KV-keuangan-v2` |
| **B · Backend KV3** | Laba rugi + KPI sesuai `docs/tim/penyelidikan/spesifikasi-kv3.md` dan **3 aturan sumber tunggal** di LANJUTAN-1 (bahan snapshot vs pengeluaran, Gaji dari payroll vs pengeluaran, catatan basis untuk owner). Migrasi `20261224*`. Cantumkan temuan `ai-assistant/agent.ts` di `KV3.md`, tetapi **jangan diubah** (itu tugas Ketua). | `antigravity/KV3-backend` |
| **C · UI KV2 + T3** | Pengaturan tier fee, aturan bonus (`clinic_bonus_rules`), pilihan dokter PJ (`set_penanggung_jawab_medis`), kolom bonus otomatis di slip, dan peringatan T3. Fixture di-commit, angka tangkapan layar diperiksa. | `antigravity/KV-ui` |
| **D · Peneliti, penguji silang, dan KV4** | Meninjau silang T1–T3, KV3, dan UI KV2. Lalu mengerjakan spesifikasi + backend **KV4** (simulator + audit 5 RM) sesuai §2 GABUNGAN, di worktree `antigravity-agen4` (baru, `npm ci` sendiri dengan kunci). Migrasi KV4 memakai `20261225*`. **Tinjauan silang didahulukan** daripada KV4. | `antigravity/KV4` |

Aturan LANJUTAN-4 §2 tetap berlaku:
- Satu kunci berat untuk semua agen.
- Tidak boleh ada junction `node_modules`.
- Satu pemilik per berkas.
- Tidak boleh menyentuh `supabase/functions/**`, `main`, atau worktree Ketua.

Ada 4 worktree aktif, dan RAM laptop hanya 7,8 GB. Karena itu **dilarang menjalankan dua `npm ci`/Vitest/PGlite bersamaan**.

## 4. Laporan
- **Titik tinjau 1:** "T1–T3 + UI KV2 siap ditinjau". Laporan ini menjadi dasar **rilis KV0–KV2 ke produksi**, jadi wajib menyertakan tabel semua tes, seperti laporan sebelumnya.
- **Titik tinjau 2:** "KV3 siap ditinjau".
- **Titik tinjau 3:** "KV4 siap ditinjau".

Setiap laporan menyertakan hash commit, tabel semua tes (`db:*` + `db:kv3`/`db:kv4` bila sudah ada, Vitest dengan env CI, lint, dan build), temuan D beserta statusnya, serta pemeriksaan angka tangkapan layar.
