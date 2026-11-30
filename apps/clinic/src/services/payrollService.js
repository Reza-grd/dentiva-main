import { supabase } from './supabase.js';

// =============================================================================
// Konstanta & Label Bahasa Indonesia (Kontrak Backend K5 + Catatan KV2)
// =============================================================================

export const STAFF_CATEGORY_LABELS = {
  dokter: 'Dokter',
  perawat: 'Perawat',
  resepsionis: 'Resepsionis',
  manajer: 'Manajer',
  lainnya: 'Lainnya',
};

export const COMPENSATION_SCHEME_LABELS = {
  gaji_saja: 'Gaji Saja',
  fee_saja: 'Fee Saja',
  fee_plus_gaji: 'Gaji + Fee',
};

export function getCompensationSchemeLabel(scheme) {
  if (scheme && COMPENSATION_SCHEME_LABELS[scheme]) {
    return COMPENSATION_SCHEME_LABELS[scheme];
  }
  return 'Tidak dikenal';
}

export const MODAL_DEDUCTION_MODE_LABELS = {
  bahan_dan_lab: 'Potong Bahan & Lab',
  bahan_lab_dan_overhead: 'Potong Bahan, Lab & Overhead',
  bruto: 'Bruto (Tanpa Potong Modal)',
};

export function getModalDeductionModeLabel(mode) {
  if (mode && MODAL_DEDUCTION_MODE_LABELS[mode]) {
    return MODAL_DEDUCTION_MODE_LABELS[mode];
  }
  return 'Tidak dikenal';
}

export const MODAL_DEDUCTION_MODE_DESCRIPTIONS = {
  bahan_dan_lab:
    'Basis fee = harga net − biaya bahan − biaya lab. Contoh: tindakan Rp 500.000 (diskon 10% → net Rp 450.000) − bahan Rp 50.000 − lab Rp 47.619 = Rp 352.381 × 40% = Rp 140.952.',
  bahan_lab_dan_overhead:
    'Basis fee = harga net − biaya bahan − biaya lab − alokasi overhead. Contoh: net Rp 450.000 − bahan Rp 50.000 − lab Rp 47.619 − overhead Rp 100.000 = Rp 252.381 × 40% = Rp 100.952.',
  bruto:
    'Basis fee = harga jual setelah diskon proporsional tanpa dikurangi modal bahan, lab, maupun overhead. Contoh: Implan Rp 10.000.000 (diskon 10% → net Rp 9.000.000) × 50% = Rp 4.500.000.',
};

export const FEE_TYPE_LABELS = {
  persen_net: 'Persentase Basis (%)',
  nominal_per_tindakan: 'Nominal per Tindakan (Rp)',
  nominal_per_pasien: 'Nominal per Pasien (Rp)',
  nominal_per_recall: 'Nominal per Recall Datang (Rp)',
};

export const RULE_FEE_TYPE_LABELS = {
  persen_net: 'Persentase Basis (%)',
  nominal_per_tindakan: 'Nominal per Tindakan (Rp)',
};

export const PAYROLL_STATUS_LABELS = {
  draft: 'Draf',
  disetujui: 'Disetujui',
  dibayar: 'Dibayar',
};

export const FEE_BASIS_LABELS = {
  uang_masuk: 'Basis: uang masuk',
  cash_basis: 'Basis: uang masuk',
  cash_collected: 'Basis: uang masuk',
  tagihan: 'Basis: tagihan',
  accrual: 'Basis: tagihan',
  production: 'Basis: tagihan (production)',
};

export const FEE_BASIS_OPTIONS = {
  cash_collected: 'Uang Masuk (Cash-Basis)',
  production: 'Tagihan (Production)',
};

export const DISCOUNT_POLICY_LABELS = {
  shared_net: 'Ditanggung Bersama (Proporsional)',
  clinic_absorbs: 'Ditanggung Klinik',
};

export const BONUS_RULE_TYPE_LABELS = {
  revenue_target_pct: 'Bonus Target Omzet (%)',
  profit_share_pct: 'Bagi Hasil Kelebihan Target / Laba (%)',
  team_target_flat: 'Bonus Target Tim (Nominal Tetap)',
  recall_arrival_flat: 'Bonus Recall Pasien Datang (Rp/Pasien)',
};

export const BONUS_SPLIT_METHOD_LABELS = {
  equal: 'Bagi Rata',
  weighted: 'Berbobot (Proporsional)',
};

