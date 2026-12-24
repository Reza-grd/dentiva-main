import { getTodayLocal } from './dateUtils';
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

export const KESADARAN_EWS_OPTIONS = [
  { value: 0, label: '0 — Sadar baik / Alert', shortLabel: 'Sadar baik (0)' },
  { value: 1, label: '1 — Berespons terhadap suara / Voice', shortLabel: 'Respons suara (1)' },
  { value: 2, label: '2 — Hanya berespons terhadap rangsang nyeri / Pain', shortLabel: 'Respons nyeri (2)' },
  { value: 3, label: '3 — Tidak sadar / Unresponsive', shortLabel: 'Tidak sadar (3)' },
  { value: 4, label: '4 — Gelisah atau bingung', shortLabel: 'Gelisah/bingung (4)' },
  { value: 5, label: '5 — Acute Confusional States', shortLabel: 'Acute Confusional States (5)' },
];

export const JENIS_DIAGNOSA_OPTIONS = [
  { value: 'awal', label: 'Awal' },
  { value: 'primer', label: 'Primer' },
  { value: 'sekunder', label: 'Sekunder' },
];

const ICD10_CODE_REGEX = /^[A-Z][0-9]{2}(\.[0-9A-Z]{1,4})?$/;
const TIME_HHMM_REGEX = /^([01]\d|2[0-3]):([0-5]\d)$/;

export const DEFAULT_TANDA_VITAL = {
  sistol: '',
  diastol: '',
  nadi: '',
  pernapasan: '',
  suhu: '',
  kesadaran: '',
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
    : (legacyGc ? { sistol: '', diastol: '', nadi: '', pernapasan: '', suhu: '' } : undefined);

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
    const rawKesadaran = ambilJikaAda(legacyGc.kesadaran);
    if (rawKesadaran !== '') {
      migratedTv.kesadaran = rawKesadaran;
    }
    tandaVitalForm = { ...(tandaVitalForm || { sistol: '', diastol: '', nadi: '', pernapasan: '', suhu: '' }) };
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
 * - kesadaran 0–5 (integer EWS, opsional)
 */
export function validasiTandaVital(form = {}) {
  const errors = {};
  const rawSistol = ambilJikaAda(form?.sistol);
  const rawDiastol = ambilJikaAda(form?.diastol);
  const rawNadi = ambilJikaAda(form?.nadi);
  const rawPernapasan = ambilJikaAda(form?.pernapasan);
  const rawSuhu = ambilJikaAda(form?.suhu).replace(',', '.');
  const rawKesadaran = ambilJikaAda(form?.kesadaran);

  const hasValue = Boolean(
    rawSistol || rawDiastol || rawNadi || rawPernapasan || rawSuhu || rawKesadaran !== ''
  );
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

  let kesadaran = null;
  if (rawKesadaran !== '') {
    const num = Number(rawKesadaran);
    if (!Number.isFinite(num) || !Number.isInteger(num)) {
      errors.kesadaran = 'Tingkat kesadaran harus berupa bilangan bulat 0–5';
    } else if (num < 0 || num > 5) {
      errors.kesadaran = 'Tingkat kesadaran harus antara 0–5 (EWS)';
    } else {
      kesadaran = num;
    }
  }

  // Tekanan darah wajib berpasangan
  if (Boolean(rawSistol) !== Boolean(rawDiastol)) {
    errors.tekanan_darah = 'Sistol dan Diastol harus diisi berpasangan';
    if (!rawSistol) errors.sistol = 'Sistol wajib diisi bersama Diastol';
    if (!rawDiastol) errors.diastol = 'Diastol wajib diisi bersama Sistol';
  }

  if (sistol !== null && diastol !== null && sistol <= diastol) {
    errors.tekanan_darah = 'Sistol harus lebih besar dari diastol. Periksa apakah angkanya terbalik.';
    errors.sistol = errors.tekanan_darah;
    errors.diastol = errors.tekanan_darah;
  }

  const valid = Object.keys(errors).length === 0;
  return {
    valid,
    errors,
    payload: valid
      ? {
          sistol,
          diastol,
          nadi,
          pernapasan,
          suhu,
          ...(kesadaran !== null ? { kesadaran } : {}),
        }
      : null,
    hasValue: true,
  };
}

/** Apakah pengukuran tanda vital ini diambil hari ini (WIB). */
export function tandaVitalHariIni(row, hariIni = getTanggalHariIniWIB()) {
  if (!row?.diukur_pada) return false;
  const waktu = new Date(row.diukur_pada);
  if (Number.isNaN(waktu.getTime())) return false;
  return new Date(waktu.getTime() + 7 * 3600 * 1000).toISOString().slice(0, 10) === hariIni;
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
    norm(payload.suhu) !== norm(lastRow.suhu) ||
    norm(payload.kesadaran) !== norm(lastRow.kesadaran)
  );
}

