# Penyelidikan & Verifikasi Visual: Kepadatan Tampilan Dentiva

- **Cabang:** `antigravity/kepadatan-tampilan` (baseline SEBELUM: `origin/main` @ `4a76012`)
- **Lingkungan Uji:** Build desktop terisolasi (`vite build --mode desktop --outDir dist-e2e`) + fixture sintetis `apps/clinic/tests/e2e/fixtures/syntheticClinic.js` (tanpa koneksi ke server produksi).
- **Tujuan:** Menjadikan tampilan aplikasi di laptop standar `1280×720` (zoom 100%) terasa proporsional dan padat setara atau lebih baik dari versi lama yang di-zoom Chrome 85%, seluruh 15 menu sidebar Manajer Klinik terlihat tanpa scroll, serta mempertahankan skala nyaman (`14px`) pada monitor lebar `1920×1080`.

---

## 1. Perbandingan Metrik DOM: SEBELUM vs SESUDAH

### A. Viewport Laptop `1280×720` (`/admin`)

| Metrik | SEBELUM (`1280×720`, 100%) | SEBELUM (Emulasi Chrome Zoom 85%*) | SESUDAH (`1280×720`, 100%) | Delta (SESUDAH vs SEBELUM 100%) |
| --- | ---: | ---: | ---: | --- |
| Root `font-size` (`html`) | `14px` | `14px` (efektif `11.9px`) | `12px` | `-2px` (`-14.3%`) |
| `body` `line-height` | `21px` | `21px` (efektif `17.9px`) | `18px` | `-3px` |
| Lebar Sidebar (`aside`) | `232px` | `232px` (efektif `197px`) | `216px` | `-16px` (+`16px` area konten) |
| Tinggi TopBar (`header`) | `57px` | `57px` (efektif `48.5px`) | `51px` | `-6px` |
| Lebar Main Content | `1048px` | `1274px` (CSS) | `1064px` | `+16px` |
| Tinggi Scroll Konten (`main.scrollHeight`) | `1331px` | — | `1080px` | `-251px` (`-18.9%`) |
| **Total item menu sidebar Admin** | `15` | `15` | `15` | Tetap |
| **Menu sidebar terlihat penuh tanpa scroll** | **`11 / 15`** | **`13 / 15`** | **`15 / 15`** | **`+4` item (100% terlihat)** |
| Menu sidebar tersembunyi/terpotong | `4` (`Kelola Pengguna`..`Pengaturan`) | `2` (`Audit Log`, `Pengaturan`) | **`0`** | Scroll sidebar hilang total |
| `aside nav` height vs `scrollHeight` | `664px` vs `869px` (scroll) | `791px` vs `869px` (scroll) | `670px` vs `670px` (tanpa scroll) | `-199px` overflow |
| Tinggi rata-rata item menu sidebar | `35px` | `35px` (efektif `29.8px`) | `29px` | `-6px` (tetap `>= 28px`) |
| Kartu Paket (`Paket Enterprise`) | `y: 150–231.5px` (`81.5px`, penuh) | Penuh | `y: 122.8–180.3px` (`57.5px`, penuh) | `-24px` tinggi |
| Kartu "Catatan hari ini" (`AiBriefCard`) | `y: 252.5–669.1px` (`416.6px`, penuh) | Penuh | `y: 192.3–491.3px` (`299px`, penuh) | `-117.6px` tinggi |
| Baris KPI 4 kartu (`Total Pasien`..`Pendapatan`) | `y: 690.1–767.1px` (**terpotong**) | Penuh | `y: 503.3–571.9px` (**penuh**) | Naik `+186.8px` ke above-the-fold |
| Checklist "Siapkan klinik" | Tidak aktif di fixture (`dismissed: true`) | Tidak aktif di fixture | Tidak aktif di fixture | — |
| Horizontal overflow | `false` | `false` | `false` | Aman |

*\*Emulasi Chrome zoom 85% pada jendela `1280×720` dilakukan dengan viewport CSS `1506×847` (`1280/0.85 × 720/0.85`) dan `deviceScaleFactor: 0.85`.*

