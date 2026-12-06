# Verifikasi Ketua — KMK HK.01.07/MENKES/1423/2022 vs Dentiva (6 Des 2026)

Sumber: PDF resmi dari JDIH (92 halaman), **Lampiran B, Rawat Jalan** (hal. 34–56), dicocokkan dengan `database.types.ts` di `ketua-K1` (dasar 4a76012 + migrasi `20261228100000`). Dokumen ini mengoreksi `kmk-1423-kesenjangan.md` (AG-C).

## 0. Koreksi atas analisis AG-C
1. **KMK tidak punya kolom Wajib/Opsional.** Kolom tabelnya: NO, VARIABEL, TIPE DATA, FORMAT/VALUE, DEFINISI OPERASIONAL, REFERENSI. Karena itu ketiga butir "Perlu dokumen" ditutup dengan catatan: semua variabel dianggap bagian dari data set. Yang benar-benar tidak relevan untuk klinik gigi diberi status N/A beserta alasannya.
2. **Skala nyeri dan risiko jatuh tidak tercantum** di Rawat Jalan bagian IV (hal. 40–41). Isi bagian itu hanya: anamnesis, gambar anatomi, keadaan umum (tingkat kesadaran EWS 0–5), vital sign (denyut jantung, pernapasan, sistol/diastol, suhu), dan pemeriksaan kepala sampai kaki (teks bebas "TAK/tidak diperiksa"). Statusnya diturunkan menjadi opsional (P3).
3. **Format kode identitas** (jenis kelamin 0–4, agama 1–8, pendidikan 0–8, pekerjaan 0–5, status nikah 1–4, wilayah Kemendagri, negara ISO 3166) cukup **dipetakan saat ekspor/FHIR**. UI tidak perlu diubah, kecuali kode wilayah yang butuh kolom kode.

## 1. Status per bagian (Rawat Jalan)

