# Penyelidikan & Verifikasi Visual: Kepadatan Tampilan Dentiva (L8 + L9)

- **Cabang:** `antigravity/kepadatan-tampilan` (baseline SEBELUM: `origin/main` @ `4a76012`)
- **Lingkungan Uji:** Build desktop terisolasi (`vite build --mode desktop --outDir dist-e2e`) + fixture sintetis `apps/clinic/tests/e2e/fixtures/syntheticClinic.js` (tanpa koneksi ke server produksi).
- **Cakupan Akhir (L8 + L9):**
  - Kepadatan tampilan adaptif (root `12px` pada rentang laptop/tablet `@media (min-width: 768px) and (max-width: 1440px), (min-width: 768px) and (max-height: 820px)`; tetap `14px` pada monitor lebar `1920×1080` maupun ponsel `< 768px`).
  - Penataan ulang menu sidebar L9 (Admin `12` item dalam 5 grup, Dokter `10` item dalam 3 grup, Resepsionis `11` item dalam 5 grup) dengan jarak grup `mt-4 first:mt-0`.

---

## 1. Perbandingan Metrik DOM: SEBELUM vs SESUDAH (L8 + L9)

### A. Viewport Laptop `1280×720` (`/admin`)

| Metrik | SEBELUM (`1280×720`, 100%) | SEBELUM (Emulasi Chrome Zoom 85%*) | SESUDAH L8+L9 (`1280×720`, 100%) | Delta (SESUDAH vs SEBELUM 100%) |
| --- | ---: | ---: | ---: | --- |
| Root `font-size` (`html`) | `14px` | `14px` (efektif `11.9px`) | `12px` | `-2px` (`-14.3%`) |
| `body` `line-height` | `21px` | `21px` (efektif `17.9px`) | `18px` | `-3px` |
| Lebar Sidebar (`aside`) | `232px` | `232px` (efektif `197px`) | `216px` | `-16px` (+`16px` area konten) |
| Tinggi TopBar (`header`) | `57px` | `57px` (efektif `48.5px`) | `51px` | `-6px` |
| Lebar Main Content | `1048px` | `1274px` (CSS) | `1064px` | `+16px` |
| Tinggi Scroll Konten (`main.scrollHeight`) | `1331px` | — | `1080px` | `-251px` (`-18.9%`) |
| **Total item menu sidebar Admin** | `15` | `15` | **`12`** (L9) | `-3` item (lebih ringkas) |
| **Menu sidebar terlihat penuh tanpa scroll** | **`11 / 15`** | **`13 / 15`** | **`12 / 12` (100%)** | Scroll sidebar hilang total |
| Menu sidebar tersembunyi/terpotong | `4` (`Kelola Pengguna`..`Pengaturan`) | `2` (`Audit Log`, `Pengaturan`) | **`0`** | Item terakhir di `y = 524.5px` (sisa `195.5px`) |
| `aside nav` height vs `scrollHeight` | `664px` vs `869px` (scroll) | `791px` vs `869px` (scroll) | `670px` vs `670px` (tanpa scroll) | `-199px` overflow |
| Tinggi rata-rata item menu sidebar | `35px` | `35px` (efektif `29.8px`) | `29px` | `-6px` (tetap `>= 28px`) |
| Kartu Paket (`Paket Enterprise`) | `y: 150–231.5px` (`81.5px`, penuh) | Penuh | `y: 122.8–180.3px` (`57.5px`, penuh) | `-24px` tinggi |
| Kartu "Catatan hari ini" (`AiBriefCard`) | `y: 252.5–669.1px` (`416.6px`, penuh) | Penuh | `y: 192.3–491.3px` (`299px`, penuh) | `-117.6px` tinggi |
| Baris KPI 4 kartu (`Total Pasien`..`Pendapatan`) | `y: 690.1–767.1px` (**terpotong**) | Penuh | `y: 503.3–571.9px` (**penuh**) | Naik `+186.8px` ke above-the-fold |
| Horizontal overflow | `false` | `false` | `false` | Aman |

*\*Emulasi Chrome zoom 85% pada jendela `1280×720` dilakukan dengan viewport CSS `1506×847` (`1280/0.85 × 720/0.85`) dan `deviceScaleFactor: 0.85`.*

