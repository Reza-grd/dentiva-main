/**
 * Helper murni untuk Form Pemeriksaan (Ekstra Oral, Intra Oral, Tanda Vital)
 * serta migrasi draf lokal lama.
 */

export const DEFAULT_EKSTRA_ORAL = {
  wajah: '',
  wajah_keterangan: '',
  bibir: '',
  bibir_keterangan: '',
  pipi: '',
  kgb_kanan: 'tidak_teraba',
  kgb_kanan_konsistensi: '',
  kgb_kanan_sakit: '',
  kgb_kiri: 'tidak_teraba',
  kgb_kiri_konsistensi: '',
  kgb_kiri_sakit: '',
  kelenjar_lainnya: '',
  temporomandibular: '',
  ototpengunyahan: '',
  keterangan: '',
  riwayat_perawatan: 'belum_dirawat',
  riwayat_perawatan_keterangan: '',
  kebiasaan_buruk: '',
  riwayat_sosial: '',
};

export const DEFAULT_INTRA_ORAL = {
  debri: 'tidak_ada',
  debri_regio: '',
  plak: 'tidak_ada',
  plak_regio: '',
  kalkulus: 'tidak_ada',
  kalkulus_regio: '',
  perdarahan_papila: 'tidak_ada',
  perdarahan_papila_regio: '',
  risiko_karies: 'tidak_ada',
  risiko_karies_regio: '',
  kelainan_gigi_geligi: 'tidak_ada',
  kelainan_gigi_geligi_keterangan: '',
  lain_lain: 'tidak_ada',
  lain_lain_regio: '',
  ph_plak: '',
  ph_plak_tinggi: false,
  ph_saliva: '',
  ph_saliva_tinggi: false,
  gingiva: 'sehat',
  gingiva_keterangan: '',
  mukosa: 'sehat',
  mukosa_keterangan: '',
  palatum: 'sehat',
  palatum_keterangan: '',
  lidah: 'sehat',
  lidah_keterangan: '',
  dasar_mulut: 'sehat',
  dasar_mulut_keterangan: '',
  hubungan_rahang: 'ortognati',
  hubungan_rahang_lain: '',
};

export const DEFAULT_TANDA_VITAL = {
  sistol: '',
  diastol: '',
  nadi: '',
  pernapasan: '',
  suhu: '',
};

const BULAN_ID = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];

function parseTeksTekananDarah(raw) {
  if (raw === null || raw === undefined) return { sistol: '', diastol: '' };
  const match = String(raw).trim().match(/(\d+)\s*\/\s*(\d+)/);
  if (!match) return { sistol: '', diastol: '' };
  return { sistol: match[1], diastol: match[2] };
}

function ambilJikaAda(nilai) {
  if (nilai === null || nilai === undefined) return '';
  return String(nilai).trim();
}

/**
 * Memigrasikan draf lokal lama yang masih menyimpan `clinicalData.extra_oral`,
 * `clinicalData.intra_oral`, atau `clinicalData.general_condition` ke state terpisah
 * (`ekstraOralData`, `intraOralData`, `tandaVitalForm`) tanpa membuang isian dokter.
 */
