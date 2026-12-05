import React, { useState, useEffect, useMemo } from 'react';
import {
  Plus,
  Trash2,
  ArrowUp,
  ArrowDown,
  Calculator,
  AlertTriangle,
  CheckCircle2,
  XCircle,
  Save,
  X,
  FileCheck,
} from 'lucide-react';
import {
  treatmentPlanCaseService,
  CASE_CATEGORIES,
  PAYMENT_SCHEMES,
  CASE_STATUS_LABELS,
  STAGE_STATUS_LABELS,
  INSTALLMENT_STATUS_LABELS,
  hitungSisa,
  bagiRataTermin,
} from '../../services/treatmentPlanCaseService';
import { treatmentService } from '../../services/treatmentService';
import { consentService } from '../../services/consentService';
import { useAuth } from '../../contexts/AuthContext';
import { useToast } from '../common/ToastNotification';
import ConfirmDialog from '../common/ConfirmDialog';

const FDI_QUADRANTS = [
  ['18', '17', '16', '15', '14', '13', '12', '11'],
  ['21', '22', '23', '24', '25', '26', '27', '28'],
  ['48', '47', '46', '45', '44', '43', '42', '41'],
  ['31', '32', '33', '34', '35', '36', '37', '38'],
];

const formatRupiah = (n) => `Rp ${Math.round(Number(n) || 0).toLocaleString('id-ID')}`;

/**
 * Penyusun & editor paket rencana perawatan bertahap + jadwal cicilan (khusus dokter).
 */
