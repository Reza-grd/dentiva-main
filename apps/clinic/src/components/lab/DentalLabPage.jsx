import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
  FlaskConical,
  AlertTriangle,
  FileDown,
  MessageCircle,
  Edit3,
  Trash2,
  History,
  RefreshCw,
  Calendar,
  ArrowRight,
} from 'lucide-react';
import {
  dentalLabService,
  PROSTHESIS_TYPES,
  LAB_STATUS_LABELS,
  getAllowedTransitions,
  requiresStatusNote,
  isKritis,
  isTerlambat,
} from '../../services/dentalLabService';
import { unduhSuratOrderLabPdf, buatTautanWaLab } from '../../utils/labSlipPdf';
import DentalLabOrderModal from './DentalLabOrderModal';
import { useAuth } from '../../contexts/AuthContext';
import { useClinicSettings } from '../../contexts/ClinicSettingsContext';
import { useToast } from '../common/ToastNotification';
import LoadingSpinner from '../common/LoadingSpinner';
import ConfirmDialog from '../common/ConfirmDialog';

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

const FILTER_TABS = [
  { id: 'all', label: 'Semua' },
  { id: 'draft', label: 'Draf' },
  { id: 'dikirim', label: 'Dikirim' },
  { id: 'dikerjakan', label: 'Dikerjakan' },
  { id: 'try_in', label: 'Try-In' },
  { id: 'revisi', label: 'Revisi' },
  { id: 'diterima', label: 'Diterima' },
  { id: 'terpasang', label: 'Selesai' },
  { id: 'terlambat', label: 'Terlambat' },
];

const STATUS_BADGE = {
  draft: 'bg-gray-100 text-gray-700 dark:bg-gray-800 dark:text-gray-300',
  dikirim: 'bg-blue-50 text-blue-700 dark:bg-blue-500/15 dark:text-blue-300',
  dikerjakan: 'bg-sky-50 text-sky-700 dark:bg-sky-500/15 dark:text-sky-300',
  try_in: 'bg-[var(--color-accent)]/10 text-[var(--color-accent)]',
  revisi: 'bg-amber-50 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300',
  diterima: 'bg-teal-50 text-teal-700 dark:bg-teal-500/15 dark:text-teal-300',
  terpasang: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300',
  batal: 'bg-rose-50 text-rose-700 dark:bg-rose-500/15 dark:text-rose-300',
};

/**
 * Halaman Order Laboratorium Gigi (rute `/dokter/lab-gigi` & `/resepsionis/lab-gigi`).
 */
