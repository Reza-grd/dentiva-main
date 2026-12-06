# Prompt Antigravity — LANJUTAN 13: Melengkapi variabel RME Rawat Jalan (KMK 1423/2022, paket P1)

> **Prioritas:** setelah L12, sejajar dengan L11. Gunakan maksimal 3 agen. Semua kerja L13 dilakukan **di cabang `antigravity/kmk-p1`**, yang dibuat dari `antigravity/form-pemeriksaan` (L12). Jangan dibuat dari `main`, karena L12 belum dirilis.
>
> Aturan LANJUTAN-4 §2 berlaku. **Dilarang** menyentuh `supabase/**`, `main`, atau worktree Ketua.
>
> **Migrasi sudah ditulis Ketua dan lulus uji smoke (292/292)** di cabang `fitur/keamanan-asesmen-22`, berkas `supabase/migrations/20261228110000_kmk_rawat_jalan_p1.sql`. Baca berkas itu sebagai rujukan, tetapi **jangan mengubahnya**.
> - Kontrak di §1 adalah **pegangan**.
> - Sesuaikan tipe di `packages/supabase/src/database.types.ts` **secara lokal** di cabang Anda, mengikuti §1. Ketua akan mencocokkannya saat penggabungan.
> - Bila Anda menemukan hal di kontrak yang tidak bisa dipakai UI, **laporkan**. Jangan diakali di frontend.

## 0. Latar
Ketua memverifikasi KMK HK.01.07/MENKES/1423/2022, Lampiran B Rawat Jalan (`docs/tim/penyelidikan/kmk-1423-verifikasi-ketua.md`). Hasilnya: tujuh kekurangan P1 harus ditutup sebelum Surat Pernyataan Variabel & Metadata ditandatangani. Koreksi atas analisis AG-C:
- KMK tidak punya kolom Wajib/Opsional;
- skala nyeri dan risiko jatuh **tidak** termasuk Rawat Jalan, jadi **jangan dibuat**;
- kode JK, agama, pendidikan, dan pekerjaan diterjemahkan saat ekspor. **Jangan ubah pilihan di UI.**

## 1. Kontrak database (ditulis Ketua)

**K-1 · `patients`, kolom baru (semuanya nullable):**
- teks: `nama_ibu_kandung`, `rt` (≤3 digit), `rw` (≤3 digit), `kode_pos` (5 digit), `negara` (ISO 3166 alpha-2, default `'ID'`);
- kode wilayah Kemendagri: `kode_provinsi` (2), `kode_kabupaten` (4), `kode_kecamatan` (6), `kode_desa` (10). Semuanya **angka tanpa titik**.

Hak INSERT/UPDATE kolom mengikuti kolom identitas lama, sehingga resepsionis bisa mengisi.

**K-2 · Tabel baru `public.general_consents`:**
- Kolom: `id`, `clinic_id`, `patient_id`, `disetujui_pada timestamptz`, `penanggung_jawab_nama`, `penanggung_jawab_hubungan` (`diri_sendiri` | `orang_tua` | `suami_istri` | `anak` | `wali` | `lainnya`), `butir jsonb`, `keluarga_boleh_diberi_info jsonb` (array `{nama, hubungan}`), `ttd_penanggung_jawab text` (dataURL), `petugas_nama`, `ttd_petugas text`, `isi_sha256`, `dicabut_pada`, `created_by`.
- `butir` wajib memuat **tujuh** kunci boolean berikut. RPC menolak bila ada yang kurang.

| Kunci | Arti |
|---|---|
| `ketentuan_pembayaran` | ketentuan pembayaran |
| `hak_kewajiban` | hak dan kewajiban pasien |
| `tata_tertib` | tata tertib |
| `kebutuhan_penerjemah` | kebutuhan penerjemah |
| `kebutuhan_rohaniawan` | kebutuhan rohaniawan |
| `pelepasan_info_penjamin` | pelepasan informasi ke penjamin |
| `pelepasan_info_fasyankes_rujukan` | pelepasan informasi ke fasyankes rujukan |

- Penyimpanan hanya lewat RPC **`simpan_general_consent(p jsonb) → jsonb`** (berisi baris yang tersimpan). Semua staf klinik boleh memakainya. Penyimpanan baru tidak menimpa yang lama: yang lama otomatis diberi `dicabut_pada`.
- Untuk membaca, gunakan RPC **`general_consent_aktif(p_patient_id uuid) → jsonb | null`**.
- Tidak ada UPDATE dan DELETE langsung.