export function migrasiDrafPemeriksaan(draft) {
  if (!draft || typeof draft !== 'object') return draft;

  const rawClinical = draft.clinicalData && typeof draft.clinicalData === 'object'
    ? { ...draft.clinicalData }
    : draft.clinicalData;

  const legacyEo = rawClinical && typeof rawClinical.extra_oral === 'object' ? rawClinical.extra_oral : null;
  const legacyIo = rawClinical && typeof rawClinical.intra_oral === 'object' ? rawClinical.intra_oral : null;
  const legacyGc = rawClinical && typeof rawClinical.general_condition === 'object' ? rawClinical.general_condition : null;

  if (rawClinical && typeof rawClinical === 'object') {
    delete rawClinical.extra_oral;
    delete rawClinical.intra_oral;
    delete rawClinical.general_condition;
  }

  // 1. Ekstra Oral
  let ekstraOralData = draft.ekstraOralData
    ? { ...DEFAULT_EKSTRA_ORAL, ...draft.ekstraOralData }
    : (legacyEo ? { ...DEFAULT_EKSTRA_ORAL } : undefined);

  if (legacyEo) {
    const mappedEo = {
      wajah: legacyEo.wajah,
      wajah_keterangan: legacyEo.wajah_keterangan ?? legacyEo.wajah_kelainan,
      bibir: legacyEo.bibir,
      bibir_keterangan: legacyEo.bibir_keterangan ?? legacyEo.bibir_kelainan,
      kgb_kanan: legacyEo.kgb_kanan,
      kgb_kanan_konsistensi: legacyEo.kgb_kanan_konsistensi,
      kgb_kanan_sakit: legacyEo.kgb_kanan_sakit,
      kgb_kiri: legacyEo.kgb_kiri,
      kgb_kiri_konsistensi: legacyEo.kgb_kiri_konsistensi,
      kgb_kiri_sakit: legacyEo.kgb_kiri_sakit,
      kelenjar_lainnya: legacyEo.kelenjar_lainnya,
      keterangan: legacyEo.keterangan ?? legacyEo.kelainan_lainnya,
    };
    ekstraOralData = { ...(ekstraOralData || DEFAULT_EKSTRA_ORAL) };
    for (const [k, v] of Object.entries(mappedEo)) {
      if (v !== undefined && v !== null && v !== '') {
        ekstraOralData[k] = v;
      }
    }
  }

  // 2. Intra Oral
  let intraOralData = draft.intraOralData
    ? { ...DEFAULT_INTRA_ORAL, ...draft.intraOralData }
    : (legacyIo ? { ...DEFAULT_INTRA_ORAL } : undefined);

  if (legacyIo) {
    const mappedIo = {
      debri: legacyIo.debri,
      debri_regio: legacyIo.debri_regio,
      plak: legacyIo.plak,
      plak_regio: legacyIo.plak_regio,
      kalkulus: legacyIo.kalkulus,
      kalkulus_regio: legacyIo.kalkulus_regio,
      perdarahan_papila: legacyIo.perdarahan_papila,
      perdarahan_papila_regio: legacyIo.perdarahan_papila_regio,
      risiko_karies: legacyIo.risiko_karies,
      risiko_karies_regio: legacyIo.risiko_karies_regio,
      kelainan_gigi_geligi: legacyIo.kelainan_gigi_geligi ?? legacyIo.kelainan_gigi,
      kelainan_gigi_geligi_keterangan: legacyIo.kelainan_gigi_geligi_keterangan ?? legacyIo.kelainan_gigi_regio,
      lain_lain: legacyIo.lain_lain,
      lain_lain_regio: legacyIo.lain_lain_regio,
      ph_plak: legacyIo.ph_plak,
      ph_saliva: legacyIo.ph_saliva,
      gingiva: legacyIo.gingiva,
      gingiva_keterangan: legacyIo.gingiva_keterangan ?? legacyIo.gingiva_regio,
      mukosa: legacyIo.mukosa,
      mukosa_keterangan: legacyIo.mukosa_keterangan ?? legacyIo.mukosa_regio,
      palatum: legacyIo.palatum,
      palatum_keterangan: legacyIo.palatum_keterangan ?? legacyIo.palatum_regio,
      lidah: legacyIo.lidah,
      lidah_keterangan: legacyIo.lidah_keterangan ?? legacyIo.lidah_regio,
      dasar_mulut: legacyIo.dasar_mulut,
      dasar_mulut_keterangan: legacyIo.dasar_mulut_keterangan ?? legacyIo.dasar_mulut_regio,
      hubungan_rahang: legacyIo.hubungan_rahang,
      hubungan_rahang_lain: legacyIo.hubungan_rahang_lain,
    };
    intraOralData = { ...(intraOralData || DEFAULT_INTRA_ORAL) };
    for (const [k, v] of Object.entries(mappedIo)) {
      if (v !== undefined && v !== null && v !== '') {
        intraOralData[k] = v;
      }
    }
  }

  // 3. Tanda Vital
  let tandaVitalForm = draft.tandaVitalForm
    ? { ...DEFAULT_TANDA_VITAL, ...draft.tandaVitalForm }
    : (legacyGc ? { ...DEFAULT_TANDA_VITAL } : undefined);

  if (legacyGc) {
    const bpRaw = legacyGc.tekanan_darah ?? legacyGc.blood_pressure;
    const parsedBp = parseTeksTekananDarah(bpRaw);
    const migratedTv = {
      sistol: ambilJikaAda(legacyGc.sistol) || parsedBp.sistol,
      diastol: ambilJikaAda(legacyGc.diastol) || parsedBp.diastol,
      nadi: ambilJikaAda(legacyGc.nadi ?? legacyGc.pulse),
      pernapasan: ambilJikaAda(legacyGc.pernapasan ?? legacyGc.respiration),
      suhu: ambilJikaAda(legacyGc.suhu ?? legacyGc.temperature),
    };
    tandaVitalForm = { ...(tandaVitalForm || DEFAULT_TANDA_VITAL) };
    for (const [k, v] of Object.entries(migratedTv)) {
      if (!tandaVitalForm[k] && v) {
        tandaVitalForm[k] = v;
      }
    }
  }

  return {
    ...draft,
    clinicalData: rawClinical,
    ...(ekstraOralData !== undefined ? { ekstraOralData } : {}),
    ...(intraOralData !== undefined ? { intraOralData } : {}),
    ...(tandaVitalForm !== undefined ? { tandaVitalForm } : {}),
  };
}

/**
 * Validasi input tanda vital sesuai CHECK constraint `public.tanda_vital`:
 * - sistol 40–300 (integer)
 * - diastol 20–200 (integer)
 * - TD wajib berpasangan: (sistol is null) = (diastol is null)
 * - nadi 20–250 (integer)
 * - pernapasan 4–80 (integer)
 * - suhu 30–45 (numeric(4,1))
 */