| Bagian KMK | Dentiva sekarang | Status | Prioritas |
|---|---|---|---|
| I. Nama, No RM, NIK, tempat/tgl lahir, JK, agama, alamat teks, desa/kec/kab/prov (nama), telp seluler, pendidikan, pekerjaan, status nikah | `patients.*` | Ada (pemetaan kode saat ekspor) | P2: fungsi pemetaan |
| I. Nama ibu kandung | tidak ada (`nik_ibu` hanya untuk bayi) | Tidak ada | **P1** |
| I. RT/RW, kode pos, negara, kode wilayah Kemendagri | tidak ada | Tidak ada | **P1** |
| I. Alamat domisili (bila beda KTP), telp rumah, no identitas WNA, suku, bahasa | sebagian (`identitas_alternatif_jenis`) | Sebagian | P2 |
| II. Cara pembayaran (JKN/Mandiri/Asuransi lain) | `patients.jaminan_kesehatan` | Ada (pemetaan saat ekspor) | P3 |
| III. General Consent (tgl/jam, persetujuan Ya/Tidak per butir, pelepasan informasi, keluarga yang boleh diberi info, TTD penanggung jawab + petugas) | tidak ada (`satusehat_consents` hanya untuk berbagi data, `wa_consent` hanya untuk WA) | **Tidak ada** | **P1** |
| IV.1 Keluhan, riwayat penyakit, alergi (jenis Obat/Makanan/Udara/Lain), riwayat pengobatan | `visits.keluhan`, `medical_history.*` | Sebagian: jenis alergi belum berkode | P2 |
| IV.2 Tingkat kesadaran (EWS 0–5) | tidak ada | Tidak ada | **P1** (masuk `tanda_vital`) |
| IV.2 Vital sign | `tanda_vital` (migrasi 20261228100000 + L12) | **Ada setelah rilis** | — |
| IV.2 Kepala s/d kaki (teks bebas) | ekstra/intra oral (bibir, gigi, lidah, langit-langit) | Sebagian: bagian non-oral bisa "tidak diperiksa" | P2 |
| IV.3–5 Psikologis, sosial ekonomi, spiritual | tidak ada | Tidak ada | P2 |
| V.1 Riwayat penggunaan obat | `medical_history.konsumsi_obat` | Ada | — |
| V.2–3 Rencana rawat, instruksi medik | `treatment_plans`, `visits.terapi` / `catatan_dokter` | Ada | — |
| V.4 Penunjang radiologi gigi (foto + interpretasi) | media pasien | Sebagian: interpretasi terstruktur | P2 |
| V.5 Diagnosis awal + akhir (primer/sekunder, ICD-10) | `visits.kode_icd10` tunggal + `diagnosa` teks | **Sebagian** | **P1** |
| V.6 Informed consent (dokter, petugas pendamping, tindakan, konsekuensi, setuju/**tolak**, tgl+jam penjelasan, TTD dokter, pasien/keluarga, **saksi 1 dan 2**) | `informed_consents`: satu saksi, tanpa status tolak, tanpa petugas pendamping | **Sebagian** | **P1** |
| V.7 Tindakan (ICD-9-CM, petugas, tanggal, **jam mulai/selesai**, alat, BMHP) | `visit_treatments` + `treatments.kode_icd9cm` + materials | Sebagian: petugas & jam belum ada | **P1** |
| V.7 Resep (ID resep, sediaan, jumlah, **rute, dosis, unit, frekuensi, aturan tambahan**, dokter, tgl/jam, **status**, BB/TB) | `visit_obat`: dosis, frekuensi, qty | **Sebagian** | **P1** |
| Rujukan | `patient_referrals` (+ `visit_id` lewat L12) | Ada | — |
| Skala nyeri, risiko jatuh | — | Tidak tercantum di bagian Rawat Jalan | P3 (opsional) |

## 2. Rekomendasi surat 01 (pernyataan variabel/metadata)
**Tunda tanda tangan** sampai rilis berikut ini aktif di produksi:
- L12;
- paket P1 (§3).

Setelah itu, P2 boleh dinyatakan sebagai "dalam pengembangan" di lampiran pernyataan, dengan catatan bahwa KMK sendiri tidak membedakan wajib dan opsional.

## 3. Paket P1 (migrasi Ketua → L13 Antigravity)
1. `patients`: tambah `nama_ibu_kandung`, `rt`, `rw`, `kode_pos`, `negara` (default 'ID'), serta `kode_provinsi`, `kode_kabupaten`, `kode_kecamatan`, `kode_desa` (Kemendagri).
2. `general_consents` (baru, per pasien, bisa diperbarui): tgl/jam, penanggung jawab + hubungan, butir persetujuan (jsonb Ya/Tidak), keluarga yang boleh diberi informasi, TTD penanggung jawab + petugas, hash isi. Pola RLS/hak kolom mengikuti `informed_consents`. Tidak terbatas pada dokter, karena resepsionis mengisinya saat pendaftaran.
3. `tanda_vital.kesadaran` smallint 0–5.
4. `visit_diagnosa` (baru): visit_id, jenis (`awal` | `primer` | `sekunder`), kode_icd10, keterangan. Maksimal satu primer per kunjungan. Pertahankan `visits.kode_icd10` sebagai kompatibilitas, diisi dari primer oleh trigger.
5. `informed_consents`: tambah `keputusan` (`setuju` | `tolak`), `konsekuensi`, `petugas_pendamping`, `dijelaskan_pada`, `witness2_name`, `witness2_signature_data`.
6. `visit_treatments`: tambah `petugas_id`, `mulai_pada`, `selesai_pada`, `alat_medis`.
7. `visit_obat`: tambah `nomor_resep` (per kunjungan), `sediaan`, `rute`, `unit_dosis`, `aturan_tambahan`, `status` (`pending` | `diberikan`), `diresepkan_pada`. Ditambah BB/TB pasien diambil dari `patients`.
