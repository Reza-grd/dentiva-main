# Prompt Antigravity — GABUNGAN: Antarmuka Fase 1–4 (B2–B5) + Keuangan v2 (KV0–KV4)

> Salin seluruh blok di bawah ke Antigravity. Prompt ini **menggantikan** instruksi worktree/cabang di B2–B5, tetapi spesifikasi tugas di berkas B2–B5 tetap berlaku.

---

Anda adalah tim **Antigravity** di proyek Dentiva (EMR klinik gigi, pemilik PT DENTIVA TEKNOLOGI NUSANTARA). Ketua tim adalah Claude: Ketua **memvalidasi, menguji, dan menyetujui**, sedangkan Anda yang mengerjakan. Semua jawaban, kode komentar, dan laporan dalam Bahasa Indonesia.

## 0. Aturan wajib (berlaku untuk seluruh prompt)
1. Baca `docs/tim/03-aturan-kerja-tim.md`.
2. **Satu worktree** berbasis cabang backend terbaru `fitur/K5-penggajian` (berisi K1–K5):
   ```bash
   git fetch origin
   git worktree add D:/dentiva/antigravity-gabungan -b antigravity/B2-B5 origin/fitur/K5-penggajian
   ```
   Tanpa junction/symlink `node_modules`; `npm ci` sekali, sambil memegang kunci berat.
3. **Kunci proses berat** (`npm ci`, `vitest`, `vite build`, Playwright, **semua tes PGlite `node --test supabase/tests/...` dan `npm run db:smoke`**). Laptop hanya 7,8 GB RAM dan ada sesi lain yang memakainya:
   ```bash
   mkdir D:/dentiva/.kunci-berat 2>/dev/null && echo "antigravity $(date '+%H:%M') <perintah>" > D:/dentiva/.kunci-berat/pemilik && echo DAPAT || cat D:/dentiva/.kunci-berat/pemilik
   # … perintah …  (bila tidak DAPAT: tunggu, coba lagi; jangan hapus kunci milik orang lain)
   rm -rf D:/dentiva/.kunci-berat
   ```
4. **Dilarang:** mengubah `infra/**`, `.github/**`, `.env*`, `marketing/**`, `.claude/**`, `apps/clinic/dist-video/**`, `supabase/functions/**`; mengubah/menghapus berkas migrasi yang sudah ada; `git worktree remove/prune`; push ke `main`/`console`; force-push; deploy apa pun; menyentuh worktree/proses sesi lain (`trusting-cannon-57ae4a`, `riset-copilot-*`). Tanpa dependensi npm baru.
5. **Rahasia & data:** jangan menulis kunci/API key/nomor WA asli di kode; jangan membaca data pasien produksi; jangan mengirim data pasien ke layanan pihak ketiga. Semua data uji sintetis.
6. Sebelum commit: `git branch --show-current` sesuai cabang bagian yang sedang dikerjakan. Satu topik per commit, pesan commit Bahasa Indonesia.
7. **Bukti visual diverifikasi sendiri**: buka setiap tangkapan layar sebelum menulis "terverifikasi". Klaim tanpa bukti = belum selesai.
8. Bila kontrak backend kurang/ambigu: **berhenti pada tugas itu, tulis pertanyaan ke Ketua** di laporan, lanjutkan tugas lain yang tidak bergantung.

## 0.9 Kerja multi-agen (pakai bila memang mempercepat, bukan untuk semua tugas)
Gunakan beberapa agen Antigravity **hanya** untuk kasus di bawah. Tugas kecil atau yang saling bergantung tetap dikerjakan satu agen.

**Peran**
- **Koordinator (1 agen, wajib):** pemilik cabang utama (`antigravity/B2-B5`, lalu `antigravity/KV-keuangan-v2`). Hanya koordinator yang menggabungkan cabang agen lain, menulis serah terima, push, dan melapor ke pemilik. Koordinator membagi tugas tertulis (berkas yang boleh disentuh tiap agen) di `docs/tim/serah-terima/rencana-multi-agen.md` sebelum agen lain mulai.
- **Agen pengembang (maks. 2 bersamaan):** masing-masing di worktree & cabang sendiri, mis. `D:/dentiva/antigravity-agen2` + cabang `antigravity/agen2-<paket>`, bercabang dari cabang koordinator. **Maksimal 2 worktree aktif** sekaligus (RAM 7,8 GB; tiap worktree butuh `npm ci` sendiri di bawah kunci berat). Selesai → koordinator merge `--no-ff`, lalu worktree agen boleh ditinggalkan (jangan `worktree remove/prune` milik orang lain; hapus milik sendiri hanya setelah merge & tanpa junction).
- **Agen peneliti/peninjau (read-only, tanpa worktree baru, boleh paralel):** membaca kode/migrasi/tes dan menulis temuan; **tidak mengubah berkas** selain catatan di `docs/tim/serah-terima/`.