### B. Ringkasan Sidebar 3 Peran pada `1280×720` (SESUDAH L8+L9)

| Peran | Grup Menu | Total Item | Terlihat Penuh Tanpa Scroll | Item Terakhir (`bottom`) | Sisa Ruang di Bawah (`720 - bottom`) | `needsScroll` | Tinggi Rata-rata Item |
| --- | --- | ---: | ---: | --- | ---: | --- | ---: |
| **Admin (Manajer Klinik)** | 5 (`Utama`, `Klinik`, `Keuangan`, `Mutu`, `Sistem`) | `12` | **`12 / 12`** | `Pengaturan` (`524.5px`) | `195.5px` | `false` | `29px` |
| **Dokter** | 3 (`Utama`, `Pasien`, `Akun`) | `10` | **`10 / 10`** | `Profil Dokter` (`422.5px`) | `297.5px` | `false` | `29px` |
| **Resepsionis** | 5 (`Utama`, `Pasien`, `Layanan`, `Kasir`, `Akun`) | `11` | **`11 / 11`** | `Fee & Slip Gaji` (`494.0px`) | `226.0px` | `false` | `29px` |

### C. Viewport Monitor Lebar `1920×1080` & Mobile `375×812` (SESUDAH L8+L9)

| Metrik | Monitor Lebar `1920×1080` (`/admin`) | Mobile `375×812` (`/admin`) |
| --- | ---: | ---: |
| Root `font-size` (`html`) | **`14px`** (normal) | **`14px`** (kembali normal `< 768px`) |
| `body` `font-size` / `line-height` | `14px` / `21px` | `14px` / `21px` |
| Tinggi TopBar (`header`) | `57px` | `57px` |
| Lebar Sidebar (`aside`) | `232px` | Drawer overlay (`232px` saat dibuka) |
| Menu sidebar Admin terlihat penuh | **`12 / 12`** (tanpa scroll) | **`12 / 12`** (tanpa scroll, berakhir di `556.3px`) |
| Tinggi rata-rata item menu | `30.5px` | `30.5px` |
| Horizontal overflow | `false` | `false` |

---

## 2. Perbandingan Khusus: Versi Lama (Chrome Zoom 85%) vs Versi Baru (Zoom 100%)

| Aspek | Versi Lama @ Zoom Chrome 85% | Versi Baru L8+L9 @ Zoom 100% |
| --- | --- | --- |
| Gambar | [sebelum/admin-1280x720-chrome-zoom-85.png](kepadatan-tampilan/sebelum/admin-1280x720-chrome-zoom-85.png) | [sesudah/admin-1280x720.png](kepadatan-tampilan/sesudah/admin-1280x720.png) |
| Menu sidebar terlihat di `1280×720` | `13 / 15` (masih scroll; `Audit Log` & `Pengaturan` terpotong) | **`12 / 12`** (`Pengaturan` selesai di `y = 524.5px`, tanpa scroll, sisa ruang `195.5px`) |
| Keterlihatan KPI & Grafik di `/admin` | 4 kartu KPI terlihat penuh + judul 2 grafik | 4 kartu KPI terlihat penuh + judul & awal badan 2 grafik |
| Ketajaman render font & garis | Skala fraksional `0.85×` (sub-pixel) | Skala native `100%` (tajam di grid piksel) |

---

## 3. Galeri Tautan Tangkapan Layar (SEBELUM vs SESUDAH)

### Viewport `1280×720` (100%)

