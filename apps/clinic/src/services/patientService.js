import { supabase } from './supabase.js';
import { encryptionService } from './encryptionService.js';
import logger from '../utils/logger.js';
import { sanitizeSearchTerm } from '../utils/stringUtils.js';
import { getTodayLocal } from '../utils/dateUtils';

const K1_OPTIONAL_FIELDS = [
  'nama_ibu_kandung',
  'rt',
  'rw',
  'kode_pos',
  'negara',
  'kode_provinsi',
  'kode_kabupaten',
  'kode_kecamatan',
  'kode_desa',
  // Pilihan opsional: '' dari <select> kosong harus jadi NULL, karena kolom ini
  // dijaga CHECK constraint (mis. chk_status_pernikahan) yang menolak string kosong.
  'status_pernikahan',
  'agama',
  'pendidikan_terakhir',
  'golongan_darah',
  'pekerjaan',
  'identitas_alternatif_jenis',
  // Kolom tanggal: '' ditolak Postgres ("invalid input syntax for type date") → kosong = NULL.
  'tanggal_lahir',
  // Kolom teks tanpa tanda wajib: kosong disimpan NULL, bukan string kosong.
  'tempat_lahir',
  'nama_kk',
  'jaminan_kesehatan',
  'alamat_detail',
  'provinsi',
  'kabupaten',
  'kecamatan',
  'desa',
  'no_telepon',
  'dokter_keluarga',
  'dokter_gigi_keluarga',
  'rujukan_dari',
  'keluhan_awal',
];

// Galat database → pesan yang menyebut kolomnya (permintaan pemilik 23 Des 2026: jangan galat mentah).
const PESAN_GALAT_PASIEN = [
  [/chk_status_pernikahan/, 'Status Pernikahan tidak valid. Pilih salah satu pilihan atau kosongkan.'],
  [/patients_agama_check/, 'Agama tidak valid. Pilih salah satu pilihan atau kosongkan.'],
  [/patients_pendidikan_check/, 'Pendidikan Terakhir tidak valid. Pilih salah satu pilihan atau kosongkan.'],
  [/patients_jenis_kelamin_check/, 'Jenis Kelamin wajib dipilih: Laki-laki atau Perempuan.'],
  [/patients_bb_check/, 'Berat Badan harus di antara 1 dan 300 kg, atau kosongkan.'],
  [/patients_tb_check/, 'Tinggi Badan harus di antara 1 dan 300 cm, atau kosongkan.'],
  [/patients_identitas_alternatif_jenis_check/, 'Jenis Identitas tidak valid. Pilih NIK, NIK Ibu, Paspor, atau Lainnya.'],
  [/patients_kmk_format/, 'Format alamat tidak valid: RT dan RW 1–3 angka, Kode Pos 5 angka, Negara 2 huruf (mis. ID).'],
  [/invalid input syntax for type date/i, 'Tanggal Lahir tidak valid. Pilih tanggal dari kalender atau kosongkan.'],
  [/invalid input syntax for type (integer|numeric)/i, 'Umur, Berat Badan, dan Tinggi Badan hanya boleh berisi angka.'],
  [/value too long for type character varying\((\d+)\)/i, 'Ada isian yang terlalu panjang. Persingkat nama, tempat lahir, atau isian lain.'],
];

export function pesanGalatPasien(error) {
  const teks = String(error?.message || error || '');
  for (const [pola, pesan] of PESAN_GALAT_PASIEN) if (pola.test(teks)) return pesan;
  return teks || 'Terjadi kesalahan saat menyimpan data pasien.';
}

function normalisasiKolomK1(data) {
  if (!data || typeof data !== 'object') return data;
  const out = { ...data };
  for (const field of K1_OPTIONAL_FIELDS) {
    if (Object.prototype.hasOwnProperty.call(out, field)) {
      const val = out[field];
      if (typeof val === 'string') {
        const trimmed = val.trim();
        out[field] = trimmed === '' ? null : trimmed;
      } else if (val === undefined) {
        delete out[field];
      }
    }
  }
  return out;
}

async function decryptPatientList(list) {
  if (!list || list.length === 0) return list;
  const isArray = Array.isArray(list);
  const items = isArray ? list : [list];

  const payloads = [];
  items.forEach(p => {
    payloads.push(p.nama_lengkap || '');
    payloads.push(p.no_wa || '');
    payloads.push(p.alamat || '');
    payloads.push(p.nik || '');
    payloads.push(p.nik_ibu || '');
  });

  const decrypted = await encryptionService.decryptBatch(payloads);

  let idx = 0;
  items.forEach(p => {
    p.nama_lengkap = decrypted[idx++];
    p.no_wa = decrypted[idx++];
    p.alamat = decrypted[idx++];
    p.nik = decrypted[idx++];
    p.nik_ibu = decrypted[idx++];
  });

  return list;
}

/** Kolom ya/tidak di medical_history selain hipertensi, jantung, asma, diabetes, alergi. Dipakai saat MEMUAT dan MENYIMPAN. */
const PENYAKIT_LAIN = [
  'stroke', 'ginjal', 'hepatitis', 'tuberkulosis', 'hiv', 'thalassemia', 'hemofilia', 'osteoporosis',
  'tiroid', 'epilepsi', 'kanker', 'asam_urat', 'reumatik', 'glaukoma', 'covid19',
];