export default function TreatmentPlanCaseBuilder({
  patientId,
  existingCase = null,
  onSaved,
  onCancel,
}) {
  const { userProfile } = useAuth();
  const toast = useToast();
  const isEdit = Boolean(existingCase?.id);

  const [saving, setSaving] = useState(false);
  const [treatments, setTreatments] = useState([]);
  const [consents, setConsents] = useState([]);
  const [openToothPickerIdx, setOpenToothPickerIdx] = useState(null);

  const [form, setForm] = useState({
    title: existingCase?.title || '',
    category: existingCase?.category || 'ortodonti',
    total_estimated_idr: existingCase?.total_estimated_idr ?? 0,
    discount_idr: existingCase?.discount_idr ?? 0,
    payment_scheme: existingCase?.payment_scheme || 'cicilan',
    consent_id: existingCase?.consent_id || '',
    notes: existingCase?.notes || '',
    status: existingCase?.status || 'draft',
  });

  const [stages, setStages] = useState(() =>
    (existingCase?.stages || []).map((s, idx) => ({
      id: s.id,
      stage_order: s.stage_order || idx + 1,
      title: s.title || '',
      tooth_numbers: Array.isArray(s.tooth_numbers) ? s.tooth_numbers : [],
      treatment_id: s.treatment_id || '',
      estimated_cost_idr: Number(s.estimated_cost_idr) || 0,
      status: s.status || 'rencana',
      target_date: s.target_date || '',
      notes: s.notes || '',
      visit_id: s.visit_id || null,
    }))
  );
  const [deletedStageIds, setDeletedStageIds] = useState([]);

  const [installments, setInstallments] = useState(() =>
    (existingCase?.installments || []).map((inst, idx) => ({
      id: inst.id,
      installment_no: inst.installment_no || idx + 1,
      label: inst.label || `Termin ${idx + 1}`,
      amount_due_idr: Number(inst.amount_due_idr) || 0,
      amount_paid_idr: Number(inst.amount_paid_idr) || 0,
      due_date: inst.due_date || '',
      status: inst.status || 'belum_bayar',
      dibatalkan: inst.status === 'batal',
      stage_id: inst.stage_id || null,
    }))
  );
  const [deletedInstallmentIds, setDeletedInstallmentIds] = useState([]);

  // Parameter generator termin otomatis
  const [genCount, setGenCount] = useState(3);
  const [genInterval, setGenInterval] = useState(1);
  const [genStartDate, setGenStartDate] = useState(() => new Date().toISOString().slice(0, 10));

  useEffect(() => {
    let active = true;
    const loadRefs = async () => {
      const [tRes, cRes] = await Promise.all([
        treatmentService.getAllTreatments(),
        consentService.getConsentSummary(patientId),
      ]);
      if (!active) return;
      if (tRes.success) setTreatments(tRes.data || []);
      if (cRes.success && Array.isArray(cRes.data)) setConsents(cRes.data);
    };
    loadRefs();
    return () => { active = false; };
  }, [patientId]);

  const ringkasan = useMemo(
    () =>
      hitungSisa({
        total_estimated_idr: Number(form.total_estimated_idr) || 0,
        discount_idr: Number(form.discount_idr) || 0,
        installments,
      }),
    [form.total_estimated_idr, form.discount_idr, installments]
  );

  const hasAnyPayment = ringkasan.totalPaid > 0;
  const discountExceedsEstimate = (Number(form.discount_idr) || 0) > (Number(form.total_estimated_idr) || 0);
  const scheduleExceedsAgreed = ringkasan.totalScheduled > ringkasan.totalAgreed;

  // --- Handlers Tahapan ---
  const addStage = () => {
    const maxOrder = stages.reduce((m, s) => Math.max(m, s.stage_order || 0), 0);
    setStages((prev) => [
      ...prev,
      {
        id: null,
        stage_order: maxOrder + 1,
        title: '',
        tooth_numbers: [],
        treatment_id: '',
        estimated_cost_idr: 0,
        status: 'rencana',
        target_date: '',
        notes: '',
        visit_id: null,
      },
    ]);
  };

  const updateStageField = (idx, field, value) => {
    setStages((prev) => {
      const next = [...prev];
      const item = { ...next[idx], [field]: value };
      if (field === 'treatment_id' && value) {
        const found = treatments.find((t) => t.id === value);
        if (found) {
          if (!item.title.trim()) item.title = found.nama_treatment;
          if (!item.estimated_cost_idr) item.estimated_cost_idr = Number(found.harga_dasar) || 0;
        }
      }
      next[idx] = item;
      return next;
    });
  };

  const toggleToothOnStage = (idx, tooth) => {
    setStages((prev) => {
      const next = [...prev];
      const current = Array.isArray(next[idx].tooth_numbers) ? next[idx].tooth_numbers : [];
      const exists = current.includes(tooth);
      next[idx] = {
        ...next[idx],
        tooth_numbers: exists ? current.filter((t) => t !== tooth) : [...current, tooth].sort(),
      };
      return next;
    });
  };

  const moveStage = async (idx, direction) => {
    const targetIdx = idx + direction;
    if (targetIdx < 0 || targetIdx >= stages.length) return;
    const itemA = stages[idx];
    const itemB = stages[targetIdx];

    // Jika keduanya sudah tersimpan di DB, tukar langsung via urutan sementara (200)
    if (isEdit && itemA.id && itemB.id) {
      const res = await treatmentPlanCaseService.swapStageOrder(itemA, itemB);
      if (!res.success) {
        toast.error('Gagal mengubah urutan tahap: ' + res.error);
        return;
      }
    }

    setStages((prev) => {
      const next = [...prev];
      const swappedA = { ...next[idx], stage_order: next[targetIdx].stage_order };
      const swappedB = { ...next[targetIdx], stage_order: next[idx].stage_order };
      next[idx] = swappedB;
      next[targetIdx] = swappedA;
      return next;
    });
  };

  const removeStage = (idx) => {
    const target = stages[idx];
    if (target?.id) {
      setDeletedStageIds((prev) => [...prev, target.id]);
    }
    setStages((prev) => prev.filter((_, i) => i !== idx));
  };

  const syncEstimateFromStages = () => {
    const sum = stages.reduce((acc, s) => acc + (Number(s.estimated_cost_idr) || 0), 0);
    setForm((prev) => ({ ...prev, total_estimated_idr: sum }));
  };

  // --- Handlers Termin ---
  const handleGenerateInstallments = () => {
    const paidInstallments = installments.filter((inst) => (Number(inst.amount_paid_idr) || 0) > 0);
    if (paidInstallments.length > 0) {
      toast.warning('Sudah ada termin yang terbayar. Edit termin yang belum dibayar secara manual.');
      return;
    }
    if (ringkasan.totalAgreed <= 0) {
      toast.warning('Isi estimasi biaya paket terlebih dahulu.');
      return;
    }

    const generated = bagiRataTermin(ringkasan.totalAgreed, genCount, genStartDate, genInterval);
    // Tandai termin lama (belum bayar) untuk dihapus saat simpan
    const existingIds = installments.filter((i) => i.id).map((i) => i.id);
    if (existingIds.length > 0) {
      setDeletedInstallmentIds((prev) => [...prev, ...existingIds]);
    }
    setInstallments(
      generated.map((g) => ({
        id: null,
        installment_no: g.installment_no,
        label: g.label,
        amount_due_idr: g.amount_due_idr,
        amount_paid_idr: 0,
        due_date: g.due_date,
        status: 'belum_bayar',
        dibatalkan: false,
        stage_id: null,
      }))
    );
  };

  const addManualInstallment = () => {
    const nextNo = installments.reduce((m, i) => Math.max(m, i.installment_no || 0), 0) + 1;
    const defaultDue = Math.max(0, ringkasan.selisihJadwal);
    setInstallments((prev) => [
      ...prev,
      {
        id: null,
        installment_no: nextNo,
        label: `Termin ${nextNo}`,
        amount_due_idr: defaultDue,
        amount_paid_idr: 0,
        due_date: new Date().toISOString().slice(0, 10),
        status: 'belum_bayar',
        dibatalkan: false,
        stage_id: null,
      },
    ]);
  };

  const updateInstallmentField = (idx, field, value) => {
    setInstallments((prev) => {
      const next = [...prev];
      next[idx] = { ...next[idx], [field]: value };
      return next;
    });
  };

  const removeInstallment = (idx) => {
    const target = installments[idx];
    if ((Number(target?.amount_paid_idr) || 0) > 0) {
      toast.error('Termin yang sudah menerima pembayaran tidak dapat dihapus.');
      return;
    }
    if (target?.id) {
      setDeletedInstallmentIds((prev) => [...prev, target.id]);
    }
    setInstallments((prev) => prev.filter((_, i) => i !== idx));
  };

  // --- Simpan Paket, Tahap, & Termin ---
  const handleSubmit = async (e) => {
    e.preventDefault();

    const trimmedTitle = form.title.trim();
    if (trimmedTitle.length < 3 || trimmedTitle.length > 200) {
      toast.error('Judul paket wajib diisi (3–200 karakter).');
      return;
    }
    if (discountExceedsEstimate) {
      toast.error('Diskon tidak boleh melebihi estimasi biaya paket.');
      return;
    }
    if (scheduleExceedsAgreed) {
      toast.error('Total jadwal termin melebihi nilai paket disepakati.');
      return;
    }
    for (const s of stages) {
      if (!s.title.trim()) {
        toast.error('Setiap tahap perawatan harus memiliki judul.');
        return;
      }
    }
    for (const inst of installments) {
      if (inst.status !== 'batal' && (Number(inst.amount_due_idr) || 0) <= 0) {
        toast.error('Nominal setiap termin aktif harus lebih dari Rp 0.');
        return;
      }
    }

    setSaving(true);
    try {
      const clinicId = userProfile?.clinic_id || existingCase?.clinic_id;
      const casePayload = {
        title: trimmedTitle,
        category: form.category,
        total_estimated_idr: Math.round(Number(form.total_estimated_idr) || 0),
        discount_idr: Math.round(Number(form.discount_idr) || 0),
        payment_scheme: form.payment_scheme,
        consent_id: form.consent_id || null,
        notes: form.notes.trim() || null,
      };

      let savedCaseId = existingCase?.id;
      if (isEdit) {
        const res = await treatmentPlanCaseService.updateCase(savedCaseId, casePayload);
        if (!res.success) {
          toast.error('Gagal memperbarui paket: ' + res.error);
          setSaving(false);
          return;
        }
      } else {
        const res = await treatmentPlanCaseService.createCase({
          ...casePayload,
          clinic_id: clinicId,
          patient_id: patientId,
          doctor_id: userProfile?.id,
          created_by: userProfile?.id,
          status: 'draft',
        });
        if (!res.success) {
          toast.error('Gagal membuat paket: ' + res.error);
          setSaving(false);
          return;
        }
        savedCaseId = res.data.id;
      }

      // Hapus tahap yang dihapus
      for (const delId of deletedStageIds) {
        await treatmentPlanCaseService.deleteStage(delId);
      }

      // Simpan / perbarui tahapan
      for (let i = 0; i < stages.length; i += 1) {
        const s = stages[i];
        const stagePayload = {
          title: s.title.trim(),
          tooth_numbers: Array.isArray(s.tooth_numbers) ? s.tooth_numbers : [],
          treatment_id: s.treatment_id || null,
          estimated_cost_idr: Math.round(Number(s.estimated_cost_idr) || 0),
          status: s.status || 'rencana',
          target_date: s.target_date || null,
          notes: s.notes?.trim() || null,
        };
        if (s.id) {
          const r = await treatmentPlanCaseService.updateStage(s.id, stagePayload);
          if (!r.success) throw new Error(r.error);
        } else {
          const r = await treatmentPlanCaseService.createStage({
            ...stagePayload,
            clinic_id: clinicId,
            case_id: savedCaseId,
            stage_order: s.stage_order || i + 1,
          });
          if (!r.success) throw new Error(r.error);
        }
      }

      // Hapus termin yang dihapus (hanya yang belum bayar)
      for (const delInstId of deletedInstallmentIds) {
        const r = await treatmentPlanCaseService.deleteInstallment(delInstId);
        if (!r.success) throw new Error(r.error);
      }

      // Simpan / perbarui termin
      for (let i = 0; i < installments.length; i += 1) {
        const inst = installments[i];
        const instPayload = {
          installment_no: inst.installment_no || i + 1,
          label: inst.label?.trim() || `Termin ${i + 1}`,
          amount_due_idr: Math.round(Number(inst.amount_due_idr) || 0),
          due_date: inst.due_date || null,
          stage_id: inst.stage_id || null,
        };
        if (inst.id) {
          const r = await treatmentPlanCaseService.updateInstallment(inst.id, instPayload);
          if (!r.success) throw new Error(r.error);
        } else {
          const r = await treatmentPlanCaseService.createInstallment({
            ...instPayload,
            clinic_id: clinicId,
            case_id: savedCaseId,
          });
          if (!r.success) throw new Error(r.error);
        }
      }

      toast.success(isEdit ? 'Paket rencana perawatan diperbarui' : 'Paket rencana perawatan berhasil dibuat');
      if (onSaved) onSaved(savedCaseId);
    } catch (err) {
      toast.error('Gagal menyimpan rencana: ' + err.message);
    } finally {
      setSaving(false);
    }
  };

  // --- Transisi Status Paket ---
  const [confirmAction, setConfirmAction] = useState(null); // 'cancelCase' | 'deleteCase'

  const executeStatusChange = async (newStatus) => {
    setSaving(true);
    const res = await treatmentPlanCaseService.updateCase(existingCase.id, { status: newStatus });
    setSaving(false);
    if (res.success) {
      setForm((prev) => ({ ...prev, status: newStatus }));
      toast.success(`Status paket diubah menjadi ${CASE_STATUS_LABELS[newStatus]}`);
      if (onSaved) onSaved(existingCase.id);
    } else {
      toast.error('Gagal mengubah status: ' + res.error);
    }
  };

  const handleStatusChange = (newStatus) => {
    if (!isEdit) return;
    if (newStatus === 'batal') {
      setConfirmAction('cancelCase');
      return;
    }
    executeStatusChange(newStatus);
  };

  const handleDeleteCase = () => {
    if (!isEdit || hasAnyPayment) return;
    setConfirmAction('deleteCase');
  };

  const executeDeleteCase = async () => {
    setSaving(true);
    const res = await treatmentPlanCaseService.deleteCase(existingCase.id);
    setSaving(false);
    if (res.success) {
      toast.success('Paket rencana perawatan dihapus');
      if (onSaved) onSaved(null);
    } else {
      toast.error('Gagal menghapus paket: ' + res.error);
    }
  };

  return (
    <>
    <form onSubmit={handleSubmit} className="space-y-6">
      {/* Header & Aksi Status */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-gray-200 dark:border-gray-800">
        <div>
          <h3 className="text-lg font-semibold text-gray-900 dark:text-white">
            {isEdit ? 'Edit Paket Rencana Perawatan' : 'Buat Paket Rencana Perawatan Baru'}
          </h3>
          {isEdit && (
            <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">
              Status saat ini:{' '}
              <span className="font-semibold text-gray-800 dark:text-gray-200">
                {CASE_STATUS_LABELS[form.status] || form.status}
              </span>
            </p>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {isEdit && form.status === 'draft' && (
            <button
              type="button"
              onClick={() => handleStatusChange('disetujui')}
              disabled={saving}
              className="px-3 py-1.5 rounded-xl text-xs font-semibold bg-emerald-600 hover:bg-emerald-700 text-white flex items-center gap-1.5 transition-colors"
            >
              <CheckCircle2 size={14} /> Setujui Paket
            </button>
          )}
          {isEdit && (form.status === 'disetujui' || form.status === 'berjalan') && (
            <button
              type="button"
              onClick={() => handleStatusChange('selesai')}
              disabled={saving}
              className="px-3 py-1.5 rounded-xl text-xs font-semibold bg-blue-600 hover:bg-blue-700 text-white flex items-center gap-1.5 transition-colors"
            >
              <CheckCircle2 size={14} /> Tandai Selesai
            </button>
          )}
          {isEdit && form.status !== 'batal' && form.status !== 'selesai' && (
            <button
              type="button"
              onClick={() => handleStatusChange('batal')}
              disabled={saving}
              className="px-3 py-1.5 rounded-xl text-xs font-semibold bg-rose-50 hover:bg-rose-100 dark:bg-rose-500/10 dark:hover:bg-rose-500/20 text-rose-700 dark:text-rose-400 flex items-center gap-1.5 transition-colors"
            >
              <XCircle size={14} /> Batalkan Paket
            </button>
          )}
          {isEdit && !hasAnyPayment && (
            <button
              type="button"
              onClick={handleDeleteCase}
              disabled={saving}
              className="px-3 py-1.5 rounded-xl text-xs font-semibold border border-rose-200 dark:border-rose-800 text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-500/10 flex items-center gap-1.5 transition-colors"
            >
              <Trash2 size={14} /> Hapus
            </button>
          )}
          {onCancel && (
            <button
              type="button"
              onClick={onCancel}
              className="p-2 rounded-xl text-gray-500 hover:bg-gray-100 dark:hover:bg-gray-800"
              aria-label="Tutup form"
            >
              <X size={18} />
            </button>
          )}
        </div>
      </div>

      {/* Info Dasar Paket */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="md:col-span-2">
          <label className="block text-xs font-semibold text-gray-700 dark:text-gray-300 mb-1">
            Judul Paket Perawatan *
          </label>
          <input
            type="text"
            value={form.title}
            onChange={(e) => setForm({ ...form, title: e.target.value })}
            placeholder="Contoh: Perawatan Behel Metal Rahang Atas & Bawah"
            className="glass-input w-full px-3 py-2 rounded-xl text-sm"
            required
            minLength={3}
            maxLength={200}
          />
        </div>

        <div>
          <label className="block text-xs font-semibold text-gray-700 dark:text-gray-300 mb-1">
            Kategori
          </label>
          <select
            value={form.category}
            onChange={(e) => setForm({ ...form, category: e.target.value })}
            className="glass-input w-full px-3 py-2 rounded-xl text-sm"
          >
            {CASE_CATEGORIES.map((c) => (
              <option key={c.value} value={c.value}>{c.label}</option>
            ))}
          </select>
        </div>

        <div>
          <label className="block text-xs font-semibold text-gray-700 dark:text-gray-300 mb-1">
            Skema Pembayaran
          </label>
          <select
            value={form.payment_scheme}
            onChange={(e) => setForm({ ...form, payment_scheme: e.target.value })}
            className="glass-input w-full px-3 py-2 rounded-xl text-sm"
          >
            {PAYMENT_SCHEMES.map((p) => (
              <option key={p.value} value={p.value}>{p.label}</option>
            ))}
          </select>
        </div>

        <div>
          <div className="flex items-center justify-between mb-1">
            <label className="text-xs font-semibold text-gray-700 dark:text-gray-300">
              Estimasi Total Biaya (Rp)
            </label>
            {stages.length > 0 && (
              <button
                type="button"
                onClick={syncEstimateFromStages}
                className="text-[max(0.786rem,10.5px)] font-semibold text-[var(--color-accent)] hover:underline"
              >
                Samakan total tahap
              </button>
            )}
          </div>
          <input
            type="number"
            min="0"
            step="1000"
            value={form.total_estimated_idr}
            onChange={(e) => setForm({ ...form, total_estimated_idr: Number(e.target.value) || 0 })}
            className="glass-input w-full px-3 py-2 rounded-xl text-sm"
          />
        </div>

        <div>
          <label className="block text-xs font-semibold text-gray-700 dark:text-gray-300 mb-1">
            Diskon Paket (Rp)
          </label>
          <input
            type="number"
            min="0"
            step="1000"
            value={form.discount_idr}
            onChange={(e) => setForm({ ...form, discount_idr: Number(e.target.value) || 0 })}
            className="glass-input w-full px-3 py-2 rounded-xl text-sm"
          />
          {discountExceedsEstimate && (
            <p className="text-xs text-rose-600 dark:text-rose-400 mt-1">
              Diskon tidak boleh melebihi estimasi biaya.
            </p>
          )}
        </div>

        <div className="p-3 rounded-xl bg-teal-50/70 dark:bg-teal-500/10 border border-teal-200 dark:border-teal-800/60 flex items-center justify-between">
          <span className="text-xs font-semibold text-teal-800 dark:text-teal-300">
            Nilai Paket Disepakati
          </span>
          <span className="text-base font-bold text-teal-900 dark:text-teal-200">
            {formatRupiah(ringkasan.totalAgreed)}
          </span>
        </div>

        <div>
          <label className="block text-xs font-semibold text-gray-700 dark:text-gray-300 mb-1 flex items-center gap-1">
            <FileCheck size={13} /> Informed Consent Terkait (Opsional)
          </label>
          <select
            value={form.consent_id}
            onChange={(e) => setForm({ ...form, consent_id: e.target.value })}
            className="glass-input w-full px-3 py-2 rounded-xl text-sm"
          >
            <option value="">— Belum ditautkan —</option>
            {consents.map((c) => (
              <option key={c.id} value={c.id}>
                {c.treatment_name || c.title || 'Informed Consent'} ({c.signed_at ? new Date(c.signed_at).toLocaleDateString('id-ID') : 'Tersimpan'})
              </option>
            ))}
          </select>
        </div>

        <div className="md:col-span-2">
          <label className="block text-xs font-semibold text-gray-700 dark:text-gray-300 mb-1">
            Catatan Klinis Paket (khusus dokter)
          </label>
          <textarea
            rows={2}
            value={form.notes}
            onChange={(e) => setForm({ ...form, notes: e.target.value })}
            placeholder="Rencana kontrol, indikasi medis, atau catatan khusus dokter..."
            className="glass-input w-full px-3 py-2 rounded-xl text-sm"
          />
        </div>
      </div>

      {/* Tahapan Perawatan */}
      <div className="space-y-3 pt-4 border-t border-gray-200 dark:border-gray-800">
        <div className="flex items-center justify-between">
          <div>
            <h4 className="text-sm font-semibold text-gray-900 dark:text-white">
              Tahapan Perawatan ({stages.length})
            </h4>
            <p className="text-xs text-gray-500 dark:text-gray-400">
              Susun langkah kunjungan berurutan beserta gigi dan perkiraan biaya.
            </p>
          </div>
          <button
            type="button"
            onClick={addStage}
            className="px-3 py-1.5 rounded-xl text-xs font-semibold bg-[var(--color-accent)]/10 text-[var(--color-accent)] hover:bg-[var(--color-accent)]/20 flex items-center gap-1.5 transition-colors"
          >
            <Plus size={14} /> Tambah Tahap
          </button>
        </div>

        {stages.length === 0 ? (
          <div className="text-center py-6 border-2 border-dashed border-gray-200 dark:border-gray-800 rounded-xl text-xs text-gray-500 dark:text-gray-400">
            Belum ada tahapan. Klik &ldquo;Tambah Tahap&rdquo; untuk menyusun alur perawatan.
          </div>
        ) : (
          <div className="space-y-3">
            {stages.map((stage, idx) => (
              <div
                key={stage.id || `new-stage-${idx}`}
                className="p-4 rounded-xl bg-gray-50/80 dark:bg-gray-800/40 border border-gray-200 dark:border-gray-700/70 space-y-3"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold px-2 py-0.5 rounded-full bg-teal-100 dark:bg-teal-500/20 text-teal-800 dark:text-teal-300">
                    Tahap {idx + 1}
                  </span>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => moveStage(idx, -1)}
                      disabled={idx === 0}
                      aria-label={`Naikkan tahap ${idx + 1}`}
                      className="p-1.5 rounded-lg text-gray-500 hover:bg-gray-200 dark:hover:bg-gray-700 disabled:opacity-30"
                    >
                      <ArrowUp size={14} />
                    </button>
                    <button
                      type="button"
                      onClick={() => moveStage(idx, 1)}
                      disabled={idx === stages.length - 1}
                      aria-label={`Turunkan tahap ${idx + 1}`}
                      className="p-1.5 rounded-lg text-gray-500 hover:bg-gray-200 dark:hover:bg-gray-700 disabled:opacity-30"
                    >
                      <ArrowDown size={14} />
                    </button>
                    <button
                      type="button"
                      onClick={() => removeStage(idx)}
                      aria-label={`Hapus tahap ${idx + 1}`}
                      className="p-1.5 rounded-lg text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-500/10"
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                  <div className="sm:col-span-2">
                    <label className="block text-[max(0.786rem,10.5px)] font-semibold text-gray-600 dark:text-gray-400 mb-1">
                      Judul Tahap *
                    </label>
                    <input
                      type="text"
                      value={stage.title}
                      onChange={(e) => updateStageField(idx, 'title', e.target.value)}
                      placeholder="Contoh: Pemasangan Bracket Rahang Atas"
                      className="glass-input w-full px-3 py-1.5 rounded-lg text-xs"
                      required
                    />
                  </div>

                  <div>
                    <label className="block text-[max(0.786rem,10.5px)] font-semibold text-gray-600 dark:text-gray-400 mb-1">
                      Tindakan Katalog
                    </label>
                    <select
                      value={stage.treatment_id}
                      onChange={(e) => updateStageField(idx, 'treatment_id', e.target.value)}
                      className="glass-input w-full px-2.5 py-1.5 rounded-lg text-xs"
                    >
                      <option value="">— Opsional —</option>
                      {treatments.map((t) => (
                        <option key={t.id} value={t.id}>
                          {t.nama_treatment}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-[max(0.786rem,10.5px)] font-semibold text-gray-600 dark:text-gray-400 mb-1">
                      Estimasi Biaya (Rp)
                    </label>
                    <input
                      type="number"
                      min="0"
                      step="1000"
                      value={stage.estimated_cost_idr}
                      onChange={(e) => updateStageField(idx, 'estimated_cost_idr', Number(e.target.value) || 0)}
                      className="glass-input w-full px-2.5 py-1.5 rounded-lg text-xs"
                    />
                  </div>

                  <div>
                    <label className="block text-[max(0.786rem,10.5px)] font-semibold text-gray-600 dark:text-gray-400 mb-1">
                      Tanggal Target
                    </label>
                    <input
                      type="date"
                      value={stage.target_date || ''}
                      onChange={(e) => updateStageField(idx, 'target_date', e.target.value)}
                      className="glass-input w-full px-2.5 py-1.5 rounded-lg text-xs"
                    />
                  </div>

                  <div>
                    <label className="block text-[max(0.786rem,10.5px)] font-semibold text-gray-600 dark:text-gray-400 mb-1">
                      Status Tahap
                    </label>
                    <select
                      value={stage.status}
                      onChange={(e) => updateStageField(idx, 'status', e.target.value)}
                      className="glass-input w-full px-2.5 py-1.5 rounded-lg text-xs"
                    >
                      {Object.entries(STAGE_STATUS_LABELS).map(([k, lbl]) => (
                        <option key={k} value={k}>{lbl}</option>
                      ))}
                    </select>
                  </div>

                  <div className="sm:col-span-2">
                    <label className="block text-[max(0.786rem,10.5px)] font-semibold text-gray-600 dark:text-gray-400 mb-1">
                      Gigi Terkait (FDI)
                    </label>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setOpenToothPickerIdx(openToothPickerIdx === idx ? null : idx)}
                        className="px-2.5 py-1.5 rounded-lg text-xs font-medium border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-900 text-gray-700 dark:text-gray-200 hover:bg-gray-50 dark:hover:bg-gray-800"
                      >
                        {stage.tooth_numbers?.length > 0
                          ? `Gigi: ${stage.tooth_numbers.join(', ')}`
                          : 'Pilih Gigi (FDI)'}
                      </button>
                      {stage.tooth_numbers?.length > 0 && (
                        <button
                          type="button"
                          onClick={() => updateStageField(idx, 'tooth_numbers', [])}
                          className="text-[max(0.786rem,10.5px)] text-gray-400 hover:text-rose-500"
                        >
                          Bersihkan
                        </button>
                      )}
                    </div>
                  </div>
                </div>

                {openToothPickerIdx === idx && (
                  <div className="p-3 rounded-xl bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-700 space-y-2">
                    <p className="text-[max(0.786rem,10.5px)] font-semibold text-gray-500 dark:text-gray-400">
                      Klik nomor gigi FDI untuk memilih / melepas:
                    </p>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                      {FDI_QUADRANTS.map((quad, qIdx) => (
                        <div key={qIdx} className="flex flex-wrap gap-1">
                          {quad.map((tooth) => {
                            const selected = stage.tooth_numbers?.includes(tooth);
                            return (
                              <button
                                key={tooth}
                                type="button"
                                onClick={() => toggleToothOnStage(idx, tooth)}
                                className={`w-8 h-7 rounded text-[max(0.786rem,10.5px)] font-semibold transition-colors ${
                                  selected
                                    ? 'bg-teal-600 text-white'
                                    : 'bg-gray-100 dark:bg-gray-800 text-gray-700 dark:text-gray-300 hover:bg-teal-50 dark:hover:bg-teal-500/20'
                                }`}
                              >
                                {tooth}
                              </button>
                            );
                          })}
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                <div>
                  <input
                    type="text"
                    value={stage.notes || ''}
                    onChange={(e) => updateStageField(idx, 'notes', e.target.value)}
                    placeholder="Catatan tahap (opsional)..."
                    className="glass-input w-full px-2.5 py-1.5 rounded-lg text-xs"
                  />
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Jadwal Termin Cicilan */}
      <div className="space-y-3 pt-4 border-t border-gray-200 dark:border-gray-800">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h4 className="text-sm font-semibold text-gray-900 dark:text-white">
              Jadwal Termin Cicilan ({installments.length})
            </h4>
            <p className="text-xs text-gray-500 dark:text-gray-400">
              Total termin aktif harus ≤ nilai paket disepakati ({formatRupiah(ringkasan.totalAgreed)}).
            </p>
          </div>
          <button
            type="button"
            onClick={addManualInstallment}
            className="px-3 py-1.5 rounded-xl text-xs font-semibold bg-gray-100 hover:bg-gray-200 dark:bg-gray-800 dark:hover:bg-gray-700 text-gray-700 dark:text-gray-200 flex items-center gap-1.5 self-start sm:self-auto"
          >
            <Plus size={14} /> Tambah Termin Manual
          </button>
        </div>

        {/* Generator Bagi Rata */}
        <div className="p-3.5 rounded-xl bg-blue-50/60 dark:bg-blue-500/10 border border-blue-200/80 dark:border-blue-800/50 flex flex-wrap items-end gap-3">
          <div>
            <label className="block text-[max(0.786rem,10.5px)] font-semibold text-blue-900 dark:text-blue-200 mb-1">
              Jumlah Termin
            </label>
            <input
              type="number"
              min="1"
              max="36"
              value={genCount}
              onChange={(e) => setGenCount(Math.max(1, Number(e.target.value) || 1))}
              className="glass-input w-20 px-2.5 py-1.5 rounded-lg text-xs"
            />
          </div>
          <div>
            <label className="block text-[max(0.786rem,10.5px)] font-semibold text-blue-900 dark:text-blue-200 mb-1">
              Interval (Bulan)
            </label>
            <input
              type="number"
              min="1"
              max="12"
              value={genInterval}
              onChange={(e) => setGenInterval(Math.max(1, Number(e.target.value) || 1))}
              className="glass-input w-20 px-2.5 py-1.5 rounded-lg text-xs"
            />
          </div>
          <div>
            <label className="block text-[max(0.786rem,10.5px)] font-semibold text-blue-900 dark:text-blue-200 mb-1">
              Mulai Tanggal
            </label>
            <input
              type="date"
              value={genStartDate}
              onChange={(e) => setGenStartDate(e.target.value)}
              className="glass-input px-2.5 py-1.5 rounded-lg text-xs"
            />
          </div>
          <button
            type="button"
            onClick={handleGenerateInstallments}
            className="px-3.5 py-1.5 rounded-lg text-xs font-semibold bg-blue-600 hover:bg-blue-700 text-white flex items-center gap-1.5 transition-colors"
          >
            <Calculator size={14} /> Bagi Rata {genCount}x Tiap {genInterval} Bln
          </button>
        </div>

        {/* Peringatan Ketidaksesuaian Total Termin */}
        {installments.length > 0 && !ringkasan.isJadwalSesuai && (
          <div
            role="alert"
            className={`p-3 rounded-xl border text-xs font-medium flex items-start gap-2 ${
              scheduleExceedsAgreed
                ? 'bg-rose-50 dark:bg-rose-500/10 border-rose-300 dark:border-rose-700 text-rose-700 dark:text-rose-300'
                : 'bg-amber-50 dark:bg-amber-500/10 border-amber-300 dark:border-amber-700 text-amber-800 dark:text-amber-300'
            }`}
          >
            <AlertTriangle size={16} className="shrink-0 mt-0.5" />
            <div>
              {scheduleExceedsAgreed ? (
                <>
                  Total jadwal termin ({formatRupiah(ringkasan.totalScheduled)}) <strong>melebihi</strong> nilai paket disepakati ({formatRupiah(ringkasan.totalAgreed)}) sebesar {formatRupiah(Math.abs(ringkasan.selisihJadwal))}. Kurangi nominal termin sebelum menyimpan.
                </>
              ) : (
                <>
                  Total jadwal termin ({formatRupiah(ringkasan.totalScheduled)}) belum sama dengan nilai paket ({formatRupiah(ringkasan.totalAgreed)}). Selisih belum terjadwal: {formatRupiah(ringkasan.selisihJadwal)}.
                </>
              )}
            </div>
          </div>
        )}

        {installments.length > 0 && (
          <div className="space-y-2">
            {installments.map((inst, idx) => {
              const isPaidLocked = (Number(inst.amount_paid_idr) || 0) > 0;
              return (
                <div
                  key={inst.id || `new-inst-${idx}`}
                  className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center p-3 rounded-xl bg-gray-50/80 dark:bg-gray-800/40 border border-gray-200 dark:border-gray-700/70"
                >
                  <div className="sm:col-span-4">
                    <input
                      type="text"
                      value={inst.label}
                      onChange={(e) => updateInstallmentField(idx, 'label', e.target.value)}
                      placeholder={`Termin ${idx + 1}`}
                      className="glass-input w-full px-2.5 py-1.5 rounded-lg text-xs"
                    />
                  </div>
                  <div className="sm:col-span-3">
                    <input
                      type="number"
                      min="1000"
                      step="1000"
                      value={inst.amount_due_idr}
                      onChange={(e) => updateInstallmentField(idx, 'amount_due_idr', Number(e.target.value) || 0)}
                      className="glass-input w-full px-2.5 py-1.5 rounded-lg text-xs"
                    />
                  </div>
                  <div className="sm:col-span-3">
                    <input
                      type="date"
                      value={inst.due_date || ''}
                      onChange={(e) => updateInstallmentField(idx, 'due_date', e.target.value)}
                      className="glass-input w-full px-2.5 py-1.5 rounded-lg text-xs"
                    />
                  </div>
                  <div className="sm:col-span-2 flex items-center justify-between sm:justify-end gap-2">
                    <span className="text-[max(0.786rem,10.5px)] font-semibold px-2 py-0.5 rounded bg-gray-200/80 dark:bg-gray-700 text-gray-700 dark:text-gray-200">
                      {INSTALLMENT_STATUS_LABELS[inst.status] || inst.status}
                    </span>
                    {!isPaidLocked && (
                      <button
                        type="button"
                        onClick={() => removeInstallment(idx)}
                        aria-label={`Hapus ${inst.label}`}
                        className="p-1 text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-500/10 rounded"
                      >
                        <Trash2 size={14} />
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Tombol Simpan */}
      <div className="flex justify-end gap-2 pt-4 border-t border-gray-200 dark:border-gray-800">
        {onCancel && (
          <button
            type="button"
            onClick={onCancel}
            disabled={saving}
            className="px-4 py-2 rounded-xl text-sm font-semibold bg-gray-100 hover:bg-gray-200 dark:bg-gray-800 dark:hover:bg-gray-700 text-gray-700 dark:text-gray-300"
          >
            Batal
          </button>
        )}
        <button
          type="submit"
          disabled={saving || discountExceedsEstimate || scheduleExceedsAgreed}
          className="px-5 py-2 rounded-xl text-sm font-semibold bg-[var(--color-accent)] hover:bg-[var(--color-accent-secondary)] text-white flex items-center gap-2 shadow-sm disabled:opacity-50"
        >
          <Save size={16} /> {saving ? 'Menyimpan...' : isEdit ? 'Simpan Perubahan' : 'Simpan Paket'}
        </button>
      </div>
    </form>

    <ConfirmDialog
      isOpen={Boolean(confirmAction)}
      onClose={() => setConfirmAction(null)}
      onConfirm={() => {
        if (confirmAction === 'cancelCase') executeStatusChange('batal');
        else if (confirmAction === 'deleteCase') executeDeleteCase();
      }}
      title={confirmAction === 'deleteCase' ? 'Hapus Paket Draf?' : 'Batalkan Paket Rencana Perawatan?'}
      message={
        confirmAction === 'deleteCase'
          ? 'Hapus paket draf ini secara permanen?'
          : 'Yakin membatalkan paket rencana perawatan ini?'
      }
      confirmText={confirmAction === 'deleteCase' ? 'Ya, Hapus' : 'Ya, Batalkan'}
      type="danger"
    />
    </>
  );
}
