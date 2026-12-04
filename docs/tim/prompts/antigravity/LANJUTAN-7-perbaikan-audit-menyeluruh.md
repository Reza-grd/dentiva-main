# Prompt Antigravity — LANJUTAN 7: Perbaikan hasil audit menyeluruh (4 agen)

> Salin seluruh blok di bawah ke Antigravity. Aturan LANJUTAN-4 §2 tetap berlaku: satu kunci berat (`D:/dentiva/.kunci-berat`), tanpa junction `node_modules`, satu pemilik per berkas, dan **dilarang menyentuh `supabase/functions/**`, `main`, worktree Ketua, atau worktree sesi lain**.

---

## 0. Validasi Ketua atas laporan `audit_dentiva_menyeluruh.md`

Audit dijalankan pada cabang lama `feat/satusehat-org-id` (`686d253`), yang tertinggal **101 commit** dari `main`. Ketua sudah memeriksa ulang setiap temuan terhadap `origin/main` @ `26e0cad`. **Kerjakan hanya daftar §2.** Jangan mengerjakan ulang temuan yang sudah usang.

**Sudah beres di `main` (JANGAN dikerjakan):**
- `satusehat_outbox` sudah memakai `SATUSEHAT_OUTBOX_SAFE_COLUMNS`, bukan `select('*')`.
- Log NIK `patient.ts` sudah lewat `jalurAman()`.
- Draft RM sudah dibersihkan saat keluar (`bersihkanDataSesi`, ada tesnya).
- Rute BottomNav sudah benar (ada tes `bottomNavRoutes`).
- "Segera Hadir" di SettingsPage sudah hilang.
- Grafik 7 hari DoctorDashboard sudah memakai data nyata.
- Alamat struk PaymentForm tidak lagi di-hardcode.
- Modul Fase 3 audit (consent, rencana perawatan, lab, penggajian) sudah rilis sebagai K2–K5/B2–B5.
- Baseline migration tidak diperlukan: rantai migrasi diuji oleh smoke test (249 lulus) dan diterapkan di VPS.

**Bukan untuk Antigravity:**
- Keamanan edge function (`admin-create-user`, `admin-atur-password-staf`, `midtrans-create-transaction`, `waBridge`) dikerjakan Ketua.
- Hal-hal berikut adalah keputusan pemilik dan **DILARANG** dikerjakan:
  - `git filter-repo` atau penulisan ulang riwayat;
  - menghapus worktree atau branch remote;
  - memindahkan `docs/tim/`;
  - mengubah trailer commit;
  - menghapus `marketing/` atau `apps/clinic/dist-video/`;
  - refaktor besar (feature-sliced, TypeScript penuh, rename `.glass-panel` di 292 tempat).
- `.claude/launch.json` dan sampah di root (`eval-putaran*.json`, `scratch/`, `*-derau.txt`) adalah urusan Ketua. Berkas-berkas itu sudah di-ignore atau tidak ter-track.
- `sourcemap` tetap `false`. Opsi `hidden` baru berguna bila ada unggahan sourcemap ke Sentry, dan itu belum diputuskan.

## 1. Cabang
- Buat `antigravity/audit-perbaikan` dari `origin/main` (`26e0cad`).
- Tiap agen bekerja di sub-cabangnya sendiri (`…-A`, `-B`, `-C`).
- Koordinator (A) menggabungkan semuanya ke `antigravity/audit-perbaikan`.

## 2. Pembagian kerja

### Agen A · Koordinator + keamanan & bug klinis
1. **Sentry `apps/clinic/src/main.jsx`:**
   - Hapus `replaysSessionSampleRate` dan `replaysOnErrorSampleRate`, dan jangan menambah `replayIntegration`.
   - Set `sendDefaultPii: false` dan turunkan `tracesSampleRate` ke `0.1`.
   - Di `beforeSend`, hapus `event.request.headers`, `event.request.data`, dan `event.request.cookies` (pola `apps/console/src/main.tsx`).
   - Perluas `SENSITIVE_KEYS` dengan `terapi`, `pemeriksaan`, `catatan`, `alergi`, `no_rm`, `tanggal_lahir`, `odontogram`, `subjective`, `objective`, `assessment`, `plan`, `email`, `telepon`.
   - Tes Vitest: `sanitizePII` menyamarkan kunci-kunci tersebut, dan konfigurasi tidak memuat opsi replay. Ekspor fungsinya bila perlu.
