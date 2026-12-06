# Prompt Antigravity — LANJUTAN 8: Tampilan terlalu besar ("ngezoom"), jadikan setara zoom 85% (maks. 3 agen)

> Aturan LANJUTAN-4 §2 tetap berlaku: satu kunci berat (`D:/dentiva/.kunci-berat`), tanpa junction `node_modules`, satu pemilik per berkas, dan **dilarang menyentuh `supabase/functions/**`, `supabase/migrations/**`, `main`, worktree Ketua, atau worktree sesi lain**. Frontend saja.

---

## 0. Latar
LANJUTAN-7 sudah DISETUJUI dan rilis: `main` = `4a76012`, live di app.dentiva.id. Cabang `antigravity/audit-perbaikan` tidak perlu di-push.

**Keluhan pemilik (5 Des):** "tampilannya masih terlalu ngezoom".
- Pemilik memakai laptop 1920×1080 dengan **skala Windows 150%** dan zoom Chrome 100%, sehingga viewport CSS ±**1280×720**.
- Di dashboard Manajer Klinik, hanya ±4 menu sidebar dan 2 kartu yang muat di layar.

Temuan Ketua:
1. **Bug sidebar** di `apps/clinic/src/components/common/Sidebar.jsx:124`: `<nav className="… space-y-4">` memberi jarak 1rem di antara **setiap item menu**, bukan hanya antar-grup. Akibatnya tiap item ±49px, padahal seharusnya ±36px. Judul grup sudah punya `mt-4` sendiri.
2. Kerangka memakai ukuran px tetap, sehingga tidak ikut skala `html { font-size: 14px }` di `styles/index.css:78`. Contohnya:
   - `w-[232px]` (Sidebar);
   - `h-[56px]` (Sidebar & TopBar);
   - `text-[14px]` pada label menu.
3. Kartu dashboard memakai ruang vertikal besar:
   - `AiBriefCard.jsx` ("Catatan hari ini") memakai maskot besar dan padding lega;
   - kartu paket dan kartu "Siapkan klinik Anda" juga besar;
   - judul "Selamat Sore" ber-serif besar.

## 0b. Keputusan pemilik (5 Des): skala setara zoom Chrome 85%
Pemilik mencoba zoom Chrome. Hasil 90% masih terlalu besar, sedangkan **85% sudah pas**. Jadi tampilan bawaan (zoom 100%) di layar laptop harus **setara zoom 85%** dari tampilan sekarang:
- **`html { font-size }` 14px → 12px** (14 × 0,857) pada viewport **≤ 1440px CSS lebar atau ≤ 820px tinggi**. Di layar ≥ 1600px tetap 14px.
- Supaya seluruh UI ikut mengecil seragam, **ukuran px tetap harus diubah ke rem** dengan rumus `N/14 rem`, sehingga di layar besar hasilnya identik dengan sekarang. Hitungan Ketua di `apps/clinic/src`:
  - 170 `text-[Npx]`, misalnya `text-[14px]` → `text-[1rem]` dan `text-[13px]` → `text-[0.929rem]`;
  - 49 `w-/h-/min-/max-[Npx]`;
  - 33 `fontSize` inline.

  Ikon lucide (`size={20}`) boleh tetap px, atau diperkecil ±15% di kerangka.
- **Tetap dilarang memakai CSS `zoom`/`transform: scale` di root.** Hasil akhirnya harus terlihat seperti zoom 85%, tetapi dicapai lewat rem.
- Teks isi pada 1280×720 menjadi ±12px. Itu disetujui pemilik, tetapi teks terkecil (keterangan/badge) **minimal 10,5px**.

## 1. Target
Di viewport **1280×720**:
- semua menu sidebar Manajer Klinik (Utama, Klinik, Keuangan, Lainnya) muat **tanpa scroll**, atau paling banyak 1–2 item tersembunyi;
- dashboard menampilkan kartu paket, Catatan hari ini, **dan** awal checklist "Siapkan klinik" di layar pertama.

Hasilnya di 1280×720 harus mendekati tangkapan layar zoom Chrome 85% dari versi sekarang (C mengambil pembanding ini). Target klik minimal 28px.

Layar **≥1600px CSS** (skala 100%) tidak boleh menjadi terlalu kecil. Bandingkan sebelum dan sesudah.

## 2. Pembagian kerja
**Agen A · Kerangka (Sidebar, TopBar, MainLayout, `styles/index.css`)**
- Hapus `space-y-4` pada `<nav>`.
- Item menu: `py-1.5`, ikon 18, label `text-sm`.
- Ganti ukuran px tetap di kerangka dengan rem agar mengikuti skala root:
  - lebar sidebar ±216–224px pada 1280px;
  - tinggi header ±52px.
- Tambahkan aturan kepadatan untuk layar pendek, misalnya `@media (max-height: 800px)`: kurangi padding konten utama dan jarak antar-kartu.
  - Root font-size mengikuti §0b (12px di layar laptop).
  - **Jangan** memakai CSS `zoom` atau `transform: scale` (merusak posisi popup, tur Eira, dan klik di Tauri).

**Agen B · Dashboard & kartu**
- Berkas: `AiBriefCard.jsx`, kartu paket (`KartuLangganan`/sejenisnya), checklist "Siapkan klinik", dan judul sapaan di `AdminDashboard.jsx`. Periksa juga `DoctorDashboard.jsx` dan `ReceptionistDashboard.jsx`.
- Perkecil maskot di kartu (±64–72px pada layar pendek) dan padding kartu.
- Judul sapaan maksimal ±24px pada layar pendek.
- Tanpa mengubah isi, data, atau perilaku.

**Agen C · Penguji visual (tidak mengubah kode produk)**
- Ambil tangkapan layar **sebelum dan sesudah** pada 1280×720 dan 1920×1080, untuk:
  - dashboard admin, dokter, dan resepsionis;
  - daftar pasien;
  - form Rekam Medis;
  - kasir (PaymentForm);
  - Laporan;
  - sidebar terbuka di mobile 375px.

  Pakai data fixture/mock, **bukan** login produksi.
- Laporkan bila ada yang terpotong, tumpang-tindih, menu tersembunyi, atau tur Eira salah posisi.
- Tulis hasil ke `docs/tim/penyelidikan/kepadatan-tampilan.md`, dengan gambar di subfolder yang sama.

## 3. Cabang & gerbang
- Cabang `antigravity/kepadatan-tampilan` dari `origin/main` (`4a76012`), dengan sub-cabang `-A`/`-B`. A menggabungkan.
- Vitest clinic lulus semua (env placeholder seperti biasa). Perbarui tes yang memeriksa kelas lama bila ada.
- `vite build` clinic lolos.
- `git diff --name-only origin/main...` hanya `apps/clinic/**`, `packages/ui/**` (bila perlu), dan `docs/tim/penyelidikan/**`.

Pembagian tambahan: **A** mengonversi px→rem di kerangka, `components/common/**`, dan `components/layout/**`. **B** mengonversinya di `components/dashboard/**` serta halaman lain. Satu pemilik per berkas; bila ada berkas bersama, A yang mengerjakan.

Laporan **"Kepadatan tampilan siap ditinjau"**:
- SHA;
- tabel tes;
- jumlah menu sidebar yang terlihat tanpa scroll pada 1280×720, sebelum dan sesudah;
- tautan tangkapan layar sebelum/sesudah, serta pembanding "versi lama di zoom Chrome 85%" vs "versi baru di zoom 100%";
- sisa jumlah `text-[Npx]` (target 0 di luar pengecualian yang dijelaskan);
- temuan C.
