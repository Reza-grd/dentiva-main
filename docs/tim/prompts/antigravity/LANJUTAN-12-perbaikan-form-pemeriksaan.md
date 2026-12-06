# Prompt Antigravity — LANJUTAN 12: Perbaikan form Pemeriksaan (P0 data hilang) + sisa L10

> **Prioritas tertinggi**, di atas L11: ini bug kehilangan data rekam medis di produksi. Gunakan maksimal 2 agen. Agen lain boleh tetap mengerjakan L11.
>
> Aturan LANJUTAN-4 §2 berlaku. Dilarang menyentuh `supabase/**`, `main`, atau worktree Ketua.
>
> Cabang: `antigravity/form-pemeriksaan` dari `main` terbaru. Untuk tipe, rebase ke cabang Ketua `fitur/keamanan-asesmen-22`, yang berisi migrasi `20261228100000_form_pemeriksaan_tanda_vital.sql`. Bila tidak bisa, gunakan tipe lokal minimal dan beri catatan.

## 0. Temuan (AG-C, divalidasi Ketua 6 Des)
Di `apps/clinic/src/components/medical-record/MedicalRecordForm.jsx` (±baris 1160–1260), **30 input** menulis ke `clinicalData.extra_oral`, `clinicalData.intra_oral`, dan `clinicalData.general_condition`. Tetapi:
- `patientService.saveClinicalData()` tidak mengirim ketiga kunci itu, karena tabel `clinical_data` memang tidak punya kolomnya;
- `saveExtraOralData(ekstraOralData)` dan `saveIntraOralData(intraOralData)` menyimpan **state lain** yang tidak pernah diubah oleh layar ini, sehingga selalu berisi nilai bawaan;
- akibatnya isian Ekstra Oral, Intra Oral, dan Tanda Vital **hilang saat Simpan**, dan yang tersimpan justru nilai bawaan. Kondisi ini sudah ada sejak commit awal.

## 1. Tugas

**F-1 · Ikat ulang input ke state yang benar**
- Ekstra Oral → `ekstraOralData` / `setEkstraOralData`, dengan pemetaan kolom DB `extra_oral_data`:

| Kunci UI sekarang | Kolom DB |
|---|---|
| `wajah`, `bibir`, `kgb_kiri`, `kgb_kanan`, `kgb_kiri_sakit`, `kgb_kanan_sakit`, `kelenjar_lainnya` | nama sama |
| `wajah_kelainan` | `wajah_keterangan` (kolom baru) |
| `bibir_kelainan` | `bibir_keterangan` |
| `kgb_kiri_konsistensi`, `kgb_kanan_konsistensi` | kolom baru, nama sama |
| `kelainan_lainnya` | `keterangan` |

- Intra Oral → `intraOralData` / `setIntraOralData`, dengan pemetaan kolom `intra_oral_data`:

| Kunci UI sekarang | Kolom DB |
|---|---|
| `debri`, `plak`, `kalkulus`, `perdarahan_papila`, `risiko_karies` (+ `_regio`) | nama sama. `risiko_karies_regio` adalah kolom baru |
| `kelainan_gigi` / `kelainan_gigi_regio` | `kelainan_gigi_geligi` / `kelainan_gigi_geligi_keterangan` |
| `lain_lain` / `lain_lain_regio` | `lain_lain` / `lain_lain_regio` (kolom baru) |
| `gingiva`, `mukosa`, `palatum`, `lidah`, `dasar_mulut` (+ `_keterangan`) | nama sama |
| `ph_plak`, `ph_saliva`, `hubungan_rahang` | nama sama. `hubungan_rahang_lain` adalah kolom baru |

- Lengkapi `saveExtraOralData` / `saveIntraOralData` dan pemuat data (`getMedicalRecord…` → `setEkstraOralData` / `setIntraOralData`) untuk kolom baru.
- Hapus kunci `extra_oral`, `intra_oral`, dan `general_condition` dari `clinicalData`, termasuk dari draf lokal. Draf lama yang masih membawa kunci tersebut harus **dimigrasikan** ke state baru saat dipulihkan, bukan dibuang diam-diam.
- **Pastikan nilai yang sudah tersimpan di DB tampil kembali** setelah muat ulang. Sebelumnya layar membaca dari `clinicalData.*`, sehingga selalu kosong.

**F-2 · Tanda vital (tabel baru `public.tanda_vital`)**
- Kolom: `patient_id`, `visit_id` (opsional), `sistol`, `diastol`, `nadi`, `pernapasan`, `suhu` (°C, 1 desimal), `diukur_pada`. Server mengisi `clinic_id` dan `diukur_oleh`; **jangan dikirim**.
- Hanya peran dokter yang bisa membaca dan menulis. Admin klinik ditolak oleh RLS, dan UI harus menangani hal itu tanpa error merah.
- Ganti input "Tekanan Darah (mmHg)" teks bebas menjadi **dua angka** Sistol / Diastol, lalu Nadi, Pernapasan, dan **Suhu (baru)**.
  - Validasi di klien sama dengan CHECK DB: sistol 40–300, diastol 20–200, nadi 20–250, napas 4–80, suhu 30–45.
  - TD wajib berpasangan.
- Simpan sebagai **baris baru** setiap kali ada isian yang berubah. Jangan menimpa: ini riwayat pengukuran.
- Tampilkan "Pengukuran terakhir: 120/80 mmHg · 78 x/mnt · 18 x/mnt · 36,6 °C — 6 Des 2026 10.15" beserta tautan riwayat (5 terakhir).
- Bila form dibuka dari kunjungan aktif, isi `visit_id`.

**F-3 · Rujukan**
`ReferralLetterModal.jsx:76` mengirim `visit_id: null`. Teruskan `visit_id` kunjungan aktif bila tersedia.

**F-4 · Uji**
- Vitest:
  - isi Ekstra Oral, Intra Oral, dan Tanda Vital → Simpan → payload layanan berisi nilai yang diisi (mock supabase);
  - muat ulang menampilkan nilai DB;
  - draf lama dengan `clinicalData.extra_oral` dimigrasikan;
  - validasi rentang tanda vital.
- Uji di peramban (fixture, 1280×720): isi semua bagian, simpan, muat ulang halaman, lalu cocokkan nilainya. Lampirkan screenshot sebelum dan sesudah.

**F-5 · Sisa L10**
- **AG-D (paket bukti asesmen) belum dikerjakan**, karena folder `marketing/satusehat-rme/bukti-asesmen/` tidak ada. Kerjakan sesuai L10 §1 AG-D.
- Screenshot manual `15-…` tidak ada (urutan melompat dari 14 ke 16). Setelah F-1/F-2 selesai, tambahkan screenshot form Pemeriksaan yang sudah diperbaiki sebagai nomor 15, lalu rakit ulang `D1-manual.pdf` dan `D1-Dokumentasi-Sistem-Dentiva.pdf`.

## 2. Laporan "Form Pemeriksaan siap ditinjau"
- Commit.
- Hasil Vitest (pohon bersih, kunci berat).
- Screenshot uji simpan → muat ulang.
- Daftar file AG-D.
- Ukuran D1 yang baru.