| Halaman | Rute & Peran | SEBELUM (`4a76012`) | SESUDAH L8+L9 (`antigravity/kepadatan-tampilan`) |
| --- | --- | --- | --- |
| Dashboard Admin | `/admin` (`admin`) | [sebelum/admin-1280x720.png](kepadatan-tampilan/sebelum/admin-1280x720.png) | [sesudah/admin-1280x720.png](kepadatan-tampilan/sesudah/admin-1280x720.png) |
| Dashboard Admin (Zoom 85%) | `/admin` (`admin`, 85%) | [sebelum/admin-1280x720-chrome-zoom-85.png](kepadatan-tampilan/sebelum/admin-1280x720-chrome-zoom-85.png) | — *(dibandingkan dengan `sesudah/admin-1280x720.png` 100%)* |
| Dashboard Dokter | `/dokter` (`dokter`) | [sebelum/dokter-1280x720.png](kepadatan-tampilan/sebelum/dokter-1280x720.png) | [sesudah/dokter-1280x720.png](kepadatan-tampilan/sesudah/dokter-1280x720.png) |
| Dashboard Resepsionis | `/resepsionis` (`resepsionis`) | [sebelum/resepsionis-1280x720.png](kepadatan-tampilan/sebelum/resepsionis-1280x720.png) | [sesudah/resepsionis-1280x720.png](kepadatan-tampilan/sesudah/resepsionis-1280x720.png) |
| Daftar Pasien | `/pasien` (`resepsionis`) | [sebelum/pasien-1280x720.png](kepadatan-tampilan/sebelum/pasien-1280x720.png) | [sesudah/pasien-1280x720.png](kepadatan-tampilan/sesudah/pasien-1280x720.png) |
| Rekam Medis* | `/dokter/rekam-medis` (`dokter`) | [sebelum/rekam-medis-1280x720.png](kepadatan-tampilan/sebelum/rekam-medis-1280x720.png) | [sesudah/rekam-medis-1280x720.png](kepadatan-tampilan/sesudah/rekam-medis-1280x720.png) |
| Kasir (`PaymentForm`) | `/resepsionis/pembayaran/33333333-3333-4333-8333-333333333302` (`resepsionis`) | [sebelum/kasir-1280x720.png](kepadatan-tampilan/sebelum/kasir-1280x720.png) | [sesudah/kasir-1280x720.png](kepadatan-tampilan/sesudah/kasir-1280x720.png) |
| Laporan | `/admin/laporan` (`admin`) | [sebelum/laporan-1280x720.png](kepadatan-tampilan/sebelum/laporan-1280x720.png) | [sesudah/laporan-1280x720.png](kepadatan-tampilan/sesudah/laporan-1280x720.png) |

*\*Catatan rute RM: rute form `/rekam-medis/:patientId` maupun `/rekam-medis/simulasi` memicu `ErrorBoundary` pada build desktop terisolasi sejak baseline `4a76012` (di luar cakupan kepadatan tampilan), sehingga perbandingan dilakukan pada rute Rekam Medis yang valid di fixture (`/dokter/rekam-medis`).*

### Viewport `1920×1080` (100%)

| Halaman | SEBELUM (`4a76012`) | SESUDAH L8+L9 (`antigravity/kepadatan-tampilan`) |
| --- | --- | --- |
| Dashboard Admin | [sebelum/admin-1920x1080.png](kepadatan-tampilan/sebelum/admin-1920x1080.png) | [sesudah/admin-1920x1080.png](kepadatan-tampilan/sesudah/admin-1920x1080.png) |
| Dashboard Dokter | [sebelum/dokter-1920x1080.png](kepadatan-tampilan/sebelum/dokter-1920x1080.png) | [sesudah/dokter-1920x1080.png](kepadatan-tampilan/sesudah/dokter-1920x1080.png) |
| Dashboard Resepsionis | [sebelum/resepsionis-1920x1080.png](kepadatan-tampilan/sebelum/resepsionis-1920x1080.png) | [sesudah/resepsionis-1920x1080.png](kepadatan-tampilan/sesudah/resepsionis-1920x1080.png) |
| Daftar Pasien | [sebelum/pasien-1920x1080.png](kepadatan-tampilan/sebelum/pasien-1920x1080.png) | [sesudah/pasien-1920x1080.png](kepadatan-tampilan/sesudah/pasien-1920x1080.png) |
| Rekam Medis | [sebelum/rekam-medis-1920x1080.png](kepadatan-tampilan/sebelum/rekam-medis-1920x1080.png) | [sesudah/rekam-medis-1920x1080.png](kepadatan-tampilan/sesudah/rekam-medis-1920x1080.png) |
| Kasir (`PaymentForm`) | [sebelum/kasir-1920x1080.png](kepadatan-tampilan/sebelum/kasir-1920x1080.png) | [sesudah/kasir-1920x1080.png](kepadatan-tampilan/sesudah/kasir-1920x1080.png) |
| Laporan | [sebelum/laporan-1920x1080.png](kepadatan-tampilan/sebelum/laporan-1920x1080.png) | [sesudah/laporan-1920x1080.png](kepadatan-tampilan/sesudah/laporan-1920x1080.png) |