**K-3 · `tanda_vital.kesadaran`** (smallint 0–5, nilai EWS):

| Nilai | Arti |
|---|---|
| 0 | Sadar baik / Alert |
| 1 | Berespons terhadap suara / Voice |
| 2 | Hanya berespons terhadap rangsang nyeri / Pain |
| 3 | Tidak sadar / Unresponsive |
| 4 | Gelisah atau bingung |
| 5 | Acute Confusional States |

Kolom ini dihitung dalam syarat "minimal satu isian".

**K-4 · Tabel baru `public.visit_diagnosa`** (hanya dokter, pola RLS sama dengan `tanda_vital`):
- Kolom: `id`, `clinic_id`, `visit_id`, `jenis` (`awal` | `primer` | `sekunder`), `kode_icd10`, `keterangan`, `urutan`.
- Maksimal **satu `primer`** per kunjungan (unique index parsial).
- Trigger menyalin kode primer ke `visits.kode_icd10`, supaya laporan lama tetap jalan.
- Untuk menyimpan, gunakan RPC **`simpan_diagnosa_kunjungan(p_visit_id uuid, p_daftar jsonb) → void`**, yang mengganti seluruh daftar dalam satu transaksi. `p_daftar` berbentuk `[{jenis, kode_icd10, keterangan}]`.

**K-5 · `informed_consents`, kolom baru** (diterima `simpan_consent_v2` lewat kunci jsonb dengan nama yang sama):
- `keputusan` (`setuju` | `tolak`, default `setuju`);
- `konsekuensi`;
- `petugas_pendamping`;
- `dijelaskan_pada timestamptz`;
- `witness2_name`, `witness2_signature_data`.

Bila `keputusan = 'tolak'`, isi `konsekuensi` **wajib**: RPC menolak bila kosong.

**Catatan K-5 untuk UI:**
- Consent baru tersimpan sebagai **`versi = 3`**: hash-nya mencakup kolom baru, sedangkan hash versi 2 lama tetap sah.
  - Ubah semua pengecekan `versi === 2` menjadi `versi >= 2`, yaitu di `ConsentListItems.jsx:43` dan `consentPdfGenerator.js:262`.
- `simpan_consent_v2` kini mengembalikan juga `versi` dan `keputusan`.
- `ringkasan_consent_pasien` kini mengembalikan kolom tambahan `keputusan`.

**K-6 · `visit_treatments`, kolom baru:** `petugas_id uuid` (staf klinik yang sama), `mulai_pada timestamptz`, `selesai_pada timestamptz` (≥ mulai), `alat_medis text`.

Kolom ini dikirim lewat RPC **`replace_visit_treatments`** yang sudah ada, dengan kunci jsonb bernama sama: `petugas_id`, `mulai_pada`, `selesai_pada`, `alat_medis`. Petugas dari klinik lain ditolak server.

**K-7 · `visit_obat`, kolom baru:**
- `nomor_resep` (diisi server per kunjungan, format `R-<no_kunjungan>`; **jangan dikirim**);
- `sediaan` (tablet/kapsul/sirup/salep/obat kumur/gel/lainnya);
- `rute` (`oral` | `topikal` | `kumur` | `sublingual` | `injeksi` | `lainnya`);
- `unit_dosis` (mg/ml/tablet/tetes/oles/lainnya);
- `aturan_tambahan` (misalnya "sesudah makan");
- `status` (`pending` | `diberikan`, default `pending`);
- `diresepkan_pada` (default now()).

Penyimpanan tetap insert langsung seperti di `prescriptionService.replaceVisitObat`.
- Bila yang menyimpan **bukan dokter**, server mengosongkan sediaan, rute, unit dosis, dan aturan tambahan, sama seperti dosis dan frekuensi. UI cukup menonaktifkan isian itu untuk non-dokter.
- Perhatikan bahwa `replaceVisitObat` menghapus lalu menulis ulang baris. **Status `diberikan` dan `diresepkan_pada` harus ikut dikirim ulang**, supaya tidak kembali ke `pending`.

## 2. Tugas