**Kasus yang dianjurkan paralel**
| Kasus | Pembagian |
|---|---|
| Bagian 1 | Agen A: B2 → B3 → B4 (saling bergantung: komparator foto B2 dipakai B3, tahap B3 dipakai B4). Agen B: **B5** (tidak bergantung B2–B4) di worktree kedua. Koordinator merge B5 setelah B4. |
| Penyelidikan Bagian 2 | Peneliti 1: double-counting `material_purchases`/`overhead_costs`/`expenses` (KV3). Peneliti 2: tabel recall & cara menandai "pasien recall datang" + penanganannya (KV2). Peneliti 3: pemakai `payments.jumlah_bayar`/`status_pembayaran` di klien & SQL (dampak pemicu `payment_receipts` KV1). Jalankan **sebelum** menulis migrasi KV1/KV2. |
| Backend Bagian 2 | KV0 (RPC profitabilitas) paralel dengan KV1 (uang masuk & kasir). KV2 **menunggu** KV1 (butuh `payment_receipts`); KV3 menunggu KV2; KV4 boleh paralel dengan KV3. |
| Frontend vs backend paket yang sama | Setelah kontrak RPC paket ditulis & di-push, satu agen boleh mengerjakan UI dengan mock sementara agen lain menyelesaikan tes backend. |
| Peninjauan silang (wajib sebelum push "siap ditinjau") | Agen peninjau independen memeriksa diff: RLS/PHI admin, `security definer` + `search_path = ''`, grant/revoke, isolasi klinik, angka tes dihitung ulang manual, tangkapan layar benar-benar menampilkan layar yang dimaksud. Temuannya dicantumkan di serah terima. |

**Aturan anti-bentrok**
- Tiap agen hanya menyentuh berkas yang ditugaskan; berkas bersama (`App.jsx`, router, `package.json`, `legacy-baseline.sql`) **hanya diubah koordinator**, agen lain menuliskan perubahan yang dibutuhkan di catatan.
- Timestamp migrasi dibagi di muka agar tidak bertabrakan (mis. KV0 `20261220090000`, KV1 `20261221090000`, KV2 `20261222090000`, KV3 `20261223090000`, KV4 `20261224090000`).
- **Kunci berat tetap satu untuk semua agen** (termasuk agen paralel): tidak ada dua `npm ci`/`vitest`/`build`/PGlite yang berjalan bersamaan. Bila kunci terpakai, agen menunggu dan mengerjakan bagian ringan.
- Semua agen tunduk pada §0 (larangan, rahasia, data pasien, tanpa push ke `main`, tanpa deploy).
- Laporan koordinator menyebut agen mana mengerjakan apa (commit per agen).

---

# BAGIAN 1 — Antarmuka Fase 1–4 (backend sudah final & diuji Ketua)

Cabang: `antigravity/B2-B5`. Kerjakan **berurutan** sesuai berkas spesifikasi (abaikan bagian "worktree/cabang" di dalamnya, gunakan worktree di §0):

| Paket | Spesifikasi | Backend (jangan diubah) |
|---|---|---|
| B2 · Consent v2 & foto before–after | `docs/tim/prompts/antigravity/B2-fase1-consent-foto.md` | `20261202090000_k2_consent_v2_foto.sql` |
| B3 · Rencana perawatan bertahap & cicilan | `docs/tim/prompts/antigravity/B3-fase2-rencana-cicilan.md` | `20261205090000_k3_rencana_bertahap_cicilan.sql` |
| B4 · Order lab gigi | `docs/tim/prompts/antigravity/B4-fase3-order-lab.md` | `20261210090000_k4_order_lab_gigi.sql` |
| B5 · Penggajian & fee staf | `docs/tim/prompts/antigravity/B5-fase4-penggajian.md` | `20261215090000_k5_penggajian_fee_staf.sql` |

