import React, { useEffect, useState } from 'react';
import { FileCheck2, AlertTriangle } from 'lucide-react';
import { consentService } from '../../services/consentService';

const fmtTanggal = (iso) => {
  if (!iso) return '-';
  try {
    return new Date(iso).toLocaleDateString('id-ID', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
    });
  } catch {
    return '-';
  }
};

/**
 * Badge ringkas status Informed Consent pasien (untuk resepsionis & dokter).
 * Memakai RPC ringkasan_consent_pasien — tanpa isi persetujuan maupun tanda tangan.
 * Membedakan secara visual keputusan Setuju (hijau) vs Menolak (merah/amber).
 */
export default function ConsentStatusBadge({ patientId }) {
  const [items, setItems] = useState(null);

  useEffect(() => {
    if (!patientId) return undefined;
    let active = true;
    consentService.getConsentSummary(patientId).then((res) => {
      if (!active) return;
      setItems(res.success ? res.data || [] : []);
    });
    return () => { active = false; };
  }, [patientId]);

  if (items === null) return null;

  if (items.length === 0) {
    return (
      <span className="inline-flex items-center gap-1.5 px-3 py-1 text-xs font-semibold rounded-lg bg-gray-100 text-gray-600 dark:bg-gray-800 dark:text-gray-300 border border-gray-200 dark:border-gray-700">
        <FileCheck2 size={13} />
        Consent: belum ada
      </span>
    );
  }

  const latest = items[0];
  const tolakCount = items.filter((item) => item?.keputusan === 'tolak').length;
  const latestIsTolak = latest?.keputusan === 'tolak';

  if (latestIsTolak) {
    return (
      <span
        data-keputusan="tolak"
        className="inline-flex items-center gap-1.5 px-3 py-1 text-xs font-semibold rounded-lg bg-rose-50 text-rose-800 dark:bg-rose-500/10 dark:text-rose-300 border border-rose-200 dark:border-rose-800"
      >
        <AlertTriangle size={13} />
        Penolakan · Consent: {items.length} ditandatangani ({tolakCount} Menolak) · terakhir {fmtTanggal(latest?.signed_at)}
      </span>
    );
  }

  return (
    <span
      data-keputusan="setuju"
      className="inline-flex items-center gap-1.5 px-3 py-1 text-xs font-semibold rounded-lg bg-emerald-50 text-emerald-800 dark:bg-emerald-500/10 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800"
    >
      <FileCheck2 size={13} />
      <span>
        Setuju · Consent: {items.length} ditandatangani · terakhir {fmtTanggal(latest?.signed_at)}
      </span>
      {tolakCount > 0 && (
        <span className="ml-1 px-1.5 py-0.5 text-[10px] rounded bg-amber-100 text-amber-800 dark:bg-amber-900/50 dark:text-amber-200 border border-amber-200 dark:border-amber-700">
          {tolakCount} Menolak
        </span>
      )}
    </span>
  );
}
