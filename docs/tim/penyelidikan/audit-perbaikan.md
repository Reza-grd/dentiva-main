# Laporan Uji Silang (Agen D) — Audit Perbaikan LANJUTAN 7

- **Worktree**: `D:\dentiva\ag-audit-perbaikan`
- **Cabang**: `antigravity/audit-perbaikan` (basis `origin/main` @ `26e0cad`, HEAD @ `26eebc1`, 8 commit di depan `origin/main`)
- **Ringkasan Diff**: 60 berkas diubah, `+2123` / `-615` baris
- **Metode**: Inspeksi statis menyeluruh terhadap `git diff origin/main`, pembacaan berkas sumber & uji terkait, verifikasi lintas berkas dengan `git grep`, serta pencocokan rute & RPC `save_visit_payment`.

---

## Ringkasan Eksekutif Temuan

| Tingkat | Jumlah | Ringkasan |
| --- | :---: | --- |
| **Kritis** | 0 | Tidak ditemukan masalah kritis. |
| **Tinggi** | 0 | Tidak ditemukan masalah tinggi. |
| **Sedang** | 1 | `beforeSend` Sentry belum menyaring query string URL (`request.url`/`query_string`, `breadcrumbs[].data.url`), `breadcrumbs[].message`, `event.contexts`, dan teks `event.exception`/`event.message`. |
| **Rendah** | 3 | (1) Cache promise `loadDentiMood` di `DentiGuideWidget.jsx` tidak di-reset bila gagal; (2) Grafik 7 hari `ReceptionistDashboard.jsx` memakai `getAllVisitsWithPayments` (dekripsi + join penuh, batas 200 baris); (3) `AccessDenied.jsx` (`min-h-screen bg-gray-50`) di dalam `MainLayout` memicu scroll ringan / kontras latar mode gelap. |
| **Catatan** | 1 | `packages/ui/src/Button.tsx` mengganti `transition-colors` menjadi `transition-transform` saja. |

---

## 1. Privasi Sentry (`beforeSend` & Konfigurasi)

**Berkas ditinjau**:
- `apps/clinic/src/utils/sentryConfig.js`
- `apps/clinic/src/main.jsx`
- `apps/clinic/src/test/sentryConfig.test.js`
- `apps/clinic/vite.config.js`
- `apps/console/src/main.tsx` & `apps/console/src/components/ErrorBoundary.tsx`

### Yang Sudah Baik (Terverifikasi)
- `buildSentryOptions` (`apps/clinic/src/utils/sentryConfig.js:74-81`) menetapkan `sendDefaultPii: false`, `tracesSampleRate: 0.1`, `beforeSend`, dan **tidak** menyertakan `replaysSessionSampleRate`, `replaysOnErrorSampleRate`, maupun `replayIntegration`.
- `apps/clinic/src/main.jsx:26-28` hanya menginisialisasi Sentry di `import.meta.env.PROD && dsn` via `buildSentryOptions(dsn)`.
- `SENSITIVE_KEYS` (`sentryConfig.js:1-29`) mencakup 28 kunci PHI/PII medis & kredensial (`nik`, `nama_pasien`, `nama_lengkap`, `alamat`, `no_wa`, `no_rm`, `tanggal_lahir`, `diagnosa`, `keluhan`, `terapi`, `pemeriksaan`, `catatan`, `alergi`, `odontogram`, `subjective`/`objective`/`assessment`/`plan`, `ciphertext`, `token`, `password`, `secret`, `auth`).
- `beforeSend` (`sentryConfig.js:49-72`) menghapus `event.request.{headers,data,cookies}`, mensanitasi `event.extra` dan `event.breadcrumbs[].data`, serta menghapus `event.user.{ip_address,email}`.
- `apps/clinic/vite.config.js:73` tetap `sourcemap: false` (tidak disentuh).
- `apps/console/src/main.tsx:30-43` menetapkan `sendDefaultPii: false` dan menghapus `event.request.{headers,data,cookies}`.
- Hasil `git grep Sentry`: `Sentry.setUser` dan `Sentry.setContext` saat ini tidak dipanggil di kode klinik maupun console.