- Di Bagian 1 Anda **tidak** mengubah `supabase/**`.
- Setiap paket selesai: gerbang mutu paket itu lulus → `docs/tim/serah-terima/B<n>.md` → **push** `antigravity/B2-B5` → lanjut paket berikutnya (tidak perlu menunggu tinjauan, kecuali Ketua meminta perbaikan).
- Catatan B5: setelah KV2 (Bagian 2) aktif, basis fee menjadi **uang masuk (cash-basis)**. Bangun UI B5 dengan label "Basis: uang masuk" yang membaca kolom profil `fee_basis` bila ada (aman bila belum ada).

---

# BAGIAN 2 — Keuangan v2 (KV0–KV4): Anda menulis backend **dan** antarmuka, Ketua meninjau

Cabang: `antigravity/KV-keuangan-v2`, dibuat dari ujung `antigravity/B2-B5` setelah B5 di-push:
```bash
git switch -c antigravity/KV-keuangan-v2
```

## 2.0 Izin tambahan & aturan backend (khusus Bagian 2)
Anda **boleh** menambah berkas baru di `supabase/migrations/` (timestamp > `20261215090000`, mis. `20261220090000_kv1_...sql`), `supabase/tests/agent/*.test.mjs`, menambah tabel di `supabase/tests/smoke/legacy-baseline.sql` bila smoke membutuhkannya, dan menambah baris `"db:kv…"` di `scripts` `package.json` root. CI ditambahkan Ketua.

Pola wajib (tiru K2–K5, baca dulu keempat migrasi & tesnya):
- `alter table … enable row level security`; `revoke all … from anon, authenticated`; grant per kolom seperlunya; `grant all … to service_role`.
- Policy per peran memakai `(select public.get_user_clinic_id())` & `(select public.get_user_role())` (MFA sudah ditegakkan di dalamnya).
- **Admin tidak boleh membaca PHI** (RLS `tolak_admin_data_pasien` pada `patients`, `visits`, `visit_treatments`, `visit_obat`, dst. — jangan dilemahkan). Laporan untuk admin = RPC `security definer set search_path = ''` yang **hanya mengembalikan agregat/nomor non-PHI** (tanpa nama, NIK, No. RM, diagnosis, catatan klinis).
- Semua fungsi `security definer` dengan `set search_path = ''` dan nama objek bermuara skema (`public.x`). `revoke all on function … from public, anon` lalu `grant execute … to authenticated` hanya untuk RPC publik; fungsi pemicu/internal di-revoke dari `authenticated` juga.
- Tabel baru yang punya FK satu kolom ke tabel ber-`clinic_id`: pasang pemicu `zz_audit_tenant_relations` (lihat loop di K3/K4). **Jangan** FK ke tabel ber-`clinic_id` yang barisnya boleh `clinic_id = NULL`.
- Fungsi yang membaca banyak tabel: pakai `language plpgsql` (smoke baseline sintetis tidak punya semua kolom; fungsi `sql` divalidasi saat dibuat). Perhatikan `return query` butuh tipe persis (cast `varchar → text`).
- Kolom `generated` tidak terisi di pemicu BEFORE → hitung eksplisit.
- Pesan galat untuk pengguna berbahasa Indonesia; `errcode` `42501` (akses) / `22023` (validasi).
- Uang: `numeric(14,2)`; pembulatan fee ke rupiah (`round(x, 0)`); zona waktu laporan **Asia/Jakarta**.
- Tes PGlite memakai `supabase/tests/agent/schema.mjs` (`buildDb`) + `bantu.mjs` (`asUser`, `siapkanKlinik`). Setiap RPC: uji isolasi klinik, admin tidak melihat PHI, peran lain ditolak, anon ditolak, dan **angka dihitung manual di komentar tes**.
- Gerbang backend tiap paket (dengan kunci berat): tes baru lulus, **seluruh tes lama tetap lulus** (`db:smoke`, `db:agent`, `db:audit`, `db:keamanan-k1`, `db:fase1`…`db:fase4`, `db:recall`, `db:recall-wa`), lalu tulis ringkasan desain + hasil tes di serah terima.
- **Titik tinjau:** push setelah **backend** tiap paket selesai (sebelum UI-nya) dan tulis di laporan "KVn backend siap ditinjau". Anda boleh lanjut ke UI paket itu sambil menunggu, tetapi perubahan skema yang diminta Ketua didahulukan.

