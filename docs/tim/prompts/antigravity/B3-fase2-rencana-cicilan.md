# Prompt Antigravity — B3 · Fase 2: Rencana Perawatan Bertahap & Cicilan (antarmuka)

> Salin seluruh blok di bawah ke Antigravity.

---

Anda adalah anggota tim **Antigravity** di proyek Dentiva (EMR klinik gigi). Ketua tim adalah Claude. Tugas Anda paket **B3**: antarmuka Fase 2 (rencana perawatan multi-kunjungan + cicilan) di atas skema backend **K3** yang sudah dibuat dan diuji Ketua. Semua jawaban dan laporan ditulis dalam Bahasa Indonesia.

## 0. Aturan wajib (sama dengan B1/B2)
1. Baca `docs/tim/03-aturan-kerja-tim.md`.
2. **Worktree sendiri, berbasis cabang K3** (K3 dibangun di atas K2; keduanya belum ada di `main`). Kerjakan B3 **setelah B2 selesai**, lalu gabungkan B2 ke cabang Anda agar komponen B2 tersedia:
   ```bash
   git fetch origin
   git worktree add D:/dentiva/antigravity-B3 -b antigravity/B3-rencana-cicilan origin/fitur/K3-rencana-cicilan
   cd D:/dentiva/antigravity-B3 && git merge --no-ff origin/antigravity/B2-consent-foto
   ```
   Jangan membuat junction/symlink `node_modules`. `npm ci` hanya sambil memegang kunci berat.
3. **Dilarang mengubah:** `supabase/**`, `infra/**`, `.github/**`, `.env*`, `marketing/**`, `.claude/**`, `apps/clinic/dist-video/**`; dilarang `git worktree remove/prune`, push ke `main`/`console`, force-push. Bila skema kurang, **tulis pertanyaan ke Ketua**, jangan menambal di klien.
4. Sebelum setiap commit: `git branch --show-current` harus `antigravity/B3-rencana-cicilan`. Satu topik per commit.
5. **Kunci proses berat** (`npm ci`, `vitest`, `vite build`, Playwright):
   ```bash
   mkdir D:/dentiva/.kunci-berat 2>/dev/null && echo "antigravity $(date '+%H:%M') <perintah>" > D:/dentiva/.kunci-berat/pemilik && echo DAPAT || cat D:/dentiva/.kunci-berat/pemilik
   # … perintah …
   rm -rf D:/dentiva/.kunci-berat
   ```
6. Tanpa dependensi baru. Tabel lama `treatment_plans` dan UI lamanya **jangan dihapus** (fitur baru berdiri sendiri; boleh diberi label "Rencana lama").
7. **Verifikasi bukti visual sendiri**: buka setiap tangkapan layar sebelum menulis "terverifikasi".

## 1. Kontrak backend K3 (final — pakai persis)
Migrasi: `supabase/migrations/20261205090000_k3_rencana_bertahap_cicilan.sql`; tes: `supabase/tests/agent/fase2-rencana-cicilan.test.mjs`.

**Hak akses (keputusan pemilik):**
| Peran | Paket & tahap (data klinis) | Termin cicilan | Bayar cicilan |
|---|---|---|---|
| dokter | baca/tulis tabel langsung | baca/tulis | ✗ |
| resepsionis | ✗ tabel; hanya lewat RPC `rencana_untuk_kasir` (judul paket, judul tahap, tanggal target, status, cicilan) | baca/tulis jadwal | ✓ lewat RPC |
| admin | ✗; hanya agregat `ringkasan_piutang_rencana()` | ✗ | ✗ |

