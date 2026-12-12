import React, { useState, useEffect, useCallback } from 'react';
import Memuat from '../ui/Memuat';
import { CalendarClock, AlertTriangle, MessageCircle, RefreshCw } from 'lucide-react';
import { treatmentPlanCaseService } from '../../services/treatmentPlanCaseService';
import { patientService } from '../../services/patientService';
import { useClinicSettings } from '../../contexts/ClinicSettingsContext';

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

/**
 * Normalisasi nomor HP Indonesia ke format 62xxxx untuk tautan wa.me.
 */
export function normalisasiNomorWa(phone = '') {
  const digits = String(phone || '').replace(/\D/g, '');
  if (!digits) return '';
  if (digits.startsWith('0')) return `62${digits.slice(1)}`;
  if (digits.startsWith('62')) return digits;
  return digits;
}

/**
 * Susun tautan wa.me manual untuk pengingat cicilan (tanpa diagnosis/catatan medis).
 */
export function buatTautanPengingatWa(item, namaKlinik = 'Klinik Gigi', noWa = '', namaPasien = '') {
  const sapaan = namaPasien ? `Halo Bapak/Ibu ${namaPasien},` : 'Halo Bapak/Ibu,';
  const statusTeks = item.terlambat ? 'telah melewati jatuh tempo' : 'akan jatuh tempo';
  const pesan = [
    sapaan,
    `Kami dari ${namaKlinik} mengingatkan jadwal pembayaran ${item.label || 'cicilan'} untuk paket "${item.case_title || 'Rencana Perawatan'}" yang ${statusTeks} pada ${formatTanggal(item.due_date)}.`,
    `Sisa tagihan termin: ${formatRupiah(item.sisa_idr)}.`,
    'Silakan menghubungi resepsionis kami untuk penjadwalan kunjungan atau konfirmasi pembayaran. Terima kasih.',
  ].join('\n');

  const cleanPhone = normalisasiNomorWa(noWa);
  const encoded = encodeURIComponent(pesan);
  return cleanPhone ? `https://wa.me/${cleanPhone}?text=${encoded}` : `https://wa.me/?text=${encoded}`;
}

/**
 * Widget dasbor Resepsionis: "Cicilan jatuh tempo 7 hari".
 */
export default function DueInstallmentsWidget() {
  const { settings } = useClinicSettings();
  const [loading, setLoading] = useState(true);
  const [items, setItems] = useState([]);
  const [patientMap, setPatientMap] = useState({});

  const loadDue = useCallback(async () => {
    setLoading(true);
    const res = await treatmentPlanCaseService.getCicilanJatuhTempo();
    if (res.success && Array.isArray(res.data)) {
      setItems(res.data);

      const uniquePatientIds = [...new Set(res.data.map((i) => i.patient_id).filter(Boolean))];
      if (uniquePatientIds.length > 0) {
        const entries = await Promise.all(
          uniquePatientIds.map(async (pid) => {
            const pRes = await patientService.getPatientById(pid);
            return [pid, pRes.success ? pRes.data : null];
          })
        );
        setPatientMap(Object.fromEntries(entries));
      }
    } else {
      setItems([]);
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    loadDue();
  }, [loadDue]);

  const namaKlinik = (settings?.clinic_name || '').trim() || 'Dentiva Dental Clinic';
  const overdueCount = items.filter((i) => i.terlambat).length;

  return (
    <div className="rounded-xl border border-gray-200 dark:border-gray-800 bg-white dark:bg-gray-900/70 p-5 space-y-4">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <CalendarClock size={18} className="text-[var(--color-accent)]" />
          <div>
            <h3 className="text-sm font-semibold text-gray-900 dark:text-white">
              Cicilan Jatuh Tempo 7 Hari
            </h3>
            <p className="text-xs text-gray-500 dark:text-gray-400">
              {items.length} termin{overdueCount > 0 ? ` (${overdueCount} terlambat)` : ''}
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={loadDue}
          aria-label="Muat ulang cicilan jatuh tempo"
          className="p-1.5 rounded-lg text-gray-400 hover:text-gray-700 dark:hover:text-gray-200 hover:bg-gray-100 dark:hover:bg-gray-800"
        >
          <RefreshCw size={14} className={loading ? 'animate-spin' : ''} />
        </button>
      </div>

      {loading ? (
        <Memuat bentuk="baris"><p className="text-xs text-gray-500 dark:text-gray-400 py-4 text-center">
          Memuat daftar cicilan jatuh tempo...
        </p></Memuat>
      ) : items.length === 0 ? (
        <div className="text-center py-6 border border-dashed border-gray-200 dark:border-gray-800 rounded-xl text-xs text-gray-500 dark:text-gray-400">
          Tidak ada cicilan yang jatuh tempo dalam 7 hari ke depan.
        </div>
      ) : (
        <div className="space-y-2.5 max-h-80 overflow-y-auto pr-1">
          {items.map((item) => {
            const pat = patientMap[item.patient_id];
            const waUrl = buatTautanPengingatWa(
              item,
              namaKlinik,
              pat?.no_wa || pat?.no_hp || '',
              pat?.nama_lengkap || ''
            );

            return (
              <div
                key={item.installment_id}
                className={`p-3 rounded-xl border text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 ${
                  item.terlambat
                    ? 'bg-rose-50/80 dark:bg-rose-500/10 border-rose-200 dark:border-rose-800'
                    : 'bg-gray-50/80 dark:bg-gray-800/40 border-gray-200/80 dark:border-gray-700/70'
                }`}
              >
                <div className="space-y-0.5 min-w-0">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="font-semibold text-gray-900 dark:text-white truncate">
                      {pat?.nama_lengkap || 'Pasien'}
                    </span>
                    {item.terlambat && (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-rose-600 text-white">
                        <AlertTriangle size={10} /> Terlambat
                      </span>
                    )}
                  </div>
                  <p className="text-gray-700 dark:text-gray-300 font-medium truncate">
                    {item.case_title} — {item.label}
                  </p>
                  <p className="text-[11px] text-gray-500 dark:text-gray-400">
                    Jatuh tempo: {formatTanggal(item.due_date)} • Sisa: <strong className="text-gray-900 dark:text-white">{formatRupiah(item.sisa_idr)}</strong>
                  </p>
                </div>

                <a
                  href={waUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-semibold text-xs flex items-center justify-center gap-1.5 shrink-0 transition-colors"
                >
                  <MessageCircle size={13} /> Kirim pengingat
                </a>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