export const DETAIL_KIND_LABELS = {
  tindakan: 'Tindakan',
  per_pasien: 'Per Pasien',
  paket_cicilan: 'Cicilan Paket',
  tier_adjustment: 'Penyesuaian Tier',
  bonus: 'Bonus Otomatis',
};

/**
 * Ambil label basis perhitungan fee dari profil (aman bila kolom `fee_basis` belum ada di DB).
 * Setelah KV2 aktif, basis fee adalah uang masuk (cash-basis).
 */
export function getFeeBasisLabel(profil) {
  const basis = profil?.fee_basis;
  if (basis && FEE_BASIS_LABELS[basis]) {
    return FEE_BASIS_LABELS[basis];
  }
  return 'Basis: uang masuk';
}

// =============================================================================
// Helper Format & Normalisasi
// =============================================================================

export function formatRupiahPayroll(nilai) {
  const num = Number(nilai);
  if (!Number.isFinite(num)) return 'Rp 0';
  return new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }).format(Math.round(num));
}

export function normalizePeriodMonth(input) {
  if (!input) {
    const now = new Date();
    const y = now.getFullYear();
    const m = String(now.getMonth() + 1).padStart(2, '0');
    return `${y}-${m}-01`;
  }
  const str = String(input).trim();
  if (/^\d{4}-\d{2}$/.test(str)) return `${str}-01`;
  if (/^\d{4}-\d{2}-\d{2}$/.test(str)) return `${str.slice(0, 7)}-01`;
  return str;
}

export function formatPeriodeBulan(periodMonth) {
  if (!periodMonth) return '-';
  const norm = normalizePeriodMonth(periodMonth);
  const d = new Date(`${norm}T00:00:00`);
  if (Number.isNaN(d.getTime())) return String(periodMonth);
  return d.toLocaleDateString('id-ID', { month: 'long', year: 'numeric' });
}

export function formatTarifFee(feeType, feeRate) {
  if (!feeType) return '-';
  const rate = Number(feeRate || 0);
  if (feeType === 'persen_net') return `${rate}%`;
  if (feeType === 'nominal_per_tindakan') return `${formatRupiahPayroll(rate)} / tindakan`;
  if (feeType === 'nominal_per_pasien') return `${formatRupiahPayroll(rate)} / pasien`;
  if (feeType === 'nominal_per_recall') return `${formatRupiahPayroll(rate)} / recall`;
  return String(rate);
}

// =============================================================================
// Validasi Klien
// =============================================================================

export function validasiProfilKompensasi(form) {
  const nama = String(form?.full_name || '').trim();
  if (nama.length < 2 || nama.length > 120) {
    return 'Nama lengkap staf harus diisi (2–120 karakter).';
  }
  if (!STAFF_CATEGORY_LABELS[form?.staff_category]) {
    return 'Kategori staf tidak valid.';
  }
  if (!COMPENSATION_SCHEME_LABELS[form?.compensation_scheme]) {
    return 'Skema kompensasi tidak valid.';
  }
  const gaji = Number(form?.base_salary_idr ?? 0);
  const tunjangan = Number(form?.fixed_allowance_idr ?? 0);
  const feeVal = Number(form?.default_fee_value ?? 0);
  const ambang = Number(form?.min_revenue_threshold_idr ?? 0);
  if (!Number.isFinite(gaji) || gaji < 0) return 'Gaji pokok tidak boleh negatif.';
  if (!Number.isFinite(tunjangan) || tunjangan < 0) return 'Tunjangan tetap tidak boleh negatif.';
  if (!Number.isFinite(feeVal) || feeVal < 0) return 'Nilai fee tidak boleh negatif.';
  if (!Number.isFinite(ambang) || ambang < 0) return 'Ambang omzet minimum tidak boleh negatif.';
  if (form?.default_fee_type === 'persen_net' && feeVal > 100) {
    return 'Persentase fee tidak boleh lebih dari 100%.';
  }
  const recallNominal = Number(form?.nominal_per_recall_idr ?? 0);
  if (!Number.isFinite(recallNominal) || recallNominal < 0) {
    return 'Nominal per recall tidak boleh negatif.';
  }
  if (form?.fee_basis && !FEE_BASIS_OPTIONS[form.fee_basis]) {
    return 'Basis perhitungan fee tidak valid.';
  }
  if (form?.discount_policy && !DISCOUNT_POLICY_LABELS[form.discount_policy]) {
    return 'Kebijakan diskon tidak valid.';
  }
  return null;
}

