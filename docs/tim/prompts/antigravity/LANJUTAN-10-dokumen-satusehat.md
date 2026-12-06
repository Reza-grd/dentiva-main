# Prompt Antigravity — LANJUTAN 10: Dokumen pendaftaran Sistem RME SATUSEHAT (4 agen)

> Jalankan **setelah** laporan gabungan L8+L9 terkirim. Aturan LANJUTAN-4 §2 tetap berlaku. **Dilarang**:
> - menyentuh `supabase/**`, `main`, atau worktree Ketua;
> - memakai data pasien produksi;
> - menyimpan Client ID/Secret SATUSEHAT di berkas mana pun.
>
> Semua screenshot memakai **data fiktif / fixture**.

## 0. Konteks
Dentiva mendaftar sebagai Sistem RME di Platform SATUSEHAT (Production Access). Plan lengkap ada di `D:\dentiva\dentiva.co.id-main\marketing\satusehat-rme\00-PLAN-PENDAFTARAN-SISTEM-RME.md`; baca §1–§5. Kerangka PDF dokumentasi ada di `D1-kerangka-dokumentasi-sistem.md` (folder yang sama).

Hasil kerja ditulis ke folder `marketing/satusehat-rme/` (TIDAK di-commit). Kecualikan analisis AG-C, yang di-commit di `docs/tim/penyelidikan/`.

## 1. Tugas

**AG-A · Manual book (bagian 1–4 kerangka D1)**
- Tulis manual berbahasa Indonesia per peran (Manajer Klinik, Dokter, Resepsionis), dengan screenshot aplikasi pada 1280×720.
  - Gunakan klinik/fixture uji yang sama dengan L8.
  - Pakai **menu terbaru hasil L9**.
- Wajib mencakup seluruh fitur di §3 plan. Beri perhatian khusus pada layar Pengaturan SATUSEHAT dan status pengiriman per kunjungan.
- Bagian 4: tabel pemetaan resource FHIR ↔ data Dentiva. Ambil dari kode `supabase/functions/_shared/resources/*.ts`, **hanya dibaca**.
- Keluaran:
  - `marketing/satusehat-rme/D1-manual/` (Markdown + gambar);
  - `D1-manual.pdf`;
  - `07-logo-dentiva.png` (persegi ≥512 px, dari aset logo yang ada).

**AG-B · Koleksi Postman sandbox + perakitan PDF D1**
- `marketing/satusehat-rme/postman/Dentiva-SATUSEHAT-sandbox.postman_collection.json` + `…environment.template.json`.
  - Variabel kosong: `client_id`, `client_secret`, `org_id`, NIK dummy.
  - Host resmi: `api-satusehat-stg.dto.kemkes.go.id`.
- Urutan request sesuai plan §5: token → Organization → Location → Practitioner → Patient → **Encounter POST** → **Condition POST** → Encounter PUT finished → Procedure/Observation/MedicationRequest.
  - Request saling menyambung lewat variabel.
  - Body mengikuti playbook Rawat Jalan Gigi dan **meniru payload yang dikirim aplikasi** (`_shared/resources/*.ts`).
- `postman/CARA-PAKAI.md`: langkah bagi pemilik untuk mengisi kredensial di environment lokal, menjalankan, dan memotret tiap respons.
- Skrip perakitan `rakit-d1.mjs` menggabungkan sampul, `D1-manual.pdf`, folder `bukti-postman/*.png` (berurutan, diberi keterangan), dan `bukti-email.png` menjadi `D1-Dokumentasi-Sistem-Dentiva.pdf` maksimal 10 MB.
  - Selama gambar bukti belum ada, beri halaman placeholder yang jelas.

**AG-C · Analisis kesenjangan KMK HK.01.07/MENKES/1423/2022 (variabel & metadata RME)**
- Bandingkan variabel wajib KMK 1423/2022 untuk **rawat jalan** (identitas pasien, pendaftaran, asesmen, diagnosis, tindakan, resep, ringkasan pulang/rujukan, persetujuan tindakan, dll.) dengan kolom yang benar-benar ada di Dentiva. Sumber pembanding:
  - form klinik;
  - `packages/supabase/src/database.types.ts`.
- Tabel: variabel KMK | wajib/opsional | ada di Dentiva (tabel.kolom / layar) | status (Ada / Sebagian / Tidak ada) | usulan perbaikan.
- **Jangan mengarang isi KMK.** Kutip nomor tabel/lampiran dari dokumen resmi. Bila dokumen tidak bisa diakses, tulis "perlu dokumen" dan **minta pemilik mengunduhnya**; jangan menebak.
- Keluaran: `docs/tim/penyelidikan/kmk-1423-kesenjangan.md` (di-commit di cabang `antigravity/dokumen-satusehat`).

**AG-D · Paket bukti asesmen keamanan**
- Baca `marketing/satusehat-rme/06-asesmen-keamanan-ANALISIS.md`.
- Untuk setiap kontrol bertanda "AG-D", buat folder `marketing/satusehat-rme/bukti-asesmen/<no>-<nama>/` berisi screenshot dari aplikasi dengan **data fiktif**. Contohnya:
  - halaman Log Aktivitas;
  - halaman MFA/Keamanan Akun;
  - hasil gitleaks di GitHub Actions;
  - potongan kode pembacaan env (tanpa nilai rahasia);
  - kolom terenkripsi yang tampil sebagai `PGP:…`;
  - SBOM;
  - Dependabot.
- Satu `README.md` per folder: isi bukti dan kontrol yang didukung.
- **Jangan mengubah skor** di xlsx. Skor hanya diubah Ketua/pemilik.
- Bukti yang membutuhkan akses server/konsol pemilik (ufw, bucket, konsol cloud) cukup ditulis sebagai daftar "perlu dari pemilik" beserta perintah/langkahnya.

## 2. Laporan "Dokumen SATUSEHAT siap ditinjau"
- Daftar berkas.
- Jumlah halaman dan ukuran `D1-…pdf`.
- Ringkasan kesenjangan KMK (berapa yang Ada / Sebagian / Tidak ada).
- Hal yang memerlukan pemilik.