### Temuan Sedang — Jalur Kebocoran PII/PHI Tersisa di `beforeSend` (`apps/clinic/src/utils/sentryConfig.js:49-72`)
Meskipun jalur utama (`request.headers/data/cookies`, `extra`, `breadcrumbs[].data`) sudah dibersihkan, instrumentasi otomatis `@sentry/react` masih dapat meloloskan data pasien/PII lewat bidang berikut:
1. **`event.request.query_string` & query string pada `event.request.url`**: Tidak dihapus/dipotong.
2. **`event.breadcrumbs[].data.url` & `event.breadcrumbs[].message`**: Breadcrumb otomatis `fetch`/`xhr` menyimpan URL lengkap beserta query string Supabase REST (mis. parameter filter pencarian/No. RM) di `b.data.url` — karena `url` tidak ada di `SENSITIVE_KEYS`, nilai tersebut lolos utuh. Breadcrumb `console` dan `ui.click` juga menaruh teks bebas di `b.message` yang tidak disanitasi.
3. **`event.contexts` & `event.user` lainnya**: `event.contexts` belum melewati `sanitizePII`, dan `event.user` hanya menghapus `ip_address` dan `email` (belum menghapus `username`/`name`/`data` bila suatu saat diisi).
4. **`event.message` & `event.exception.values[*].value`**: Pesan galat yang menyertakan nilai dinamis (mis. pesan galat PostgREST/validasi yang memuat NIK/email/nomor HP) belum disaring.
5. **`beforeSendTransaction`**: `tracesSampleRate: 0.1` aktif, tetapi belum ada `beforeSendTransaction` untuk memotong query string pada span `http.client`.

**Rekomendasi**: Di `beforeSend`, potong query string (`?…`) dari `event.request.url` & hapus `event.request.query_string`, potong query string dari `b.data.url` (dan sanitasi `b.message` bila kategori `console`/`ui.*` atau batasi `beforeBreadcrumb`), sanitasi `event.contexts`, hapus `event.user.username`/`name` bila ada, dan tambahkan penyaringan pola dasar (email/NIK/nomor telepon) atau pertimbangkan `beforeBreadcrumb` + `beforeSendTransaction`.

---

## 2. `PaymentForm` Multi-Gigi & Tagihan Ganda

**Berkas ditinjau**:
- `apps/clinic/src/components/payment/PaymentForm.jsx`
- `apps/clinic/src/services/paymentService.js`
- `supabase/migrations/20261011170000_kasir_lengkapi_tagihan.sql` (definisi terbaru `save_visit_payment`)
- `apps/clinic/src/test/paymentFormMultiTooth.test.jsx`
- `apps/clinic/src/test/paymentFormClinicInfo.test.jsx`

### Verifikasi — Bersih
- **Multi-gigi aman (16 & 26)**: `findDuplicateTreatment` (`PaymentForm.jsx:27-37`) membandingkan `(treatment_id, normalizeToothNumber(tooth_number))`. Menambah tindakan yang sama untuk gigi `16` lalu gigi `26` menghasilkan 2 baris independen dengan `_rowKey` unik (`PaymentForm.jsx:48-52, 178, 262`).
- **Penolakan duplikat persis menyebut nomor gigi**: `formatDuplicateTreatmentMessage` (`PaymentForm.jsx:40-46`) mengembalikan `` `Tindakan ini sudah ditambahkan untuk gigi ${norm}` `` bila nomor gigi terisi, atau pesan instruktif bila nomor gigi kosong. Penolakan ditegakkan di 3 titik: `addTreatment` (`:257`), `updateTreatment` saat mengubah `tooth_number` (`:282-291`), dan `validateForm` sebelum simpan (`:363-370`).
- **`_rowKey` tidak bocor ke payload/RPC**: Pada `handleSavePayment` (`PaymentForm.jsx:410`), `_rowKey` dibuang dengan destructuring `selectedTreatments.map(({ _rowKey, ...rest }) => rest)` sebelum diteruskan ke `paymentService.saveVisitPayment`.
- **Tidak membuat tagihan ganda**: RPC `save_visit_payment` (`20261011170000_kasir_lengkapi_tagihan.sql:54, 101-110`) mengunci 1 baris `payments` per `visit_id` (`select * into pay from public.payments where visit_id=p_visit_id for update`) lalu `insert` atau `update` satu record pembayaran, sementara `visit_treatments` menyimpan tiap baris tindakan dengan `tooth_number = nullif(item->>'tooth_number','')::int` (`:67, :74`).
- **Perhitungan `subtotal` / `total` / `diskon` akurat**: `updateTreatment` (`PaymentForm.jsx:295-299`) menghitung `subtotal = qty * harga` secara imutabel, `calculateTotals` (`:347-354`) menjumlahkan seluruh baris `selectedTreatments` + `selectedObat` + `biaya_tambahan` - `diskon`, selaras dengan kalkulasi server di RPC (`:26-29`).

---

## 3. Nested Layout, Guard, & Deep-Link

**Berkas ditinjau**:
- `apps/clinic/src/App.jsx`
- `apps/clinic/src/components/auth/ProtectedRoute.jsx`
- `apps/clinic/src/components/layout/MainLayout.jsx`
- `apps/clinic/src/components/auth/AccessDenied.jsx`
- `apps/clinic/src/components/ai/DentiGuideWidget.jsx`
- `apps/clinic/src/components/tour/EiraTour.jsx`, `eiraTourState.js`, `tourSteps.js`
- `apps/clinic/src/test/nestedLayoutMount.test.jsx`
- `packages/ui/src/Button.tsx`