export function validasiFeeTier(form, existingTiers = []) {
  const minVal = Number(form?.min_basis_idr ?? 0);
  const hasMax =
    form?.max_basis_idr !== '' &&
    form?.max_basis_idr !== null &&
    form?.max_basis_idr !== undefined;
  const maxVal = hasMax ? Number(form.max_basis_idr) : null;
  const pct = Number(form?.fee_percent ?? 0);
  const order = Number(form?.tier_order ?? 1);

  if (!Number.isFinite(minVal) || minVal < 0) return 'Batas bawah basis tidak boleh negatif.';
  if (hasMax && (!Number.isFinite(maxVal) || maxVal <= minVal)) {
    return 'Batas atas basis harus lebih besar dari batas bawah.';
  }
  if (!Number.isFinite(pct) || pct < 0 || pct > 100) {
    return 'Persentase tier harus di antara 0% dan 100%.';
  }
  if (!Number.isInteger(order) || order < 1) {
    return 'Urutan tier harus bilangan bulat minimal 1.';
  }

  for (const t of existingTiers || []) {
    if (form?.id && t.id === form.id) continue;
    const tMin = Number(t.min_basis_idr || 0);
    const tMax = t.max_basis_idr === null || t.max_basis_idr === undefined ? null : Number(t.max_basis_idr);
    const overlap = (maxVal === null || tMin < maxVal) && (tMax === null || tMax > minVal);
    if (overlap) {
      return `Rentang nominal tier bertumpuk dengan Tier ${t.tier_order} (${formatRupiahPayroll(tMin)} – ${tMax === null ? 'tak terbatas' : formatRupiahPayroll(tMax)}).`;
    }
  }
  return null;
}

export function validasiBonusRule(form) {
  if (!BONUS_RULE_TYPE_LABELS[form?.rule_type]) {
    return 'Jenis aturan bonus tidak valid.';
  }
  const target = Number(form?.target_idr ?? 0);
  const val = Number(form?.bonus_value ?? 0);
  if (!Number.isFinite(target) || target < 0) return 'Target nominal tidak boleh negatif.';
  if (!Number.isFinite(val) || val < 0) return 'Nilai bonus tidak boleh negatif.';
  if (
    (form.rule_type === 'revenue_target_pct' || form.rule_type === 'profit_share_pct') &&
    val > 100
  ) {
    return 'Persentase bonus tidak boleh lebih dari 100%.';
  }
  if (form?.split_method && !BONUS_SPLIT_METHOD_LABELS[form.split_method]) {
    return 'Metode pembagian bonus tidak valid.';
  }
  return null;
}

export function validasiAturanFee(form) {
  const hasTreatment = Boolean(form?.treatment_id);
  const hasCategory = Boolean(String(form?.treatment_category || '').trim());
  if (hasTreatment === hasCategory) {
    return 'Pilih tepat satu sasaran: tindakan spesifik ATAU kategori tindakan.';
  }
  if (!RULE_FEE_TYPE_LABELS[form?.fee_type]) {
    return 'Tipe fee override tidak valid.';
  }
  const feeVal = Number(form?.fee_value ?? 0);
  if (!Number.isFinite(feeVal) || feeVal < 0) {
    return 'Nilai fee tidak boleh negatif.';
  }
  if (form?.fee_type === 'persen_net' && feeVal > 100) {
    return 'Persentase fee override tidak boleh lebih dari 100%.';
  }
  return null;
}

// =============================================================================
// Helper Murni Pratinjau Fee (HANYA UNTUK PRATINJAU — angka resmi dari server)
// =============================================================================

const round2 = (n) => Math.round((Number(n) + Number.EPSILON) * 100) / 100;
const round0 = (n) => Math.round(Number(n) + Number.EPSILON);

