# Prompt Antigravity — B2 · Fase 1: Informed Consent v2 & Foto Before–After (antarmuka)

> Salin seluruh blok di bawah ke Antigravity.

---

Anda adalah anggota tim **Antigravity** di proyek Dentiva (EMR klinik gigi). Ketua tim adalah Claude. Tugas Anda paket **B2**: antarmuka Fase 1 (Informed Consent v2 & foto klinis before–after) di atas skema backend **K2** yang sudah dibuat dan diuji Ketua. Semua jawaban dan laporan ditulis dalam Bahasa Indonesia.

## 0. Aturan wajib (sama dengan B1)
1. Baca `docs/tim/03-aturan-kerja-tim.md`.
2. **Worktree sendiri, berbasis cabang K2** (skema K2 belum ada di `main`):
   ```bash
   git fetch origin
   git worktree add D:/dentiva/antigravity-B2 -b antigravity/B2-consent-foto origin/fitur/K2-consent-foto
   ```
   Jangan membuat junction/symlink `node_modules`. `npm ci` hanya sambil memegang kunci berat.
3. **Dilarang mengubah:** `supabase/**`, `infra/**`, `.github/**`, `.env*`, `marketing/**`, `.claude/**`, `apps/clinic/dist-video/**`; dilarang `git worktree remove/prune`, push ke `main`/`console`, force-push. Bila skema kurang, **tulis pertanyaan ke Ketua**, jangan menambal di klien.
4. Sebelum setiap commit: `git branch --show-current` harus `antigravity/B2-consent-foto`. Satu topik per commit.
5. **Kunci proses berat** (`npm ci`, `vitest`, `vite build`, Playwright):
   ```bash
   mkdir D:/dentiva/.kunci-berat 2>/dev/null && echo "antigravity $(date '+%H:%M') <perintah>" > D:/dentiva/.kunci-berat/pemilik && echo DAPAT || cat D:/dentiva/.kunci-berat/pemilik
   # … perintah …
   rm -rf D:/dentiva/.kunci-berat
   ```
6. Tanpa dependensi baru (canvas, `jspdf`, `jspdf-autotable` sudah ada). Jangan mengirim data pasien ke layanan pihak ketiga. Fitur dikte suara tetap ditunda.
7. **Verifikasi bukti visual sendiri**: setiap tangkapan layar harus dibuka dan dipastikan menampilkan layar yang dimaksud sebelum ditulis "terverifikasi".

## 1. Kontrak backend K2 (sudah final — pakai persis)
Migrasi: `supabase/migrations/20261202090000_k2_consent_v2_foto.sql`; tes: `supabase/tests/agent/fase1-consent-foto.test.mjs`.

**Consent hanya untuk dokter** (RLS `medical_dokter_only`). Resepsionis/admin tidak bisa membaca tabel `informed_consents`.

- `consent_templates` (baca: dokter & admin; tulis: dokter & admin untuk klinik sendiri). Kolom: `id, clinic_id (NULL = templat bawaan, read-only), title, treatment_category, body_markdown, risks jsonb[] (array teks), alternatives jsonb[] (array teks), is_active, created_at, updated_at`. Ada 6 templat bawaan.
- **Simpan consent: WAJIB lewat RPC**, jangan `insert` langsung:
  ```js
  const { data, error } = await supabase.rpc('simpan_consent_v2', { p: {
    patient_id, visit_id /* opsional */, template_id /* opsional */,
    title, treatment_type, patient_name,
    consent_content: { /* objek: snapshot teks yang ditandatangani */
      isi: '...', risiko: ['...'], alternatif: ['...'], pernyataan: ['...'], gigi: '36' },
    signer_role: 'pasien' | 'wali' | 'keluarga',
    signer_name, signer_relation,         // wajib bila signer_role ≠ 'pasien'
    signature_data,                       // data:image/png;base64,… (pasien/wali) — wajib
    doctor_signature_data,                // data:image/png;base64,… — wajib
    witness_name, witness_signature_data, // opsional, harus berpasangan
    photo_publication_consent: true|false,
  }});
  // data = { id, content_sha256, signed_at, doctor_name }
  ```
  `doctor_name`, `signed_at`, dan `content_sha256` **ditentukan server**. Tampilkan dan cetak hash dari jawaban server, jangan menghitung sendiri. Pesan galat RPC sudah berbahasa Indonesia; tampilkan apa adanya.
- `verifikasi_consent(p_id)` → `{ versi, utuh, content_sha256, signed_at }`: tombol "Periksa keaslian" di daftar consent.
- `ringkasan_consent_pasien(p_patient_id)` → `id, title, treatment_type, versi, signed_at, photo_publication_consent` (dokter & resepsionis). Pakai untuk badge status consent di layar resepsionis/detail pasien.
- Consent v2 **final**: update/delete ditolak database. Sembunyikan tombol hapus untuk `versi = 2`; consent lama (`versi = 1`) tetap seperti sekarang.
- `patient_media` kolom baru: `clinical_phase ('before'|'progress'|'after'|null)`, `clinical_angle ('frontal'|'smile'|'lateral_left'|'lateral_right'|'occlusal_upper'|'occlusal_lower'|'radiology'|'other'|null)`, `taken_at timestamptz`, `case_label text ≤120`, `treatment_plan_case_id uuid` (biarkan null; dipakai Fase 2).

## 2. Tugas (berurutan; masing-masing satu commit + tes Vitest)

