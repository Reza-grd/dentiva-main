import React, { useState, useEffect } from 'react';
import { formatDateID, formatLocalISO, getTodayLocal } from '../../utils/dateUtils';
import { FlaskConical, X, Save, Camera, Calendar, Check } from 'lucide-react';
import {
  dentalLabService,
  PROSTHESIS_TYPES,
  MATERIAL_SUGGESTIONS,
  SHADE_VITA_CLASSICAL,
  SHADE_VITA_3D,
} from '../../services/dentalLabService';
import { mediaService } from '../../services/mediaService';
import { visitService } from '../../services/visitService';
import { useAuth } from '../../contexts/AuthContext';
import { useToast } from '../common/ToastNotification';

const FDI_ADULT_QUADS = [
  ['18', '17', '16', '15', '14', '13', '12', '11'],
  ['21', '22', '23', '24', '25', '26', '27', '28'],
  ['48', '47', '46', '45', '44', '43', '42', '41'],
  ['31', '32', '33', '34', '35', '36', '37', '38'],
];

const FDI_CHILD_QUADS = [
  ['55', '54', '53', '52', '51'],
  ['61', '62', '63', '64', '65'],
  ['85', '84', '83', '82', '81'],
  ['71', '72', '73', '74', '75'],
];

function addDaysIso(days) {
  const d = new Date();
  d.setDate(d.getDate() + (Number(days) || 7));
  return formatLocalISO(d);
}

/**
 * Modal Buat / Edit Order Laboratorium Gigi.
 * Dokter dapat membuat & mengubah spesifikasi (saat draft/revisi).
 * Resepsionis hanya dapat mengubah bidang logistik (lab, perkiraan siap, jadwal kontrol, biaya).
 */
