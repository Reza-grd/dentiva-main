/**
 * Klinik contoh fiktif yang masih kosong untuk mode coba penyiapan. Semua nama, email, dan nomor adalah karangan.
 * Bentuk pengguna dan klinik mengikuti fixture E2E (tests/e2e/fixtures/syntheticClinic.js).
 */
import { SYNTHETIC_CLINIC, SYNTHETIC_USERS } from '../e2e/fixtures/syntheticClinic.js';
import { keadaanAwal } from './mesinPenyiapan.mjs';

export const KLINIK = { ...SYNTHETIC_CLINIC, name: 'Klinik Gigi Contoh', phone: '081200000000', address: '', email: 'halo@klinik-contoh.test' };
const kini = () => new Date().toISOString();
const orang = (dasar, isi) => ({ ...dasar, status: 'active', created_at: kini(), ...isi });

const TABEL_KOSONG = [
  'treatments', 'overhead_costs', 'overhead_monthly_target', 'master_bahan', 'material_batches', 'material_purchases', 'stok_movements', 'stok_opname', 'treatment_materials',
  'treatment_cost_snapshot', 'staff_compensation_profiles', 'staff_treatment_fee_rules', 'staff_fee_tiers', 'clinic_bonus_rules', 'payroll_runs', 'payroll_items', 'payroll_fee_details',
  'doctor_schedules', 'recall_sop', 'recall_jadwal', 'patients', 'visits', 'visit_treatments', 'payments', 'expenses', 'audit_logs', 'v_popular_treatments',
  'soap_templates', 'treatment_education_templates',
];

export function klinikKosong() {
  const c = KLINIK.id;
  const paket = {
    id: '00000000-0000-4000-8000-0000000000a1', name: 'Starter', price_monthly: 199000, price_yearly: 1990000, max_users: 5, max_patients: 1000, is_active: true, created_at: kini(),
    features: { emr: true, odontogram: true, scheduling: true, billing: true, inventory: true, costing: true, payroll: true, reports: true, satusehat: true, ai_assistant: false },
  };
  const pengguna = [
    orang(SYNTHETIC_USERS.admin, { full_name: 'Rina Contoh', email: 'manajer@klinik-contoh.test' }),
  ];
  return {
    clinic: { ...KLINIK, status: 'active' },
    clinics: [{ id: c, name: KLINIK.name, status: 'active', created_at: kini() }],
    users: pengguna,
    clinic_settings: [
      ['clinic_name', KLINIK.name], ['clinic_phone', KLINIK.phone], ['clinic_address', ''], ['clinic_email', KLINIK.email],
    ].map(([key, value], i) => ({ id: `setelan-${i}`, clinic_id: c, key, value, updated_at: kini() })),
    tier_weights: [['ringan', 'Ringan', 1], ['sedang', 'Sedang', 2], ['berat', 'Berat', 4]].map(([tier, label, bobot]) => ({ id: tier, clinic_id: c, tier, label, bobot, updated_at: kini() })),
    subscription_plans: [paket],
    clinic_subscriptions: [{ id: '00000000-0000-4000-8000-0000000000b1', clinic_id: c, plan_id: paket.id, status: 'trialing', billing_cycle: 'monthly', trial_ends_at: new Date(Date.now() + 14 * 864e5).toISOString(), current_period_start: kini(), current_period_end: new Date(Date.now() + 14 * 864e5).toISOString(), created_at: kini() }],
    ...Object.fromEntries(TABEL_KOSONG.map((t) => [t, []])),
    penyiapan: keadaanAwal(),
    tur: {}, // user_metadata per pengguna
  };
}

/** Tim contoh untuk mencoba tur dokter dan resepsionis lewat /masuk?peran=… (dibuat saat diminta). */
export const TIM_CONTOH = {
  dokter: () => orang(SYNTHETIC_USERS.dokter, { full_name: 'drg. Andi Contoh', email: 'dokter@klinik-contoh.test' }),
  resepsionis: () => orang(SYNTHETIC_USERS.resepsionis, { full_name: 'Maya Contoh', email: 'resepsionis@klinik-contoh.test' }),
};
