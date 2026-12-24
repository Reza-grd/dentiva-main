/**
 * Klinik contoh "Klinik Gigi Senyum Sehat" — SELURUH DATA KARANGAN, tidak ada server.
 * Tabel disimpan di memori dan menjawab permintaan PostgREST aplikasi (saring, urut, tambah, ubah, hapus),
 * jadi tombol Simpan/Kunci di aplikasi benar-benar berjalan saat gambar layar diambil.
 */
import { tambahDb, jawabLanjutan, sambungLanjutan } from "./data-lanjutan.mjs";
import { feeTindakan, feeCicilan } from "./hitung-fee.mjs";
export const HARI_INI = "2026-12-16"; // Rabu
export const WAKTU = "2026-12-16T09:40:00+07:00";
export const CLINIC = "00000000-0000-4000-8000-000000000101";
const ADMIN = "00000000-0000-4000-8000-000000000001", DOKTER = "00000000-0000-4000-8000-000000000002", RESEP = "00000000-0000-4000-8000-000000000003", PERAWAT = "00000000-0000-4000-8000-000000000004";
export const ORANG = { ADMIN, DOKTER, RESEP };
const id = (g, n) => `${g}-0000-4000-8000-${String(n).padStart(12, "0")}`;
const geser = (s, n) => { const d = new Date(`${s}T00:00:00Z`); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
const acak = (b) => () => { b |= 0; b = (b + 0x6d2b79f5) | 0; let t = Math.imul(b ^ (b >>> 15), 1 | b); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const rentang = (a, b) => { const o = []; for (let s = a; s <= b; s = geser(s, 1)) o.push(s); return o; };

const T = {};
const treatments = [
  ["Konsultasi & Pemeriksaan", "Umum", 100000, 20], ["Scaling & Polishing", "Preventif", 350000, 45], ["Tambal Komposit Kelas I", "Konservasi", 450000, 60],
  ["Tambal Komposit Kelas II", "Konservasi", 550000, 60], ["Perawatan Saluran Akar", "Endodonti", 1500000, 90], ["Mahkota Zirconia", "Prostodonti", 3000000, 60],
  ["Pencabutan Gigi Sederhana", "Bedah Mulut", 300000, 30], ["Bleaching In-Office", "Estetika", 2500000, 90], ["Aplikasi Fluoride", "Preventif", 150000, 20],
].map(([n, k, h, d], i) => (T[n] = { id: id("22222222", 201 + i), clinic_id: CLINIC, kode_treatment: `TRT-${String(i + 1).padStart(3, "0")}`, nama_treatment: n, kategori: k, harga: h, harga_dasar: h, durasi_menit: d, deskripsi: "", is_active: true, tier: 1, created_at: "2026-01-05T00:00:00Z" }));

const users = [
  { id: ADMIN, full_name: "drg. Rina Pratiwi", role: "admin", email: "manajer@kliniksenyum.example" },
  { id: DOKTER, full_name: "drg. Andi Wijaya", role: "dokter", email: "dokter@kliniksenyum.example", spesialisasi: "Konservasi Gigi", nomor_str: "STR-CONTOH-0002", is_medical_director: true },
  { id: RESEP, full_name: "Maya Lestari", role: "resepsionis", email: "resepsionis@kliniksenyum.example" },
].map((x) => ({ clinic_id: CLINIC, is_active: true, no_telepon: "081200000000", spesialisasi: null, nomor_str: null, ...x }));

const P = (n, nama, jk, lahir, alamat, x = {}) => ({ id: id("11111111", 100 + n), clinic_id: CLINIC, no_rm: `RM-2026-${String(n).padStart(4, "0")}`, no_rm_lama: null, nama_lengkap: nama, jenis_kelamin: jk,
  tanggal_lahir: lahir, umur: 2026 - Number(lahir.slice(0, 4)), no_wa: `0812000000${String(n).padStart(2, "0")}`, alamat, alamat_detail: alamat, nik: "", nik_ibu: "", golongan_darah: "O", alergi_obat: "", riwayat_penyakit: "",
  status: "active", total_visits: 2, last_visit: HARI_INI, total_spent: 850000, wa_consent: true, pekerjaan: "", created_at: `2026-0${1 + (n % 9)}-10T08:00:00Z`, deleted_at: null, ...x });
const patients = [
  P(1, "Budi Santoso", "Laki-laki", "1990-04-12", "Jl. Contoh Melati No. 12, Bandung"),
  P(2, "Siti Rahmawati", "Perempuan", "1995-08-21", "Jl. Contoh Anggrek No. 5, Bandung", { golongan_darah: "A", alergi_obat: "Amoksisilin", riwayat_penyakit: "Asma" }),
  P(3, "Dewi Anggraini", "Perempuan", "1988-01-30", "Jl. Contoh Kenanga No. 41, Bandung"),
  P(4, "Rizky Pratama", "Laki-laki", "2001-06-09", "Jl. Contoh Dahlia No. 77, Bandung"),
  P(5, "Hendra Gunawan", "Laki-laki", "1979-11-02", "Jl. Contoh Mawar No. 9, Bandung"),
  P(6, "Lina Marlina", "Perempuan", "1992-03-17", "Jl. Contoh Teratai No. 20, Bandung"),
  P(7, "Agus Setiawan", "Laki-laki", "1985-12-05", "Jl. Contoh Cempaka No. 3, Bandung", { wa_consent: false }),
];
const [BUDI, SITI, DEWI, RIZKY, HENDRA, LINA, AGUS] = patients;
export const PASIEN = { BUDI, SITI, DEWI, RIZKY, HENDRA, LINA, AGUS };

const V = (n, p, tgl, jam, status, keluhan, x = {}) => ({ id: id("33333333", 300 + n), clinic_id: CLINIC, patient_id: p.id, dokter_id: DOKTER, asisten_id: null, tanggal_kunjungan: tgl, jam_kunjungan: `${jam}:00`,
  visit_number: 1, keluhan, diagnosa: "", kode_icd10: "", pemeriksaan_fisik: "", terapi: "", catatan_dokter: "", status, queue_number: n < 10 ? n : 1, is_locked: false, deleted_at: null, created_at: `${tgl}T01:0${n % 10}:00Z`, updated_at: `${tgl}T01:0${n % 10}:00Z`, ...x });
const visits = [
  V(1, BUDI, HARI_INI, "08:30", "completed", "Karang gigi terasa kasar, gusi mudah berdarah", { diagnosa: "Gingivitis kronis", kode_icd10: "K05.1", terapi: "Scaling dan polishing rahang atas dan bawah", visit_number: 2 }),
  V(2, SITI, HARI_INI, "10:00", "scheduled", "Gigi geraham bawah kanan ngilu saat minum dingin", { visit_number: 2 }),
  V(3, DEWI, HARI_INI, "11:00", "scheduled", "Kontrol setelah perawatan saluran akar", { visit_number: 3 }),
  V(4, RIZKY, HARI_INI, "13:00", "scheduled", "Gigi geraham bungsu kiri bawah sakit"),
  V(5, HENDRA, HARI_INI, "14:00", "scheduled", "Ingin membersihkan karang gigi"),
  V(20, SITI, "2026-06-10", "10:30", "completed", "Kontrol rutin dan pembersihan karang gigi", { diagnosa: "Kalkulus supragingiva", kode_icd10: "K03.6", terapi: "Scaling dan polishing rahang atas dan bawah", is_locked: true }),
  V(21, BUDI, "2026-06-15", "09:00", "completed", "Kontrol rutin", { diagnosa: "Gingivitis kronis", kode_icd10: "K05.1", terapi: "Scaling dan polishing", is_locked: true }),
  V(22, DEWI, "2026-12-02", "11:00", "completed", "Gigi geraham kiri bawah nyeri berdenyut", { diagnosa: "Pulpitis ireversibel gigi 36", kode_icd10: "K04.0", terapi: "Perawatan saluran akar gigi 36, kunjungan pertama", is_locked: true }),
  V(23, DEWI, "2026-12-09", "11:00", "completed", "Kontrol, tidak ada keluhan", { diagnosa: "Pulpitis ireversibel gigi 36", kode_icd10: "K04.0", terapi: "Pengisian saluran akar gigi 36", visit_number: 2, is_locked: true }),
  V(24, DEWI, "2026-12-23", "11:00", "scheduled", "Pasang mahkota gigi 36", { visit_number: 4 }),
  V(25, LINA, "2026-12-14", "09:30", "completed", "Tambalan gigi depan lepas", { diagnosa: "Karies dentin gigi 11", kode_icd10: "K02.1", terapi: "Tambal komposit gigi 11" }),
  V(26, AGUS, "2026-12-11", "15:00", "completed", "Gigi berlubang sering terselip makanan", { diagnosa: "Karies dentin gigi 26", kode_icd10: "K02.1", terapi: "Tambal komposit kelas II gigi 26" }),
  V(27, HENDRA, "2026-12-08", "10:00", "completed", "Gigi goyang ingin dicabut", { diagnosa: "Periodontitis kronis gigi 31", kode_icd10: "K05.3", terapi: "Pencabutan gigi 31", is_locked: true }),
];
const VT = (n, v, t, gigi, x = {}) => ({ id: id("99999999", n), clinic_id: CLINIC, visit_id: v, treatment_id: T[t].id, tooth_number: gigi, quantity: 1, harga_satuan: T[t].harga, subtotal: T[t].harga, notes: null, petugas_id: null, mulai_pada: null, selesai_pada: null, alat_medis: null, ...x });
const vid = (n) => id("33333333", 300 + n);
const visit_treatments = [VT(1, vid(1), "Scaling & Polishing", ""), VT(2, vid(20), "Scaling & Polishing", ""), VT(3, vid(21), "Scaling & Polishing", ""), VT(4, vid(22), "Perawatan Saluran Akar", "36"),
  VT(6, vid(25), "Tambal Komposit Kelas I", "11"), VT(7, vid(26), "Tambal Komposit Kelas II", "26"), VT(8, vid(27), "Pencabutan Gigi Sederhana", "31")];
const B = (n, v, p, total, bayar, tgl, x = {}) => ({ id: id("44444444", 400 + n), clinic_id: CLINIC, visit_id: vid(v), patient_id: p.id, invoice_number: `INV-${tgl.replaceAll("-", "")}-${String(n).padStart(3, "0")}`, subtotal_treatments: total, total_treatment: total,
  biaya_tambahan: 0, diskon: 0, total_bayar: total, jumlah_bayar: bayar, kembalian: 0, metode_pembayaran: "qris", status_pembayaran: bayar >= total ? "paid" : bayar ? "partial" : "pending", tanggal_pembayaran: tgl, processed_by: RESEP, created_at: `${tgl}T03:00:00Z`, ...x });
const payments = [B(1, 1, BUDI, 350000, 350000, HARI_INI), B(2, 20, SITI, 350000, 350000, "2026-06-10"), B(3, 22, DEWI, 1500000, 1500000, "2026-12-02"), B(4, 25, LINA, 450000, 0, "2026-12-14"), B(5, 26, AGUS, 550000, 550000, "2026-12-11"), B(6, 27, HENDRA, 300000, 300000, "2026-12-08")];

const OB = (n, nama, sat, stok, harga, x = {}) => ({ id: id("55555555", 500 + n), clinic_id: CLINIC, kode_bahan: `BHN-${n}`, nama_bahan: nama, kategori: "Obat", satuan_dasar: sat, stok_saat_ini: stok, stok_minimum: 10, harga_rata2: harga, harga_jual: harga, is_active: true, dosis_default: null, tanggal_kadaluarsa: "2027-10-01", ...x });
const master_bahan = [OB(1, "Amoksisilin 500 mg", "kapsul", 120, 1500), OB(2, "Asam Mefenamat 500 mg", "tablet", 90, 1200), OB(3, "Parasetamol 500 mg", "tablet", 150, 800), OB(4, "Klorheksidin 0,2%", "botol", 24, 32000),
  OB(5, "Resin Komposit A2", "gram", 28, 42000, { kategori: "Bahan" }), OB(6, "Bonding Agent Universal", "ml", 9, 65000, { kategori: "Bahan" }), OB(7, "Lidokain 2% + Epinefrin", "ampul", 60, 11000, { kategori: "Bahan" }), OB(8, "Sarung Tangan Nitril M", "pasang", 180, 1800, { kategori: "Alat Habis Pakai" })];

const K1 = id("71717171", 1);
const treatment_plan_cases = [{ id: K1, clinic_id: CLINIC, patient_id: DEWI.id, doctor_id: DOKTER, title: "Perawatan saluran akar dan mahkota gigi 36", category: "prostodonti", status: "berjalan", total_estimated_idr: 4750000, discount_idr: 250000, total_agreed_idr: 4500000,
  payment_scheme: "cicilan", consent_id: null, notes: "", created_by: DOKTER, created_at: "2026-12-02T04:00:00Z", updated_at: "2026-12-09T04:00:00Z" }];
const tahap = (n, title, t, biaya, status, x = {}) => ({ id: id("72727272", n), clinic_id: CLINIC, case_id: K1, stage_order: n, title, tooth_numbers: ["36"], treatment_id: T[t]?.id ?? null, estimated_cost_idr: biaya, status, visit_id: null, target_date: null, completed_at: null, notes: "", ...x });
const treatment_plan_stages = [tahap(1, "Perawatan saluran akar", "Perawatan Saluran Akar", 1500000, "selesai", { visit_id: vid(23), target_date: "2026-12-09", completed_at: "2026-12-09T05:00:00Z" }),
  tahap(2, "Persiapan dan cetak mahkota", "Konsultasi & Pemeriksaan", 250000, "dijadwalkan", { target_date: HARI_INI }), tahap(3, "Pasang mahkota", "Mahkota Zirconia", 3000000, "rencana", { target_date: "2026-12-23" })];
const termin = (n, jatuh, bayar) => ({ id: id("73737373", n), clinic_id: CLINIC, case_id: K1, stage_id: null, installment_no: n, label: `Termin ${n}`, amount_due_idr: 1500000, amount_paid_idr: bayar, due_date: jatuh, dibatalkan: false, status: bayar ? "lunas" : "belum_bayar", paid_at: bayar ? `${jatuh}T05:00:00Z` : null });
const treatment_plan_installments = [termin(1, "2026-12-02", 1500000), termin(2, "2027-01-02", 0), termin(3, "2027-02-02", 0)];

const dental_labs = [{ id: id("81818181", 1), clinic_id: CLINIC, name: "Lab Gigi Contoh Bandung", contact_person: "Bagian Order", phone: "081200000091", address: "Jl. Contoh Industri No. 8, Bandung", default_turnaround_days: 5, notes: "", is_active: true },
  { id: id("81818181", 2), clinic_id: CLINIC, name: "Dental Art Contoh", contact_person: "", phone: "", address: "", default_turnaround_days: 7, notes: "", is_active: true }];
const O = (n, p, jenis, gigi, status, siap, x = {}) => ({ id: id("82828282", n), clinic_id: CLINIC, order_number: `LAB-202612-${String(n).padStart(4, "0")}`, patient_id: p.id, doctor_id: DOKTER, visit_id: null, treatment_plan_stage_id: null, lab_id: dental_labs[0].id, prosthesis_type: jenis, tooth_numbers: gigi,
  material: "Zirconia", shade_guide: "A2", instructions: "Kontak proksimal rapat, oklusi ringan", attachment_media_ids: [], status, sent_at: null, estimated_ready_date: siap, received_at: null, installed_at: null, next_visit_id: null, lab_cost_idr: 900000, is_paid_to_lab: false, expense_id: null, created_by: DOKTER, created_at: `2026-12-${String(9 + n).padStart(2, "0")}T03:00:00Z`, updated_at: `2026-12-${String(9 + n).padStart(2, "0")}T03:00:00Z`, ...x });
const dental_lab_orders = [
  O(1, LINA, "veneer", ["11"], "try_in", "2026-12-14", { material: "Lithium Disilicate (E.max)", sent_at: "2026-12-08T03:00:00Z", received_at: null, lab_cost_idr: 850000 }),
  O(2, HENDRA, "denture_partial", ["31"], "dikerjakan", "2026-12-15", { material: "Akrilik", sent_at: "2026-12-09T03:00:00Z", lab_cost_idr: 600000, lab_id: dental_labs[1].id }),
  O(3, DEWI, "crown", ["36"], "dikirim", "2026-12-20", { treatment_plan_stage_id: id("72727272", 3), visit_id: vid(23), next_visit_id: vid(24), sent_at: "2026-12-15T03:00:00Z" }),
];
const dental_lab_order_logs = [["draft", "2026-12-11T03:00:00Z", null], ["dikirim", "2026-12-15T03:00:00Z", "draft"]].map(([t, w, f], i) => ({ id: id("83838383", i + 1), clinic_id: CLINIC, order_id: id("82828282", 3), from_status: f, to_status: t, changed_by: i ? RESEP : DOKTER, notes: null, created_at: w }));

const RJ = (n, p, v, target, x = {}) => ({ id: id("91919191", n), clinic_id: CLINIC, patient_id: p.id, visit_id: v, dokter_id: DOKTER, keputusan: "perlu", interval_hari: 180, tanggal_target: target, wajib: false, tujuan: "Kontrol karang gigi", status: "menunggu", catatan: null, sumber: "sop", diputuskan_at: "2026-12-01T03:00:00Z", status_diubah_at: null, ...x });
const recall_jadwal = [RJ(1, BUDI, vid(21), "2026-12-22"), RJ(2, HENDRA, vid(27), "2026-12-18", { wajib: true, interval_hari: 7, tujuan: "Kontrol luka pencabutan gigi 31" }), RJ(3, AGUS, vid(26), "2026-12-25", { interval_hari: 14, tujuan: "Kontrol tambalan gigi 26" }),
  RJ(4, SITI, vid(20), "2026-12-07", { status: "terlewat" }), RJ(5, LINA, vid(25), null, { keputusan: "belum", interval_hari: null, tujuan: null }), RJ(6, DEWI, vid(23), "2027-03-09", { interval_hari: 90, tujuan: "Evaluasi perawatan saluran akar gigi 36" })];
const sop = [["Scaling & Polishing", 180, false, "Kontrol karang gigi"], ["Tambal Komposit Kelas I", 180, false, "Kontrol tambalan"], ["Tambal Komposit Kelas II", 180, false, "Kontrol tambalan"], ["Pencabutan Gigi Sederhana", 7, true, "Kontrol luka pencabutan"], ["Perawatan Saluran Akar", 7, true, "Kontrol perawatan saluran akar"]];
const recall_sop = sop.map(([t, h, w, tj], i) => ({ id: id("92929292", i + 1), clinic_id: CLINIC, treatment_id: T[t].id, perlu: true, interval_hari: h, wajib: w, tujuan: tj, updated_at: "2026-12-01T00:00:00Z", treatments: T[t] }));

const TPL = (n, title, kat, body, risks, alt) => ({ id: id("c0a5e000", n), clinic_id: null, title, treatment_category: kat, body_markdown: body, risks, alternatives: alt, is_active: true, created_at: "2026-12-01T00:00:00Z" });
const consent_templates = [
  TPL(1, "Pencabutan Gigi", "bedah", "Saya menyetujui tindakan pencabutan gigi sesuai penjelasan dokter, termasuk pemberian anestesi lokal.", ["Nyeri dan bengkak setelah tindakan", "Perdarahan", "Infeksi atau dry socket", "Mati rasa sementara pada bibir/lidah", "Fraktur akar atau gigi sebelah"], ["Perawatan saluran akar bila gigi masih dapat dipertahankan", "Tidak dilakukan tindakan (dengan risiko keluhan berlanjut)"]),
  TPL(2, "Perawatan Saluran Akar", "endodonti", "Saya menyetujui perawatan saluran akar yang dilakukan dalam beberapa kunjungan sesuai penjelasan dokter.", ["Nyeri setelah kunjungan", "Instrumen patah di dalam saluran akar"], ["Pencabutan gigi", "Tidak dilakukan tindakan (dengan risiko infeksi berlanjut)"]),
];

/* ── Fee: uang masuk Desember 2026 s.d. hari ini, dihitung dengan rumus yang sama dengan aplikasi ── */
const PERSEN = 40;
const baris = [
  ["2026-12-02", "Cicilan paket: Perawatan saluran akar dan mahkota gigi 36", feeCicilan({ cicilan: 1500000, nilaiPaket: 4500000, labPaket: 900000, persen: PERSEN })],
  ["2026-12-08", "Pencabutan Gigi Sederhana", feeTindakan({ harga: 300000, dibayar: 300000, bahan: 25000, persen: PERSEN })],
  ["2026-12-11", "Tambal Komposit Kelas II", feeTindakan({ harga: 550000, dibayar: 550000, bahan: 40000, persen: PERSEN })],
  ["2026-12-16", "Scaling & Polishing", feeTindakan({ harga: 350000, dibayar: 350000, bahan: 15000, persen: PERSEN })],
];
const jml = (a, k) => a.reduce((s, x) => s + (x[k] || 0), 0);
const hasil = baris.map((b) => b[2]);
const NOV = [["2026-11-05", "Scaling & Polishing", 350000, 15000], ["2026-11-12", "Tambal Komposit Kelas I", 450000, 32000], ["2026-11-19", "Perawatan Saluran Akar", 1500000, 85000], ["2026-11-26", "Tambal Komposit Kelas II", 550000, 40000]].map(([tgl, n, h, b]) => [tgl, n, feeTindakan({ harga: h, dibayar: h, bahan: b, persen: PERSEN })]);
const hn = NOV.map((x) => x[2]);
const RUN = { id: id("a1a1a1a1", 1), period_month: "2026-11-01", status: "dibayar", approved_at: "2026-12-01T03:00:00Z", paid_at: "2026-12-01T08:00:00Z", notes: null };
const payroll_items = [{ id: id("a2a2a2a2", 1), clinic_id: CLINIC, payroll_run_id: RUN.id, staff_profile_id: id("a4a4a4a4", 1), staff_name_snapshot: "drg. Andi Wijaya", staff_category_snapshot: "dokter", compensation_scheme_snapshot: "fee_plus_gaji", base_salary_idr: 3000000, fixed_allowance_idr: 0,
  patient_count: 4, treatment_count: 4, gross_revenue_idr: jml(hn, "net"), total_modal_deducted_idr: jml(hn, "bahan"), net_fee_basis_idr: jml(hn, "dasar"), total_fee_idr: jml(hn, "fee"), threshold_reached: true, manual_bonus_idr: 0, manual_deduction_idr: 0, net_payout_idr: 3000000 + jml(hn, "fee"), notes: null, payroll_run: RUN }];
const payroll_fee_details = NOV.map(([tgl, n, f], i) => ({ id: id("a3a3a3a3", i + 1), clinic_id: CLINIC, payroll_item_id: payroll_items[0].id, visit_id: null, visit_date: tgl, treatment_name: n, quantity: 1, harga_jual_net_idr: f.net, biaya_bahan_idr: f.bahan, biaya_lab_idr: f.lab || 0, biaya_overhead_idr: 0, basis_fee_idr: f.dasar, modal_mode_applied: "bahan_dan_lab", fee_type_applied: "persen_net", fee_rate_applied: PERSEN, fee_amount_idr: f.fee }));
const ESTIMASI = { period_month: "2026-12-01", compensation_scheme: "fee_plus_gaji", fee_basis: "cash_collected", discount_policy: "shared_net", patient_count: 4, treatment_count: 4, gross_revenue_idr: jml(hasil, "net"), estimated_fee_idr: jml(hasil, "fee"), estimated_bonus_idr: 0, min_revenue_threshold_idr: 0, threshold_reached: true, base_salary_idr: 3000000 };

const AUDIT = { period_month: "2026-12-01", sudah_ada: true, jumlah_dipilih: 5, items: [[SITI, vid(20), "2026-06-10", "selesai", 100], [DEWI, vid(22), "2026-12-02", "draft", null], [HENDRA, vid(27), "2026-12-08", "draft", null], [AGUS, vid(26), "2026-12-11", "draft", null], [LINA, vid(25), "2026-12-14", "draft", null]]
  .map(([p, v, t, s, k], i) => ({ id: id("b1b1b1b1", i + 1), visit_id: v, nama_pasien: p.nama_lengkap, no_rm: p.no_rm, tanggal_kunjungan: t, nama_dokter: "drg. Andi Wijaya", status: s, skor: k, checklist: k ? { diagnosis_sesuai_tindakan: true, consent_tindakan_berisiko: true, rencana_disetujui_pasien: true, dokumentasi_lengkap: true } : {}, catatan: "" })) };

export function buatDb() {
  return tambahDb(structuredClone({
    users, patients, visits, visit_treatments, payments, treatments, master_bahan, treatment_plan_cases, treatment_plan_stages, treatment_plan_installments, dental_labs, dental_lab_orders, dental_lab_order_logs, recall_jadwal, recall_sop, consent_templates, payroll_items, payroll_fee_details,
    medical_history: [{ id: id("12121212", 2), patient_id: SITI.id, clinic_id: CLINIC, asma: true, alergi: true, alergi_detail: "Amoksisilin", konsumsi_obat: "Salbutamol hirup bila sesak", riwayat_lain: "" }],
    tooth_conditions: [[16, "MO", "amf"], [26, "DO", "cof"]].map(([n, sf, c], i) => ({ id: id("13131313", i + 1), patient_id: SITI.id, clinic_id: CLINIC, tooth_number: n, condition_type: "surface", surface: sf, condition_code: c, notes: null }))
      .concat([[38, "mis"], [48, "mis"]].map(([n, c], i) => ({ id: id("13131313", i + 5), patient_id: SITI.id, clinic_id: CLINIC, tooth_number: n, condition_type: "whole", surface: null, condition_code: c, notes: null }))),
    tanda_vital: [{ id: id("14141414", 1), patient_id: SITI.id, clinic_id: CLINIC, visit_id: vid(20), sistol: 118, diastol: 76, nadi: 78, pernapasan: 18, suhu: 36.5, kesadaran: 0, diukur_pada: "2026-06-10T03:35:00Z", diukur_oleh: DOKTER }],
    visit_diagnosa: [{ id: id("16161616", 1), visit_id: vid(20), jenis: "primer", kode_icd10: "K03.6", keterangan: "Kalkulus supragingiva", urutan: 1 }],
    medical_record_versions: [[1, "Scaling rahang atas", "Simpan rekam medis"], [2, "Scaling dan polishing rahang atas dan bawah", "Melengkapi rahang bawah"]].map(([v, tp, al]) => ({ id: id("18181818", v), clinic_id: CLINIC, visit_id: vid(20), version: v, keluhan: "Kontrol rutin dan pembersihan karang gigi", pemeriksaan_fisik: "", diagnosa: "Kalkulus supragingiva", terapi: tp, catatan_dokter: "", kode_icd10: "K03.6", change_reason: al, reason: al, changed_by: DOKTER, created_at: `2026-06-10T04:${10 * v}:00Z`, changed_at: `2026-06-10T04:${10 * v}:00Z`, change_summary: v === 1 ? "Catatan pertama" : "Terapi dilengkapi", users: { full_name: "drg. Andi Wijaya" } })),
    patient_referrals: [], wa_tautan_akun: [], satusehat_consents: [], data_subject_requests: [], visit_obat: [], informed_consents: [], patient_media: [], soap_templates: [], treatment_plans: [], clinical_data: [], periodontal_data: [], extra_oral_data: [], intra_oral_data: [], odontogram_meta: [], notifikasi: [], notifikasi_dibaca: [], booking_requests: [],
    expenses: [], cashier_shifts: [], doctor_schedules: [1, 2, 3, 4, 5, 6].map((h) => ({ id: id("15151515", h), clinic_id: CLINIC, dokter_id: DOKTER, hari: h, jam_mulai: "08:00:00", jam_selesai: "16:00:00", kapasitas_pasien_per_hari: 10, is_active: true, keterangan: "Praktik reguler", dokter: { id: DOKTER, full_name: "drg. Andi Wijaya", spesialisasi: "Konservasi Gigi" } })),
  }));
}

/* ── Mesin tabel sederhana ── */
let urut = 5000;
const satu = (a, k) => a.find((x) => x.id === k) || null;
function sambung(db, t, r) {
  const pasien = () => satu(db.patients, r.patient_id), dok = (k) => { const u = satu(db.users, k); return u && { id: u.id, full_name: u.full_name, spesialisasi: u.spesialisasi }; };
  if (t === "visits") return { ...r, patient: pasien(), dokter: dok(r.dokter_id), payments: db.payments.filter((x) => x.visit_id === r.id), visit_treatments: db.visit_treatments.filter((x) => x.visit_id === r.id).map((x) => sambung(db, "visit_treatments", x)) };
  if (t === "visit_treatments") return { ...r, treatment: satu(db.treatments, r.treatment_id), petugas: dok(r.petugas_id) };
  if (t === "payments") return { ...r, patient: pasien(), visit: satu(db.visits, r.visit_id) && { ...satu(db.visits, r.visit_id), dokter: dok(DOKTER) }, processed_by_user: dok(r.processed_by) };
  if (t === "treatment_plan_cases") return { ...r, stages: db.treatment_plan_stages.filter((x) => x.case_id === r.id), installments: db.treatment_plan_installments.filter((x) => x.case_id === r.id), patient: pasien() };
  if (t === "dental_lab_orders") return { ...r, lab: satu(db.dental_labs, r.lab_id), doctor: dok(r.doctor_id), patient: pasien(), next_visit: satu(db.visits, r.next_visit_id) };
  if (t === "treatment_plan_stages") return { ...r, treatment: satu(db.treatments, r.treatment_id) };
  return sambungLanjutan(db, t, r) || r;
}
function cocok(r, k, v) {
  let neg = false; if (v.startsWith("not.")) { neg = true; v = v.slice(4); }
  const i = v.indexOf("."), op = v.slice(0, i), a = v.slice(i + 1), x = r[k]; let h = true;
  if (op === "eq") h = String(x) === a; else if (op === "neq") h = String(x) !== a; else if (op === "gte") h = x != null && String(x) >= a; else if (op === "lte") h = x != null && String(x) <= a;
  else if (op === "gt") h = x != null && String(x) > a; else if (op === "lt") h = x != null && String(x) < a; else if (op === "is") h = a === "null" ? x == null : String(x) === a;
  else if (op === "in") h = a.slice(1, -1).split(",").map((s) => s.replaceAll('"', "")).includes(String(x));
  return neg ? !h : h;
}
const BUKAN = new Set(["select", "order", "limit", "offset", "or", "and", "on_conflict", "columns"]);
const saring = (rows, u, db) => rows.filter((r) => [...u.searchParams].every(([k, v]) => {
  if (BUKAN.has(k)) return true;
  if (db && k.startsWith("payments")) { const b = db.payments.filter((x) => x.visit_id === r.id); return k === "payments" ? !b.length : b.some((x) => cocok(x, k.split(".")[1], v)); }
  return k.includes(".") || cocok(r, k, v);
}));

const pendapatan = (s) => { const d = new Date(`${s}T00:00:00Z`).getUTCDay(); if (!d || s > HARI_INI) return { n: 0, rp: 0 }; const r = acak(Number(s.replaceAll("-", ""))); const n = 4 + Math.round(r() * 5); return { n, rp: Math.round((n * (420000 + r() * 160000)) / 5000) * 5000 }; };

export function jawab(db, { u, p, m, body, headers }) {
  const rpc = p.startsWith("/rest/v1/rpc/") ? p.slice(13) : null, a = body && typeof body === "object" ? body : {};
  const kini = () => new Date(new Date(WAKTU).getTime() + (urut++ - 5000) * 1000).toISOString();
  if (rpc) {
    const masuk = /-(admin|dokter|resepsionis)-/.exec(headers.authorization || "")?.[1] || null;
    const omzet = (x, y) => rentang(x || geser(HARI_INI, -30), y || HARI_INI).reduce((n, h) => n + pendapatan(h).rp, 0);
    const lanjut = jawabLanjutan(db, { rpc, a, masuk, omzet, estimasi: ESTIMASI }); if (lanjut !== undefined) return lanjut;
    if (rpc === "report_revenue_daily") return rentang(a.p_start || geser(HARI_INI, -30), a.p_end || HARI_INI).map((s) => ({ s, ...pendapatan(s) })).filter((x) => x.n).map((x) => ({ tanggal: x.s, total_revenue: x.rp, total_transactions: x.n }));
    if (rpc === "report_visit_counts") return rentang(a.p_start || geser(HARI_INI, -30), a.p_end || HARI_INI).map((s) => ({ tanggal: s, jumlah: pendapatan(s).n })).filter((x) => x.jumlah);
    if (rpc === "report_counts") return [{ patients_total: 412, patients_new: 18, visits_in_range: rentang(a.p_start || HARI_INI, a.p_end > HARI_INI ? HARI_INI : a.p_end || HARI_INI).reduce((n, s) => n + pendapatan(s).n, 0) }];
    if (rpc === "report_popular_treatments") return [["Scaling & Polishing", 34], ["Tambal Komposit Kelas I", 21], ["Konsultasi & Pemeriksaan", 18], ["Pencabutan Gigi Sederhana", 12], ["Perawatan Saluran Akar", 7]].map(([n, c]) => ({ treatment_id: T[n].id, nama_treatment: n, kategori: T[n].kategori, usage_count: c, total_revenue: c * T[n].harga }));
    if (rpc === "queue_today") return db.visits.filter((v) => v.tanggal_kunjungan === HARI_INI).map((v) => ({ id: v.id, queue_number: v.queue_number, jam_kunjungan: v.jam_kunjungan, dokter_name: "drg. Andi Wijaya", status: v.status }));
    if (rpc === "jadwal_terisi") return db.visits.filter((v) => v.status !== "cancelled" && v.tanggal_kunjungan >= a.p_dari && v.tanggal_kunjungan <= a.p_sampai).map((v) => ({ dokter_id: v.dokter_id, tanggal: v.tanggal_kunjungan, jam: v.jam_kunjungan, sumber: "kunjungan", ref_id: v.id }));
    if (rpc === "replace_visit_treatments") { db.visit_treatments = db.visit_treatments.filter((x) => x.visit_id !== a.p_visit_id).concat((a.p_treatments || []).map((t) => ({ id: id("99999999", urut++), clinic_id: CLINIC, visit_id: a.p_visit_id, ...t }))); return null; }
    if (rpc === "simpan_diagnosa_kunjungan") { db.visit_diagnosa = db.visit_diagnosa.filter((x) => x.visit_id !== a.p_visit_id).concat((a.p_daftar || []).map((d, i) => ({ id: id("16161616", urut++), visit_id: a.p_visit_id, urutan: i + 1, ...d }))); return db.visit_diagnosa.filter((x) => x.visit_id === a.p_visit_id); }
    if (rpc === "replace_tooth_conditions") { db.tooth_conditions = db.tooth_conditions.filter((x) => x.patient_id !== a.p_patient_id).concat((a.p_conditions || []).map((c) => ({ id: id("13131313", urut++), patient_id: a.p_patient_id, clinic_id: CLINIC, notes: null, surface: null, ...c }))); return null; }
    if (rpc === "simpan_consent_v2") { const c = a.p || {}; const r = { id: id("17171717", urut++), clinic_id: CLINIC, versi: 3, doctor_name: "drg. Andi Wijaya", signed_at: kini(), created_at: kini(), content_hash: "contoh", ...c }; db.informed_consents.unshift(r); return r; }
    if (rpc === "verifikasi_consent") return { valid: true, utuh: true };
    if (rpc === "ringkasan_consent_pasien") return db.informed_consents.filter((c) => c.patient_id === a.p_patient_id);
    if (rpc === "recall_simpan_keputusan") { db.recall_jadwal = db.recall_jadwal.filter((x) => x.visit_id !== a.p_visit_id); const v = satu(db.visits, a.p_visit_id); const r = RJ(urut++, { id: v?.patient_id }, a.p_visit_id, a.p_interval_hari ? geser(v?.tanggal_kunjungan || HARI_INI, a.p_interval_hari) : null, { keputusan: a.p_keputusan, interval_hari: a.p_interval_hari, wajib: a.p_wajib, tujuan: a.p_tujuan, sumber: a.p_sumber }); db.recall_jadwal.push(r); return r; }
    if (rpc === "recall_daftar" || rpc === "recall_ringkasan") {
      const batas = geser(HARI_INI, 14), buka = (r) => r.keputusan === "perlu" && ["menunggu", "diingatkan", "dikonfirmasi"].includes(r.status);
      const tab = { jatuh_tempo: (r) => buka(r) && r.tanggal_target <= batas, mendatang: (r) => buka(r) && r.tanggal_target > batas, terlewat: (r) => r.status === "terlewat", minta_ganti: (r) => r.status === "minta_ganti", belum: (r) => r.keputusan === "belum", riwayat: (r) => ["dibooking", "selesai", "tidak_jadi"].includes(r.status) };
      const j = (k) => db.recall_jadwal.filter(tab[k]);
      if (rpc === "recall_ringkasan") return [{ jatuh_tempo: j("jatuh_tempo").length, wajib_jatuh_tempo: j("jatuh_tempo").filter((r) => r.wajib).length, terlewat: j("terlewat").length, minta_ganti: 0, belum: j("belum").length }];
      return j(a.p_tab).sort((x, y) => y.wajib - x.wajib || String(x.tanggal_target).localeCompare(String(y.tanggal_target))).map((r) => { const ps = satu(db.patients, r.patient_id), v = satu(db.visits, r.visit_id);
        return { ...r, no_rm: ps.no_rm, nama_lengkap: ps.nama_lengkap, no_wa: ps.no_wa, wa_consent: ps.wa_consent, tanggal_kunjungan: v?.tanggal_kunjungan, dokter_nama: "drg. Andi Wijaya", hari_lagi: r.tanggal_target ? Math.round((new Date(r.tanggal_target) - new Date(HARI_INI)) / 864e5) : null }; });
    }
    if (rpc === "recall_ubah_status") { const r = satu(db.recall_jadwal, a.p_id); if (r) { r.status = a.p_status; r.catatan = a.p_catatan; } return r; }
    if (rpc === "recall_candidates") return [];
    if (rpc === "order_lab_peringatan") return db.dental_lab_orders.filter((o) => ["dikirim", "dikerjakan", "revisi"].includes(o.status) && (o.estimated_ready_date <= geser(HARI_INI, 2))).map((o) => ({ order_id: o.id, order_number: o.order_number, patient_id: o.patient_id, lab_name: satu(db.dental_labs, o.lab_id)?.name, status: o.status, estimated_ready_date: o.estimated_ready_date, next_visit_id: o.next_visit_id, next_visit_date: satu(db.visits, o.next_visit_id)?.tanggal_kunjungan ?? null, terlambat: o.estimated_ready_date < HARI_INI, kritis: o.estimated_ready_date < HARI_INI }));
    if (rpc === "ubah_status_order_lab") { const o = satu(db.dental_lab_orders, a.p_order_id); if (o) { db.dental_lab_order_logs.push({ id: id("83838383", urut++), order_id: o.id, from_status: o.status, to_status: a.p_status, changed_by: DOKTER, notes: a.p_catatan, created_at: kini() }); o.status = a.p_status; } return o; }
    if (rpc === "estimasi_fee_saya") return ESTIMASI;
    if (rpc === "pilih_audit_acak") return AUDIT;
    if (rpc === "ringkasan_audit_klinis_admin") return { rentang_bulan: 6, dari_bulan: "2026-07-01", sampai_bulan: "2026-12-01", bulanan: [["2026-12-01", 100], ["2026-11-01", 90], ["2026-10-01", 80]].map(([b, s], i) => ({ period_month: b, jumlah_sampel: 5, jumlah_selesai: i === 0 ? 1 : 5, rata_rata_skor: s, kepatuhan_diagnosis_pct: 100, kepatuhan_consent_pct: s, kepatuhan_rencana_pct: 80, kepatuhan_dokumentasi_pct: s })) };
    if (["daftar_asisten_pendamping", "cicilan_jatuh_tempo", "rencana_untuk_kasir", "sesi_saya", "cari_pasien", "daftar_order_lab_admin", "riwayat_versi_kunjungan"].includes(rpc)) return [];
    return undefined;
  }
  if (!p.startsWith("/rest/v1/")) return undefined;
  let t = p.slice(9); if (t === "v_patient_summary") t = "patients";
  if (!db[t]) return undefined;
  const orang = /-(dokter|resepsionis)-/.exec(headers.authorization || "")?.[1];
  if (t === "payroll_items" && m === "GET" && orang) { const pr = id("a4a4a4a4", orang === "dokter" ? 1 : 2); return { rows: db[t].filter((r) => r.staff_profile_id === pr) }; }
  const wakil = (headers.prefer || "").includes("return=representation");
  if (m === "GET" || m === "HEAD") {
    let rows = saring(db[t], u, db);
    const or = u.searchParams.get("or"), il = or && or.match(/ilike\.%([^%]*)%/); if (il) { const q = il[1].toLowerCase(); rows = rows.filter((r) => `${r.nama_lengkap} ${r.no_rm} ${r.no_wa}`.toLowerCase().includes(q)); }
    for (const o of (u.searchParams.get("order") || "").split(",").filter(Boolean).reverse()) { const [k, arah] = o.split("."); rows = [...rows].sort((x, y) => { const c = String(x[k] ?? "").localeCompare(String(y[k] ?? ""), "id", { numeric: true }); return arah === "desc" ? -c : c; }); }
    const n = rows.length, off = Number(u.searchParams.get("offset") || 0), lim = Number(u.searchParams.get("limit") || 1000);
    return { __total: n, rows: rows.slice(off, off + lim).map((r) => sambung(db, t, r)) };
  }
  if (m === "POST") {
    const kunci = u.searchParams.get("on_conflict"), isi = (Array.isArray(body) ? body : [body]).map((r) => {
      const lama = kunci && db[t].find((x) => kunci.split(",").every((k) => k === "clinic_id" || x[k] === r[k]));
      if (lama) return Object.assign(lama, r);
      const b = { id: id("abababab", urut++), clinic_id: CLINIC, created_at: kini(), deleted_at: null, ...(t === "visits" ? { visit_number: db.visits.filter((v) => v.patient_id === r.patient_id).length + 1, is_locked: false, queue_number: 9 } : {}), ...(t === "patients" ? { no_rm: "RM-2026-0008" } : {}), ...(t === "dental_lab_orders" ? { order_number: `LAB-202612-${String(db[t].length + 1).padStart(4, "0")}`, status: "draft", doctor_id: DOKTER } : {}), ...r };
      if (t === "treatment_plan_cases") b.total_agreed_idr = Math.max((b.total_estimated_idr || 0) - (b.discount_idr || 0), 0);
      db[t].push(b); return b; });
    return { __status: 201, rows: wakil ? isi.map((r) => sambung(db, t, r)) : [] };
  }
  if (m === "PATCH") { const k = saring(db[t], u); k.forEach((r) => Object.assign(r, body)); return { rows: wakil ? k.map((r) => sambung(db, t, r)) : [] }; }
  if (m === "DELETE") { const k = saring(db[t], u); db[t] = db[t].filter((r) => !k.includes(r)); return { rows: wakil ? k : [] }; }
  return undefined;
}
