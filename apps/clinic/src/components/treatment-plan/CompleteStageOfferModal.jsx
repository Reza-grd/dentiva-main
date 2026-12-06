import React, { useState } from 'react';
import { CheckCircle2, Layers, X } from 'lucide-react';
import { treatmentPlanCaseService } from '../../services/treatmentPlanCaseService';
import { useToast } from '../common/ToastNotification';

/**
 * Modal tawaran setelah dokter menyimpan rekam medis/kunjungan:
 * menandai tahap rencana perawatan yang selesai pada kunjungan ini (mengisi visit_id & status='selesai').
 */
export default function CompleteStageOfferModal({
  isOpen,
  visitId,
  activeCases = [],
  onClose,
}) {
  const toast = useToast();
  const [selectedStageIds, setSelectedStageIds] = useState([]);
  const [submitting, setSubmitting] = useState(false);

  if (!isOpen || !visitId || activeCases.length === 0) return null;

  const toggleStage = (stageId) => {
    setSelectedStageIds((prev) =>
      prev.includes(stageId) ? prev.filter((id) => id !== stageId) : [...prev, stageId]
    );
  };

  const handleConfirm = async () => {
    if (selectedStageIds.length === 0) {
      onClose();
      return;
    }
    setSubmitting(true);
    let successCount = 0;
    for (const stageId of selectedStageIds) {
      const res = await treatmentPlanCaseService.updateStage(stageId, {
        status: 'selesai',
        visit_id: visitId,
      });
      if (res.success) {
        successCount += 1;
      } else {
        toast.error('Gagal menandai tahap selesai: ' + res.error);
      }
    }
    setSubmitting(false);
    if (successCount > 0) {
      toast.success(`${successCount} tahap rencana perawatan ditandai selesai pada kunjungan ini.`);
    }
    setSelectedStageIds([]);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4 no-print">
      <div className="bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 rounded-2xl max-w-lg w-full p-6 shadow-2xl space-y-4">
        <div className="flex items-start justify-between gap-3 border-b border-gray-100 dark:border-gray-800 pb-3">
          <div className="flex items-center gap-2">
            <Layers className="text-[var(--color-accent)] shrink-0" size={20} />
            <div>
              <h3 className="text-base font-semibold text-gray-900 dark:text-white">
                Tandai Tahap Rencana Selesai?
              </h3>
              <p className="text-xs text-gray-500 dark:text-gray-400">
                Pasien memiliki paket rencana perawatan aktif. Pilih tahap yang selesai pada kunjungan ini.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-gray-400 hover:text-gray-600 dark:hover:text-gray-200"
            aria-label="Tutup"
          >
            <X size={18} />
          </button>
        </div>

        <div className="space-y-3 max-h-72 overflow-y-auto pr-1">
          {activeCases.map((paket) => {
            const pendingStages = (paket.stages || []).filter(
              (s) => s.status === 'rencana' || s.status === 'dijadwalkan'
            );
            if (pendingStages.length === 0) return null;
            return (
              <div
                key={paket.id}
                className="p-3 rounded-xl bg-gray-50 dark:bg-gray-800/50 border border-gray-200 dark:border-gray-700 space-y-2"
              >
                <p className="text-xs font-bold text-gray-800 dark:text-gray-200">
                  {paket.title}
                </p>
                <div className="space-y-1.5">
                  {pendingStages.map((stage) => {
                    const checked = selectedStageIds.includes(stage.id);
                    return (
                      <label
                        key={stage.id}
                        className={`flex items-start gap-2.5 p-2 rounded-lg cursor-pointer border transition-colors ${
                          checked
                            ? 'bg-teal-50 dark:bg-teal-500/15 border-teal-300 dark:border-teal-700'
                            : 'bg-white dark:bg-gray-900 border-gray-200 dark:border-gray-700 hover:border-teal-300'
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleStage(stage.id)}
                          className="mt-0.5 rounded text-teal-600"
                        />
                        <div className="text-xs">
                          <span className="font-semibold text-gray-900 dark:text-white">
                            Tandai tahap {stage.stage_order} selesai di kunjungan ini: {stage.title}
                          </span>
                          {stage.target_date && (
                            <span className="block text-[max(0.786rem,10.5px)] text-gray-500 dark:text-gray-400">
                              Target: {stage.target_date}
                            </span>
                          )}
                        </div>
                      </label>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>

        <div className="flex justify-end gap-2 pt-3 border-t border-gray-100 dark:border-gray-800">
          <button
            type="button"
            onClick={onClose}
            disabled={submitting}
            className="px-4 py-2 rounded-xl text-xs font-semibold bg-gray-100 hover:bg-gray-200 dark:bg-gray-800 dark:hover:bg-gray-700 text-gray-700 dark:text-gray-300"
          >
            Lewati
          </button>
          <button
            type="button"
            onClick={handleConfirm}
            disabled={submitting || selectedStageIds.length === 0}
            className="px-4 py-2 rounded-xl text-xs font-semibold bg-emerald-600 hover:bg-emerald-700 text-white flex items-center gap-1.5 disabled:opacity-50"
          >
            <CheckCircle2 size={14} />
            {submitting ? 'Menyimpan...' : `Tandai Selesai (${selectedStageIds.length})`}
          </button>
        </div>
      </div>
    </div>
  );
}
