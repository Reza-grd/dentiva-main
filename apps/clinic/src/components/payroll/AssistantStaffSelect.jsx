import React, { useEffect, useState } from 'react';
import { UserCheck } from 'lucide-react';
import { payrollService, STAFF_CATEGORY_LABELS } from '../../services/payrollService';

/**
 * Dropdown opsional "Perawat/Asisten Pendamping" untuk alur kunjungan/EMR.
 * Membaca daftar dari RPC `daftar_asisten_pendamping()` (hanya id, full_name, staff_category — tanpa data gaji).
 * Nilai yang dipilih disimpan ke kolom `visits.asisten_staff_id`.
 */
export default function AssistantStaffSelect({
  value = '',
  onChange,
  disabled = false,
  id = 'visit-asisten-staff',
  className = '',
}) {
  const [options, setOptions] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let mounted = true;
    payrollService.daftarAsistenPendamping().then((res) => {
      if (!mounted) return;
      if (res.success) setOptions(res.data || []);
      setLoading(false);
    });
    return () => {
      mounted = false;
    };
  }, []);

  // Jika belum ada perawat/asisten aktif dan nilai kosong, tetap tampilkan dropdown opsional yang rapi
  return (
    <div className={className}>
      <label
        htmlFor={id}
        className="flex items-center gap-1.5 text-sm font-medium text-gray-700 dark:text-gray-300 mb-1"
      >
        <UserCheck size={15} className="text-[var(--color-accent)]" />
        Perawat / Asisten Pendamping (opsional)
      </label>
      <select
        id={id}
        value={value || ''}
        disabled={disabled || loading}
        onChange={(e) => onChange && onChange(e.target.value || null)}
        className="w-full rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900 px-3 py-2 text-sm text-gray-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[var(--color-accent)] disabled:opacity-60"
      >
        <option value="">
          {loading ? 'Memuat daftar asisten...' : '-- Tanpa asisten pendamping --'}
        </option>
        {options.map((opt) => (
          <option key={opt.id} value={opt.id}>
            {opt.full_name} ({STAFF_CATEGORY_LABELS[opt.staff_category] || opt.staff_category})
          </option>
        ))}
      </select>
    </div>
  );
}