/**
 * Meniru rumus server `payroll_rincian` K5 HANYA untuk pratinjau klien.
 * Angka resmi penggajian selalu berasal dari RPC `hitung_payroll_periode`.
 *
 * @param {Array<object>} baris - Daftar baris tindakan dari kunjungan lunas periode berjalan.
 *   Properti yang didukung tiap baris:
 *   - visit_id, visit_treatment_id, visit_date
 *   - treatment_id, treatment_name, treatment_category
 *   - quantity (default 1)
 *   - subtotal (atau harga_jual_net_idr langsung)
 *   - invoice_diskon, invoice_gross (untuk pemotongan diskon proporsional)
 *   - biaya_bahan_idr, biaya_overhead_idr
 *   - biaya_lab_idr (atau visit_lab_total_idr untuk dibagi proporsional terhadap subtotal kunjungan)
 * @param {object} profil - Profil kompensasi staf (`staff_compensation_profiles`)
 * @param {Array<object>} aturan - Override fee (`staff_treatment_fee_rules`) milik profil
 * @returns {object} Ringkasan pratinjau + rincian per baris (berlabel `is_preview: true`)
 */
export function pratinjauFee(baris = [], profil = {}, aturan = []) {
  const skema = profil.compensation_scheme || 'gaji_saja';
  const baseSalary = skema === 'fee_saja' ? 0 : Number(profil.base_salary_idr || 0);
  const fixedAllowance = skema === 'fee_saja' ? 0 : Number(profil.fixed_allowance_idr || 0);

  if (skema === 'gaji_saja') {
    const netPayout = baseSalary + fixedAllowance;
    return {
      is_preview: true,
      fee_basis_label: getFeeBasisLabel(profil),
      base_salary_idr: baseSalary,
      fixed_allowance_idr: fixedAllowance,
      patient_count: 0,
      treatment_count: 0,
      gross_revenue_idr: 0,
      total_modal_deducted_idr: 0,
      net_fee_basis_idr: 0,
      total_fee_idr: 0,
      threshold_reached: true,
      net_payout_idr: netPayout,
      details: [],
    };
  }

  // Hitung total subtotal per visit_id untuk pembagian proporsional biaya lab kunjungan
  const subtotalPerVisit = new Map();
  for (const b of baris) {
    const vid = b.visit_id || '__tunggal__';
    const sub = Number(b.subtotal ?? b.harga_jual_net_idr ?? 0);
    subtotalPerVisit.set(vid, (subtotalPerVisit.get(vid) || 0) + sub);
  }

  const profilMode = profil.modal_deduction_mode || 'bahan_dan_lab';
  const defaultFeeType = profil.default_fee_type || 'persen_net';
  const defaultFeeValue = Number(profil.default_fee_value || 0);
  const minThreshold = Number(profil.min_revenue_threshold_idr || 0);

  const aturanProfil = (aturan || []).filter(
    (r) => !r.staff_profile_id || !profil.id || r.staff_profile_id === profil.id
  );

  const cariAturan = (b) => {
    if (b.treatment_id) {
      const byId = aturanProfil.find((r) => r.treatment_id && r.treatment_id === b.treatment_id);
      if (byId) return byId;
    }
    const kat = String(b.treatment_category || '').trim().toLowerCase();
    if (kat) {
      const byCat = aturanProfil.find(
        (r) => !r.treatment_id && String(r.treatment_category || '').trim().toLowerCase() === kat
      );
      if (byCat) return byCat;
    }
    return null;
  };

  const semuaBaris = [];
  const visitMeta = new Map();

  for (const b of baris) {
    const vid = b.visit_id || '__tunggal__';
    if (!visitMeta.has(vid)) {
      visitMeta.set(vid, { visit_id: b.visit_id || null, visit_date: b.visit_date || null });
    }

    const qty = Number(b.quantity ?? 1);
    const subtotal = Number(b.subtotal ?? b.harga_jual_net_idr ?? 0);

    let net;
    if (b.harga_jual_net_idr !== undefined && b.harga_jual_net_idr !== null) {
      net = round2(b.harga_jual_net_idr);
    } else {
      const diskon = Number(b.invoice_diskon ?? 0);
      const gross = Number(b.invoice_gross ?? subtotalPerVisit.get(vid) ?? 0);
      const potongan = gross > 0 ? (diskon * subtotal) / gross : 0;
      net = round2(subtotal - potongan);
    }

    const bahan = Number(b.biaya_bahan_idr ?? 0);
    const overhead = Number(b.biaya_overhead_idr ?? 0);

    let lab;
    if (b.biaya_lab_idr !== undefined && b.biaya_lab_idr !== null) {
      lab = round2(b.biaya_lab_idr);
    } else {
      const labTotal = Number(b.visit_lab_total_idr ?? 0);
      const totalSubKunj = Number(b.visit_subtotal_total_idr ?? subtotalPerVisit.get(vid) ?? 0);
      lab = totalSubKunj > 0 ? round2((labTotal * subtotal) / totalSubKunj) : 0;
    }

    const rule = cariAturan(b);
    const mode = rule?.modal_deduction_mode || profilMode;
    let modalDipotong = 0;
    if (mode === 'bahan_dan_lab') modalDipotong = bahan + lab;
    else if (mode === 'bahan_lab_dan_overhead') modalDipotong = bahan + lab + overhead;

    const basis = round2(Math.max(0, net - modalDipotong));

    const tipe = rule
      ? rule.fee_type
      : defaultFeeType !== 'nominal_per_pasien'
        ? defaultFeeType
        : null;
    const nilai = rule
      ? Number(rule.fee_value || 0)
      : defaultFeeType !== 'nominal_per_pasien'
        ? defaultFeeValue
        : null;

    let fee = 0;
    if (tipe === 'persen_net') {
      fee = round0((basis * nilai) / 100);
    } else if (tipe === 'nominal_per_tindakan') {
      fee = round2(nilai * qty);
    }

    semuaBaris.push({
      visit_id: b.visit_id || null,
      visit_treatment_id: b.visit_treatment_id || b.id || 'preview-vt',
      visit_date: b.visit_date || null,
      treatment_name: b.treatment_name || 'Tindakan',
      quantity: qty,
      harga_jual_net_idr: net,
      biaya_bahan_idr: bahan,
      biaya_lab_idr: lab,
      biaya_overhead_idr: overhead,
      basis_fee_idr: basis,
      modal_mode_applied: mode,
      fee_type_applied: tipe,
      fee_rate_applied: nilai,
      fee_amount_idr: fee,
    });
  }

  // Fee per pasien: sekali per kunjungan lunas
  if (defaultFeeType === 'nominal_per_pasien' && defaultFeeValue > 0) {
    for (const [, meta] of visitMeta.entries()) {
      semuaBaris.push({
        visit_id: meta.visit_id,
        visit_treatment_id: null,
        visit_date: meta.visit_date,
        treatment_name: 'Per pasien',
        quantity: 1,
        harga_jual_net_idr: 0,
        biaya_bahan_idr: 0,
        biaya_lab_idr: 0,
        biaya_overhead_idr: 0,
        basis_fee_idr: 0,
        modal_mode_applied: null,
        fee_type_applied: 'nominal_per_pasien',
        fee_rate_applied: defaultFeeValue,
        fee_amount_idr: defaultFeeValue,
      });
    }
  }

  const grossRevenue = round2(semuaBaris.reduce((s, d) => s + d.harga_jual_net_idr, 0));
  const thresholdReached = minThreshold === 0 || grossRevenue >= minThreshold;

  const details = semuaBaris.map((d) => ({
    ...d,
    fee_amount_idr: thresholdReached ? d.fee_amount_idr : 0,
    threshold_reached: thresholdReached,
  }));

  const uniqueVisits = new Set(details.map((d) => d.visit_id).filter(Boolean));
  const patientCount = uniqueVisits.size || (baris.length > 0 ? visitMeta.size : 0);
  const treatmentCount = details
    .filter((d) => d.visit_treatment_id !== null)
    .reduce((s, d) => s + Number(d.quantity || 0), 0);
  const netFeeBasis = round2(details.reduce((s, d) => s + d.basis_fee_idr, 0));
  const totalModalDeducted = round2(
    details.reduce((s, d) => s + (d.harga_jual_net_idr - d.basis_fee_idr), 0)
  );
  const totalFee = round2(details.reduce((s, d) => s + d.fee_amount_idr, 0));
  const netPayout = round2(baseSalary + fixedAllowance + totalFee);

  return {
    is_preview: true,
    fee_basis_label: getFeeBasisLabel(profil),
    base_salary_idr: baseSalary,
    fixed_allowance_idr: fixedAllowance,
    patient_count: patientCount,
    treatment_count: treatmentCount,
    gross_revenue_idr: grossRevenue,
    total_modal_deducted_idr: totalModalDeducted,
    net_fee_basis_idr: netFeeBasis,
    total_fee_idr: totalFee,
    threshold_reached: thresholdReached,
    net_payout_idr: netPayout,
    details,
  };
}

