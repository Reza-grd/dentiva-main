import React, { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { FlaskConical, AlertTriangle, ArrowRight } from 'lucide-react';
import { dentalLabService, LAB_STATUS_LABELS } from '../../services/dentalLabService';

const formatTanggal = (iso) => {
  if (!iso) return '-';
  try {
    return new Date(iso).toLocaleDateString('id-ID', { day: '2-digit', month: 'short' });
  } catch {
    return iso;
  }
};

/**
 * Widget ringkas peringatan order lab (terlambat / mendekati jadwal kontrol) di Dasbor Resepsionis.
 */
export default function LabAlertsWidget() {
  const navigate = useNavigate();
  const [loading, setLoading] = useState(true);
  const [alerts, setAlerts] = useState([]);

  const loadAlerts = useCallback(async () => {
    setLoading(true);
    const res = await dentalLabService.getOrderPeringatan();
    if (res.success && Array.isArray(res.data)) {
      setAlerts(res.data);
    } else {
      setAlerts([]);
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    loadAlerts();
  }, [loadAlerts]);

  return (
    <div className="rounded-xl border border-gray-200 dark:border-gray-800 bg-white dark:bg-gray-900/70 p-5 space-y-3">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <FlaskConical size={18} className="text-[var(--color-accent)]" />
          <div>
            <h3 className="text-sm font-semibold text-gray-900 dark:text-white">
              Peringatan Order Lab
            </h3>
            <p className="text-xs text-gray-500 dark:text-gray-400">
              {alerts.length} order perlu perhatian
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => navigate('/resepsionis/lab-gigi')}
          className="text-xs font-semibold text-[var(--color-accent)] hover:underline flex items-center gap-1"
        >
          Kelola <ArrowRight size={13} />
        </button>
      </div>

      {loading ? (
        <p className="text-xs text-gray-500 dark:text-gray-400 py-2">Memuat peringatan lab...</p>
      ) : alerts.length === 0 ? (
        <p className="text-xs text-gray-500 dark:text-gray-400 py-2">
          Semua order lab berjalan sesuai jadwal kontrol.
        </p>
      ) : (
        <div className="space-y-2">
          {alerts.slice(0, 4).map((a) => (
            <div
              key={a.order_id}
              className={`p-2.5 rounded-xl border text-xs flex items-center justify-between gap-2 ${
                a.kritis
                  ? 'bg-rose-50/80 dark:bg-rose-500/10 border-rose-200 dark:border-rose-800'
                  : 'bg-amber-50/70 dark:bg-amber-500/10 border-amber-200 dark:border-amber-800'
              }`}
            >
              <div className="min-w-0">
                <div className="flex items-center gap-1.5">
                  <span className="font-mono font-bold text-gray-900 dark:text-white">
                    {a.order_number}
                  </span>
                  {a.kritis && (
                    <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded text-[max(0.714rem,10.5px)] font-bold bg-rose-600 text-white">
                      <AlertTriangle size={10} /> Kritis
                    </span>
                  )}
                </div>
                <p className="text-[max(0.786rem,10.5px)] text-gray-600 dark:text-gray-300 truncate">
                  {a.lab_name || 'Lab'} • {LAB_STATUS_LABELS[a.status] || a.status} • Siap: {formatTanggal(a.estimated_ready_date)}
                </p>
              </div>
              {a.next_visit_date && (
                <span className="text-[max(0.786rem,10.5px)] font-semibold text-gray-700 dark:text-gray-200 shrink-0">
                  Kontrol {formatTanggal(a.next_visit_date)}
                </span>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
