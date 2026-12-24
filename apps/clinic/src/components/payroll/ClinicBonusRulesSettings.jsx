import React, { useCallback, useEffect, useState } from 'react';
import { terjemahkanGalat } from '../../utils/galatDatabase';
import Memuat from '../ui/Memuat';
import {
  Gift,
  Plus,
  Pencil,
  Trash2,
  Power,
  X,
  Loader2,
  AlertCircle,
  Info,
} from 'lucide-react';
import { Card, CardContent, Button, Badge } from '@dentiva/ui';
import { useToast } from '../common/ToastNotification';
import {
  payrollService,
  BONUS_RULE_TYPE_LABELS,
  BONUS_SPLIT_METHOD_LABELS,
  STAFF_CATEGORY_LABELS,
  formatRupiahPayroll,
  validasiBonusRule,
} from '../../services/payrollService';

const inputCls =
  'w-full rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900 px-3 py-2 text-sm text-gray-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[var(--color-accent)]';
const labelCls = 'block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1';

const ALL_CATEGORIES = ['dokter', 'perawat', 'resepsionis', 'manajer', 'lainnya'];

const isPercentRule = (ruleType) =>
  ruleType === 'revenue_target_pct' || ruleType === 'profit_share_pct';

function emptyBonusForm(prefill = {}) {
  return {
    id: prefill.id || null,
    rule_type: prefill.rule_type || 'revenue_target_pct',
    staff_profile_id: prefill.staff_profile_id || '',
    target_idr: prefill.target_idr ?? 0,
    bonus_value: prefill.bonus_value ?? 0,
    require_payment: prefill.require_payment !== undefined ? Boolean(prefill.require_payment) : true,
    eligible_categories: Array.isArray(prefill.eligible_categories)
      ? prefill.eligible_categories
      : [],
    split_method: prefill.split_method || 'equal',
    is_active: prefill.is_active !== undefined ? Boolean(prefill.is_active) : true,
    notes: prefill.notes || '',
  };
}

/**
 * Pengaturan Aturan Bonus Klinik (KV2: `clinic_bonus_rules`).
 * Mendukung 4 jenis bonus: `revenue_target_pct`, `profit_share_pct`,
 * `team_target_flat`, dan `recall_arrival_flat`.
 */