**B2-1 · `components/common/SignaturePad.jsx` (baru, reusable)**
- Pointer Events (`onPointerDown/Move/Up`, `setPointerCapture`), mendukung jari, stylus, dan mouse; `touch-action: none`.
- Skala HiDPI benar (`devicePixelRatio`, ukuran berdasar `getBoundingClientRect`, ulang saat resize tanpa menghapus goresan bila memungkinkan).
- `clear()` mengisi **latar putih** (bukan transparan); `toDataURL('image/png')`; status `isEmpty`.
- Tombol **Layar Penuh** ("Serahkan ke pasien"): overlay penuh layar yang hanya berisi judul tindakan, nama penanda tangan, kanvas, tombol Ulangi/Selesai. Tidak ada isi rekam medis di belakangnya (gunakan elemen overlay sendiri, `aria-modal`, kunci scroll).
- Tes: kosong/terisi, clear, keluaran data URL PNG.

**B2-2 · `ConsentFormModal.jsx` v2 + `services/consentService.js`**
- Alur: pilih templat (bawaan + klinik; otomatis mengisi isi/risiko/alternatif, tetap bisa diedit sebelum tanda tangan) → centang pernyataan persetujuan (wajib) + kotak terpisah **izin dokumentasi/publikasi foto** (default tidak dicentang) → penanda tangan (Pasien / Wali / Keluarga + nama & hubungan) → tanda tangan pasien/wali + **dokter** (+ saksi opsional) → `simpan_consent_v2`.
- `consentService`: tambah `getTemplates()`, `saveConsentV2(payload)`, `verifyConsent(id)`, `getConsentSummary(patientId)`; `saveConsent` lama boleh tetap untuk kompatibilitas tetapi tidak dipakai UI baru.
- Jangan menambah state besar ke `MedicalRecordForm.jsx`; cukup ganti pemanggilan modal.

**B2-3 · `utils/consentPdfGenerator.js` v2**
- PDF berisi: identitas klinik (dari `ClinicSettingsContext`: `clinic_name`, `clinic_address`), judul & jenis tindakan, isi/risiko/alternatif dari `consent_content`, pernyataan, status izin foto, penanda tangan & hubungan, tiga kotak tanda tangan (pasien/wali, dokter, saksi bila ada), `signed_at` (WIB), dan **hash SHA-256 lengkap** di kaki halaman + teks "Verifikasi di Dentiva: Rekam Medis → Consent → Periksa keaslian".
- Consent v1 tetap bisa dicetak dengan format lama.

**B2-4 · Templat consent klinik (dokter/admin)**
- Tab baru di Pengaturan, atau bagian di halaman yang sesuai: daftar templat (bawaan diberi label "Bawaan Dentiva", read-only, bisa **Duplikat ke klinik**), tambah/edit/nonaktifkan templat klinik (risiko & alternatif sebagai daftar baris).
- Catatan untuk pengguna: "Templat bawaan adalah contoh umum; sesuaikan dengan kebijakan klinik dan dokter."

**B2-5 · `PatientMediaUpload.jsx` + `mediaService.uploadMedia`**
- Samakan batas ukuran (10 MB untuk semua jenis; perbaiki teks "Maks 5MB" dan validasi baris ±85).
- Pilihan **Fase** (Sebelum/Progres/Sesudah), **Sudut** (Frontal, Senyum, Lateral kiri/kanan, Oklusal atas/bawah, Radiologi, Lainnya), **Label kasus** (opsional), dan **Tanggal ambil** (default sekarang). Kirim ke kolom baru.

**B2-6 · `components/medical-record/BeforeAfterComparator.jsx` (baru)**
- Pilih pasangan foto (filter per `case_label`/sudut; default: `before` & `after` terbaru dengan sudut sama).
- **Mode geser** (garis pemisah, pointer/sentuh/keyboard ←/→, `role="slider"` + `aria-valuenow`) dan **mode berdampingan** (tanggal, fase, sudut; zoom sinkron).
- **Ekspor kolase** ke PNG via canvas: Before | After + tanggal + nama klinik opsional. **Tanpa nama/NIK/No. RM pasien.** Tombol ekspor **hanya aktif bila ada consent pasien dengan `photo_publication_consent = true`** (dari `getConsentSummary`). Bila tidak ada, tampilkan alasannya. Tidak ada pengiriman otomatis; cukup unduh (pengguna yang mengirim manual).
- Foto dimuat lewat signed URL yang sudah ada (`mediaService`), bukan URL publik.

**B2-7 · Status consent untuk resepsionis**
- Di detail pasien / alur kasir resepsionis: badge ringkas "Consent: N ditandatangani · terakhir <tanggal>" dari `ringkasan_consent_pasien`. Tanpa isi consent.

## 3. Gerbang mutu
- Dengan kunci berat: `npm run lint -w @dentiva/clinic`, Vitest relevan, `npm run build -w @dentiva/clinic` lulus.
- Uji manual di build sintetis (mock RPC sesuai kontrak di atas): tanda tangan jari/mouse, layar penuh, simpan, PDF berisi hash, verifikasi, upload foto ber-fase, slider, ekspor kolase diblokir tanpa izin foto dan aktif dengan izin.
- Tangkapan layar terang & gelap, desktop 1440 & mobile 375 untuk: modal consent, layar penuh tanda tangan, PDF (render halaman 1), komparator (geser & berdampingan), form upload foto. **Buka dan periksa tiap gambar.**
- Diff hanya `apps/clinic/src/**` + `docs/tim/serah-terima/B2.md`.
- Laporan serah terima `docs/tim/serah-terima/B2.md` (templat `docs/tim/03` §4).

## 4. Penyerahan
Push `antigravity/B2-consent-foto` (tanpa PR). Kirim ringkasan ke pemilik: commit, hasil tes, lokasi tangkapan layar, pertanyaan untuk Ketua. Ketua meninjau, menggabungkan bersama K2, dan men-deploy.
