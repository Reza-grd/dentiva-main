import React from 'react';
import { FlaskConical, AlertTriangle } from 'lucide-react';
import { isKritis } from '../../services/dentalLabService';

/**
 * Hitung label & gaya badge lab untuk kunjungan kontrol (`next_visit_id`).
 * Mengembalikan null bila tidak ada order aktif.
 */
export function getLabScheduleBadgeInfo(order, visitDate = null, todayIso = null) {
  if (!order || ['terpasang', 'batal', 'draft'].includes(order.status)) {
    return null;
  }

  if (order.status === 'diterima' || order.status === 'try_in') {
    return {
      variant: 'ready',
      label: 'Lab: Diterima',
      className:
        'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-500/15 dark:text-emerald-300 dark:border-emerald-800',
    };
  }

  if (isKritis(order, visitDate, todayIso)) {
    return {
      variant: 'critical',
      label: 'Lab: Kritis',
      className:
        'bg-rose-600 text-white border-rose-700',
    };
  }

  if (['dikirim', 'dikerjakan', 'revisi'].includes(order.status)) {
    return {
      variant: 'pending',
      label: 'Lab: Belum tiba',
      className:
        'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-500/15 dark:text-rose-300 dark:border-rose-800',
    };
  }

  return null;
}

/**
 * Badge status order lab pada baris kunjungan di SchedulePage (B4-6).
 */
export default function LabScheduleBadge({ order, visitDate }) {
  const info = getLabScheduleBadgeInfo(order, visitDate);
  if (!info) return null;

  return (
    <span
      title={`${order.order_number || 'Order Lab'}${order.lab?.name ? ` • ${order.lab.name}` : ''}`}
      className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold border shrink-0 ${info.className}`}
    >
      {info.variant === 'critical' ? <AlertTriangle size={12} /> : <FlaskConical size={12} />}
      {info.label}
    </span>
  );
}