### Mobile `375×812` (Root `14px`)

| Halaman | SEBELUM (`4a76012`) | SESUDAH L8+L9 (`antigravity/kepadatan-tampilan`) |
| --- | --- | --- |
| Halaman Isi Admin Mobile (`375×812`) | — | [sesudah/mobile-admin-375x812.png](kepadatan-tampilan/sesudah/mobile-admin-375x812.png) |
| Sidebar Mobile Admin Terbuka (`375×812`) | [sebelum/mobile-sidebar-375x812.png](kepadatan-tampilan/sebelum/mobile-sidebar-375x812.png) | [sesudah/mobile-sidebar-375x812.png](kepadatan-tampilan/sesudah/mobile-sidebar-375x812.png) |

---

## 4. Temuan Inspeksi Visual Agen C (Final L8+L9)

1. **Kelengkapan Menu Sidebar 3 Peran (`1280×720`) — LULUS:**
   - **Admin:** `12/12` item terlihat penuh tanpa scroll (`Pengaturan` berakhir di `524.5px`, sisa ruang `195.5px` untuk kartu pengingat langganan).
   - **Dokter:** `10/10` item terlihat penuh tanpa scroll (`Profil Dokter` berakhir di `422.5px`, sisa ruang `297.5px`).
   - **Resepsionis:** `11/11` item terlihat penuh tanpa scroll (`Fee & Slip Gaji` berakhir di `494px`, sisa ruang `226px`).
   - Label grup (`mt-4 first:mt-0`) memisahkan tiap kategori dengan jelas dan tidak tumpang-tindih.
2. **Mobile `375×812` (`rootFontSize: 14px`) — LULUS:**
   - Media query `@media (min-width: 768px) ...` bekerja akurat: ponsel `< 768px` kembali ke `14px` penuh (`bodyLineHeight: 21px`, TopBar `57px`, tanpa overflow horizontal).
   - Halaman isi `/admin` mobile (`mobile-admin-375x812.png`) menampilkan kartu Paket, Catatan hari ini, 3 kartu KPI, dan BottomNav secara proporsional.
   - Drawer sidebar mobile (`mobile-sidebar-375x812.png`) menampilkan seluruh `12/12` item menu Admin tanpa perlu scroll (`Pengaturan` berakhir di `556.3px`, tinggi item `30.5px`).
3. **Keterlihatan Above-the-Fold (`1280×720`) & Monitor Lebar (`1920×1080`) — LULUS:**
   - `/admin` `1280×720`: Paket Enterprise + Catatan hari ini + 4 kartu KPI terlihat penuh, plus awal 2 grafik utama.
   - `/resepsionis` `1280×720`: Kedua baris `Antrean Langsung` + tombol aksi (`Bayar`, `Mulai Perawatan`, `Detail`) terlihat penuh di layar pertama.
   - `1920×1080`: Tetap `14px`, sidebar `232px`, TopBar `57px` — lega dan nyaman dibaca.
4. **Catatan Minor Non-Blokir (Audit DOM):**
   - **Teks `< 10.5px`:** 0 pada teks UI; hanya 15 label sumbu SVG Recharts (`<tspan>` tetap `10px`, bawaan konfigurasi grafik sejak baseline).
   - **Target klik `< 28px`:** Semua item menu sidebar (`29px` di `1280×720`, `30.5px` di `1920×1080` & `375×812`), tombol aksi, dan navigasi `>= 29px`. Hanya 3 tombol ikon pengalih tema di pill TopBar berukuran `24×24px` pada `1280×720` (`25.5×25.5px` pada `1920×1080`, bawaan `p-1.5` + ikon `15px` sejak baseline).
   - **Widget Eira (`DentiGuideWidget`):** Stabil di pojok kanan bawah baik di desktop maupun mobile tanpa menutupi navigasi utama.
