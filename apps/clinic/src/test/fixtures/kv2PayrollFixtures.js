/**
 * Fixture resmi bersama untuk KV2 (Penggajian Cash-Basis, Tier Progresif, Aturan Bonus,
 * Dokter PJ Medis, & Peringatan T3 Koreksi Lintas Periode).
 *
 * Verifikasi aritmetika 100% cocok:
 * - drg. Rina (PJ Medis, fee_plus_gaji, cash_collected, shared_net):
 *   * Gaji + Tunjangan : 5.000.000 + 500.000 = 5.500.000
 *   * Tier Progresif   : Tier 1 (0–45 jt @ 25% = 11.250.000) + Tier 2 (>45 jt: 10 jt @ 35% = 3.500.000) = 14.750.000
 *   * Bonus Otomatis   : PJ Medis 2% × 85 jt (1.700.000) + Bagi Hasil Tim (500.000) = 2.200.000
 *   * Bonus Manual     : 0 | Potongan Manual: 200.000
 *   * Dibayarkan       : 5.500.000 + 14.750.000 + 2.200.000 + 0 - 200.000 = 22.250.000
 *
 * - Sari (Resepsionis, fee_plus_gaji, cash_collected, nominal_per_recall = 10.000):
 *   * Gaji + Tunjangan : 3.000.000 + 0 = 3.000.000
 *   * Fee Recall       : 3 pasien recall datang × 10.000 = 30.000
 *   * Bonus Otomatis   : Bagi Hasil Tim (500.000) + Bonus Recall (30.000) = 530.000
 *   * Bonus Manual     : 100.000 | Potongan Manual: 0
 *   * Dibayarkan       : 3.000.000 + 30.000 + 530.000 + 100.000 - 0 = 3.660.000
 *
 * - TOTAL RUN (2026-12-01):
 *   * Gaji & Tunjangan : 5.500.000 + 3.000.000 = 8.500.000
 *   * Total Fee        : 14.750.000 + 30.000   = 14.780.000
 *   * Bonus Otomatis   : 2.200.000 + 530.000   = 2.730.000
 *   * Bonus Manual     : 0 + 100.000           = 100.000
 *   * Total Bonus      : 2.730.000 + 100.000   = 2.830.000
 *   * Potongan Manual  : 200.000 + 0           = 200.000
 *   * Grand Total      : 8.500.000 + 14.780.000 + 2.830.000 - 200.000 = 25.910.000 (= 22.250.000 + 3.660.000)
 */

export const CLINIC_ID_KV2 = 'e2000000-0000-4000-8000-000000000001';
export const PERIOD_MONTH_KV2 = '2026-12-01';

export const KV2_USERS = [
  {
    id: 'e2000000-0000-4000-8000-0000000000d1',
    full_name: 'drg. Rina',
    email: 'rina@klinik-kv2.test',
    role: 'dokter',
    status: 'active',
    is_medical_director: true,
  },
  {
    id: 'e2000000-0000-4000-8000-0000000000d2',
    full_name: 'drg. Bima',
    email: 'bima@klinik-kv2.test',
    role: 'dokter',
    status: 'active',
    is_medical_director: false,
  },
  {
    id: 'e2000000-0000-4000-8000-0000000000c1',
    full_name: 'Sari',
    email: 'sari@klinik-kv2.test',
    role: 'resepsionis',
    status: 'active',
    is_medical_director: false,
  },
];