### Verifikasi — Rute & Guard Utuh
- Pencocokan otomatis seluruh `<Route path=...>` antara `origin/main` dan `HEAD`: **52 rute sebelum, 52 rute sesudah, 0 perbedaan** pada `path`, `allowedRoles`, maupun target `<Navigate>`.
- Redirect & deep-link tetap berfungsi: `/keuangan` → `/admin/laporan?tab=keuangan` (`App.jsx:173`), `/resepsionis/transaksi` → `/resepsionis/pembayaran` (`:175`), `/` dan `*` → `getDefaultRoute()` (`:428-429`).
- Guard awal sebelum `<Routes>` tetap utuh: `loading` (`:66`), `mfaDiperlukan` (`:71`), `/atur-password` (`:76`), `/langganan/status` (`:81`), `!accountStatus.has_access` (`:86`), `isPendingSignup(user)` (`:91`), dan `!userProfile` (`:95`).
- `ProtectedRoute.jsx:23` mengembalikan `children ?? <Outlet />` dan `MainLayout.jsx:42` merender `{children ?? <Outlet />}` di dalam `<Suspense>` + `<PageTransition key={location.pathname}>`, sehingga `Sidebar`, `TopBar`, `BottomNav`, `DentiGuideWidget`, `EiraTour`, dan `PilihPaketModal` tidak mengalami teardown saat berpindah rute terproteksi.
- `eiraTourState.js` memisahkan konstanta/helper ringan (`TUR_VERSI`, `TUR_EVENT`, `mulaiTur`, `sudahTur`, `akunBaru`) sehingga `TopBar`, `PilihPaketModal`, dan `DentiGuideWidget` tidak menarik bundel `EiraTour` secara statis, sementara `EiraTour.jsx:22` tetap me-re-export simbol yang sama.
- `packages/ui/src/Button.tsx` telah melepas `framer-motion`; pemeriksaan `git grep` memastikan tidak ada pemanggil `<Button>` di `apps/clinic` maupun `apps/console` yang mengirim prop `framer-motion` (`whileHover`/`whileTap`/`initial`).

### Temuan Rendah & Catatan
1. **[Rendah] `DentiGuideWidget.jsx:23-34` — Cache promise lazy-import tidak di-reset bila gagal**: `loadDentiMood` menyimpan `moodModPromise` tanpa `.catch(() => { moodModPromise = null; })`. Jika impor chunk gagal sementara (jaringan terputus sesaat), semua klik/pesan berikutnya akan terus menerima promise yang ditolak hingga tab dimuat ulang. (Catatan: pengurangan jeda ketik dengan `loadElapsed` pada baris `157-198` sudah tepat.)
2. **[Rendah] `AccessDenied.jsx:13` — Tampilan di dalam `MainLayout`**: Karena `ProtectedRoute` peran kini berada di dalam `<Outlet />` `MainLayout`, halaman `AccessDenied` dirender di dalam `<main>`. Kelas `min-h-screen bg-gray-50` pada `AccessDenied.jsx:13` masih memakai tinggi layar penuh & latar terang statis sehingga memicu scroll vertikal ringan dan kotak terang pada mode gelap.
3. **[Catatan] `packages/ui/src/Button.tsx:6`**: `transition-colors` diganti menjadi `transition-transform duration-150`, sehingga hover warna/opasitas tombol menjadi instan (tidak bertransisi). Menggunakan `transition-[transform,color,background-color,opacity]` atau `transition-all duration-150` mempertahankan kehalusan keduanya.

---

## 4. Teks Palsu / Angka Buatan / Copy & Dialog

**Berkas ditinjau**:
- `apps/clinic/src/components/dashboard/ReceptionistDashboard.jsx` & `src/test/receptionistDashboardChart.test.jsx`
- `apps/clinic/src/components/medical-record/ReferralLetterModal.jsx`
- `apps/clinic/src/pages/PricingPage.jsx`
- `apps/clinic/tests/e2e/rbac.spec.js`
- `apps/clinic/src/components/common/InputDialog.jsx` & seluruh 16 berkas pengganti 22 dialog bawaan browser
- `apps/clinic/src/config/themePalettes.js` & `apps/clinic/src/styles/theme.css`
- Berkas penyesuaian emoji & ikon `Sparkles`