**L13-1 · Identitas pasien (K-1)**
- `PatientRegistration.jsx` dan form edit di `PatientDetail.jsx`: tambahkan Nama Ibu Kandung, RT, RW, Kode Pos, dan Negara (pilihan, default Indonesia).
- Kode wilayah:
  - Pakai data wilayah Kemendagri **statis** di `apps/clinic/public/data/wilayah/` (JSON per provinsi, dimuat bertahap). Sumbernya harus **berlisensi terbuka**: tulis nama sumber dan lisensinya di README folder itu.
  - Dropdown bertingkat provinsi → kabupaten → kecamatan → desa mengisi **nama** (kolom lama) sekaligus **kode** (kolom baru).
  - Data lama yang hanya punya nama tetap tampil. Kodenya baru terisi bila pengguna memilih ulang.
- Validasi format RT/RW/kode pos. Tidak ada isian baru yang wajib, supaya pendaftaran cepat tidak terhambat.

**L13-2 · General Consent (K-2)**
- Komponen baru `GeneralConsentModal.jsx`:
  - teks persetujuan umum klinik gigi;
  - 7 butir Ya/Tidak;
  - daftar keluarga yang boleh diberi informasi;
  - kanvas TTD penanggung jawab dan TTD petugas.

  Pakai ulang komponen TTD yang dipakai `ConsentFormModal`.
- Modal muncul **setelah pendaftaran pasien baru** dan bisa dilewati ("Nanti"). Di detail pasien tampilkan lencana "General Consent: sudah / belum", beserta tombol isi/perbarui.
- Cetak/PDF memakai kop klinik, sama seperti informed consent.

**L13-3 · Tingkat kesadaran (K-3):** pilihan 0–5 di bagian Tanda Vital (L12), dengan default kosong. Tampilkan juga di ringkasan "Pengukuran terakhir".

**L13-4 · Diagnosis (K-4)**
- Di kunjungan pada `MedicalRecordForm.jsx`, ganti satu kolom ICD-10 menjadi daftar dengan baris Awal (opsional), **Primer (satu)**, dan Sekunder (boleh banyak).
- Pakai pencarian ICD-10 yang sudah ada.
- Simpan lewat RPC K-4.
- Kunjungan lama yang hanya punya `kode_icd10` ditampilkan sebagai Primer.

**L13-5 · Informed consent (K-5):** di `ConsentFormModal.jsx` tambahkan:
- pilihan **Setuju / Menolak**; saat Menolak, judul cetak berubah menjadi "Penolakan Tindakan Kedokteran" dan Konsekuensi wajib diisi;
- Petugas Pendamping;
- waktu penjelasan (default sekarang);
- Saksi 2 (nama + TTD).

`ConsentStatusBadge` dan daftar consent harus membedakan setuju dan tolak.

**L13-6 · Tindakan (K-6):** di baris tindakan kunjungan tambahkan Petugas (dropdown staf), Mulai–Selesai (jam, tanggal = tanggal kunjungan), dan Alat. Semuanya opsional. Tampilkan juga di riwayat kunjungan.

**L13-7 · Resep (K-7)**
- `PrescriptionEntry.jsx` dan `prescriptionService.js`: tambahkan sediaan, rute, unit dosis, dan aturan tambahan, dengan preset umum untuk gigi (amoksisilin, asam mefenamat, ibuprofen, klorheksidin kumur, dan sejenisnya), tetapi tetap bisa diubah.
- Tombol "Tandai sudah diberikan" untuk status.
- Cetak resep menampilkan nomor resep, BB/TB pasien (bila ada), serta tanggal dan jam.

**L13-8 · Uji**
- Vitest untuk setiap bagian:
  - payload layanan sesuai kontrak;
  - validasi (RT/RW/kode pos, satu primer, konsekuensi wajib saat menolak, selesai ≥ mulai);
  - data lama tetap tampil.
- Uji di peramban (fixture, 1280×720), dengan screenshot sebelum dan sesudah untuk:
  - pendaftaran + General Consent;
  - diagnosis;
  - consent menolak;
  - resep tercetak.

  Simpan di `docs/tim/penyelidikan/kmk-p1/`.
- **Jangan menjalankan uji ke proyek Supabase mana pun.** Gunakan fixture/mock saja; migrasi diuji Ketua.

## 3. Laporan "KMK P1 siap ditinjau"
- Daftar commit dan berkas.
- Hasil Vitest (pohon bersih, kunci berat).
- Screenshot.
- Selisih tipe lokal vs kontrak §1, bila ada.
- Sumber dan lisensi data wilayah, serta ukuran total folder `public/data/wilayah/`.
