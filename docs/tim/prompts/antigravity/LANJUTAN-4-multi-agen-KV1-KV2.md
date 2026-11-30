# Prompt Antigravity — LANJUTAN 4: kerja multi-agen (maks. 4 agen) untuk KV1 revisi, UI KV0/KV1, dan KV2

> Salin seluruh blok di bawah ke Antigravity. Aturan §0 dan §2.0 prompt GABUNGAN, serta isi tugas LANJUTAN-2, tetap berlaku. Prompt ini **mengganti §0.9 (batas 2 agen)** dengan pembagian 4 agen di bawah.

---

## 0. Status
- **Rilis Fase 1–4 sudah tayang.** Migrasi K2–K5 sudah aktif di VPS, dan `main` = `20b8ef6` (B2–B5 + H1/H2). Cabang `antigravity/B2-B5` **selesai dan dibekukan**.
- Titik awal semua agen: `origin/antigravity/KV-keuangan-v2` @ `22ff041`.
- Isi tugas tidak berubah dari **LANJUTAN-2**: F1–F4, UI KV0/KV1, backend KV2. Yang berubah hanya cara kerjanya, supaya lebih cepat.

## 1. Pembagian 4 agen

| Agen | Tugas | Cabang | Worktree | Boleh mengubah |
|---|---|---|---|---|
| **A · Koordinator** | KV1 revisi **F1–F4** + tes PGlite; menggabungkan cabang B & C; mengurus `package.json` & `ci.yml` | `antigravity/KV-keuangan-v2` | `D:/dentiva/antigravity-agen2` | `supabase/migrations/20261221090000_kv1_kasir_piutang.sql`, `supabase/tests/**/kv1*`, `package.json`, `.github/workflows/ci.yml`, `docs/tim/serah-terima/KV1.md` |
| **B · Backend KV2** | Penggajian cash-basis, tier progresif, bonus manajer/tim/recall, `is_medical_director`, atribusi recall (§2.3 + keputusan LANJUTAN-1) | `antigravity/KV2-backend` | `D:/dentiva/antigravity-agen3` (baru) | Migrasi **baru** `20261222*` dan `20261223*`, `supabase/tests/**/kv2*`, `docs/tim/serah-terima/KV2.md` |
| **C · UI KV0/KV1** | `ProfitabilityReport.jsx`, `CashierClosingModal.jsx`, `AccountsReceivableTab.jsx` (pengingat `wa.me` manual, tanpa data klinis), service, tes Vitest, tangkapan layar dari fixture yang di-commit | `antigravity/KV-ui` | `D:/dentiva/antigravity-gabungan` (pindahkan ke cabang baru ini; B2-B5 sudah selesai) | Hanya `apps/clinic/src/**`, `docs/tim/serah-terima/KV0-UI.md`, dan `docs/tim/serah-terima/KV1-UI.md` |
| **D · Peneliti & Penguji silang** | (1) Meninjau diff A, B, dan C sebelum digabung, mencari celah logika seperti yang ditemukan Ketua di KV1; (2) menyiapkan spesifikasi **KV3** (laba rugi + KPI) mengikuti 3 aturan sumber tunggal di LANJUTAN-1, supaya KV3 bisa langsung dikerjakan; (3) menyiapkan fixture angka yang konsisten untuk tangkapan layar C | Tidak ada; **hanya baca** | Tidak ada (membaca worktree lain) | Hanya `docs/tim/penyelidikan/**` |

## 2. Aturan supaya 4 agen tidak saling bertabrakan
1. **Kunci berat tetap satu untuk semua**: `D:/dentiva/.kunci-berat`, dengan berkas `pemilik` berisi nama agen dan jam. Laptop hanya punya RAM 7,8 GB. Proses yang wajib memegang kunci: `npm ci`, Vitest, `vite build`, PGlite, dan Playwright.
   - Saat iterasi, jalankan **hanya tes yang relevan**, misalnya `db:kv1` saja atau satu berkas Vitest. Lepaskan kunci segera setelah selesai.
   - Seluruh suite (semua `db:*` lama + Vitest penuh + build) dijalankan **hanya sebelum push**.
   - Bila kunci sedang dipakai, kerjakan hal yang ringan dulu (menulis kode, dokumen, atau membaca). **Jangan menunggu sambil diam.**