// =============================================================================
// Service Supabase (CRUD & RPC K5)
// =============================================================================

const fail = (error) => ({ success: false, error: error?.message || String(error) });

function cleanProfilePayload(form) {
  return {
    user_id: form.user_id || null,
    full_name: String(form.full_name || '').trim(),
    staff_category: form.staff_category,
    compensation_scheme: form.compensation_scheme,
    base_salary_idr: Number(form.base_salary_idr || 0),
    fixed_allowance_idr: Number(form.fixed_allowance_idr || 0),
    modal_deduction_mode: form.modal_deduction_mode || 'bahan_dan_lab',
    default_fee_type: form.default_fee_type || 'persen_net',
    default_fee_value: Number(form.default_fee_value || 0),
    min_revenue_threshold_idr: Number(form.min_revenue_threshold_idr || 0),
    fee_basis: form.fee_basis || 'cash_collected',
    discount_policy: form.discount_policy || 'shared_net',
    nominal_per_recall_idr: Number(form.nominal_per_recall_idr || 0),
    is_active: form.is_active !== undefined ? Boolean(form.is_active) : true,
  };
}

async function resolveClinicId(form) {
  if (form?.clinic_id) return form.clinic_id;
  try {
    const authRes = await supabase.auth?.getUser?.();
    return authRes?.data?.user?.app_metadata?.clinic_id || null;
  } catch {
    return null;
  }
}