2. **Tindakan sama pada gigi berbeda di `PaymentForm.jsx` (`addTreatment`, ±baris 222):**
   - Tindakan yang sama boleh ditambahkan lagi sebagai baris baru dengan nomor gigi berbeda.
   - Tolak hanya bila ada duplikat persis `treatment_id` + `tooth_number` yang sama, dan pesannya harus menyebut nomor giginya.
   - **Periksa dulu** jalur simpan (service/RPC pembayaran dan tabel `visit_treatments`) bahwa tidak ada penggabungan atau unique pada `(visit_id, treatment_id)`. Bila ada, laporkan ke Ketua sebelum mengubah apa pun.
   - Tes: 2 baris Penambalan Komposit gigi 16 & 26 tersimpan sebagai 2 baris dan totalnya benar.
3. **Grafik ReceptionistDashboard (±baris 116):**
   - `weekData` saat ini palsu: Sen–Sab bernilai 0. Ganti dengan data 7 hari nyata, memakai pola `buildLast7DaysSeries` di DoctorDashboard.
   - Bila data tidak tersedia, sembunyikan grafiknya. Jangan menampilkan angka buatan.
   - Ada tes.
4. **`ReferralLetterModal.jsx`:** `place: 'Tg. Morawa'` dan alamat `Jl. Raya Tg. Morawa No. 123` masih di-hardcode. Ambil dari data klinik seperti PaymentForm, dan perluas tes `paymentFormClinicInfo` atau buat tes serupa.
5. **`PricingPage.jsx:271`:** klaim metode bayar tidak akurat.
   - Midtrans produksi saat ini menampilkan VA Mandiri/BNI/BRI/Permata/CIMB dan GoPay. QRIS, BCA, dan Kartu Kredit belum tentu aktif.
   - Ganti dengan: "Pembayaran lewat Midtrans: Virtual Account bank dan e-wallet yang tersedia di halaman pembayaran." Jangan menyebut kanal yang tidak dipastikan aktif.
6. **`apps/clinic/tests/e2e/rbac.spec.js`** masih berisi `expect(true).toBe(true)`. Pilih salah satu:
   - ganti dengan pengujian nyata yang bisa jalan; atau
   - tandai `test.skip` dengan alasan jujur di judulnya.

   Tes palsu yang "lulus" tidak boleh ada.
7. Gabungkan B dan C, jalankan gerbang penuh (§3), lalu kirim laporan.

### Agen B · Performa shell
1. **Teardown penuh di setiap pindah halaman:**
   - Penyebabnya `App.jsx:160` `<Routes location={location} key={location.pathname}>` dan `ProtectedRoute` yang membungkus `<MainLayout>` per rute.
   - Ubah menjadi nested layout route: satu `<MainLayout>` dengan `<Outlet />`, sehingga Sidebar, TopBar, NotifikasiLonceng, AnnouncementBanner, dan widget Eira tidak di-mount ulang.
   - Animasi transisi dipindah ke dalam Outlet.
   - Semua guard peran/izin, redirect, `?tab=` deep-link, dan tur harus tetap bekerja.
   - Tes: komponen layout ter-mount sekali saat berpindah dua rute.
2. **Aset maskot ikut terbundel sejak login:**
   - Berkasnya `dentiEmpatiData`, `dentiMood`, `dentiGuide`, `dentiSvg`, `dentiFun`, `tourSteps`, dan `denti.css`, yang diimpor statis lewat `MainLayout`.
   - Muat secara lazy (`React.lazy`/`import()` saat widget dibuka).
   - Laporkan ukuran chunk awal sebelum dan sesudah, dari keluaran `vite build`.