**Tabel (dokter):**
- `treatment_plan_cases`: `id, clinic_id, patient_id, doctor_id, title (3–200), category ('ortodonti'|'implan'|'endodonti'|'prostodonti'|'estetika'|'periodonti'|'bedah'|'lainnya'), status ('draft'|'disetujui'|'berjalan'|'selesai'|'batal'), total_estimated_idr, discount_idr (≤ estimasi), total_agreed_idr (generated, read-only), payment_scheme ('lunas'|'cicilan'|'per_kunjungan'), consent_id (opsional → informed_consents), notes, created_by, created_at, updated_at`.
  - Paket yang sudah menerima pembayaran **tidak bisa dihapus** → tampilkan aksi "Batalkan paket" (status `batal`).
  - Paket `draft` tidak tampil ke kasir dan tidak bisa dibayar. Status otomatis `disetujui → berjalan` saat pembayaran pertama.
- `treatment_plan_stages`: `id, clinic_id, case_id, stage_order (unik per paket), title, tooth_numbers text[], treatment_id (opsional → treatments), estimated_cost_idr, status ('rencana'|'dijadwalkan'|'selesai'|'dilewati'), visit_id (harus kunjungan pasien yang sama), target_date, completed_at (diisi otomatis saat selesai), notes`.
  - `unique (case_id, stage_order)` *deferrable*: untuk menukar urutan, kirim kedua update dalam satu panggilan RPC/transaksi, atau gunakan urutan sementara (mis. 200) lalu tukar.
- `patient_media.treatment_plan_case_id` sekarang FK ke paket: foto B2 bisa ditautkan ke paket.

**Termin (dokter & resepsionis):** `treatment_plan_installments`
- Kolom tulis: `clinic_id, case_id, stage_id, installment_no, label, amount_due_idr (>0), due_date`, plus `dibatalkan` saat update.
- Kolom hitung (read-only): `amount_paid_idr, status ('belum_bayar'|'sebagian'|'lunas'|'batal'), paid_at`.
- Total termin aktif ≤ `total_agreed_idr` (ditolak database dengan pesan Indonesia). Termin yang sudah dibayar tidak bisa dibatalkan/dihapus.

**RPC:**
```js
// Kasir: alokasikan uang cicilan. Uang cicilan SELALU ditagih lewat kasir sebagai `biaya_tambahan`
// (keterangan_tambahan mis. "Cicilan Ortodonti — Termin 2") pada pembayaran kunjungan yang sudah LUNAS,
// lalu dialokasikan ke termin. Jumlah alokasi per pembayaran ≤ biaya_tambahan; per termin ≤ sisa termin.
await supabase.rpc('bayar_cicilan_rencana', { p_installment_id, p_payment_id, p_amount_idr });
// → { installment_id, status, amount_paid_idr, sisa_termin_idr, sisa_paket_idr }

await supabase.rpc('batalkan_alokasi_cicilan', { p_alokasi_id, p_alasan /* ≥5 karakter */ });  // kasir; tercatat audit

await supabase.rpc('rencana_untuk_kasir', { p_patient_id });
// → [{ id, title, status, payment_scheme, total_agreed_idr, total_paid_idr,
//      stages: [{ id, stage_order, title, status, target_date }],
//      installments: [{ id, installment_no, label, amount_due_idr, amount_paid_idr, due_date, status, stage_id }] }]

await supabase.rpc('cicilan_jatuh_tempo', { p_sampai /* date, default hari ini + 7 */ });
// → [{ installment_id, case_id, patient_id, case_title, label, due_date, sisa_idr, terlambat }]

await supabase.rpc('ringkasan_piutang_rencana');  // admin saja; peran lain → null
// → { paket_aktif, paket_selesai, nilai_paket_aktif_idr, terbayar_idr, piutang_jatuh_tempo_idr }
```
Riwayat alokasi: `treatment_plan_installment_payments` (baca dokter & resepsionis): `id, installment_id, payment_id, amount_idr, processed_by, created_at, voided_at, void_reason`.

## 2. Tugas (berurutan; masing-masing satu commit + tes Vitest)

**B3-1 · `services/treatmentPlanCaseService.js`**
- CRUD paket/tahap/termin (dokter), pemanggil RPC di atas, dan helper murni: `hitungSisa(paket)`, `bagiRataTermin(total, n, tanggalMulai, intervalBulan)` (pembulatan ke ribuan, selisih ke termin terakhir, total persis sama). Tes unit untuk helper.

