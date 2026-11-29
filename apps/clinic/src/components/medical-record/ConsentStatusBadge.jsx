import React, { useEffect, useState } from 'react';
import { FileCheck2 } from 'lucide-react';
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
  return (
    <span className="inline-flex items-center gap-1.5 px-3 py-1 text-xs font-semibold rounded-lg bg-teal-50 text-teal-800 dark:bg-teal-500/10 dark:text-teal-300 border border-teal-200 dark:border-teal-800">
      <FileCheck2 size={13} />
      Consent: {items.length} ditandatangani · terakhir {fmtTanggal(latest?.signed_at)}
    </span>
  );
}
