import React, { useState } from 'react';
import { FileText, ShieldCheck, CheckCircle2, AlertTriangle } from 'lucide-react';
import { consentService } from '../../services/consentService';
import { generateConsentPdf } from '../../utils/consentPdfGenerator';
import { useToast } from '../common/ToastNotification';
import { catatAksesRekamMedis } from '../../lib/catatAksesRekamMedis';

/**
 * Daftar chip Informed Consent pada kunjungan + tombol "Periksa keaslian" untuk v2.
 * Consent v2 bersifat final sehingga tidak memiliki tombol hapus.
 */
export default function ConsentListItems({ consents = [], clinicSettings, patientId }) {
  const toast = useToast();
  const [verifyingId, setVerifyingId] = useState(null);
  const [verifyMap, setVerifyMap] = useState({});

  if (!consents.length) return null;

  const handleVerify = async (consent) => {
    setVerifyingId(consent.id);
    const res = await consentService.verifyConsent(consent.id);
    setVerifyingId(null);
    if (!res.success) {
      toast.error(res.error || 'Gagal memeriksa keaslian consent.');
      return;
    }
    setVerifyMap((prev) => ({ ...prev, [consent.id]: res.data }));
    if (res.data?.utuh === true) {
      toast.success(`Consent v${consent.versi || 2} terverifikasi utuh (hash SHA-256 cocok).`);
    } else if (res.data?.utuh === false) {
      toast.error('Peringatan: hash integritas consent tidak cocok!');
    } else {
      toast.info('Consent versi lama (v1) tidak memiliki hash SHA-256.');
    }
  };

  return (
    <div className="mb-4 bg-gray-50 dark:bg-gray-800 p-3 rounded-xl border border-gray-100 dark:border-gray-700">
      <span className="text-xs font-semibold text-gray-500 dark:text-gray-400 block mb-2">
        Informed Consents
      </span>
      <div className="flex flex-wrap gap-2">
        {consents.map((c) => {
          const isV2Plus = Number(c.versi) >= 2;
          const isTolak = c.keputusan === 'tolak';
          const vRes = verifyMap[c.id];
          return (
            <div
              key={c.id}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs rounded-lg border ${
                isTolak
                  ? 'bg-rose-50/60 dark:bg-rose-950/20 border-rose-200 dark:border-rose-800'
                  : 'bg-white dark:bg-gray-900 border-gray-200 dark:border-gray-600'
              }`}
            >
              <button
                type="button"
                onClick={() => {
                  catatAksesRekamMedis(patientId || c.patient_id, 'cetak');
                  generateConsentPdf(c, {
                    name: clinicSettings?.clinic_name || 'Klinik Gigi',
                    address: clinicSettings?.clinic_address || '',
                    city: clinicSettings?.clinic_phone ? `Telp. ${clinicSettings.clinic_phone}` : '',
                  });
                }}
                className="inline-flex items-center gap-1.5 hover:text-teal-600 dark:hover:text-teal-400 font-medium text-gray-800 dark:text-gray-100"
                title="Unduh PDF Informed Consent"
              >
                <FileText size={14} className={isTolak ? 'text-rose-500' : 'text-teal-500'} />
                {c.treatment_type}
                <span
                  className={`px-1.5 py-0.5 text-[max(0.714rem,10.5px)] rounded font-semibold ${
                    isTolak
                      ? 'bg-rose-100 dark:bg-rose-900/50 text-rose-700 dark:text-rose-300'
                      : 'bg-emerald-100 dark:bg-emerald-900/40 text-emerald-700 dark:text-emerald-300'
                  }`}
                >
                  {isTolak ? 'Menolak' : 'Setuju'}
                </span>
                {isV2Plus && (
                  <span className="px-1.5 py-0.5 text-[max(0.714rem,10.5px)] rounded bg-teal-50 dark:bg-teal-900/40 text-teal-700 dark:text-teal-300 font-semibold">
                    v{c.versi}
                  </span>
                )}
              </button>

              {isV2Plus && (
                <button
                  type="button"
                  onClick={() => handleVerify(c)}
                  disabled={verifyingId === c.id}
                  className="inline-flex items-center gap-1 pl-2 ml-1 border-l border-gray-200 dark:border-gray-700 text-[max(0.786rem,10.5px)] font-medium text-blue-600 dark:text-blue-400 hover:underline disabled:opacity-50"
                >
                  {vRes?.utuh === true ? (
                    <>
                      <CheckCircle2 size={12} className="text-emerald-600" />
                      <span className="text-emerald-600 dark:text-emerald-400">Utuh</span>
                    </>
                  ) : vRes?.utuh === false ? (
                    <>
                      <AlertTriangle size={12} className="text-rose-600" />
                      <span className="text-rose-600">Tidak cocok</span>
                    </>
                  ) : (
                    <>
                      <ShieldCheck size={12} />
                      {verifyingId === c.id ? 'Memeriksa…' : 'Periksa keaslian'}
                    </>
                  )}
                </button>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