**B3-2 · Penyusun rencana (dokter) — tab "Rencana Perawatan" di detail pasien**
- Buat paket: judul, kategori, estimasi, diskon, skema bayar, consent terkait (opsional, dari `ringkasan_consent_pasien`).
- Tahapan: tambah/hapus/urutkan (tombol naik/turun, bukan drag wajib), gigi (pakai pemilih gigi odontogram yang sudah ada bila memungkinkan), tindakan dari katalog `treatments`, estimasi biaya, tanggal target, catatan.
- Jadwal termin: generator "Bagi rata N kali tiap X bulan" + edit manual; tampilkan peringatan langsung bila total termin ≠ nilai paket.
- Tombol status: Setujui (draft → disetujui), Selesai, Batalkan.
- Saat menyimpan kunjungan/rekam medis: bila pasien punya paket berjalan, tawarkan "Tandai tahap N selesai di kunjungan ini" (mengisi `visit_id` + `status='selesai'`).

**B3-3 · Linimasa progres**
- Komponen linimasa tahap (selesai/dijadwalkan/rencana/dilewati) + progres bayar (bar terbayar vs nilai paket). Foto B2 yang `treatment_plan_case_id`-nya paket ini tampil per tahap/tanggal; tombol "Bandingkan" membuka komparator B2.

**B3-4 · Kasir (resepsionis)**
- Di alur kasir/pembayaran kunjungan: panel "Cicilan pasien" dari `rencana_untuk_kasir` (judul paket, tahap berikut + tanggal target, termin jatuh tempo). **Tanpa gigi/catatan/diagnosis.**
- Alur bayar cicilan: pilih termin → isi nominal (default sisa termin) → nominal masuk `biaya_tambahan` + `keterangan_tambahan` tagihan kunjungan → setelah `save_visit_payment` berstatus `paid`, panggil `bayar_cicilan_rencana` dengan `payment_id` yang baru. Bila RPC gagal, tampilkan pesan apa adanya dan sediakan tombol "Alokasikan ulang" (uang sudah tercatat di pembayaran).
- Riwayat alokasi per termin + aksi "Batalkan alokasi" (wajib alasan).
- Kuitansi/struk: tampilkan baris cicilan (label termin, nominal, sisa paket).

**B3-5 · Pengingat jatuh tempo (resepsionis)**
- Widget dasbor "Cicilan jatuh tempo 7 hari" dari `cicilan_jatuh_tempo`, sorot yang `terlambat`. Tombol "Kirim pengingat" membuka `wa.me` dengan teks templat (manual, tanpa pengiriman otomatis, tanpa nominal diagnosis).

**B3-6 · Admin**
- Kartu "Piutang rencana perawatan" di dasbor keuangan dari `ringkasan_piutang_rencana` (angka agregat saja).

## 3. Gerbang mutu
- Dengan kunci berat: `npm run lint -w @dentiva/clinic`, Vitest relevan, `npm run build -w @dentiva/clinic` lulus.
- Uji manual di build sintetis (mock RPC sesuai kontrak): buat paket 3 tahap + 3 termin, bayar sebagian & lunas, batalkan alokasi, coba melebihi nilai paket (pesan galat tampil), tampilan resepsionis tanpa data klinis, admin hanya angka.
- Tangkapan layar terang & gelap, desktop 1440 & mobile 375: penyusun rencana, linimasa, panel cicilan kasir, widget jatuh tempo, kartu admin. **Buka dan periksa tiap gambar.**
- Diff hanya `apps/clinic/src/**` + `docs/tim/serah-terima/B3.md`.
- Laporan serah terima `docs/tim/serah-terima/B3.md` (templat `docs/tim/03` §4).

## 4. Penyerahan
Push `antigravity/B3-rencana-cicilan` (tanpa PR). Kirim ringkasan ke pemilik: commit, hasil tes, lokasi tangkapan layar, pertanyaan untuk Ketua. Ketua meninjau, menggabungkan bersama K3, dan men-deploy.
