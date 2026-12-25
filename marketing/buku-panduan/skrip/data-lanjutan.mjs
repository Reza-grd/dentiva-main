/** Tambahan data karangan untuk layar manajer, resepsionis, kasir, booking, antrean, SATUSEHAT, dan Eira. */
const HARI_INI = "2026-12-16", CLINIC = "00000000-0000-4000-8000-000000000101", [ADMIN, DOKTER, RESEP] = [1, 2, 3].map((n) => `00000000-0000-4000-8000-00000000000${n}`);
const id = (g, n) => `${g}-0000-4000-8000-${String(n).padStart(12, "0")}`;
const geser = (s, n) => { const d = new Date(`${s}T00:00:00Z`); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
const nama = { [ADMIN]: "drg. Rina Pratiwi", [DOKTER]: "drg. Andi Wijaya", [RESEP]: "Maya Lestari" };
const OBAT = (n) => id("55555555", 500 + n);
const PROFIL = [
  { id: id("a4a4a4a4", 1), user_id: DOKTER, full_name: "drg. Andi Wijaya", staff_category: "dokter", compensation_scheme: "fee_plus_gaji", base_salary_idr: 3000000, default_fee_value: 40 },
  { id: id("a4a4a4a4", 2), user_id: RESEP, full_name: "Maya Lestari", staff_category: "resepsionis", compensation_scheme: "gaji_saja", base_salary_idr: 3500000, default_fee_value: 0 },
  { id: id("a4a4a4a4", 3), user_id: null, full_name: "Sari Wulandari", staff_category: "perawat", compensation_scheme: "gaji_saja", base_salary_idr: 3200000, default_fee_value: 0 },
].map((x) => ({ clinic_id: CLINIC, fixed_allowance_idr: x.staff_category === "dokter" ? 0 : 300000, modal_deduction_mode: "bahan_dan_lab", default_fee_type: "persen_net", min_revenue_threshold_idr: 0, fee_basis: "cash_collected", discount_policy: "shared_net", nominal_per_recall_idr: 0, is_active: true, created_at: "2026-01-05T00:00:00Z", updated_at: "2026-01-05T00:00:00Z", ...x }));

export function tambahDb(db) {
  const T = (n) => db.treatments.find((x) => x.nama_treatment === n).id;
  const nov = db.payroll_items[0], RUN = nov.payroll_run;
  const lain = PROFIL.slice(1).map((s, i) => ({ ...nov, id: id("a2a2a2a2", 2 + i), staff_profile_id: s.id, staff_name_snapshot: s.full_name, staff_category_snapshot: s.staff_category, compensation_scheme_snapshot: s.compensation_scheme, base_salary_idr: s.base_salary_idr, fixed_allowance_idr: s.fixed_allowance_idr,
    patient_count: 0, treatment_count: 0, gross_revenue_idr: 0, total_modal_deducted_idr: 0, net_fee_basis_idr: 0, total_fee_idr: 0, auto_bonus_idr: 0, net_payout_idr: s.base_salary_idr + s.fixed_allowance_idr }));
  const jm = (a, k) => a.reduce((s, x) => s + (x[k] || 0), 0);
  const total = (a, r) => ({ ...r, clinic_id: CLINIC, total_base_salary_idr: jm(a, "base_salary_idr") + jm(a, "fixed_allowance_idr"), total_fee_idr: jm(a, "total_fee_idr"), total_bonus_idr: 0, total_deduction_idr: 0, grand_total_idr: jm(a, "net_payout_idr"), calculated_at: "2026-12-01T02:00:00Z", created_at: "2026-12-01T02:00:00Z", expense_id: null });
  const itNov = [{ ...nov, auto_bonus_idr: 0 }, ...lain];
  db.payroll_items = itNov;
  db.payroll_runs = [total(itNov, RUN)];
  db.staff_compensation_profiles = PROFIL.map((x) => ({ ...x }));
  db.staff_treatment_fee_rules = [{ id: id("a5a5a5a5", 1), clinic_id: CLINIC, staff_profile_id: PROFIL[0].id, treatment_id: T("Bleaching In-Office"), treatment_category: null, fee_type: "persen_net", fee_value: 30, modal_deduction_mode: "bahan_dan_lab", created_at: "2026-02-01T00:00:00Z" }];
  db.staff_fee_tiers = []; db.clinic_bonus_rules = [];
  db.treatment_materials = [["Tambal Komposit Kelas I", 5, 0.4, 5], ["Tambal Komposit Kelas I", 6, 0.1, 0], ["Tambal Komposit Kelas I", 8, 1, 0], ["Scaling & Polishing", 8, 1, 0], ["Pencabutan Gigi Sederhana", 7, 1, 0], ["Pencabutan Gigi Sederhana", 8, 1, 0]]
    .map(([t, b, q, w], i) => ({ id: id("b2b2b2b2", i + 1), clinic_id: CLINIC, treatment_id: T(t), material_id: OBAT(b), qty_rata2: q, wajib: true, wastage_percent: w, catatan: "", created_at: `2026-01-1${i}T00:00:00Z` }));
  for (const b of db.master_bahan) Object.assign(b, { satuan_beli: b.satuan_dasar === "gram" ? "tube" : "kotak", faktor_konversi: b.satuan_dasar === "gram" ? 4 : 100 });
  db.material_batches = db.master_bahan.map((b, i) => ({ id: id("b3b3b3b3", i + 1), clinic_id: CLINIC, material_id: b.id, no_batch: `B-2611-${i + 1}`, tanggal_masuk: "2026-11-20", tanggal_kadaluarsa: i === 5 ? "2027-01-10" : "2027-10-01", qty_awal: b.stok_saat_ini + 10, qty_sisa: b.stok_saat_ini, harga_satuan: b.harga_rata2 }));
  db.material_purchases = [];
  const G = (n, b, tipe, jml, seb, jam, ref, cat) => ({ id: id("b4b4b4b4", n), clinic_id: CLINIC, material_id: OBAT(b), tipe, jumlah: jml, stok_sebelum: seb, stok_sesudah: seb + jml, harga_saat_itu: db.master_bahan[b - 1].harga_rata2, referensi_tipe: ref, catatan: cat, created_at: jam });
  db.stok_movements = [G(1, 5, "masuk", 8, 20.42, "2026-12-10T03:00:00Z", "purchase", "Pembelian dari Dental Supply Contoh"), G(2, 5, "keluar", -0.42, 28.42, "2026-12-11T08:40:00Z", "visit_treatment", "Tambal Komposit Kelas II"), G(3, 6, "keluar", -0.1, 9.1, "2026-12-14T03:10:00Z", "visit_treatment", "Tambal Komposit Kelas I"), G(4, 8, "opname", -4, 184, "2026-12-15T09:00:00Z", "opname", "Selisih hitung bulanan")];
  db.stok_opname = [{ id: id("b5b5b5b5", 1), clinic_id: CLINIC, tanggal: "2026-12-15", material_id: OBAT(8), stok_sistem: 184, stok_fisik: 180, selisih: -4, catatan: "Hitung bulanan", dilakukan_oleh: ADMIN, created_at: "2026-12-15T09:00:00Z" }];
  db.overhead_costs = [["Sewa ruko", "Sewa", 6000000], ["Listrik dan air", "Utilitas", 1500000], ["Internet", "Utilitas", 400000], ["Kebersihan", "Operasional", 800000], ["Penyusutan alat", "Alat", 1300000]].map(([n, k, j], i) => ({ id: id("b6b6b6b6", i + 1), clinic_id: CLINIC, nama_biaya: n, kategori: k, jumlah_bulanan: j, aktif: true, catatan: "", created_at: "2026-01-05T00:00:00Z" }));
  db.overhead_monthly_target = [{ id: id("b7b7b7b7", 1), clinic_id: CLINIC, periode: "2026-12-01", total_overhead_bulanan: 10000000, total_bobot_estimasi: 200, overhead_per_unit_bobot: 50000 }];
  db.expenses = [["2026-12-01", "Sewa", "Sewa ruko Desember", 6000000, "Pemilik ruko", "SW-12"], ["2026-12-03", "Utilitas", "Listrik dan air", 1450000, "", ""], ["2026-12-10", "Bahan & Alat Habis Pakai", "Resin komposit dan bonding", 1650000, "Dental Supply Contoh", "DS-0318"], ["2026-12-12", "Pemeliharaan", "Servis dental unit", 750000, "Teknisi Contoh", "TK-044"], ["2026-12-15", "Lab Gigi", "Order LAB-202612-0001", 850000, "Lab Gigi Contoh Bandung", "LG-120"]]
    .map(([t, k, d, j, p, n], i) => ({ id: id("b8b8b8b8", i + 1), clinic_id: CLINIC, tanggal_expense: t, kategori: k, deskripsi: d, jumlah: j, pemasok: p, nomor_nota: n, sumber: "manual", bukti_url: null, recorded_by: ADMIN, created_at: `${t}T04:00:00Z` }));
  const SH = (n, t, x) => ({ id: id("b9b9b9b9", n), clinic_id: CLINIC, shift_date: t, opened_by: RESEP, opened_at: `${t}T01:00:00Z`, closed_by: null, closed_at: null, window_start: `${t}T01:00:00Z`, window_end: null, opening_cash_idr: 500000, expected_cash_idr: null, actual_cash_idr: null, variance_idr: null, expected_non_tunai_per_metode: {}, status: "buka", notes: null, ...x });
  db.cashier_shifts = [SH(1, HARI_INI, {}), SH(2, "2026-12-15", { status: "ditutup", closed_by: RESEP, closed_at: "2026-12-15T10:00:00Z", window_end: "2026-12-15T10:00:00Z", expected_cash_idr: 1250000, actual_cash_idr: 1240000, variance_idr: -10000, expected_non_tunai_per_metode: { qris: 1850000, debit_card: 900000 }, notes: "Kurang kembalian Rp 10.000" }),
    SH(3, "2026-12-14", { status: "ditutup", closed_by: RESEP, closed_at: "2026-12-14T10:00:00Z", expected_cash_idr: 980000, actual_cash_idr: 980000, variance_idr: 0, expected_non_tunai_per_metode: { qris: 1200000 } })];
  db.payment_receipts = [["cash", 300000], ["qris", 350000], ["cash", 450000], ["debit_card", 550000]].map(([m, a], i) => ({ id: id("babababa", i + 1), clinic_id: CLINIC, payment_id: db.payments[0].id, amount_idr: a, metode_pembayaran: m, received_at: `${HARI_INI}T02:${10 + i}:00Z`, received_by: RESEP }));
  const BK = (n, nm, tgl, jam, st, kel, x = {}) => ({ id: id("bcbcbcbc", n), clinic_id: CLINIC, dokter_id: DOKTER, visit_id: null, requested_date: tgl, requested_time: `${jam}:00`, patient_name: nm, patient_phone: `0812000000${40 + n}`, complaint: kel, status: st, reference_code: `BK-CTH${n}`, created_at: `${HARI_INI}T01:0${n}:00Z`, note: null, ...x });
  db.booking_requests = [BK(1, "Nadia Permata", "2026-12-17", "09:00", "pending", "Ingin membersihkan karang gigi"), BK(2, "Fajar Nugroho", HARI_INI, "13:00", "pending", "Gigi berlubang"), BK(3, "Tono Hartono", "2026-12-18", "10:30", "confirmed", "Kontrol tambalan"), BK(4, "Wulan Sari", "2026-12-16", "08:00", "rejected", "", { note: "Klinik penuh" })];
  db.queue_display_links = [{ id: id("bdbdbdbd", 1), clinic_id: CLINIC, label: "TV ruang tunggu", token_hint: "a1b2", created_at: "2026-11-20T02:00:00Z", last_seen_at: `${HARI_INI}T02:38:00Z`, revoked_at: null }];
  db.satusehat_organizations = []; db.satusehat_locations = []; db.satusehat_outbox = [];
  db.audit_logs = [["akses_rekam_medis", "lihat", "dokter", "LOW", DOKTER, db.patients[0]], ["payments", "UPDATE", "resepsionis", "LOW", RESEP, null], ["users", "UPDATE", "admin", "HIGH", ADMIN, null], ["treatments", "UPDATE", "admin", "MEDIUM", ADMIN, null], ["akses_rekam_medis", "cetak", "dokter", "LOW", DOKTER, db.patients[2]]]
    .map(([mo, a, r, k, u, ps], i) => ({ id: id("bebebebe", i + 1), clinic_id: CLINIC, timestamp: `${HARI_INI}T02:${35 - i * 4}:00Z`, module: mo, action: a, user_role: r, risk_level: k, user_id: u, ip_address: "10.0.0.xxx", patient_id: ps?.id || null, _a: { full_name: nama[u], email: "" }, _p: ps }));
  db.notifikasi = [["pesan", "Stok bonding menipis", "Tolong tambah saat belanja besok.", RESEP, ADMIN, "admin"], ["pesan", "Rapat singkat pukul 16.00", "Di ruang tunggu setelah pasien terakhir.", ADMIN, null, null]].map(([j, jd, is, dari, ke, pr], i) => ({ id: id("bfbfbfbf", i + 1), clinic_id: CLINIC, jenis: j, judul: jd, isi: is, tautan: null, pengirim_id: dari, penerima_id: ke, penerima_role: pr, created_at: `${HARI_INI}T01:${50 - i * 10}:00Z` }));
  db.clinics = [{ id: CLINIC, slug: "klinik-senyum-sehat", name: "Klinik Gigi Senyum Sehat", kode_wa: "KGSS" }];
  db.tier_weights = [["1", 1], ["2", 1.5], ["3", 2.5]].map(([t, b]) => ({ tier: t, label: `Tier ${t}`, bobot: b, clinic_id: CLINIC }));
  db.clinic_subscriptions = [{ id: id("cacacaca", 1), clinic_id: CLINIC, status: "active", current_period_end: "2027-06-30T16:59:59Z", plan: { id: "plan-pro", name: "Pro", price_monthly: 599000, max_users: 10, max_patients: 5000, features: { whatsapp_reminders: true, custom_reports: true, ai_assistant: true, satusehat_sync: true } } }];
  db.ai_knowledge = []; db.ai_actions = [];
  return db;
}

export function sambungLanjutan(db, t, r) {
  const bahan = () => db.master_bahan.find((x) => x.id === r.material_id) || null;
  if (["treatment_materials", "stok_movements", "stok_opname", "material_purchases"].includes(t)) return { ...r, master_bahan: bahan(), users: { full_name: nama[r.dilakukan_oleh] || nama[ADMIN] } };
  if (t === "staff_treatment_fee_rules") return { ...r, treatment: db.treatments.find((x) => x.id === r.treatment_id) };
  if (t === "expenses") return { ...r, recorded_by_user: { full_name: nama[r.recorded_by] || nama[ADMIN] } };
  if (t === "booking_requests") return { ...r, dokter: { full_name: "drg. Andi Wijaya", gelar_depan: null } };
  if (t === "audit_logs") return { ...r, actor: r._a, patient: r._p && { nama_lengkap: r._p.nama_lengkap, no_rm: r._p.no_rm } };
  if (t === "notifikasi") return { ...r, pengirim: { full_name: nama[r.pengirim_id], role: r.pengirim_id === ADMIN ? "admin" : "resepsionis" }, dibaca: [] };
  return null;
}

const dokterBooking = (terisi) => [{ id: DOKTER, name: "drg. Andi Wijaya", specialization: "Konservasi Gigi", schedules: [1, 2, 3, 4, 5, 6].map((h) => ({ hari: h, mulai: "08:00", selesai: "16:00", menit: 30 })), penuh: [], terisi }];

/** Mengembalikan undefined bila rpc/tabel tidak dikenal di sini. */
export function jawabLanjutan(db, { rpc, a, masuk, omzet, estimasi }) {
  const lunas = db.payments.filter((x) => x.status_pembayaran !== "cancelled"), jm = (b, k) => b.reduce((s, x) => s + Number(x[k] || 0), 0);
  if (rpc === "ringkasan_pembayaran") return { jumlah: lunas.length, dibatalkan: 0, tagihan_aktif: jm(lunas, "total_bayar"), diterima: jm(lunas, "jumlah_bayar"), piutang: jm(lunas, "total_bayar") - jm(lunas, "jumlah_bayar") };
  if (rpc === "rencana_untuk_kasir") return db.treatment_plan_cases.filter((c) => c.patient_id === a.p_patient_id).map((c) => ({ ...c, total_paid_idr: jm(db.treatment_plan_installments.filter((i) => i.case_id === c.id), "amount_paid_idr"), stages: db.treatment_plan_stages.filter((x) => x.case_id === c.id), installments: db.treatment_plan_installments.filter((i) => i.case_id === c.id) }));
  if (rpc === "report_ar_aging") {
    const L = db.payments.filter((x) => x.status_pembayaran === "pending" || x.status_pembayaran === "partial").map((x) => { const p = db.patients.find((q) => q.id === x.patient_id); return { sumber: "tagihan", ref_id: x.id, patient_id: p.id, nama_pasien: masuk === "admin" ? null : p.nama_lengkap, no_rm: masuk === "admin" ? null : p.no_rm, no_wa: masuk === "admin" ? null : p.no_wa, referensi: x.invoice_number, tanggal_acuan: x.tanggal_pembayaran, umur_hari: 2, bucket: "0-30", total_tagihan_idr: x.total_bayar, sudah_bayar_idr: x.jumlah_bayar, sisa_piutang_idr: x.total_bayar - x.jumlah_bayar }; });
    const s = jm(L, "sisa_piutang_idr"), k = (n, b) => ({ jumlah: n, total_idr: b });
    return { as_of: HARI_INI, ringkasan: { total_piutang_idr: s, total_piutang_tagihan_idr: s, total_piutang_cicilan_idr: 0, jumlah_item: L.length, total_tagihan_periode_idr: 3500000, total_uang_masuk_periode_idr: 3500000 - s, collection_ratio_persen: +(((3500000 - s) / 3500000) * 100).toFixed(1) }, buckets: { "0-30": k(L.length, s), "31-60": k(0, 0), "61-90": k(0, 0), ">90": k(0, 0) }, daftar_piutang: masuk === "admin" ? [] : L };
  }
  if (rpc === "report_pnl") {
    const m = omzet(a.p_start, a.p_end), tagihan = Math.round(m * 1.03 / 5000) * 5000, bahan = Math.round(m * 0.07 / 1000) * 1000, lab = 2350000, laba1 = m - bahan - lab, fee = Math.round((m - bahan - lab) * 0.36 / 1000) * 1000, gaji = 10300000, ops = 8200000, bersih = laba1 - fee - gaji - ops, ps = (x) => +((x / m) * 100).toFixed(1);
    return { periode: { start_date: a.p_start, end_date: a.p_end }, pendapatan: { uang_masuk_idr: m, total_tagihan_idr: tagihan, selisih_tagihan_vs_kas_idr: tagihan - m }, hpp: { bahan_idr: bahan, basis_bahan: "snapshot_tindakan", lab_gigi_idr: lab, total_hpp_idr: bahan + lab }, laba_kotor_idr: laba1, laba_kotor_persen: ps(laba1), sdm: { jasa_medis_dokter_idr: fee, gaji_tim_idr: gaji, bonus_penyesuaian_idr: 0, total_sdm_idr: fee + gaji, basis_sdm: "estimasi_payroll_draft", is_estimasi: true },
      operasional: { total_operasional_idr: ops, per_kategori: [{ kategori: "Sewa", total_idr: 6000000, jumlah_idr: 6000000 }, { kategori: "Utilitas", total_idr: 1450000, jumlah_idr: 1450000 }, { kategori: "Pemeliharaan", total_idr: 750000, jumlah_idr: 750000 }] }, laba_bersih_owner_idr: bersih, margin_bersih_persen: ps(bersih), memo: { pembelian_stok_bahan_idr: 1650000, pengeluaran_gaji_idr: 0, payroll_draft_idr: 0, order_lab_belum_dicatat_idr: 0 }, catatan_basis: [] };
  }
  if (rpc === "report_kpi") {
    const I = (kode, label, nilai, target, arah, lampu, penjelasan) => ({ kode, label, nilai_persen: nilai, target_persen: target, arah, status_lampu: lampu, penjelasan, catatan_acuan: "Acuan umum klinik gigi" });
    return { periode: { start_date: a.p_start, end_date: a.p_end }, ambang: { collection_ratio_min_pct: 98, bahan_ratio_max_pct: 8, lab_ratio_max_pct: 10, sdm_ratio_max_pct: 45, total_overhead_max_pct: 65, paket_disetujui_min_pct: 80, paket_selesai_min_pct: 75 }, is_sdm_estimasi: true, ringkasan_paket: {}, ringkasan_piutang: {},
      indikator: [I("collection_ratio", "Rasio uang masuk", 97.1, 98, "min", "kuning", "Uang diterima dibanding total tagihan"), I("bahan_ratio", "Biaya bahan", 7, 8, "max", "hijau", "Biaya bahan dibanding uang masuk"), I("lab_ratio", "Biaya lab gigi", 5.4, 10, "max", "hijau", "Biaya lab dibanding uang masuk"), I("paket_disetujui", "Paket perawatan disetujui", 72, 80, "min", "kuning", "Paket disetujui dibanding paket yang ditawarkan")] };
  }
  if (rpc === "report_profitability_summary") {
    const D = [["Scaling & Polishing", 34, 15000], ["Tambal Komposit Kelas I", 21, 26000], ["Pencabutan Gigi Sederhana", 12, 13000], ["Perawatan Saluran Akar", 7, 85000]].map(([n, q, b]) => { const t = db.treatments.find((x) => x.nama_treatment === n), jual = q * t.harga, bh = q * b, ov = q * 50000, md = bh + ov; return { treatment_id: t.id, nama_treatment: n, kategori: t.kategori, jumlah_transaksi: q, total_kuantitas: q, total_harga_jual_idr: jual, total_bahan_idr: bh, total_overhead_idr: ov, total_modal_idr: md, total_margin_idr: jual - md, margin_persen: +(((jual - md) / jual) * 100).toFixed(1) }; });
    const p = jm(D, "total_harga_jual_idr"), md = jm(D, "total_modal_idr");
    return { periode: {}, ringkasan: { total_transaksi: jm(D, "jumlah_transaksi"), total_kuantitas: jm(D, "total_kuantitas"), total_pendapatan_idr: p, total_bahan_idr: jm(D, "total_bahan_idr"), total_overhead_idr: jm(D, "total_overhead_idr"), total_modal_idr: md, total_margin_idr: p - md, margin_persen: +(((p - md) / p) * 100).toFixed(1) }, per_tindakan: D };
  }
  if (rpc === "get_booking_page") return { ok: true, clinic: { name: "Klinik Gigi Senyum Sehat", phone: "081200000090", address: "Jl. Contoh Riau No. 18", city: "Bandung" }, today: HARI_INI, doctors: dokterBooking(["2026-12-17 09:00", "2026-12-17 10:30"]) };
  if (rpc === "submit_booking_request") return { ok: true, reference_code: "BK-CTH9", code: "BK-CTH9" };
  if (rpc === "get_queue_display") return { ok: true, clinic_name: "Klinik Gigi Senyum Sehat", date: HARI_INI, hours: { open: "08:00", close: "16:00" }, visits: [[1, "B. S.", "08:30", "completed"], [2, "S. R.", "10:00", "ongoing"], [3, "D. A.", "11:00", "waiting"], [4, "R. P.", "13:00", "waiting"], [5, "H. G.", "14:00", "waiting"]].map(([no, i, t, s]) => ({ no, initials: i, doctor: "drg. Andi Wijaya", time: t, status: s, kid: false })) };
  if (rpc === "create_queue_display_link") return { token: "contohcontohcontohcontohcontohcontohco" };
  if (rpc === "kode_klinik_saya") return "KGSS";
  if (rpc === "ai_status") return { paket: "Pro", tersedia_di_paket: true, aktif: true, kuota_bulanan: 300, terpakai_bulan_ini: 42 };
  if (rpc === "ai_staff_chat_status") return { peran: masuk, aktif: true, tersedia_di_paket: true, kuota_bulanan: 300, terpakai_bulan_ini: 42, batas_harian: 30, terpakai_hari_ini: 3 };
  if (rpc === "ringkasan_audit_klinis_admin" || rpc === "general_consent_aktif") return rpc === "general_consent_aktif" ? null : undefined;
  if (rpc === "audit_logs_halaman") return { baris: db.audit_logs.map((x) => sambungLanjutan(db, "audit_logs", x)), total: db.audit_logs.length };
  if (rpc === "sesi_saya") return [{ id: "s1", perangkat: "Chrome di Windows", sesi_ini: true, aal: "aal2", ip_tersamar: "10.0.0.x", terakhir_aktif: `${HARI_INI}T02:39:00Z` }, { id: "s2", perangkat: "Chrome di Android", sesi_ini: false, aal: "aal1", ip_tersamar: "10.0.0.x", terakhir_aktif: "2026-12-15T11:20:00Z" }];
  if (rpc === "cicilan_jatuh_tempo") return [];
  if (rpc === "queue_today") return db.visits.filter((v) => v.tanggal_kunjungan === HARI_INI).map((v) => ({ nomor: v.queue_number, jam: v.jam_kunjungan, dokter: "drg. Andi Wijaya", status: v.status }));
  if (rpc === "ringkasan_piutang_rencana") return { paket_aktif: 1, paket_selesai: 0, nilai_paket_aktif_idr: 4500000, terbayar_idr: 1500000, sisa_piutang_idr: 3000000, piutang_jatuh_tempo_idr: 0 };
  if (rpc === "estimasi_fee_saya") return masuk === "resepsionis" ? { ...estimasi, compensation_scheme: "gaji_saja", patient_count: 0, treatment_count: 0, gross_revenue_idr: 0, estimated_fee_idr: 0, base_salary_idr: 3800000 } : estimasi;
  if (rpc === "hitung_payroll_periode") {
    const run = { id: id("a1a1a1a1", 2), clinic_id: CLINIC, period_month: a.p_period_month, status: "draft", approved_at: null, paid_at: null, notes: null, expense_id: null, created_at: `${HARI_INI}T02:40:00Z`, calculated_at: `${HARI_INI}T02:40:00Z` };
    const it = db.payroll_items.slice(0, 3).map((x, i) => ({ ...x, id: id("a2a2a2a2", 20 + i), payroll_run_id: run.id, payroll_run: run, ...(i ? {} : { patient_count: 4, treatment_count: 4, gross_revenue_idr: estimasi.gross_revenue_idr, net_fee_basis_idr: estimasi.estimated_fee_idr / 0.4, total_modal_deducted_idr: estimasi.gross_revenue_idr - estimasi.estimated_fee_idr / 0.4, total_fee_idr: estimasi.estimated_fee_idr, net_payout_idr: 3000000 + estimasi.estimated_fee_idr }) }));
    Object.assign(run, { total_base_salary_idr: jm(it, "base_salary_idr") + jm(it, "fixed_allowance_idr"), total_fee_idr: jm(it, "total_fee_idr"), total_bonus_idr: 0, total_deduction_idr: 0, grand_total_idr: jm(it, "net_payout_idr") });
    db.payroll_runs.unshift(run); db.payroll_items.push(...it); return { jumlah_staf: 3, run_id: run.id };
  }
  if (rpc === "daftar_order_lab_admin") return db.dental_lab_orders.map((o) => ({ ...o, lab_name: db.dental_labs.find((l) => l.id === o.lab_id).name }));
  return undefined;
}

/** Jawaban Eira karangan (server AI tidak pernah dihubungi). */
export function jawabEira(b, role) {
  const status = { paket: "Pro", tersedia_di_paket: true, aktif: true, kuota_bulanan: 300, terpakai_bulan_ini: 43 };
  if (b.mode === "info") return null;
  if (b.mode === "brief" || b.mode === "staff_brief") return { generated_at: new Date("2026-12-16T02:00:00Z").toISOString(), cached: true, stale: false, brief: role === "admin"
    ? { ringkasan: "Pendapatan Desember berjalan stabil. Satu bahan perlu dipesan minggu ini.", poin: [{ tingkat: "baik", judul: "Pendapatan stabil", isi: "Rata-rata harian mirip bulan lalu.", aksi: "laporan" }, { tingkat: "perhatian", judul: "Bonding hampir habis", isi: "Sisa 9 ml, di bawah batas 10 ml.", aksi: "stok" }], saran: "Pesan bonding sebelum akhir pekan." }
    : { ringkasan: "Lima pasien terjadwal hari ini dan satu tagihan belum lunas.", poin: [{ tingkat: "baik", judul: "Jadwal terisi rapi", isi: "Tidak ada jam yang bentrok.", aksi: "jadwal" }, { tingkat: "perhatian", judul: "1 tagihan belum lunas", isi: "Periksa di menu Pembayaran.", aksi: "pembayaran" }], saran: "Periksa permintaan booking untuk besok." } };
  if (b.mode === "staff_chat") return { answer: "Buka menu **Pembayaran**, lalu tab **Siap Ditagih**. Klik **Buat Tagihan** pada pasien yang sudah selesai dirawat.", usage_id: "u2", status };
  if (b.mode?.startsWith("agent_")) return null;
  return { answer: "Saya siapkan catatan pengeluaran listrik Rp 1.250.000 untuk 16 Desember 2026. Periksa dulu, lalu pilih **Setujui** bila sudah benar.", tools: [], usage_id: "u1", cached: false, references: 0, status,
    actions: [{ id: "act-1", jenis: "pengeluaran_catat", pratinjau: { judul: "Catat pengeluaran listrik Rp 1.250.000", risiko: "rendah", rincian: ["Kategori: Utilitas", "Tanggal: 16 Desember 2026", "Jumlah: Rp 1.250.000"], peringatan: [] }, bisa_batal: true }] };
}