## 2.1 Keputusan pemilik (final)
1. **Basis fee = uang yang benar-benar masuk (cash-basis) proporsional**, termasuk DP, pembayaran sebagian, dan cicilan paket. Bahan, lab, (dan overhead bila mode itu) dipotong **proporsional** terhadap porsi uang yang masuk. Opsi `production` tetap tersedia per profil.
2. **Diskon ditanggung bersama** (proporsional sebelum fee) — default; opsi `clinic_absorbs` per profil.
3. Default potong modal `bahan_dan_lab`; overhead opsional.
4. **Dokter penanggung jawab medis = flag pada akun dokter** (`users.is_medical_director`), bukan peran login baru. Maksimal satu per klinik.
5. Kategori pengeluaran gaji: **'Gaji'** (sudah dipakai K5).
6. Bonus tim **tidak pernah** dihitung dari jumlah tindakan (anti-overtreatment).

## 2.2 Hasil validasi Ketua atas analisis keuangan Anda
- ✅ Benar: `costingService.getProfitabilityReport` membaca `visits`/`visit_treatments` → kosong untuk admin karena RLS. **Perbaiki di KV0.**
- ❌ Salah: `BottomNav.jsx` admin **tidak** mengarah ke `/admin/pembayaran` (admin → `/admin/laporan`; resepsionis → `/resepsionis/pembayaran`, rute ada). **Jangan diubah.**
- ⚠️ Usang: "belum ada penggajian" — K5 sudah ada (skema 3 opsi, potong modal, diskon proporsional, slip, finalisasi). Keuangan v2 **memperluas K5**, bukan membuat ulang. Piutang paket sudah ada di K3 (`cicilan_jatuh_tempo`, `ringkasan_piutang_rencana`).
- ⚠️ Belum terbukti: "biaya tercatat di 3 tempat → double counting". **Selidiki dulu di KV3** (apakah `material_purchases` sudah membuat baris `expenses`, bagaimana `overhead_costs` dipakai `treatment_cost_snapshot`), tuliskan temuan + usulan di laporan sebelum mengubah apa pun.

## 2.3 Paket

### KV0 · Perbaikan laporan profitabilitas admin
- RPC `report_profitability_summary(p_start date, p_end date)` (admin & dokter): per tindakan/kategori → jumlah, total harga jual, total bahan, total overhead, total modal, margin, margin %; plus total. Sumber `treatment_cost_snapshot` ⨝ `visit_treatments` ⨝ `treatments` ⨝ `visits` (bukan dihapus, tanggal kunjungan dalam rentang WIB). Tanpa PHI.
- `ProfitabilityReport.jsx` + `costingService` memakai RPC ini (perilaku lama untuk dokter boleh tetap via RPC juga). Vitest + tes PGlite.

### KV1 · Uang masuk, tutup kasir harian, piutang (Modul A)
- **Buku uang masuk** `payment_receipts` (fondasi cash-basis): satu baris per kejadian uang masuk — `clinic_id, payment_id, amount_idr (>0), method, received_at, received_by, source ('kasir'|'koreksi')`. Diisi **pemicu** pada `payments` saat insert/update: selisih kenaikan `least(jumlah_bayar, total_bayar)` dicatat sebagai satu penerimaan (jumlah tidak boleh turun kecuali lewat koreksi tercatat). Backfill sekali untuk pembayaran lama (`received_at = tanggal_pembayaran`). Klien hanya baca (dokter? tidak perlu; resepsionis & admin baca nominal/metode/tanggal saja, tanpa nama pasien untuk admin).
- `cashier_shifts` (tutup kasir): `shift_date, opened_by, closed_by, opening_cash_idr, expected_cash_idr, actual_cash_idr, variance_idr, expected_qris_idr, expected_transfer_idr, status ('buka'|'ditutup'), notes`. Nilai *expected* dihitung server dari `payment_receipts` hari itu per metode (`cash`/`qris`/`transfer`). RPC `buka_kasir`, `tutup_kasir(p_actual_cash, p_catatan)` (resepsionis/admin); selisih ≠ 0 wajib catatan; satu shift buka per klinik per hari; terkunci setelah ditutup (koreksi hanya admin + audit log).
- RPC `report_ar_aging(p_as_of date)` (admin: agregat; resepsionis: boleh daftar per pasien untuk penagihan): piutang = `total_bayar − uang masuk` untuk pembayaran `pending/partial`, **ditambah** sisa termin paket K3 yang jatuh tempo; bucket `0–30, 31–60, 61–90, >90` hari dari tanggal tagihan/jatuh tempo; **collection ratio** periode = uang masuk ÷ tagihan bersih.
- UI: `CashierClosingModal.jsx` (resepsionis/admin), `AccountsReceivableTab.jsx` (bucket + tombol pengingat `wa.me` manual untuk resepsionis).
- Uji wajib: DP lalu pelunasan menghasilkan 2 penerimaan; tutup kasir menghitung per metode; selisih tanpa catatan ditolak; aging & ratio dengan angka manual.

