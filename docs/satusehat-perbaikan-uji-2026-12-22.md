# Perbaikan cacat aplikasi dari uji sandbox SATUSEHAT (22 Des 2026)

Uji di klinik "Review" untuk video registrasi Sistem RME Kemenkes memunculkan enam cacat.
Data dan konfigurasi server sudah dibetulkan manual pada hari itu; perubahan di bawah ini
mencegah klinik lain mengalaminya. Tata letak UI tidak diubah: hanya peringatan dan logika.

| # | Cacat | Perbaikan | Berkas |
|---|-------|-----------|--------|
| 1 | "Terapi/Tindakan (P)" diisi sebagai teks, tetapi tindakan tidak dipilih dari daftar "Perawatan (Tindakan)". Akibatnya `visit_treatments` kosong, kasir kosong, dan Procedure SATUSEHAT tidak terkirim. | Saat simpan, bila P terisi pada kunjungan baru/terbuka dan `treatment_list` kosong, muncul konfirmasi **"Tindakan Belum Dipilih"**. **Tetap Simpan** melanjutkan penyimpanan, sedangkan **Pilih Tindakan** menggulir ke pemilih tindakan dan memfokuskan kotak cari. Peringatan dilewati bila tindakan terkunci karena invoice sudah dibuat. | `utils/pemeriksaanHelper.js` (`perluPeringatanTindakan`), `MedicalRecordForm.jsx`, `DiagnosisTreatment.jsx` (id jangkar), `common/ConfirmDialog.jsx` (prop opsional `onCancel`) |
| 2 | Staf baru di server baru ber-`role_id` NULL, sehingga `has_permission()` selalu false. Dokter tidak bisa membuat kunjungan dan muncul galat "violates row-level security policy". | Migrasi `20261230090000_isi_role_id_staf.sql` menambah fungsi `peran_ke_role_id()` (admin→Manager, dokter→Dentist, resepsionis→Receptionist, kasir→Cashier, sama dengan backfill legacy). Trigger `zz_users_isi_role_id` berjalan setelah trigger penjaga: saat INSERT ia mengisi `role_id` yang kosong, dan saat UPDATE ia menyinkronkan `role_id` bila `role` berubah tanpa `role_id` ikut diubah. Migrasi juga mengisi baris yang masih NULL. Penjaga `users_guard_sensitive`/`users_guard_insert` tidak diubah: admin klinik tetap tidak bisa memberi peran dokter, sedangkan jalur service role (`admin-create-user`, Console) otomatis mendapat `role_id` yang benar. **Fungsi `admin-create-user` tidak perlu dipasang ulang.** Galat RLS saat membuat kunjungan kini diterjemahkan menjadi pesan yang jelas. Tombol kunjungan baru **tidak disembunyikan**, karena dokter memang berhak membuat kunjungan; akar masalahnya `role_id`, dan aturan izin tidak diduplikasi di klien. | migrasi baru, `services/visitService.js`, `supabase/tests/smoke/migrations.smoke.mjs` |
| 3 | Sinkron SATUSEHAT hanya menampilkan "Edge Function returned a non-2xx status code". | `pesanGalatFungsi()` membaca isi `error.context` (`{ error }` / `{ message }`, atau teks biasa; halaman HTML diabaikan). Semua aksi sinkron (Organization, Location, Practitioner, Patient, Visit, outbox) kini menampilkan pesan asli, mis. "Kelengkapan profil dokter kurang atau tidak valid: NIK, Nomor STR". | `services/satusehatService.js` |
| 4 | Keluar di satu tab mencabut semua sesi pengguna (`signOut()` bercakupan global), sehingga tab atau perangkat lain gagal diam-diam di tengah simpan RM (403 `/auth/v1/user`). | (a) `signOut({ scope: 'local' })`. (b) Timer menganggur 15 menit kini memakai waktu aktivitas terakhir bersama antar-tab (`localStorage`), jadi tab yang menganggur tidak lagi mengeluarkan pengguna yang aktif di tab lain. (c) Bila akun berganti di tab lain, data sesi tab ini dibersihkan dan halaman dimuat ulang. (d) Sebelum menyimpan RM, `periksaSesiSebelumSimpan()` memeriksa bahwa sesi masih hidup dan milik akun yang membuka form. Bila tidak, simpan dihentikan sebelum ada data yang tersimpan setengah, disertai pesan jelas. Galat jaringan sementara tidak memblokir. | `contexts/AuthContext.jsx`, `utils/sesiSebelumSimpan.js`, `MedicalRecordForm.jsx` |
| 5 | `satusehat-healthcheck` mencari `Organization?identifier=<UUID>`, sehingga total selalu 0. | Diganti menjadi `GET Organization/{id}`. Respons kini berisi `fhir.status` (ok hanya bila resource Organization ber-id sama), `organisasi` (id, nama, aktif), dan `pesan` dari OperationOutcome. | `supabase/functions/satusehat-healthcheck/index.ts`, `_shared/cekOrganisasi.ts` (+ tes Deno) |
| 6 | (Selidiki) "Simpan Perubahan" di Profil Dokter dari Chrome Android tidak mengirim permintaan dan tidak memunculkan notifikasi. | Lihat catatan penyelidikan di bawah. Perbaikan defensif: `noValidate` pada form; NIK hanya menerima angka (maks. 16, `inputMode="numeric"`); galat validasi menampilkan alasannya di toast dan menggulir ke kolom yang salah; `updateProfile` tidak lagi menyalakan `loading` global; galat yang dilempar tetap memberi notifikasi dan tombol kembali aktif. | `components/profile/DoctorProfilePage.jsx`, `contexts/AuthContext.jsx` |

