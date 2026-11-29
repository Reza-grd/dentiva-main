# Prompt Antigravity — B4 · Fase 3: Order Laboratorium Gigi (antarmuka)

> Salin seluruh blok di bawah ke Antigravity.

---

Anda adalah anggota tim **Antigravity** di proyek Dentiva (EMR klinik gigi). Ketua tim adalah Claude. Tugas Anda paket **B4**: antarmuka Fase 3 (order lab gigi + sinkron jadwal kontrol) di atas skema backend **K4** yang sudah dibuat dan diuji Ketua. Semua jawaban dan laporan ditulis dalam Bahasa Indonesia.

## 0. Aturan wajib (sama dengan B1–B3)
1. Baca `docs/tim/03-aturan-kerja-tim.md`.
2. **Worktree sendiri, berbasis cabang K4** (K4 berisi K2+K3). Kerjakan setelah B3, lalu gabungkan B3 ke cabang Anda:
   ```bash
   git fetch origin
   git worktree add D:/dentiva/antigravity-B4 -b antigravity/B4-order-lab origin/fitur/K4-order-lab
   cd D:/dentiva/antigravity-B4 && git merge --no-ff origin/antigravity/B3-rencana-cicilan
   ```
   Tanpa junction/symlink `node_modules`. `npm ci` hanya sambil memegang kunci berat.
3. **Dilarang mengubah:** `supabase/**`, `infra/**`, `.github/**`, `.env*`, `marketing/**`, `.claude/**`, `apps/clinic/dist-video/**`; dilarang `git worktree remove/prune`, push ke `main`/`console`, force-push. Skema kurang → **tanya Ketua**.
4. Sebelum commit: `git branch --show-current` = `antigravity/B4-order-lab`. Satu topik per commit.
5. **Kunci proses berat** (`npm ci`, `vitest`, `vite build`, Playwright):
   ```bash
   mkdir D:/dentiva/.kunci-berat 2>/dev/null && echo "antigravity $(date '+%H:%M') <perintah>" > D:/dentiva/.kunci-berat/pemilik && echo DAPAT || cat D:/dentiva/.kunci-berat/pemilik
   # … perintah …
   rm -rf D:/dentiva/.kunci-berat
   ```
6. Tanpa dependensi baru (`jspdf`, `jspdf-autotable` sudah ada). **Keputusan pemilik: tidak ada pengiriman WhatsApp otomatis ke lab.** Cukup PDF Lab Slip + tombol `wa.me` (membuka WhatsApp pengguna dengan teks siap kirim). Nomor WA lab diisi pengguna di master lab, bukan di kode.
7. **Verifikasi bukti visual sendiri**: buka setiap tangkapan layar sebelum menulis "terverifikasi".

## 1. Kontrak backend K4 (final — pakai persis)
Migrasi: `supabase/migrations/20261210090000_k4_order_lab_gigi.sql`; tes: `supabase/tests/agent/fase3-order-lab.test.mjs`.

**Hak akses:**
| Peran | Master lab | Order (termasuk spesifikasi) | Ubah status | Biaya → pengeluaran |
|---|---|---|---|---|
| dokter | CRUD | buat, baca, ubah spesifikasi (hanya saat `draft`/`revisi`), hapus `draft` | ✓ (termasuk `terpasang`) | ✗ |
| resepsionis | CRUD | baca, ubah logistik (lab, perkiraan siap, jadwal kontrol, biaya) | ✓ (kecuali `terpasang`) | ✗ |
| admin | CRUD | ✗ tabel; hanya `daftar_order_lab_admin` | ✗ | ✓ `catat_biaya_lab_ke_pengeluaran` |

**`dental_labs`:** `id, clinic_id, name (unik per klinik), contact_person, phone (format +62 812-…), address, default_turnaround_days (1–120, default 7), notes, is_active`. Lab yang sudah dipakai order tidak bisa dihapus → sediakan "Nonaktifkan".

**`dental_lab_orders`:**
- Kolom insert (dokter): `clinic_id, patient_id, doctor_id, visit_id, treatment_plan_stage_id, lab_id, prosthesis_type, tooth_numbers (FDI dewasa & susu), material, shade_guide, instructions, attachment_media_ids (≤20, harus `patient_media` pasien yang sama), estimated_ready_date, next_visit_id, lab_cost_idr`.
- Otomatis server: `order_number` (`LAB-YYYYMM-NNN`), `status='draft'`, `sent_at, received_at, installed_at, is_paid_to_lab, expense_id, created_by`.
- `prosthesis_type`: `crown | bridge | veneer | denture_full | denture_partial | inlay_onlay | retainer | aligner | night_guard | implant_abutment | lainnya`.
- `visit_id`, `next_visit_id`, dan `treatment_plan_stage_id` harus milik pasien yang sama (ditolak dengan pesan Indonesia).
- Biaya terkunci setelah dicatat ke pengeluaran. Order `terpasang`/`batal` terkunci.

**Status hanya lewat RPC:**
```js
await supabase.rpc('ubah_status_order_lab', { p_order_id, p_status, p_catatan /* wajib ≥5 huruf untuk 'revisi' & 'batal' */ });
// → { id, order_number, status, sent_at, estimated_ready_date, received_at, installed_at }
```
Transisi yang diizinkan:
```
draft      → dikirim | batal
dikirim    → dikerjakan | try_in | diterima | batal
dikerjakan → try_in | diterima | batal
try_in     → revisi | diterima | terpasang
revisi     → dikirim | dikerjakan | try_in | diterima | batal
diterima   → try_in | revisi | terpasang
terpasang, batal → (final)
```
`dikirim` membutuhkan `lab_id` dan nomor gigi (kecuali `denture_full`, `retainer`, `aligner`, `night_guard`), dan mengisi `estimated_ready_date` = hari ini + `default_turnaround_days` bila kosong. Simpan transisi ini sebagai konstanta di klien (untuk menampilkan tombol yang relevan saja) + tes Vitest; server tetap penentu.