### KV2 · Payroll cash-basis, fee bertingkat, bonus tim/manager/recall (Modul B) — memperluas K5
- `users.is_medical_director boolean default false` + indeks unik parsial satu per klinik; RPC admin `set_penanggung_jawab_medis(p_user_id)` (harus dokter klinik sendiri, audit log).
- Profil K5 ditambah: `fee_basis ('cash_collected' default | 'production')`, `discount_policy ('shared_net' default | 'clinic_absorbs')`; `default_fee_type` ditambah `nominal_per_recall`.
- **Cash-basis:** untuk setiap penerimaan pada periode, porsi `p = amount / total_bayar` pembayaran itu; setiap baris tindakan kunjungan mendapat `net × p`, `bahan × p`, `lab × p`, `overhead × p` (lab = order lab K4 kunjungan itu, dibagi proporsional subtotal seperti K5). Bagian `biaya_tambahan` yang dialokasikan ke termin paket (K3 `treatment_plan_installment_payments`, tidak di-void) **tidak** dihitung sebagai baris kunjungan; uang paket dihitung terpisah: alokasi termin pada periode → fee untuk **dokter paket** (`treatment_plan_cases.doctor_id`), basis = `amount − lab paket × amount / total_agreed` (lab paket = order lab yang `treatment_plan_stage_id`-nya tahap paket itu). Tidak boleh ada rupiah yang dihitung dua kali.
- `staff_fee_tiers` (`staff_profile_id, tier_order, min_net_idr, max_net_idr null, fee_percent`) — **progresif** atas total basis `persen_net` default staf pada periode (contoh: 0–45 jt = 25%, di atas 45 jt = 35% hanya untuk kelebihannya). Override per tindakan/kategori K5 tetap didahulukan dan tidak ikut tier.
- `clinic_bonus_rules` (`rule_type ('manager_target_percent'|'team_over_target_share'|'recall_arrival_flat'), target_threshold_idr, bonus_rate, eligible_categories text[], split_method ('equal'|'weighted'), is_active`): manager = dokter `is_medical_director` mendapat `rate% × total uang masuk` bila uang masuk periode ≥ target; tim = `rate% × (uang masuk − target)` dibagi rata/berbobot ke kategori yang berhak; recall = nominal per **pasien recall yang benar-benar datang** (kunjungan `completed`) untuk resepsionis penanganannya. **Selidiki dulu** tabel recall yang ada (`recall_*` di migrasi Recall Fase 1–3) untuk menentukan "datang karena recall" dan siapa penanganannya; usulkan kolom (mis. `visits.recall_handled_by`) di laporan sebelum dibuat.
- `hitung_payroll_periode` & `payroll_rincian` diganti lewat **migrasi baru** (`create or replace`), menambah baris rincian bertipe bonus. **Tes K5 (`db:fase4`) harus tetap lulus tanpa diubah** (semua kunjungannya lunas dalam periode, jadi p = 1).
- Uji wajib memakai contoh slide: Behel 6 jt, DP 1,5 jt, 40% bruto → fee 600 rb; Crown 2,5 jt (lab 800 rb), dibayar 50% → 40% × (1,25 jt − 400 rb) = 340 rb; Scaling 300 rb diskon 10% → 40% × 270 rb = 108 rb; tier 25%/35% di 45 jt; bonus manager 2% target 80 jt; tim 10% kelebihan di atas 70 jt; recall Rp10.000/pasien datang.
- UI: perluas `StaffCompensationSettings` (basis fee, kebijakan diskon, tier, aturan bonus, pilih dokter PJ) dan `PayrollRunPage` (rincian per penerimaan & baris bonus).