export default function DentalLabPage() {
  const { userProfile } = useAuth();
  const { settings } = useClinicSettings();
  const toast = useToast();
  const role = userProfile?.role;

  const [loading, setLoading] = useState(true);
  const [orders, setOrders] = useState([]);
  const [alertsMap, setAlertsMap] = useState({});
  const [activeFilter, setActiveFilter] = useState('all');
  const [editingOrder, setEditingOrder] = useState(null);
  const [statusDialog, setStatusDialog] = useState(null); // { order, targetStatus }
  const [statusNote, setStatusNote] = useState('');
  const [updatingStatus, setUpdatingStatus] = useState(false);
  const [expandedLogId, setExpandedLogId] = useState(null);
  const [logsByOrder, setLogsByOrder] = useState({});
  const [deleteDraftTarget, setDeleteDraftTarget] = useState(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    const [ordersRes, alertsRes] = await Promise.all([
      dentalLabService.getOrders(),
      dentalLabService.getOrderPeringatan(),
    ]);
    if (ordersRes.success) {
      setOrders(ordersRes.data || []);
    } else {
      toast.error('Gagal memuat daftar order lab: ' + ordersRes.error);
    }
    if (alertsRes.success && Array.isArray(alertsRes.data)) {
      const map = {};
      alertsRes.data.forEach((a) => {
        map[a.order_id] = a;
      });
      setAlertsMap(map);
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const enrichedOrders = useMemo(() => {
    return orders.map((o) => {
      const alert = alertsMap[o.id];
      const nextDate = alert?.next_visit_date || o.next_visit?.tanggal_kunjungan || null;
      const late = alert ? Boolean(alert.terlambat) : isTerlambat(o);
      const critical = alert ? Boolean(alert.kritis) : isKritis(o, nextDate);
      return { ...o, _terlambat: late, _kritis: critical, _nextDate: nextDate };
    });
  }, [orders, alertsMap]);

  const filteredOrders = useMemo(() => {
    if (activeFilter === 'all') return enrichedOrders;
    if (activeFilter === 'terlambat') return enrichedOrders.filter((o) => o._terlambat);
    return enrichedOrders.filter((o) => o.status === activeFilter);
  }, [enrichedOrders, activeFilter]);

  const overdueCount = useMemo(() => enrichedOrders.filter((o) => o._terlambat).length, [enrichedOrders]);

  const executeStatusChange = async (order, targetStatus, note = null) => {
    setUpdatingStatus(true);
    const res = await dentalLabService.ubahStatusOrder({
      orderId: order.id,
      status: targetStatus,
      catatan: note,
    });
    setUpdatingStatus(false);
    if (res.success) {
      toast.success(`Status ${order.order_number} diubah menjadi ${LAB_STATUS_LABELS[targetStatus]}`);
      setStatusDialog(null);
      setStatusNote('');
      await loadData();
    } else {
      toast.error(res.error || 'Gagal mengubah status order');
    }
  };

  const handleClickTransition = (order, targetStatus) => {
    if (requiresStatusNote(targetStatus)) {
      setStatusDialog({ order, targetStatus });
      setStatusNote('');
      return;
    }
    executeStatusChange(order, targetStatus, null);
  };

  const handleDeleteDraft = (order) => {
    setDeleteDraftTarget(order);
  };

  const confirmDeleteDraft = async () => {
    if (!deleteDraftTarget) return;
    const res = await dentalLabService.deleteOrder(deleteDraftTarget.id);
    if (res.success) {
      toast.success('Order draf dihapus');
      await loadData();
    } else {
      toast.error(res.error || 'Gagal menghapus order');
    }
  };

  const handleToggleLogs = async (orderId) => {
    if (expandedLogId === orderId) {
      setExpandedLogId(null);
      return;
    }
    setExpandedLogId(orderId);
    if (!logsByOrder[orderId]) {
      const res = await dentalLabService.getOrderLogs(orderId);
      if (res.success) {
        setLogsByOrder((prev) => ({ ...prev, [orderId]: res.data || [] }));
      }
    }
  };

  const labelProtesa = (val) => PROSTHESIS_TYPES.find((p) => p.value === val)?.label || val;

  return (
    <div className="max-w-6xl mx-auto space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-[1.571rem] md:text-[1.857rem] font-medium leading-tight text-text-primary flex items-center gap-2">
            <FlaskConical className="text-[var(--color-accent)]" size={24} />
            Order Laboratorium Gigi
          </h1>
          <p className="text-sm text-gray-500 dark:text-gray-400 mt-0.5">
            Pantau status pekerjaan lab (crown, veneer, denture, aligner), surat order PDF, dan sinkron jadwal kontrol.
          </p>
        </div>
        <button
          type="button"
          onClick={loadData}
          className="px-3.5 py-2 rounded-xl text-xs font-semibold bg-gray-100 hover:bg-gray-200 dark:bg-gray-800 dark:hover:bg-gray-700 text-gray-700 dark:text-gray-200 flex items-center gap-1.5 self-start sm:self-auto"
        >
          <RefreshCw size={14} className={loading ? 'animate-spin' : ''} /> Muat Ulang
        </button>
      </div>

      {/* Filter Tabs */}
      <div className="flex flex-wrap gap-1.5">
        {FILTER_TABS.map((tab) => {
          const active = activeFilter === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveFilter(tab.id)}
              className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition-colors flex items-center gap-1.5 ${
                active
                  ? tab.id === 'terlambat'
                    ? 'bg-rose-600 text-white'
                    : 'bg-[var(--color-accent)] text-white'
                  : 'bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 text-gray-700 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-800'
              }`}
            >
              {tab.label}
              {tab.id === 'terlambat' && overdueCount > 0 && (
                <span className="px-1.5 py-0.2 rounded-full bg-white/20 text-[max(0.714rem,10.5px)] font-bold">
                  {overdueCount}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* Daftar Order */}
      {loading ? (
        <div className="glass-panel p-10 flex justify-center">
          <LoadingSpinner />
        </div>
      ) : filteredOrders.length === 0 ? (
        <div className="glass-panel p-10 text-center space-y-2">
          <FlaskConical className="mx-auto text-gray-300 dark:text-gray-600" size={40} />
          <h3 className="text-sm font-semibold text-gray-800 dark:text-gray-200">
            Tidak ada order lab pada filter ini
          </h3>
          <p className="text-xs text-gray-500 dark:text-gray-400">
            Dokter dapat membuat order lab baru dari halaman Detail Pasien, Rekam Medis, atau Linimasa Rencana Perawatan.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {filteredOrders.map((order) => {
            const transitions = getAllowedTransitions(order.status, role);
            const waUrl = buatTautanWaLab(order, settings);
            const logs = logsByOrder[order.id] || [];

            return (
              <div
                key={order.id}
                className={`glass-panel p-5 space-y-4 border ${
                  order._kritis
                    ? 'border-rose-300 dark:border-rose-700'
                    : 'border-gray-200 dark:border-gray-800'
                }`}
              >
                <div className="flex flex-col md:flex-row md:items-start justify-between gap-3">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-sm font-bold text-gray-900 dark:text-white">
                        {order.order_number}
                      </span>
                      <span
                        className={`px-2.5 py-0.5 rounded-full text-[max(0.786rem,10.5px)] font-semibold ${
                          STATUS_BADGE[order.status] || STATUS_BADGE.draft
                        }`}
                      >
                        {LAB_STATUS_LABELS[order.status] || order.status}
                      </span>
                      {order._kritis && (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[max(0.714rem,10.5px)] font-bold bg-rose-600 text-white">
                          <AlertTriangle size={11} /> Kritis
                        </span>
                      )}
                      {order._terlambat && (
                        <span className="px-2 py-0.5 rounded-full text-[max(0.714rem,10.5px)] font-bold bg-amber-500 text-white">
                          Terlambat
                        </span>
                      )}
                    </div>

                    <p className="text-sm font-semibold text-gray-800 dark:text-gray-200">
                      {labelProtesa(order.prosthesis_type)}
                      {order.tooth_numbers?.length > 0 ? ` — Gigi ${order.tooth_numbers.join(', ')}` : ''}
                    </p>
                    <p className="text-xs text-gray-500 dark:text-gray-400">
                      Lab: <strong className="text-gray-800 dark:text-gray-200">{order.lab?.name || 'Belum dipilih'}</strong>
                      {' • '}Material: {order.material || '-'}
                      {' • '}Shade: {order.shade_guide || '-'}
                    </p>
                  </div>

                  {/* Aksi Dokumen & Edit */}
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => unduhSuratOrderLabPdf(order, settings)}
                      className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-gray-100 hover:bg-gray-200 dark:bg-gray-800 dark:hover:bg-gray-700 text-gray-800 dark:text-gray-200 flex items-center gap-1.5"
                    >
                      <FileDown size={14} /> PDF Lab Slip
                    </button>

                    {waUrl ? (
                      <a
                        href={waUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-emerald-600 hover:bg-emerald-700 text-white flex items-center gap-1.5"
                      >
                        <MessageCircle size={14} /> Kirim via WhatsApp
                      </a>
                    ) : (
                      <button
                        type="button"
                        disabled
                        title="Nomor telepon/WhatsApp lab belum diisi di Master Lab"
                        className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-gray-100 dark:bg-gray-800 text-gray-400 cursor-not-allowed flex items-center gap-1.5"
                      >
                        <MessageCircle size={14} /> WA (No. Lab Kosong)
                      </button>
                    )}

                    {!['terpasang', 'batal'].includes(order.status) && (
                      <button
                        type="button"
                        onClick={() => setEditingOrder(order)}
                        className="px-2.5 py-1.5 rounded-lg text-xs font-semibold border border-gray-200 dark:border-gray-700 text-gray-700 dark:text-gray-200 hover:bg-gray-50 dark:hover:bg-gray-800 flex items-center gap-1"
                      >
                        <Edit3 size={13} /> Edit
                      </button>
                    )}

                    {role === 'dokter' && order.status === 'draft' && (
                      <button
                        type="button"
                        onClick={() => handleDeleteDraft(order)}
                        aria-label={`Hapus ${order.order_number}`}
                        className="p-1.5 rounded-lg text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-500/10"
                      >
                        <Trash2 size={14} />
                      </button>
                    )}
                  </div>
                </div>

                {/* Metadata Jadwal & Biaya */}
                <div className="grid grid-cols-1 sm:grid-cols-4 gap-2 text-xs pt-2 border-t border-gray-100 dark:border-gray-800">
                  <div>
                    <span className="text-gray-500 dark:text-gray-400 block">Pasien (No. RM)</span>
                    <span className="font-semibold text-gray-900 dark:text-white">
                      {order.patient?.no_rm || '-'}
                    </span>
                  </div>
                  <div>
                    <span className="text-gray-500 dark:text-gray-400 block">Perkiraan Siap</span>
                    <span className="font-semibold text-gray-900 dark:text-white">
                      {formatTanggal(order.estimated_ready_date)}
                    </span>
                  </div>
                  <div>
                    <span className="text-gray-500 dark:text-gray-400 block">Jadwal Kontrol</span>
                    <span className="font-semibold text-gray-900 dark:text-white flex items-center gap-1">
                      <Calendar size={12} /> {formatTanggal(order._nextDate)}
                    </span>
                  </div>
                  <div>
                    <span className="text-gray-500 dark:text-gray-400 block">Biaya Lab</span>
                    <span className="font-semibold text-gray-900 dark:text-white">
                      {formatRupiah(order.lab_cost_idr)}
                    </span>
                  </div>
                </div>

                {/* Tombol Transisi Status & Riwayat */}
                <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-gray-100 dark:border-gray-800">
                  <div className="flex flex-wrap items-center gap-1.5">
                    {transitions.map((nextStatus) => (
                      <button
                        key={nextStatus}
                        type="button"
                        disabled={updatingStatus}
                        onClick={() => handleClickTransition(order, nextStatus)}
                        className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1 transition-colors disabled:opacity-50 ${
                          nextStatus === 'batal'
                            ? 'bg-rose-50 hover:bg-rose-100 dark:bg-rose-500/10 text-rose-700 dark:text-rose-400'
                            : nextStatus === 'revisi'
                              ? 'bg-amber-50 hover:bg-amber-100 dark:bg-amber-500/10 text-amber-800 dark:text-amber-300'
                              : 'bg-teal-600 hover:bg-teal-700 text-white'
                        }`}
                      >
                        <ArrowRight size={12} /> {LAB_STATUS_LABELS[nextStatus]}
                      </button>
                    ))}
                  </div>

                  <button
                    type="button"
                    onClick={() => handleToggleLogs(order.id)}
                    className="text-xs font-semibold text-gray-600 dark:text-gray-400 hover:text-gray-900 dark:hover:text-white flex items-center gap-1"
                  >
                    <History size={13} /> Riwayat Status
                  </button>
                </div>

                {/* Panel Log Status */}
                {expandedLogId === order.id && (
                  <div className="p-3 rounded-xl bg-gray-50 dark:bg-gray-800/50 border border-gray-200 dark:border-gray-700 space-y-1.5 text-xs">
                    {logs.length === 0 ? (
                      <p className="text-gray-500 dark:text-gray-400">Belum ada riwayat perubahan status.</p>
                    ) : (
                      logs.map((lg) => (
                        <div key={lg.id} className="flex flex-wrap items-center justify-between gap-2">
                          <div>
                            <span className="font-semibold text-gray-900 dark:text-white">
                              {lg.from_status ? `${LAB_STATUS_LABELS[lg.from_status] || lg.from_status} → ` : ''}
                              {LAB_STATUS_LABELS[lg.to_status] || lg.to_status}
                            </span>
                            {lg.notes && (
                              <span className="text-gray-600 dark:text-gray-300 ml-2">({lg.notes})</span>
                            )}
                          </div>
                          <span className="text-[max(0.786rem,10.5px)] text-gray-400">{formatTanggal(lg.created_at)}</span>
                        </div>
                      ))
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Modal Edit Order */}
      {editingOrder && (
        <DentalLabOrderModal
          isOpen
          patientId={editingOrder.patient_id}
          patientName={editingOrder.patient?.no_rm || ''}
          existingOrder={editingOrder}
          onSaved={loadData}
          onClose={() => setEditingOrder(null)}
        />
      )}

      {/* Dialog Alasan untuk Revisi / Batal */}
      {statusDialog && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (statusNote.trim().length < 5) {
                toast.error('Alasan wajib minimal 5 karakter.');
                return;
              }
              executeStatusChange(statusDialog.order, statusDialog.targetStatus, statusNote.trim());
            }}
            className="bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 rounded-2xl max-w-md w-full p-5 shadow-2xl space-y-4"
          >
            <h3 className="text-base font-semibold text-gray-900 dark:text-white">
              Konfirmasi {LAB_STATUS_LABELS[statusDialog.targetStatus]} — {statusDialog.order.order_number}
            </h3>
            <div>
              <label className="block text-xs font-semibold text-gray-700 dark:text-gray-300 mb-1">
                Catatan / Alasan (wajib minimal 5 karakter) *
              </label>
              <textarea
                rows={3}
                value={statusNote}
                onChange={(e) => setStatusNote(e.target.value)}
                placeholder="Contoh: Warna terlalu gelap, minta penyesuaian ke shade A2"
                className="glass-input w-full px-3 py-2 rounded-xl text-xs"
                required
                minLength={5}
              />
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setStatusDialog(null)}
                disabled={updatingStatus}
                className="px-3.5 py-2 rounded-xl text-xs font-semibold bg-gray-100 hover:bg-gray-200 dark:bg-gray-800 dark:hover:bg-gray-700 text-gray-700 dark:text-gray-300"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={updatingStatus || statusNote.trim().length < 5}
                className="px-4 py-2 rounded-xl text-xs font-semibold bg-amber-600 hover:bg-amber-700 text-white disabled:opacity-50"
              >
                {updatingStatus ? 'Menyimpan...' : 'Simpan Status'}
              </button>
            </div>
          </form>
        </div>
      )}

      <ConfirmDialog
        isOpen={Boolean(deleteDraftTarget)}
        onClose={() => setDeleteDraftTarget(null)}
        onConfirm={confirmDeleteDraft}
        title="Hapus Draf Order Lab?"
        message={`Hapus draf order ${deleteDraftTarget?.order_number || ''}?`}
        confirmText="Ya, Hapus"
        type="danger"
      />
    </div>
  );
}