export default function DentalLabOrderModal({
  isOpen,
  patientId,
  patientName = '',
  visitId = null,
  treatmentPlanStageId = null,
  initialToothNumbers = [],
  existingOrder = null,
  onSaved,
  onClose,
}) {
  const { userProfile } = useAuth();
  const toast = useToast();
  const role = userProfile?.role;
  const isEdit = Boolean(existingOrder?.id);

  const canEditSpecs =
    !isEdit || (role === 'dokter' && ['draft', 'revisi'].includes(existingOrder?.status));
  const isCostLocked = Boolean(existingOrder?.expense_id);
  const isFinal = isEdit && ['terpasang', 'batal'].includes(existingOrder?.status);

  const [labs, setLabs] = useState([]);
  const [scheduledVisits, setScheduledVisits] = useState([]);
  const [pastVisits, setPastVisits] = useState([]);
  const [patientPhotos, setPatientPhotos] = useState([]);
  const [showChildTeeth, setShowChildTeeth] = useState(false);
  const [saving, setSaving] = useState(false);

  const [form, setForm] = useState({
    lab_id: existingOrder?.lab_id || '',
    prosthesis_type: existingOrder?.prosthesis_type || 'crown',
    tooth_numbers: existingOrder?.tooth_numbers || initialToothNumbers || [],
    material: existingOrder?.material || '',
    shade_guide: existingOrder?.shade_guide || '',
    instructions: existingOrder?.instructions || '',
    attachment_media_ids: existingOrder?.attachment_media_ids || [],
    estimated_ready_date: existingOrder?.estimated_ready_date || '',
    next_visit_id: existingOrder?.next_visit_id || '',
    visit_id: existingOrder?.visit_id || visitId || '',
    lab_cost_idr: Number(existingOrder?.lab_cost_idr) || 0,
  });

  useEffect(() => {
    if (!isOpen || !patientId) return;
    let active = true;

    const loadRefs = async () => {
      const [labsRes, visitsRes, mediaRes] = await Promise.all([
        dentalLabService.getLabs({ includeInactive: false }),
        visitService.getVisitsByPatient(patientId),
        mediaService.getPatientMedia ? mediaService.getPatientMedia(patientId) : Promise.resolve({ success: true, data: [] }),
      ]);
      if (!active) return;

      if (labsRes.success) setLabs(labsRes.data || []);
      if (visitsRes.success) {
        const sched = (visitsRes.data || []).filter((v) => v.status === 'scheduled');
        setScheduledVisits(sched);
        // F53: order baru terhubung ke kunjungan terakhir yang sudah berlangsung, agar biaya lab ikut dihitung di fee dokter.
        const sudah = (visitsRes.data || []).filter((v) => v.status !== 'cancelled' && v.tanggal_kunjungan <= getTodayLocal());
        setPastVisits(sudah);
        if (!isEdit && !visitId && sudah.length) setForm((prev) => ({ ...prev, visit_id: prev.visit_id || sudah[0].id }));
      }
      if (mediaRes.success && Array.isArray(mediaRes.data)) {
        const imgs = mediaRes.data.filter((m) => m && m.file_type !== 'application/pdf');
        setPatientPhotos(imgs);
      }
    };
    loadRefs();
    return () => { active = false; };
  }, [isOpen, patientId]);

  if (!isOpen) return null;

  const toggleTooth = (tooth) => {
    if (!canEditSpecs) return;
    setForm((prev) => {
      const exists = prev.tooth_numbers.includes(tooth);
      return {
        ...prev,
        tooth_numbers: exists
          ? prev.tooth_numbers.filter((t) => t !== tooth)
          : [...prev.tooth_numbers, tooth].sort(),
      };
    });
  };

  const toggleAttachment = (mediaId) => {
    if (!canEditSpecs) return;
    setForm((prev) => {
      const exists = prev.attachment_media_ids.includes(mediaId);
      if (!exists && prev.attachment_media_ids.length >= 20) {
        toast.warning('Maksimal 20 lampiran foto/scan per order.');
        return prev;
      }
      return {
        ...prev,
        attachment_media_ids: exists
          ? prev.attachment_media_ids.filter((id) => id !== mediaId)
          : [...prev.attachment_media_ids, mediaId],
      };
    });
  };

  const handleLabChange = (labId) => {
    const selectedLab = labs.find((l) => l.id === labId);
    setForm((prev) => ({
      ...prev,
      lab_id: labId,
      estimated_ready_date:
        !prev.estimated_ready_date && selectedLab?.default_turnaround_days
          ? addDaysIso(selectedLab.default_turnaround_days)
          : prev.estimated_ready_date,
    }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (isFinal) {
      toast.error('Order yang sudah terpasang atau dibatalkan tidak dapat diubah.');
      return;
    }

    setSaving(true);
    let res;
    if (isEdit) {
      const updates = {
        lab_id: form.lab_id || null,
        estimated_ready_date: form.estimated_ready_date || null,
        next_visit_id: form.next_visit_id || null,
        visit_id: form.visit_id || null,
        ...(isCostLocked ? {} : { lab_cost_idr: Math.max(0, Number(form.lab_cost_idr) || 0) }),
      };
      if (canEditSpecs) {
        updates.prosthesis_type = form.prosthesis_type;
        updates.tooth_numbers = form.tooth_numbers;
        updates.material = form.material.trim() || null;
        updates.shade_guide = form.shade_guide.trim() || null;
        updates.instructions = form.instructions.trim() || null;
        updates.attachment_media_ids = form.attachment_media_ids;
      }
      res = await dentalLabService.updateOrder(existingOrder.id, updates);
    } else {
      res = await dentalLabService.createOrder({
        clinic_id: userProfile?.clinic_id,
        patient_id: patientId,
        doctor_id: userProfile?.id,
        visit_id: form.visit_id || null,
        treatment_plan_stage_id: treatmentPlanStageId || null,
        lab_id: form.lab_id || null,
        prosthesis_type: form.prosthesis_type,
        tooth_numbers: form.tooth_numbers,
        material: form.material.trim() || null,
        shade_guide: form.shade_guide.trim() || null,
        instructions: form.instructions.trim() || null,
        attachment_media_ids: form.attachment_media_ids,
        estimated_ready_date: form.estimated_ready_date || null,
        next_visit_id: form.next_visit_id || null,
        lab_cost_idr: Math.max(0, Number(form.lab_cost_idr) || 0),
      });
    }

    setSaving(false);
    if (res.success) {
      toast.success(isEdit ? 'Order lab diperbarui' : `Order lab ${res.data?.order_number || ''} berhasil dibuat`);
      onSaved?.(res.data);
      onClose?.();
    } else {
      toast.error(res.error || 'Gagal menyimpan order lab');
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto no-print">
      <form
        onSubmit={handleSubmit}
        className="bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 rounded-2xl max-w-3xl w-full max-h-[90vh] flex flex-col shadow-2xl"
      >
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-gray-100 dark:border-gray-800 shrink-0">
          <div className="flex items-center gap-2">
            <FlaskConical size={20} className="text-[var(--color-accent)]" />
            <div>
              <h3 className="text-base font-semibold text-gray-900 dark:text-white">
                {isEdit ? `Edit Order Lab ${existingOrder.order_number || ''}` : 'Buat Order Laboratorium Gigi'}
              </h3>
              {patientName && (
                <p className="text-xs text-gray-500 dark:text-gray-400">Pasien: {patientName}</p>
              )}
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup modal order lab"
            className="p-1.5 rounded-lg text-gray-400 hover:bg-gray-100 dark:hover:bg-gray-800"
          >
            <X size={18} />
          </button>
        </div>

        {/* Body */}
        <div className="p-6 overflow-y-auto space-y-5 text-xs">
          {/* Spesifikasi Klinis */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <h4 className="text-sm font-semibold text-gray-900 dark:text-white">
                Spesifikasi Klinis
              </h4>
              {!canEditSpecs && (
                <span className="text-[11px] text-amber-700 dark:text-amber-400 font-medium">
                  Spesifikasi terkunci (hanya dokter saat draft/revisi)
                </span>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block font-semibold text-gray-700 dark:text-gray-300 mb-1">
                  Jenis Protesa *
                </label>
                <select
                  value={form.prosthesis_type}
                  onChange={(e) => setForm({ ...form, prosthesis_type: e.target.value })}
                  disabled={!canEditSpecs}
                  className="glass-input w-full px-3 py-2 rounded-xl text-xs disabled:opacity-60"
                >
                  {PROSTHESIS_TYPES.map((pt) => (
                    <option key={pt.value} value={pt.value}>{pt.label}</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block font-semibold text-gray-700 dark:text-gray-300 mb-1">
                  Material
                </label>
                <input
                  type="text"
                  list="lab-material-suggestions"
                  value={form.material}
                  onChange={(e) => setForm({ ...form, material: e.target.value })}
                  disabled={!canEditSpecs}
                  placeholder="Pilih atau ketik material..."
                  maxLength={80}
                  className="glass-input w-full px-3 py-2 rounded-xl text-xs disabled:opacity-60"
                />
                <datalist id="lab-material-suggestions">
                  {MATERIAL_SUGGESTIONS.map((m) => (
                    <option key={m} value={m} />
                  ))}
                </datalist>
              </div>

              <div>
                <label className="block font-semibold text-gray-700 dark:text-gray-300 mb-1">
                  Shade / Warna Gigi
                </label>
                <input
                  type="text"
                  list="lab-shade-suggestions"
                  value={form.shade_guide}
                  onChange={(e) => setForm({ ...form, shade_guide: e.target.value })}
                  disabled={!canEditSpecs}
                  placeholder="Contoh: A2, 2M2, BL3"
                  maxLength={40}
                  className="glass-input w-full px-3 py-2 rounded-xl text-xs disabled:opacity-60"
                />
                <datalist id="lab-shade-suggestions">
                  {SHADE_VITA_CLASSICAL.map((s) => (
                    <option key={`vc-${s}`} value={s}>Vita Classical {s}</option>
                  ))}
                  {SHADE_VITA_3D.map((s) => (
                    <option key={`3d-${s}`} value={s}>Vita 3D-Master {s}</option>
                  ))}
                </datalist>
              </div>
            </div>

            {/* Pemilih Gigi FDI */}
            <div className="p-3 rounded-xl bg-gray-50/80 dark:bg-gray-800/40 border border-gray-200 dark:border-gray-700 space-y-2">
              <div className="flex items-center justify-between">
                <span className="font-semibold text-gray-700 dark:text-gray-300">
                  Nomor Gigi (FDI):{' '}
                  <strong className="text-teal-700 dark:text-teal-300">
                    {form.tooth_numbers.length > 0 ? form.tooth_numbers.join(', ') : 'Belum dipilih'}
                  </strong>
                </span>
                <button
                  type="button"
                  onClick={() => setShowChildTeeth((v) => !v)}
                  className="text-[11px] font-semibold text-[var(--color-accent)] hover:underline"
                >
                  {showChildTeeth ? 'Sembunyikan gigi susu' : 'Tampilkan gigi susu'}
                </button>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-1.5">
                {FDI_ADULT_QUADS.map((quad, qIdx) => (
                  <div key={qIdx} className="flex flex-wrap gap-1">
                    {quad.map((t) => {
                      const active = form.tooth_numbers.includes(t);
                      return (
                        <button
                          key={t}
                          type="button"
                          disabled={!canEditSpecs}
                          onClick={() => toggleTooth(t)}
                          className={`w-8 h-7 rounded text-[11px] font-semibold transition-colors disabled:opacity-50 ${
                            active
                              ? 'bg-teal-600 text-white'
                              : 'bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-700 text-gray-700 dark:text-gray-300 hover:bg-teal-50 dark:hover:bg-teal-500/20'
                          }`}
                        >
                          {t}
                        </button>
                      );
                    })}
                  </div>
                ))}
              </div>

              {showChildTeeth && (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-1.5 pt-2 border-t border-gray-200 dark:border-gray-700">
                  {FDI_CHILD_QUADS.map((quad, qIdx) => (
                    <div key={qIdx} className="flex flex-wrap gap-1">
                      {quad.map((t) => {
                        const active = form.tooth_numbers.includes(t);
                        return (
                          <button
                            key={t}
                            type="button"
                            disabled={!canEditSpecs}
                            onClick={() => toggleTooth(t)}
                            className={`w-8 h-7 rounded text-[11px] font-semibold transition-colors disabled:opacity-50 ${
                              active
                                ? 'bg-blue-600 text-white'
                                : 'bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-700 text-gray-700 dark:text-gray-300'
                            }`}
                          >
                            {t}
                          </button>
                        );
                      })}
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div>
              <label className="block font-semibold text-gray-700 dark:text-gray-300 mb-1">
                Instruksi Khusus Teknisi Lab
              </label>
              <textarea
                rows={3}
                value={form.instructions}
                onChange={(e) => setForm({ ...form, instructions: e.target.value })}
                disabled={!canEditSpecs}
                placeholder="Contoh: Margin chamfer bukal, kontak proksimal rapat, oklusi ringan..."
                maxLength={4000}
                className="glass-input w-full px-3 py-2 rounded-xl text-xs disabled:opacity-60"
              />
            </div>

            {/* Lampiran Foto / Scan */}
            {patientPhotos.length > 0 && (
              <div className="space-y-2">
                <label className="font-semibold text-gray-700 dark:text-gray-300 flex items-center gap-1.5">
                  <Camera size={13} /> Lampiran Foto / Scan Pasien ({form.attachment_media_ids.length}/20)
                </label>
                <div className="grid grid-cols-3 sm:grid-cols-5 gap-2">
                  {patientPhotos.map((m) => {
                    const selected = form.attachment_media_ids.includes(m.id);
                    return (
                      <button
                        key={m.id}
                        type="button"
                        disabled={!canEditSpecs}
                        onClick={() => toggleAttachment(m.id)}
                        className={`relative rounded-lg overflow-hidden border-2 aspect-square text-left transition-all ${
                          selected
                            ? 'border-teal-500 ring-2 ring-teal-500/30'
                            : 'border-gray-200 dark:border-gray-700 opacity-80 hover:opacity-100'
                        }`}
                      >
                        {m.file_url ? (
                          <img src={m.file_url} alt={m.filename || 'Foto'} className="w-full h-full object-cover" />
                        ) : (
                          <div className="w-full h-full bg-gray-100 dark:bg-gray-800 flex items-center justify-center text-[10px] p-1">
                            {m.filename || 'Foto'}
                          </div>
                        )}
                        {selected && (
                          <span className="absolute top-1 right-1 w-5 h-5 rounded-full bg-teal-600 text-white flex items-center justify-center">
                            <Check size={12} />
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          {/* Logistik & Jadwal */}
          <div className="pt-4 border-t border-gray-200 dark:border-gray-800 space-y-3">
            <h4 className="text-sm font-semibold text-gray-900 dark:text-white">
              Logistik, Jadwal Kontrol &amp; Biaya Lab
            </h4>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block font-semibold text-gray-700 dark:text-gray-300 mb-1">
                  Laboratorium Mitra
                </label>
                <select
                  value={form.lab_id}
                  onChange={(e) => handleLabChange(e.target.value)}
                  disabled={isFinal}
                  className="glass-input w-full px-3 py-2 rounded-xl text-xs"
                >
                  <option value="">— Pilih laboratorium —</option>
                  {labs.map((l) => (
                    <option key={l.id} value={l.id}>
                      {l.name} ({l.default_turnaround_days} hari)
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block font-semibold text-gray-700 dark:text-gray-300 mb-1">
                  Perkiraan Siap
                </label>
                <input
                  type="date"
                  value={form.estimated_ready_date || ''}
                  onChange={(e) => setForm({ ...form, estimated_ready_date: e.target.value })}
                  disabled={isFinal}
                  className="glass-input w-full px-3 py-2 rounded-xl text-xs"
                />
              </div>

              <div>
                <label className="block font-semibold text-gray-700 dark:text-gray-300 mb-1 flex items-center gap-1">
                  <Calendar size={12} /> Jadwal Kontrol Pasien
                </label>
                <select
                  value={form.next_visit_id}
                  onChange={(e) => setForm({ ...form, next_visit_id: e.target.value })}
                  disabled={isFinal}
                  className="glass-input w-full px-3 py-2 rounded-xl text-xs"
                >
                  <option value="">— Belum ditautkan —</option>
                  {scheduledVisits.map((v) => (
                    <option key={v.id} value={v.id}>
                      {v.tanggal_kunjungan} {v.jam_kunjungan ? `(${v.jam_kunjungan.slice(0, 5)})` : ''}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="lab-kunjungan" className="block font-semibold text-gray-700 dark:text-gray-300 mb-1">
                  Kunjungan Terkait
                </label>
                <select
                  id="lab-kunjungan"
                  value={form.visit_id}
                  onChange={(e) => setForm({ ...form, visit_id: e.target.value })}
                  disabled={isFinal}
                  className="glass-input w-full px-3 py-2 rounded-xl text-xs"
                >
                  <option value="">Tanpa kunjungan</option>
                  {pastVisits.map((v) => (
                    <option key={v.id} value={v.id}>
                      {formatDateID(v.tanggal_kunjungan)}{v.dokter?.full_name ? ` · ${v.dokter.full_name}` : ''}
                    </option>
                  ))}
                </select>
                {!form.visit_id && !treatmentPlanStageId && !existingOrder?.treatment_plan_stage_id && (
                  <p className="text-[11px] text-amber-700 dark:text-amber-400 mt-1">Biaya lab tidak dipotong dari dasar fee dokter bila tidak terhubung ke kunjungan.</p>
                )}
              </div>

              <div>
                <label className="block font-semibold text-gray-700 dark:text-gray-300 mb-1">
                  Biaya Lab (Rp) {isCostLocked && <span className="text-amber-600">(Terkunci)</span>}
                </label>
                <input
                  type="number"
                  min="0"
                  step="1000"
                  value={form.lab_cost_idr}
                  onChange={(e) => setForm({ ...form, lab_cost_idr: Number(e.target.value) || 0 })}
                  disabled={isCostLocked}
                  className="glass-input w-full px-3 py-2 rounded-xl text-xs disabled:opacity-60"
                />
              </div>
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="flex justify-end gap-2 px-6 py-4 border-t border-gray-100 dark:border-gray-800 shrink-0">
          <button
            type="button"
            onClick={onClose}
            disabled={saving}
            className="px-4 py-2 rounded-xl text-xs font-semibold bg-gray-100 hover:bg-gray-200 dark:bg-gray-800 dark:hover:bg-gray-700 text-gray-700 dark:text-gray-300"
          >
            Batal
          </button>
          <button
            type="submit"
            disabled={saving || isFinal}
            className="px-5 py-2 rounded-xl text-xs font-semibold bg-[var(--color-accent)] hover:bg-[var(--color-accent-secondary)] text-white flex items-center gap-1.5 disabled:opacity-50"
          >
            <Save size={14} /> {saving ? 'Menyimpan...' : isEdit ? 'Simpan Perubahan' : 'Buat Order Lab'}
          </button>
        </div>
      </form>
    </div>
  );
}