### Verifikasi — Bersih
- **`ReceptionistDashboard.jsx`**: `buildReceptionistLast7DaysSeries` (`:51-70`) menghitung kunjungan nyata 7 hari terakhir (mengabaikan `status === 'cancelled'`) dan menyembunyikan kartu grafik ketika tidak ada data (`!loading && total7Hari > 0`, `:421`).
- **`ReferralLetterModal.jsx`**: Tidak ada lagi hardcode `Tg. Morawa`, `Jl. Raya Tg. Morawa`, `(061) 1234567`, atau `www.Dentiva.com` (terverifikasi juga lewat `git grep` di seluruh `apps/clinic/src` — hanya muncul di berkas uji negatif `paymentFormClinicInfo.test.jsx`).
- **`PricingPage.jsx`**: Copy ringkasan paket & keterangan pembayaran Midtrans (`:271`: Virtual Account bank dan e-wallet yang tersedia di halaman pembayaran) telah disesuaikan secara faktual.
- **`apps/clinic/tests/e2e/rbac.spec.js`**: Tidak ada lagi `expect(true).toBe(true)` atau tes kosong yang lulus semu; seluruh 4 kasus menggunakan `test.skip(...)` dengan alasan eksplisit.
- **`InputDialog.jsx` & 22 dialog bawaan browser**: `git grep -nE "(window\.)?(confirm|prompt|alert)\(" apps/clinic/src` menghasilkan **0 temuan** di kode produksi (hanya 2 string payload uji XSS di `src/test/`). Seluruh pemakaian `ConfirmDialog` dan `InputDialog` (`MedicalRecordForm`, `KeamananAkun`, `BookingRequests`, `TreatmentPlanCaseBuilder`, `MasterBahan`, `OverheadCosts`, `TreatmentBOM`, `DentalLabPage`, `PatientMediaUpload`, `DoctorSchedulePage`, `PaymentSettings`, `QueueDisplayLinks`, `SoapTemplates`, `TreatmentEducationTemplates`, `TreatmentMaster`) menggunakan prop yang cocok, termasuk `required` + `minLength={5}` untuk alasan perubahan RM (Permenkes 24/2022).
- **`themePalettes.js` & `theme.css`**: Seluruh 5 `id` palet (`royalAurora`, `navyMirage`, `obsidianPlum`, `midnightGold`, `emeraldChrome`) tidak berubah; hanya label `name` yang dibahasa-Indonesiakan. `theme.css` mengganti default aksen ke `#3F5E96` / `#141E30`.
- **Emoji & `Sparkles`**: Emoji di toast/UI yang diubah sudah dibersihkan; `git grep Sparkles apps/clinic/src` memastikan `Sparkles` hanya tersisa pada fitur AI (`AiAssistantPage`, `Sidebar` menu Asisten AI, `AiBriefCard`, `ExpensesPage` badge `ai_nota`, `RecallKeputusanForm`/`RecallPasienLama` tombol "Buat dengan AI").

### Temuan Rendah
- **[Rendah] `ReceptionistDashboard.jsx:110-115` — Kueri berat & batas 200 kunjungan untuk grafik 7 hari**: Memanggil `visitService.getAllVisitsWithPayments({ dateFrom: start7, dateTo: endToday, page: 1, limit: 200 })` akan menarik relasi `patients`, `users`, `payments` dan menjalankan `decryptVisitsList` hanya untuk menghitung `tanggal_kunjungan` + `status`, serta berpotensi memotong total jika klinik menerima >200 kunjungan dalam 7 hari. Untuk tindak lanjut, kueri ringan `select('tanggal_kunjungan, status')` tanpa dekripsi jauh lebih hemat.

---

## 5. Batas Cakupan (`git diff --stat origin/main`)

Verifikasi terhadap seluruh 60 berkas yang berubah:
- `apps/clinic/src/**` (56 berkas, termasuk 5 berkas uji unit baru/diperbarui)
- `apps/clinic/tests/e2e/rbac.spec.js` (1 berkas)
- `apps/console/src/components/ErrorBoundary.tsx`, `apps/console/src/main.tsx`, `apps/console/src/test/error-boundary.test.tsx` (3 berkas)
- `packages/ui/src/Button.tsx` (1 berkas)

Pemeriksaan jalur terlarang (`supabase/**`, `marketing/**`, `docs/tim/**`, `.claude/**`, `dentiLines.js`, `dentiFun.js`, `vite.config.js`, `sourcemap`): **0 pelanggaran**. Seluruh perubahan berada persis di dalam cakupan yang ditetapkan.

---

## Kesimpulan Uji Silang

Secara keseluruhan, gabungan perubahan Agen A, B, dan C **bersih dari cacat Kritis maupun Tinggi**, patuh terhadap batas cakupan, dan siap menuju gerbang verifikasi penuh. Satu temuan **Sedang** yang layak dipertimbangkan sebelum commit final adalah memperketat `beforeSend` di `apps/clinic/src/utils/sentryConfig.js` agar query string URL (`request.url`/`query_string`, `breadcrumbs[].data.url`), `breadcrumbs[].message`, dan `event.contexts` ikut dibersihkan sehingga tidak ada celah PII/PHI lewat breadcrumb `fetch`/`console` maupun parameter URL.
