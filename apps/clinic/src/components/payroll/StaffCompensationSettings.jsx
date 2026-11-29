import React, { useCallback, useEffect, useMemo, useState } from 'react';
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
} from 'lucide-react';
import { Card, CardContent, Button, Badge } from '@dentiva/ui';
import { useToast } from '../common/ToastNotification';
import { userManagementService } from '../../services/userManagementService';
import { treatmentService } from '../../services/treatmentService';
import {
  payrollService,
  STAFF_CATEGORY_LABELS,
  COMPENSATION_SCHEME_LABELS,
  MODAL_DEDUCTION_MODE_LABELS,
  MODAL_DEDUCTION_MODE_DESCRIPTIONS,
  FEE_TYPE_LABELS,
  RULE_FEE_TYPE_LABELS,
  formatRupiahPayroll,
  formatTarifFee,
  getFeeBasisLabel,
  validasiProfilKompensasi,
  validasiAturanFee,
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
    is_active: prefill.is_active !== undefined ? prefill.is_active : true,
    fee_basis: prefill.fee_basis,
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
    if (uRes.success) setUsers(uRes.data || []);
    if (tRes.success) setTreatments(tRes.data || []);
    setLoading(false);
  }, []);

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

  const openCreateFromUser = (user) => {
    setProfileError('');
    setProfileModal(
      emptyProfileForm({
        user_id: user.id,
        full_name: user.full_name || '',
        staff_category: mapRoleToCategory(user.role),
        compensation_scheme: user.role === 'dokter' ? 'fee_plus_gaji' : 'gaji_saja',
        default_fee_type: user.role === 'resepsionis' ? 'nominal_per_pasien' : 'persen_net',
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
            Ketentuan perhitungan (Basis: uang masuk / pembayaran lunas WIB):
          </p>
          <ul className="list-disc list-inside text-xs space-y-0.5 text-blue-800 dark:text-blue-300">
            <li>Prioritas aturan: Override tindakan spesifik → Override kategori tindakan → Default profil.</li>
            <li>
              Uang cicilan paket perawatan (biaya tambahan) tidak menghasilkan fee otomatis; gunakan
              bonus manual pada halaman hitung penggajian bila klinik memberi fee paket.
            </li>
            <li>Profil yang sudah memiliki slip gaji tidak dapat dihapus; gunakan tombol Nonaktifkan.</li>
          </ul>
        </div>
      </div>

      {/* Daftar Staf */}
      {loading ? (
        <Card>
          <CardContent className="p-8 flex items-center justify-center text-gray-500 dark:text-gray-400 gap-2">
            <Loader2 size={18} className="animate-spin" />
            Memuat data kompensasi staf...
          </CardContent>
        </Card>
      ) : loadError ? (
        <Card>
          <CardContent className="p-6 text-center text-red-600 dark:text-red-400 flex flex-col items-center gap-2">
            <AlertCircle size={22} />
            <p className="text-sm">{loadError}</p>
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
                        <div className="font-semibold text-gray-900 dark:text-white">
                          {row.displayName}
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
                              {COMPENSATION_SCHEME_LABELS[p.compensation_scheme] || p.compensation_scheme}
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
                                {MODAL_DEDUCTION_MODE_LABELS[p.modal_deduction_mode] ||
                                  p.modal_deduction_mode}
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
                                <Button
                                  size="sm"
                                  variant="outline"
                                  onClick={() => openRulesModal(p)}
                                  title="Atur override per tindakan atau kategori"
                                >
                                  <Sliders size={14} className="mr-1" />
                                  Override
                                </Button>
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
                  {profileError}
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
                  {ruleError}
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