### KV3 · Laba rugi klinik gigi & KPI (Modul C)
- Laporan temuan double-counting dulu (lihat §2.2), lalu perbaikan yang disetujui Ketua (mis. penandaan `expenses.sumber` untuk pembelian bahan).
- RPC admin `report_pnl(p_start, p_end)` berjenjang: uang masuk (vs tagihan/production) → − bahan − lab = laba kotor → − jasa medis dokter − gaji tim − bonus → − sewa & operasional = **laba bersih owner**. Sumber jelas per baris (dokumentasikan). Jasa medis & gaji dari `payroll_runs` periode yang **disetujui**; bila belum disetujui tampilkan "estimasi" berlabel.
- RPC `report_kpi(p_start, p_end)`: collection ratio (≥98%), rasio bahan (≤8%), lab (≤10%), SDM (≤45%), overhead (≤65%), case acceptance (paket K3 `disetujui/berjalan/selesai` ÷ paket non-draft, ≥80%), komposisi aging (0–30 > 75%). Nilai ambang = konstanta yang bisa diubah klinik (tabel pengaturan atau `clinic_settings`).
- UI: tab **"Laba Rugi & KPI"** di `LaporanPage.jsx` dengan lampu hijau/kuning/merah + penjelasan singkat tiap KPI ("acuan umum, sesuaikan dengan klinik").

### KV4 · Simulator skema gaji & audit acak 5 rekam medis (Modul D)
- `PayrollSimulator.jsx` (admin): 100% di klien, membandingkan 2 skema (mis. bagi hasil 40% vs gaji 5 jt + 25%/35% bertingkat) pada skenario Sepi/Sedang/Rame yang terisi dari rata-rata uang masuk 6 bulan (`report_pnl`) dan bisa diedit; tampilkan pendapatan dokter vs laba owner. Label "simulasi".
- Audit acak: `clinical_audits` (`clinic_id, period_month, visit_id, auditor_id, checklist jsonb, skor smallint, catatan, status`), **hanya dokter `is_medical_director`** yang bisa membaca/menulis (data klinis → RLS restrictive dokter; admin hanya agregat skor per bulan). RPC `pilih_audit_acak(p_period)` memilih 5 kunjungan `completed` acak periode itu (idempoten per bulan, bukan kunjungan dokter PJ sendiri bila ada pilihan lain). Checklist: diagnosis sesuai tindakan, ada consent untuk tindakan berisiko, rencana perawatan disetujui pasien, dokumentasi lengkap. `ClinicalAuditWidget.jsx`.

## 2.4 Gerbang mutu Bagian 2 (tiap paket)
- Backend: tes PGlite baru + seluruh tes lama lulus (daftar di §2.0), `db:smoke` lulus.
- Frontend: `npm run lint -w @dentiva/clinic`, Vitest relevan, `npm run build -w @dentiva/clinic` lulus.
- Tangkapan layar terang & gelap, desktop 1440 & mobile 375 untuk setiap layar baru, dibuka & diperiksa.
- Serah terima `docs/tim/serah-terima/KV<n>.md`: desain tabel/RPC, keputusan yang Anda ambil sendiri (dengan alasan), hasil tes (angka), pertanyaan untuk Ketua.
- Diff hanya: `apps/clinic/src/**`, berkas **baru** di `supabase/migrations/`, `supabase/tests/**`, baris `scripts` `package.json`, `docs/tim/serah-terima/**`.

## 3. Laporan ke pemilik (setiap selesai satu paket)
Ringkas: paket, commit, cabang, hasil tes (jumlah lulus/gagal), lokasi tangkapan layar, apa yang belum, pertanyaan untuk Ketua. Ketua meninjau, menggabungkan, dan mengatur deploy — Anda tidak men-deploy.