export default function ClinicBonusRulesSettings() {
  const toast = useToast();

  const [rules, setRules] = useState([]);
  const [profiles, setProfiles] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');

  const [modalForm, setModalForm] = useState(null);
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    setLoadError('');
    const [rRes, pRes] = await Promise.all([
      payrollService.listBonusRules(),
      payrollService.listProfiles(),
    ]);
    if (!rRes.success) {
      setLoadError(rRes.error || 'Gagal memuat aturan bonus klinik.');
      setRules([]);
    } else {
      setRules(rRes.data || []);
    }
    if (pRes.success) setProfiles(pRes.data || []);
    setLoading(false);
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const profileMap = Object.fromEntries(profiles.map((p) => [p.id, p]));

  const toggleCategory = (cat) => {
    setModalForm((prev) => {
      const list = Array.isArray(prev.eligible_categories) ? prev.eligible_categories : [];
      const next = list.includes(cat) ? list.filter((c) => c !== cat) : [...list, cat];
      return { ...prev, eligible_categories: next };
    });
  };

  const handleSave = async (e) => {
    e.preventDefault();
    const err = validasiBonusRule(modalForm);
    if (err) {
      setFormError(err);
      return;
    }

    setSaving(true);
    setFormError('');
    const res = modalForm.id
      ? await payrollService.updateBonusRule(modalForm.id, modalForm)
      : await payrollService.createBonusRule(modalForm);
    setSaving(false);

    if (!res.success) {
      setFormError(res.error || 'Gagal menyimpan aturan bonus.');
      return;
    }

    toast.success(modalForm.id ? 'Aturan bonus diperbarui.' : 'Aturan bonus berhasil ditambahkan.');
    setModalForm(null);
    loadData();
  };

  const handleToggleActive = async (rule) => {
    const next = !rule.is_active;
    const res = await payrollService.toggleBonusRuleActive(rule.id, next);
    if (!res.success) {
      toast.error(res.error || 'Gagal mengubah status aturan bonus.');
      return;
    }
    toast.success(next ? 'Aturan bonus diaktifkan.' : 'Aturan bonus dinonaktifkan.');
    loadData();
  };

  const handleDelete = async (rule) => {
    const res = await payrollService.deleteBonusRule(rule.id);
    if (!res.success) {
      toast.error(res.error || 'Gagal menghapus aturan bonus.');
      return;
    }
    toast.success('Aturan bonus dihapus.');
    loadData();
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-gray-900 dark:text-white flex items-center gap-2">
            <Gift size={22} className="text-[var(--color-accent)]" />
            Aturan Bonus Klinik
          </h2>
          <p className="text-sm text-gray-600 dark:text-gray-400 mt-1">
            Kelola bonus otomatis untuk Dokter PJ Medis, bagi hasil target tim, dan insentif recall pasien datang.
          </p>
        </div>
        <Button
          variant="primary"
          onClick={() => {
            setFormError('');
            setModalForm(emptyBonusForm());
          }}
        >
          <Plus size={16} className="mr-2" />
          Tambah Aturan Bonus
        </Button>
      </div>

      <div className="rounded-xl border border-blue-200 dark:border-blue-800/60 bg-blue-50/70 dark:bg-blue-950/30 p-4 text-xs text-blue-900 dark:text-blue-200 flex items-start gap-2.5">
        <Info size={16} className="shrink-0 mt-0.5 text-blue-600 dark:text-blue-400" />
        <p>
          Bonus otomatis dihitung dari uang kas masuk/laba periode berjalan dan dicatat terpisah pada kolom{' '}
          <strong>Bonus Otomatis</strong> (tidak menimpa Bonus Manual). Bonus tidak pernah dihitung dari
          jumlah tindakan medis untuk menjaga kepatuhan anti-overtreatment.
        </p>
      </div>

      {loading ? (
        <Card>
          <CardContent className="p-8 flex items-center justify-center gap-2 text-gray-500 dark:text-gray-400"><Memuat bentuk="baris"><Loader2 size={18} className="animate-spin" />
            Memuat aturan bonus klinik...</Memuat></CardContent>
        </Card>
      ) : loadError ? (
        <Card>
          <CardContent className="p-6 text-center text-red-600 dark:text-red-400 flex flex-col items-center gap-2">
            <AlertCircle size={20} />
            <p className="text-sm">{terjemahkanGalat(loadError)}</p>
            <Button size="sm" variant="outline" onClick={loadData}>
              Coba Lagi
            </Button>
          </CardContent>
        </Card>
      ) : rules.length === 0 ? (
        <Card>
          <CardContent className="p-8 text-center text-sm text-gray-500 dark:text-gray-400">
            Belum ada aturan bonus klinik. Klik &ldquo;Tambah Aturan Bonus&rdquo; untuk membuat aturan baru.
          </CardContent>
        </Card>
      ) : (
        <Card>
          <CardContent className="p-0 overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="bg-gray-50 dark:bg-gray-800/70 text-xs uppercase text-gray-500 dark:text-gray-400 border-b border-gray-200 dark:border-gray-700">
                <tr>
                  <th className="px-4 py-3">Jenis Aturan</th>
                  <th className="px-4 py-3">Target</th>
                  <th className="px-4 py-3">Nilai Bonus</th>
                  <th className="px-4 py-3">Penerima & Pembagian</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100 dark:divide-gray-800">
                {rules.map((r) => {
                  const targetProfile = r.staff_profile_id ? profileMap[r.staff_profile_id] : null;
                  const cats = Array.isArray(r.eligible_categories) && r.eligible_categories.length > 0
                    ? r.eligible_categories.map((c) => STAFF_CATEGORY_LABELS[c] || c).join(', ')
                    : null;
                  return (
                    <tr key={r.id} className="hover:bg-gray-50/70 dark:hover:bg-gray-800/40">
                      <td className="px-4 py-3">
                        <div className="font-semibold text-gray-900 dark:text-white">
                          {BONUS_RULE_TYPE_LABELS[r.rule_type] || r.rule_type}
                        </div>
                        {r.notes && (
                          <div className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">{r.notes}</div>
                        )}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap tabular-nums">
                        {Number(r.target_idr) > 0 ? formatRupiahPayroll(r.target_idr) : 'Tanpa ambang'}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap font-semibold text-emerald-700 dark:text-emerald-400 tabular-nums">
                        {isPercentRule(r.rule_type)
                          ? `${Number(r.bonus_value)}%`
                          : formatRupiahPayroll(r.bonus_value)}
                        {r.rule_type === 'recall_arrival_flat' && (
                          <div className="text-[11px] font-normal text-gray-500 dark:text-gray-400">
                            {r.require_payment ? 'Wajib ada pembayaran' : 'Cukup kunjungan selesai'}
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-3 text-xs text-gray-600 dark:text-gray-300">
                        <div>
                          {targetProfile
                            ? `Staf: ${targetProfile.full_name}`
                            : cats
                              ? `Kategori: ${cats}`
                              : r.rule_type === 'revenue_target_pct'
                                ? 'Dokter PJ Medis'
                                : 'Semua staf aktif'}
                        </div>
                        <div className="text-[11px] text-gray-500 dark:text-gray-400">
                          {r.rule_type === 'profit_share_pct' ? `Pembagian: ${BONUS_SPLIT_METHOD_LABELS[r.split_method] || r.split_method}` : r.rule_type === 'team_target_flat' ? 'Nominal penuh untuk tiap orang' : 'Untuk penerima di atas'}
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <Badge variant={r.is_active ? 'success' : 'secondary'}>
                          {r.is_active ? 'Aktif' : 'Nonaktif'}
                        </Badge>
                      </td>
                      <td className="px-4 py-3 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={() => {
                              setFormError('');
                              setModalForm(emptyBonusForm(r));
                            }}
                          >
                            <Pencil size={14} className="mr-1" />
                            Edit
                          </Button>
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={() => handleToggleActive(r)}
                            title={r.is_active ? 'Nonaktifkan' : 'Aktifkan'}
                          >
                            <Power size={14} />
                          </Button>
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={() => handleDelete(r)}
                            title="Hapus aturan"
                            className="text-red-600 hover:text-red-700"
                          >
                            <Trash2 size={14} />
                          </Button>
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

      {/* Modal Tambah / Edit Aturan Bonus */}
      {modalForm && (
        <div
          className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-gray-900/50 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-label="Form Aturan Bonus Klinik"
        >
          <div className="bg-white dark:bg-gray-800 rounded-xl shadow-xl w-full max-w-lg max-h-[90vh] overflow-y-auto">
            <div className="px-6 py-4 border-b border-gray-200 dark:border-gray-700 flex justify-between items-center">
              <h3 className="text-base font-semibold text-gray-900 dark:text-white">
                {modalForm.id ? 'Edit Aturan Bonus Klinik' : 'Tambah Aturan Bonus Klinik'}
              </h3>
              <button
                type="button"
                onClick={() => setModalForm(null)}
                aria-label="Tutup form bonus"
                className="text-gray-400 hover:text-gray-600 dark:hover:text-gray-200"
              >
                <X size={20} />
              </button>
            </div>

            <form onSubmit={handleSave} className="p-6 space-y-4">
              {formError && (
                <div
                  role="alert"
                  className="p-3 rounded-lg bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800 text-xs text-red-700 dark:text-red-300"
                >
                  {terjemahkanGalat(formError)}
                </div>
              )}

              <div>
                <label htmlFor="bonus-rule-type" className={labelCls}>
                  Jenis Bonus
                </label>
                <select
                  id="bonus-rule-type"
                  value={modalForm.rule_type}
                  onChange={(e) => setModalForm((p) => ({ ...p, rule_type: e.target.value }))}
                  className={inputCls}
                >
                  {Object.entries(BONUS_RULE_TYPE_LABELS).map(([k, v]) => (
                    <option key={k} value={k}>
                      {v}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label htmlFor="bonus-target-idr" className={labelCls}>
                    Target Nominal (Rp)
                  </label>
                  <input
                    id="bonus-target-idr"
                    type="number"
                    min="0"
                    step="100000"
                    value={modalForm.target_idr}
                    onChange={(e) => setModalForm((p) => ({ ...p, target_idr: e.target.value }))}
                    className={inputCls}
                  />
                </div>
                <div>
                  <label htmlFor="bonus-value" className={labelCls}>
                    {isPercentRule(modalForm.rule_type) ? 'Nilai Bonus (%)' : 'Nilai Bonus (Rp)'}
                  </label>
                  <input
                    id="bonus-value"
                    type="number"
                    min="0"
                    max={isPercentRule(modalForm.rule_type) ? 100 : undefined}
                    step={isPercentRule(modalForm.rule_type) ? '0.5' : '1000'}
                    required
                    value={modalForm.bonus_value}
                    onChange={(e) => setModalForm((p) => ({ ...p, bonus_value: e.target.value }))}
                    className={inputCls}
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label htmlFor="bonus-staff-profile" className={labelCls}>
                    Profil Staf Spesifik (opsional)
                  </label>
                  <select
                    id="bonus-staff-profile"
                    value={modalForm.staff_profile_id}
                    onChange={(e) =>
                      setModalForm((p) => ({ ...p, staff_profile_id: e.target.value }))
                    }
                    className={inputCls}
                  >
                    <option value="">Otomatis (PJ Medis / Kategori)</option>
                    {profiles.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.full_name} ({STAFF_CATEGORY_LABELS[p.staff_category] || p.staff_category})
                      </option>
                    ))}
                  </select>
                </div>
                {modalForm.rule_type === 'profit_share_pct' ? (
                <div>
                  <label htmlFor="bonus-split-method" className={labelCls}>
                    Metode Pembagian
                  </label>
                  <select
                    id="bonus-split-method"
                    value={modalForm.split_method}
                    onChange={(e) => setModalForm((p) => ({ ...p, split_method: e.target.value }))}
                    className={inputCls}
                  >
                    {Object.entries(BONUS_SPLIT_METHOD_LABELS).map(([k, v]) => (
                      <option key={k} value={k}>
                        {v}
                      </option>
                    ))}
                  </select>
                </div>
                ) : modalForm.rule_type === 'team_target_flat' ? (
                  <p className="self-end text-xs text-gray-500 dark:text-gray-400 pb-2">
                    Setiap staf aktif menerima nominal ini secara penuh. Contoh: Rp 500.000 untuk 4 staf = Rp 2.000.000.
                  </p>
                ) : null}
              </div>

              <div>
                <span className={labelCls}>Kategori Staf Berhak (opsional)</span>
                <div className="flex flex-wrap gap-2">
                  {ALL_CATEGORIES.map((cat) => {
                    const checked = (modalForm.eligible_categories || []).includes(cat);
                    return (
                      <label
                        key={cat}
                        className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-xs cursor-pointer ${
                          checked
                            ? 'border-[var(--color-accent)] bg-[var(--color-accent)]/10 text-[var(--color-accent)] font-semibold'
                            : 'border-gray-200 dark:border-gray-700 text-gray-600 dark:text-gray-300'
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleCategory(cat)}
                          className="sr-only"
                        />
                        {STAFF_CATEGORY_LABELS[cat]}
                      </label>
                    );
                  })}
                </div>
              </div>

              {modalForm.rule_type === 'recall_arrival_flat' && (
                <label className="flex items-center gap-2 text-sm text-gray-700 dark:text-gray-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={Boolean(modalForm.require_payment)}
                    onChange={(e) =>
                      setModalForm((p) => ({ ...p, require_payment: e.target.checked }))
                    }
                    className="rounded border-gray-300"
                  />
                  Wajib ada pembayaran masuk pada kunjungan recall
                </label>
              )}

              <div>
                <label htmlFor="bonus-notes" className={labelCls}>
                  Catatan Aturan (opsional)
                </label>
                <textarea
                  id="bonus-notes"
                  rows={2}
                  value={modalForm.notes}
                  onChange={(e) => setModalForm((p) => ({ ...p, notes: e.target.value }))}
                  placeholder="Misal: Bonus PJ Medis 2% jika uang masuk >= 80 jt"
                  className={inputCls}
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <Button type="button" variant="outline" onClick={() => setModalForm(null)}>
                  Batal
                </Button>
                <Button type="submit" variant="primary" disabled={saving}>
                  {saving ? 'Menyimpan...' : 'Simpan Aturan'}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