2. **Jangan pernah memakai junction atau symlink `node_modules` antar-worktree.** Cara itu pernah menghapus folder utama. Worktree baru (`antigravity-agen3`) menjalankan `npm ci` sendiri, dengan memegang kunci.
3. Satu berkas hanya boleh dimiliki satu agen, sesuai tabel. `package.json` dan `ci.yml` **hanya diubah A**: B dan C mengirim baris skrip yang mereka butuhkan (`db:kv2`, dst.) ke A.
4. Timestamp migrasi: KV1 tetap `20261221090000` (diubah di tempat, karena belum di-deploy). KV2 memakai `20261222*`–`20261223*`. KV3 nanti `20261224*`. **Dilarang** mengubah migrasi K2–K5 atau migrasi lain yang sudah ada di `main`.
5. Tidak ada yang menyentuh `supabase/functions/**`, cabang `antigravity/B2-B5`, `main`, atau worktree milik Ketua (`ketua-K1`, `trusting-cannon-57ae4a`, `riset-copilot-*`).

## 3. Urutan dan ketergantungan
- **A** mengerjakan **F4 (FK receipts) terlebih dulu**, lalu push. Setelah itu F1, F2, dan F3.
- **B** langsung mulai dari bagian yang tidak bergantung pada `payment_receipts`: flag `is_medical_director` (maks. 1 per klinik), tabel tier dan aturan bonus, kolom `recall_jadwal.ditangani_oleh/_at`, `visits.recall_*`, serta pemicu atribusi. Setelah A push F4, B melakukan `merge origin/antigravity/KV-keuangan-v2`, lalu mengerjakan perhitungan cash-basis dari `payment_receipts`.
  - Syarat B: tes `db:fase4`, `db:recall`, dan `db:recall-wa` **tidak boleh diubah** dan harus tetap lulus.
- **C** langsung mulai, karena KV0 sudah disetujui. Untuk KV1, C memakai kontrak RPC yang ada sekarang, lalu menyesuaikan diri bila F2 (penanda termin) menambah RPC. A memberi tahu C kontrak finalnya.
- **D** mulai dengan spesifikasi KV3 dan fixture. Begitu ada push dari A, B, atau C, D meninjau diff-nya dan menulis temuan ke `docs/tim/penyelidikan/tinjauan-silang-<agen>.md`. A memperbaiki atau meneruskan temuan itu sebelum menggabungkan.
- **Penggabungan oleh A** ke `antigravity/KV-keuangan-v2`, dengan urutan: F1–F4, lalu KV2, lalu UI. Setiap kali selesai menggabungkan, A menjalankan seluruh suite.

## 4. Laporan ke Ketua (gabungkan dalam satu laporan per titik tinjau)
Titik tinjau 1: **"KV1 revisi + UI KV0/KV1 siap ditinjau"**. Titik tinjau 2: **"KV2 siap ditinjau"**. Setiap laporan berisi:
- Hash commit per agen, dan hash penggabungan di `antigravity/KV-keuangan-v2`.
- Tabel hasil **semua** tes, dengan angka lulus/gagal: `db:smoke`, `db:agent`, `db:audit`, `db:kunci-login`, `db:migrasi-pasien`, `db:recall`, `db:recall-wa`, `db:kode-klinik`, `db:keamanan-k1`, `db:fase1`–`db:fase4`, `db:kv0`, `db:kv1` (`db:kv2` di titik tinjau 2), Vitest penuh dengan env CI, lint, dan build.
- Ringkasan temuan D, beserta status tiap temuan (diperbaiki / tidak perlu, dan alasannya).
- Untuk tangkapan layar: sertakan hasil pemeriksaan angka (jumlah baris sama dengan total, dan saldo kas cocok).

Vitest wajib dijalankan dengan env CI:
`VITE_SUPABASE_URL=https://ci-placeholder.supabase.co VITE_SUPABASE_ANON_KEY=ci-placeholder-anon-key npx vitest run`
