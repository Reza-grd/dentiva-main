import React, { useState, useEffect, useMemo } from 'react';
import {
  CheckCircle2,
  Clock,
  Circle,
  SkipForward,
  Calendar,
  Camera,
  Columns2,
  CreditCard,
  FlaskConical,
} from 'lucide-react';
import {
  treatmentPlanCaseService,
  CASE_STATUS_LABELS,
  STAGE_STATUS_LABELS,
  INSTALLMENT_STATUS_LABELS,
  hitungSisa,
} from '../../services/treatmentPlanCaseService';
import { mediaService } from '../../services/mediaService';
import BeforeAfterComparator from '../medical-record/BeforeAfterComparator';
import DentalLabOrderModal from '../lab/DentalLabOrderModal';

const formatRupiah = (n) => `Rp ${Math.round(Number(n) || 0).toLocaleString('id-ID')}`;

const formatTanggal = (iso) => {
  if (!iso) return '-';
  try {
    return new Date(iso).toLocaleDateString('id-ID', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    });
  } catch {
    return iso;
  }
};

const STAGE_STYLE = {
  selesai: {
    icon: CheckCircle2,
    dot: 'bg-emerald-500 text-white',
    badge: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800',
  },
  dijadwalkan: {
    icon: Clock,
    dot: 'bg-blue-500 text-white',
    badge: 'bg-blue-50 text-blue-700 dark:bg-blue-500/15 dark:text-blue-300 border-blue-200 dark:border-blue-800',
  },
  rencana: {
    icon: Circle,
    dot: 'bg-gray-300 dark:bg-gray-600 text-gray-700 dark:text-gray-200',
    badge: 'bg-gray-100 text-gray-700 dark:bg-gray-800 dark:text-gray-300 border-gray-200 dark:border-gray-700',
  },
  dilewati: {
    icon: SkipForward,
    dot: 'bg-amber-400 text-white',
    badge: 'bg-amber-50 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300 border-amber-200 dark:border-amber-800',
  },
};

const PHASE_LABEL = {
  before: 'Sebelum',
  progress: 'Progres',
  after: 'Sesudah',
};

/**
 * Linimasa progres tahapan perawatan + progres pembayaran + galeri foto B2 yang ditautkan ke paket.
 */
