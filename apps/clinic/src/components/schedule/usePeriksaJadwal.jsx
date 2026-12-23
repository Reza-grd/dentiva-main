import React, { useCallback, useState } from 'react';
import ConfirmDialog from '../common/ConfirmDialog';
import { doctorScheduleService } from '../../services/doctorScheduleService';
import { cekJadwal } from '../../utils/jadwalKunjungan';
import { getTodayLocal } from '../../utils/dateUtils';

/**
 * Pemeriksaan sebelum jadwal disimpan, sama untuk semua formulir (F11): tanggal lewat & jam yang persis sama ditolak;
 * jam berdekatan, di luar jam praktik, atau sudah dibooking → petugas ditanya dulu.
 *   const { periksaJadwal, dialogJadwal } = usePeriksaJadwal(toast);
 *   if (!(await periksaJadwal({ dokterId, tanggal, jam }))) return;
 */
export default function usePeriksaJadwal(toast) {
  const [tanya, setTanya] = useState(null);

  const periksaJadwal = useCallback(async ({ dokterId, tanggal, jam, abaikan = [], bolehLampau = false }) => {
    let jadwal = []; let terisi = [];
    if (dokterId && tanggal && jam) {
      const [j, t] = await Promise.all([doctorScheduleService.getAllActiveSchedules?.(), doctorScheduleService.getJadwalTerisi?.(tanggal, tanggal)]);
      jadwal = j?.data || []; terisi = t?.data || [];
    }
    const { galat, peringatan } = cekJadwal({ dokterId, tanggal, jam, jadwal, terisi, hariIni: getTodayLocal(), abaikan: abaikan.filter(Boolean), bolehLampau });
    if (galat) { toast.error(galat, 6000); return false; }
    if (!peringatan.length) return true;
    return new Promise((selesai) => { setTanya({ peringatan, selesai }); });
  }, [toast]);

  const jawab = (ya) => { tanya?.selesai(ya); setTanya(null); };
  const dialogJadwal = (
    <ConfirmDialog
      isOpen={Boolean(tanya)}
      onClose={() => jawab(false)}
      onConfirm={() => jawab(true)}
      title="Periksa jadwal ini"
      message={<>{tanya?.peringatan.map((p) => <span key={p} className="block">{p}</span>)}<span className="mt-2 block">Tetap jadwalkan?</span></>}
      confirmText="Tetap Jadwalkan"
      cancelText="Ubah Jadwal"
      type="warning"
    />
  );
  return { periksaJadwal, dialogJadwal };
}
