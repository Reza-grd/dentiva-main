# Evaluasi Ketua atas Audit & Rencana Antigravity (29 Nov 2026)

Sumber yang dievaluasi: `laporan_analisis_dentiva.md` (audit read-only) dan `plan_alur_digital_klinik_gigi.md` (rencana 4 fase).
Ketua mencocokkan klaim-klaim utama langsung ke kode (HEAD `686d253`, `origin/main` = `7d5f13c`).

## 1. Hasil verifikasi audit

| Temuan | Status | Catatan Ketua |
|---|---|---|
| HIGH-1 `satusehat_outbox` berisi PHI plaintext & bisa dibaca admin | **Benar** | Policy `Outbox_Clinic_Isolation` memberi `admin`+`dokter` akses `FOR ALL`; `satusehat_outbox` tidak ada di daftar `tolak_admin_data_pasien`. Admin membacanya lewat `SettingsPage` → `satusehatService.getOutboxLogs()` (`select('*')`). |
| HIGH-2 NIK tercetak di log Edge Function | **Benar** | `resources/patient.ts:127` mencetak `GET Patient?identifier=…|<NIK>`; `fhirClient.ts` mencetak `resourcePath` mentah saat retry. |
| MED-1 draf RM di `sessionStorage` tidak dibersihkan saat keluar | **Benar** | `Dentiva_draft_rm_*` hanya dihapus saat simpan; `signOut()` tidak menyapunya. |
| MED-2 s.d. MED-5, LOW-1 s.d. LOW-6 | Masuk akal, belum diverifikasi satu per satu | Ketua memverifikasi saat mengerjakan. |
| Bug UI #1 BottomNav admin → `/admin/jadwal`, `/admin/pembayaran` | **Benar** | Rute yang benar: `/admin/jadwal-dokter`, `/admin/laporan`. |
| Bug UI #2 7 pengaturan "mati" | **Sebagian benar** | `localStorage` memang dibaca, tetapi hanya untuk mengisi ulang formulir itu sendiri. Tidak ada yang memakai nilainya, jadi efeknya tetap mati. |
| Bug UI #3 sparkline dokter palsu | **Benar** | `DoctorDashboard.jsx:85` memakai `placeholder shape`. |
| Bug UI #4 dikte suara "stub" | **Bukan bug: keputusan pemilik** | Whisper dibatalkan 29 Nov 2026 (cabang `arsip/dikte-suara-whisper`). **Jangan dibangun ulang** tanpa keputusan pemilik. |
| Bug UI #5/#6 tab Keamanan & Backup di Pengaturan usang | **Benar** | Ketua juga menemukannya saat membuat video. |

### Koreksi penting atas rekomendasi audit (WAJIB diikuti)
1. **"6 worktree usang" di `.claude/worktrees/` TIDAK usang.** Lima di antaranya (`riset-copilot-t1…t5`) adalah sesi tim lomba Copilot yang aktif sampai 8 Des. `trusting-cannon-57ae4a` juga milik sesi lain. **Dilarang `git worktree remove/prune`.** Lihat juga catatan insiden junction `node_modules` yang pernah menghapus folder utama.
2. **`marketing/` (4 GB) berisi aset video produksi pemilik.** Jangan dihapus atau dipindah. Cukup ditambahkan ke `.gitignore`, dan itu keputusan Ketua.
3. **`apps/clinic/dist-video/` dipakai perekam video.** Jangan dihapus. `kini-derau.txt` dan `p-derau.txt`: tanyakan ke Ketua dulu.
4. **Aturan tim (`docs/tim/03` §1):** `supabase/migrations/**`, `supabase/functions/**`, `supabase/tests/**`, dan `infra/**` adalah area **Ketua (Claude)**. Akibatnya:
   - HIGH-1, HIGH-2, MED-2…MED-5, LOW-1…LOW-3, dan **semua migrasi/RPC/RLS** di rencana 4 fase dikerjakan Ketua.
   - Antigravity mengerjakan sisi antarmuka (`apps/clinic/src/**`).
5. **Basis cabang:** `origin/console` sudah tertinggal (22 Nov). Paket baru dibuat dari **`origin/main`**.

## 2. Evaluasi rencana 4 fase

Rencananya bagus dan sejalan dengan arsitektur (tabel baru ber-RLS, kolom nullable, komponen terpisah dari God Component). Ada beberapa koreksi:

- **Kategori pengeluaran gaji:** rencana menulis `'Gaji & Fee Staf'`. Daftar `EXPENSE_CATEGORIES` harus sama dengan `ai-assistant` dan sudah punya kategori **`'Gaji'`**. Pakai itu, jangan buat kategori baru.
- **Ekspor kolase before–after ke WhatsApp** hanya boleh bila `photo_publication_consent = true`. Tanpa nama/NIK, sesuai rencana.
- **Hash integritas consent:** hash dihitung dari JSON kanonik (kunci terurut) berisi isi consent dan tanda tangan. Hash dihitung di klien dan diulang di server (RPC) supaya bisa diverifikasi.
- **`treatment_plans` lama tetap dibiarkan.** Paket baru (`treatment_plan_cases`) berdiri sendiri, tanpa migrasi data paksa.
- **Fase 4 (penggajian)** paling berisiko: ada data uang, peran admin, dan RPC `SECURITY DEFINER`. Kerjakan terakhir, setelah Fase 2 stabil di produksi. Fee dihitung hanya dari pembayaran yang sudah lunas.
- **Perkiraan waktu realistis:** ±8–10 minggu untuk keempat fase. RAM laptop 7,8 GB, jadi proses berat wajib memakai kunci bersama (lihat §4).

## 3. Keputusan pemilik (29 Nov 2026)

| Pertanyaan | Keputusan |
|---|---|
| Urutan | **Keamanan dulu, mulai sekarang** (ringan, tanpa build berat sampai 3 Des). Fase 1 dimulai setelah 3 Des. |
| HIGH-1 outbox | **Admin hanya melihat status.** View/RPC tanpa `payload` untuk admin; `payload` dikosongkan otomatis setelah terkirim sukses; hanya dokter & sistem yang membaca payload yang masih antre. |
| Order lab (Fase 3) | **PDF Lab Slip + tombol WA manual (wa.me).** Tidak memakai pengiriman otomatis. |
| Akses resepsionis (Fase 2) | **Judul paket, judul tahap, tanggal target, dan cicilan.** Tanpa catatan klinis, nomor gigi, atau diagnosis. |
| Diskon vs fee (Fase 4) | Default rencana: **diskon dipotong proporsional sebelum fee**. Pemilik dapat mengubahnya sebelum Fase 4 dimulai. |

## 4. Pembagian kerja & urutan

| Paket | Pelaksana | Isi | Mulai |
|---|---|---|---|
| **K1** Keamanan backend | Ketua (Claude) | HIGH-1 (view status outbox + redaksi payload + RLS), HIGH-2 (sanitasi log), MED-2…MED-5, LOW-1…LOW-3 + tes PGlite | Sekarang |
| **B1** Perbaikan audit sisi antarmuka | Antigravity | MED-1, BottomNav, sparkline dokter, pengaturan mati, tab Keamanan/Backup, alamat kwitansi, sandi sementara, tombol AI recall, `SettingsPage` memakai data outbox tanpa payload | Sekarang (prompt siap: `prompts/antigravity/B1-perbaikan-audit-antarmuka.md`) |
| **K2** Skema Fase 1 | Ketua | Migrasi `consent_templates`, perluasan `informed_consents` & `patient_media`, RLS, tes | Setelah 3 Des |
| **B2** Antarmuka Fase 1 | Antigravity | SignaturePad, ConsentFormModal v2, PDF+hash, unggah foto ber-fase, BeforeAfterComparator | Setelah K2 digabung (prompt ditulis Ketua setelah skema K2 final, agar nama kolom tepat) |
| K3/B3, K4/B4, K5/B5 | Ketua/Antigravity | Fase 2, 3, 4 dengan pola yang sama: skema dulu, lalu antarmuka | Prompt ditulis setelah fase sebelumnya ditinjau |

**Kunci proses berat (wajib untuk semua sesi):** `npm install`, `vitest`, `vite build`, PGlite, dan Playwright hanya boleh dijalankan sambil memegang kunci `D:/dentiva/.kunci-berat`:

```bash
mkdir D:/dentiva/.kunci-berat 2>/dev/null && echo "antigravity $(date '+%H:%M') <perintah>" > D:/dentiva/.kunci-berat/pemilik && echo DAPAT || cat D:/dentiva/.kunci-berat/pemilik
# … jalankan perintah berat …
rm -rf D:/dentiva/.kunci-berat
```

Bila kunci sedang dipakai, tunggu sampai folder itu hilang. Satu proses berat per waktu.