/**
 * Format baris `public.tanda_vital` menjadi ringkasan satu baris:
 * "120/80 mmHg · 78 x/mnt · 18 x/mnt · 36,6 °C · Sadar baik (0) — 6 Des 2026 10.15"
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
  if (row.kesadaran !== null && row.kesadaran !== undefined && row.kesadaran !== '') {
    const num = Number(row.kesadaran);
    const opt = KESADARAN_EWS_OPTIONS.find((o) => o.value === num);
    parts.push(opt ? opt.shortLabel : `Kesadaran (${num})`);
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

/**
 * Normalisasi daftar diagnosis terstruktur (`visit_diagnosa`) untuk kunjungan.
 * Bila `rows` kosong namun kunjungan lama punya `fallbackKodeIcd10`,
 * tampilkan sebagai 1 baris `jenis: 'primer'` agar kunjungan lama tetap terbaca.
 */
export function normalisasiDaftarDiagnosa(rows, fallbackKodeIcd10 = '', fallbackDiagnosa = '') {
  if (Array.isArray(rows) && rows.length > 0) {
    return [...rows]
      .sort((a, b) => (a?.urutan ?? 0) - (b?.urutan ?? 0))
      .map((r) => ({
        ...(r.id ? { id: r.id } : {}),
        jenis: ['awal', 'primer', 'sekunder'].includes(r?.jenis) ? r.jenis : 'primer',
        kode_icd10: String(r?.kode_icd10 || '').trim().toUpperCase(),
        keterangan: String(r?.keterangan || '').trim(),
      }));
  }

  const fallbackCode = String(fallbackKodeIcd10 || '').trim().toUpperCase();
  if (fallbackCode) {
    return [
      {
        jenis: 'primer',
        kode_icd10: fallbackCode,
        keterangan: String(fallbackDiagnosa || '').trim(),
      },
    ];
  }

  return [];
}

/**
 * Validasi daftar diagnosis kunjungan (K-4):
 * - Jenis harus 'awal' | 'primer' | 'sekunder'
 * - Maksimal 1 diagnosis 'primer'
 * - Setiap baris wajib memiliki `kode_icd10` valid sesuai pola `^[A-Z][0-9]{2}(\.[0-9A-Z]{1,4})?$`
 */
export function validasiDaftarDiagnosa(list = []) {
  if (!Array.isArray(list) || list.length === 0) {
    return { valid: true, errors: [], payload: [] };
  }

  const errors = [];
  let primerCount = 0;
  const payload = [];

  list.forEach((item, idx) => {
    const jenis = String(item?.jenis || '').trim().toLowerCase();
    const kode = String(item?.kode_icd10 || '').trim().toUpperCase();
    const keterangan = String(item?.keterangan || '').trim();

    if (!['awal', 'primer', 'sekunder'].includes(jenis)) {
      errors.push(`Baris #${idx + 1}: jenis diagnosis harus Awal, Primer, atau Sekunder.`);
    }
    if (jenis === 'primer') {
      primerCount += 1;
    }
    if (!kode) {
      errors.push(`Baris #${idx + 1} masih kosong. Pilih diagnosisnya, atau hapus baris itu.`);
    } else if (!ICD10_CODE_REGEX.test(kode)) {
      errors.push(`Baris #${idx + 1}: kode ICD-10 tidak valid (contoh: K02.1).`);
    }

    payload.push({
      jenis,
      kode_icd10: kode,
      keterangan: keterangan || null,
    });
  });

  if (primerCount > 1) {
    errors.push('Diagnosis Primer maksimal 1 per kunjungan.');
  }

  const valid = errors.length === 0;
  return {
    valid,
    errors,
    payload: valid ? payload : null,
  };
}