function cleanTierPayload(form, clinicId = null) {
  const hasMax =
    form.max_basis_idr !== '' &&
    form.max_basis_idr !== null &&
    form.max_basis_idr !== undefined;
  const payload = {
    staff_profile_id: form.staff_profile_id,
    min_basis_idr: Number(form.min_basis_idr || 0),
    max_basis_idr: hasMax ? Number(form.max_basis_idr) : null,
    fee_percent: Number(form.fee_percent || 0),
    tier_order: Number(form.tier_order || 1),
  };
  if (clinicId) payload.clinic_id = clinicId;
  return payload;
}

function cleanBonusRulePayload(form, clinicId = null) {
  const cats = Array.isArray(form.eligible_categories)
    ? form.eligible_categories.filter(Boolean)
    : null;
  const payload = {
    staff_profile_id: form.staff_profile_id || null,
    rule_type: form.rule_type,
    target_idr: Number(form.target_idr || 0),
    bonus_value: Number(form.bonus_value || 0),
    require_payment: form.require_payment !== undefined ? Boolean(form.require_payment) : true,
    eligible_categories: cats && cats.length > 0 ? cats : null,
    split_method: form.split_method || 'equal',
    is_active: form.is_active !== undefined ? Boolean(form.is_active) : true,
    notes: String(form.notes || '').trim() || null,
  };
  if (clinicId) payload.clinic_id = clinicId;
  return payload;
}

function cleanRulePayload(form) {
  const hasTreatment = Boolean(form.treatment_id);
  return {
    staff_profile_id: form.staff_profile_id,
    treatment_id: hasTreatment ? form.treatment_id : null,
    treatment_category: hasTreatment ? null : String(form.treatment_category || '').trim(),
    fee_type: form.fee_type,
    fee_value: Number(form.fee_value || 0),
    modal_deduction_mode: form.modal_deduction_mode || null,
  };
}

