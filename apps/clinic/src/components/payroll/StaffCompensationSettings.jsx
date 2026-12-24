import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { terjemahkanGalat } from '../../utils/galatDatabase';
import Memuat from '../ui/Memuat';
import {
  Users,
  UserPlus,
  Pencil,
  Sliders,
  Plus,
  Trash2,
  Power,
  Info,
  X,
  CheckCircle2,
  AlertCircle,
  Loader2,
  Award,
  Layers,
} from 'lucide-react';
import { Card, CardContent, Button, Badge } from '@dentiva/ui';
import { useToast } from '../common/ToastNotification';
import { userManagementService } from '../../services/userManagementService';
import { treatmentService } from '../../services/treatmentService';
import { penyiapanService } from '../../services/penyiapanService';
import {
  payrollService,
  STAFF_CATEGORY_LABELS,
  COMPENSATION_SCHEME_LABELS,
  getCompensationSchemeLabel,
  MODAL_DEDUCTION_MODE_LABELS,
  getModalDeductionModeLabel,
  MODAL_DEDUCTION_MODE_DESCRIPTIONS,
  FEE_TYPE_LABELS,
  RULE_FEE_TYPE_LABELS,
  FEE_BASIS_OPTIONS,
  DISCOUNT_POLICY_LABELS,
  formatRupiahPayroll,
  formatTarifFee,
  getFeeBasisLabel,
  validasiProfilKompensasi,
  validasiAturanFee,
  validasiFeeTier,
} from '../../services/payrollService';

const inputCls =
  'w-full rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900 px-3 py-2 text-sm text-gray-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[var(--color-accent)]';
const labelCls = 'block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1';

function mapRoleToCategory(role) {
  if (role === 'dokter') return 'dokter';
  if (role === 'resepsionis') return 'resepsionis';
  if (role === 'admin') return 'manajer';
  return 'lainnya';
}

function emptyProfileForm(prefill = {}) {
  return {
    id: prefill.id || null,
    user_id: prefill.user_id ?? null,
    full_name: prefill.full_name || '',
    staff_category: prefill.staff_category || 'perawat',
    compensation_scheme: prefill.compensation_scheme || 'fee_plus_gaji',
    base_salary_idr: prefill.base_salary_idr ?? 0,
    fixed_allowance_idr: prefill.fixed_allowance_idr ?? 0,
    modal_deduction_mode: prefill.modal_deduction_mode || 'bahan_dan_lab',
    default_fee_type: prefill.default_fee_type || 'persen_net',
    default_fee_value: prefill.default_fee_value ?? 0,
    min_revenue_threshold_idr: prefill.min_revenue_threshold_idr ?? 0,
    fee_basis: prefill.fee_basis || 'cash_collected',
    discount_policy: prefill.discount_policy || 'shared_net',
    nominal_per_recall_idr: prefill.nominal_per_recall_idr ?? 0,
    is_active: prefill.is_active !== undefined ? prefill.is_active : true,
  };
}

function emptyTierForm(staffProfileId, nextOrder = 1) {
  return {
    id: null,
    staff_profile_id: staffProfileId,
    tier_order: nextOrder,
    min_basis_idr: 0,
    max_basis_idr: '',
    fee_percent: 25,
  };
}

function emptyRuleForm(staffProfileId) {
  return {
    staff_profile_id: staffProfileId,
    target_kind: 'treatment', // 'treatment' | 'category'
    treatment_id: '',
    treatment_category: '',
    fee_type: 'persen_net',
    fee_value: '',
    modal_deduction_mode: '',
  };
}

