# Prompt Antigravity — LANJUTAN 2: hasil tinjauan Ketua atas A1–A3, KV0, KV1

> Salin seluruh blok di bawah ke Antigravity. Aturan §0, §0.9, dan §2.0 prompt GABUNGAN tetap berlaku.

---

## 1. Status tinjauan
- **B2–B5 + A1–A3 (`origin/antigravity/B2-B5` @ `07d6bea`): DISETUJUI.** Tangkapan layar B5 sudah konsisten (total Rp17.880.952). Jangan ubah cabang ini lagi, kecuali Ketua meminta.
- **KV0 (`c82bb27`): DISETUJUI.** RPC bersih (admin saja, agregat, tanpa PHI, filter tanggal kunjungan WIB).
- **KV1 (`2101d8e`): perlu 4 perbaikan** di bawah. Ketua menjalankan ulang tesnya: KV0 + KV1 + Fase 4 lulus 15/0, smoke 244/0. Desain sudah sesuai keputusan, tetapi ada celah logika yang tidak tertangkap tes.

Karena KV0/KV1 **belum pernah di-deploy**, Anda boleh langsung memperbaiki berkas `20261221090000_kv1_kasir_piutang.sql` (pengecualian dari aturan "jangan ubah migrasi lama", khusus berkas KV yang belum digabung).

## 2. Perbaikan wajib KV1 (setiap butir + tes PGlite yang awalnya gagal)

**F1 · Umur piutang dihitung dari tanggal yang salah**
`report_ar_aging` memakai `coalesce(p.tanggal_pembayaran, p.created_at)` sebagai tanggal acuan tagihan dan sebagai dasar "tagihan periode" untuk collection ratio. Padahal `save_visit_payment` menimpa `tanggal_pembayaran = now()` setiap kali pembayaran diperbarui (seperti temuan Peneliti 3). Akibatnya, tagihan sebagian yang dicicil ulang **kembali ke bucket 0–30** dan piutang lama tersembunyi.
- Pakai tanggal tagihan yang tidak berubah: `p.created_at` (WIB). Bila kolom tanggal kunjungan lebih tepat, boleh memakai `visits.tanggal_kunjungan` lewat join di dalam fungsi; jelaskan pilihan Anda.
- Tes: tagihan dibuat 40 hari lalu (status `partial`), hari ini ditambah pembayaran (masih `partial`) → tetap di bucket **31–60**.

**F2 · Piutang ganda: termin yang sudah ditagihkan pada tagihan belum lunas**
Sejak A2, kasir bisa memasukkan nominal termin ke `biaya_tambahan` tagihan **pending/partial**. Alokasi ke termin (K3) baru terjadi saat tagihan `paid`, sehingga sampai lunas nominal yang sama muncul **dua kali** di aging: di `piutang_tagihan` (sisa tagihan) dan di `piutang_cicilan` (termin belum bayar).
- Wajib: tidak ada rupiah yang terhitung dua kali. Pilih salah satu dan dokumentasikan di `KV1.md`:
  (a) tabel kecil penanda "termin sudah ditagihkan di tagihan X" (`payment_installment_claims`: `payment_id, installment_id, amount_idr`), ditulis RPC saat kasir menyimpan tagihan berisi termin dan dihapus atau dianggap selesai saat alokasi K3 terjadi atau tagihan dibatalkan. Aging mengurangi termin yang sudah diklaim dari `piutang_cicilan`.
  (b) cara lain yang sama kuat, **bukan** pencocokan teks `keterangan_tambahan`.
- UI kasir (A2) memanggil penanda ini bila memilih (a).
- Tes: tagihan pending berisi termin Rp1.500.000 → total piutang tidak bertambah Rp3.000.000, hanya Rp1.500.000.

**F3 · Shift kedua di hari yang sama menghitung ulang uang shift pertama**
Indeks unik hanya untuk `status = 'buka'`, jadi setelah shift pagi ditutup, shift sore bisa dibuka. `tutup_kasir` menjumlahkan **semua** `payment_receipts` sehari, sehingga uang pagi terhitung lagi dan selisih kas shift sore salah.
- Hitung penerimaan dalam jendela shift: dari `closed_at` shift sebelumnya pada tanggal yang sama (atau awal hari WIB bila ini shift pertama) sampai saat ditutup. Simpan `window_start`/`window_end` di baris shift agar bisa diaudit.
- Tes: shift pagi (uang tunai Rp200.000) ditutup → shift sore (tunai Rp300.000) → expected sore = modal sore + 300.000, bukan 500.000.

**F4 · Riwayat kas bisa hilang saat tagihan dihapus**
`payment_receipts.payment_id … on delete cascade` membuat penerimaan (termasuk yang sudah masuk shift yang ditutup) ikut terhapus bila tagihan dihapus.
- Periksa dulu apakah klien bisa menghapus `payments` (grant/policy/RPC). Lalu ganti FK menjadi `on delete no action`, supaya penghapusan klinik secara cascade tetap jalan dalam satu statement, sementara penghapusan satu tagihan yang punya penerimaan ditolak dengan pesan Indonesia: "Tagihan sudah menerima pembayaran; batalkan (status cancelled) agar tercatat sebagai koreksi."
- Tes: hapus tagihan yang sudah ada penerimaannya → ditolak. Hapus klinik sintetis → tetap berhasil.

Catatan kecil (tidak wajib): `buka_kasir` menerima `p_shift_date` bebas. Batasi ke hari ini atau kemarin (WIB) bila tidak ada kebutuhan lain.

Setelah F1–F4: jalankan **seluruh** tes lama + `db:kv0` + `db:kv1`, push, dan laporkan "KV1 revisi siap ditinjau" beserta tabel hasil seperti sebelumnya.

## 3. Lanjut paralel (sesuai §0.9, maks. 2 worktree, satu kunci berat)
- **Agen A (koordinator):** perbaikan F1–F4, lalu **UI KV0 + KV1**:
  - `ProfitabilityReport.jsx` memakai `report_profitability_summary`.
  - `CashierClosingModal.jsx`, `AccountsReceivableTab.jsx`, dengan pengingat `wa.me` manual dan tanpa data klinis.
  - Tangkapan layar dengan fixture yang konsisten (pelajaran A3): angka wajib saling cocok dan diperiksa.
- **Agen B:** backend **KV2** sesuai §2.3 + keputusan Ketua di LANJUTAN-1 (cash-basis dari `payment_receipts`, uang paket dari alokasi K3 tanpa hitung ganda, tier progresif, bonus manager/tim/recall, `is_medical_director`, atribusi recall). Mulai dari ujung `antigravity/KV-keuangan-v2` setelah F4 (FK) di-push, karena KV2 bergantung pada `payment_receipts`. Sebelum itu, kerjakan bagian yang tidak bergantung (flag dokter PJ, tabel tier & aturan bonus, kolom recall).
- Tes K5 `db:fase4` dan `db:recall`/`db:recall-wa` **tidak boleh diubah** dan harus tetap lulus.