3. **`packages/ui/src/Button.tsx`:** ganti hover `framer-motion` dengan CSS (`transition`/`hover:scale`). Pastikan `apps/console` lolos typecheck dan build, dan laporkan ukuran bundel console sebelum dan sesudah.

### Agen C · Rapikan UI & copy
1. **Dialog bawaan browser** (`window.prompt`/`confirm`/`alert`, ±22 tempat di `apps/clinic/src`): ganti dengan `components/common/ConfirmDialog.jsx`, atau modal input bila butuh teks. Mulai dari `MedicalRecordForm.jsx`, yang bermasalah di Tauri.
2. **`apps/console`:** tambahkan `ErrorBoundary` di root, dengan pesan ramah dan tombol muat ulang, plus tesnya.
3. **Ikon `Sparkles`:** gunakan hanya pada tombol yang benar-benar memanggil AI/Eira. Di PricingPage, DesktopUpdater, KartuLangganan, PengingatLangganan, PilihPaketModal, BillingSettings, DoctorProfilePage, dan SopRecallSettings, ganti dengan ikon fungsional.
4. **Emoji di elemen inti UI:**
   - `🔔` di NotifikasiLonceng, serta `⚠️` di SettingsPage dan PatientDetail, diganti ikon Lucide.
   - **Jangan** mengubah kalimat persona Eira (`dentiLines`/`dentiFun`). Itu keputusan merek pemilik.
5. **Warna ungu/indigo:**
   - Ganti fallback `--color-accent` di `theme.css` yang masih violet/indigo ke navy merek (`#3F5E96`).
   - Ganti kelas `purple-*`/`indigo-*` hardcoded (±28) dengan token tema.
   - **Jangan** mengubah palet yang dipilih pengguna.
6. **Nama palet `themePalettes.js`:**
   - Ubah **hanya `name`** (yang tampil) menjadi nama sederhana yang jujur sesuai warnanya.
   - **`id` jangan diubah**, karena tersimpan di pengaturan pengguna.
7. **Copy di `PricingPage.jsx:119-125`:**
   - "Dentiva SaaS Subscription" → "Paket Langganan".
   - Kalimat "AI Copilot … komprehensif" → manfaat konkret: "Rekam medis, kasir, stok, laporan keuangan, dan pengingat WhatsApp dalam satu aplikasi."
   - Baris 271 milik A; koordinasikan lewat A.
8. **Komentar kode** hanya di berkas yang kamu sentuh:
   - Hapus komentar "FIX Bug #… / dulu begini" dan emoji di logger.
   - Hapus `console.log` produksi (`visitService.js:302`).

   Jangan melakukan sapuan massal ke seluruh repo.

### Agen D · Penguji silang
Tinjau diff A, B, dan C, lalu tulis temuan hanya ke `docs/tim/penyelidikan/audit-perbaikan.md`. Fokus:
- tidak ada data pasien yang lolos `beforeSend`;
- PaymentForm multi-gigi tidak membuat tagihan ganda;
- semua rute, guard, dan deep-link tetap jalan setelah nested layout;
- tidak ada teks palsu atau angka buatan yang tersisa;
- tidak ada berkas di luar cakupan yang ikut berubah.

## 3. Gerbang sebelum lapor (A)
- Vitest clinic lulus semua (env `VITE_SUPABASE_URL=https://ci-placeholder.supabase.co VITE_SUPABASE_ANON_KEY=ci-placeholder-anon-key`).
- `vite build` untuk clinic dan console lolos.
- Typecheck `packages/ui` dan `apps/console` 0 error.
- `npm run db:smoke` lulus, bila ada migrasi baru (seharusnya tidak ada).
- `git diff --stat origin/main...` **tidak menyentuh** `supabase/functions/**`, `marketing/`, `docs/tim/` (kecuali `penyelidikan/`), atau `.claude/`.

Format laporan **"Perbaikan audit siap ditinjau"**:
- SHA per sub-cabang;
- tabel tes;
- ukuran bundel sebelum/sesudah (B);
- daftar dialog yang diganti (C);
- temuan D.