export default function StaffCompensationSettings() {
  const toast = useToast();

  const [users, setUsers] = useState([]);
  const [profiles, setProfiles] = useState([]);
  const [treatments, setTreatments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');

  // Modal edit/tambah profil
  const [profileModal, setProfileModal] = useState(null);
  const [profileError, setProfileError] = useState('');
  const [savingProfile, setSavingProfile] = useState(false);

  // Modal override aturan fee per tindakan/kategori
  const [rulesProfile, setRulesProfile] = useState(null);
  const [rules, setRules] = useState([]);
  const [loadingRules, setLoadingRules] = useState(false);
  const [ruleForm, setRuleForm] = useState(null);
  const [ruleError, setRuleError] = useState('');
  const [savingRule, setSavingRule] = useState(false);

  // Dokter Penanggung Jawab Medis (KV2)
  const [selectedMedicalDirectorId, setSelectedMedicalDirectorId] = useState('');
  const [savingMedicalDirector, setSavingMedicalDirector] = useState(false);

  // Modal Tier Fee Progresif (KV2: staff_fee_tiers)
  const [tiersProfile, setTiersProfile] = useState(null);
  const [tiers, setTiers] = useState([]);
  const [loadingTiers, setLoadingTiers] = useState(false);
  const [tierForm, setTierForm] = useState(null);
  const [tierError, setTierError] = useState('');
  const [savingTier, setSavingTier] = useState(false);

  const loadAll = useCallback(async () => {
    setLoading(true);
    setLoadError('');
    const [uRes, pRes, tRes] = await Promise.all([
      userManagementService.listUsers(),
      payrollService.listProfiles(),
      treatmentService.getAllTreatments(),
    ]);

    if (!pRes.success) {
      setLoadError(pRes.error || 'Gagal memuat profil kompensasi staf.');
    } else {
      setProfiles(pRes.data || []);
    }
    if (uRes.success) {
      const userList = uRes.data || [];
      setUsers(userList);
      const currentPj = userList.find((u) => u.is_medical_director);
      setSelectedMedicalDirectorId(currentPj?.id || '');
    }
    if (tRes.success) setTreatments(tRes.data || []);
    setLoading(false);
  }, []);

  const activeDoctors = useMemo(
    () => users.filter((u) => u.role === 'dokter' && (u.status || 'active') === 'active'),
    [users]
  );

  const handleSetMedicalDirector = async () => {
    setSavingMedicalDirector(true);
    const res = await payrollService.setPenanggungJawabMedis(selectedMedicalDirectorId || null);
    setSavingMedicalDirector(false);
    if (!res.success) {
      toast.error(res.error || 'Gagal menetapkan Dokter Penanggung Jawab Medis.');
      return;
    }
    toast.success(
      selectedMedicalDirectorId
        ? `Dokter Penanggung Jawab Medis diperbarui (${res.data?.full_name || 'terpilih'}).`
        : 'Dokter Penanggung Jawab Medis dikosongkan.'
    );
    loadAll();
  };

  // --- Tier Fee Progresif (KV2) ---
  const openTiersModal = async (profile) => {
    setTiersProfile(profile);
    setTierError('');
    setLoadingTiers(true);
    const res = await payrollService.listFeeTiers(profile.id);
    setLoadingTiers(false);
    const list = res.success ? res.data || [] : [];
    setTiers(list);
    if (!res.success) {
      setTierError(res.error || 'Gagal memuat daftar tier progresif.');
    }
    const maxOrder = list.reduce((m, t) => Math.max(m, Number(t.tier_order || 0)), 0);
    setTierForm(emptyTierForm(profile.id, maxOrder + 1));
  };

  const handleSaveTier = async (e) => {
    e.preventDefault();
    const err = validasiFeeTier(tierForm, tiers);
    if (err) {
      setTierError(err);
      return;
    }
    setSavingTier(true);
    setTierError('');
    const res = tierForm.id
      ? await payrollService.updateFeeTier(tierForm.id, tierForm, tiers)
      : await payrollService.createFeeTier(tierForm, tiers);
    setSavingTier(false);
    if (!res.success) {
      setTierError(res.error || 'Gagal menyimpan braket tier.');
      return;
    }
    toast.success(tierForm.id ? 'Braket tier diperbarui.' : 'Braket tier progresif ditambahkan.');
    const refreshed = await payrollService.listFeeTiers(tiersProfile.id);
    const nextList = refreshed.success ? refreshed.data || [] : tiers;
    setTiers(nextList);
    const maxOrder = nextList.reduce((m, t) => Math.max(m, Number(t.tier_order || 0)), 0);
    setTierForm(emptyTierForm(tiersProfile.id, maxOrder + 1));
  };

  const handleDeleteTier = async (tierId) => {
    const res = await payrollService.deleteFeeTier(tierId);
    if (!res.success) {
      toast.error(res.error || 'Gagal menghapus braket tier.');
      return;
    }
    toast.success('Braket tier dihapus.');
    setTiers((prev) => prev.filter((t) => t.id !== tierId));
  };

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  // Gabungan daftar pengguna klinik + profil tanpa akun (user_id = null)
  const combinedStaff = useMemo(() => {
    const profileByUser = new Map();
    const withoutAccount = [];

    for (const p of profiles) {
      if (p.user_id) {
        profileByUser.set(p.user_id, p);
      } else {
        withoutAccount.push({
          key: `profile-${p.id}`,
          hasAccount: false,
          user: null,
          profile: p,
          displayName: p.full_name,
          roleLabel: STAFF_CATEGORY_LABELS[p.staff_category] || p.staff_category,
        });
      }
    }

    const withAccount = users.map((u) => {
      const prof = profileByUser.get(u.id) || null;
      return {
        key: `user-${u.id}`,
        hasAccount: true,
        user: u,
        profile: prof,
        displayName: prof?.full_name || u.full_name || u.email || 'Pengguna',
        roleLabel: prof
          ? STAFF_CATEGORY_LABELS[prof.staff_category] || prof.staff_category
          : STAFF_CATEGORY_LABELS[mapRoleToCategory(u.role)] || u.role || '-',
      };
    });

    // Sertakan profil ber-user_id yang mungkin user-nya tidak muncul di listUsers
    const knownUserIds = new Set(users.map((u) => u.id));
    const orphanLinked = profiles
      .filter((p) => p.user_id && !knownUserIds.has(p.user_id))
      .map((p) => ({
        key: `profile-${p.id}`,
        hasAccount: true,
        user: null,
        profile: p,
        displayName: p.full_name,
        roleLabel: STAFF_CATEGORY_LABELS[p.staff_category] || p.staff_category,
      }));

    return [...withAccount, ...orphanLinked, ...withoutAccount];
  }, [users, profiles]);

  const treatmentCategories = useMemo(() => {
    const set = new Set();
    for (const t of treatments) {
      if (t.kategori && String(t.kategori).trim()) {
        set.add(String(t.kategori).trim());
      }
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [treatments]);

  // Aturan yang diisi manajer saat penyiapan klinik mengisi formulir staf baru; tanpa itu, isian awal tetap seperti biasa.
  const [gajiBawaan, setGajiBawaan] = useState({});
  useEffect(() => { penyiapanService.gajiBawaan().then((g) => setGajiBawaan(g || {})); }, []);
  const isiBawaan = (peran) => {
    const a = gajiBawaan[peran];
    if (!a?.lengkap) return {};
    return {
      compensation_scheme: a.compensation_scheme,
      base_salary_idr: a.base_salary_idr ?? 0,
      default_fee_type: a.default_fee_type || 'persen_net',
      default_fee_value: a.default_fee_value ?? 0,
      modal_deduction_mode: a.modal_deduction_mode || 'bahan_dan_lab',
    };
  };

  const openCreateFromUser = (user) => {
    setProfileError('');
    setProfileModal(
      emptyProfileForm({
        user_id: user.id,
        full_name: user.full_name || '',
        staff_category: mapRoleToCategory(user.role),
        compensation_scheme: user.role === 'dokter' ? 'fee_plus_gaji' : 'gaji_saja',
        default_fee_type: user.role === 'resepsionis' ? 'nominal_per_pasien' : 'persen_net',
        ...isiBawaan(user.role),
      })
    );
  };

  const openCreateWithoutAccount = () => {
    setProfileError('');
    setProfileModal(
      emptyProfileForm({
        user_id: null,
        full_name: '',
        staff_category: 'perawat',
        compensation_scheme: 'fee_saja',
        default_fee_type: 'nominal_per_tindakan',
        default_fee_value: 15000,
        ...isiBawaan('perawat'),
      })
    );
  };

  const openEditProfile = (profile) => {
    setProfileError('');
    setProfileModal(emptyProfileForm(profile));
  };

  const handleSaveProfile = async (e) => {
    e.preventDefault();
    const err = validasiProfilKompensasi(profileModal);
    if (err) {
      setProfileError(err);
      return;
    }
    setSavingProfile(true);
    setProfileError('');

    const res = profileModal.id
      ? await payrollService.updateProfile(profileModal.id, profileModal)
      : await payrollService.createProfile(profileModal);

    setSavingProfile(false);
    if (!res.success) {
      setProfileError(res.error || 'Gagal menyimpan profil kompensasi.');
      return;
    }

    toast.success(
      profileModal.id ? 'Profil kompensasi diperbarui.' : 'Profil kompensasi berhasil dibuat.'
    );
    setProfileModal(null);
    loadAll();
  };

  const handleToggleActive = async (profile) => {
    const nextActive = !profile.is_active;
    const res = await payrollService.toggleProfileActive(profile.id, nextActive);
    if (!res.success) {
      toast.error(res.error || 'Gagal mengubah status profil.');
      return;
    }
    toast.success(nextActive ? 'Profil staf diaktifkan.' : 'Profil staf dinonaktifkan.');
    loadAll();
  };

  const handleDeleteProfile = async (profile) => {
    const res = await payrollService.deleteProfile(profile.id);
    if (!res.success) {
      toast.warning(res.error || 'Profil tidak dapat dihapus.');
      return;
    }
    toast.success('Profil kompensasi dihapus.');
    loadAll();
  };

  // --- Override Rules ---
  const openRulesModal = async (profile) => {
    setRulesProfile(profile);
    setRuleForm(emptyRuleForm(profile.id));
    setRuleError('');
    setLoadingRules(true);
    const res = await payrollService.listFeeRules(profile.id);
    setLoadingRules(false);
    if (res.success) {
      setRules(res.data || []);
    } else {
      setRules([]);
      setRuleError(res.error || 'Gagal memuat aturan override.');
    }
  };

  const handleSaveRule = async (e) => {
    e.preventDefault();
    const payload = {
      staff_profile_id: rulesProfile.id,
      treatment_id: ruleForm.target_kind === 'treatment' ? ruleForm.treatment_id || null : null,
      treatment_category:
        ruleForm.target_kind === 'category' ? ruleForm.treatment_category.trim() || null : null,
      fee_type: ruleForm.fee_type,
      fee_value: Number(ruleForm.fee_value || 0),
      modal_deduction_mode: ruleForm.modal_deduction_mode || null,
    };

    const err = validasiAturanFee(payload);
    if (err) {
      setRuleError(err);
      return;
    }

    setSavingRule(true);
    setRuleError('');
    const res = await payrollService.createFeeRule(payload);
    setSavingRule(false);
    if (!res.success) {
      setRuleError(res.error || 'Gagal menambah override fee.');
      return;
    }

    toast.success('Aturan override fee berhasil ditambahkan.');
    setRules((prev) => [res.data, ...prev]);
    setRuleForm(emptyRuleForm(rulesProfile.id));
  };

  const handleDeleteRule = async (ruleId) => {
    const res = await payrollService.deleteFeeRule(ruleId);
    if (!res.success) {
      toast.error(res.error || 'Gagal menghapus aturan override.');
      return;
    }
    toast.success('Aturan override dihapus.');
    setRules((prev) => prev.filter((r) => r.id !== ruleId));
  };

  return (
    <div className="space-y-6">
      {/* Header & Aksi Utama */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 flex-wrap">
            <h2 className="text-xl font-bold text-gray-900 dark:text-white flex items-center gap-2">
              <Users size={22} className="text-[var(--color-accent)]" />
              Pengaturan Kompensasi & Fee Staf
            </h2>
            <Badge variant="outline" className="text-xs">
              {getFeeBasisLabel(profiles[0])}
            </Badge>
          </div>
          <p className="text-sm text-gray-600 dark:text-gray-400 mt-1">
            Atur gaji pokok, tunjangan, skema fee, mode potong modal, dan override per tindakan/kategori.
          </p>
        </div>
        <Button onClick={openCreateWithoutAccount} variant="primary" className="shrink-0">
          <UserPlus size={16} className="mr-2" />
          Tambah Perawat / Asisten Tanpa Akun
        </Button>
      </div>

      {/* Catatan aturan & batasan K5 */}
      <div className="rounded-xl border border-blue-200 dark:border-blue-800/60 bg-blue-50/70 dark:bg-blue-950/30 p-4 text-sm text-blue-900 dark:text-blue-200 flex items-start gap-3">
        <Info size={18} className="shrink-0 mt-0.5 text-blue-600 dark:text-blue-400" />
        <div className="space-y-1">
          <p className="font-medium">
            Ketentuan perhitungan (dasar: uang yang diterima, waktu WIB):
          </p>
          <ul className="list-disc list-inside text-xs space-y-0.5 text-blue-800 dark:text-blue-300">
            <li>Prioritas aturan: Override tindakan spesifik → Override kategori tindakan → Default profil.</li>
            <li>
              Tagihan yang dibayar sebagian dihitung sebesar uang yang masuk. Cicilan paket perawatan
              ikut menjadi dasar fee dokter paketnya.
            </li>
            <li>Profil yang sudah memiliki slip gaji tidak dapat dihapus; gunakan tombol Nonaktifkan.</li>
          </ul>
        </div>
      </div>

      {/* Panel Dokter Penanggung Jawab Medis (KV2) */}
      {activeDoctors.length > 0 && (
        <Card>
          <CardContent className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-start gap-2.5">
              <Award size={18} className="text-[var(--color-accent)] shrink-0 mt-0.5" />
              <div>
                <h3 className="text-sm font-semibold text-gray-900 dark:text-white">
                  Dokter Penanggung Jawab Medis (PJ Medis)
                </h3>
                <p className="text-xs text-gray-500 dark:text-gray-400">
                  Maksimal 1 dokter per klinik. Berhak menerima bonus target omzet PJ Medis dan melakukan audit klinis.
                </p>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <label htmlFor="medical-director-select" className="sr-only">
                Pilih Dokter Penanggung Jawab Medis
              </label>
              <select
                id="medical-director-select"
                aria-label="Pilih Dokter Penanggung Jawab Medis"
                value={selectedMedicalDirectorId}
                onChange={(e) => setSelectedMedicalDirectorId(e.target.value)}
                className="rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900 px-3 py-2 text-sm text-gray-900 dark:text-white"
              >
                <option value="">-- Belum Ditetapkan --</option>
                {activeDoctors.map((doc) => (
                  <option key={doc.id} value={doc.id}>
                    {doc.full_name} (Dokter)
                  </option>
                ))}
              </select>
              <Button
                size="sm"
                variant="primary"
                onClick={handleSetMedicalDirector}
                disabled={savingMedicalDirector}
              >
                {savingMedicalDirector ? 'Menyimpan...' : 'Tetapkan PJ Medis'}
              </Button>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Daftar Staf */}
      {loading ? (
        <Card>
          <CardContent className="p-8 flex items-center justify-center text-gray-500 dark:text-gray-400 gap-2"><Memuat bentuk="baris"><Loader2 size={18} className="animate-spin" />
            Memuat data kompensasi staf...</Memuat></CardContent>
        </Card>
      ) : loadError ? (
        <Card>
          <CardContent className="p-6 text-center text-red-600 dark:text-red-400 flex flex-col items-center gap-2">
            <AlertCircle size={22} />
            <p className="text-sm">{terjemahkanGalat(loadError)}</p>
            <Button variant="outline" size="sm" onClick={loadAll}>
              Coba Lagi
            </Button>
          </CardContent>
        </Card>
      ) : combinedStaff.length === 0 ? (
        <Card>
          <CardContent className="p-8 text-center text-gray-500 dark:text-gray-400">
            Belum ada pengguna klinik atau profil staf. Klik tombol &ldquo;Tambah Perawat / Asisten
            Tanpa Akun&rdquo; untuk memulai.
          </CardContent>
        </Card>
      ) : (
        <Card>
          <CardContent className="p-0 overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="bg-gray-50 dark:bg-gray-800/70 text-xs uppercase text-gray-500 dark:text-gray-400 border-b border-gray-200 dark:border-gray-700">
                <tr>
                  <th className="px-4 py-3">Nama & Kategori</th>
                  <th className="px-4 py-3">Skema</th>
                  <th className="px-4 py-3">Gaji & Tunjangan</th>
                  <th className="px-4 py-3">Fee Default & Mode</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100 dark:divide-gray-800">
                {combinedStaff.map((row) => {
                  const p = row.profile;
                  return (
                    <tr
                      key={row.key}
                      className="hover:bg-gray-50/70 dark:hover:bg-gray-800/40 transition-colors"
                    >
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-semibold text-gray-900 dark:text-white">
                            {row.displayName}
                          </span>
                          {row.user?.is_medical_director && (
                            <Badge variant="info" className="text-[11px]">
                              PJ Medis
                            </Badge>
                          )}
                        </div>
                        <div className="text-xs text-gray-500 dark:text-gray-400 flex items-center gap-2 mt-0.5">
                          <span>{row.roleLabel}</span>
                          <span>•</span>
                          <span>{row.hasAccount ? 'Punya akun' : 'Tanpa akun'}</span>
                        </div>
                      </td>

                      <td className="px-4 py-3">
                        {p ? (
                          <div>
                            <span className="font-medium text-gray-800 dark:text-gray-200">
                              {getCompensationSchemeLabel(p.compensation_scheme)}
                            </span>
                            <div className="text-[11px] text-gray-500 dark:text-gray-400">
                              {getFeeBasisLabel(p)}
                            </div>
                          </div>
                        ) : (
                          <span className="text-xs italic text-gray-400">Belum diatur</span>
                        )}
                      </td>

                      <td className="px-4 py-3">
                        {p ? (
                          p.compensation_scheme === 'fee_saja' ? (
                            <span className="text-xs text-gray-400">Diabaikan (Fee Saja)</span>
                          ) : (
                            <div className="text-xs space-y-0.5">
                              <div className="text-gray-900 dark:text-gray-100 font-medium">
                                Pokok: {formatRupiahPayroll(p.base_salary_idr)}
                              </div>
                              {Number(p.fixed_allowance_idr) > 0 && (
                                <div className="text-gray-500 dark:text-gray-400">
                                  Tunjangan: {formatRupiahPayroll(p.fixed_allowance_idr)}
                                </div>
                              )}
                            </div>
                          )
                        ) : (
                          '-'
                        )}
                      </td>

                      <td className="px-4 py-3">
                        {p ? (
                          p.compensation_scheme === 'gaji_saja' ? (
                            <span className="text-xs text-gray-400">Tanpa fee</span>
                          ) : (
                            <div className="text-xs space-y-0.5">
                              <div className="font-medium text-gray-900 dark:text-gray-100">
                                {formatTarifFee(p.default_fee_type, p.default_fee_value)}
                              </div>
                              <div className="text-gray-500 dark:text-gray-400">
                                {getModalDeductionModeLabel(p.modal_deduction_mode)}
                              </div>
                              {Number(p.min_revenue_threshold_idr) > 0 && (
                                <div className="text-amber-600 dark:text-amber-400">
                                  Ambang omzet: {formatRupiahPayroll(p.min_revenue_threshold_idr)}
                                </div>
                              )}
                            </div>
                          )
                        ) : (
                          '-'
                        )}
                      </td>

                      <td className="px-4 py-3">
                        {!p ? (
                          <Badge variant="outline">Belum Diatur</Badge>
                        ) : p.is_active ? (
                          <Badge variant="success">Aktif</Badge>
                        ) : (
                          <Badge variant="secondary">Nonaktif</Badge>
                        )}
                      </td>

                      <td className="px-4 py-3 text-right">
                        <div className="inline-flex items-center gap-1.5 flex-wrap justify-end">
                          {!p ? (
                            <Button
                              size="sm"
                              variant="primary"
                              onClick={() => openCreateFromUser(row.user)}
                            >
                              <Plus size={14} className="mr-1" />
                              Atur Profil
                            </Button>
                          ) : (
                            <>
                              <Button
                                size="sm"
                                variant="outline"
                                onClick={() => openEditProfile(p)}
                                title="Edit profil kompensasi"
                              >
                                <Pencil size={14} className="mr-1" />
                                Edit
                              </Button>
                              {p.compensation_scheme !== 'gaji_saja' && (
                                <>
                                  <Button
                                    size="sm"
                                    variant="outline"
                                    onClick={() => openTiersModal(p)}
                                    title="Atur braket tier fee progresif"
                                  >
                                    <Layers size={14} className="mr-1" />
                                    Tier Progresif
                                  </Button>
                                  <Button
                                    size="sm"
                                    variant="outline"
                                    onClick={() => openRulesModal(p)}
                                    title="Atur override per tindakan atau kategori"
                                  >
                                    <Sliders size={14} className="mr-1" />
                                    Override
                                  </Button>
                                </>
                              )}
                              <Button
                                size="sm"
                                variant="ghost"
                                onClick={() => handleToggleActive(p)}
                                title={p.is_active ? 'Nonaktifkan profil' : 'Aktifkan profil'}
                              >
                                <Power size={14} className="mr-1" />
                                {p.is_active ? 'Nonaktifkan' : 'Aktifkan'}
                              </Button>
                              <Button
                                size="sm"
                                variant="ghost"
                                className="text-red-600 hover:text-red-700"
                                onClick={() => handleDeleteProfile(p)}
                                title="Hapus profil (bila belum punya slip)"
                                aria-label={`Hapus ${p.full_name}`}
                              >
                                <Trash2 size={14} />
                              </Button>
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </CardContent>
        </Card>
      )}

      {/* Modal Tambah / Edit Profil Kompensasi */}
      {profileModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-gray-900/50 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-label="Form Profil Kompensasi"
        >
          <div className="bg-white dark:bg-gray-800 rounded-xl shadow-xl w-full max-w-2xl max-h-[92vh] overflow-hidden flex flex-col">
            <div className="px-6 py-4 border-b border-gray-200 dark:border-gray-700 flex justify-between items-center">
              <h3 className="text-lg font-semibold text-gray-900 dark:text-white">
                {profileModal.id
                  ? 'Edit Profil Kompensasi Staf'
                  : profileModal.user_id
                    ? 'Buat Profil Kompensasi Pengguna'
                    : 'Tambah Perawat / Asisten Tanpa Akun'}
              </h3>
              <button
                type="button"
                onClick={() => setProfileModal(null)}
                aria-label="Tutup"
                className="text-gray-400 hover:text-gray-600 dark:hover:text-gray-200"
              >
                <X size={20} />
              </button>
            </div>

            <form onSubmit={handleSaveProfile} className="p-6 overflow-y-auto space-y-4">
              {profileError && (
                <div className="p-3 rounded-lg bg-red-50 dark:bg-red-900/30 border border-red-200 dark:border-red-800 text-sm text-red-700 dark:text-red-300">
                  {terjemahkanGalat(profileError)}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className={labelCls} htmlFor="scp-full-name">
                    Nama Lengkap Staf
                  </label>
                  <input
                    id="scp-full-name"
                    type="text"
                    required
                    value={profileModal.full_name}
                    onChange={(e) =>
                      setProfileModal((s) => ({ ...s, full_name: e.target.value }))
                    }
                    className={inputCls}
                    placeholder="mis. drg. Wulan atau Perawat Dina"
                  />
                </div>

                <div>
                  <label className={labelCls} htmlFor="scp-category">
                    Kategori Staf
                  </label>
                  <select
                    id="scp-category"
                    value={profileModal.staff_category}
                    onChange={(e) =>
                      setProfileModal((s) => ({ ...s, staff_category: e.target.value }))
                    }
                    className={inputCls}
                  >
                    {Object.entries(STAFF_CATEGORY_LABELS).map(([k, v]) => (
                      <option key={k} value={k}>
                        {v}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className={labelCls} htmlFor="scp-scheme">
                  Skema Kompensasi
                </label>
                <select
                  id="scp-scheme"
                  value={profileModal.compensation_scheme}
                  onChange={(e) =>
                    setProfileModal((s) => ({ ...s, compensation_scheme: e.target.value }))
                  }
                  className={inputCls}
                >
                  {Object.entries(COMPENSATION_SCHEME_LABELS).map(([k, v]) => (
                    <option key={k} value={k}>
                      {v}
                    </option>
                  ))}
                </select>
                {profileModal.compensation_scheme === 'fee_saja' && (
                  <p className="text-xs text-amber-600 dark:text-amber-400 mt-1">
                    Pada skema Fee Saja, gaji pokok dan tunjangan tetap diabaikan (dihitung Rp 0).
                  </p>
                )}
              </div>

              {profileModal.compensation_scheme !== 'fee_saja' && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className={labelCls} htmlFor="scp-base-salary">
                      Gaji Pokok (Rp)
                    </label>
                    <input
                      id="scp-base-salary"
                      type="number"
                      min="0"
                      step="1000"
                      value={profileModal.base_salary_idr}
                      onChange={(e) =>
                        setProfileModal((s) => ({ ...s, base_salary_idr: e.target.value }))
                      }
                      className={inputCls}
                    />
                  </div>
                  <div>
                    <label className={labelCls} htmlFor="scp-allowance">
                      Tunjangan Tetap (Rp)
                    </label>
                    <input
                      id="scp-allowance"
                      type="number"
                      min="0"
                      step="1000"
                      value={profileModal.fixed_allowance_idr}
                      onChange={(e) =>
                        setProfileModal((s) => ({ ...s, fixed_allowance_idr: e.target.value }))
                      }
                      className={inputCls}
                    />
                  </div>
                </div>
              )}

              {profileModal.compensation_scheme !== 'gaji_saja' && (
                <>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className={labelCls} htmlFor="scp-fee-type">
                        Tipe Fee Default
                      </label>
                      <select
                        id="scp-fee-type"
                        value={profileModal.default_fee_type}
                        onChange={(e) =>
                          setProfileModal((s) => ({ ...s, default_fee_type: e.target.value }))
                        }
                        className={inputCls}
                      >
                        {Object.entries(FEE_TYPE_LABELS).map(([k, v]) => (
                          <option key={k} value={k}>
                            {v}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className={labelCls} htmlFor="scp-fee-value">
                        {profileModal.default_fee_type === 'persen_net'
                          ? 'Nilai Fee Default (% — maks. 100)'
                          : 'Nilai Fee Default (Rp)'}
                      </label>
                      <input
                        id="scp-fee-value"
                        type="number"
                        min="0"
                        max={profileModal.default_fee_type === 'persen_net' ? '100' : undefined}
                        step="any"
                        value={profileModal.default_fee_value}
                        onChange={(e) =>
                          setProfileModal((s) => ({ ...s, default_fee_value: e.target.value }))
                        }
                        className={inputCls}
                      />
                    </div>
                  </div>

                  <div>
                    <label className={labelCls} htmlFor="scp-modal-mode">
                      Mode Potong Modal
                    </label>
                    <select
                      id="scp-modal-mode"
                      value={profileModal.modal_deduction_mode}
                      onChange={(e) =>
                        setProfileModal((s) => ({ ...s, modal_deduction_mode: e.target.value }))
                      }
                      className={inputCls}
                    >
                      {Object.entries(MODAL_DEDUCTION_MODE_LABELS).map(([k, v]) => (
                        <option key={k} value={k}>
                          {v}
                        </option>
                      ))}
                    </select>
                    <div className="mt-2 p-3 rounded-lg bg-gray-50 dark:bg-gray-900/60 border border-gray-200 dark:border-gray-700 text-xs text-gray-600 dark:text-gray-300">
                      {MODAL_DEDUCTION_MODE_DESCRIPTIONS[profileModal.modal_deduction_mode]}
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className={labelCls} htmlFor="scp-fee-basis">
                        Basis Perhitungan Fee
                      </label>
                      <select
                        id="scp-fee-basis"
                        value={profileModal.fee_basis || 'cash_collected'}
                        onChange={(e) =>
                          setProfileModal((s) => ({ ...s, fee_basis: e.target.value }))
                        }
                        className={inputCls}
                      >
                        {Object.entries(FEE_BASIS_OPTIONS).map(([k, v]) => (
                          <option key={k} value={k}>
                            {v}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className={labelCls} htmlFor="scp-discount-policy">
                        Kebijakan Diskon
                      </label>
                      <select
                        id="scp-discount-policy"
                        value={profileModal.discount_policy || 'shared_net'}
                        onChange={(e) =>
                          setProfileModal((s) => ({ ...s, discount_policy: e.target.value }))
                        }
                        className={inputCls}
                      >
                        {Object.entries(DISCOUNT_POLICY_LABELS).map(([k, v]) => (
                          <option key={k} value={k}>
                            {v}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <div>
                    <label className={labelCls} htmlFor="scp-nominal-recall">
                      Nominal per Pasien Recall Datang (Rp)
                    </label>
                    <input
                      id="scp-nominal-recall"
                      type="number"
                      min="0"
                      step="1000"
                      value={profileModal.nominal_per_recall_idr ?? 0}
                      onChange={(e) =>
                        setProfileModal((s) => ({ ...s, nominal_per_recall_idr: e.target.value }))
                      }
                      className={inputCls}
                    />
                  </div>

                  <div>
                    <label className={labelCls} htmlFor="scp-threshold">
                      Ambang Omzet Net Minimum (Rp, 0 = tanpa ambang)
                    </label>
                    <input
                      id="scp-threshold"
                      type="number"
                      min="0"
                      step="10000"
                      value={profileModal.min_revenue_threshold_idr}
                      onChange={(e) =>
                        setProfileModal((s) => ({
                          ...s,
                          min_revenue_threshold_idr: e.target.value,
                        }))
                      }
                      className={inputCls}
                    />
                    <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">
                      Bila omzet net staf dalam 1 bulan di bawah ambang ini, total fee otomatis
                      menjadi Rp 0.
                    </p>
                  </div>
                </>
              )}

              <div className="flex justify-end gap-2 pt-3 border-t border-gray-200 dark:border-gray-700">
                <Button type="button" variant="outline" onClick={() => setProfileModal(null)}>
                  Batal
                </Button>
                <Button type="submit" variant="primary" disabled={savingProfile}>
                  {savingProfile ? (
                    <>
                      <Loader2 size={14} className="mr-2 animate-spin" />
                      Menyimpan...
                    </>
                  ) : (
                    <>
                      <CheckCircle2 size={14} className="mr-2" />
                      Simpan Profil
                    </>
                  )}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Tier Fee Progresif (KV2: staff_fee_tiers) */}
      {tiersProfile && tierForm && (
        <div
          className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-gray-900/50 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-label="Tier Fee Progresif"
        >
          <div className="bg-white dark:bg-gray-800 rounded-xl shadow-xl w-full max-w-2xl max-h-[90vh] overflow-hidden flex flex-col">
            <div className="px-6 py-4 border-b border-gray-200 dark:border-gray-700 flex justify-between items-center">
              <div>
                <h3 className="text-base font-semibold text-gray-900 dark:text-white">
                  Tier Fee Progresif — {tiersProfile.full_name}
                </h3>
                <p className="text-xs text-gray-500 dark:text-gray-400">
                  Berlaku berjenjang atas total basis fee default (persen_net). Override per tindakan tetap didahulukan.
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setTiersProfile(null);
                  setTierForm(null);
                }}
                aria-label="Tutup modal tier"
                className="text-gray-400 hover:text-gray-600 dark:hover:text-gray-200"
              >
                <X size={20} />
              </button>
            </div>

            <div className="p-6 overflow-y-auto space-y-5">
              <form onSubmit={handleSaveTier} className="space-y-3 p-4 rounded-xl bg-gray-50 dark:bg-gray-900/50 border border-gray-200 dark:border-gray-700">
                <div className="text-xs font-semibold text-gray-700 dark:text-gray-300">
                  {tierForm.id ? 'Edit Braket Tier' : 'Tambah Braket Tier Baru'}
                </div>
                {tierError && (
                  <div
                    role="alert"
                    className="p-2.5 rounded-lg bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800 text-xs text-red-700 dark:text-red-300"
                  >
                    {terjemahkanGalat(tierError)}
                  </div>
                )}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  <div>
                    <label htmlFor="tier-order" className="block text-xs font-medium text-gray-600 dark:text-gray-400 mb-1">
                      Urutan Tier
                    </label>
                    <input
                      id="tier-order"
                      type="number"
                      min="1"
                      required
                      value={tierForm.tier_order}
                      onChange={(e) => setTierForm((s) => ({ ...s, tier_order: Number(e.target.value) }))}
                      className={inputCls}
                    />
                  </div>
                  <div>
                    <label htmlFor="tier-min" className="block text-xs font-medium text-gray-600 dark:text-gray-400 mb-1">
                      Batas Bawah (Rp)
                    </label>
                    <input
                      id="tier-min"
                      type="number"
                      min="0"
                      step="100000"
                      required
                      value={tierForm.min_basis_idr}
                      onChange={(e) => setTierForm((s) => ({ ...s, min_basis_idr: e.target.value }))}
                      className={inputCls}
                    />
                  </div>
                  <div>
                    <label htmlFor="tier-max" className="block text-xs font-medium text-gray-600 dark:text-gray-400 mb-1">
                      Batas Atas (kosong = ∞)
                    </label>
                    <input
                      id="tier-max"
                      type="number"
                      min="0"
                      step="100000"
                      value={tierForm.max_basis_idr}
                      onChange={(e) => setTierForm((s) => ({ ...s, max_basis_idr: e.target.value }))}
                      placeholder="Tak terbatas"
                      className={inputCls}
                    />
                  </div>
                  <div>
                    <label htmlFor="tier-percent" className="block text-xs font-medium text-gray-600 dark:text-gray-400 mb-1">
                      Fee (%)
                    </label>
                    <input
                      id="tier-percent"
                      type="number"
                      min="0"
                      max="100"
                      step="0.5"
                      required
                      value={tierForm.fee_percent}
                      onChange={(e) => setTierForm((s) => ({ ...s, fee_percent: e.target.value }))}
                      className={inputCls}
                    />
                  </div>
                </div>
                <div className="flex justify-end gap-2">
                  {tierForm.id && (
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() => setTierForm(emptyTierForm(tiersProfile.id, tiers.length + 1))}
                    >
                      Batal Edit
                    </Button>
                  )}
                  <Button type="submit" size="sm" variant="primary" disabled={savingTier}>
                    {savingTier ? 'Menyimpan...' : tierForm.id ? 'Simpan Perubahan' : 'Tambah Braket Tier'}
                  </Button>
                </div>
              </form>

              {loadingTiers ? (
                <div className="py-6 text-center text-xs text-gray-500">Memuat tier progresif...</div>
              ) : tiers.length === 0 ? (
                <div className="py-6 text-center text-xs text-gray-500 border border-dashed border-gray-200 dark:border-gray-700 rounded-lg">
                  Belum ada braket tier progresif. Fee menggunakan tarif default profil.
                </div>
              ) : (
                <table className="w-full text-sm text-left border border-gray-200 dark:border-gray-700 rounded-lg overflow-hidden">
                  <thead className="bg-gray-50 dark:bg-gray-900/70 text-xs uppercase text-gray-500 dark:text-gray-400">
                    <tr>
                      <th className="px-3 py-2">Tier</th>
                      <th className="px-3 py-2">Rentang Basis</th>
                      <th className="px-3 py-2 text-right">Tarif Fee</th>
                      <th className="px-3 py-2 text-right">Aksi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100 dark:divide-gray-800 tabular-nums">
                    {tiers.map((t) => (
                      <tr key={t.id}>
                        <td className="px-3 py-2 font-semibold">Tier {t.tier_order}</td>
                        <td className="px-3 py-2">
                          {formatRupiahPayroll(t.min_basis_idr)} –{' '}
                          {t.max_basis_idr === null || t.max_basis_idr === undefined
                            ? 'Tak terbatas'
                            : formatRupiahPayroll(t.max_basis_idr)}
                        </td>
                        <td className="px-3 py-2 text-right font-semibold text-blue-600 dark:text-blue-400">
                          {Number(t.fee_percent)}%
                        </td>
                        <td className="px-3 py-2 text-right whitespace-nowrap">
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={() =>
                              setTierForm({
                                id: t.id,
                                staff_profile_id: t.staff_profile_id,
                                tier_order: t.tier_order,
                                min_basis_idr: t.min_basis_idr,
                                max_basis_idr: t.max_basis_idr ?? '',
                                fee_percent: t.fee_percent,
                              })
                            }
                          >
                            <Pencil size={13} />
                          </Button>
                          <Button
                            size="sm"
                            variant="ghost"
                            className="text-red-600"
                            onClick={() => handleDeleteTier(t.id)}
                          >
                            <Trash2 size={13} />
                          </Button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Modal Override Aturan Fee */}
      {rulesProfile && ruleForm && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-gray-900/50 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-label="Aturan Override Fee"
        >
          <div className="bg-white dark:bg-gray-800 rounded-xl shadow-xl w-full max-w-3xl max-h-[92vh] overflow-hidden flex flex-col">
            <div className="px-6 py-4 border-b border-gray-200 dark:border-gray-700 flex justify-between items-center">
              <div>
                <h3 className="text-lg font-semibold text-gray-900 dark:text-white">
                  Override Fee — {rulesProfile.full_name}
                </h3>
                <p className="text-xs text-gray-500 dark:text-gray-400">
                  Prioritas: Tindakan spesifik → Kategori tindakan → Default profil (
                  {formatTarifFee(rulesProfile.default_fee_type, rulesProfile.default_fee_value)})
                </p>
              </div>
              <button
                type="button"
                onClick={() => setRulesProfile(null)}
                aria-label="Tutup"
                className="text-gray-400 hover:text-gray-600 dark:hover:text-gray-200"
              >
                <X size={20} />
              </button>
            </div>

            <div className="p-6 overflow-y-auto space-y-5">
              {ruleError && (
                <div className="p-3 rounded-lg bg-red-50 dark:bg-red-900/30 border border-red-200 dark:border-red-800 text-sm text-red-700 dark:text-red-300">
                  {terjemahkanGalat(ruleError)}
                </div>
              )}

              {/* Form tambah override */}
              <form
                onSubmit={handleSaveRule}
                className="p-4 rounded-xl bg-gray-50 dark:bg-gray-900/60 border border-gray-200 dark:border-gray-700 space-y-3"
              >
                <div className="text-sm font-semibold text-gray-800 dark:text-gray-200">
                  Tambah Override Baru
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className={labelCls} htmlFor="rule-target-kind">
                      Sasaran Override
                    </label>
                    <select
                      id="rule-target-kind"
                      value={ruleForm.target_kind}
                      onChange={(e) =>
                        setRuleForm((s) => ({
                          ...s,
                          target_kind: e.target.value,
                          treatment_id: '',
                          treatment_category: '',
                        }))
                      }
                      className={inputCls}
                    >
                      <option value="treatment">Tindakan Spesifik</option>
                      <option value="category">Kategori Tindakan</option>
                    </select>
                  </div>

                  {ruleForm.target_kind === 'treatment' ? (
                    <div>
                      <label className={labelCls} htmlFor="rule-treatment-id">
                        Pilih Tindakan
                      </label>
                      <select
                        id="rule-treatment-id"
                        value={ruleForm.treatment_id}
                        onChange={(e) =>
                          setRuleForm((s) => ({ ...s, treatment_id: e.target.value }))
                        }
                        className={inputCls}
                      >
                        <option value="">-- Pilih tindakan --</option>
                        {treatments.map((t) => (
                          <option key={t.id} value={t.id}>
                            {t.nama_treatment} {t.kategori ? `(${t.kategori})` : ''}
                          </option>
                        ))}
                      </select>
                    </div>
                  ) : (
                    <div>
                      <label className={labelCls} htmlFor="rule-category">
                        Kategori Tindakan
                      </label>
                      <input
                        id="rule-category"
                        type="text"
                        list="payroll-treatment-categories"
                        value={ruleForm.treatment_category}
                        onChange={(e) =>
                          setRuleForm((s) => ({ ...s, treatment_category: e.target.value }))
                        }
                        className={inputCls}
                        placeholder="mis. Ortodonti"
                      />
                      <datalist id="payroll-treatment-categories">
                        {treatmentCategories.map((c) => (
                          <option key={c} value={c} />
                        ))}
                      </datalist>
                    </div>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className={labelCls} htmlFor="rule-fee-type">
                      Tipe Fee
                    </label>
                    <select
                      id="rule-fee-type"
                      value={ruleForm.fee_type}
                      onChange={(e) => setRuleForm((s) => ({ ...s, fee_type: e.target.value }))}
                      className={inputCls}
                    >
                      {Object.entries(RULE_FEE_TYPE_LABELS).map(([k, v]) => (
                        <option key={k} value={k}>
                          {v}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className={labelCls} htmlFor="rule-fee-value">
                      {ruleForm.fee_type === 'persen_net' ? 'Persentase (%)' : 'Nominal (Rp)'}
                    </label>
                    <input
                      id="rule-fee-value"
                      type="number"
                      min="0"
                      max={ruleForm.fee_type === 'persen_net' ? '100' : undefined}
                      step="any"
                      value={ruleForm.fee_value}
                      onChange={(e) => setRuleForm((s) => ({ ...s, fee_value: e.target.value }))}
                      className={inputCls}
                      placeholder={ruleForm.fee_type === 'persen_net' ? 'mis. 50' : 'mis. 25000'}
                    />
                  </div>
                  <div>
                    <label className={labelCls} htmlFor="rule-modal-mode">
                      Mode Modal (opsional)
                    </label>
                    <select
                      id="rule-modal-mode"
                      value={ruleForm.modal_deduction_mode}
                      onChange={(e) =>
                        setRuleForm((s) => ({ ...s, modal_deduction_mode: e.target.value }))
                      }
                      className={inputCls}
                    >
                      <option value="">Ikuti default profil</option>
                      {Object.entries(MODAL_DEDUCTION_MODE_LABELS).map(([k, v]) => (
                        <option key={k} value={k}>
                          {v}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="flex justify-end">
                  <Button type="submit" size="sm" variant="primary" disabled={savingRule}>
                    <Plus size={14} className="mr-1" />
                    {savingRule ? 'Menyimpan...' : 'Tambah Override'}
                  </Button>
                </div>
              </form>

              {/* Tabel daftar override */}
              <div>
                <h4 className="text-sm font-semibold text-gray-800 dark:text-gray-200 mb-2">
                  Daftar Override Aktif ({rules.length})
                </h4>
                {loadingRules ? (
                  <div className="text-sm text-gray-500 py-4 flex items-center gap-2">
                    <Loader2 size={16} className="animate-spin" /> Memuat override...
                  </div>
                ) : rules.length === 0 ? (
                  <div className="text-sm text-gray-500 dark:text-gray-400 py-4 text-center border border-dashed border-gray-200 dark:border-gray-700 rounded-lg">
                    Belum ada aturan override. Semua tindakan mengikuti tarif default profil.
                  </div>
                ) : (
                  <div className="overflow-x-auto border border-gray-200 dark:border-gray-700 rounded-lg">
                    <table className="w-full text-sm text-left">
                      <thead className="bg-gray-50 dark:bg-gray-800/70 text-xs uppercase text-gray-500 dark:text-gray-400">
                        <tr>
                          <th className="px-3 py-2">Sasaran</th>
                          <th className="px-3 py-2">Tarif</th>
                          <th className="px-3 py-2">Mode Potong Modal</th>
                          <th className="px-3 py-2 text-right">Hapus</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-gray-100 dark:divide-gray-800">
                        {rules.map((r) => (
                          <tr key={r.id}>
                            <td className="px-3 py-2 font-medium text-gray-900 dark:text-white">
                              {r.treatment_id ? (
                                <span>
                                  Tindakan:{' '}
                                  {r.treatment?.nama_treatment ||
                                    treatments.find((t) => t.id === r.treatment_id)?.nama_treatment ||
                                    r.treatment_id}
                                </span>
                              ) : (
                                <span>Kategori: {r.treatment_category}</span>
                              )}
                            </td>
                            <td className="px-3 py-2">
                              {formatTarifFee(r.fee_type, r.fee_value)}
                            </td>
                            <td className="px-3 py-2 text-xs text-gray-600 dark:text-gray-400">
                              {r.modal_deduction_mode
                                ? MODAL_DEDUCTION_MODE_LABELS[r.modal_deduction_mode]
                                : 'Ikuti default profil'}
                            </td>
                            <td className="px-3 py-2 text-right">
                              <Button
                                size="sm"
                                variant="ghost"
                                className="text-red-600"
                                onClick={() => handleDeleteRule(r.id)}
                                aria-label="Hapus override"
                              >
                                <Trash2 size={14} />
                              </Button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