/**
 * Validasi jam mulai dan selesai tindakan (K-6).
 * Keduanya opsional; bila keduanya diisi, `selesai >= mulai`.
 */
export function validasiWaktuTindakan(mulaiJam, selesaiJam) {
  const mulai = ambilJikaAda(mulaiJam);
  const selesai = ambilJikaAda(selesaiJam);

  if (mulai && !TIME_HHMM_REGEX.test(mulai)) {
    return { valid: false, error: 'Format jam mulai tidak valid (HH:mm)' };
  }
  if (selesai && !TIME_HHMM_REGEX.test(selesai)) {
    return { valid: false, error: 'Format jam selesai tidak valid (HH:mm)' };
  }
  if (mulai && selesai && selesai < mulai) {
    return { valid: false, error: 'Jam selesai harus sama atau setelah jam mulai' };
  }
  return { valid: true, error: null };
}

/**
 * Gabungkan `tanggal_kunjungan` (YYYY-MM-DD) dan jam (`HH:mm`) menjadi ISO timestamptz WIB (`+07:00`).
 */
export function gabungTanggalJamWIB(tanggalKunjungan, jam) {
  const tgl = ambilJikaAda(tanggalKunjungan).slice(0, 10);
  const jm = ambilJikaAda(jam).slice(0, 5);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(tgl) || !TIME_HHMM_REGEX.test(jm)) {
    return null;
  }
  return `${tgl}T${jm}:00+07:00`;
}

/**
 * Ekstrak jam `HH:mm` dalam WIB (`UTC+7`) dari string ISO timestamptz atau `HH:mm`.
 */
export function ekstrakJamWIB(isoString) {
  if (!isoString) return '';
  const str = String(isoString).trim();
  if (TIME_HHMM_REGEX.test(str)) return str;
  const d = new Date(str);
  if (Number.isNaN(d.getTime())) return '';
  const wib = new Date(d.getTime() + 7 * 60 * 60 * 1000);
  const hh = String(wib.getUTCHours()).padStart(2, '0');
  const mm = String(wib.getUTCMinutes()).padStart(2, '0');
  return `${hh}:${mm}`;
}

// ─────────────────────────────────────────────────────────────────────────────
// L15 · Sinkronisasi Keluhan Utama ⇄ S, Diagnosis ICD-10, & Jam Kunjungan WIB
// ─────────────────────────────────────────────────────────────────────────────

export const PREFIX_KELUHAN_TAMBAHAN = 'Keluhan tambahan: ';

/**
 * Ubah HTML dari RichTextEditor (ReactQuill) menjadi teks polos bersih tanpa tag ganda.
 */