export const KV2_PROFILES = [
  {
    id: 'e2000000-0000-4000-8000-000000000201',
    clinic_id: CLINIC_ID_KV2,
    user_id: KV2_USERS[0].id,
    full_name: 'drg. Rina',
    staff_category: 'dokter',
    compensation_scheme: 'fee_plus_gaji',
    base_salary_idr: 5000000,
    fixed_allowance_idr: 500000,
    modal_deduction_mode: 'bahan_dan_lab',
    default_fee_type: 'persen_net',
    default_fee_value: 25,
    min_revenue_threshold_idr: 0,
    fee_basis: 'cash_collected',
    discount_policy: 'shared_net',
    nominal_per_recall_idr: 0,
    is_active: true,
  },
  {
    id: 'e2000000-0000-4000-8000-000000000202',
    clinic_id: CLINIC_ID_KV2,
    user_id: KV2_USERS[2].id,
    full_name: 'Sari',
    staff_category: 'resepsionis',
    compensation_scheme: 'fee_plus_gaji',
    base_salary_idr: 3000000,
    fixed_allowance_idr: 0,
    modal_deduction_mode: 'bruto',
    default_fee_type: 'nominal_per_recall',
    default_fee_value: 10000,
    min_revenue_threshold_idr: 0,
    fee_basis: 'cash_collected',
    discount_policy: 'shared_net',
    nominal_per_recall_idr: 10000,
    is_active: true,
  },
];

export const KV2_FEE_TIERS_DOKTER = [
  {
    id: 'tier-kv2-1',
    clinic_id: CLINIC_ID_KV2,
    staff_profile_id: KV2_PROFILES[0].id,
    min_basis_idr: 0,
    max_basis_idr: 45000000,
    fee_percent: 25,
    tier_order: 1,
  },
  {
    id: 'tier-kv2-2',
    clinic_id: CLINIC_ID_KV2,
    staff_profile_id: KV2_PROFILES[0].id,
    min_basis_idr: 45000000,
    max_basis_idr: null,
    fee_percent: 35,
    tier_order: 2,
  },
];

export const KV2_BONUS_RULES = [
  {
    id: 'br-kv2-1',
    clinic_id: CLINIC_ID_KV2,
    staff_profile_id: KV2_PROFILES[0].id,
    rule_type: 'revenue_target_pct',
    target_idr: 80000000,
    bonus_value: 2,
    require_payment: true,
    eligible_categories: null,
    split_method: 'equal',
    is_active: true,
    notes: 'Bonus PJ Medis 2% omzet kas bila >= Rp 80 jt',
  },
  {
    id: 'br-kv2-2',
    clinic_id: CLINIC_ID_KV2,
    staff_profile_id: null,
    rule_type: 'profit_share_pct',
    target_idr: 70000000,
    bonus_value: 10,
    require_payment: true,
    eligible_categories: ['dokter', 'resepsionis'],
    split_method: 'equal',
    is_active: true,
    notes: 'Bagi hasil 10% kelebihan target tim dibagi rata',
  },
  {
    id: 'br-kv2-3',
    clinic_id: CLINIC_ID_KV2,
    staff_profile_id: null,
    rule_type: 'recall_arrival_flat',
    target_idr: 0,
    bonus_value: 10000,
    require_payment: true,
    eligible_categories: ['resepsionis'],
    split_method: 'equal',
    is_active: true,
    notes: 'Insentif Rp 10.000 per pasien recall datang & membayar',
  },
];

export const KV2_KOREKSI_LINTAS_PERIODE = [
  {
    payment_id: 'pay-t3-nov-001',
    tanggal: '2026-12-03',
    delta_idr: -500000,
    staf_terkait: ['drg. Rina'],
  },
  {
    payment_id: 'pay-t3-nov-002',
    tanggal: '2026-12-07',
    delta_idr: -250000,
    staf_terkait: ['drg. Rina', 'Sari'],
  },
];

export const KV2_PAYROLL_RUN = {
  id: 'run-kv2-202612',
  clinic_id: CLINIC_ID_KV2,
  period_month: PERIOD_MONTH_KV2,
  status: 'draft',
  total_base_salary_idr: 8500000,
  total_fee_idr: 14780000,
  total_bonus_idr: 2830000,
  total_deduction_idr: 200000,
  grand_total_idr: 25910000,
  ada_overhead_gaji: false,
  koreksi_lintas_periode: KV2_KOREKSI_LINTAS_PERIODE,
  notes: 'Periode Desember 2026 (KV2 Cash-Basis + T3)',
};

