# Prompt Antigravity — LANJUTAN 6: Titik Tinjau 1 disetujui → gabungkan KV3/KV4 dan mulai UI KV3/KV4 (4 agen)

> Salin seluruh blok di bawah ke Antigravity. Aturan LANJUTAN-4 §2 tetap berlaku: satu kunci berat, tanpa junction `node_modules`, satu pemilik per berkas, dan dilarang menyentuh `supabase/functions/**`, `main`, atau worktree Ketua.

---

## 1. Titik Tinjau 1 (`origin/antigravity/KV-keuangan-v2` @ `7b6941d`): DISETUJUI
Ketua sudah menjalankan ulang seluruh tes: 16 suite `db:*` lulus (kv1 12/0, kv2 9/0), dan Vitest 73/73 berkas serta 726/726 tes juga lulus. Diff T1–T3 dan perbaikan `clinic_id` sudah sesuai.
- `7b6941d` adalah **dasar rilis KV0–KV2**. Ketua merilisnya ke `main` setelah pemilik menerapkan migrasi di VPS.
- **Jangan menambah commit apa pun ke `7b6941d`.** Buat tag lokal + push: `git tag rilis-kv0-kv2 7b6941d && git push origin rilis-kv0-kv2`.

## 2. Lanjutkan sekarang

| Agen | Tugas | Cabang |
|---|---|---|
| **A · Koordinator** | Gabungkan `origin/antigravity/KV3-backend` (`ba9d48f`), lalu `origin/antigravity/KV4` (`0f00e11`), ke `antigravity/KV-keuangan-v2` **di atas `7b6941d`**. Jalankan seluruh suite, lalu tambahkan `db:kv3`/`db:kv4` ke `package.json` + CI. Setelah itu kirim laporan **Titik Tinjau 2+3: "Backend KV3+KV4 siap ditinjau"** berisi tabel semua tes. | `antigravity/KV-keuangan-v2` |
| **B · UI KV3** | Laporan Laba Rugi + KPI. Basis wajib ditampilkan, misalnya "Uang masuk = kas", "HPP bahan dari snapshot tindakan", dan "Gaji dari penggajian"; memo pembelian stok dan pengeluaran Gaji yang dikeluarkan dari OPEX juga ditampilkan. Bahasanya untuk owner, tanpa istilah teknis. Fixture di-commit, dan angka tangkapan layar diperiksa (pendapatan − HPP − SDM − OPEX = laba). | `antigravity/KV-ui` (setelah A menggabungkan KV3) |
| **C · UI KV4** | Simulator (skenario harga/fee/target) dan layar Audit Acak 5 RM. Layar audit **hanya untuk dokter atau admin, sesuai kontrak RPC**. Admin tidak boleh melihat isi klinis bila kebijakan `tolak_admin_data_pasien` berlaku, jadi ikuti persis apa yang dikembalikan RPC. Fixture dan pemeriksaan angka sama seperti di atas. | `antigravity/KV-ui` (berkas terpisah dari B) |
| **D · Penguji silang** | Meninjau silang penggabungan KV3+KV4 oleh A. Fokus: hitung ganda bahan/Gaji di P&L (3 aturan LANJUTAN-1), kebocoran PHI ke admin di audit 5 RM, dan RLS/`security definer` + `search_path` pada semua RPC baru. Setelah itu meninjau UI B dan C. Hanya menulis ke `docs/tim/penyelidikan/**`. | — |

Urutan: A menggabungkan terlebih dulu. B dan C boleh mulai menulis komponen dan fixture dari kontrak di `KV3.md`/spesifikasi KV4 sambil menunggu. Laporan UI digabung menjadi satu: **"UI KV3+KV4 siap ditinjau"**.

## 3. Catatan perilaku untuk dokumen serah-terima (A, di `KV1.md`)
Sejak F4, menghapus kunjungan/tagihan yang **sudah menerima uang** ditolak dengan pesan "Tagihan sudah menerima pembayaran; batalkan (status cancelled) agar tercatat sebagai koreksi."
- Periksa alur `visitService.deleteVisit` → `MedicalRecordForm.jsx`. Bila pesan error database ditampilkan mentah, buat pesan UI yang ramah (tugas kecil untuk C, di berkas `MedicalRecordForm.jsx` saja).
- Tes Vitest untuk pesan tersebut.