**Riwayat:** `dental_lab_order_logs` (baca dokter & resepsionis): `order_id, from_status, to_status, changed_by, notes, created_at`.

**RPC lain:**
```js
await supabase.rpc('order_lab_peringatan');
// dokter & resepsionis → [{ order_id, order_number, patient_id, lab_name, status, estimated_ready_date,
//                           next_visit_id, next_visit_date, terlambat, kritis }]
// (order dikirim/dikerjakan/revisi yang terlambat, siap ≤ 2 hari lagi, atau siap < 2 hari sebelum kontrol)

await supabase.rpc('daftar_order_lab_admin', { p_dari, p_sampai });   // admin
// → [{ id, order_number, lab_name, prosthesis_type, status, sent_at, estimated_ready_date, received_at,
//      installed_at, lab_cost_idr, is_paid_to_lab, expense_id, terlambat, created_at }]  — tanpa data pasien

await supabase.rpc('catat_biaya_lab_ke_pengeluaran', { p_order_id, p_tanggal /* opsional */ });  // admin → expense_id
// membuat pengeluaran kategori 'Lab Gigi', sumber 'lab_gigi', nomor_nota = order_number; sekali per order
```

## 2. Tugas (berurutan; masing-masing satu commit + tes Vitest)

**B4-1 · `services/dentalLabService.js`** — CRUD lab & order, RPC di atas, konstanta `TRANSISI_STATUS`, label Indonesia untuk status & jenis protesa, helper `isKritis(order, tanggalKontrol)`. Tes unit untuk transisi & helper.

**B4-2 · Master lab** — tab "Laboratorium Gigi" di Pengaturan (admin/dokter/resepsionis): daftar, tambah/edit, nonaktifkan; validasi telepon di klien sama dengan pola server.

**B4-3 · `components/lab/DentalLabOrderModal.jsx` (dokter)** — dibuka dari EMR/detail pasien dan dari tahap rencana perawatan (B3): pra-isi nomor gigi dari odontogram/tahap, pilih jenis protesa, material (daftar saran + bebas), shade (Vita Classical A1–D4 & 3D-Master, + bebas), instruksi, lampiran foto/scan dari `patient_media` pasien (pilih thumbnail via signed URL), lab, perkiraan siap, jadwal kontrol (pilih dari kunjungan `scheduled` pasien), biaya.

**B4-4 · `utils/labSlipPdf.js` + kirim manual**
- PDF **Surat Order Lab**: kop klinik, nomor order, tanggal, dokter, lab, **inisial pasien + No. RM** (bukan nama lengkap; tanpa NIK/alamat/diagnosis), jenis protesa, gigi (diagram FDI sederhana atau daftar), material, shade, instruksi, perkiraan siap, tanda tangan dokter (teks).
- Tombol **"Kirim via WhatsApp"**: `https://wa.me/<nomor lab tanpa + dan spasi>?text=<ringkasan order tanpa nama pasien>`; pengguna melampirkan PDF sendiri. Bila nomor lab kosong, tombol nonaktif dengan alasan.

**B4-5 · `components/lab/DentalLabPage.jsx`** — rute `/dokter/lab-gigi` & `/resepsionis/lab-gigi`: tab/filter Draft, Dikirim, Dikerjakan, Try-In, Revisi, Diterima, Selesai, **Terlambat**; kartu/tabel order dengan tombol transisi yang relevan (dialog alasan untuk revisi/batal), riwayat log, badge **Kritis** dari `order_lab_peringatan`. Widget ringkas peringatan di dasbor resepsionis.

**B4-6 · Jadwal** — di `SchedulePage.jsx`, badge kecil pada kunjungan yang menjadi `next_visit_id` order aktif: "Lab: Diterima" (hijau, status diterima/try_in) / "Lab: Belum tiba" (merah, dikirim/dikerjakan/revisi) / "Lab: Kritis".

**B4-7 · Admin keuangan** — tabel "Biaya Lab" dari `daftar_order_lab_admin` + tombol **"Catat sebagai Pengeluaran"** (nonaktif bila `expense_id` terisi atau biaya 0) + total per bulan. Tanpa data pasien.

## 3. Gerbang mutu
- Dengan kunci berat: `npm run lint -w @dentiva/clinic`, Vitest relevan, `npm run build -w @dentiva/clinic` lulus.
- Uji manual (mock RPC sesuai kontrak): buat lab → buat order → PDF → wa.me → dikirim → try-in → revisi (alasan) → diterima → terpasang; badge jadwal; order kritis; admin catat pengeluaran (tombol terkunci setelahnya); resepsionis tidak bisa mengubah spesifikasi (pesan server tampil).
- Tangkapan layar terang & gelap, desktop 1440 & mobile 375: modal order, halaman lab, PDF halaman 1, badge jadwal, tabel biaya admin. **Buka dan periksa tiap gambar.**
- Diff hanya `apps/clinic/src/**` + `docs/tim/serah-terima/B4.md`.
- Laporan serah terima `docs/tim/serah-terima/B4.md` (templat `docs/tim/03` §4).

## 4. Penyerahan
Push `antigravity/B4-order-lab` (tanpa PR). Kirim ringkasan ke pemilik: commit, hasil tes, lokasi tangkapan layar, pertanyaan untuk Ketua.