export const KV2_PAYROLL_ITEMS = [
  {
    id: 'item-kv2-dokter',
    payroll_run_id: KV2_PAYROLL_RUN.id,
    staff_profile_id: KV2_PROFILES[0].id,
    staff_name_snapshot: 'drg. Rina',
    staff_category_snapshot: 'dokter',
    compensation_scheme_snapshot: 'fee_plus_gaji',
    base_salary_idr: 5000000,
    fixed_allowance_idr: 500000,
    gross_revenue_idr: 55000000,
    total_fee_idr: 14750000,
    auto_bonus_idr: 2200000,
    manual_bonus_idr: 0,
    manual_deduction_idr: 200000,
    net_payout_idr: 22250000,
    patient_count: 14,
    treatment_count: 18,
    threshold_reached: true,
    notes: 'Penyesuaian koreksi pembayaran Nov',
    payroll_run: { ...KV2_PAYROLL_RUN, status: 'disetujui' },
  },
  {
    id: 'item-kv2-resepsionis',
    payroll_run_id: KV2_PAYROLL_RUN.id,
    staff_profile_id: KV2_PROFILES[1].id,
    staff_name_snapshot: 'Sari',
    staff_category_snapshot: 'resepsionis',
    compensation_scheme_snapshot: 'fee_plus_gaji',
    base_salary_idr: 3000000,
    fixed_allowance_idr: 0,
    gross_revenue_idr: 0,
    total_fee_idr: 30000,
    auto_bonus_idr: 530000,
    manual_bonus_idr: 100000,
    manual_deduction_idr: 0,
    net_payout_idr: 3660000,
    patient_count: 3,
    treatment_count: 0,
    threshold_reached: true,
    notes: 'Lembur akhir tahun',
    payroll_run: { ...KV2_PAYROLL_RUN, status: 'disetujui' },
  },
];

export const KV2_FEE_DETAILS_DOKTER = [
  {
    id: 'det-kv2-1',
    payroll_item_id: 'item-kv2-dokter',
    visit_date: '2026-12-05',
    treatment_name: 'Behel Metal (DP 25%)',
    quantity: 1,
    harga_jual_net_idr: 1500000,
    biaya_bahan_idr: 0,
    biaya_lab_idr: 0,
    biaya_overhead_idr: 0,
    basis_fee_idr: 1500000,
    modal_mode_applied: 'bruto',
    fee_type_applied: 'persen_net',
    fee_rate_applied: 25,
    fee_amount_idr: 375000,
    detail_kind: 'paket_cicilan',
  },
  {
    id: 'det-kv2-2',
    payroll_item_id: 'item-kv2-dokter',
    visit_date: '2026-12-18',
    treatment_name: 'Penyesuaian Tier Progresif (> Rp 45 jt @ 35%)',
    quantity: 1,
    harga_jual_net_idr: 10000000,
    biaya_bahan_idr: 0,
    biaya_lab_idr: 0,
    biaya_overhead_idr: 0,
    basis_fee_idr: 10000000,
    modal_mode_applied: null,
    fee_type_applied: 'persen_net',
    fee_rate_applied: 35,
    fee_amount_idr: 1000000,
    detail_kind: 'tier_adjustment',
  },
  {
    id: 'det-kv2-3',
    payroll_item_id: 'item-kv2-dokter',
    visit_date: '2026-12-31',
    treatment_name: 'Bonus Target Omzet PJ Medis (2%)',
    quantity: 1,
    harga_jual_net_idr: 85000000,
    biaya_bahan_idr: 0,
    biaya_lab_idr: 0,
    biaya_overhead_idr: 0,
    basis_fee_idr: 85000000,
    modal_mode_applied: null,
    fee_type_applied: 'persen_net',
    fee_rate_applied: 2,
    fee_amount_idr: 1700000,
    detail_kind: 'bonus',
  },
];

export const KV2_ESTIMASI_DOKTER = {
  period_month: PERIOD_MONTH_KV2,
  compensation_scheme: 'fee_plus_gaji',
  fee_basis: 'cash_collected',
  discount_policy: 'shared_net',
  patient_count: 14,
  treatment_count: 18,
  gross_revenue_idr: 55000000,
  estimated_fee_idr: 14750000,
  estimated_bonus_idr: 2200000,
  min_revenue_threshold_idr: 0,
  threshold_reached: true,
  base_salary_idr: 5500000,
};