export default function TreatmentPlanTimeline({ paket }) {
  const [photos, setPhotos] = useState([]);
  const [loadingPhotos, setLoadingPhotos] = useState(true);
  const [showComparator, setShowComparator] = useState(false);
  const [labModalStage, setLabModalStage] = useState(null);

  useEffect(() => {
    let active = true;
    const loadPhotos = async () => {
      if (!paket?.id) {
        setPhotos([]);
        setLoadingPhotos(false);
        return;
      }
      setLoadingPhotos(true);
      const res = await treatmentPlanCaseService.getPhotosByCase(paket.id);
      if (!active) return;
      if (res.success && Array.isArray(res.data)) {
        // Resolve signed URL bila hanya punya file_path
        const enriched = await Promise.all(
          res.data.map(async (item) => {
            if (item.file_url) return item;
            if (item.file_path && typeof mediaService.getSignedUrl === 'function') {
              const urlRes = await mediaService.getSignedUrl(item.file_path);
              return { ...item, file_url: urlRes?.url || urlRes?.data || '' };
            }
            return item;
          })
        );
        if (active) setPhotos(enriched);
      } else {
        setPhotos([]);
      }
      setLoadingPhotos(false);
    };
    loadPhotos();
    return () => { active = false; };
  }, [paket?.id]);

  const sisa = useMemo(() => hitungSisa(paket), [paket]);
  const stages = useMemo(
    () => [...(paket?.stages || [])].sort((a, b) => (a.stage_order || 0) - (b.stage_order || 0)),
    [paket?.stages]
  );
  const installments = useMemo(
    () => [...(paket?.installments || [])].sort((a, b) => (a.installment_no || 0) - (b.installment_no || 0)),
    [paket?.installments]
  );

  const imagePhotos = useMemo(
    () => photos.filter((p) => p && p.file_type !== 'application/pdf' && p.file_url),
    [photos]
  );

  if (!paket) return null;

  return (
    <div className="space-y-6">
      {/* Header & Progres Pembayaran */}
      <div className="glass-panel p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h3 className="text-lg font-semibold text-gray-900 dark:text-white">{paket.title}</h3>
            <p className="text-xs text-gray-500 dark:text-gray-400">
              Status: <span className="font-semibold text-gray-800 dark:text-gray-200">{CASE_STATUS_LABELS[paket.status] || paket.status}</span>
            </p>
          </div>
          <div className="text-left sm:text-right">
            <span className="text-xs text-gray-500 dark:text-gray-400 block">Terbayar / Nilai Paket</span>
            <span className="text-base font-bold text-gray-900 dark:text-white">
              {formatRupiah(sisa.totalPaid)} / {formatRupiah(sisa.totalAgreed)}
            </span>
          </div>
        </div>

        <div className="space-y-1.5">
          <div className="flex justify-between text-xs font-semibold">
            <span className="text-teal-700 dark:text-teal-300">Progres Pembayaran ({sisa.persenBayar}%)</span>
            <span className="text-gray-600 dark:text-gray-300">Sisa: {formatRupiah(sisa.sisaPaket)}</span>
          </div>
          <div
            className="w-full h-3 rounded-full bg-gray-200 dark:bg-gray-800 overflow-hidden"
            role="progressbar"
            aria-valuenow={sisa.persenBayar}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-label="Progres pembayaran paket"
          >
            <div
              className="h-full bg-gradient-to-r from-teal-500 to-emerald-500 transition-all duration-300"
              style={{ width: `${sisa.persenBayar}%` }}
            />
          </div>
        </div>

        {/* Ringkasan Termin */}
        {installments.length > 0 && (
          <div className="pt-2 border-t border-gray-100 dark:border-gray-800">
            <h4 className="text-xs font-semibold text-gray-700 dark:text-gray-300 mb-2 flex items-center gap-1.5">
              <CreditCard size={14} /> Rincian Termin ({installments.length})
            </h4>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
              {installments.map((inst) => (
                <div
                  key={inst.id}
                  className="p-2.5 rounded-xl bg-gray-50 dark:bg-gray-800/50 border border-gray-200/70 dark:border-gray-700/70 text-xs flex items-center justify-between gap-2"
                >
                  <div>
                    <p className="font-semibold text-gray-900 dark:text-white">{inst.label}</p>
                    <p className="text-[max(0.786rem,10.5px)] text-gray-500 dark:text-gray-400">
                      Jatuh tempo: {formatTanggal(inst.due_date)}
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="font-semibold text-gray-900 dark:text-white">
                      {formatRupiah(inst.amount_paid_idr)} / {formatRupiah(inst.amount_due_idr)}
                    </p>
                    <span className="text-[max(0.714rem,10.5px)] font-semibold px-1.5 py-0.5 rounded bg-gray-200/80 dark:bg-gray-700 text-gray-700 dark:text-gray-200">
                      {INSTALLMENT_STATUS_LABELS[inst.status] || inst.status}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Linimasa Tahapan */}
      <div className="glass-panel p-6 space-y-4">
        <h4 className="text-base font-semibold text-gray-900 dark:text-white">
          Linimasa Tahapan Perawatan
        </h4>

        {stages.length === 0 ? (
          <p className="text-xs text-gray-500 dark:text-gray-400">Belum ada tahapan yang dicatat.</p>
        ) : (
          <ol className="relative border-l-2 border-gray-200 dark:border-gray-700 ml-3 space-y-5">
            {stages.map((stage) => {
              const st = STAGE_STYLE[stage.status] || STAGE_STYLE.rencana;
              const Icon = st.icon;
              return (
                <li key={stage.id} className="ml-6">
                  <span
                    className={`absolute -left-3.5 flex items-center justify-center w-7 h-7 rounded-full ring-4 ring-white dark:ring-gray-900 ${st.dot}`}
                  >
                    <Icon size={14} />
                  </span>
                  <div className="p-4 rounded-xl bg-gray-50/80 dark:bg-gray-800/40 border border-gray-200/70 dark:border-gray-700/70 space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-bold text-gray-500 dark:text-gray-400">
                          Tahap {stage.stage_order}
                        </span>
                        <h5 className="text-sm font-semibold text-gray-900 dark:text-white">
                          {stage.title}
                        </h5>
                      </div>
                      <span className={`text-[max(0.786rem,10.5px)] font-semibold px-2.5 py-0.5 rounded-full border ${st.badge}`}>
                        {STAGE_STATUS_LABELS[stage.status] || stage.status}
                      </span>
                    </div>

                    <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-gray-600 dark:text-gray-400">
                      {stage.target_date && (
                        <span className="flex items-center gap-1">
                          <Calendar size={12} /> Target: {formatTanggal(stage.target_date)}
                        </span>
                      )}
                      {stage.completed_at && (
                        <span className="text-emerald-700 dark:text-emerald-400 font-medium">
                          Selesai: {formatTanggal(stage.completed_at)}
                        </span>
                      )}
                      {Array.isArray(stage.tooth_numbers) && stage.tooth_numbers.length > 0 && (
                        <span>Gigi: {stage.tooth_numbers.join(', ')}</span>
                      )}
                      {Number(stage.estimated_cost_idr) > 0 && (
                        <span>Estimasi: {formatRupiah(stage.estimated_cost_idr)}</span>
                      )}
                    </div>

                    {stage.notes && (
                      <p className="text-xs text-gray-600 dark:text-gray-300 italic">{stage.notes}</p>
                    )}

                    <div className="pt-1">
                      <button
                        type="button"
                        onClick={() => setLabModalStage(stage)}
                        className="text-[max(0.786rem,10.5px)] font-semibold text-teal-700 dark:text-teal-300 hover:underline inline-flex items-center gap-1"
                      >
                        <FlaskConical size={12} /> Buat Order Lab untuk Tahap Ini
                      </button>
                    </div>
                  </div>
                </li>
              );
            })}
          </ol>
        )}
      </div>

      {/* Foto Progres Klinis Terkait Paket (B2) */}
      <div className="glass-panel p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h4 className="text-base font-semibold text-gray-900 dark:text-white flex items-center gap-2">
              <Camera size={18} className="text-[var(--color-accent)]" />
              Foto Progres Paket ({imagePhotos.length})
            </h4>
            <p className="text-xs text-gray-500 dark:text-gray-400">
              Foto klinis yang ditautkan ke paket perawatan ini berdasarkan tanggal pengambilan.
            </p>
          </div>
          {imagePhotos.length >= 2 && (
            <button
              type="button"
              onClick={() => setShowComparator(true)}
              className="px-3.5 py-2 rounded-xl text-xs font-semibold bg-teal-600 hover:bg-teal-700 text-white flex items-center gap-1.5 self-start sm:self-auto"
            >
              <Columns2 size={14} /> Bandingkan
            </button>
          )}
        </div>

        {loadingPhotos ? (
          <p className="text-xs text-gray-500 dark:text-gray-400">Memuat foto progres...</p>
        ) : imagePhotos.length === 0 ? (
          <div className="text-center py-6 border-2 border-dashed border-gray-200 dark:border-gray-800 rounded-xl text-xs text-gray-500 dark:text-gray-400">
            Belum ada foto klinis yang ditautkan ke paket ini.
          </div>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
            {imagePhotos.map((photo) => (
              <div
                key={photo.id}
                className="rounded-xl overflow-hidden border border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-800/60"
              >
                <div className="aspect-square bg-gray-200 dark:bg-gray-900 overflow-hidden">
                  <img
                    src={photo.file_url}
                    alt={photo.case_label || photo.description || 'Foto progres'}
                    className="w-full h-full object-cover"
                  />
                </div>
                <div className="p-2 text-[max(0.786rem,10.5px)] space-y-0.5">
                  <div className="flex items-center justify-between gap-1">
                    <span className="font-semibold text-teal-700 dark:text-teal-300">
                      {PHASE_LABEL[photo.clinical_phase] || 'Foto'}
                    </span>
                    <span className="text-gray-500 dark:text-gray-400">
                      {formatTanggal(photo.taken_at || photo.created_at)}
                    </span>
                  </div>
                  {photo.case_label && (
                    <p className="text-gray-600 dark:text-gray-300 truncate">{photo.case_label}</p>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Modal Komparator B2 */}
      {showComparator && (
        <BeforeAfterComparator
          patientId={paket.patient_id}
          media={imagePhotos}
          onClose={() => setShowComparator(false)}
        />
      )}

      {/* Modal Order Lab dari Tahap Rencana (B4-3) */}
      {labModalStage && (
        <DentalLabOrderModal
          isOpen
          patientId={paket.patient_id}
          treatmentPlanStageId={labModalStage.id}
          initialToothNumbers={Array.isArray(labModalStage.tooth_numbers) ? labModalStage.tooth_numbers : []}
          onClose={() => setLabModalStage(null)}
        />
      )}
    </div>
  );
}