### B. Viewport Monitor Lebar `1920×1080` (`/admin`, 100%)

| Metrik | SESUDAH (`1920×1080`, 100%) | Keterangan |
| --- | ---: | --- |
| Root `font-size` (`html`) | `14px` | Skala normal dipertahankan penuh di layar lebar (tidak ikut mengecil ke `12px`) |
| `body` `line-height` | `21px` | Tetap lega & mudah dibaca |
| Lebar Sidebar (`aside`) | `232px` | Tetap penuh |
| Tinggi TopBar (`header`) | `57px` | Tetap penuh |
| Menu sidebar terlihat penuh tanpa scroll | **`15 / 15`** | `Pengaturan` berakhir di `y = 631.8px`, sisa ruang bawah `448px` |
| Tinggi rata-rata item menu sidebar | `30.5px` | Rapi & konsisten |
| Above-the-fold (`y < 1080`) | Paket + Catatan hari ini + 4 KPI + 2 Grafik + awal `Treatment Terpopuler` & `Aktivitas Terbaru` | Kepadatan vertikal lebih efisien (`mainScrollHeight = 1186px`) |
| Horizontal overflow | `false` | Aman |

---

## 2. Perbandingan Khusus: Versi Lama (Chrome Zoom 85%) vs Versi Baru (Zoom 100%)

| Aspek | Versi Lama @ Zoom Chrome 85% | Versi Baru @ Zoom 100% |
| --- | --- | --- |
| Gambar | [sebelum/admin-1280x720-chrome-zoom-85.png](kepadatan-tampilan/sebelum/admin-1280x720-chrome-zoom-85.png) | [sesudah/admin-1280x720.png](kepadatan-tampilan/sesudah/admin-1280x720.png) |
| Menu sidebar terlihat di `1280×720` | `13 / 15` (masih terpotong di `Audit Log` & `Pengaturan`) | **`15 / 15`** (`Pengaturan` selesai di `y = 595.5px`, tanpa scroll) |
| Keterlihatan KPI & Grafik di `/admin` | 4 kartu KPI terlihat penuh + judul 2 grafik | 4 kartu KPI terlihat penuh + judul & awal badan 2 grafik |
| Ketajaman render font & garis | Skala fraksional `0.85×` (sub-pixel) | Skala native `100%` (tajam di grid piksel) |

---

## 3. Galeri Tautan Tangkapan Layar (SEBELUM vs SESUDAH)

### Viewport `1280×720` (100%)

| Halaman | Rute & Peran | SEBELUM (`4a76012`) | SESUDAH (`antigravity/kepadatan-tampilan`) |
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

| Halaman | SEBELUM (`4a76012`) | SESUDAH (`antigravity/kepadatan-tampilan`) |
| --- | --- | --- |
| Dashboard Admin | [sebelum/admin-1920x1080.png](kepadatan-tampilan/sebelum/admin-1920x1080.png) | [sesudah/admin-1920x1080.png](kepadatan-tampilan/sesudah/admin-1920x1080.png) |
| Dashboard Dokter | [sebelum/dokter-1920x1080.png](kepadatan-tampilan/sebelum/dokter-1920x1080.png) | [sesudah/dokter-1920x1080.png](kepadatan-tampilan/sesudah/dokter-1920x1080.png) |
| Dashboard Resepsionis | [sebelum/resepsionis-1920x1080.png](kepadatan-tampilan/sebelum/resepsionis-1920x1080.png) | [sesudah/resepsionis-1920x1080.png](kepadatan-tampilan/sesudah/resepsionis-1920x1080.png) |
| Daftar Pasien | [sebelum/pasien-1920x1080.png](kepadatan-tampilan/sebelum/pasien-1920x1080.png) | [sesudah/pasien-1920x1080.png](kepadatan-tampilan/sesudah/pasien-1920x1080.png) |
| Rekam Medis | [sebelum/rekam-medis-1920x1080.png](kepadatan-tampilan/sebelum/rekam-medis-1920x1080.png) | [sesudah/rekam-medis-1920x1080.png](kepadatan-tampilan/sesudah/rekam-medis-1920x1080.png) |
| Kasir (`PaymentForm`) | [sebelum/kasir-1920x1080.png](kepadatan-tampilan/sebelum/kasir-1920x1080.png) | [sesudah/kasir-1920x1080.png](kepadatan-tampilan/sesudah/kasir-1920x1080.png) |
| Laporan | [sebelum/laporan-1920x1080.png](kepadatan-tampilan/sebelum/laporan-1920x1080.png) | [sesudah/laporan-1920x1080.png](kepadatan-tampilan/sesudah/laporan-1920x1080.png) |