export function htmlKeTeksPolos(raw) {
  if (raw === null || raw === undefined) return '';
  let teks = String(raw);
  if (!teks.trim()) return '';
  teks = teks
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(p|div|li|h[1-6]|blockquote)>/gi, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'");
  return teks
    .split('\n')
    .map((line) => line.replace(/[ \t]+$/g, ''))
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

/**
 * Gabungkan Keluhan Utama dan Keluhan Tambahan ke satu string polos untuk `visits.keluhan`.
 */
export function gabungKeluhan(chiefComplaint = '', additionalComplaint = '') {
  const utama = htmlKeTeksPolos(chiefComplaint);
  const tambahan = htmlKeTeksPolos(additionalComplaint);
  if (utama && tambahan) {
    return `${utama}\n${PREFIX_KELUHAN_TAMBAHAN}${tambahan}`;
  }
  if (utama) return utama;
  if (tambahan) return `${PREFIX_KELUHAN_TAMBAHAN}${tambahan}`;
  return '';
}

/**
 * Pisahkan teks `visits.keluhan` kembali ke `{ chief_complaint, additional_complaint }`
 * berdasarkan awalan tetap `Keluhan tambahan: `.
 */
export function pisahKeluhan(keluhanTeks = '') {
  const polos = htmlKeTeksPolos(keluhanTeks);
  if (!polos) return { chief_complaint: '', additional_complaint: '' };

  const markerRe = /(?:^|\n)Keluhan tambahan:[ \t]*/;
  const match = markerRe.exec(polos);
  if (!match) {
    return { chief_complaint: polos, additional_complaint: '' };
  }
  const chief = polos.slice(0, match.index).trim();
  const additional = polos.slice(match.index + match[0].length).trim();
  return { chief_complaint: chief, additional_complaint: additional };
}

/**
 * Kembalikan tanggal hari ini dalam zona Asia/Jakarta (WIB) berformat `YYYY-MM-DD`.
 */
export function getTanggalHariIniWIB(date = new Date()) {
  const d = date instanceof Date ? date : new Date(date);
  if (Number.isNaN(d.getTime())) return getTodayLocal();
  try {
    const parts = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Jakarta',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).formatToParts(d);
    const y = parts.find((p) => p.type === 'year')?.value;
    const m = parts.find((p) => p.type === 'month')?.value;
    const day = parts.find((p) => p.type === 'day')?.value;
    if (y && m && day) return `${y}-${m}-${day}`;
  } catch {
    // Fallback offset UTC+7
  }
  const wib = new Date(d.getTime() + 7 * 60 * 60 * 1000);
  return wib.toISOString().slice(0, 10);
}

/**
 * Temukan "kunjungan aktif" (K-3):
 * 1) Kunjungan `_isNew` terakhir.
 * 2) Bila tidak ada, kunjungan tersimpan hari ini (WIB) yang `status !== 'completed'` dan `!is_locked`.
 * 3) Selain itu `null` (agar catatan kunjungan lama tidak tertimpa).
 */
export function cariKunjunganAktif(visits = [], hariIniWib = getTanggalHariIniWIB()) {
  if (!Array.isArray(visits) || visits.length === 0) return null;
  for (let i = visits.length - 1; i >= 0; i -= 1) {
    if (visits[i]?._isNew) return visits[i];
  }
  const todayOpen = visits.filter(
    (v) =>
      v &&
      !v._isNew &&
      !v.is_locked &&
      v.status !== 'completed' &&
      v.status !== 'cancelled' &&
      String(v.tanggal_kunjungan || '').slice(0, 10) === hariIniWib
  );
  if (todayOpen.length === 0) return null;
  return todayOpen[0];
}

/**
 * Uji sandbox SATUSEHAT 22 Des 2026: kolom teks "Terapi/Tindakan (P)" wajib,
 * tetapi `visit_treatments` (kasir & Procedure SATUSEHAT) hanya terisi dari
 * pemilih "Perawatan (Tindakan)". Kembalikan `true` bila ada kunjungan yang
 * akan disimpan/diselesaikan (lihat pilihKunjunganDisimpan) dengan P terisi sementara daftar tindakan kosong.
 */
export function perluPeringatanTindakan(visits = [], treatmentList = []) {
  if (Array.isArray(treatmentList) && treatmentList.length > 0) return false;
  if (!Array.isArray(visits)) return false;
  return visits.some((v) => {
    if (!v) return false;
    const akanDisimpan = Boolean(v._isNew || (v.status !== 'completed' && !v.is_locked));
    return akanDisimpan && htmlKeTeksPolos(v.terapi || '').length > 0;
  });
}

/**
 * Format daftar diagnosis ICD-10 kunjungan ke ringkasan Diagnosa (A),
 * mis. "K02.1 Karies dentin; K04.0 Pulpitis".
 */
export function formatDiagnosaDariDaftar(daftarDiagnosa = []) {
  if (!Array.isArray(daftarDiagnosa) || daftarDiagnosa.length === 0) return '';
  return daftarDiagnosa
    .map((d) => {
      const kode = String(d?.kode_icd10 || '').trim().toUpperCase();
      const ket = String(d?.keterangan || '').trim();
      if (kode && ket) return `${kode} ${ket}`;
      return kode || ket;
    })
    .filter(Boolean)
    .join('; ');
}

/**
 * Konversi `clinicalData.diagnosis_list` ([{ code, name }]) menjadi `daftar_diagnosa` kunjungan:
 * elemen pertama = 'primer', sisanya = 'sekunder'.
 */
export function diagnosisListKeDaftarDiagnosa(diagnosisList = []) {
  if (!Array.isArray(diagnosisList) || diagnosisList.length === 0) return [];
  const seen = new Set();
  const result = [];
  for (const d of diagnosisList) {
    const kode = String(d?.code || d?.kode_icd10 || '').trim().toUpperCase();
    if (!kode || seen.has(kode)) continue;
    seen.add(kode);
    result.push({
      jenis: result.length === 0 ? 'primer' : 'sekunder',
      kode_icd10: kode,
      keterangan: String(d?.name || d?.keterangan || '').trim(),
    });
  }
  return result;
}

/**
 * Konversi `daftar_diagnosa` kunjungan kembali ke `clinicalData.diagnosis_list` ([{ code, name }]).
 */
export function daftarDiagnosaKeDiagnosisList(daftarDiagnosa = []) {
  if (!Array.isArray(daftarDiagnosa) || daftarDiagnosa.length === 0) return [];
  const seen = new Set();
  const result = [];
  for (const d of daftarDiagnosa) {
    const kode = String(d?.kode_icd10 || '').trim().toUpperCase();
    if (!kode || seen.has(kode)) continue;
    seen.add(kode);
    result.push({
      code: kode,
      name: String(d?.keterangan || '').trim() || kode,
    });
  }
  return result;
}

/**
 * Kembalikan jam saat ini dalam zona Asia/Jakarta (WIB) berformat `HH:MM`.
 */
export function getJamSekarangWIB(date = new Date()) {
  const d = date instanceof Date ? date : new Date(date);
  if (Number.isNaN(d.getTime())) return '08:00';
  try {
    const parts = new Intl.DateTimeFormat('en-GB', {
      timeZone: 'Asia/Jakarta',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    }).formatToParts(d);
    const hh = parts.find((p) => p.type === 'hour')?.value;
    const mm = parts.find((p) => p.type === 'minute')?.value;
    if (hh && mm) return `${hh === '24' ? '00' : hh}:${mm}`;
  } catch {
    // Fallback offset UTC+7
  }
  const wib = new Date(d.getTime() + 7 * 60 * 60 * 1000);
  const hh = String(wib.getUTCHours()).padStart(2, '0');
  const mm = String(wib.getUTCMinutes()).padStart(2, '0');
  return `${hh}:${mm}`;
}

const tanggalKunjungan = (v) => String(v?.tanggal_kunjungan || '').slice(0, 10);

/**
 * Kunjungan yang sedang dikerjakan (F32/F33, 24 Des 2026): kunjungan aktif, atau kunjungan tersimpan TERBARU
 * yang tanggalnya tidak melewati hari ini. Kunjungan terjadwal di masa depan & yang dibatalkan tidak pernah dipilih.
 * `hanyaTersimpan`: abaikan draf kunjungan baru (mis. untuk tautan order lab).
 */
export function cariKunjunganKerja(visits = [], { hariIni = getTanggalHariIniWIB(), hanyaTersimpan = false } = {}) {
  if (!Array.isArray(visits)) return null;
  const daftar = hanyaTersimpan ? visits.filter((v) => v && !v._isNew) : visits;
  const aktif = cariKunjunganAktif(daftar, hariIni);
  if (aktif) return aktif;
  return daftar.reduce((pilihan, v) => {
    if (!v || v._isNew || v.status === 'cancelled') return pilihan;
    const tgl = tanggalKunjungan(v);
    if (!tgl || tgl > hariIni) return pilihan;
    return !pilihan || tgl > tanggalKunjungan(pilihan) ? v : pilihan;
  }, null);
}

/** Buang baris kerangka templat yang belum dilengkapi dokter, mis. "Tekanan darah: …", supaya tidak masuk rekam medis.
 *  Hanya baris yang isinya satu label kosong; baris yang sudah berisi tulisan lain dibiarkan utuh. */
export const tanpaTitikKosong = (teks) => String(teks || '').split('\n').filter((b) => !/^[^:…]*:\s*(…|\.{3})\s*$/.test(b)).join('\n').trim();

/** Kunjungan siap simpan. Hanya kunjungan baru atau yang diubah; kunjungan lama tidak disentuh. */
export function tanpaKerangkaKosong(v) {
  if (!v || !(v._isNew || v._sidik !== sidikKunjungan(v))) return v;
  const isi = ['keluhan', 'pemeriksaan_fisik', 'terapi'].filter((k) => /…|\.{3}/.test(v[k] || ''));
  return isi.length ? { ...v, ...Object.fromEntries(isi.map((k) => [k, tanpaTitikKosong(v[k])])) } : v;
}

/** Sidik isi kunjungan yang bisa diubah dokter; dibandingkan saat menyimpan untuk tahu kunjungan mana yang diubah. */
export function sidikKunjungan(v = {}) {
  const teks = (x) => String(x || '').trim();
  return JSON.stringify([
    teks(v.keluhan), teks(v.pemeriksaan_fisik), teks(v.diagnosa), teks(v.terapi), v.asisten_staff_id || '',
    (v.daftar_diagnosa || []).map((d) => [d.jenis || '', teks(d.kode_icd10), teks(d.keterangan)]),
    // status pemberian obat tidak ikut: langsung tersimpan saat ditandai.
    (v.prescriptions || []).map((p) => [
      p.obat_id || p.master_bahan_id || '', teks(p.nama_obat), teks(p.dosis), teks(p.unit_dosis), teks(p.sediaan),
      teks(p.rute), teks(p.frekuensi), teks(p.aturan_tambahan), Number(p.qty) || 0,
    ]),
  ]);
}

/**
 * Kunjungan mana yang ikut disimpan, dan mana yang ditandai selesai (F32: dulu SEMUA kunjungan pasien
 * ditandai selesai, termasuk jadwal kontrol bulan depan).
 *  - disimpan: kunjungan baru, kunjungan aktif, dan kunjungan lama yang benar-benar diubah;
 *  - selesai: hanya yang tanggalnya sudah tiba. Yang sudah selesai lalu diubah ditandai ulang (kirim ulang SATUSEHAT).
 * @returns {{ kunjungan: object, selesaikan: boolean }[]}
 */
export function pilihKunjunganDisimpan(visits = [], hariIni = getTanggalHariIniWIB()) {
  if (!Array.isArray(visits)) return [];
  const aktif = cariKunjunganAktif(visits, hariIni);
  return visits
    .filter((v) => {
      if (!v) return false;
      if (v._isNew || v === aktif) return true;
      if (v.is_locked) return false;
      return v._sidik !== sidikKunjungan(v); // tanpa sidik (draf versi lama) dianggap diubah agar isian tidak hilang
    })
    .map((v) => ({
      kunjungan: v,
      selesaikan: v.status === 'completed' || (v.status !== 'cancelled' && tanggalKunjungan(v) <= hariIni),
    }));
}

/** Buang tindakan milik kunjungan sebelumnya (`_lama`) dari daftar tindakan & hitung ulang totalnya. */
export function buangTindakanLama(clinicalData) {
  const daftar = clinicalData?.treatment_list;
  if (!Array.isArray(daftar) || !daftar.some((t) => t?._lama)) return clinicalData;
  const sisa = daftar.filter((t) => !t._lama);
  return { ...clinicalData, treatment_list: sisa, total_treatment_cost: totalTindakan(sisa) };
}

export const totalTindakan = (daftar = []) => daftar.reduce((s, t) => s + (Number(t?.cost) || 0), 0);

/** Nomor gigi FDI: tetap 11–48, susu 51–85. Kosong dianggap sah (tindakan tanpa gigi tertentu). */
export function nomorGigiValid(nomor) {
  const t = String(nomor ?? '').trim();
  return t === '' || /^(?:[1-4][1-8]|[5-8][1-5])$/.test(t);
}


/**
 * Tanda vital di luar rentang normal orang dewasa (F44). Di bawah 13 tahun hanya suhu yang dinilai,
 * karena rentang tekanan darah, nadi, dan napas anak berbeda menurut umur.
 */
export function tandaVitalTidakNormal(form = {}, umur = null) {
  const angka = (v) => { const n = Number(String(v ?? '').replace(',', '.')); return String(v ?? '').trim() !== '' && Number.isFinite(n) ? n : null; };
  const hasil = {};
  const suhu = angka(form.suhu);
  if (suhu !== null && suhu >= 30 && suhu <= 45) {
    if (suhu >= 37.6) hasil.suhu = 'Di atas normal (36–37,5 °C)';
    else if (suhu < 36) hasil.suhu = 'Di bawah normal (36–37,5 °C)';
  }
  if (umur !== null && umur !== undefined && umur !== '' && Number(umur) < 13) return hasil;
  const s = angka(form.sistol); const d = angka(form.diastol);
  if (s !== null && d !== null && s > d) {
    if (s >= 180 || d >= 110) hasil.tekanan_darah = 'Sangat tinggi (180/110 atau lebih). Pertimbangkan menunda tindakan.';
    else if (s >= 140 || d >= 90) hasil.tekanan_darah = 'Tinggi (140/90 atau lebih)';
    else if (s < 90 || d < 60) hasil.tekanan_darah = 'Rendah (di bawah 90/60)';
  }
  const nadi = angka(form.nadi);
  if (nadi !== null && nadi >= 20 && nadi <= 250) {
    if (nadi > 100) hasil.nadi = 'Di atas normal (60–100)';
    else if (nadi < 60) hasil.nadi = 'Di bawah normal (60–100)';
  }
  const napas = angka(form.pernapasan);
  if (napas !== null && napas >= 4 && napas <= 80) {
    if (napas > 20) hasil.pernapasan = 'Di atas normal (12–20)';
    else if (napas < 12) hasil.pernapasan = 'Di bawah normal (12–20)';
  }
  return hasil;
}

/** Buang tanda merah pada isian yang sudah dibetulkan (F44). Mengembalikan objek yang sama bila tidak ada yang berubah. */
export function sisaGalatRekamMedis(galat, { clinicalData = {}, tandaVitalForm = {}, visits = [] } = {}) {
  if (!galat || Object.keys(galat).length === 0) return galat;
  const sisa = { ...galat };
  if (sisa.chief_complaint && htmlKeTeksPolos(clinicalData.chief_complaint)) delete sisa.chief_complaint;
  if (sisa.tandaVital) {
    const cek = validasiTandaVital(tandaVitalForm);
    if (cek.valid) delete sisa.tandaVital; else sisa.tandaVital = cek.errors;
  }
  const tindakan = clinicalData.treatment_list || [];
  const saring = (peta, masihSalah) => Object.fromEntries(Object.entries(peta).filter(([i]) => tindakan[i] && masihSalah(tindakan[i])));
  if (sisa.treatmentTeeth) sisa.treatmentTeeth = saring(sisa.treatmentTeeth, (t) => !nomorGigiValid(t.tooth_number));
  if (sisa.treatmentTimes) sisa.treatmentTimes = saring(sisa.treatmentTimes, (t) => !validasiWaktuTindakan(t.mulai_jam, t.selesai_jam).valid);
  if (sisa.visits) {
    sisa.visits = Object.fromEntries(Object.entries(sisa.visits).map(([id, e]) => {
      const v = visits.find((x) => String(x.id) === String(id));
      if (!v) return [id, {}];
      const isi = { ...e };
      ['keluhan', 'diagnosa', 'terapi'].forEach((k) => { if (isi[k] && htmlKeTeksPolos(v[k] || '')) delete isi[k]; });
      if (isi.daftar_diagnosa) {
        const cek = validasiDaftarDiagnosa(v.daftar_diagnosa || []);
        if (cek.valid && (cek.payload || []).some((d) => d.jenis === 'primer' && d.kode_icd10)) delete isi.daftar_diagnosa;
      }
      return [id, isi];
    }).filter(([, e]) => Object.keys(e).length > 0));
  }
  ['treatmentTeeth', 'treatmentTimes', 'visits'].forEach((k) => { if (sisa[k] && Object.keys(sisa[k]).length === 0) delete sisa[k]; });
  return JSON.stringify(sisa) === JSON.stringify(galat) ? galat : sisa;
}
