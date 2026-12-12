import React, { useEffect, useState, useCallback } from 'react';
import Memuat from '../ui/Memuat';
import { Copy, Plus, Pencil, Power, Save, X, FileCheck2, Info } from 'lucide-react';
import { consentService } from '../../services/consentService';
import { useAuth } from '../../contexts/AuthContext';
import { useToast } from '../common/ToastNotification';

const CATEGORIES = [
  { id: 'bedah', label: 'Bedah' },
  { id: 'endodonti', label: 'Endodonti' },
  { id: 'ortodonti', label: 'Ortodonti' },
  { id: 'implan', label: 'Implan' },
  { id: 'estetika', label: 'Estetika' },
  { id: 'prostodonti', label: 'Prostodonti' },
  { id: 'lainnya', label: 'Lainnya' },
];

const EMPTY_FORM = {
  id: null,
  title: '',
  treatment_category: 'lainnya',
  body_markdown: '',
  risksText: '',
  alternativesText: '',
};

/**
 * Pengelolaan templat Informed Consent klinik (akses: dokter & admin).
 * Templat bawaan Dentiva (clinic_id = null) bersifat baca-saja dan dapat diduplikasi ke klinik.
 */
export default function ConsentTemplatesSettings() {
  const { userProfile } = useAuth();
  const toast = useToast();
  const [templates, setTemplates] = useState([]);
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState(false);
  const [form, setForm] = useState(EMPTY_FORM);
  const [saving, setSaving] = useState(false);

  const loadTemplates = useCallback(async () => {
    setLoading(true);
    const res = await consentService.getTemplates({ includeInactive: true });
    if (res.success) {
      setTemplates(res.data || []);
    } else {
      toast.error(res.error || 'Gagal memuat templat consent.');
    }
    setLoading(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    loadTemplates();
  }, [loadTemplates]);

  const startCreate = () => {
    setForm(EMPTY_FORM);
    setEditing(true);
  };

  const startEdit = (tpl) => {
    setForm({
      id: tpl.id,
      title: tpl.title || '',
      treatment_category: tpl.treatment_category || 'lainnya',
      body_markdown: tpl.body_markdown || '',
      risksText: Array.isArray(tpl.risks) ? tpl.risks.join('\n') : '',
      alternativesText: Array.isArray(tpl.alternatives) ? tpl.alternatives.join('\n') : '',
    });
    setEditing(true);
  };

  const handleDuplicate = async (tpl) => {
    if (!userProfile?.clinic_id) {
      toast.error('Profil klinik belum termuat.');
      return;
    }
    setSaving(true);
    const res = await consentService.createTemplate({
      clinic_id: userProfile.clinic_id,
      title: `${tpl.title} (Klinik)`,
      treatment_category: tpl.treatment_category || 'lainnya',
      body_markdown: tpl.body_markdown || '',
      risks: Array.isArray(tpl.risks) ? tpl.risks : [],
      alternatives: Array.isArray(tpl.alternatives) ? tpl.alternatives : [],
      is_active: true,
    });
    setSaving(false);
    if (res.success) {
      toast.success('Templat berhasil diduplikasi ke klinik.');
      await loadTemplates();
    } else {
      toast.error(res.error || 'Gagal menduplikasi templat.');
    }
  };

  const handleToggleActive = async (tpl) => {
    const res = await consentService.updateTemplate(tpl.id, { is_active: !tpl.is_active });
    if (res.success) {
      toast.success(tpl.is_active ? 'Templat dinonaktifkan.' : 'Templat diaktifkan kembali.');
      await loadTemplates();
    } else {
      toast.error(res.error || 'Gagal memperbarui status templat.');
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (form.title.trim().length < 3) {
      toast.error('Judul templat minimal 3 karakter.');
      return;
    }
    const payload = {
      title: form.title.trim(),
      treatment_category: form.treatment_category,
      body_markdown: form.body_markdown.trim(),
      risks: form.risksText.split('\n').map((s) => s.trim()).filter(Boolean),
      alternatives: form.alternativesText.split('\n').map((s) => s.trim()).filter(Boolean),
    };

    setSaving(true);
    const res = form.id
      ? await consentService.updateTemplate(form.id, payload)
      : await consentService.createTemplate({ ...payload, clinic_id: userProfile?.clinic_id, is_active: true });
    setSaving(false);

    if (res.success) {
      toast.success(form.id ? 'Templat diperbarui.' : 'Templat baru ditambahkan.');
      setEditing(false);
      setForm(EMPTY_FORM);
      await loadTemplates();
    } else {
      toast.error(res.error || 'Gagal menyimpan templat.');
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-2xl font-semibold text-gray-900 dark:text-white flex items-center gap-2">
            <FileCheck2 size={22} className="text-[var(--color-accent)]" />
            Templat Informed Consent
          </h2>
          <p className="text-sm text-gray-500 dark:text-gray-400 mt-1">
            Kelola daftar persetujuan tindakan medis untuk digunakan dokter saat pengisian rekam medis.
          </p>
        </div>
        {!editing && (
          <button
            type="button"
            onClick={startCreate}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[var(--color-accent)] text-white text-sm font-semibold hover:opacity-90 self-start sm:self-auto"
          >
            <Plus size={16} />
            Tambah Templat Klinik
          </button>
        )}
      </div>

      <div className="p-3.5 rounded-xl bg-blue-50/60 dark:bg-blue-500/10 border border-blue-200 dark:border-blue-500/20 flex items-start gap-2.5 text-xs sm:text-sm text-blue-900 dark:text-blue-200">
        <Info size={16} className="mt-0.5 shrink-0 text-blue-600 dark:text-blue-400" />
        <span>Templat bawaan adalah contoh umum; sesuaikan dengan kebijakan klinik dan dokter.</span>
      </div>

      {editing && (
        <form onSubmit={handleSubmit} className="p-5 rounded-2xl border border-gray-200 dark:border-gray-700 bg-gray-50/50 dark:bg-gray-800/40 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="font-semibold text-gray-900 dark:text-white">
              {form.id ? 'Ubah Templat Klinik' : 'Tambah Templat Klinik Baru'}
            </h3>
            <button
              type="button"
              onClick={() => { setEditing(false); setForm(EMPTY_FORM); }}
              className="p-1.5 rounded-lg text-gray-500 hover:bg-gray-200 dark:hover:bg-gray-700"
              aria-label="Tutup formulir templat"
            >
              <X size={16} />
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="tpl-title" className="block text-xs font-semibold text-gray-600 dark:text-gray-300 mb-1">
                Judul Templat *
              </label>
              <input
                id="tpl-title"
                type="text"
                value={form.title}
                onChange={(e) => setForm((p) => ({ ...p, title: e.target.value }))}
                placeholder="Mis. Pencabutan Gigi Bungsu"
                className="w-full px-3 py-2 rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900 text-sm text-gray-900 dark:text-white"
              />
            </div>
            <div>
              <label htmlFor="tpl-cat" className="block text-xs font-semibold text-gray-600 dark:text-gray-300 mb-1">
                Kategori Tindakan
              </label>
              <select
                id="tpl-cat"
                value={form.treatment_category}
                onChange={(e) => setForm((p) => ({ ...p, treatment_category: e.target.value }))}
                className="w-full px-3 py-2 rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900 text-sm text-gray-900 dark:text-white"
              >
                {CATEGORIES.map((c) => (
                  <option key={c.id} value={c.id}>{c.label}</option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label htmlFor="tpl-body" className="block text-xs font-semibold text-gray-600 dark:text-gray-300 mb-1">
              Isi Penjelasan Tindakan
            </label>
            <textarea
              id="tpl-body"
              rows={3}
              value={form.body_markdown}
              onChange={(e) => setForm((p) => ({ ...p, body_markdown: e.target.value }))}
              className="w-full px-3 py-2 rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900 text-sm text-gray-900 dark:text-white"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="tpl-risks" className="block text-xs font-semibold text-gray-600 dark:text-gray-300 mb-1">
                Daftar Risiko (satu poin per baris)
              </label>
              <textarea
                id="tpl-risks"
                rows={4}
                value={form.risksText}
                onChange={(e) => setForm((p) => ({ ...p, risksText: e.target.value }))}
                className="w-full px-3 py-2 rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900 text-sm text-gray-900 dark:text-white"
              />
            </div>
            <div>
              <label htmlFor="tpl-alts" className="block text-xs font-semibold text-gray-600 dark:text-gray-300 mb-1">
                Daftar Alternatif (satu poin per baris)
              </label>
              <textarea
                id="tpl-alts"
                rows={4}
                value={form.alternativesText}
                onChange={(e) => setForm((p) => ({ ...p, alternativesText: e.target.value }))}
                className="w-full px-3 py-2 rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900 text-sm text-gray-900 dark:text-white"
              />
            </div>
          </div>

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => { setEditing(false); setForm(EMPTY_FORM); }}
              className="px-4 py-2 rounded-xl border border-gray-200 dark:border-gray-700 text-sm font-medium text-gray-700 dark:text-gray-300"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-1.5 px-5 py-2 rounded-xl bg-[var(--color-accent)] text-white text-sm font-semibold hover:opacity-90 disabled:opacity-50"
            >
              <Save size={15} />
              {saving ? 'Menyimpan…' : 'Simpan Templat'}
            </button>
          </div>
        </form>
      )}

      {loading ? (
        <Memuat bentuk="kartu"><p className="text-sm text-gray-500">Memuat daftar templat…</p></Memuat>
      ) : templates.length === 0 ? (
        <p className="text-sm text-gray-500">Belum ada templat consent.</p>
      ) : (
        <div className="space-y-3">
          {templates.map((tpl) => {
            const isBuiltin = tpl.clinic_id === null;
            return (
              <div
                key={tpl.id}
                className={`p-4 rounded-xl border border-gray-200 dark:border-gray-800 bg-white dark:bg-gray-900/60 flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                  !tpl.is_active ? 'opacity-60' : ''
                }`}
              >
                <div className="space-y-1 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <h3 className="font-semibold text-gray-900 dark:text-white text-sm">{tpl.title}</h3>
                    <span
                      className={`px-2 py-0.5 text-[11px] font-semibold rounded-full ${
                        isBuiltin
                          ? 'bg-blue-50 text-blue-700 dark:bg-blue-500/15 dark:text-blue-300'
                          : 'bg-emerald-50 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300'
                      }`}
                    >
                      {isBuiltin ? 'Bawaan Dentiva' : 'Klinik'}
                    </span>
                    {!tpl.is_active && (
                      <span className="px-2 py-0.5 text-[11px] font-semibold rounded-full bg-gray-100 text-gray-600 dark:bg-gray-800 dark:text-gray-400">
                        Nonaktif
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-gray-500 dark:text-gray-400 line-clamp-2">{tpl.body_markdown}</p>
                  <p className="text-[11px] text-gray-400">
                    {(tpl.risks || []).length} risiko · {(tpl.alternatives || []).length} alternatif
                  </p>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  {isBuiltin ? (
                    <button
                      type="button"
                      onClick={() => handleDuplicate(tpl)}
                      disabled={saving}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-gray-200 dark:border-gray-700 text-xs font-medium text-gray-700 dark:text-gray-200 hover:bg-gray-50 dark:hover:bg-gray-800"
                    >
                      <Copy size={13} />
                      Duplikat ke klinik
                    </button>
                  ) : (
                    <>
                      <button
                        type="button"
                        onClick={() => startEdit(tpl)}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-gray-200 dark:border-gray-700 text-xs font-medium text-gray-700 dark:text-gray-200 hover:bg-gray-50 dark:hover:bg-gray-800"
                      >
                        <Pencil size={13} />
                        Ubah
                      </button>
                      <button
                        type="button"
                        onClick={() => handleToggleActive(tpl)}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-gray-200 dark:border-gray-700 text-xs font-medium text-gray-700 dark:text-gray-200 hover:bg-gray-50 dark:hover:bg-gray-800"
                      >
                        <Power size={13} />
                        {tpl.is_active ? 'Nonaktifkan' : 'Aktifkan'}
                      </button>
                    </>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