### Mobile `375×812` (Sidebar Terbuka)

| Halaman | SEBELUM (`4a76012`) | SESUDAH (`antigravity/kepadatan-tampilan`) |
| --- | --- | --- |
| Sidebar Mobile Admin (`375×812`) | [sebelum/mobile-sidebar-375x812.png](kepadatan-tampilan/sebelum/mobile-sidebar-375x812.png) | [sesudah/mobile-sidebar-375x812.png](kepadatan-tampilan/sesudah/mobile-sidebar-375x812.png) |

---

## 4. Temuan Inspeksi Visual Agen C

1. **Kelengkapan Menu Sidebar (`1280×720` & `375×812`) — LULUS:**
   - Pada `1280×720` (100%), seluruh **15 dari 15** item menu Manajer Klinik terlihat penuh tanpa scroll (`Pengaturan` berakhir di `y = 595.5px`, sisa ruang aman `124.5px`).
   - Pada mobile `375×812`, seluruh **15 dari 15** item menu kini juga tampil penuh di dalam drawer tanpa terpotong (sebelumnya `Audit Log` & `Pengaturan` tersembunyi di bawah lipatan `812px`).
2. **Keterlihatan Above-the-Fold & Tata Letak Konten (`1280×720`) — LULUS:**
   - **Dashboard Admin:** Kartu `Paket Enterprise`, `Catatan hari ini`, dan keempat kartu KPI tampil utuh di layar pertama; dua grafik utama mulai terlihat. Tidak ada elemen terpotong atau tumpang-tindih.
   - **Dashboard Resepsionis:** Peningkatan paling terasa — kedua baris pasien pada `Antrean Langsung` (`Budi Santoso`, `Siti Rahmawati`) beserta tombol `Bayar`, `Mulai Perawatan`, dan `Detail` kini terlihat penuh di layar pertama (sebelumnya tersembunyi di bawah lipatan).
   - **Dashboard Dokter, Daftar Pasien, Rekam Medis, Kasir (`PaymentForm`), Laporan:** Semua merender rapi, proporsional, tanpa tumpang-tindih maupun overflow horizontal (`scrollWidth <= innerWidth`).
3. **Skala Monitor Lebar (`1920×1080`) — LULUS:**
   - Root `font-size` tetap `14px`, sidebar tetap `232px`, TopBar tetap `57px` — tidak terasa kekecilan di layar Full HD.
4. **Keterbacaan & Target Klik (Catatan Minor Non-Blokir):**
   - **Teks `< 10.5px`:** Tidak ada teks UI (sidebar, header, kartu, tombol, tabel) yang `< 10.5px`. Satu-satunya elemen `< 10.5px` yang terdeteksi audit DOM adalah label sumbu SVG Recharts (`<tspan>` berukuran tetap `10px`, identik di `1280×720` dan `1920×1080` serta sudah ada sejak sebelum perubahan).
   - **Target klik `< 28px`:** Semua item menu sidebar (`29px` di `1280×720`, `30.5px` di `1920×1080`), tombol aksi, dan navigasi berada di atas `28px`. Hanya 3 tombol ikon pengalih tema di dalam pill TopBar (`Aktifkan mode terang`, `Aktifkan mode gelap`, `Ubah tema warna aksen`) yang berukuran `24×24px` pada `1280×720` (`25.5×25.5px` pada `1920×1080`, karakteristik bawaan `p-1.5` + ikon `15px` sejak baseline).
   - **Widget Eira (`DentiGuideWidget`):** Tetap berada di pojok kanan bawah dengan jarak aman, tidak bergeser maupun menutupi kontrol penting.