export const patientService = {
  // VIEW FIX: gunakan v_patient_summary untuk mendapat total_visits, last_visit, total_spent dengan paginasi server-side
  /** Id pasien yang cocok (nama, No. RM, WA, alamat) dari SELURUH pasien klinik; null bila server tidak bisa mencari. */
  async cariIdPasien(kata) {
    try {
      // Paling banyak 150 pasien (terbaru dulu) agar alamat permintaan berikutnya tidak terlalu panjang.
      const { data, error } = await supabase.rpc('cari_pasien_id', { p_kata: kata, p_batas: 150 });
      if (error || !Array.isArray(data)) return null;
      return data.map((x) => (typeof x === 'string' ? x : x.cari_pasien_id)).filter(Boolean);
    } catch {
      return null;
    }
  },

  async getAllPatients({ page = 1, limit = 20, searchTerm = '', gender = 'all', status = 'all', terdaftarSejak = null } = {}) {
    try {
      const offset = (page - 1) * limit;

      let query = supabase
        .from('v_patient_summary')
        .select('*', { count: 'exact' });

      // Nama, WA & alamat terenkripsi: pencarian dikerjakan server atas seluruh pasien.
      const idCocok = searchTerm?.trim().length >= 2 ? await this.cariIdPasien(searchTerm.trim()) : null;
      if (idCocok) {
        if (!idCocok.length) return { success: true, data: [], count: 0 };
        query = query.in('id', idCocok);
      } else if (searchTerm && searchTerm.trim()) {
        const term = sanitizeSearchTerm(searchTerm);
        if (term) {
          query = query.or(`nama_lengkap.ilike.%${term}%,no_rm.ilike.%${term}%,no_rm_lama.ilike.%${term}%,no_wa.ilike.%${term}%,alamat.ilike.%${term}%,alamat_detail.ilike.%${term}%`);
        }
      }

      if (gender && gender !== 'all') {
        query = query.eq('jenis_kelamin', gender);
      }

      if (status && status !== 'all') {
        query = query.eq('status', status);
      }
      if (terdaftarSejak) query = query.gte('created_at', terdaftarSejak);

      // Add ordering, offset, and limit
      query = query
        .order('created_at', { ascending: false })
        .range(offset, offset + limit - 1);

       let { data, error, count } = await query;
       if (error) throw error;
       let decryptedData = await decryptPatientList(data);

       // Workaround sementara untuk pencarian pada field terenkripsi
       // idealnya pakai blind-index/hash kolom terpisah untuk pencarian.
       if (!idCocok && data.length === 0 && searchTerm && searchTerm.trim() && !/^\d+$/.test(searchTerm.trim())) {
         const term = sanitizeSearchTerm(searchTerm).toLowerCase();
         let fallbackQuery = supabase.from('v_patient_summary').select('*').order('created_at', { ascending: false }).limit(200);
         if (gender && gender !== 'all') fallbackQuery = fallbackQuery.eq('jenis_kelamin', gender);
         if (status && status !== 'all') fallbackQuery = fallbackQuery.eq('status', status);
         
         const { data: fallbackData, error: fallbackError } = await fallbackQuery;
         if (!fallbackError && fallbackData) {
           const decryptedFallback = await decryptPatientList(fallbackData);
           const filtered = decryptedFallback.filter(p => 
             (p.nama_lengkap && p.nama_lengkap.toLowerCase().includes(term)) ||
             (p.no_wa && p.no_wa.toLowerCase().includes(term)) ||
             (p.alamat && p.alamat.toLowerCase().includes(term)) ||
             (p.alamat_detail && p.alamat_detail.toLowerCase().includes(term))
           );
           decryptedData = filtered.slice(0, limit);
           count = filtered.length;
         }
       }

       return { success: true, data: decryptedData, count };
    } catch (error) {
      console.error('Error fetching paginated patients:', error);
      return { success: false, error: error.message };
    }
  },

  // Query counts for statistics using lightweight HEAD requests
  async getPatientStats() {
    try {
      const [totalRes, maleRes, femaleRes, activeRes] = await Promise.all([
        supabase.from('patients').select('id', { count: 'exact', head: true }),
        supabase.from('patients').select('id', { count: 'exact', head: true }).eq('jenis_kelamin', 'Laki-laki'),
        supabase.from('patients').select('id', { count: 'exact', head: true }).eq('jenis_kelamin', 'Perempuan'),
        supabase.from('patients').select('id', { count: 'exact', head: true }).eq('status', 'active')
      ]);

      return {
        success: true,
        data: {
          total: totalRes.count || 0,
          male: maleRes.count || 0,
          female: femaleRes.count || 0,
          active: activeRes.count || 0
        }
      };
    } catch (error) {
      console.error('Error fetching patient statistics:', error);
      return { success: false, error: error.message };
    }
  },

  // Tetap query tabel patients langsung — butuh data lengkap
  async getPatientById(id) {
    try {
      const { data, error } = await supabase
        .from('patients').select('*').eq('id', id).single();
      if (error) throw error;
      const decryptedData = data ? (await decryptPatientList([data]))[0] : data;
      return { success: true, data: decryptedData };
    } catch (error) {
      return { success: false, error: error.message };
    }
  },

  // Tetap query tabel patients langsung — butuh semua join detail
  async getPatientWithDetails(id) {
    try {
      // Resolusi ID: periksa apakah ini visit_id alih-alih patient_id
      const { data: visitCheck } = await supabase.from('visits').select('patient_id').eq('id', id).maybeSingle();
      if (visitCheck) {
        logger.debug('ID is a visit_id, resolving to patient_id:', visitCheck.patient_id);
      } else {
        logger.debug('ID is a patient_id:', id);
      }
      const actualPatientId = visitCheck ? visitCheck.patient_id : id;

      const { data: patient, error: patientError } = await supabase
        .from('patients').select('*').eq('id', actualPatientId).single();
      if (patientError) throw patientError;

      const [
        medHistRes,
        clinicalRes,
        visitRes,
        toothRes,
        perioRes,
        extraOralRes,
        treatPlanRes,
        intraOralRes,
        odontMetaRes,
      ] = await Promise.all([
        supabase.from('medical_history').select('*').eq('patient_id', actualPatientId).maybeSingle(),
        supabase.from('clinical_data').select('*').eq('patient_id', actualPatientId).maybeSingle(),
        supabase.from('visits').select('*').eq('patient_id', actualPatientId).is('deleted_at', null).order('tanggal_kunjungan', { ascending: false }),
        supabase.from('tooth_conditions').select('*').eq('patient_id', actualPatientId),
        supabase.from('periodontal_data').select('*').eq('patient_id', actualPatientId).maybeSingle(),
        supabase.from('extra_oral_data').select('*').eq('patient_id', actualPatientId).maybeSingle(),
        supabase.from('treatment_plans').select('*').eq('patient_id', actualPatientId).order('prioritas', { ascending: true }),
        supabase.from('intra_oral_data').select('*').eq('patient_id', actualPatientId).maybeSingle(),
        supabase.from('odontogram_meta').select('*').eq('patient_id', actualPatientId).maybeSingle(),
      ]);

      // Map DB columns → frontend state keys untuk medical_history
      const mh = medHistRes.data;
      const medicalHistory = mh ? {
        hipertensi: mh.hipertensi || false,
        jantung: mh.jantung || false,
        asma: mh.asma || false,
        diabetes: mh.diabetes || false,
        alergi: mh.alergi || false,
        // Semua kolom wajib dimuat: yang tidak dimuat akan tersimpan ulang sebagai "tidak" (bug F34).
        ...Object.fromEntries(PENYAKIT_LAIN.map((k) => [k, mh[k] || false])),
        alergi_detail: mh.alergi_detail || '',
        konsumsi_obat: mh.konsumsi_obat || '',
        riwayat_lain: mh.riwayat_lain || ''
      } : null;

      // Map DB columns → frontend state keys untuk clinical_data
      const cd = clinicalRes.data;
      const clinicalData = cd ? {
        oklusi: cd.oklusi || '',
        torus_palatinus: cd.torus_palatinus || '',
        torus_mandibularis: cd.torus_mandibularis || '',
        palatum: cd.palatum || '',
        supernumery_teeth: cd.supernumery_teeth || '',
        diastema: cd.diastema || '',
        gigi_anomali: cd.gigi_anomali || '',
        lain_lain: cd.lain_lain || '',
        tanggal_pencatatan: cd.tanggal_pencatatan || getTodayLocal(),
        diagnosis_list: cd.diagnosis_list || [],
        treatment_list: cd.treatment_list || [],
        total_treatment_cost: cd.total_treatment_cost || 0,
        diagnosis_additional_notes: cd.diagnosis_additional_notes || ''
      } : null;

      // Map periodontal_data
      const pd = perioRes.data;
      const periodontalData = pd ? {
        ohiS: pd.ohi_s || '',
        calculus: pd.calculus || '',
        plakIndeks: pd.plak_indeks || '',
        bop: pd.bop || '',
        mobility: pd.mobility || '',
        furkasi: pd.furkasi || '',
        pocketDepth: pd.pocket_depth || '',
        resesiGingiva: pd.resesi_gingiva || '',
        kondisiGingiva: pd.kondisi_gingiva || '',
        kondisiMukosa: pd.kondisi_mukosa || ''
      } : null;

      // Map extra_oral_data (termasuk kolom baru v3.0 & LANJUTAN-12)
      const eo = extraOralRes.data;
      const ekstraOralData = eo ? {
        wajah: eo.wajah || '',
        wajah_keterangan: eo.wajah_keterangan || '',
        bibir: eo.bibir || '',
        pipi: eo.pipi || '',
        kelenjarGetahBening: eo.kelenjar_getah_bening || '',
        temporomandibular: eo.temporomandibular || '',
        ototpengunyahan: eo.otot_pengunyahan || '',
        keterangan: eo.keterangan || '',
        riwayat_perawatan: eo.riwayat_perawatan || 'belum_dirawat',
        riwayat_perawatan_keterangan: eo.riwayat_perawatan_keterangan || '',
        kebiasaan_buruk: eo.kebiasaan_buruk || '',
        riwayat_sosial: eo.riwayat_sosial || '',
        bibir_keterangan: eo.bibir_keterangan || '',
        kgb_kanan: eo.kgb_kanan || 'tidak_teraba',
        kgb_kanan_konsistensi: eo.kgb_kanan_konsistensi || '',
        kgb_kanan_sakit: eo.kgb_kanan_sakit || '',
        kgb_kiri: eo.kgb_kiri || 'tidak_teraba',
        kgb_kiri_konsistensi: eo.kgb_kiri_konsistensi || '',
        kgb_kiri_sakit: eo.kgb_kiri_sakit || '',
        kelenjar_lainnya: eo.kelenjar_lainnya || '',
      } : null;

      // Map intra_oral_data (tabel baru v3.0 & kolom LANJUTAN-12)
      const io = intraOralRes.data;
      const intraOralData = io ? {
        ...io,
        debri: io.debri || 'tidak_ada',
        debri_regio: io.debri_regio || '',
        plak: io.plak || 'tidak_ada',
        plak_regio: io.plak_regio || '',
        kalkulus: io.kalkulus || 'tidak_ada',
        kalkulus_regio: io.kalkulus_regio || '',
        perdarahan_papila: io.perdarahan_papila || 'tidak_ada',
        perdarahan_papila_regio: io.perdarahan_papila_regio || '',
        risiko_karies: io.risiko_karies || 'tidak_ada',
        risiko_karies_regio: io.risiko_karies_regio || '',
        kelainan_gigi_geligi: io.kelainan_gigi_geligi || 'tidak_ada',
        kelainan_gigi_geligi_keterangan: io.kelainan_gigi_geligi_keterangan || '',
        lain_lain: io.lain_lain || 'tidak_ada',
        lain_lain_regio: io.lain_lain_regio || '',
        ph_plak: io.ph_plak || '',
        ph_plak_tinggi: io.ph_plak_tinggi || false,
        ph_saliva: io.ph_saliva || '',
        ph_saliva_tinggi: io.ph_saliva_tinggi || false,
        gingiva: io.gingiva || 'sehat',
        gingiva_keterangan: io.gingiva_keterangan || '',
        mukosa: io.mukosa || 'sehat',
        mukosa_keterangan: io.mukosa_keterangan || '',
        palatum: io.palatum || 'sehat',
        palatum_keterangan: io.palatum_keterangan || '',
        lidah: io.lidah || 'sehat',
        lidah_keterangan: io.lidah_keterangan || '',
        dasar_mulut: io.dasar_mulut || 'sehat',
        dasar_mulut_keterangan: io.dasar_mulut_keterangan || '',
        hubungan_rahang: io.hubungan_rahang || 'ortognati',
        hubungan_rahang_lain: io.hubungan_rahang_lain || '',
      } : null;

      // Map odontogram_meta (tabel baru v3.0)
      const om = odontMetaRes.data;
      const odontogramMeta = om ? {
        relasi_molar_kanan: om.relasi_molar_kanan || '',
        relasi_molar_kiri: om.relasi_molar_kiri || '',
        catatan_odontogram: om.catatan_odontogram || ''
      } : null;

      // Map tooth_conditions — support layer1 & layer3 dari kolom notes (v3.0)
      const toothConditionsRaw = toothRes.data || [];
      const toothConditions = {};
      toothConditionsRaw.forEach(row => {
        const num = row.tooth_number;
        if (!toothConditions[num]) {
          toothConditions[num] = { whole: null, surfaces: {}, layer1: {}, layer3: {} };
        }
        if (row.condition_type === 'whole') {
          toothConditions[num].whole = row.condition_code === 'LAYER_ONLY' ? null : row.condition_code;
          toothConditions[num].hasRCT = row.has_rct || false;
          if (row.notes) {
            try {
              const parsed = JSON.parse(row.notes);
              toothConditions[num].layer1 = parsed.layer1 || {};
              toothConditions[num].layer3 = parsed.layer3 || {};
            } catch (_) {}
          }
        } else if (row.condition_type === 'surface') {
          toothConditions[num].surfaces[row.surface] = row.condition_code;
        }
      });

      // 1. Gather all ciphertext inputs
      const decryptPayloads = [];
      
      // Patient PII
      decryptPayloads.push(patient.nama_lengkap || '');
      decryptPayloads.push(patient.no_wa || '');
      decryptPayloads.push(patient.alamat || '');

      // Medical History PHI
      if (mh) {
        decryptPayloads.push(mh.alergi_detail || '');
        decryptPayloads.push(mh.riwayat_lain || '');
        decryptPayloads.push(mh.konsumsi_obat || '');
      }

      // Visits PHI
      const visits = visitRes.data || [];
      visits.forEach(v => {
        decryptPayloads.push(v.diagnosa || '');
        decryptPayloads.push(v.keluhan || '');
        decryptPayloads.push(v.pemeriksaan_fisik || '');
        decryptPayloads.push(v.terapi || '');
        decryptPayloads.push(v.catatan_dokter || '');
        decryptPayloads.push(v.kode_icd10 || '');
      });

      // 2. Decrypt in a single RPC call
      const decrypted = await encryptionService.decryptBatch(decryptPayloads);

      // 3. Map back values
      let decryptIdx = 0;
      patient.nama_lengkap = decrypted[decryptIdx++];
      patient.no_wa = decrypted[decryptIdx++];
      patient.alamat = decrypted[decryptIdx++];

      if (mh) {
        mh.alergi_detail = decrypted[decryptIdx++];
        mh.riwayat_lain = decrypted[decryptIdx++];
        mh.konsumsi_obat = decrypted[decryptIdx++];
        // Map back to medicalHistory state object
        if (medicalHistory) {
          medicalHistory.alergi_detail = mh.alergi_detail;
          medicalHistory.riwayat_lain = mh.riwayat_lain;
          medicalHistory.konsumsi_obat = mh.konsumsi_obat;
        }
      }

      visits.forEach(v => {
        v.diagnosa = decrypted[decryptIdx++];
        v.keluhan = decrypted[decryptIdx++];
        v.pemeriksaan_fisik = decrypted[decryptIdx++];
        v.terapi = decrypted[decryptIdx++];
        v.catatan_dokter = decrypted[decryptIdx++];
        v.kode_icd10 = decrypted[decryptIdx++] || null;
      });

      return {
        success: true,
        data: {
          patient,
          medicalHistory,
          clinicalData,
          visits,
          toothConditions,
          periodontalData,
          ekstraOralData,
          intraOralData,
          odontogramMeta,
          rencanaPerawatan: treatPlanRes.data || []
        }
      };
    } catch (error) {
      console.error('Error fetching patient details:', error);
      return { success: false, error: error.message };
    }
  },

  /** Pasien yang sudah terdaftar di antara baris ini (NIK sama, atau nama & tanggal lahir sama): [{ indeks, no_rm, nama, alasan }]. */
  async cekTerdaftar(baris) {
    try {
      const { data, error } = await supabase.rpc('cek_pasien_terdaftar', {
        p_baris: baris.map((b) => ({ nama: b.nama_lengkap || '', tanggal_lahir: b.tanggal_lahir || null, nik: b.nik || null, no_wa: b.no_wa || null })),
      });
      if (error) throw error;
      return { success: true, data: data || [] };
    } catch (error) {
      console.error('Error checking registered patients:', error);
      return { success: false, error: error.message, data: [] };
    }
  },

  /**
   * Impor banyak pasien sekaligus (hasil utils/patientImport). Dienkripsi di server
   * per potongan 50 baris; nomor RM dibuat trigger generate_no_rm. Batas kuota paket
   * (trigger max pasien) tetap berlaku.
   */
  async importPatients(rows, onProgress) {
    const FIELDS = ['nama_lengkap', 'no_wa', 'alamat', 'nik', 'nik_ibu'];
    const { data: authData } = await supabase.auth.getUser();
    let inserted = 0;
    const failures = [];
    for (let i = 0; i < rows.length; i += 50) {
      const chunk = rows.slice(i, i + 50);
      try {
        const encrypted = await encryptionService.encryptBatch(chunk.flatMap((r) => FIELDS.map((f) => r[f] || '')));
        const payload = chunk.map((r, j) => {
          const out = { ...r, registered_by: authData.user?.id };
          FIELDS.forEach((f, k) => {
            out[f] = r[f] ? encrypted[j * FIELDS.length + k] : null;
          });
          return out;
        });
        const { error } = await supabase.from('patients').insert(payload);
        if (error) throw error;
        inserted += chunk.length;
      } catch (error) {
        failures.push({ from: i + 1, to: i + chunk.length, error: error.message });
      }
      onProgress?.(Math.min(i + chunk.length, rows.length), rows.length);
    }
    return { inserted, failures };
  },

  async createPatient(patientData) {
    try {
      const { data: authData } = await supabase.auth.getUser();
      const encrypted = await encryptionService.encryptBatch([
        patientData.nama_lengkap || '',
        patientData.no_wa || '',
        patientData.alamat || '',
        patientData.nik || '',
        patientData.nik_ibu || ''
      ]);
      const encryptedData = normalisasiKolomK1({
        ...patientData,
        nama_lengkap: encrypted[0],
        no_wa: encrypted[1],
        alamat: encrypted[2],
        nik: encrypted[3],
        nik_ibu: encrypted[4]
      });
      const { data, error } = await supabase
        .from('patients')
        .insert([{ ...encryptedData, registered_by: authData.user?.id }])
        .select().single();
      if (error) throw error;
      const decryptedData = data ? (await decryptPatientList([data]))[0] : data;
      return { success: true, data: decryptedData };
    } catch (error) {
      return { success: false, error: pesanGalatPasien(error) };
    }
  },

  async updatePatient(id, patientData) {
    try {
      const encryptedData = normalisasiKolomK1({ ...patientData });
      const fieldsToEncrypt = ['nama_lengkap', 'no_wa', 'alamat', 'nik', 'nik_ibu'];
      const payloads = [];
      const indices = [];
      fieldsToEncrypt.forEach(f => {
        if (patientData[f] !== undefined && patientData[f] !== null) {
          payloads.push(patientData[f]);
          indices.push(f);
        }
      });
      if (payloads.length > 0) {
        const encrypted = await encryptionService.encryptBatch(payloads);
        indices.forEach((f, idx) => {
          encryptedData[f] = encrypted[idx];
        });
      }
      const { data, error } = await supabase
        .from('patients').update(encryptedData).eq('id', id).select().single();
      if (error) throw error;
      const decryptedData = data ? (await decryptPatientList([data]))[0] : data;
      return { success: true, data: decryptedData };
    } catch (error) {
      return { success: false, error: pesanGalatPasien(error) };
    }
  },

  // VIEW FIX: gunakan v_patient_summary — kolom filter (nama_lengkap, no_rm, no_wa) tersedia di view
  async searchPatients(searchTerm) {
    try {
      let query = supabase.from('v_patient_summary').select('*');
      const idCocok = searchTerm?.trim().length >= 2 ? await this.cariIdPasien(searchTerm.trim()) : null;
      if (idCocok) {
        if (!idCocok.length) return { success: true, data: [] };
        query = query.in('id', idCocok);
      } else if (searchTerm && searchTerm.trim()) {
        const term = sanitizeSearchTerm(searchTerm);
        if (term) {
          query = query.or(`nama_lengkap.ilike.%${term}%,no_rm.ilike.%${term}%,no_rm_lama.ilike.%${term}%,no_wa.ilike.%${term}%`);
        }
      }
      let { data, error } = await query.order('created_at', { ascending: false });
      if (error) throw error;
      let decryptedData = await decryptPatientList(data);

      // Workaround sementara untuk pencarian pada field terenkripsi
      // idealnya pakai blind-index/hash kolom terpisah untuk pencarian.
      if (!idCocok && data.length === 0 && searchTerm && searchTerm.trim() && !/^\d+$/.test(searchTerm.trim())) {
        const term = sanitizeSearchTerm(searchTerm).toLowerCase();
        const { data: fallbackData, error: fallbackError } = await supabase.from('v_patient_summary').select('*').order('created_at', { ascending: false }).limit(200);
        if (!fallbackError && fallbackData) {
          const decryptedFallback = await decryptPatientList(fallbackData);
          decryptedData = decryptedFallback.filter(p => 
            (p.nama_lengkap && p.nama_lengkap.toLowerCase().includes(term)) ||
            (p.no_wa && p.no_wa.toLowerCase().includes(term)) ||
            (p.no_rm && p.no_rm.toLowerCase().includes(term))
          );
        }
      }

      return { success: true, data: decryptedData };
    } catch (error) {
      return { success: false, error: error.message };
    }
  },

  // =====================================================
  // SAVE MEDICAL HISTORY — map frontend keys → DB columns
  // =====================================================
  async saveMedicalHistory(patientId, historyData) {
    try {
      const encrypted = await encryptionService.encryptBatch([
        historyData.alergi_detail || '',
        historyData.konsumsi_obat || '',
        historyData.riwayat_lain || ''
      ]);
      const dbData = {
        patient_id: patientId,
        hipertensi: historyData.hipertensi || false,
        jantung: historyData.jantung || false,
        asma: historyData.asma || false,
        diabetes: historyData.diabetes || false,
        alergi: historyData.alergi || false,
        ...Object.fromEntries(PENYAKIT_LAIN.map((k) => [k, historyData[k] || false])),
        alergi_detail: encrypted[0],
        konsumsi_obat: encrypted[1],
        riwayat_lain: encrypted[2]
      };
      const { data, error } = await supabase
        .from('medical_history').upsert(dbData, { onConflict: 'patient_id' }).select().single();
      if (error) throw error;

      // Decrypt returned data
      if (data) {
        const decrypted = await encryptionService.decryptBatch([data.alergi_detail, data.konsumsi_obat, data.riwayat_lain]);
        data.alergi_detail = decrypted[0];
        data.konsumsi_obat = decrypted[1];
        data.riwayat_lain = decrypted[2];
      }
      return { success: true, data };
    } catch (error) {
      console.error('Error saving medical history:', error);
      return { success: false, error: error.message };
    }
  },

  // =====================================================
  // SAVE CLINICAL DATA — map frontend keys → DB columns
  // =====================================================
  async saveClinicalData(patientId, clinicalData) {
    try {
      const dbData = {
        patient_id: patientId,
        oklusi: clinicalData.oklusi || '',
        torus_palatinus: clinicalData.torus_palatinus || '',
        torus_mandibularis: clinicalData.torus_mandibularis || '',
        palatum: clinicalData.palatum || '',
        supernumery_teeth: clinicalData.supernumery_teeth || '',
        diastema: clinicalData.diastema || '',
        gigi_anomali: clinicalData.gigi_anomali || '',
        lain_lain: clinicalData.lain_lain || '',
        tanggal_pencatatan: clinicalData.tanggal_pencatatan || getTodayLocal(),
        diagnosis_list: clinicalData.diagnosis_list || [],
        treatment_list: clinicalData.treatment_list || [],
        total_treatment_cost: clinicalData.total_treatment_cost || 0,
        diagnosis_additional_notes: clinicalData.diagnosis_additional_notes || ''
      };
      const { data, error } = await supabase
        .from('clinical_data').upsert(dbData, { onConflict: 'patient_id' }).select().single();
      if (error) throw error;
      return { success: true, data };
    } catch (error) {
      console.error('Error saving clinical data:', error);
      return { success: false, error: error.message };
    }
  },

  // =====================================================
  // SAVE PERIODONTAL DATA
  // =====================================================
  async savePeriodontalData(patientId, perioData) {
    try {
      const dbData = {
        patient_id: patientId,
        ohi_s: perioData.ohiS || '',
        calculus: perioData.calculus || '',
        plak_indeks: perioData.plakIndeks || '',
        bop: perioData.bop || '',
        mobility: perioData.mobility || '',
        furkasi: perioData.furkasi || '',
        pocket_depth: perioData.pocketDepth || '',
        resesi_gingiva: perioData.resesiGingiva || '',
        kondisi_gingiva: perioData.kondisiGingiva || '',
        kondisi_mukosa: perioData.kondisiMukosa || ''
      };
      const { data, error } = await supabase
        .from('periodontal_data').upsert(dbData, { onConflict: 'patient_id' }).select().single();
      if (error) throw error;
      return { success: true, data };
    } catch (error) {
      console.error('Error saving periodontal data:', error);
      return { success: false, error: error.message };
    }
  },

  // =====================================================
  // SAVE EXTRA ORAL DATA (update v3.0 & LANJUTAN-12)
  // =====================================================
  async saveExtraOralData(patientId, eoData) {
    try {
      const dbData = {
        patient_id: patientId,
        wajah: eoData.wajah || '',
        wajah_keterangan: eoData.wajah_keterangan || '',
        bibir: eoData.bibir || '',
        pipi: eoData.pipi || '',
        kelenjar_getah_bening: eoData.kelenjarGetahBening || '',
        temporomandibular: eoData.temporomandibular || '',
        otot_pengunyahan: eoData.ototpengunyahan || '',
        keterangan: eoData.keterangan || '',
        riwayat_perawatan: eoData.riwayat_perawatan || 'belum_dirawat',
        riwayat_perawatan_keterangan: eoData.riwayat_perawatan_keterangan || '',
        kebiasaan_buruk: eoData.kebiasaan_buruk || '',
        riwayat_sosial: eoData.riwayat_sosial || '',
        bibir_keterangan: eoData.bibir_keterangan || '',
        kgb_kanan: eoData.kgb_kanan || 'tidak_teraba',
        kgb_kanan_konsistensi: eoData.kgb_kanan_konsistensi || '',
        kgb_kanan_sakit: eoData.kgb_kanan_sakit || '',
        kgb_kiri: eoData.kgb_kiri || 'tidak_teraba',
        kgb_kiri_konsistensi: eoData.kgb_kiri_konsistensi || '',
        kgb_kiri_sakit: eoData.kgb_kiri_sakit || '',
        kelenjar_lainnya: eoData.kelenjar_lainnya || '',
      };
      const { data, error } = await supabase
        .from('extra_oral_data').upsert(dbData, { onConflict: 'patient_id' }).select().single();
      if (error) throw error;
      return { success: true, data };
    } catch (error) {
      console.error('Error saving extra oral data:', error);
      return { success: false, error: error.message };
    }
  },

  // =====================================================
  // SAVE INTRA ORAL DATA — BARU v3.0 & LANJUTAN-12
  // =====================================================
  async saveIntraOralData(patientId, ioData) {
    try {
      const dbData = {
        patient_id: patientId,
        debri: ioData.debri || 'tidak_ada',
        debri_regio: ioData.debri_regio || '',
        plak: ioData.plak || 'tidak_ada',
        plak_regio: ioData.plak_regio || '',
        kalkulus: ioData.kalkulus || 'tidak_ada',
        kalkulus_regio: ioData.kalkulus_regio || '',
        perdarahan_papila: ioData.perdarahan_papila || 'tidak_ada',
        perdarahan_papila_regio: ioData.perdarahan_papila_regio || '',
        risiko_karies: ioData.risiko_karies || 'tidak_ada',
        risiko_karies_regio: ioData.risiko_karies_regio || '',
        ph_plak: ioData.ph_plak || '',
        ph_plak_tinggi: ioData.ph_plak_tinggi || false,
        ph_saliva: ioData.ph_saliva || '',
        ph_saliva_tinggi: ioData.ph_saliva_tinggi || false,
        gingiva: ioData.gingiva || 'sehat',
        gingiva_keterangan: ioData.gingiva_keterangan || '',
        mukosa: ioData.mukosa || 'sehat',
        mukosa_keterangan: ioData.mukosa_keterangan || '',
        palatum: ioData.palatum || 'sehat',
        palatum_keterangan: ioData.palatum_keterangan || '',
        lidah: ioData.lidah || 'sehat',
        lidah_keterangan: ioData.lidah_keterangan || '',
        dasar_mulut: ioData.dasar_mulut || 'sehat',
        dasar_mulut_keterangan: ioData.dasar_mulut_keterangan || '',
        hubungan_rahang: ioData.hubungan_rahang || 'ortognati',
        hubungan_rahang_lain: ioData.hubungan_rahang_lain || '',
        kelainan_gigi_geligi: ioData.kelainan_gigi_geligi || 'tidak_ada',
        kelainan_gigi_geligi_keterangan: ioData.kelainan_gigi_geligi_keterangan || '',
        lain_lain: ioData.lain_lain || 'tidak_ada',
        lain_lain_regio: ioData.lain_lain_regio || '',
      };
      const { data, error } = await supabase
        .from('intra_oral_data')
        .upsert(dbData, { onConflict: 'patient_id' })
        .select()
        .single();
      if (error) throw error;
      return { success: true, data };
    } catch (error) {
      console.error('Error saving intra oral data:', error);
      return { success: false, error: error.message };
    }
  },

  // =====================================================
  // TANDA VITAL (public.tanda_vital — khusus dokter via RLS)
  // =====================================================
  async getTandaVitalByPatient(patientId, limit = 5) {
    try {
      const { data, error } = await supabase
        .from('tanda_vital')
        .select('id, patient_id, visit_id, sistol, diastol, nadi, pernapasan, suhu, kesadaran, diukur_pada, diukur_oleh')
        .eq('patient_id', patientId)
        .order('diukur_pada', { ascending: false })
        .limit(limit);
      if (error) {
        const msg = String(error.message || '');
        if (
          error.code === '42501' ||
          error.status === 403 ||
          /permission denied|row-level security|not authorized|rls/i.test(msg)
        ) {
          return { success: true, data: [], restricted: true };
        }
        throw error;
      }
      return { success: true, data: data || [], restricted: false };
    } catch (error) {
      const msg = String(error?.message || '');
      if (
        error?.code === '42501' ||
        error?.status === 403 ||
        /permission denied|row-level security|not authorized|rls/i.test(msg)
      ) {
        return { success: true, data: [], restricted: true };
      }
      console.error('Error fetching tanda vital:', error);
      return { success: false, error: msg, data: [] };
    }
  },

  async insertTandaVital(patientId, payload = {}) {
    try {
      // HANYA kolom yang diizinkan INSERT oleh authenticated — JANGAN kirim clinic_id atau diukur_oleh
      const dbData = {
        patient_id: patientId,
        visit_id: payload.visit_id || null,
        sistol: payload.sistol ?? null,
        diastol: payload.diastol ?? null,
        nadi: payload.nadi ?? null,
        pernapasan: payload.pernapasan ?? null,
        suhu: payload.suhu ?? null,
        kesadaran: payload.kesadaran ?? null,
        diukur_pada: payload.diukur_pada || new Date().toISOString(),
      };
      const { data, error } = await supabase
        .from('tanda_vital')
        .insert([dbData])
        .select('id, patient_id, visit_id, sistol, diastol, nadi, pernapasan, suhu, kesadaran, diukur_pada, diukur_oleh')
        .single();
      if (error) throw error;
      return { success: true, data };
    } catch (error) {
      console.error('Error inserting tanda vital:', error);
      return { success: false, error: error.message };
    }
  },

  // =====================================================
  // SAVE ODONTOGRAM META — BARU v3.0
  // =====================================================
  async saveOdontogramMeta(patientId, metaData) {
    try {
      const dbData = {
        patient_id: patientId,
        relasi_molar_kanan: metaData.relasi_molar_kanan || '',
        relasi_molar_kiri: metaData.relasi_molar_kiri || '',
        catatan_odontogram: metaData.catatan_odontogram || '',
      };
      const { data, error } = await supabase
        .from('odontogram_meta')
        .upsert(dbData, { onConflict: 'patient_id' })
        .select()
        .single();
      if (error) throw error;
      return { success: true, data };
    } catch (error) {
      console.error('Error saving odontogram meta:', error);
      return { success: false, error: error.message };
    }
  },

  // =====================================================
  // SAVE TREATMENT PLANS — use RPC for atomic replace
  // =====================================================
  async saveTreatmentPlans(patientId, plans) {
    try {
      const { data: authData } = await supabase.auth.getUser();
      const userId = authData.user?.id;

      const dbData = plans.map((p, idx) => ({
        prioritas: idx + 1,
        tindakan: p.tindakan || '',
        gigi: p.gigi || '',
        keterangan: p.keterangan || '',
        status: p.status || 'planned',
        created_by: userId
      }));

      const { error } = await supabase.rpc('replace_treatment_plans', {
        p_patient_id: patientId,
        p_plans: dbData
      });

      if (error) throw error;
      return { success: true, data: dbData };
    } catch (error) {
      console.error('Error saving treatment plans:', error);
      return { success: false, error: error.message };
    }
  },

  // =====================================================
  // SAVE TOOTH CONDITIONS (update v3.0 — support layer1 & layer3)
  // =====================================================
  async saveToothConditions(patientId, conditions) {
    try {
      const { data: authData } = await supabase.auth.getUser();
      const userId = authData.user?.id;

      const conditionsArray = Object.entries(conditions).flatMap(([toothNumber, condition]) => {
        const records = [];

        const hasWhole = !!condition.whole;
        const hasLayers = Object.keys(condition.layer1 || {}).length > 0 ||
                          Object.keys(condition.layer3 || {}).length > 0;

        if (hasWhole || hasLayers) {
          const notesPayload = {};
          if (Object.keys(condition.layer1 || {}).length > 0) notesPayload.layer1 = condition.layer1;
          if (Object.keys(condition.layer3 || {}).length > 0) notesPayload.layer3 = condition.layer3;

          const conditionCode = condition.whole || (hasLayers ? 'LAYER_ONLY' : '');

          records.push({
            tooth_number: parseInt(toothNumber),
            condition_type: 'whole',
            condition_code: conditionCode,
            has_rct: condition.hasRCT || false,
            notes: Object.keys(notesPayload).length > 0 ? JSON.stringify(notesPayload) : null,
            recorded_by: userId
          });
        }

        if (condition.surfaces) {
          Object.entries(condition.surfaces).forEach(([surface, code]) => {
            records.push({
              tooth_number: parseInt(toothNumber),
              condition_type: 'surface',
              condition_code: code,
              surface,
              has_rct: condition.hasRCT || false,
              recorded_by: userId
            });
          });
        }

        return records;
      });

      const { error } = await supabase.rpc('replace_tooth_conditions', {
        p_patient_id: patientId,
        p_conditions: conditionsArray
      });

      if (error) throw error;
      return { success: true, data: conditionsArray };
    } catch (error) {
      console.error('Error saving tooth conditions:', error);
      return { success: false, error: error.message };
    }
  },

  // =====================================================
  // SAVE REFERRAL LETTER
  // =====================================================
  async getReferralLetters(patientId) {
    try {
      const { data, error } = await supabase.from('patient_referrals').select('*')
        .eq('patient_id', patientId).is('deleted_at', null).order('created_at', { ascending: false });
      if (error) throw error;
      return { success: true, data: data || [] };
    } catch (error) {
      console.error('Error loading referral letters:', error);
      return { success: false, error: error.message, data: [] };
    }
  },

  async saveReferralLetter(referralData) {
    try {
      const { data, error } = await supabase
        .from('patient_referrals')
        .insert([referralData])
        .select()
        .single();
        
      if (error) throw error;
      return { success: true, data };
    } catch (error) {
      console.error('Error saving referral letter:', error);
      return { success: false, error: error.message };
    }
  },


  // =====================================================
  // DELETE PATIENT & STORAGE CLEANUP
  // =====================================================
  async deletePatient(patientId) {
    try {
      // 1. Fetch all media for this patient to prevent storage orphans
      // (lewat RPC: baris patient_media hanya terbaca oleh dokter)
      const { data: mediaFiles, error: mediaError } = await supabase
        .rpc('get_patient_media_paths', { p_patient_id: patientId });
        
      if (mediaError) throw mediaError;

      // 2. Delete physical files from buckets
      if (mediaFiles && mediaFiles.length > 0) {
        const radiologiFiles = [];
        const klinikFiles = [];
        
        mediaFiles.forEach(m => {
          const isRadiologi = ['panoramic', 'cephalometric', 'dental'].includes(m.category);
          const bucketName = isRadiologi ? 'radiologi' : 'klinik';
          const urlParts = m.file_url.split('/' + bucketName + '/');
          
          if (urlParts.length > 1) {
            const path = urlParts[1];
            if (isRadiologi) radiologiFiles.push(path);
            else klinikFiles.push(path);
          }
        });

        if (radiologiFiles.length > 0) {
          const { error: rErr } = await supabase.storage.from('radiologi').remove(radiologiFiles);
          if (rErr) throw new Error('Gagal menghapus file radiologi: ' + rErr.message);
        }
        if (klinikFiles.length > 0) {
          const { error: kErr } = await supabase.storage.from('klinik').remove(klinikFiles);
          if (kErr) throw new Error('Gagal menghapus file klinik: ' + kErr.message);
        }
      }

      // 3. Delete patient from database (cascades automatically to related tables)
      const { error: dbError } = await supabase
        .from('patients')
        .delete()
        .eq('id', patientId);

      if (dbError) throw dbError;

      return { success: true };
    } catch (error) {
      console.error('Error deleting patient:', error);
      return { success: false, error: error.message };
    }
  },
};