export const payrollService = {
  // --- Profil Kompensasi ---
  async listProfiles() {
    const { data, error } = await supabase
      .from('staff_compensation_profiles')
      .select('*')
      .order('is_active', { ascending: false })
      .order('full_name', { ascending: true });
    return error ? fail(error) : { success: true, data: data || [] };
  },

  async createProfile(form) {
    const errMsg = validasiProfilKompensasi(form);
    if (errMsg) return { success: false, error: errMsg };
    const { data, error } = await supabase
      .from('staff_compensation_profiles')
      .insert([cleanProfilePayload(form)])
      .select('*')
      .single();
    return error ? fail(error) : { success: true, data };
  },

  async updateProfile(id, form) {
    const errMsg = validasiProfilKompensasi(form);
    if (errMsg) return { success: false, error: errMsg };
    const { data, error } = await supabase
      .from('staff_compensation_profiles')
      .update(cleanProfilePayload(form))
      .eq('id', id)
      .select('*')
      .single();
    return error ? fail(error) : { success: true, data };
  },

  async toggleProfileActive(id, isActive) {
    const { data, error } = await supabase
      .from('staff_compensation_profiles')
      .update({ is_active: Boolean(isActive) })
      .eq('id', id)
      .select('*')
      .single();
    return error ? fail(error) : { success: true, data };
  },

  async deleteProfile(id) {
    const { error } = await supabase
      .from('staff_compensation_profiles')
      .delete()
      .eq('id', id);
    if (error) {
      if (error.code === '23503') {
        return {
          success: false,
          error: 'Profil ini sudah memiliki riwayat slip gaji sehingga tidak dapat dihapus. Gunakan tombol Nonaktifkan.',
        };
      }
      return fail(error);
    }
    return { success: true };
  },

  // --- Override Aturan Fee ---
  async listFeeRules(staffProfileId) {
    let query = supabase
      .from('staff_treatment_fee_rules')
      .select('*, treatment:treatments(id, nama_treatment, kategori)')
      .order('created_at', { ascending: false });
    if (staffProfileId) {
      query = query.eq('staff_profile_id', staffProfileId);
    }
    const { data, error } = await query;
    return error ? fail(error) : { success: true, data: data || [] };
  },

  async createFeeRule(form) {
    const errMsg = validasiAturanFee(form);
    if (errMsg) return { success: false, error: errMsg };
    const { data, error } = await supabase
      .from('staff_treatment_fee_rules')
      .insert([cleanRulePayload(form)])
      .select('*, treatment:treatments(id, nama_treatment, kategori)')
      .single();
    return error ? fail(error) : { success: true, data };
  },

  async deleteFeeRule(id) {
    const { error } = await supabase
      .from('staff_treatment_fee_rules')
      .delete()
      .eq('id', id);
    return error ? fail(error) : { success: true };
  },

  // --- Dokter Penanggung Jawab Medis (KV2) ---
  async setPenanggungJawabMedis(userId) {
    const { data, error } = await supabase.rpc('set_penanggung_jawab_medis', {
      p_user_id: userId || null,
    });
    return error ? fail(error) : { success: true, data };
  },

  // --- Tier Fee Progresif (KV2: staff_fee_tiers) ---
  async listFeeTiers(staffProfileId) {
    let query = supabase
      .from('staff_fee_tiers')
      .select('*')
      .order('tier_order', { ascending: true });
    if (staffProfileId) {
      query = query.eq('staff_profile_id', staffProfileId);
    }
    const { data, error } = await query;
    return error ? fail(error) : { success: true, data: data || [] };
  },

  async createFeeTier(form, existingTiers = []) {
    const errMsg = validasiFeeTier(form, existingTiers);
    if (errMsg) return { success: false, error: errMsg };
    const clinicId = await resolveClinicId(form);
    const { data, error } = await supabase
      .from('staff_fee_tiers')
      .insert([cleanTierPayload(form, clinicId)])
      .select('*')
      .single();
    return error ? fail(error) : { success: true, data };
  },

  async updateFeeTier(id, form, existingTiers = []) {
    const errMsg = validasiFeeTier({ ...form, id }, existingTiers);
    if (errMsg) return { success: false, error: errMsg };
    const { data, error } = await supabase
      .from('staff_fee_tiers')
      .update(cleanTierPayload(form))
      .eq('id', id)
      .select('*')
      .single();
    return error ? fail(error) : { success: true, data };
  },

  async deleteFeeTier(id) {
    const { error } = await supabase.from('staff_fee_tiers').delete().eq('id', id);
    return error ? fail(error) : { success: true };
  },

  // --- Aturan Bonus Klinik (KV2: clinic_bonus_rules) ---
  async listBonusRules() {
    const { data, error } = await supabase
      .from('clinic_bonus_rules')
      .select('*')
      .order('is_active', { ascending: false })
      .order('created_at', { ascending: false });
    return error ? fail(error) : { success: true, data: data || [] };
  },

  async createBonusRule(form) {
    const errMsg = validasiBonusRule(form);
    if (errMsg) return { success: false, error: errMsg };
    const clinicId = await resolveClinicId(form);
    const { data, error } = await supabase
      .from('clinic_bonus_rules')
      .insert([cleanBonusRulePayload(form, clinicId)])
      .select('*')
      .single();
    return error ? fail(error) : { success: true, data };
  },

  async updateBonusRule(id, form) {
    const errMsg = validasiBonusRule(form);
    if (errMsg) return { success: false, error: errMsg };
    const { data, error } = await supabase
      .from('clinic_bonus_rules')
      .update(cleanBonusRulePayload(form))
      .eq('id', id)
      .select('*')
      .single();
    return error ? fail(error) : { success: true, data };
  },

  async toggleBonusRuleActive(id, isActive) {
    const { data, error } = await supabase
      .from('clinic_bonus_rules')
      .update({ is_active: Boolean(isActive) })
      .eq('id', id)
      .select('*')
      .single();
    return error ? fail(error) : { success: true, data };
  },

  async deleteBonusRule(id) {
    const { error } = await supabase.from('clinic_bonus_rules').delete().eq('id', id);
    return error ? fail(error) : { success: true };
  },

  // --- Periode & Hitung Penggajian (Admin) ---
  async hitungPayrollPeriode(periodMonth) {
    const p_period_month = normalizePeriodMonth(periodMonth);
    const { data, error } = await supabase.rpc('hitung_payroll_periode', { p_period_month });
    return error ? fail(error) : { success: true, data };
  },

  async finalisasiPayroll(payrollRunId, catatExpense = false) {
    const { data, error } = await supabase.rpc('finalisasi_payroll', {
      p_payroll_run_id: payrollRunId,
      p_catat_expense: Boolean(catatExpense),
    });
    return error ? fail(error) : { success: true, data };
  },

  async getPayrollRunByPeriod(periodMonth) {
    const norm = normalizePeriodMonth(periodMonth);
    const { data: run, error: runErr } = await supabase
      .from('payroll_runs')
      .select('*')
      .eq('period_month', norm)
      .maybeSingle();
    if (runErr) return fail(runErr);
    if (!run) return { success: true, data: { run: null, items: [] } };

    const { data: items, error: itemErr } = await supabase
      .from('payroll_items')
      .select('*')
      .eq('payroll_run_id', run.id)
      .order('staff_name_snapshot', { ascending: true });
    if (itemErr) return fail(itemErr);

    return { success: true, data: { run, items: items || [] } };
  },

  async updatePayrollRunNotes(runId, notes) {
    const { data, error } = await supabase
      .from('payroll_runs')
      .update({ notes: (notes || '').trim() || null })
      .eq('id', runId)
      .select('*')
      .single();
    return error ? fail(error) : { success: true, data };
  },

  async updatePayrollItemManual(itemId, { manual_bonus_idr = 0, manual_deduction_idr = 0, notes = '' }) {
    const bonus = Number(manual_bonus_idr || 0);
    const potongan = Number(manual_deduction_idr || 0);
    if (!Number.isFinite(bonus) || bonus < 0) {
      return { success: false, error: 'Bonus manual tidak boleh negatif.' };
    }
    if (!Number.isFinite(potongan) || potongan < 0) {
      return { success: false, error: 'Potongan manual tidak boleh negatif.' };
    }
    const { data, error } = await supabase
      .from('payroll_items')
      .update({
        manual_bonus_idr: bonus,
        manual_deduction_idr: potongan,
        notes: (notes || '').trim() || null,
      })
      .eq('id', itemId)
      .select('*')
      .single();
    return error ? fail(error) : { success: true, data };
  },

  async getPayrollFeeDetails(payrollItemId) {
    const { data, error } = await supabase
      .from('payroll_fee_details')
      .select('*')
      .eq('payroll_item_id', payrollItemId)
      .order('visit_date', { ascending: true })
      .order('treatment_name', { ascending: true });
    return error ? fail(error) : { success: true, data: data || [] };
  },

  // --- Asisten Pendamping & Transparansi Staf ---
  async daftarAsistenPendamping() {
    const { data, error } = await supabase.rpc('daftar_asisten_pendamping');
    return error ? fail(error) : { success: true, data: data || [] };
  },

  async estimasiFeeSaya(periodMonth = null) {
    const params = periodMonth ? { p_period_month: normalizePeriodMonth(periodMonth) } : {};
    const { data, error } = await supabase.rpc('estimasi_fee_saya', params);
    return error ? fail(error) : { success: true, data };
  },

  async listMyPayrollSlips() {
    const { data, error } = await supabase
      .from('payroll_items')
      .select('*, payroll_run:payroll_runs(id, period_month, status, approved_at, paid_at, notes)')
      .order('id', { ascending: false });
    if (error) return fail(error);
    // Urutkan terbaru dulu berdasarkan period_month
    const sorted = (data || []).sort((a, b) =>
      String(b.payroll_run?.period_month || '').localeCompare(String(a.payroll_run?.period_month || ''))
    );
    return { success: true, data: sorted };
  },
};
