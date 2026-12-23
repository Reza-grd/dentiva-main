// Aturan jadwal kunjungan yang dipakai SEMUA layar (F11, F12, F15). Cerminan public.menit_per_slot di database.

const keMenit = (jam) => {
  const m = /^(\d{1,2}):(\d{2})/.exec(jam || '');
  return m ? Number(m[1]) * 60 + Number(m[2]) : null;
};
const keJam = (menit) => `${String(Math.floor(menit / 60)).padStart(2, '0')}:${String(menit % 60).padStart(2, '0')}`;
export const jamPendek = (jam) => (jam ? String(jam).slice(0, 5) : '');
export const hariDari = (tanggal) => new Date(`${tanggal}T00:00:00Z`).getUTCDay();
const NAMA_HARI = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];

/** Lama satu slot: jam praktik ÷ kapasitas, dibulatkan turun ke 60/30/15/10/5 menit agar 10.00 dan 10.30 selalu ada. */
export function menitPerSlot(mulai, selesai, kapasitas) {
  const lama = (keMenit(selesai) ?? 0) - (keMenit(mulai) ?? 0);
  if (!kapasitas || kapasitas <= 0 || lama <= 0) return 30;
  return [60, 30, 15, 10, 5].find((m) => m <= Math.floor(lama / kapasitas)) ?? 5;
}

/** Awal slot (HH:MM) tempat sebuah jam berada; null bila di luar jam praktik. */
export function awalSlot(sesi, jam) {
  const t = keMenit(jam); const a = keMenit(sesi.jam_mulai); const z = keMenit(sesi.jam_selesai);
  if (t == null || a == null || z == null || t < a || t >= z) return null;
  const m = menitPerSlot(sesi.jam_mulai, sesi.jam_selesai, sesi.kapasitas_pasien_per_hari);
  return keJam(a + Math.floor((t - a) / m) * m);
}

/** Daftar slot sebuah sesi praktik beserta tanda terisi: [{ jam, terisi }]. `terisi` = baris jadwal_terisi. */
export function slotSesi(sesi, tanggal, terisi = []) {
  const a = keMenit(sesi.jam_mulai); const z = keMenit(sesi.jam_selesai);
  if (a == null || z == null) return [];
  const m = menitPerSlot(sesi.jam_mulai, sesi.jam_selesai, sesi.kapasitas_pasien_per_hari);
  const penuh = new Set((terisi || [])
    .filter((t) => t.dokter_id === sesi.dokter_id && t.tanggal === tanggal && t.jam)
    .map((t) => awalSlot(sesi, t.jam)).filter(Boolean));
  const hasil = [];
  for (let t = a; t < z; t += m) hasil.push({ jam: keJam(t), terisi: penuh.has(keJam(t)) });
  return hasil;
}

/** Baris `terisi` yang memakai jam yang sama (sama persis, atau dalam slot yang sama). */
export function cariBentrok({ dokterId, tanggal, jam, jadwal = [], terisi = [], abaikan = [] }) {
  if (!dokterId || !tanggal || !jam) return [];
  const sesi = jadwal.filter((s) => s.dokter_id === dokterId && s.hari === hariDari(tanggal) && s.is_active !== false);
  return terisi.filter((t) => {
    if (t.dokter_id !== dokterId || t.tanggal !== tanggal || !t.jam || abaikan.includes(t.ref_id)) return false;
    if (jamPendek(t.jam) === jamPendek(jam)) return true;
    return sesi.some((s) => { const x = awalSlot(s, jam); return x && x === awalSlot(s, t.jam); });
  });
}

/**
 * Periksa rencana jadwal. `galat` = harus dibetulkan; `peringatan` = boleh dilanjutkan setelah petugas yakin
 * (pasien darurat, pasien disisipkan, dokter praktik di luar jam biasa).
 */
export function cekJadwal({ dokterId, tanggal, jam, jadwal = [], terisi = [], hariIni, abaikan = [], bolehLampau = false }) {
  const peringatan = [];
  if (!tanggal) return { galat: 'Pilih tanggal kunjungan.', peringatan };
  if (!bolehLampau && hariIni && tanggal < hariIni) {
    return { galat: 'Tanggal kunjungan sudah lewat. Pilih hari ini atau sesudahnya.', peringatan };
  }
  if (!dokterId || !jam) return { galat: null, peringatan };
  const bentrok = cariBentrok({ dokterId, tanggal, jam, jadwal, terisi, abaikan });
  const persis = bentrok.find((t) => t.sumber === 'kunjungan' && jamPendek(t.jam) === jamPendek(jam));
  if (persis) return { galat: `Dokter sudah punya pasien pada pukul ${jamPendek(jam)}. Pilih jam lain.`, peringatan };
  const milikDokter = jadwal.filter((s) => s.dokter_id === dokterId && s.is_active !== false);
  if (milikDokter.length) {
    const sesi = milikDokter.filter((s) => s.hari === hariDari(tanggal));
    if (!sesi.length) peringatan.push(`Dokter tidak praktik pada hari ${NAMA_HARI[hariDari(tanggal)]}.`);
    else if (!sesi.some((s) => awalSlot(s, jam))) {
      peringatan.push(`Pukul ${jamPendek(jam)} di luar jam praktik dokter (${sesi.map((s) => `${jamPendek(s.jam_mulai)}–${jamPendek(s.jam_selesai)}`).join(', ')}).`);
    }
  }
  if (bentrok.length) {
    const b = bentrok[0];
    peringatan.push(b.sumber === 'kunjungan'
      ? `Berdekatan dengan pasien lain pukul ${jamPendek(b.jam)} pada dokter yang sama.`
      : `Pukul ${jamPendek(b.jam)} sudah dipesan lewat booking online${b.sumber === 'menunggu' ? ' (menunggu konfirmasi)' : ''}.`);
  }
  return { galat: null, peringatan };
}

/** Urutan & nomor antrean harian — sama dengan private.nomor_antrean (layar TV). Yang batal di akhir, tanpa nomor. */
export function urutkanAntrean(kunjungan = []) {
  const kunci = (v) => [v.jam_kunjungan || '99', v.created_at || '', v.id || ''].join('|');
  const urut = (a, b) => (kunci(a) < kunci(b) ? -1 : kunci(a) > kunci(b) ? 1 : 0);
  const aktif = kunjungan.filter((v) => v.status !== 'cancelled').sort(urut).map((v, i) => ({ ...v, nomorAntrean: i + 1 }));
  return [...aktif, ...kunjungan.filter((v) => v.status === 'cancelled').sort(urut).map((v) => ({ ...v, nomorAntrean: null }))];
}