export function validasiTandaVital(form = {}) {
  const errors = {};
  const rawSistol = ambilJikaAda(form?.sistol);
  const rawDiastol = ambilJikaAda(form?.diastol);
  const rawNadi = ambilJikaAda(form?.nadi);
  const rawPernapasan = ambilJikaAda(form?.pernapasan);
  const rawSuhu = ambilJikaAda(form?.suhu).replace(',', '.');

  const hasValue = Boolean(rawSistol || rawDiastol || rawNadi || rawPernapasan || rawSuhu);
  if (!hasValue) {
    return { valid: true, errors: {}, payload: null, hasValue: false };
  }

  const parseIntRange = (raw, key, label, min, max, unit) => {
    if (!raw) return null;
    const num = Number(raw);
    if (!Number.isFinite(num) || !Number.isInteger(num)) {
      errors[key] = `${label} harus berupa bilangan bulat`;
      return null;
    }
    if (num < min || num > max) {
      errors[key] = `${label} harus antara ${min}–${max} ${unit}`;
      return null;
    }
    return num;
  };

  const sistol = parseIntRange(rawSistol, 'sistol', 'Sistol', 40, 300, 'mmHg');
  const diastol = parseIntRange(rawDiastol, 'diastol', 'Diastol', 20, 200, 'mmHg');
  const nadi = parseIntRange(rawNadi, 'nadi', 'Nadi', 20, 250, 'x/mnt');
  const pernapasan = parseIntRange(rawPernapasan, 'pernapasan', 'Pernapasan', 4, 80, 'x/mnt');

  let suhu = null;
  if (rawSuhu) {
    const num = Number(rawSuhu);
    if (!Number.isFinite(num)) {
      errors.suhu = 'Suhu harus berupa angka';
    } else if (num < 30 || num > 45) {
      errors.suhu = 'Suhu harus antara 30–45 °C';
    } else {
      suhu = Math.round(num * 10) / 10;
    }
  }

  // Tekanan darah wajib berpasangan
  if (Boolean(rawSistol) !== Boolean(rawDiastol)) {
    errors.tekanan_darah = 'Sistol dan Diastol harus diisi berpasangan';
    if (!rawSistol) errors.sistol = 'Sistol wajib diisi bersama Diastol';
    if (!rawDiastol) errors.diastol = 'Diastol wajib diisi bersama Sistol';
  }

  const valid = Object.keys(errors).length === 0;
  return {
    valid,
    errors,
    payload: valid ? { sistol, diastol, nadi, pernapasan, suhu } : null,
    hasValue: true,
  };
}

/**
 * Cek apakah payload tanda vital berbeda dari pengukuran terakhir di DB.
 */
export function apakahTandaVitalBerubah(payload, lastRow) {
  if (!payload) return false;
  if (!lastRow) return true;
  const norm = (v) => (v === null || v === undefined || v === '' ? null : Number(v));
  return (
    norm(payload.sistol) !== norm(lastRow.sistol) ||
    norm(payload.diastol) !== norm(lastRow.diastol) ||
    norm(payload.nadi) !== norm(lastRow.nadi) ||
    norm(payload.pernapasan) !== norm(lastRow.pernapasan) ||
    norm(payload.suhu) !== norm(lastRow.suhu)
  );
}

/**
 * Format baris `public.tanda_vital` menjadi ringkasan satu baris:
 * "120/80 mmHg · 78 x/mnt · 18 x/mnt · 36,6 °C — 6 Des 2026 10.15"
 */
export function formatRingkasanTandaVital(row) {
  if (!row || typeof row !== 'object') return '';
  const parts = [];
  if (row.sistol !== null && row.sistol !== undefined && row.diastol !== null && row.diastol !== undefined) {
    parts.push(`${row.sistol}/${row.diastol} mmHg`);
  }
  if (row.nadi !== null && row.nadi !== undefined) {
    parts.push(`${row.nadi} x/mnt`);
  }
  if (row.pernapasan !== null && row.pernapasan !== undefined) {
    parts.push(`${row.pernapasan} x/mnt`);
  }
  if (row.suhu !== null && row.suhu !== undefined) {
    const suhuStr = Number(row.suhu).toFixed(1).replace('.', ',');
    parts.push(`${suhuStr} °C`);
  }
  if (parts.length === 0) return '';

  let hasil = parts.join(' · ');
  if (row.diukur_pada) {
    const d = new Date(row.diukur_pada);
    if (!Number.isNaN(d.getTime())) {
      const tgl = `${d.getDate()} ${BULAN_ID[d.getMonth()]} ${d.getFullYear()}`;
      const jam = `${String(d.getHours()).padStart(2, '0')}.${String(d.getMinutes()).padStart(2, '0')}`;
      hasil += ` — ${tgl} ${jam}`;
    }
  }
  return hasil;
}