## Catatan penyelidikan poin 6

Tidak ada `rpc/encrypt_batch` (dikirim bila NIK terisi) dan tidak ada PATCH `users` di log.
Artinya `handleSave` tidak pernah sampai ke `updateProfile`. Ada dua kemungkinan, dan
keduanya kini ditutup:

1. **Validasi bawaan browser memblokir submit.** Kolom NIK punya `maxLength="16"`. Di Chrome
   Android dengan keyboard IME (Gboard), batas itu tidak ditegakkan selama komposisi, sehingga
   nilai bisa melebihi 16 karakter (mis. NIK diketik/ditempel dengan spasi). Chrome lalu
   menandai kolom *tooLong* dan **menolak submit tanpa memanggil `onSubmit`**. Satu-satunya
   pesan adalah gelembung validasi browser di dekat kolom NIK, yang berada jauh di atas tombol
   dan mudah terlewat di layar ponsel. Kecocokannya dengan gejala: tidak ada permintaan dan
   tidak ada notifikasi aplikasi. Perbaikan: `noValidate` dan NIK yang otomatis disaring
   menjadi angka saja.
2. **Validasi aplikasi gagal tetapi tidak terlihat.** Contohnya NIK berisi spasi, atau NIK
   tersimpan yang gagal didekripsi sehingga kolom berisi ciphertext. Toast generik muncul di
   pojok kanan bawah, sementara pesan merah ada di kolom NIK di bagian atas. Perbaikan: toast
   kini menyebut alasannya dan halaman digulir ke kolom tersebut.

Temuan tambahan: `updateProfile` menyalakan `loading` global AuthContext. `App.jsx` lalu
mengganti seluruh halaman dengan layar muat sehingga Profil Dokter ter-unmount, dan bila simpan
gagal, isian yang belum tersimpan hilang. Kini halaman memakai indikator muatnya sendiri.

Belum dibuktikan di perangkat Android nyata. Setelah rilis, uji ulang dari Chrome Android:
isi NIK dengan spasi, lalu simpan. Notifikasi sukses harus muncul, dan log harus menunjukkan
`rpc/encrypt_batch` + PATCH `users`.

## Langkah rilis

Semua perubahan ada di cabang `fix/satusehat-uji-22des` (commit lokal, belum di-push).

1. **Frontend klinik** (poin 1, 2-pesan, 3, 4, 6): ikut deploy Vercel saat cabang digabung
   ke `main` dan di-push.
2. **Migrasi database** (poin 2), di VPS 177.202.255.171:
   ```bash
   DENTIVA_VPS=dentiva@177.202.255.171 bash infra/vps/terapkan-migrasi.sh          # lihat daftar tertunda
   DENTIVA_VPS=dentiva@177.202.255.171 bash infra/vps/terapkan-migrasi.sh --uji    # transaksi + ROLLBACK
   DENTIVA_VPS=dentiva@177.202.255.171 bash infra/vps/terapkan-migrasi.sh --terapkan
   ```
   (Sejak e179429 bawaan skrip sudah VPS Hostinger; `DENTIVA_VPS` boleh dihilangkan.)
   Periksa sesudahnya:
   ```sql
   select role, count(*) filter (where role_id is null) as kosong, count(*) from public.users group by role;
   ```
3. **Edge function** (poin 5) setelah commit:
   ```bash
   DENTIVA_VPS=dentiva@177.202.255.171 bash infra/vps/deploy-functions.sh satusehat-healthcheck
   ```
   (`_shared` ikut terpasang otomatis.) Tidak ada fungsi lain yang berubah.
4. Uji cepat sesudah rilis:
   - Buat staf dokter baru dari aplikasi → login → buat kunjungan baru tanpa galat RLS.
   - Isi P tanpa memilih tindakan → muncul "Tindakan Belum Dipilih".
   - Profil dokter belum lengkap → "Sinkronkan ke SatuSehat" menampilkan daftar kolom yang kurang.
   - Panggil `satusehat-healthcheck` → `fhir.status = "ok"` dengan nama organisasi klinik.
   - Keluar di tab A sementara tab B (perangkat lain) tetap bisa menyimpan RM.
