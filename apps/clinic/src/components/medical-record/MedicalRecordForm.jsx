import React, { useState, useEffect, useRef, useMemo } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import logger from '../../utils/logger';
import LoadingSpinner from '../common/LoadingSpinner';
import ConfirmDialog from '../common/ConfirmDialog';
import InputDialog from '../common/InputDialog';
import { useToast } from '../common/ToastNotification';
import { useAuth } from '../../contexts/AuthContext';
import { patientService } from '../../services/patientService';
import { visitService } from '../../services/visitService';
import { Plus, Trash2, Save, Mic, MicOff, Info, ArrowLeft, Shield, User, Calendar, Phone, Printer, FileText, AlertCircle, AlertTriangle, Stethoscope, Lock, Unlock, PenTool, FlaskConical } from 'lucide-react';
import { supabase } from '../../services/supabase';
import ConsentFormModal from './ConsentFormModal';
import ConsentListItems from './ConsentListItems';
import { consentService } from '../../services/consentService';
import { formatDoctorName, getTodayLocal } from '../../utils/dateUtils';
import PatientAvatar from '../common/PatientAvatar';

// Import komponen Odontogram v5.0 dan datanya
import Odontogram from './odontogram/Odontogram';
import ICD10Picker from '../common/ICD10Picker';
import { CODE_CATEGORIES } from './odontogram/OdontogramData';
import PatientMediaUpload from './PatientMediaUpload';
import { mediaService } from '../../services/mediaService';
import DiagnosisTreatment from './DiagnosisTreatment';
import ReferralLetterModal from './ReferralLetterModal';
import PrescriptionEntry from './PrescriptionEntry';
import { prescriptionService } from '../../services/prescriptionService';
import { generatePrescriptionPdf } from '../../utils/prescriptionPdfGenerator';
import { RichTextEditor } from '../ui/RichTextEditor';
import { encryptionService } from '../../services/encryptionService';
import { useClinicSettings } from '../../contexts/ClinicSettingsContext';
import RecallSectionRM from '../recall/RecallSectionRM';
import RecallKonfirmasiModal from '../recall/RecallKonfirmasiModal';
import { recallService } from '../../services/recallService';
import { usulanRecall, validasiKeputusan } from '../../utils/recallSop';
import CompleteStageOfferModal from '../treatment-plan/CompleteStageOfferModal';
import DentalLabOrderModal from '../lab/DentalLabOrderModal';
import AssistantStaffSelect from '../payroll/AssistantStaffSelect';
import { treatmentPlanCaseService } from '../../services/treatmentPlanCaseService';
import {
  DEFAULT_EKSTRA_ORAL,
  DEFAULT_INTRA_ORAL,
  DEFAULT_TANDA_VITAL,
  KESADARAN_EWS_OPTIONS,
  JENIS_DIAGNOSA_OPTIONS,
  migrasiDrafPemeriksaan,
  sisaGalatRekamMedis,
  tandaVitalTidakNormal,
  validasiTandaVital,
  apakahTandaVitalBerubah,
  tandaVitalHariIni,
  formatRingkasanTandaVital,
  normalisasiDaftarDiagnosa,
  validasiDaftarDiagnosa,
  validasiWaktuTindakan,
  gabungTanggalJamWIB,
  ekstrakJamWIB,
  htmlKeTeksPolos,
  gabungKeluhan,
  pisahKeluhan,
  cariKunjunganAktif,
  perluPeringatanTindakan,
  cariKunjunganKerja,
  pilihKunjunganDisimpan,
  sidikKunjungan,
  tanpaKerangkaKosong,
  tanpaTitikKosong,
  buangTindakanLama,
  totalTindakan,
  nomorGigiValid,
  formatDiagnosaDariDaftar,
  diagnosisListKeDaftarDiagnosa,
  daftarDiagnosaKeDiagnosisList,
  getJamSekarangWIB,
  getTanggalHariIniWIB,
} from '../../utils/pemeriksaanHelper';
import { catatAksesRekamMedis, useCatatLihatRekamMedis } from '../../lib/catatAksesRekamMedis';
import { periksaSesiSebelumSimpan } from '../../utils/sesiSebelumSimpan';

/** Pasien anonim untuk latihan (tur pengenalan dokter). Tidak ada identitas & tidak ada baris di database. */
export const ID_SIMULASI = 'simulasi';
const PASIEN_SIMULASI = {
  id: ID_SIMULASI, nama_lengkap: 'Pasien Simulasi', no_rm: 'SIMULASI', umur: 30,
  jenis_kelamin: '-', no_wa: '', golongan_darah: '', foto_profile: null,
};

/**
 * Ubah pesan galat database F4 saat menghapus kunjungan yang sudah memiliki pembayaran
 * atau penolakan RLS (TIDAK_DIIZINKAN) menjadi pesan Bahasa Indonesia yang ramah.
 */
const PESAN_RM_TERKUNCI = 'Rekam medis kunjungan ini terkunci, jadi hanya bisa dibaca. Untuk mengubahnya, klik "Terkunci (Klik Buka)" pada kartu kunjungan. Untuk kunjungan hari ini, klik "Tambah Kunjungan".';

const CatatanTandaVital = ({ galat, catatan }) => (!galat && catatan
  ? <p className="text-amber-700 dark:text-amber-400 text-xs mt-1 font-medium">{catatan}</p> : null);

export function formatPesanGagalHapusKunjungan(errorMsg = '') {
  const teks = String(errorMsg || '');
  if (teks === 'TIDAK_DIIZINKAN' || /tidak_diizinkan/i.test(teks)) {
    return 'Kunjungan yang sudah tersimpan tidak dapat dihapus (rekam medis wajib disimpan). Ubah isinya bila ada kesalahan.';
  }
  if (
    /tagihan sudah menerima pembayaran|pembayaran lunas tidak boleh dihapus|sudah menerima pembayaran/i.test(
      teks
    )
  ) {
    return 'Kunjungan tidak dapat dihapus karena tagihan sudah menerima pembayaran. Batalkan tagihan melalui Kasir terlebih dahulu agar tercatat sebagai koreksi.';
  }
  return 'Gagal hapus kunjungan: ' + (teks || 'Terjadi kesalahan saat menghapus kunjungan.');
}

const MedicalRecordForm = () => {
  const { patientId } = useParams();
  const simulasi = patientId === ID_SIMULASI;
  const { userProfile } = useAuth();
  const { settings: clinicSettings } = useClinicSettings();
  const toast = useToast();
  const navigate = useNavigate();

  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [patient, setPatient] = useState(null);
  const [confirmDialog, setConfirmDialog] = useState({ isOpen: false, action: null, data: null });
  const [inputDialog, setInputDialog] = useState({ isOpen: false, action: null, data: null });
  const [showReferralModal, setShowReferralModal] = useState(false);
  const [versionModal, setVersionModal] = useState({ isOpen: false, visitId: null, versions: [], loading: false });
  const [selectedVersion, setSelectedVersion] = useState(null);

  const canAccess = userProfile && ['dokter', 'admin'].includes(userProfile.role);

  const [patientData, setPatientData] = useState({});
  const [clinicalData, setClinicalData] = useState({
    oklusi: '', torus_palatinus: '', torus_mandibularis: '',
    palatum: '', supernumery_teeth: '', diastema: '',
    gigi_anomali: '', lain_lain: '',
    chief_complaint: '', additional_complaint: '', other_notes: '',
    treatment_history_status: 'belum_dirawat', treatment_history_details: '',
    bad_habits: [], social_history: [], extra_oral_facial: '', remarks: '',
    tanggal_pencatatan: getTodayLocal()
  });
  const [medicalHistory, setMedicalHistory] = useState({
    hipertensi: false, jantung: false, asma: false, diabetes: false, alergi: false, 
    stroke: false, ginjal: false, hepatitis: false, tuberkulosis: false, 
    hiv: false, thalassemia: false, hemofilia: false, osteoporosis: false, tiroid: false,
    epilepsi: false,
    alergi_detail: '', konsumsi_obat: '', riwayat_lain: ''
  });
  const [periodontalData, setPeriodontalData] = useState({
    ohiS: '', calculus: '', plakIndeks: '', bop: '', mobility: '',
    furkasi: '', pocketDepth: '', resesiGingiva: '', kondisiGingiva: '', kondisiMukosa: ''
  });
  const [ekstraOralData, setEkstraOralData] = useState({ ...DEFAULT_EKSTRA_ORAL });
  const [intraOralData, setIntraOralData] = useState({ ...DEFAULT_INTRA_ORAL });
  const [tandaVitalForm, setTandaVitalForm] = useState({ ...DEFAULT_TANDA_VITAL });
  const [tandaVitalHistory, setTandaVitalHistory] = useState([]);
  const [showTandaVitalHistory, setShowTandaVitalHistory] = useState(false);
  const [clinicStaff, setClinicStaff] = useState([]);
  const [visits, setVisits] = useState([]);
  const activeVisitId = useMemo(
    () => cariKunjunganKerja(visits, { hanyaTersimpan: true })?.id || null,
    [visits]
  );

  // ── Recall berbasis SOP (dokter/manajer) ──
  const bolehRecall = !simulasi && ['dokter', 'admin'].includes(userProfile?.role);
  const [sopRecall, setSopRecall] = useState([]);
  const [recallDraft, setRecallDraft] = useState(null);   // null = tidak diubah di layar ini
  const [recallTersimpan, setRecallTersimpan] = useState(null);
  const [recallModal, setRecallModal] = useState(null);   // { visitId, tanggal }
  const [stageOffer, setStageOffer] = useState({ isOpen: false, visitId: null, activeCases: [] });
  const [showLabOrderModal, setShowLabOrderModal] = useState(false);
  // F45: foto ditautkan ke kunjungan yang sedang dikerjakan; bukan ke kunjungan lama yang sudah selesai.
  const kunjunganMedia = useMemo(() => {
    const kerja = cariKunjunganKerja(visits);
    if (!kerja || kerja._isNew || kerja.is_locked) return null;
    return cariKunjunganAktif(visits) === kerja || String(kerja.tanggal_kunjungan).slice(0, 10) === getTodayLocal() ? kerja.id : null;
  }, [visits]);
  const layarDibuka = useRef(new Date().toISOString());
  // Kunjungan sasaran recall = kunjungan yang sedang dikerjakan (bukan jadwal di masa depan).
  const kunjunganRecall = useMemo(() => {
    const kerja = cariKunjunganKerja(visits);
    return kerja ? { id: kerja._isNew ? null : kerja.id, tanggal: kerja.tanggal_kunjungan } : null;
  }, [visits]);
  const recallUsulan = useMemo(
    () => usulanRecall((clinicalData.treatment_list || []).map((t) => t.id), sopRecall),
    [clinicalData.treatment_list, sopRecall]
  );
  useEffect(() => {
    if (!bolehRecall) return;
    recallService.sopList().then((r) => r.success && setSopRecall(r.data));
  }, [bolehRecall]);
  useEffect(() => {
    let batal = false;
    setRecallTersimpan(null);
    if (!bolehRecall || !kunjunganRecall?.id) return undefined;
    recallService.keputusanKunjungan(kunjunganRecall.id).then((r) => { if (!batal && r.success) setRecallTersimpan(r.data); });
    return () => { batal = true; };
  }, [bolehRecall, kunjunganRecall?.id]);

  /** Setelah RM tersimpan: simpan isian recall, atau tanya lewat pop-up bila kunjungan ini belum punya keputusan. */
  const prosesRecallSetelahSimpan = async (visitId, tanggal) => {
    if (!bolehRecall || !visitId) return;
    if (recallDraft) {
      const r = await recallService.simpanKeputusan(visitId, recallDraft);
      if (!r.success) { toast.error('Rekam medis tersimpan, tetapi recall gagal disimpan: ' + r.error); return; }
      setRecallDraft(null);
      setRecallTersimpan(r.data);
      return;
    }
    const ada = await recallService.keputusanKunjungan(visitId);
    if (ada.success && ada.data) return;
    setRecallModal({ visitId, tanggal });
  };
  const [consents, setConsents] = useState([]);
  const [showConsentModal, setShowConsentModal] = useState(false);
  const [selectedConsentVisit, setSelectedConsentVisit] = useState(null);

  // Odontogram States
  const [toothConditions, setToothConditions] = useState({});
  const [odontogramMeta, setOdontogramMeta] = useState({ relasi_molar_kanan: '', relasi_molar_kiri: '', catatan_odontogram: '' });
  const [tagihanTerkunci, setTagihanTerkunci] = useState(false); // tagihan kunjungan tersimpan sudah dibuat/dibayar
  // Kunjungan baru belum punya tagihan: tindakannya tetap bisa diisi walau kunjungan sebelumnya sudah dibayar.
  const isTreatmentLocked = tagihanTerkunci && !visits.some((v) => v._isNew);
  // F39: kunjungan terakhir terkunci dan belum ada kunjungan baru → seluruh rekam medis hanya bisa dibaca.
  const kunjunganKerja = cariKunjunganKerja(visits);
  const rmTerkunci = Boolean(kunjunganKerja?.is_locked);
  const wadahRm = useRef(null);
  useEffect(() => {
    Array.from(wadahRm.current?.children || []).forEach((el) => {
      const kunci = rmTerkunci && !el.hasAttribute('data-tetap-aktif');
      if (kunci) el.setAttribute('inert', ''); else el.removeAttribute('inert');
      ['opacity-70', 'print:!opacity-100'].forEach((k) => el.classList.toggle(k, kunci)); // cetakan tetap jelas
    });
  });
  // F33: begitu ada kunjungan aktif, tindakan milik kunjungan sebelumnya tidak ikut terbawa.
  const adaKunjunganAktif = Boolean(cariKunjunganAktif(visits));
  useEffect(() => {
    if (adaKunjunganAktif) setClinicalData(buangTindakanLama);
  }, [adaKunjunganAktif]);

  // Local state for OHIS subscores
  const [ohisSubscores, setOhisSubscores] = useState({
    debris: { '16': 0, '11': 0, '26': 0, '46': 0, '31': 0, '36': 0 },
    calculus: { '16': 0, '11': 0, '26': 0, '46': 0, '31': 0, '36': 0 }
  });

  useEffect(() => {
    if (periodontalData && periodontalData.calculus) {
      try {
        const parsed = JSON.parse(periodontalData.calculus);
        if (parsed.debris && parsed.calculus) {
          setOhisSubscores(parsed);
        }
      } catch (e) {
        // legacy non-JSON calculus data
      }
    }
  }, [periodontalData.calculus]);

  const getOhisCalculation = (subscores) => {
    const debrisKeys = Object.keys(subscores.debris);
    const calculusKeys = Object.keys(subscores.calculus);

    const debrisSum = debrisKeys.reduce((sum, key) => sum + (parseFloat(subscores.debris[key]) || 0), 0);
    const calculusSum = calculusKeys.reduce((sum, key) => sum + (parseFloat(subscores.calculus[key]) || 0), 0);

    const di = parseFloat((debrisSum / 6).toFixed(2));
    const ci = parseFloat((calculusSum / 6).toFixed(2));
    const ohis = parseFloat((di + ci).toFixed(2));

    let category = 'Baik';
    if (ohis > 1.2 && ohis <= 3.0) category = 'Sedang';
    else if (ohis > 3.0) category = 'Buruk';

    return { di, ci, ohis, category };
  };

  const handleOhisChange = (type, tooth, value) => {
    const val = parseInt(value) || 0;
    const updated = {
      ...ohisSubscores,
      [type]: {
        ...ohisSubscores[type],
        [tooth]: val
      }
    };
    setOhisSubscores(updated);

    const { di, ci, ohis, category } = getOhisCalculation(updated);
    
    setPeriodontalData(prev => ({
      ...prev,
      calculus: JSON.stringify(updated),
      ohiS: `${ohis} (${category})`
    }));
  };

  // Voice Recognition States
  const [isListening, setIsListening] = useState(false);
  const [transcript, setTranscript] = useState('');
  const [voiceStatus, setVoiceStatus] = useState('Tekan mikrofon untuk mulai');
  const recognitionRef = useRef(null);
  const [showLegend, setShowLegend] = useState(false);
  const [validationErrors, setValidationErrors] = useState({});
  useEffect(() => {
    setValidationErrors((prev) => sisaGalatRekamMedis(prev, { clinicalData, tandaVitalForm, visits }));
  }, [clinicalData, tandaVitalForm, visits]);
  const tvTidakNormal = tandaVitalTidakNormal(tandaVitalForm, patient?.umur);
  const [soapTemplates, setSoapTemplates] = useState([]);
  const [templatDipakai, setTemplatDipakai] = useState(null); // templat bawaan yang baru diterapkan dan belum ditinjau

  // Active Tab state for Right Panel hybrid workflow
  
  // Autosave Draft States
  const [isDraftChecked, setIsDraftChecked] = useState(false);
  const [showDraftPrompt, setShowDraftPrompt] = useState(false);
  const [draftToRestore, setDraftToRestore] = useState(null);

  const initRef = useRef(null);

  useCatatLihatRekamMedis(patientId, !simulasi && Boolean(canAccess));

  useEffect(() => {
    if (!canAccess) {
      toast.error('Anda tidak memiliki akses ke halaman ini.');
      setTimeout(() => navigate('/'), 2000);
      return;
    }
    if (initRef.current === patientId) return;
    initRef.current = patientId;

    loadPatientData();
    initializeVoiceRecognition();
  }, [patientId, canAccess]);

  const loadPatientData = async () => {
    setLoading(true);
    setIsDraftChecked(false);
    sidikDraf.current = null;
    
    // Load SOAP Templates
    const fetchTemplates = async () => {
      try {
        const { data } = await supabase.from('soap_templates').select('*').order('treatment_type');
        if (data) setSoapTemplates(data);
      } catch (err) {
        console.error('Error fetching SOAP templates', err);
      }
    };
    fetchTemplates();

    if (simulasi) {
      setPatient(PASIEN_SIMULASI);
      setPatientData(PASIEN_SIMULASI);
      setToothConditions({});
      setEkstraOralData({ ...DEFAULT_EKSTRA_ORAL });
      setIntraOralData({ ...DEFAULT_INTRA_ORAL });
      setTandaVitalForm({ ...DEFAULT_TANDA_VITAL });
      setTandaVitalHistory([]);
      setShowTandaVitalHistory(false);
      setVisits([{ id: Date.now(), _isNew: true, tanggal_kunjungan: getTodayLocal(), keluhan: '', pemeriksaan_fisik: '', diagnosa: '', terapi: '', kode_icd10: '', daftar_diagnosa: [], prescriptions: [] }]);
      setConsents([]);
      setTagihanTerkunci(false);
      setIsDraftChecked(false); // tanpa autosave draf
      setLoading(false);
      return;
    }

    if (typeof visitService.getClinicStaff === 'function') {
      visitService.getClinicStaff().then((staffRes) => {
        if (staffRes?.success) setClinicStaff(staffRes.data || []);
      });
    }

    const { success, data, error } = await patientService.getPatientWithDetails(patientId);
    if (success) {
      setPatient(data.patient); 
      setPatientData(data.patient);
      setMedicalHistory(data.medicalHistory || {});
      setClinicalData(data.clinicalData || {});
      setPeriodontalData(data.periodontalData || {});
      setEkstraOralData({ ...DEFAULT_EKSTRA_ORAL, ...(data.ekstraOralData || {}) });
      setIntraOralData({ ...DEFAULT_INTRA_ORAL, ...(data.intraOralData || {}) });
      setOdontogramMeta(data.odontogramMeta || { relasi_molar_kanan: '', relasi_molar_kiri: '', catatan_odontogram: '' });
      setToothConditions(data.toothConditions || {});

      // Muat riwayat tanda vital (5 terakhir) — tangani RLS admin tanpa error merah
      const tvRes = await patientService.getTandaVitalByPatient(data.patient?.id || patientId, 5);
      if (tvRes.success && !tvRes.restricted) {
        const tvList = tvRes.data || [];
        setTandaVitalHistory(tvList);
        // Hanya pengukuran hari ini yang mengisi formulir. Angka kunjungan lama cukup tampil sebagai
        // "Pengukuran terakhir" supaya tidak tersimpan sebagai hasil hari ini.
        if (tandaVitalHariIni(tvList[0])) {
          const latestTv = tvList[0];
          setTandaVitalForm({
            sistol: latestTv.sistol !== null && latestTv.sistol !== undefined ? String(latestTv.sistol) : '',
            diastol: latestTv.diastol !== null && latestTv.diastol !== undefined ? String(latestTv.diastol) : '',
            nadi: latestTv.nadi !== null && latestTv.nadi !== undefined ? String(latestTv.nadi) : '',
            pernapasan: latestTv.pernapasan !== null && latestTv.pernapasan !== undefined ? String(latestTv.pernapasan) : '',
            suhu: latestTv.suhu !== null && latestTv.suhu !== undefined ? String(latestTv.suhu) : '',
            kesadaran: latestTv.kesadaran !== null && latestTv.kesadaran !== undefined ? String(latestTv.kesadaran) : '',
          });
        } else {
          setTandaVitalForm({ ...DEFAULT_TANDA_VITAL });
        }
      } else {
        setTandaVitalHistory([]);
        setTandaVitalForm({ ...DEFAULT_TANDA_VITAL });
      }
      
      // Fetch prescriptions & structured diagnoses (K-4) for each visit
      const loadedVisits = data.visits || [];
      const visitsWithDetails = await Promise.all(
        loadedVisits.map(async (v) => {
          const [rxRes, diagRes] = await Promise.all([
            prescriptionService.getVisitObat(v.id),
            typeof visitService.getVisitDiagnosa === 'function'
              ? visitService.getVisitDiagnosa(v.id)
              : Promise.resolve({ success: true, data: [] }),
          ]);
          const obatTersimpan = rxRes.success && rxRes.data ? rxRes.data : [];
          const daftarDiagnosa = normalisasiDaftarDiagnosa(
            diagRes?.success ? diagRes.data : [],
            v.kode_icd10,
            v.diagnosa
          );
          const autoDiagText = formatDiagnosaDariDaftar(daftarDiagnosa);
          const editedManually = Boolean(
            v.diagnosa?.trim() && v.diagnosa.trim() !== autoDiagText
          );
          const lengkap = {
            ...v,
            prescriptions: obatTersimpan,
            _obatTersimpan: obatTersimpan, // Cetak Resep hanya untuk resep yang sudah tersimpan
            daftar_diagnosa: daftarDiagnosa,
            _diagnosaEditedManually: editedManually,
          };
          return { ...lengkap, _sidik: sidikKunjungan(lengkap) };
        })
      );
      setVisits(visitsWithDetails);

      // P-2 & K-3 & K-4: Saat RM dimuat, sinkronkan Keluhan Utama & Daftar Diagnosis di atas
      // hanya dengan kunjungan aktif (hari ini & belum selesai). Bila tidak ada, kosongkan agar
      // kunjungan lama tetap utuh di riwayat.
      const activeLoadedVisit = cariKunjunganAktif(visitsWithDetails);
      if (activeLoadedVisit) {
        const parsedKeluhan = pisahKeluhan(activeLoadedVisit.keluhan || '');
        setClinicalData((prev) => ({
          ...(prev || {}),
          chief_complaint: parsedKeluhan.chief_complaint,
          additional_complaint: parsedKeluhan.additional_complaint,
          diagnosis_list: daftarDiagnosaKeDiagnosisList(activeLoadedVisit.daftar_diagnosa || []),
        }));
      } else {
        setClinicalData((prev) => ({
          ...(prev || {}),
          chief_complaint: '',
          additional_complaint: '',
          diagnosis_list: [],
        }));
      }

      const consRes = await consentService.getConsentsByPatient(patientId);
      if (consRes.success) {
        setConsents(consRes.data || []);
      }

      // Kunci daftar tindakan bila tagihannya sudah dibuat, dan muat rincian tindakan (K-6 + No. Gigi)
      // milik kunjungan yang sedang dikerjakan (bukan jadwal di masa depan).
      const kunjunganKerja = cariKunjunganKerja(visitsWithDetails);
      let paymentLocked = false;
      let barisTindakan = [];
      if (kunjunganKerja) {
        const { data: paymentInfo, error: payError } = await supabase
          .from('payments')
          .select('status_pembayaran')
          .eq('visit_id', kunjunganKerja.id)
          .maybeSingle();
        if (!payError && ['pending', 'partial', 'paid'].includes(paymentInfo?.status_pembayaran)) {
          paymentLocked = true;
        }
        const { data: vtRows } = await supabase
          .from('visit_treatments')
          .select('treatment_id, tooth_number, petugas_id, mulai_pada, selesai_pada, alat_medis')
          .eq('visit_id', kunjunganKerja.id);
        barisTindakan = Array.isArray(vtRows) ? vtRows : [];
      }
      const daftarTersimpan = data.clinicalData?.treatment_list || [];
      if (daftarTersimpan.length > 0) {
        const usedIdx = new Set();
        const dimuat = [];
        daftarTersimpan.forEach((t) => {
          const matchIdx = barisTindakan.findIndex((vt, idx) => !usedIdx.has(idx) && vt.treatment_id === t.id);
          const vt = matchIdx === -1 ? null : barisTindakan[matchIdx];
          if (vt) usedIdx.add(matchIdx);
          // F33: kunjungan yang masih berjalan hanya menampilkan tindakan yang memang tercatat padanya.
          if (!vt && activeLoadedVisit) return;
          dimuat.push({
            ...t,
            ...(vt && {
              tooth_number: vt.tooth_number ?? t.tooth_number ?? '',
              petugas_id: t.petugas_id || vt.petugas_id || '',
              mulai_jam: t.mulai_jam || ekstrakJamWIB(vt.mulai_pada),
              selesai_jam: t.selesai_jam || ekstrakJamWIB(vt.selesai_pada),
              alat_medis: t.alat_medis || vt.alat_medis || '',
            }),
            ...(activeLoadedVisit ? {} : { _lama: true }),
          });
        });
        setClinicalData((prev) => ({
          ...(prev || {}),
          treatment_list: dimuat,
          total_treatment_cost: totalTindakan(dimuat),
        }));
      }
      setTagihanTerkunci(paymentLocked);

      // Check if sessionStorage has draft
      const draftKey = `Dentiva_draft_rm_${patientId}`;
      const savedDraft = sessionStorage.getItem(draftKey);
      if (savedDraft) {
        try {
          const parsed = JSON.parse(savedDraft);
          setDraftToRestore(parsed);
          setShowDraftPrompt(true);
        } catch (e) {
          console.error('Failed to parse draft:', e);
          setIsDraftChecked(true);
        }
      } else {
        setIsDraftChecked(true);
      }
    } else {
      console.error('Supabase Error in UI:', error);
      toast.error('Gagal memuat data pasien');
    }
    setLoading(false);
  };

  // F41: draf hanya ditulis bila isinya benar-benar berubah sejak layar dimuat (dulu juga sesudah berhasil disimpan).
  const sidikDraf = useRef(null);
  const drafDitulis = useRef(false);

  // Debounced Autosave Effect
  useEffect(() => {
    if (loading || saving || !patient || !isDraftChecked) return;
    const { extra_oral: _eo, intra_oral: _io, general_condition: _gc, ...cleanClinicalData } = clinicalData || {};
    const sidik = JSON.stringify([medicalHistory, cleanClinicalData, toothConditions, periodontalData, ekstraOralData, intraOralData, tandaVitalForm, odontogramMeta, visits]);
    if (sidikDraf.current === null) { sidikDraf.current = sidik; drafDitulis.current = false; return; }
    if (sidikDraf.current === sidik) {
      // Isian dikembalikan ke semula: draf yang tadi ditulis tidak diperlukan lagi.
      if (drafDitulis.current) { sessionStorage.removeItem(`Dentiva_draft_rm_${patientId}`); drafDitulis.current = false; }
      return;
    }

    const timer = setTimeout(() => {
      const draft = {
        medicalHistory,
        clinicalData: cleanClinicalData,
        toothConditions,
        periodontalData,
        ekstraOralData,
        intraOralData,
        tandaVitalForm,
        odontogramMeta,
        visits,
        timestamp: Date.now()
      };
      sessionStorage.setItem(`Dentiva_draft_rm_${patientId}`, JSON.stringify(draft));
      drafDitulis.current = true;
      logger.debug('Draft autosaved securely');
    }, 2000);

    return () => clearTimeout(timer);
  }, [medicalHistory, clinicalData, toothConditions, periodontalData, ekstraOralData, intraOralData, tandaVitalForm, odontogramMeta, visits, loading, saving, patient, patientId, isDraftChecked]);

  const handleRestoreDraft = () => {
    if (draftToRestore) {
      const migrated = migrasiDrafPemeriksaan(draftToRestore);
      if (migrated.medicalHistory) setMedicalHistory(migrated.medicalHistory);
      if (migrated.toothConditions) setToothConditions(migrated.toothConditions);
      if (migrated.periodontalData) setPeriodontalData(migrated.periodontalData);
      if (migrated.ekstraOralData) setEkstraOralData({ ...DEFAULT_EKSTRA_ORAL, ...migrated.ekstraOralData });
      if (migrated.intraOralData) setIntraOralData({ ...DEFAULT_INTRA_ORAL, ...migrated.intraOralData });
      if (migrated.tandaVitalForm) setTandaVitalForm({ ...DEFAULT_TANDA_VITAL, ...migrated.tandaVitalForm });
      if (migrated.odontogramMeta) setOdontogramMeta(migrated.odontogramMeta);

      let nextClinical = migrated.clinicalData ? { ...migrated.clinicalData } : null;
      let nextVisits = Array.isArray(migrated.visits) ? [...migrated.visits] : null;

      // P-2: Pastikan keluhan kunjungan aktif & Keluhan Utama tetap tersinkron saat memulihkan draf
      if (nextVisits) {
        const activeDraftVisit = cariKunjunganAktif(nextVisits);
        if (activeDraftVisit) {
          if (activeDraftVisit.keluhan && htmlKeTeksPolos(activeDraftVisit.keluhan)) {
            const parsed = pisahKeluhan(activeDraftVisit.keluhan);
            nextClinical = {
              ...(nextClinical || clinicalData || {}),
              chief_complaint: parsed.chief_complaint,
              additional_complaint: parsed.additional_complaint,
            };
          } else if (nextClinical && (htmlKeTeksPolos(nextClinical.chief_complaint) || htmlKeTeksPolos(nextClinical.additional_complaint))) {
            const combined = gabungKeluhan(nextClinical.chief_complaint, nextClinical.additional_complaint);
            nextVisits = nextVisits.map((v) =>
              v.id === activeDraftVisit.id ? { ...v, keluhan: combined } : v
            );
          }
        }
        setVisits(nextVisits);
      }
      if (nextClinical) setClinicalData(nextClinical);
      toast.success('Draf rekam medis berhasil dipulihkan!');
    }
    setShowDraftPrompt(false);
    setIsDraftChecked(true);
  };

  const handleDiscardDraft = () => {
    sessionStorage.removeItem(`Dentiva_draft_rm_${patientId}`);
    setShowDraftPrompt(false);
    setIsDraftChecked(true);
    toast.info('Draf diabaikan');
  };

  const openVersionModal = async (visitId) => {
    setVersionModal({ isOpen: true, visitId, versions: [], loading: true });
    setSelectedVersion(null);
    try {
      const { data, error } = await supabase
        .from('medical_record_versions')
        .select(`
          *,
          users ( full_name )
        `)
        .eq('visit_id', visitId)
        .order('version', { ascending: false });

      if (error) throw error;
      // Isi SOAP tersimpan terenkripsi (PGP:…) — dekripsi di server sebelum ditampilkan.
      const FIELDS = ['keluhan', 'pemeriksaan_fisik', 'diagnosa', 'terapi', 'catatan_dokter', 'kode_icd10'];
      const rows = data || [];
      const plain = await encryptionService.decryptBatch(rows.flatMap(r => FIELDS.map(f => r[f] || '')));
      const versions = rows.map((r, i) => {
        const out = { ...r };
        FIELDS.forEach((f, j) => { out[f] = plain[i * FIELDS.length + j]; });
        return out;
      });
      setVersionModal(prev => ({ ...prev, versions, loading: false }));
    } catch (error) {
      toast.error('Gagal memuat riwayat versi: ' + error.message);
      setVersionModal(prev => ({ ...prev, loading: false }));
    }
  };

  const handleRestoreVersion = (versionNumber) => {
    // Permenkes 24/2022: perubahan rekam medis harus disertai alasan (tercatat di versi baru).
    setInputDialog({ isOpen: true, action: 'restoreVersion', data: versionNumber });
  };

  const executeRestoreVersion = async (versionNumber, reason) => {
    try {
      setSaving(true);
      const { error } = await supabase.rpc('restore_emr_version', {
        p_visit_id: versionModal.visitId,
        p_version: versionNumber,
        p_reason: reason.trim()
      });

      if (error) throw error;
      toast.success('Rekam medis berhasil dipulihkan ke versi #' + versionNumber);
      setVersionModal({ isOpen: false, visitId: null, versions: [], loading: false });
      await loadPatientData(); // Reload EMR data
    } catch (error) {
      toast.error('Gagal memulihkan versi: ' + error.message);
    } finally {
      setSaving(false);
    }
  };

  const initializeVoiceRecognition = () => {
    if ('webkitSpeechRecognition' in window || 'SpeechRecognition' in window) {
      const SpeechRecognition = window.webkitSpeechRecognition || window.SpeechRecognition;
      const recognition = new SpeechRecognition();
      recognition.continuous = true; recognition.interimResults = true; recognition.lang = 'id-ID';
      recognition.onresult = (event) => {
        let interim = '';
        for (let i = event.resultIndex; i < event.results.length; i++) {
          const text = event.results[i][0].transcript;
          if (event.results[i].isFinal) setTranscript(prev => prev + text + ' ');
          else interim = text;
        }
        if (interim) setVoiceStatus('Mendengarkan: ' + interim);
      };
      recognition.onerror = (event) => { setVoiceStatus('Error: ' + event.error); setIsListening(false); };
      recognitionRef.current = recognition;
    }
  };

  const startListening = () => {
    if (recognitionRef.current && !isListening) {
      setIsListening(true); setTranscript(''); setVoiceStatus('Mendengarkan...'); recognitionRef.current.start();
    }
  };
  const stopListening = () => {
    if (recognitionRef.current && isListening) {
      setIsListening(false); recognitionRef.current.stop(); setVoiceStatus('Tekan mikrofon untuk mulai');
    }
  };

  const clearTooth = (toothNumber) => setConfirmDialog({ isOpen: true, action: 'clearTooth', data: toothNumber });
  
  const handleConfirmClearTooth = () => {
    setToothConditions(prev => { const updated = { ...prev }; delete updated[confirmDialog.data]; return updated; });
    toast.success('Kondisi gigi dihapus');
  };

  // Tindakan yang dipilih mengisi Terapi/Tindakan (P) selama dokter belum menulis sendiri di kolom itu.
  const teksTindakan = (daftar) => [...new Set((daftar || []).filter((t) => !t._lama).map((t) => t.name).filter(Boolean))].join(', ');

  // K-3 & K-4: Pembuat draf kunjungan baru yang bersih (tidak mewarisi diagnosis kunjungan lama)
  const buatDrafKunjunganBaru = (overrides = {}) => ({
    id: Date.now() + Math.floor(Math.random() * 1000),
    _isNew: true,
    tanggal_kunjungan: getTanggalHariIniWIB(),
    keluhan: '',
    pemeriksaan_fisik: '',
    diagnosa: '',
    _diagnosaEditedManually: false,
    terapi: teksTindakan(clinicalData?.treatment_list),
    kode_icd10: '',
    daftar_diagnosa: [],
    prescriptions: [],
    ...overrides,
  });

  const handleTreatmentListChange = (daftar) => {
    const sebelumnya = teksTindakan(clinicalData?.treatment_list);
    const teks = teksTindakan(daftar);
    setVisits((prev) => {
      const aktif = cariKunjunganAktif(prev);
      if (!aktif) return prev;
      const isi = String(aktif.terapi || '').trim();
      if (isi && isi !== sebelumnya) return prev;
      return prev.map((v) => (v.id === aktif.id ? { ...v, terapi: teks } : v));
    });
  };

  const addVisit = () => {
    const drafBaru = buatDrafKunjunganBaru();
    setVisits((prev) => [...prev, drafBaru]);
    // K-4: Kunjungan baru menjadi kunjungan aktif -> kosongkan daftar Diagnosis & Keluhan di atas
    setClinicalData((prev) => ({
      ...(prev || {}),
      chief_complaint: '',
      additional_complaint: '',
      diagnosis_list: [],
    }));
    toast.info('Kunjungan ditambahkan');
  };

  // P-2 & K-3: Sinkron Keluhan Utama & Tambahan -> Keluhan (S) kunjungan aktif
  // (bila belum ada kunjungan aktif dan dokter mulai mengetik, buat otomatis draf kunjungan baru)
  const handleChiefComplaintChange = (value) => {
    const nextPlain = htmlKeTeksPolos(value);
    const prevPlain = htmlKeTeksPolos(clinicalData?.chief_complaint);
    if (value === clinicalData?.chief_complaint && nextPlain === prevPlain) return;

    setClinicalData((prev) => ({ ...(prev || {}), chief_complaint: value }));
    const combined = gabungKeluhan(value, clinicalData?.additional_complaint);
    setVisits((prev) => {
      const active = cariKunjunganAktif(prev);
      if (!active) {
        if (!combined) return prev;
        return [...prev, buatDrafKunjunganBaru({ keluhan: combined })];
      }
      if (active.keluhan === combined) return prev;
      return prev.map((v) => (v.id === active.id ? { ...v, keluhan: combined } : v));
    });
  };

  const handleAdditionalComplaintChange = (value) => {
    const nextPlain = htmlKeTeksPolos(value);
    const prevPlain = htmlKeTeksPolos(clinicalData?.additional_complaint);
    if (value === clinicalData?.additional_complaint && nextPlain === prevPlain) return;

    setClinicalData((prev) => ({ ...(prev || {}), additional_complaint: value }));
    const combined = gabungKeluhan(clinicalData?.chief_complaint, value);
    setVisits((prev) => {
      const active = cariKunjunganAktif(prev);
      if (!active) {
        if (!combined) return prev;
        return [...prev, buatDrafKunjunganBaru({ keluhan: combined })];
      }
      if (active.keluhan === combined) return prev;
      return prev.map((v) => (v.id === active.id ? { ...v, keluhan: combined } : v));
    });
  };

  // P-3 & K-3: Sinkron Diagnosis (Temuan Masalah) di atas -> daftar_diagnosa & Diagnosa (A) kunjungan aktif
  // (bila belum ada kunjungan aktif saat dokter memilih ICD, buat otomatis draf kunjungan baru)
  const handleDiagnosisListChange = (nextDiagnosisList) => {
    const safeList = Array.isArray(nextDiagnosisList) ? nextDiagnosisList : [];
    setClinicalData((prev) => ({ ...(prev || {}), diagnosis_list: safeList }));
    const nextDaftar = diagnosisListKeDaftarDiagnosa(safeList);
    const primerCode = nextDaftar.find((d) => d.jenis === 'primer')?.kode_icd10 || '';
    const autoDiagnosa = formatDiagnosaDariDaftar(nextDaftar);
    setVisits((prev) => {
      const active = cariKunjunganAktif(prev);
      if (!active) {
        if (nextDaftar.length === 0) return prev;
        return [
          ...prev,
          buatDrafKunjunganBaru({
            keluhan: gabungKeluhan(clinicalData?.chief_complaint, clinicalData?.additional_complaint),
            daftar_diagnosa: nextDaftar,
            kode_icd10: primerCode,
            diagnosa: autoDiagnosa,
          }),
        ];
      }
      return prev.map((v) => {
        if (v.id !== active.id) return v;
        return {
          ...v,
          daftar_diagnosa: nextDaftar,
          kode_icd10: primerCode,
          ...(v._diagnosaEditedManually ? {} : { diagnosa: autoDiagnosa }),
        };
      });
    });
  };

  const updateVisit = (id, field, value) => {
    setVisits((prev) => {
      const active = cariKunjunganAktif(prev);
      const isActive = active && active.id === id;
      if (field === 'keluhan' && isActive) {
        const parsed = pisahKeluhan(value);
        setClinicalData((cPrev) => ({
          ...(cPrev || {}),
          chief_complaint: parsed.chief_complaint,
          additional_complaint: parsed.additional_complaint,
        }));
      }
      return prev.map((v) => {
        if (v.id !== id) return v;
        return {
          ...v,
          [field]: value,
          ...(field === 'diagnosa' ? { _diagnosaEditedManually: true } : {}),
        };
      });
    });
  };
  const addVisitDiagnosaRow = (visitId) => {
    setVisits((prev) =>
      prev.map((v) => {
        if (v.id !== visitId) return v;
        const list = Array.isArray(v.daftar_diagnosa) ? v.daftar_diagnosa : [];
        const hasPrimer = list.some((d) => d.jenis === 'primer');
        return {
          ...v,
          daftar_diagnosa: [
            ...list,
            { jenis: hasPrimer ? 'sekunder' : 'primer', kode_icd10: '', keterangan: '' },
          ],
        };
      })
    );
  };
  const updateVisitDiagnosaRow = (visitId, rowIdx, patch) => {
    setVisits((prev) => {
      const active = cariKunjunganAktif(prev);
      const isActive = active && active.id === visitId;
      return prev.map((v) => {
        if (v.id !== visitId) return v;
        const list = Array.isArray(v.daftar_diagnosa) ? [...v.daftar_diagnosa] : [];
        if (!list[rowIdx]) return v;
        list[rowIdx] = { ...list[rowIdx], ...patch };
        const primer = list.find((d) => d.jenis === 'primer' && d.kode_icd10) || list.find((d) => d.kode_icd10);
        const autoDiagnosa = formatDiagnosaDariDaftar(list);
        if (isActive) {
          setClinicalData((cPrev) => ({
            ...(cPrev || {}),
            diagnosis_list: daftarDiagnosaKeDiagnosisList(list),
          }));
        }
        return {
          ...v,
          daftar_diagnosa: list,
          kode_icd10: primer?.kode_icd10 || '',
          ...(v._diagnosaEditedManually ? {} : { diagnosa: autoDiagnosa }),
        };
      });
    });
  };
  const removeVisitDiagnosaRow = (visitId, rowIdx) => {
    setVisits((prev) => {
      const active = cariKunjunganAktif(prev);
      const isActive = active && active.id === visitId;
      return prev.map((v) => {
        if (v.id !== visitId) return v;
        const list = (Array.isArray(v.daftar_diagnosa) ? v.daftar_diagnosa : []).filter((_, i) => i !== rowIdx);
        const primer = list.find((d) => d.jenis === 'primer' && d.kode_icd10) || list.find((d) => d.kode_icd10);
        const autoDiagnosa = formatDiagnosaDariDaftar(list);
        if (isActive) {
          setClinicalData((cPrev) => ({
            ...(cPrev || {}),
            diagnosis_list: daftarDiagnosaKeDiagnosisList(list),
          }));
        }
        return {
          ...v,
          daftar_diagnosa: list,
          kode_icd10: primer?.kode_icd10 || '',
          ...(v._diagnosaEditedManually ? {} : { diagnosa: autoDiagnosa }),
        };
      });
    });
  };
  const updateTreatmentDetail = (index, patch) => {
    setClinicalData((prev) => {
      const list = Array.isArray(prev?.treatment_list) ? [...prev.treatment_list] : [];
      if (!list[index]) return prev;
      list[index] = { ...list[index], ...patch };
      return { ...prev, treatment_list: list };
    });
  };
  const deleteVisit = (id) => setConfirmDialog({ isOpen: true, action: 'deleteVisit', data: id });
  
  const applySoapTemplate = (visitId, templateId) => {
    const template = soapTemplates.find(t => t.id === templateId);
    if (!template) return;
    setConfirmDialog({ isOpen: true, action: 'applySoapTemplate', data: { visitId, template } });
  };

  const handleConfirmApplySoapTemplate = ({ visitId, template }) => {
    const active = cariKunjunganAktif(visits);
    if (active && active.id === visitId) {
      const parsed = pisahKeluhan(template.keluhan || '');
      setClinicalData((prev) => ({
        ...(prev || {}),
        chief_complaint: parsed.chief_complaint,
        additional_complaint: parsed.additional_complaint,
      }));
    }
    setVisits(visits.map(v => {
      if (v.id === visitId) {
        return {
          ...v,
          keluhan: template.keluhan || '',
          pemeriksaan_fisik: template.pemeriksaan_fisik || '',
          diagnosa: template.diagnosa || '',
          _diagnosaEditedManually: Boolean(template.diagnosa?.trim()),
          terapi: template.terapi || ''
        };
      }
      return v;
    }));
    toast.success('Template berhasil diterapkan');
    setTemplatDipakai(template.bawaan_perlu_ditinjau ? template : null);
  };

  const tandaiTemplatDitinjau = async () => {
    const { error } = await supabase.rpc('templat_tandai_ditinjau', { p_jenis: 'soap', p_id: templatDipakai.id });
    if (error) { toast.error('Gagal menandai templat: ' + error.message); return; }
    setSoapTemplates((d) => d.map((x) => (x.id === templatDipakai.id ? { ...x, bawaan_perlu_ditinjau: false } : x)));
    setTemplatDipakai(null);
    toast.success('Templat ditandai sudah ditinjau');
  };

  // Persetujuan harus bisa ditandatangani sebelum tindakan. Kunjungan baru dicatat dulu sebagai "terjadwal"
  // (belum selesai, belum terkirim ke SATUSEHAT); isian formulir lain tetap menunggu Simpan Rekam Medis.
  const bukaConsent = async (visit) => {
    let sasaran = visit;
    if (visit._isNew) {
      setSaving(true);
      const awal = {
        patient_id: patientId,
        tanggal_kunjungan: visit.tanggal_kunjungan,
        jam_kunjungan: visit.jam_kunjungan || getJamSekarangWIB(),
        keluhan: visit.keluhan || '',
        status: 'scheduled',
      };
      const res = await visitService.createVisit(awal);
      setSaving(false);
      if (!res.success || !res.data) {
        toast.error('Kunjungan belum bisa dicatat untuk consent: ' + (res.error || 'coba lagi'));
        return;
      }
      const { id, status, tanggal_kunjungan, jam_kunjungan, visit_number, dokter_id } = res.data;
      const tercatat = { id, status: status || 'scheduled', tanggal_kunjungan: tanggal_kunjungan || awal.tanggal_kunjungan, jam_kunjungan, visit_number, dokter_id, patient_id: patientId, _isNew: false, _sidik: sidikKunjungan({ keluhan: awal.keluhan }) };
      sasaran = { ...visit, ...tercatat };
      setVisits((prev) => prev.map((v) => (v.id === visit.id ? { ...v, ...tercatat } : v)));
    }
    setSelectedConsentVisit(sasaran);
    setShowConsentModal(true);
  };

  const handleToggleLock = (visitId, currentLockStatus) => {
    if (!currentLockStatus) {
      setConfirmDialog({ isOpen: true, action: 'lockVisit', data: visitId });
    } else {
      setInputDialog({ isOpen: true, action: 'unlockVisit', data: visitId });
    }
  };

  const executeToggleLock = async (visitId, nextLockStatus, reason = '') => {
    setSaving(true);
    const { success, error } = await visitService.toggleLockVisit(visitId, nextLockStatus, reason);
    setSaving(false);

    if (success) {
      toast.success(nextLockStatus ? 'Catatan dikunci' : 'Kunci dibuka');
      setVisits(visits.map(v => v.id === visitId ? { ...v, is_locked: nextLockStatus } : v));
    } else {
      toast.error('Gagal merubah status kunci: ' + error);
    }
  };

  const handleConfirmDeleteVisit = async () => {
    const v = visits.find(x => x.id === confirmDialog.data);
    if (v && !v._isNew && typeof confirmDialog.data === 'string') {
      const { success, error } = await visitService.deleteVisit(confirmDialog.data);
      if (!success) return toast.error(formatPesanGagalHapusKunjungan(error));
    }
    const nextVisits = visits.filter(x => x.id !== confirmDialog.data);
    setVisits(nextVisits);
    // K-4: Cerminkan kunjungan aktif yang tersisa (atau kosongkan bila tidak ada)
    const nextActive = cariKunjunganAktif(nextVisits);
    if (nextActive) {
      const parsed = pisahKeluhan(nextActive.keluhan || '');
      setClinicalData((prev) => ({
        ...(prev || {}),
        chief_complaint: parsed.chief_complaint,
        additional_complaint: parsed.additional_complaint,
        diagnosis_list: daftarDiagnosaKeDiagnosisList(nextActive.daftar_diagnosa || []),
      }));
    } else {
      setClinicalData((prev) => ({
        ...(prev || {}),
        chief_complaint: '',
        additional_complaint: '',
        diagnosis_list: [],
      }));
    }
    toast.success('Kunjungan dihapus');
  };

  /** Gulir ke pemilih "Perawatan (Tindakan)" dan fokuskan kotak pencariannya. */
  const bukaPemilihTindakan = () => {
    if (typeof document === 'undefined') return;
    const kolom = document.getElementById('pemilih-tindakan');
    if (kolom && typeof kolom.scrollIntoView === 'function') {
      kolom.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
    const cari = document.getElementById('cari-tindakan');
    if (cari && typeof cari.focus === 'function') {
      setTimeout(() => cari.focus({ preventScroll: true }), 350);
    }
  };

  const handleSaveAll = async (opsi) => {
    if (rmTerkunci) { toast.error(PESAN_RM_TERKUNCI, 7000); return; }
    // onClick tombol mengirim event; hanya objek opsi eksplisit yang dihitung.
    const lewatiCekTindakan = opsi?.lewatiCekTindakan === true;
    setValidationErrors({});
    const errors = {};
    const kunjunganSimpan = visits.map(tanpaKerangkaKosong);
    const activeVisit = cariKunjunganAktif(kunjunganSimpan);
    const chiefAsli = htmlKeTeksPolos(clinicalData.chief_complaint);
    const chiefPlain = tanpaTitikKosong(chiefAsli);
    // L15c: Wajibkan Keluhan Utama hanya bila ada kunjungan aktif yang akan disimpan
    if (activeVisit && !chiefPlain) {
      errors.chief_complaint = 'Keluhan Utama wajib diisi';
    }
    // F32: hanya kunjungan baru, kunjungan hari ini, dan kunjungan yang benar-benar diubah yang disimpan.
    const disimpan = pilihKunjunganDisimpan(kunjunganSimpan);
    const visitErrors = {};
    const visitDiagnosaPayloads = {};
    let missingPrimerDiagnosis = false;
    disimpan.forEach(({ kunjungan: v, selesaikan }) => {
      const vErrors = {};
      const isActiveVisit = activeVisit && v.id === activeVisit.id;
      // K-2: Wajib ICD-10 Primer hanya untuk kunjungan baru atau yang belum selesai & belum dikunci
      const willComplete = selesaikan && v.status !== 'completed';
      // P-2: Jangan tampilkan dua pesan wajib untuk hal yang sama pada kunjungan aktif
      if (!v.keluhan?.trim() && !(isActiveVisit && errors.chief_complaint)) {
        vErrors.keluhan = 'Keluhan (S) wajib diisi';
      }
      // Jadwal di masa depan belum diperiksa: diagnosa & terapi belum wajib.
      if (selesaikan && !v.diagnosa?.trim()) vErrors.diagnosa = 'Diagnosa (A) wajib diisi';
      if (selesaikan && !v.terapi?.trim()) vErrors.terapi = 'Terapi/Tindakan (P) wajib diisi';
      if (Array.isArray(v.daftar_diagnosa) && v.daftar_diagnosa.length > 0) {
        const diagCheck = validasiDaftarDiagnosa(v.daftar_diagnosa);
        if (!diagCheck.valid) {
          vErrors.daftar_diagnosa = diagCheck.errors.join(' ');
        } else {
          visitDiagnosaPayloads[v.id] = diagCheck.payload;
        }
      } else {
        visitDiagnosaPayloads[v.id] = [];
      }
      // P-3: Kunjungan yang akan ditandai completed wajib memiliki minimal 1 diagnosis ICD-10 Primer
      if (willComplete && !vErrors.daftar_diagnosa) {
        const payload = visitDiagnosaPayloads[v.id] || [];
        const hasPrimer = payload.some((d) => d.jenis === 'primer' && d.kode_icd10);
        if (!hasPrimer) {
          vErrors.daftar_diagnosa = 'Wajib untuk SATUSEHAT: pilih minimal 1 diagnosis ICD-10 Primer.';
          missingPrimerDiagnosis = true;
        }
      }
      if (Object.keys(vErrors).length > 0) {
        visitErrors[v.id] = vErrors;
      }
    });

    const treatmentToothErrors = {};
    (clinicalData.treatment_list || []).forEach((t, idx) => {
      if (!nomorGigiValid(t.tooth_number)) treatmentToothErrors[idx] = 'No. gigi tidak dikenal. Gunakan nomor FDI, misalnya 11, 36, atau 75.';
    });
    if (Object.keys(treatmentToothErrors).length > 0) errors.treatmentTeeth = treatmentToothErrors;

    const treatmentTimeErrors = {};
    (clinicalData.treatment_list || []).forEach((t, idx) => {
      const timeCheck = validasiWaktuTindakan(t.mulai_jam, t.selesai_jam);
      if (!timeCheck.valid) {
        treatmentTimeErrors[idx] = timeCheck.error;
      }
    });
    if (Object.keys(treatmentTimeErrors).length > 0) {
      errors.treatmentTimes = treatmentTimeErrors;
    }

    const tvCheck = validasiTandaVital(tandaVitalForm);
    if (!tvCheck.valid) {
      errors.tandaVital = tvCheck.errors;
    }

    if (Object.keys(errors).length > 0 || Object.keys(visitErrors).length > 0) {
      setValidationErrors({ ...errors, visits: visitErrors });
      // Gulir ke isian salah yang paling atas.
      setTimeout(() => {
        const salah = wadahRm.current?.querySelector('p.text-rose-500, .border-rose-500');
        salah?.scrollIntoView?.({ behavior: 'smooth', block: 'center' });
      }, 50);
      toast.error(
        missingPrimerDiagnosis
          ? 'Pilih diagnosis ICD-10 Primer untuk kunjungan ini sebelum menyimpan.'
          : !tvCheck.valid && Object.keys(errors).length === 1 && Object.keys(visitErrors).length === 0
            ? 'Periksa kembali isian Tanda Vital yang ditandai merah.'
            : Object.keys(treatmentTimeErrors).length > 0 && Object.keys(errors).length === 1 && Object.keys(visitErrors).length === 0
              ? 'Periksa kembali jam mulai dan selesai tindakan yang ditandai merah.'
              : errors.treatmentTeeth && Object.keys(errors).length === 1 && Object.keys(visitErrors).length === 0
              ? 'Periksa kembali nomor gigi pada Detail Tindakan yang ditandai merah.'
              : 'Harap lengkapi semua bidang wajib yang ditandai merah.'
      );
      return;
    }

    if (bolehRecall && recallDraft) {
      const galatRecall = validasiKeputusan(recallDraft);
      if (galatRecall) { toast.error('Rencana Recall: ' + galatRecall); return; }
    }

    // Uji SATUSEHAT 22 Des 2026: P terisi tetapi tindakan tidak dipilih dari daftar
    // → tidak ada visit_treatments, kasir kosong & Procedure SATUSEHAT tidak terkirim.
    if (!lewatiCekTindakan && !isTreatmentLocked && perluPeringatanTindakan(disimpan.map((d) => d.kunjungan), clinicalData.treatment_list)) {
      setConfirmDialog({ isOpen: true, action: 'tindakanBelumDipilih', data: null });
      return;
    }

    if (simulasi) {
      toast.success('Simulasi berhasil — semua bidang wajib sudah terisi. Data latihan tidak disimpan.');
      return;
    }

    // Sesi dicabut / akun berganti di tab atau perangkat lain → hentikan sebelum ada data
    // yang tersimpan setengah (uji SATUSEHAT 22 Des 2026).
    setSaving(true);
    const cekSesi = await periksaSesiSebelumSimpan(userProfile?.id);
    if (!cekSesi.ok) {
      toast.error(cekSesi.pesan);
      setSaving(false);
      return;
    }
    // F39: bisa saja dikunci dari perangkat lain setelah layar ini dibuka. Diperiksa sebelum ada yang tertulis.
    const idDisimpan = [...new Set([kunjunganKerja, ...disimpan.map((d) => d.kunjungan)].filter((v) => v && !v._isNew).map((v) => v.id))];
    if (idDisimpan.length && await visitService.adaYangTerkunci?.(idDisimpan)) {
      toast.error('Rekam medis ini baru saja dikunci dari perangkat lain. Tidak ada yang disimpan. Muat ulang halaman ini.', 8000);
      setSaving(false);
      return;
    }
    try {
      const results = await Promise.all([
        patientService.saveMedicalHistory(patientId, medicalHistory),
        patientService.saveClinicalData(patientId, {
          ...clinicalData,
          ...(chiefPlain !== chiefAsli.trim() ? { chief_complaint: chiefPlain } : {}),
          treatment_list: (clinicalData.treatment_list || []).map(({ _lama, ...t }) => t),
        }),
        patientService.saveToothConditions(patientId, toothConditions),
        patientService.savePeriodontalData(patientId, periodontalData),
        patientService.saveExtraOralData(patientId, ekstraOralData),
        patientService.saveIntraOralData(patientId, intraOralData),
        patientService.saveOdontogramMeta(patientId, odontogramMeta),
      ]);

      const failed = results.filter(r => !r.success);
      if (failed.length > 0) {
        toast.error('Sebagian data medis gagal disimpan: ' + failed[0].error);
        setSaving(false);
        return;
      }

      // Kunjungan sasaran tindakan, tanda vital & recall. Kunjungan lama yang belum selesai dan tidak diubah
      // (mis. pasien tidak datang) tidak ikut disentuh.
      const kerja = cariKunjunganKerja(kunjunganSimpan);
      const kerjaDisimpan = disimpan.some((d) => d.kunjungan === kerja);
      const kerjaLama = kerja && !kerja._isNew && (kerjaDisimpan || kerja.status === 'completed') ? kerja : null;
      let latestVisitId = kerjaLama?.id || null;
      let latestVisitTanggal = kerjaLama?.tanggal_kunjungan || null;
      // Kunjungan baru ditandai selesai PALING AKHIR (setelah resep & tindakan
      // tersimpan): status completed memicu kirim ke SATUSEHAT dan mengunci
      // tindakan, jadi semua data harus sudah lengkap sebelumnya.
      const visitIdsToComplete = [];
      for (const { kunjungan: v, selesaikan } of disimpan.filter((d) => d.kunjungan._isNew)) {
        const diagList = visitDiagnosaPayloads[v.id] || [];
        const primerCode =
          diagList.find((d) => d.jenis === 'primer')?.kode_icd10 ||
          diagList[0]?.kode_icd10 ||
          v.kode_icd10 ||
          '';
        const res = await visitService.createVisit({ 
          patient_id: patientId, 
          tanggal_kunjungan: v.tanggal_kunjungan,
          jam_kunjungan: v.jam_kunjungan || getJamSekarangWIB(),
          keluhan: v.keluhan || '', 
          pemeriksaan_fisik: v.pemeriksaan_fisik || '', 
          diagnosa: v.diagnosa || '', 
          terapi: v.terapi || '', 
          kode_icd10: primerCode,
          asisten_staff_id: v.asisten_staff_id || null,
          // D1: tanpa status, bawaan database adalah 'completed' sehingga tindakannya langsung terkunci
          // dan tidak pernah tercatat (kasir kosong). Selesai baru ditandai di akhir penyimpanan.
          status: 'scheduled',
        });
        if (!res.success) {
          toast.error('Gagal membuat kunjungan baru: ' + res.error);
          setSaving(false);
          return;
        }
        if (res.data) {
          if (v === kerja) {
            latestVisitId = res.data.id;
            latestVisitTanggal = res.data.tanggal_kunjungan || v.tanggal_kunjungan;
          }
          if (selesaikan) visitIdsToComplete.push(res.data.id);
          if (typeof visitService.simpanDiagnosaKunjungan === 'function' && diagList.length > 0) {
            const diagSaveRes = await visitService.simpanDiagnosaKunjungan(res.data.id, diagList);
            if (!diagSaveRes.success) {
              toast.error('Gagal menyimpan daftar diagnosis: ' + diagSaveRes.error);
              setSaving(false);
              return;
            }
          }
          if (v.prescriptions && v.prescriptions.length > 0) {
            const obatRes = await prescriptionService.replaceVisitObat(res.data.id, v.prescriptions);
            if (!obatRes.success) {
              toast.error('Gagal menyimpan resep: ' + obatRes.error);
              setSaving(false);
              return;
            }
          }
        }
      }
      for (const { kunjungan: v, selesaikan } of disimpan.filter((d) => !d.kunjungan._isNew && typeof d.kunjungan.id === 'string')) {
        const diagList = visitDiagnosaPayloads[v.id] || [];
        const primerCode =
          diagList.find((d) => d.jenis === 'primer')?.kode_icd10 ||
          diagList[0]?.kode_icd10 ||
          v.kode_icd10 ||
          '';
        const res = await visitService.updateVisit(v.id, { 
          keluhan: v.keluhan || '', 
          diagnosa: v.diagnosa || '', 
          terapi: v.terapi || '', 
          pemeriksaan_fisik: v.pemeriksaan_fisik || '',
          kode_icd10: primerCode,
          asisten_staff_id: v.asisten_staff_id || null
        });
        if (!res.success) {
          toast.error('Gagal memperbarui kunjungan: ' + res.error);
          setSaving(false);
          return;
        }
        if (selesaikan) visitIdsToComplete.push(v.id);
        if (typeof visitService.simpanDiagnosaKunjungan === 'function' && Array.isArray(v.daftar_diagnosa)) {
          const diagSaveRes = await visitService.simpanDiagnosaKunjungan(v.id, diagList);
          if (!diagSaveRes.success) {
            toast.error('Gagal menyimpan daftar diagnosis: ' + diagSaveRes.error);
            setSaving(false);
            return;
          }
        }
        if (v.prescriptions) {
          const obatRes = await prescriptionService.replaceVisitObat(v.id, v.prescriptions);
          if (!obatRes.success) {
            toast.error('Gagal menyimpan resep: ' + obatRes.error);
            setSaving(false);
            return;
          }
        }
      }

      // Kunjungan terakhir yang sudah selesai tetap dikirim ulang ke SATUSEHAT saat RM disimpan ulang.
      if (kerjaLama && !kerjaDisimpan && !kerjaLama.is_locked) visitIdsToComplete.push(kerjaLama.id);

      // Simpan tanda vital sebagai baris baru bila terisi dan berubah dari pengukuran terakhir
      const visitIdForVital = latestVisitId || null;
      if (
        tvCheck.hasValue &&
        tvCheck.payload &&
        (!tandaVitalHariIni(tandaVitalHistory[0]) || apakahTandaVitalBerubah(tvCheck.payload, tandaVitalHistory[0]))
      ) {
        const tvSaveRes = await patientService.insertTandaVital(patientId, {
          ...tvCheck.payload,
          visit_id: visitIdForVital,
        });
        if (!tvSaveRes.success) {
          toast.error('Gagal menyimpan tanda vital: ' + tvSaveRes.error);
          setSaving(false);
          return;
        }
      }

      // Auto-sync treatments to the latest visit
      const daftarTindakan = clinicalData.treatment_list || [];
      if (!latestVisitId && daftarTindakan.some((t) => !t._lama)) {
        toast.warning('Tindakan belum tercatat karena belum ada kunjungan hari ini. Klik "Tambah Kunjungan", lalu pilih tindakannya.');
      }
      if (latestVisitId && daftarTindakan.length > 0) {
        // Check if payment already exists and is paid (lunas)
        const { data: paymentInfo, error: payError } = await supabase
          .from('payments')
          .select('status_pembayaran')
          .eq('visit_id', latestVisitId)
          .maybeSingle();

        if (payError) {
          console.error('Error checking payment:', payError);
        }

        if (paymentInfo && paymentInfo.status_pembayaran === 'paid') {
          toast.warning('Perawatan tidak dapat diubah karena pembayaran sudah selesai');
        } else {
          const tanggalTindakan = latestVisitTanggal || getTodayLocal();
          const mappedVisitTreatments = clinicalData.treatment_list.map(t => ({
            treatment_id: t.id,
            quantity: 1,
            harga_satuan: t.cost,
            subtotal: t.cost,
            tooth_number: Number.parseInt(t.tooth_number, 10) || null,
            notes: '',
            petugas_id: t.petugas_id || null,
            mulai_pada: gabungTanggalJamWIB(tanggalTindakan, t.mulai_jam),
            selesai_pada: gabungTanggalJamWIB(tanggalTindakan, t.selesai_jam),
            alat_medis: t.alat_medis?.trim() || null,
          }));

          // Fetch existing treatments to merge
          const { data: existingVT, error: vtErr } = await supabase
            .from('visit_treatments')
            .select('*')
            .eq('visit_id', latestVisitId);

          if (vtErr) {
            console.error('Error fetching existing treatments:', vtErr);
          }

          const soapTreatmentIds = new Set(clinicalData.treatment_list.map(t => t.id));
          const receptionistEntries = (existingVT || [])
            .filter(evt => !soapTreatmentIds.has(evt.treatment_id))
            .map(evt => ({
              treatment_id: evt.treatment_id,
              quantity: evt.quantity,
              harga_satuan: evt.harga_satuan,
              subtotal: evt.subtotal,
              tooth_number: evt.tooth_number,
              notes: evt.notes,
              petugas_id: evt.petugas_id || null,
              mulai_pada: evt.mulai_pada || null,
              selesai_pada: evt.selesai_pada || null,
              alat_medis: evt.alat_medis || null,
            }));

          const merged = [...receptionistEntries, ...mappedVisitTreatments];
          const sig = (rows) => rows
            .map(r => `${r.treatment_id}|${r.tooth_number || ''}|${r.quantity || 1}|${Number(r.harga_satuan) || 0}|${r.petugas_id || ''}|${r.mulai_pada || ''}|${r.selesai_pada || ''}|${r.alat_medis || ''}`)
            .sort()
            .join(',');
          // Status dibaca dari database, bukan dari state/draf yang bisa basi.
          const { data: latestVisitRow } = await supabase
            .from('visits')
            .select('status')
            .eq('id', latestVisitId)
            .maybeSingle();
          const unchanged = sig(existingVT || []) === sig(merged);

          if (unchanged) {
            // Tindakan sama dengan yang tersimpan — tidak perlu ditulis ulang.
          } else if (latestVisitRow?.status === 'completed') {
            // Tindakan kunjungan yang sudah selesai dikunci database (snapshot biaya).
            toast.warning('Tindakan tidak diubah karena kunjungan sudah selesai. Data lain tetap tersimpan.');
          } else {
            const replaceRes = await visitService.replaceVisitTreatments(latestVisitId, merged);
            if (!replaceRes.success) {
              toast.error('Gagal mensinkronisasikan tindakan ke kunjungan: ' + replaceRes.error);
              setSaving(false);
              return;
            }
          }
        }
      }

      // Tandai selesai terakhir — memicu sinkronisasi SATUSEHAT dengan resep & tindakan lengkap.
      for (const id of visitIdsToComplete) {
        const res = await visitService.updateVisit(id, { status: 'completed' });
        if (!res.success) {
          toast.error('Data tersimpan, tetapi kunjungan gagal ditandai selesai: ' + res.error);
          setSaving(false);
          return;
        }
      }

      // F45: foto yang diunggah sebelum kunjungan baru ini tersimpan ikut ditautkan.
      if (latestVisitId && disimpan.some((d) => d.kunjungan._isNew && d.kunjungan === kerja)) {
        await mediaService.tautkanKeKunjungan?.(patientId, latestVisitId, layarDibuka.current);
      }

      toast.success('Berhasil disimpan!');
      sessionStorage.removeItem(`Dentiva_draft_rm_${patientId}`); // Clear draft on successful database save
      await loadPatientData(); // Reload pristine data and clear _isNew flags to prevent duplicates
      // Setelah dimuat ulang: pop-up recall tidak ikut hilang saat layar memuat.
      await prosesRecallSetelahSimpan(latestVisitId, latestVisitTanggal); // Reload pristine data and clear _isNew flags to prevent duplicates

      // Tawarkan menandai tahap rencana perawatan selesai pada kunjungan ini (khusus dokter).
      if (latestVisitId && !simulasi && userProfile?.role === 'dokter') {
        const casesRes = await treatmentPlanCaseService.getCasesByPatient(patientId);
        if (casesRes.success && Array.isArray(casesRes.data)) {
          const aktif = casesRes.data.filter(
            (c) =>
              (c.status === 'disetujui' || c.status === 'berjalan') &&
              (c.stages || []).some((s) => s.status === 'rencana' || s.status === 'dijadwalkan')
          );
          if (aktif.length > 0) {
            setStageOffer({ isOpen: true, visitId: latestVisitId, activeCases: aktif });
          }
        }
      }
    } catch (error) { 
      toast.error('Gagal: ' + error.message); 
    } finally { 
      setSaving(false); 
    }
  };

  const handleReset = async () => {
    toast.info('Mengembalikan data ke kondisi semula...');
    await loadPatientData();
  };

  // F40: isian awal surat rujukan diambil dari kunjungan yang sedang dikerjakan.
  const isianRujukan = (() => {
    const v = kunjunganKerja || {};
    const teks = (x) => htmlKeTeksPolos(x || '');
    const diagnosis = [teks(v.diagnosa), ...(v.daftar_diagnosa || []).filter((d) => d.kode_icd10).map((d) => d.kode_icd10)].filter(Boolean).join(', ');
    return { anamnesis: teks(v.keluhan) || teks(clinicalData?.chief_complaint), physical_exam: teks(v.pemeriksaan_fisik), diagnosis, therapy: teks(v.terapi) };
  })();

  if (!canAccess) return (
    <div className="flex items-center justify-center h-[80vh]">
      <div className="glass-panel text-center p-8 max-w-md animate-scale-in">
        <Shield className="w-16 h-16 text-rose-500 mx-auto mb-4 opacity-80" />
        <h2 className="text-2xl font-semibold text-gray-900 dark:text-white">Akses Ditolak</h2>
        <p className="text-gray-500 dark:text-gray-400 mt-2 mb-6">Anda tidak memiliki izin untuk mengakses halaman ini.</p>
        <button onClick={() => navigate('/')} className="px-6 py-2.5 bg-[var(--color-accent)] hover:bg-[var(--color-accent-secondary)] text-white font-semibold rounded-xl transition-all shadow-sm">Kembali</button>
      </div>
    </div>
  );

  if (loading) return <div className="py-20 flex justify-center"><LoadingSpinner bentuk="halaman" /></div>;

  return (
    <div className="max-w-6xl mx-auto space-y-6">

      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 mb-6 glass-panel p-4 no-print">
        <div className="flex items-center gap-4">
          <button onClick={() => navigate(simulasi ? '/dokter/rekam-medis' : '/pasien')} aria-label="Kembali" className="p-2 bg-gray-100 hover:bg-gray-200 dark:bg-gray-800 dark:hover:bg-gray-700 text-gray-700 dark:text-gray-300 rounded-xl transition-colors"><ArrowLeft size={20} /></button>
          <div>
            <h1 className="text-[22px] md:text-[26px] font-medium leading-tight text-text-primary">Rekam Medis Pasien</h1>
            <p className="text-sm text-gray-500 dark:text-gray-400 mt-1">Kelola data medis dan odontogram</p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          {!simulasi && userProfile?.role === 'dokter' && (
            <button
              type="button"
              onClick={() => setShowLabOrderModal(true)}
              className="px-4 py-2 bg-teal-50 text-teal-700 hover:bg-teal-100 dark:bg-teal-500/15 dark:text-teal-300 dark:hover:bg-teal-500/25 rounded-xl text-sm font-semibold flex items-center gap-2 transition-colors shadow-sm"
            >
              <FlaskConical size={18} />
              <span className="hidden sm:inline">Order Lab</span>
            </button>
          )}
          <button onClick={() => setShowLegend(true)} className="px-4 py-2 bg-[var(--color-accent)]/10 text-[var(--color-accent)] hover:bg-[var(--color-accent)]/20 dark:bg-[var(--color-accent)]/10 dark:text-[var(--color-accent)] dark:hover:bg-[var(--color-accent)]/20 rounded-xl text-sm font-semibold flex items-center gap-2 transition-colors shadow-sm"><Info size={18} /><span className="hidden sm:inline">Legenda</span></button>
        </div>
      </div>

      {simulasi && (
        <div data-tur="rm-simulasi" className="rounded-xl border border-accent-primary/25 bg-accent-primary/10 p-4 flex flex-col sm:flex-row sm:items-center gap-3 no-print">
          <Info size={20} className="text-accent-primary flex-shrink-0" />
          <div className="flex-1">
            <p className="text-sm font-semibold text-text-primary">Mode simulasi — latihan tanpa identitas pasien</p>
            <p className="text-xs text-text-muted mt-0.5">Isi formulir sebebas mungkin. Tidak ada data yang dikirim atau disimpan; menekan Simpan hanya memeriksa kelengkapan isian.</p>
          </div>
          <button onClick={() => navigate('/dokter/rekam-medis')} className="px-3 py-1.5 rounded-lg border border-border bg-card text-text-primary hover:bg-background text-xs font-semibold">Keluar simulasi</button>
        </div>
      )}

      {/* Patient Info Card (Only Visible on Mobile screen and Printed paper) */}
      {patient && (
        <div className="glass-panel relative overflow-hidden p-6 mb-6">
          <div className="absolute top-0 right-0 w-32 h-32 bg-[var(--color-accent)]/5 rounded-bl-full -z-10"></div>
          <div className="flex flex-col md:flex-row items-center md:items-start gap-6">
            <PatientAvatar src={patient.foto_profile} name={patient.nama_lengkap} gender={patient.jenis_kelamin} size="lg"/>
            <div className="flex-1 text-center md:text-left w-full">
              <h2 className="text-2xl font-semibold text-gray-900 dark:text-white mb-1">{patient.nama_lengkap}</h2>
              <p className="text-sm text-gray-600 dark:text-gray-400 mb-4">No. RM: <span className="font-semibold text-[var(--color-accent)] px-2 py-0.5 bg-[var(--color-accent)]/10 rounded ml-1">{patient.no_rm}</span></p>
              <div className="grid grid-cols-2 md:grid-cols-5 gap-4 bg-gray-50/50 dark:bg-gray-800/30 p-4 rounded-xl border border-gray-100 dark:border-gray-800 text-left">
                <div className="flex items-center gap-3"><Calendar className="w-5 h-5 text-[var(--color-accent)]"/><div><p className="text-xs text-gray-500 dark:text-gray-400 font-semibold">Umur</p><p className="font-semibold text-gray-900 dark:text-white text-sm">{patient.umur} thn</p></div></div>
                <div className="flex items-center gap-3"><User className="w-5 h-5 text-[var(--color-accent)]"/><div><p className="text-xs text-gray-500 dark:text-gray-400 font-semibold">Jenis Kelamin</p><p className="font-semibold text-gray-900 dark:text-white text-sm capitalize">{patient.jenis_kelamin}</p></div></div>
                <div className="flex items-center gap-3"><Phone className="w-5 h-5 text-[var(--color-accent)]"/><div><p className="text-xs text-gray-500 dark:text-gray-400 font-semibold">WhatsApp</p><p className="font-semibold text-gray-900 dark:text-white text-sm">{patient.no_wa || '-'}</p></div></div>
                <div className="flex items-center gap-3"><Shield className="w-5 h-5 text-[var(--color-accent)]"/><div><p className="text-xs text-gray-500 dark:text-gray-400 font-semibold">Gol. Darah</p><p className="font-semibold text-gray-900 dark:text-white text-sm">{patient.golongan_darah || '-'}</p></div></div>
                <div className="flex items-center gap-3"><Stethoscope className="w-5 h-5 text-[var(--color-accent)]"/><div><p className="text-xs text-gray-500 dark:text-gray-400 font-semibold">Dokter Pemeriksa</p><p className="font-semibold text-gray-900 dark:text-white text-sm truncate" title={formatDoctorName(userProfile)}>{formatDoctorName(userProfile) || '-'}</p></div></div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Draft Restore Prompt Banner */}
      {showDraftPrompt && draftToRestore && (
        <div className="glass-panel p-4 mb-6 border-l-4 border-amber-500 bg-amber-50/10 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 animate-scale-in no-print">
          <div className="flex gap-3">
            <AlertCircle className="text-amber-500 flex-shrink-0 mt-0.5" size={20} />
            <div>
              <p className="font-semibold text-gray-900 dark:text-white text-sm">
                Draf rekam medis yang belum disimpan ditemukan!
              </p>
              <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">
                Tersimpan secara lokal pada {new Date(draftToRestore.timestamp).toLocaleString('id-ID')}. Apakah Anda ingin memulihkannya?
              </p>
            </div>
          </div>
          <div className="flex gap-2 w-full sm:w-auto justify-end">
            <button 
              onClick={handleRestoreDraft}
              className="px-4 py-1.5 bg-amber-500 hover:bg-amber-600 text-white text-xs font-semibold rounded-lg transition-colors active:scale-95 shadow-sm"
            >
              Pulihkan Draf
            </button>
            <button 
              onClick={handleDiscardDraft}
              className="px-4 py-1.5 border border-gray-300 dark:border-gray-600 text-gray-700 dark:text-gray-300 text-xs font-semibold rounded-lg hover:bg-gray-50 dark:hover:bg-gray-800 transition-colors active:scale-95"
            >
              Abaikan
            </button>
          </div>
        </div>
      )}

      {/* Validated Hybrid Layout Grid */}
      {/* Linear Workflow Layout */}
        
        {/* Left Column: Pinned Patient Metadata & Alerts (Desktop Only, hidden on Mobile) */}
        

        {/* Right Column: Workspaces (Interactive tab views) */}
        {userProfile?.role !== 'dokter' ? (
          <div className="glass-panel p-12 text-center flex flex-col items-center justify-center animate-scale-in w-full h-96">
            <Shield className="w-16 h-16 text-rose-500 mb-4 opacity-80" />
            <h3 className="text-xl font-semibold text-gray-900 dark:text-white mb-2">Data Medis Rahasia</h3>
            <p className="text-gray-500 dark:text-gray-400">Rincian rekam medis hanya dapat dilihat dan diisi oleh Dokter yang berwenang.</p>
          </div>
        ) : (
          <>
            {rmTerkunci && (
              <div role="status" className="p-4 rounded-xl border border-amber-200 dark:border-amber-500/30 bg-amber-50 dark:bg-amber-500/10 text-sm text-amber-800 dark:text-amber-300 flex items-start gap-3 no-print">
                <Lock size={18} className="shrink-0 mt-0.5" />
                <p>{PESAN_RM_TERKUNCI}</p>
              </div>
            )}
            <div ref={wadahRm} className="space-y-6 w-full">
                {/* Riwayat Penyakit Medis */}
            <div className="glass-panel overflow-hidden mb-6 break-inside-avoid">
              <div className="px-6 py-4 border-b border-gray-100 dark:border-gray-800 bg-gray-50/50 dark:bg-gray-800/30">
                <h3 className="font-semibold text-lg text-gray-900 dark:text-white">Riwayat Penyakit Medis</h3>
              </div>
              <div className="p-6">
                <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-5 gap-4 mb-4">
                  {[
                    {key:'hipertensi',label:'Hipertensi'},{key:'jantung',label:'Jantung'},{key:'asma',label:'Asma'},{key:'diabetes',label:'Diabetes'},{key:'alergi',label:'Alergi'},
                    {key:'stroke',label:'Stroke'},{key:'ginjal',label:'Ginjal'},{key:'hepatitis',label:'Hepatitis'},{key:'tuberkulosis',label:'Tuberkulosis (TB)'},
                    {key:'hiv',label:'HIV/AIDS'},{key:'thalassemia',label:'Thalassemia'},{key:'hemofilia',label:'Hemofilia'},{key:'osteoporosis',label:'Osteoporosis'},{key:'tiroid',label:'Gangguan Tiroid'},
                    {key:'epilepsi',label:'Epilepsi'}
                  ].map(({key,label}) => (
                    <label key={key} className="flex items-center gap-2 cursor-pointer bg-gray-50/80 dark:bg-gray-800/50 px-3 py-2.5 rounded-xl hover:bg-gray-100 dark:hover:bg-gray-700 border border-transparent hover:border-gray-200 dark:hover:border-gray-600 transition-colors">
                      <input type="checkbox" checked={medicalHistory[key]} onChange={e => setMedicalHistory({...medicalHistory, [key]: e.target.checked})} className="w-4 h-4 text-[var(--color-accent)] rounded border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-700 focus:ring-[var(--color-accent)]"/>
                      <span className="text-sm font-semibold text-gray-700 dark:text-gray-300">{label}</span>
                    </label>
                  ))}
                </div>
                {medicalHistory.alergi && (
                  <div className="mb-5">
                    <label className="block text-xs font-semibold text-gray-500 dark:text-gray-400 mb-1.5">Detail Alergi</label>
                    <input type="text" value={medicalHistory.alergi_detail} onChange={e => setMedicalHistory({...medicalHistory, alergi_detail: e.target.value})} className="glass-input w-full px-4 py-2.5 rounded-xl" placeholder="Sebutkan jenis obat/makanan pemicu alergi..."/>
                  </div>
                )}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mt-5">
                  <div>
                    <label className="block text-xs font-semibold text-gray-500 dark:text-gray-400 mb-1.5">Konsumsi Obat Saat Ini</label>
                    <textarea value={medicalHistory.konsumsi_obat} onChange={e => setMedicalHistory({...medicalHistory, konsumsi_obat: e.target.value})} className="glass-input w-full px-4 py-2.5 rounded-xl resize-none h-24" placeholder="Misal: Amlodipine, Metformin, Warfarin, dll."/>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-gray-500 dark:text-gray-400 mb-1.5">Riwayat Penyakit Lainnya</label>
                    <textarea value={medicalHistory.riwayat_lain} onChange={e => setMedicalHistory({...medicalHistory, riwayat_lain: e.target.value})} className="glass-input w-full px-4 py-2.5 rounded-xl resize-none h-24" placeholder="Tuliskan riwayat penyakit sistemik lainnya..."/>
                  </div>
                </div>
              </div>
            </div>

            {/* Keluhan Utama (Chief Complaint) */}
            <div className="glass-panel overflow-hidden mb-6">
              <div className="px-6 py-4 border-b border-gray-100 dark:border-gray-800 bg-gray-50/50 dark:bg-gray-800/30">
                <h3 className="font-semibold text-lg text-gray-900 dark:text-white">Keluhan Utama (Chief Complaint)</h3>
              </div>
              <div className="p-6 space-y-6">
                {/* L15c: Kartu ringkasan baca-saja kunjungan terakhir saat belum ada kunjungan aktif */}
                {(() => {
                  const aktifSekarang = cariKunjunganAktif(visits);
                  if (aktifSekarang) return null;
                  const tersimpan = (visits || []).filter((v) => v && !v._isNew);
                  if (tersimpan.length === 0) return null;
                  const terakhir = [...tersimpan].sort((a, b) =>
                    String(b.tanggal_kunjungan || '').localeCompare(String(a.tanggal_kunjungan || ''))
                  )[0];
                  const keluhanTerakhir = pisahKeluhan(terakhir.keluhan || '');
                  const diagRingkas = formatDiagnosaDariDaftar(terakhir.daftar_diagnosa || []);
                  const tglLabel = terakhir.tanggal_kunjungan
                    ? new Date(`${String(terakhir.tanggal_kunjungan).slice(0, 10)}T00:00:00`).toLocaleDateString('id-ID', {
                        day: 'numeric',
                        month: 'short',
                        year: 'numeric',
                      })
                    : '-';
                  return (
                    <div
                      data-testid="ringkasan-kunjungan-terakhir"
                      className="rounded-xl border border-gray-200 dark:border-gray-700 bg-gray-50/80 dark:bg-gray-800/40 px-4 py-3.5 text-sm space-y-1.5"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-gray-700 dark:text-gray-200">
                          Kunjungan terakhir · {tglLabel}
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            const el = document.getElementById(`visit-card-${terakhir.id}`);
                            if (el && typeof el.scrollIntoView === 'function') {
                              el.scrollIntoView({ behavior: 'smooth', block: 'center' });
                            }
                          }}
                          className="text-xs font-semibold text-[var(--color-accent)] hover:underline"
                        >
                          Lihat di riwayat
                        </button>
                      </div>
                      <p className="text-xs text-gray-700 dark:text-gray-300">
                        <span className="font-semibold">Keluhan:</span> {keluhanTerakhir.chief_complaint || '—'}
                      </p>
                      {keluhanTerakhir.additional_complaint && (
                        <p className="text-xs text-gray-600 dark:text-gray-400">
                          <span className="font-semibold">Keluhan tambahan:</span> {keluhanTerakhir.additional_complaint}
                        </p>
                      )}
                      <p className="text-xs text-gray-700 dark:text-gray-300">
                        <span className="font-semibold">Diagnosis:</span> {diagRingkas || '— belum ada ICD-10'}
                      </p>
                      <p className="text-[11px] text-gray-500 dark:text-gray-400 pt-1">
                        Ketik keluhan baru di bawah untuk memulai kunjungan hari ini.
                      </p>
                    </div>
                  );
                })()}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  <div>
                    <label className="block text-xs font-semibold text-gray-500 dark:text-gray-400 mb-1.5">
                      Keluhan Utama <span className="text-rose-500">*</span>
                    </label>
                    <RichTextEditor 
                      value={clinicalData.chief_complaint} 
                      onChange={handleChiefComplaintChange} 
                      error={validationErrors.chief_complaint}
                      placeholder="Keluhan utama pasien saat ini..."
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-gray-500 dark:text-gray-400 mb-1.5">Keluhan Tambahan</label>
                    <RichTextEditor 
                      value={clinicalData.additional_complaint} 
                      onChange={handleAdditionalComplaintChange} 
                      placeholder="Keluhan tambahan jika ada..."
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  <div>
                    <label className="block text-xs font-semibold text-gray-500 dark:text-gray-400 mb-1.5">Pemeriksaan Ekstra Oral (Wajah)</label>
                    <div className="flex gap-6 mt-2">
                      <span className="text-sm text-gray-500 dark:text-gray-400 italic">Lihat bagian Pemeriksaan Ekstra Oral di bawah</span>
                    </div>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-gray-500 dark:text-gray-400 mb-1.5">Riwayat Perawatan Gigi</label>
                    <div className="flex gap-6 mt-2 mb-3">
                      {['belum_dirawat', 'pernah_dirawat'].map(v => (
                        <label key={v} className="flex items-center gap-2 cursor-pointer">
                          <input type="radio" name="rwyt_prwtn" value={v} checked={clinicalData.treatment_history_status === v} onChange={e => setClinicalData({...clinicalData, treatment_history_status: e.target.value, treatment_history_details: v === 'belum_dirawat' ? '' : clinicalData.treatment_history_details})} className="w-4 h-4 text-[var(--color-accent)] bg-white dark:bg-gray-700 border-gray-300 dark:border-gray-600 focus:ring-[var(--color-accent)]" />
                          <span className="text-sm font-medium text-gray-700 dark:text-gray-300">{v === 'belum_dirawat' ? 'Belum Pernah' : 'Pernah Dirawat'}</span>
                        </label>
                      ))}
                    </div>
                    {clinicalData.treatment_history_status === 'pernah_dirawat' && (
                      <input 
                        type="text" 
                        value={clinicalData.treatment_history_details || ''} 
                        onChange={e => setClinicalData({...clinicalData, treatment_history_details: e.target.value})} 
                        className="glass-input w-full px-4 py-2.5 rounded-xl bg-[var(--color-accent)]/5 dark:bg-[var(--color-accent)]/10 border border-[var(--color-accent)]/20 dark:border-[var(--color-accent)]/30 text-gray-900 dark:text-white" 
                        placeholder="Misal: Tumpatan amalgam pada gigi 16..." 
                      />
                    )}
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  <div>
                    <label className="block text-xs font-semibold text-gray-500 dark:text-gray-400 mb-1.5">Kebiasaan Buruk</label>
                    <div className="grid grid-cols-2 gap-3 mt-2">
                      {['Bruxism', 'Mengisap Jari', 'Bernapas Mulut', 'Gigit Bibir/Kuku'].map(h => (
                        <label key={h} className="flex items-center gap-2 cursor-pointer bg-gray-50/50 dark:bg-gray-800/30 px-3 py-2 rounded-lg hover:bg-gray-100 dark:hover:bg-gray-700 transition-colors">
                          <input type="checkbox" checked={(clinicalData.bad_habits || []).includes(h)} onChange={e => {
                            const newHabits = e.target.checked ? [...(clinicalData.bad_habits || []), h] : (clinicalData.bad_habits || []).filter(x => x !== h);
                            setClinicalData({...clinicalData, bad_habits: newHabits});
                          }} className="w-4 h-4 text-[var(--color-accent)] rounded border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-700 focus:ring-[var(--color-accent)]" />
                          <span className="text-sm font-medium text-gray-700 dark:text-gray-300">{h}</span>
                        </label>
                      ))}
                    </div>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-gray-500 dark:text-gray-400 mb-1.5">Riwayat Sosial</label>
                    <div className="grid grid-cols-2 gap-3 mt-2">
                      {['Merokok', 'Alkohol', 'Kopi/Teh Berlebih', 'Pola Makan Manis'].map(s => (
                        <label key={s} className="flex items-center gap-2 cursor-pointer bg-gray-50/50 dark:bg-gray-800/30 px-3 py-2 rounded-lg hover:bg-gray-100 dark:hover:bg-gray-700 transition-colors">
                          <input type="checkbox" checked={(clinicalData.social_history || []).includes(s)} onChange={e => {
                            const newSocial = e.target.checked ? [...(clinicalData.social_history || []), s] : (clinicalData.social_history || []).filter(x => x !== s);
                            setClinicalData({...clinicalData, social_history: newSocial});
                          }} className="w-4 h-4 text-[var(--color-accent)] rounded border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-700 focus:ring-[var(--color-accent)]" />
                          <span className="text-sm font-medium text-gray-700 dark:text-gray-300">{s}</span>
                        </label>
                      ))}
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  <div>
                    <label className="block text-xs font-semibold text-gray-500 dark:text-gray-400 mb-1.5">Lain-lain</label>
                    <textarea 
                      value={clinicalData.other_notes || ''} 
                      onChange={e => setClinicalData({...clinicalData, other_notes: e.target.value})} 
                      className="glass-input w-full px-4 py-2.5 rounded-xl resize-none h-20" 
                      placeholder="Catatan klinis lainnya..." 
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-gray-500 dark:text-gray-400 mb-1.5">Keterangan</label>
                    <textarea 
                      value={clinicalData.remarks || ''} 
                      onChange={e => setClinicalData({...clinicalData, remarks: e.target.value})} 
                      className="glass-input w-full px-4 py-2.5 rounded-xl resize-none h-20" 
                      placeholder="Keterangan tambahan..." 
                    />
                  </div>
                </div>
              </div>
            </div>

            {/* Pemeriksaan Extra Oral */}
            <div className="glass-panel overflow-hidden mb-6 break-inside-avoid">
              <div className="px-6 py-4 border-b border-gray-100 dark:border-gray-800 bg-gray-50/50 dark:bg-gray-800/30">
                <h3 className="font-semibold text-lg text-gray-900 dark:text-white">Pemeriksaan Ekstra Oral</h3>
              </div>
              <div className="p-6 space-y-6">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  <div>
                    <label className="block text-xs font-semibold text-gray-500 dark:text-gray-400 mb-1.5">Wajah</label>
                    <div className="flex flex-wrap gap-4 mt-2">
                      {['simetri', 'asimetri', 'ada_kelainan'].map(v => (
                        <label key={v} className="flex items-center gap-2 cursor-pointer">
                          <input type="radio" name="eo_wajah" value={v} checked={ekstraOralData.wajah === v} onChange={() => setEkstraOralData(prev => ({ ...prev, wajah: v }))} className="w-4 h-4 text-[var(--color-accent)] bg-white dark:bg-gray-700 border-gray-300 dark:border-gray-600 focus:ring-[var(--color-accent)]" />
                          <span className="text-sm capitalize font-medium text-gray-700 dark:text-gray-300">{v.replace('_', ' ')}</span>
                        </label>
                      ))}
                    </div>
                    {ekstraOralData.wajah === 'ada_kelainan' && (
                      <input type="text" aria-label="Keterangan kelainan wajah" value={ekstraOralData.wajah_keterangan || ''} onChange={e => setEkstraOralData(prev => ({ ...prev, wajah_keterangan: e.target.value }))} className="glass-input w-full px-4 py-2.5 rounded-xl mt-3" placeholder="Sebutkan kelainan..." />
                    )}
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-gray-500 dark:text-gray-400 mb-1.5">Bibir</label>
                    <div className="flex flex-wrap gap-4 mt-2">
                      {['sehat', 'ada_kelainan'].map(v => (
                        <label key={v} className="flex items-center gap-2 cursor-pointer">
                          <input type="radio" name="eo_bibir" value={v} checked={ekstraOralData.bibir === v} onChange={() => setEkstraOralData(prev => ({ ...prev, bibir: v }))} className="w-4 h-4 text-[var(--color-accent)] bg-white dark:bg-gray-700 border-gray-300 dark:border-gray-600 focus:ring-[var(--color-accent)]" />
                          <span className="text-sm capitalize font-medium text-gray-700 dark:text-gray-300">{v.replace('_', ' ')}</span>
                        </label>
                      ))}
                    </div>
                    {ekstraOralData.bibir === 'ada_kelainan' && (
                      <input type="text" aria-label="Keterangan kelainan bibir" value={ekstraOralData.bibir_keterangan || ''} onChange={e => setEkstraOralData(prev => ({ ...prev, bibir_keterangan: e.target.value }))} className="glass-input w-full px-4 py-2.5 rounded-xl mt-3" placeholder="Sebutkan kelainan..." />
                    )}
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  <div>
                    <label className="block text-xs font-semibold text-gray-500 dark:text-gray-400 mb-1.5">KGB Submandibula Kanan</label>
                    <div className="flex gap-4 mt-2 mb-3">
                      {['tidak_teraba', 'teraba'].map(v => (
                        <label key={v} className="flex items-center gap-2 cursor-pointer">
                          <input type="radio" name="kgb_kanan" value={v} checked={ekstraOralData.kgb_kanan === v} onChange={() => setEkstraOralData(prev => ({ ...prev, kgb_kanan: v }))} className="w-4 h-4 text-[var(--color-accent)] bg-white dark:bg-gray-700 border-gray-300 dark:border-gray-600 focus:ring-[var(--color-accent)]" />
                          <span className="text-sm capitalize font-medium text-gray-700 dark:text-gray-300">{v.replace('_', ' ')}</span>
                        </label>
                      ))}
                    </div>
                    {ekstraOralData.kgb_kanan === 'teraba' && (
                      <div className="flex gap-4 bg-gray-50/50 dark:bg-gray-800/30 p-3 rounded-xl border border-gray-100 dark:border-gray-800">
                        <select aria-label="Konsistensi KGB Kanan" value={ekstraOralData.kgb_kanan_konsistensi || ''} onChange={e => setEkstraOralData(prev => ({ ...prev, kgb_kanan_konsistensi: e.target.value }))} className="glass-input w-full px-3 py-2 rounded-lg text-sm appearance-none flex-1">
                          <option value="">Konsistensi...</option>
                          <option value="lunak">Lunak</option>
                          <option value="kenyal">Kenyal</option>
                          <option value="keras">Keras</option>
                        </select>
                        <select aria-label="Rasa Sakit KGB Kanan" value={ekstraOralData.kgb_kanan_sakit || ''} onChange={e => setEkstraOralData(prev => ({ ...prev, kgb_kanan_sakit: e.target.value }))} className="glass-input w-full px-3 py-2 rounded-lg text-sm appearance-none flex-1">
                          <option value="">Rasa Sakit...</option>
                          <option value="sakit">Sakit</option>
                          <option value="tidak_sakit">Tidak Sakit</option>
                        </select>
                      </div>
                    )}
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-gray-500 dark:text-gray-400 mb-1.5">KGB Submandibula Kiri</label>
                    <div className="flex gap-4 mt-2 mb-3">
                      {['tidak_teraba', 'teraba'].map(v => (
                        <label key={v} className="flex items-center gap-2 cursor-pointer">
                          <input type="radio" name="kgb_kiri" value={v} checked={ekstraOralData.kgb_kiri === v} onChange={() => setEkstraOralData(prev => ({ ...prev, kgb_kiri: v }))} className="w-4 h-4 text-[var(--color-accent)] bg-white dark:bg-gray-700 border-gray-300 dark:border-gray-600 focus:ring-[var(--color-accent)]" />
                          <span className="text-sm capitalize font-medium text-gray-700 dark:text-gray-300">{v.replace('_', ' ')}</span>
                        </label>
                      ))}
                    </div>
                    {ekstraOralData.kgb_kiri === 'teraba' && (
                      <div className="flex gap-4 bg-gray-50/50 dark:bg-gray-800/30 p-3 rounded-xl border border-gray-100 dark:border-gray-800">
                        <select aria-label="Konsistensi KGB Kiri" value={ekstraOralData.kgb_kiri_konsistensi || ''} onChange={e => setEkstraOralData(prev => ({ ...prev, kgb_kiri_konsistensi: e.target.value }))} className="glass-input w-full px-3 py-2 rounded-lg text-sm appearance-none flex-1">
                          <option value="">Konsistensi...</option>
                          <option value="lunak">Lunak</option>
                          <option value="kenyal">Kenyal</option>
                          <option value="keras">Keras</option>
                        </select>
                        <select aria-label="Rasa Sakit KGB Kiri" value={ekstraOralData.kgb_kiri_sakit || ''} onChange={e => setEkstraOralData(prev => ({ ...prev, kgb_kiri_sakit: e.target.value }))} className="glass-input w-full px-3 py-2 rounded-lg text-sm appearance-none flex-1">
                          <option value="">Rasa Sakit...</option>
                          <option value="sakit">Sakit</option>
                          <option value="tidak_sakit">Tidak Sakit</option>
                        </select>
                      </div>
                    )}
                  </div>
                </div>

                <div>
                  <label htmlFor="eo-kelenjar-lainnya" className="block text-xs font-semibold text-gray-500 dark:text-gray-400 mb-1.5">Kelenjar Lainnya</label>
                  <input id="eo-kelenjar-lainnya" type="text" value={ekstraOralData.kelenjar_lainnya || ''} onChange={e => setEkstraOralData(prev => ({ ...prev, kelenjar_lainnya: e.target.value }))} className="glass-input w-full px-4 py-2.5 rounded-xl" placeholder="Kelenjar lainnya..." />
                </div>
                <div>
                  <label htmlFor="eo-kelainan-lainnya" className="block text-xs font-semibold text-gray-500 dark:text-gray-400 mb-1.5">Kelainan Lainnya</label>
                  <textarea id="eo-kelainan-lainnya" value={ekstraOralData.keterangan || ''} onChange={e => setEkstraOralData(prev => ({ ...prev, keterangan: e.target.value }))} className="glass-input w-full px-4 py-2.5 rounded-xl resize-none h-24" placeholder="Kelainan ekstra oral lainnya..." />
                </div>
              </div>
            </div>

            {/* Keadaan Umum (Vital Signs Inputs) */}
            <div className="glass-panel overflow-hidden mb-6 break-inside-avoid">
              <div className="px-6 py-4 border-b border-gray-100 dark:border-gray-800 bg-gray-50/50 dark:bg-gray-800/30 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
                <h3 className="font-semibold text-lg text-gray-900 dark:text-white">Keadaan Umum (Tanda Vital)</h3>
                {tandaVitalHistory.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setShowTandaVitalHistory(prev => !prev)}
                    className="text-xs font-semibold text-[var(--color-accent)] hover:underline self-start sm:self-auto no-print"
                  >
                    Riwayat (5 terakhir)
                  </button>
                )}
              </div>
              <div className="p-6 space-y-5">
                {tandaVitalHistory.length > 0 && (
                  <div className="rounded-xl bg-gray-50/80 dark:bg-gray-800/40 border border-gray-100 dark:border-gray-800 px-4 py-3 text-xs text-gray-600 dark:text-gray-300 space-y-2">
                    <p className="font-medium">
                      <span className="font-semibold text-gray-800 dark:text-gray-100">Pengukuran terakhir:</span>{' '}
                      {formatRingkasanTandaVital(tandaVitalHistory[0])}
                    </p>
                    {showTandaVitalHistory && (
                      <ul className="pt-2 border-t border-gray-200/70 dark:border-gray-700/70 space-y-1">
                        {tandaVitalHistory.slice(0, 5).map((row, idx) => (
                          <li key={row.id || idx} className="text-xs text-gray-500 dark:text-gray-400">
                            {idx + 1}. {formatRingkasanTandaVital(row)}
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                )}
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-5">
                  <div>
                    <label className="block text-xs font-semibold text-gray-500 dark:text-gray-400 mb-1.5">Tekanan Darah (mmHg)</label>
                    <div className="flex items-center gap-2">
                      <input
                        id="tv-sistol"
                        type="number"
                        min="40"
                        max="300"
                        aria-label="Sistol"
                        value={tandaVitalForm.sistol}
                        onChange={e => setTandaVitalForm(prev => ({ ...prev, sistol: e.target.value }))}
                        className={`glass-input w-full px-3 py-2.5 rounded-xl ${validationErrors.tandaVital?.sistol ? 'border-rose-500 border-2' : ''}`}
                        placeholder="Sistol (120)"
                      />
                      <span className="text-gray-400 font-semibold">/</span>
                      <input
                        id="tv-diastol"
                        type="number"
                        min="20"
                        max="200"
                        aria-label="Diastol"
                        value={tandaVitalForm.diastol}
                        onChange={e => setTandaVitalForm(prev => ({ ...prev, diastol: e.target.value }))}
                        className={`glass-input w-full px-3 py-2.5 rounded-xl ${validationErrors.tandaVital?.diastol ? 'border-rose-500 border-2' : ''}`}
                        placeholder="Diastol (80)"
                      />
                    </div>
                    <CatatanTandaVital galat={validationErrors.tandaVital?.tekanan_darah} catatan={tvTidakNormal.tekanan_darah} />
                    {(validationErrors.tandaVital?.tekanan_darah || validationErrors.tandaVital?.sistol || validationErrors.tandaVital?.diastol) && (
                      <p className="text-rose-500 text-xs mt-1 font-medium">
                        {validationErrors.tandaVital.tekanan_darah || validationErrors.tandaVital.sistol || validationErrors.tandaVital.diastol}
                      </p>
                    )}
                  </div>
                  <div>
                    <label htmlFor="tv-nadi" className="block text-xs font-semibold text-gray-500 dark:text-gray-400 mb-1.5">Nadi (x/mnt)</label>
                    <input
                      id="tv-nadi"
                      type="number"
                      min="20"
                      max="250"
                      value={tandaVitalForm.nadi}
                      onChange={e => setTandaVitalForm(prev => ({ ...prev, nadi: e.target.value }))}
                      className={`glass-input w-full px-4 py-2.5 rounded-xl ${validationErrors.tandaVital?.nadi ? 'border-rose-500 border-2' : ''}`}
                      placeholder="78"
                    />
                    <CatatanTandaVital galat={validationErrors.tandaVital?.nadi} catatan={tvTidakNormal.nadi} />
                    {validationErrors.tandaVital?.nadi && (
                      <p className="text-rose-500 text-xs mt-1 font-medium">{validationErrors.tandaVital.nadi}</p>
                    )}
                  </div>
                  <div>
                    <label htmlFor="tv-pernapasan" className="block text-xs font-semibold text-gray-500 dark:text-gray-400 mb-1.5">Pernapasan (x/mnt)</label>
                    <input
                      id="tv-pernapasan"
                      type="number"
                      min="4"
                      max="80"
                      value={tandaVitalForm.pernapasan}
                      onChange={e => setTandaVitalForm(prev => ({ ...prev, pernapasan: e.target.value }))}
                      className={`glass-input w-full px-4 py-2.5 rounded-xl ${validationErrors.tandaVital?.pernapasan ? 'border-rose-500 border-2' : ''}`}
                      placeholder="18"
                    />
                    <CatatanTandaVital galat={validationErrors.tandaVital?.pernapasan} catatan={tvTidakNormal.pernapasan} />
                    {validationErrors.tandaVital?.pernapasan && (
                      <p className="text-rose-500 text-xs mt-1 font-medium">{validationErrors.tandaVital.pernapasan}</p>
                    )}
                  </div>
                  <div>
                    <label htmlFor="tv-suhu" className="block text-xs font-semibold text-gray-500 dark:text-gray-400 mb-1.5">Suhu (°C)</label>
                    <input
                      id="tv-suhu"
                      type="number"
                      step="0.1"
                      min="30"
                      max="45"
                      value={tandaVitalForm.suhu}
                      onChange={e => setTandaVitalForm(prev => ({ ...prev, suhu: e.target.value }))}
                      className={`glass-input w-full px-4 py-2.5 rounded-xl ${validationErrors.tandaVital?.suhu ? 'border-rose-500 border-2' : ''}`}
                      placeholder="36.6"
                    />
                    <CatatanTandaVital galat={validationErrors.tandaVital?.suhu} catatan={tvTidakNormal.suhu} />
                    {validationErrors.tandaVital?.suhu && (
                      <p className="text-rose-500 text-xs mt-1 font-medium">{validationErrors.tandaVital.suhu}</p>
                    )}
                  </div>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-5 pt-2">
                  <div>
                    <label htmlFor="tv-kesadaran" className="block text-xs font-semibold text-gray-500 dark:text-gray-400 mb-1.5">
                      Tingkat Kesadaran (EWS)
                    </label>
                    <select
                      id="tv-kesadaran"
                      value={tandaVitalForm.kesadaran ?? ''}
                      onChange={e => setTandaVitalForm(prev => ({ ...prev, kesadaran: e.target.value }))}
                      className={`glass-input w-full px-4 py-2.5 rounded-xl text-sm ${validationErrors.tandaVital?.kesadaran ? 'border-rose-500 border-2' : ''}`}
                    >
                      <option value="">-- Pilih --</option>
                      {KESADARAN_EWS_OPTIONS.map((opt) => (
                        <option key={opt.value} value={String(opt.value)}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                    {validationErrors.tandaVital?.kesadaran && (
                      <p className="text-rose-500 text-xs mt-1 font-medium">{validationErrors.tandaVital.kesadaran}</p>
                    )}
                  </div>
                </div>
              </div>
            </div>

            {/* Keadaan Umum Intra Oral */}
            <div className="glass-panel overflow-hidden mb-6 break-inside-avoid">
              <div className="px-6 py-4 border-b border-gray-100 dark:border-gray-800 bg-gray-50/50 dark:bg-gray-800/30">
                <h3 className="font-semibold text-lg text-gray-900 dark:text-white">Keadaan Umum Intra Oral</h3>
              </div>
              <div className="p-6 space-y-5">
                
                {[
                  { key: 'debri', regioKey: 'debri_regio', label: 'Debri' },
                  { key: 'plak', regioKey: 'plak_regio', label: 'Plak' },
                  { key: 'kalkulus', regioKey: 'kalkulus_regio', label: 'Kalkulus' },
                  { key: 'perdarahan_papila', regioKey: 'perdarahan_papila_regio', label: 'Perdarahan Papila' },
                  { key: 'risiko_karies', regioKey: 'risiko_karies_regio', label: 'Risiko Karies' },
                  { key: 'kelainan_gigi_geligi', regioKey: 'kelainan_gigi_geligi_keterangan', label: 'Kelainan Gigi' },
                  { key: 'lain_lain', regioKey: 'lain_lain_regio', label: 'Lain Lain' },
                ].map(({ key, regioKey, label }) => (
                  <div key={key} className="grid grid-cols-1 md:grid-cols-12 gap-4 items-center">
                    <label className="block text-sm font-semibold text-gray-700 dark:text-gray-300 md:col-span-3">{label}</label>
                    <div className="md:col-span-4 flex gap-6">
                      {['tidak_ada', 'ada'].map(v => (
                        <label key={v} className="flex items-center gap-2 cursor-pointer">
                          <input type="radio" name={`io_${key}`} value={v} checked={intraOralData[key] === v} onChange={() => setIntraOralData(prev => ({ ...prev, [key]: v }))} className="w-4 h-4 text-[var(--color-accent)] bg-white dark:bg-gray-700 border-gray-300 dark:border-gray-600 focus:ring-[var(--color-accent)]" />
                          <span className="text-sm capitalize font-medium text-gray-700 dark:text-gray-300">{v.replace(/_/g, ' ')}</span>
                        </label>
                      ))}
                    </div>
                    {intraOralData[key] === 'ada' && (
                      <div className="md:col-span-5 flex items-center gap-3">
                        <span className="text-sm font-medium text-gray-500 dark:text-gray-400">Regio:</span>
                        <input type="text" aria-label={`Regio ${label}`} value={intraOralData[regioKey] || ''} onChange={e => setIntraOralData(prev => ({ ...prev, [regioKey]: e.target.value }))} className="glass-input w-full px-3 py-1.5 rounded-lg text-sm flex-1" />
                      </div>
                    )}
                  </div>
                ))}

                <div className="grid grid-cols-1 md:grid-cols-2 gap-6 pt-5 mt-2 border-t border-gray-100 dark:border-gray-800">
                  <div>
                    <label htmlFor="io-ph-plak" className="block text-xs font-semibold text-gray-500 dark:text-gray-400 mb-1.5">pH Plak</label>
                    <input id="io-ph-plak" type="text" value={intraOralData.ph_plak || ''} onChange={e => setIntraOralData(prev => ({ ...prev, ph_plak: e.target.value }))} className="glass-input w-full px-4 py-2.5 rounded-xl" />
                  </div>
                  <div>
                    <label htmlFor="io-ph-saliva" className="block text-xs font-semibold text-gray-500 dark:text-gray-400 mb-1.5">pH Saliva</label>
                    <input id="io-ph-saliva" type="text" value={intraOralData.ph_saliva || ''} onChange={e => setIntraOralData(prev => ({ ...prev, ph_saliva: e.target.value }))} className="glass-input w-full px-4 py-2.5 rounded-xl" />
                  </div>
                </div>

                <div className="pt-5 mt-2 border-t border-gray-100 dark:border-gray-800 space-y-5">
                  {['gingiva', 'mukosa', 'palatum', 'lidah', 'dasar_mulut'].map(f => (
                    <div key={f} className="grid grid-cols-1 md:grid-cols-12 gap-4 items-center">
                      <label className="block text-sm font-semibold text-gray-700 dark:text-gray-300 md:col-span-3 capitalize">{f.replace(/_/g, ' ')}</label>
                      <div className="md:col-span-4 flex gap-6">
                        {['sehat', 'ada_kelainan'].map(v => (
                          <label key={v} className="flex items-center gap-2 cursor-pointer">
                            <input type="radio" name={`io_${f}`} value={v} checked={intraOralData[f] === v} onChange={() => setIntraOralData(prev => ({ ...prev, [f]: v }))} className="w-4 h-4 text-[var(--color-accent)] bg-white dark:bg-gray-700 border-gray-300 dark:border-gray-600 focus:ring-[var(--color-accent)]" />
                            <span className="text-sm capitalize font-medium text-gray-700 dark:text-gray-300">{v.replace(/_/g, ' ')}</span>
                          </label>
                        ))}
                      </div>
                      {intraOralData[f] === 'ada_kelainan' && (
                        <div className="md:col-span-5 flex items-center gap-3">
                           <span className="text-sm font-medium text-gray-500 dark:text-gray-400">Keterangan:</span>
                           <input type="text" aria-label={`Keterangan ${f.replace(/_/g, ' ')}`} value={intraOralData[`${f}_keterangan`] || ''} onChange={e => setIntraOralData(prev => ({ ...prev, [`${f}_keterangan`]: e.target.value }))} className="glass-input w-full px-3 py-1.5 rounded-lg text-sm flex-1" />
                        </div>
                      )}
                    </div>
                  ))}
                </div>

                <div className="pt-5 mt-2 border-t border-gray-100 dark:border-gray-800">
                  <label className="block text-xs font-semibold text-gray-500 dark:text-gray-400 mb-1.5">Hubungan Rahang</label>
                  <div className="flex flex-wrap gap-6 mt-2">
                    {['ortognati', 'retrognati', 'prognati', 'ada_kelainan_lain'].map(v => (
                      <label key={v} className="flex items-center gap-2 cursor-pointer">
                        <input type="radio" name="io_rahang" value={v} checked={intraOralData.hubungan_rahang === v} onChange={() => setIntraOralData(prev => ({ ...prev, hubungan_rahang: v }))} className="w-4 h-4 text-[var(--color-accent)] bg-white dark:bg-gray-700 border-gray-300 dark:border-gray-600 focus:ring-[var(--color-accent)]" />
                        <span className="text-sm capitalize font-medium text-gray-700 dark:text-gray-300">{v.replace(/_/g, ' ')}</span>
                      </label>
                    ))}
                  </div>
                  {intraOralData.hubungan_rahang === 'ada_kelainan_lain' && (
                    <input type="text" aria-label="Keterangan hubungan rahang lain" value={intraOralData.hubungan_rahang_lain || ''} onChange={e => setIntraOralData(prev => ({ ...prev, hubungan_rahang_lain: e.target.value }))} className="glass-input w-full px-4 py-2.5 rounded-xl mt-4" placeholder="Sebutkan..." />
                  )}
                </div>
              </div>
            </div>

            {/* Pemeriksaan Periodontal & OHIS */}
            <div className="glass-panel overflow-hidden mb-6 break-inside-avoid">
              <div className="px-6 py-4 border-b border-gray-100 dark:border-gray-800 bg-gray-50/50 dark:bg-gray-800/30">
                <h3 className="font-semibold text-lg text-gray-900 dark:text-white">Pemeriksaan Periodontal & OHIS</h3>
              </div>
              <div className="p-6 space-y-6">
                
                {/* OHIS Grid */}
                <div>
                  <h4 className="text-xs font-semibold text-gray-500 dark:text-gray-400 mb-4">Skor Debris & Kalkulus (Gigi Indeks: 16, 11, 26, 46, 31, 36)</h4>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                    {/* Debris Section */}
                    <div className="bg-gray-50/50 dark:bg-gray-800/20 p-4 rounded-2xl border border-gray-100 dark:border-gray-800 space-y-3">
                      <h5 className="text-sm font-semibold text-gray-800 dark:text-gray-200 flex justify-between items-center">
                        <span>Debris Score</span>
                        <span className="text-xs bg-[var(--color-accent)]/10 dark:bg-[var(--color-accent)]/20 text-[var(--color-accent)] px-2 py-0.5 rounded-full font-mono">DI: {getOhisCalculation(ohisSubscores).di}</span>
                      </h5>
                      <div className="grid grid-cols-6 gap-2">
                        {['16', '11', '26', '46', '31', '36'].map(tooth => (
                          <div key={tooth} className="text-center">
                            <label className="block text-xs font-semibold text-gray-500 dark:text-gray-400 mb-1">{tooth}</label>
                            <select
                              value={ohisSubscores.debris[tooth] || 0}
                              onChange={e => handleOhisChange('debris', tooth, e.target.value)}
                              className="glass-input w-full px-2 py-1.5 rounded-lg text-xs font-mono text-center bg-white dark:bg-gray-900 border-gray-200 dark:border-gray-750"
                            >
                              <option value="0">0</option>
                              <option value="1">1</option>
                              <option value="2">2</option>
                              <option value="3">3</option>
                            </select>
                          </div>
                        ))}
                      </div>
                    </div>

                    {/* Calculus Section */}
                    <div className="bg-gray-50/50 dark:bg-gray-800/20 p-4 rounded-2xl border border-gray-100 dark:border-gray-800 space-y-3">
                      <h5 className="text-sm font-semibold text-gray-800 dark:text-gray-200 flex justify-between items-center">
                        <span>Calculus Score</span>
                        <span className="text-xs bg-[var(--color-accent)]/10 text-[var(--color-accent)] px-2 py-0.5 rounded-full font-mono">CI: {getOhisCalculation(ohisSubscores).ci}</span>
                      </h5>
                      <div className="grid grid-cols-6 gap-2">
                        {['16', '11', '26', '46', '31', '36'].map(tooth => (
                          <div key={tooth} className="text-center">
                            <label className="block text-xs font-semibold text-gray-500 dark:text-gray-400 mb-1">{tooth}</label>
                            <select
                              value={ohisSubscores.calculus[tooth] || 0}
                              onChange={e => handleOhisChange('calculus', tooth, e.target.value)}
                              className="glass-input w-full px-2 py-1.5 rounded-lg text-xs font-mono text-center bg-white dark:bg-gray-900 border-gray-200 dark:border-gray-750"
                            >
                              <option value="0">0</option>
                              <option value="1">1</option>
                              <option value="2">2</option>
                              <option value="3">3</option>
                            </select>
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>
                  
                  {/* Calculation Result */}
                  <div className="mt-4 p-4 bg-emerald-50 dark:bg-emerald-500/10 border border-emerald-100 dark:border-emerald-500/20 rounded-2xl flex justify-between items-center">
                    <div>
                      <h5 className="text-xs font-semibold text-emerald-800 dark:text-emerald-300">Hasil Penghitungan OHIS</h5>
                      <p className="text-xs text-emerald-700 dark:text-emerald-400/80 mt-0.5">OhiS = Debris Index (DI) + Calculus Index (CI)</p>
                    </div>
                    <div className="text-right">
                      <span className="text-lg font-semibold text-emerald-800 dark:text-emerald-300 font-mono">
                        {getOhisCalculation(ohisSubscores).ohis}
                      </span>
                      <span className={`ml-2 px-2.5 py-1 text-xs font-semibold rounded-full ${
                        getOhisCalculation(ohisSubscores).category === 'Baik' ? 'bg-green-100 text-green-800 dark:bg-green-900/20 dark:text-green-400' :
                        getOhisCalculation(ohisSubscores).category === 'Sedang' ? 'bg-amber-100 text-amber-800 dark:bg-amber-900/20 dark:text-amber-400' :
                        'bg-red-100 text-red-800 dark:bg-red-900/20 dark:text-red-400'
                      }`}>
                        {getOhisCalculation(ohisSubscores).category}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Periodontal Metrics Grid */}
                <div className="pt-6 border-t border-gray-100 dark:border-gray-800">
                  <h4 className="text-xs font-semibold text-gray-500 dark:text-gray-400 mb-4">Parameter Periodontal Lainnya</h4>
                  <div className="grid grid-cols-2 md:grid-cols-4 gap-4 text-sm">
                    <div>
                      <label className="block text-xs font-semibold text-gray-500 dark:text-gray-400 mb-1.5">Plak Indeks</label>
                      <input type="text" value={periodontalData.plakIndeks || ''} onChange={e => setPeriodontalData({...periodontalData, plakIndeks: e.target.value})} className="glass-input w-full px-3 py-2 rounded-xl text-sm" placeholder="%" />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-gray-500 dark:text-gray-400 mb-1.5">BOP (Bleeding on Probing)</label>
                      <input type="text" value={periodontalData.bop || ''} onChange={e => setPeriodontalData({...periodontalData, bop: e.target.value})} className="glass-input w-full px-3 py-2 rounded-xl text-sm" placeholder="%" />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-gray-500 dark:text-gray-400 mb-1.5">Mobility (Goyang Gigi)</label>
                      <input type="text" value={periodontalData.mobility || ''} onChange={e => setPeriodontalData({...periodontalData, mobility: e.target.value})} className="glass-input w-full px-3 py-2 rounded-xl text-sm" placeholder="Regio / derajat..." />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-gray-500 dark:text-gray-400 mb-1.5">Pocket Depth</label>
                      <input type="text" value={periodontalData.pocketDepth || ''} onChange={e => setPeriodontalData({...periodontalData, pocketDepth: e.target.value})} className="glass-input w-full px-3 py-2 rounded-xl text-sm" placeholder="mm..." />
                    </div>
                  </div>
                  
                  <div className="grid grid-cols-2 md:grid-cols-4 gap-4 text-sm mt-4">
                    <div>
                      <label className="block text-xs font-semibold text-gray-500 dark:text-gray-400 mb-1.5">Keterlibatan Furkasi</label>
                      <input type="text" value={periodontalData.furkasi || ''} onChange={e => setPeriodontalData({...periodontalData, furkasi: e.target.value})} className="glass-input w-full px-3 py-2 rounded-xl text-sm" placeholder="Kelas..." />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-gray-500 dark:text-gray-400 mb-1.5">Resesi Gingiva</label>
                      <input type="text" value={periodontalData.resesiGingiva || ''} onChange={e => setPeriodontalData({...periodontalData, resesiGingiva: e.target.value})} className="glass-input w-full px-3 py-2 rounded-xl text-sm" placeholder="mm..." />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-gray-500 dark:text-gray-400 mb-1.5">Kondisi Gingiva</label>
                      <input type="text" value={periodontalData.kondisiGingiva || ''} onChange={e => setPeriodontalData({...periodontalData, kondisiGingiva: e.target.value})} className="glass-input w-full px-3 py-2 rounded-xl text-sm" placeholder="Warna, konsistensi..." />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-gray-500 dark:text-gray-400 mb-1.5">Kondisi Mukosa</label>
                      <input type="text" value={periodontalData.kondisiMukosa || ''} onChange={e => setPeriodontalData({...periodontalData, kondisiMukosa: e.target.value})} className="glass-input w-full px-3 py-2 rounded-xl text-sm" placeholder="Keterangan..." />
                    </div>
                  </div>
                </div>
                
              </div>
            </div>

          {/* ═════════════════════════════════════════════════════════════════
              TAB 2: ODONTOGRAM & DIAGNOSIS (Always printed in serial print outs)
              ═════════════════════════════════════════════════════════════════ */}
            {/* Odontogram Section */}
            <div className="glass-panel overflow-hidden mb-6 break-inside-avoid">
              <div className="px-6 py-4 border-b border-gray-100 dark:border-gray-800 bg-gray-50/50 dark:bg-gray-800/30 flex justify-between items-center flex-wrap gap-4">
                <h3 className="font-semibold text-lg text-gray-900 dark:text-white">Odontogram Anak & Dewasa</h3>
                <div className="flex gap-2">
                  <button onClick={() => setConfirmDialog({ isOpen: true, action: 'clearAllTooth', data: null })} className="px-3 py-1.5 bg-rose-50 text-rose-600 hover:bg-rose-100 dark:bg-rose-500/10 dark:text-rose-400 dark:hover:bg-rose-500/20 text-xs font-semibold rounded-lg transition-colors border border-transparent hover:border-rose-200 dark:hover:border-rose-800 no-print">Reset Semua Gigi</button>
                  <button onClick={() => setShowLegend(true)} className="px-3 py-1.5 bg-[var(--color-accent)]/10 text-[var(--color-accent)] hover:bg-[var(--color-accent)]/20 dark:bg-[var(--color-accent)]/10 dark:text-[var(--color-accent)] dark:hover:bg-[var(--color-accent)]/20 text-xs font-semibold rounded-lg transition-colors border border-transparent hover:border-[var(--color-accent)]/20 dark:hover:border-gray-800 no-print">Bantuan Simbol</button>
                </div>
              </div>
              <div className="p-4 sm:p-6 bg-white dark:bg-gray-900 overflow-x-auto touch-pan-x scrollbar-hide">
                <Odontogram 
                  conditions={toothConditions} 
                  onChange={(newData) => setToothConditions(newData)} 
                  onClear={clearTooth} 
                />
              </div>
              <div className="px-6 py-4 border-t border-gray-100 dark:border-gray-800 bg-gray-50/50 dark:bg-gray-800/30">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  <div>
                    <label className="block text-xs font-semibold text-gray-500 dark:text-gray-400 mb-1.5">Relasi Molar Kanan</label>
                    <div className="flex gap-4 mt-1">
                      {['kls1','kls2','kls3'].map(v => (
                        <label key={v} className="flex items-center gap-2 text-sm cursor-pointer hover:bg-gray-200 dark:hover:bg-gray-700 px-2 py-1 rounded transition-colors">
                          <input type="radio" className="w-4 h-4 text-[var(--color-accent)] border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-700 focus:ring-[var(--color-accent)]" name="relasi_kanan" value={v} checked={odontogramMeta.relasi_molar_kanan === v} onChange={e => setOdontogramMeta(p => ({...p, relasi_molar_kanan: e.target.value}))}/>
                          <span className="font-medium text-gray-700 dark:text-gray-300">{v === 'kls1' ? 'Kelas I' : v === 'kls2' ? 'Kelas II' : 'Kelas III'}</span>
                        </label>
                      ))}
                    </div>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-gray-500 dark:text-gray-400 mb-1.5">Relasi Molar Kiri</label>
                    <div className="flex gap-4 mt-1">
                      {['kls1','kls2','kls3'].map(v => (
                        <label key={v} className="flex items-center gap-2 text-sm cursor-pointer hover:bg-gray-200 dark:hover:bg-gray-700 px-2 py-1 rounded transition-colors">
                          <input type="radio" className="w-4 h-4 text-[var(--color-accent)] border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-700 focus:ring-[var(--color-accent)]" name="relasi_kiri" value={v} checked={odontogramMeta.relasi_molar_kiri === v} onChange={e => setOdontogramMeta(p => ({...p, relasi_molar_kiri: e.target.value}))}/>
                          <span className="font-medium text-gray-700 dark:text-gray-300">{v === 'kls1' ? 'Kelas I' : v === 'kls2' ? 'Kelas II' : 'Kelas III'}</span>
                        </label>
                      ))}
                    </div>
                  </div>
                  <div className="md:col-span-2">
                    <label className="block text-xs font-semibold text-gray-500 dark:text-gray-400 mb-1.5">Catatan Tambahan Odontogram</label>
                    <textarea 
                      value={odontogramMeta.catatan_odontogram || ''} 
                      onChange={(e) => setOdontogramMeta({...odontogramMeta, catatan_odontogram: e.target.value})} 
                      className="glass-input w-full px-4 py-2.5 rounded-xl text-sm h-16 resize-none" 
                      placeholder="Catatan khusus terkait odontogram..."
                    />
                  </div>
                </div>
              </div>
            </div>

            {/* Diagnosis & Treatment Section */}
            <DiagnosisTreatment 
              clinicalData={clinicalData}
              setClinicalData={setClinicalData}
              onDiagnosisListChange={handleDiagnosisListChange}
              onTreatmentListChange={handleTreatmentListChange}
              isLocked={isTreatmentLocked}
            />

            {/* Detail Tindakan Kunjungan (K-6: No. Gigi, Petugas, Mulai–Selesai, Alat Medis — Opsional) */}
            {(clinicalData.treatment_list || []).length > 0 && (
              <div className="glass-panel overflow-hidden mb-6 break-inside-avoid">
                <div className="px-6 py-4 border-b border-gray-100 dark:border-gray-800 bg-gray-50/50 dark:bg-gray-800/30">
                  <h3 className="font-semibold text-base text-gray-900 dark:text-white">
                    Detail Tindakan Kunjungan (No. Gigi, Petugas, Waktu & Alat Medis — Opsional)
                  </h3>
                  <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">
                    Tanggal otomatis mengikuti tanggal kunjungan. Jam selesai harus sama atau setelah jam mulai.
                  </p>
                </div>
                <div className="p-6 space-y-4">
                  {(clinicalData.treatment_list || []).map((t, idx) => (
                    <div
                      key={`${t.id || 't'}-${idx}`}
                      className="p-4 rounded-xl border border-gray-100 dark:border-gray-800 bg-gray-50/40 dark:bg-gray-800/20 space-y-3"
                    >
                      <div className="font-semibold text-sm text-gray-900 dark:text-white">
                        {idx + 1}. {t.name}
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
                        <div>
                          <label
                            htmlFor={`tindakan-gigi-${idx}`}
                            className="block text-xs font-semibold text-gray-500 dark:text-gray-400 mb-1"
                          >
                            No. Gigi
                          </label>
                          <input
                            id={`tindakan-gigi-${idx}`}
                            type="text"
                            inputMode="numeric"
                            maxLength={2}
                            value={t.tooth_number || ''}
                            onChange={(e) => updateTreatmentDetail(idx, { tooth_number: e.target.value.replace(/\D/g, '') })}
                            disabled={isTreatmentLocked || saving}
                            placeholder="Mis. 36"
                            className={`glass-input w-full px-3 py-2 rounded-lg text-sm ${
                              validationErrors.treatmentTeeth?.[idx] ? 'border-rose-500 border-2' : ''
                            }`}
                          />
                        </div>
                        <div>
                          <label
                            htmlFor={`tindakan-petugas-${idx}`}
                            className="block text-xs font-semibold text-gray-500 dark:text-gray-400 mb-1"
                          >
                            Petugas
                          </label>
                          <select
                            id={`tindakan-petugas-${idx}`}
                            value={t.petugas_id || ''}
                            onChange={(e) => updateTreatmentDetail(idx, { petugas_id: e.target.value })}
                            disabled={isTreatmentLocked || saving}
                            className="glass-input w-full px-3 py-2 rounded-lg text-sm"
                          >
                            <option value="">-- Pilih Petugas --</option>
                            {clinicStaff.map((s) => (
                              <option key={s.id} value={s.id}>
                                {s.full_name}
                              </option>
                            ))}
                          </select>
                        </div>
                        <div>
                          <label
                            htmlFor={`tindakan-mulai-${idx}`}
                            className="block text-xs font-semibold text-gray-500 dark:text-gray-400 mb-1"
                          >
                            Mulai
                          </label>
                          <input
                            id={`tindakan-mulai-${idx}`}
                            type="time"
                            value={t.mulai_jam || ''}
                            onChange={(e) => updateTreatmentDetail(idx, { mulai_jam: e.target.value })}
                            disabled={isTreatmentLocked || saving}
                            className={`glass-input w-full px-3 py-2 rounded-lg text-sm ${
                              validationErrors.treatmentTimes?.[idx] ? 'border-rose-500 border-2' : ''
                            }`}
                          />
                        </div>
                        <div>
                          <label
                            htmlFor={`tindakan-selesai-${idx}`}
                            className="block text-xs font-semibold text-gray-500 dark:text-gray-400 mb-1"
                          >
                            Selesai
                          </label>
                          <input
                            id={`tindakan-selesai-${idx}`}
                            type="time"
                            value={t.selesai_jam || ''}
                            onChange={(e) => updateTreatmentDetail(idx, { selesai_jam: e.target.value })}
                            disabled={isTreatmentLocked || saving}
                            className={`glass-input w-full px-3 py-2 rounded-lg text-sm ${
                              validationErrors.treatmentTimes?.[idx] ? 'border-rose-500 border-2' : ''
                            }`}
                          />
                        </div>
                        <div>
                          <label
                            htmlFor={`tindakan-alat-${idx}`}
                            className="block text-xs font-semibold text-gray-500 dark:text-gray-400 mb-1"
                          >
                            Alat Medis
                          </label>
                          <input
                            id={`tindakan-alat-${idx}`}
                            type="text"
                            value={t.alat_medis || ''}
                            onChange={(e) => updateTreatmentDetail(idx, { alat_medis: e.target.value })}
                            disabled={isTreatmentLocked || saving}
                            placeholder="Mis. Handpiece, scaler..."
                            className="glass-input w-full px-3 py-2 rounded-lg text-sm"
                          />
                        </div>
                      </div>
                      {validationErrors.treatmentTeeth?.[idx] && (
                        <p className="text-rose-500 text-xs font-medium">{validationErrors.treatmentTeeth[idx]}</p>
                      )}
                      {validationErrors.treatmentTimes?.[idx] && (
                        <p className="text-rose-500 text-xs font-medium">
                          {validationErrors.treatmentTimes[idx]}
                        </p>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}

            {bolehRecall && kunjunganRecall && (
              <RecallSectionRM
                tersimpan={recallTersimpan}
                draft={recallDraft}
                setDraft={setRecallDraft}
                usulan={recallUsulan}
                tanggalKunjungan={kunjunganRecall.tanggal}
                disabled={saving}
              />
            )}

          {/* ═════════════════════════════════════════════════════════════════
              TAB 3: BERKAS & RUJUKAN (Always printed in serial print outs)
              ═════════════════════════════════════════════════════════════════ */}
            {/* PATIENT MEDIA UPLOAD SECTION */}
            {simulasi ? (
              <div className="glass-panel overflow-hidden mb-6">
                <div className="px-6 py-4 border-b border-gray-100 dark:border-gray-800 bg-gray-50/50 dark:bg-gray-800/30">
                  <h3 className="font-semibold text-lg text-gray-900 dark:text-white">Media Pasien (Radiologi & Foto Klinik)</h3>
                </div>
                <p className="p-6 text-sm text-text-muted">Pada pasien sungguhan, unggah foto rontgen (periapikal, panoramik) dan foto klinis di sini. Unggahan dinonaktifkan dalam simulasi.</p>
              </div>
            ) : (
              <div data-tetap-aktif>{/* foto lama tetap bisa dibuka walau rekam medis terkunci */}
                <PatientMediaUpload
                  patientId={patientId}
                  visitId={kunjunganMedia} /* kunjungan baru: ditautkan setelah tersimpan (lihat handleSaveAll) */
                />
              </div>
            )}

            {/* Voice Input (Speech to SOAP) */}
            <div className="glass-panel overflow-hidden mb-6 break-inside-avoid">
              <div className="px-6 py-4 border-b border-gray-100 dark:border-gray-800 bg-gray-50/50 dark:bg-gray-800/30">
                <h3 className="font-semibold text-lg text-gray-900 dark:text-white">Catatan Suara Medis (Voice Dictation)</h3>
              </div>
              <div className="p-6 flex flex-col md:flex-row items-start md:items-center gap-6">
                <button onClick={isListening ? stopListening : startListening} className={`flex items-center justify-center w-40 gap-2 px-4 py-3 rounded-xl font-semibold text-white transition-all shadow-md ${isListening ? 'bg-rose-500 hover:bg-rose-600 animate-pulse' : 'bg-[var(--color-accent)] hover:bg-[var(--color-accent-secondary)]'}`}>
                  {isListening ? <MicOff size={20}/> : <Mic size={20}/>}
                  {isListening ? 'Stop Rekam' : 'Mulai Bicara'}
                </button>
                <div className="flex-1 glass-input rounded-xl p-4 min-h-[80px] w-full">
                  <p className={`text-xs font-semibold mb-2 ${isListening ? 'text-rose-500' : 'text-gray-400'}`}>{voiceStatus}</p>
                  <p className="text-sm text-gray-800 dark:text-gray-200 leading-relaxed">{transcript || <span className="text-gray-400 dark:text-gray-500 italic">Teks hasil suara akan muncul di sini...</span>}</p>
                </div>
              </div>
            </div>

            {/* SOAP Histori Kunjungan */}
            <div data-tetap-aktif className="glass-panel mb-8 break-inside-avoid print:break-before-page">
              <div className="px-6 py-4 rounded-t-[inherit] border-b border-gray-100 dark:border-gray-800 bg-gray-50/50 dark:bg-gray-800/30 flex justify-between items-center">
                <h3 className="font-semibold text-lg text-gray-900 dark:text-white flex items-center gap-2"><Calendar className="text-[var(--color-accent)]"/> Histori Kunjungan & SOAP</h3>
                <button onClick={addVisit} className="px-4 py-2 bg-[var(--color-accent)] hover:bg-[var(--color-accent-secondary)] text-white text-sm font-semibold rounded-xl flex items-center gap-1.5 transition-colors no-print"><Plus size={16}/> Tambah Kunjungan</button>
              </div>
              <div className="p-6">
                {visits.length === 0 ? (
                  <div className="keadaan-kosong text-center py-10 bg-gray-50/50 dark:bg-gray-800/30 rounded-xl border border-dashed border-gray-200 dark:border-gray-700">
                    <Calendar className="w-12 h-12 mx-auto text-gray-300 dark:text-gray-600 mb-3"/>
                    <p className="text-gray-500 dark:text-gray-400 font-medium">Belum ada catatan kunjungan</p>
                  </div>
                ) : (
                  <div className="space-y-6 border-l-2 border-[var(--color-accent)]/30 pl-6 ml-2 relative">
                    {visits.map((visit, index) => (
                      <div key={visit.id} id={`visit-card-${visit.id}`} className="relative p-6 bg-white dark:bg-gray-900 border border-gray-100 dark:border-gray-800 rounded-xl hover:border-[var(--color-accent)]/30 transition-colors shadow-sm">
                        <div className="absolute w-4 h-4 rounded-full bg-[var(--color-accent)] border-4 border-white dark:border-gray-900 -left-[33px] top-7 shadow-sm"></div>
                        <div className="flex justify-between items-center mb-5 border-b border-gray-100 dark:border-gray-800 pb-3">
                          <span className="font-semibold text-[var(--color-accent)] bg-[var(--color-accent)]/10 px-3 py-1 rounded-md text-xs">Kunjungan #{index + 1}</span>
                          <div className="flex gap-2 no-print">
                            {!(simulasi && visit._isNew) && !visit.is_locked && (
                              <button
                                type="button"
                                disabled={saving}
                                onClick={() => bukaConsent(visit)}
                                className="px-2.5 py-1 text-xs font-semibold text-teal-600 hover:bg-teal-50 dark:text-teal-400 dark:hover:bg-teal-500/10 rounded-lg transition-colors flex items-center gap-1"
                              >
                                <PenTool size={14} /> Informed Consent
                              </button>
                            )}
                            {!visit._isNew && (
                              <button
                                type="button"
                                onClick={() => handleToggleLock(visit.id, visit.is_locked)}
                                className={`px-2.5 py-1 text-xs font-semibold rounded-lg transition-colors flex items-center gap-1 ${
                                  visit.is_locked 
                                    ? 'text-emerald-600 hover:bg-emerald-50 dark:text-emerald-400 dark:hover:bg-emerald-500/10' 
                                    : 'text-gray-500 hover:bg-gray-100 dark:text-gray-400 dark:hover:bg-gray-800'
                                }`}
                              >
                                {visit.is_locked ? <><Lock size={14} /> Terkunci (Klik Buka)</> : <><Unlock size={14} /> Kunci Catatan</>}
                              </button>
                            )}
                            {!visit._isNew && (
                              <button
                                type="button"
                                onClick={() => openVersionModal(visit.id)}
                                className="px-2.5 py-1 text-xs font-semibold text-amber-600 hover:bg-amber-50 dark:text-amber-400 dark:hover:bg-amber-500/10 rounded-lg transition-colors"
                              >
                                Riwayat Versi
                              </button>
                            )}
                            {!visit._isNew && visit.prescriptions?.length > 0 && visit.prescriptions === visit._obatTersimpan && (
                              <button
                                type="button"
                                onClick={() => {
                                  if (!simulasi) catatAksesRekamMedis(patientId, 'cetak');
                                  generatePrescriptionPdf(visit, patient, userProfile, {
                                    name: clinicSettings?.clinic_name || 'Klinik Gigi',
                                    address: clinicSettings?.clinic_address || '',
                                    phone: clinicSettings?.clinic_phone || '',
                                    city: clinicSettings?.clinic_city || clinicSettings?.kota || clinicSettings?.kabupaten || '',
                                  });
                                }}
                                className="px-2.5 py-1 text-xs font-semibold text-[var(--color-accent)] hover:bg-[var(--color-accent)]/10 dark:text-[var(--color-accent)] dark:hover:bg-[var(--color-accent)]/20 rounded-lg transition-colors flex items-center gap-1"
                              >
                                <Printer size={14} /> Cetak Resep
                              </button>
                            )}
                            {visit._isNew && !visit.is_locked && (
                              <button onClick={() => deleteVisit(visit.id)} className="text-rose-500 hover:text-rose-700 hover:bg-rose-50 dark:hover:bg-rose-500/10 p-1.5 rounded-lg transition-colors" title="Hapus draf kunjungan"><Trash2 size={18}/></button>
                            )}
                          </div>
                        </div>

                        {/* SOAP Template Selector */}
                        {soapTemplates.length > 0 && !isTreatmentLocked && !visit.is_locked && (
                          <div className="mb-4 bg-[var(--color-accent)]/5 dark:bg-[var(--color-accent)]/10 p-3 rounded-xl border border-[var(--color-accent)]/10 dark:border-gray-800 flex items-center justify-between">
                            <span className="text-sm font-semibold text-[var(--color-accent)]">Gunakan Template SOAP:</span>
                            <select 
                              className="glass-input text-sm px-3 py-1.5 w-64 rounded-lg bg-white dark:bg-gray-800"
                              onChange={(e) => {
                                if(e.target.value) {
                                  applySoapTemplate(visit.id, e.target.value);
                                  e.target.value = ""; // reset select
                                }
                              }}
                              disabled={saving}
                            >
                              <option value="">-- Pilih Template Tindakan --</option>
                              {soapTemplates.map(t => (
                                <option key={t.id} value={t.id}>{t.treatment_type}{t.bawaan_perlu_ditinjau ? ' (bawaan Dentiva, periksa dulu)' : ''}</option>
                              ))}
                            </select>
                          </div>
                        )}
                        {templatDipakai && !isTreatmentLocked && !visit.is_locked && (
                          <p className="-mt-2 mb-4 text-xs text-gray-600 dark:text-gray-400">
                            Templat &quot;{templatDipakai.treatment_type}&quot; bawaan Dentiva, periksa dulu.{' '}
                            <button type="button" onClick={tandaiTemplatDitinjau} className="font-semibold text-[var(--color-accent)] hover:underline">Tandai sudah ditinjau</button>
                          </p>
                        )}

                        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-5">
                          <div>
                            <label className="block text-xs font-semibold text-gray-500 dark:text-gray-400 mb-1.5">Tanggal</label>
                            <input type="date" value={visit.tanggal_kunjungan || ''} onChange={e => updateVisit(visit.id, 'tanggal_kunjungan', e.target.value)} className="glass-input w-full px-3 py-2 rounded-lg text-sm" disabled={visit.is_locked || saving}/>
                          </div>
                          <div>
                            <AssistantStaffSelect
                              value={visit.asisten_staff_id || ''}
                              onChange={(val) => updateVisit(visit.id, 'asisten_staff_id', val)}
                              disabled={simulasi || visit.is_locked || saving}
                            />
                          </div>
                          <div>
                            <label className="block text-xs font-semibold text-gray-500 dark:text-gray-400 mb-1.5">
                              Keluhan (S) <span className="text-rose-500">*</span>
                            </label>
                            <textarea 
                              rows={2}
                              value={visit.keluhan || ''} 
                              onChange={e => updateVisit(visit.id, 'keluhan', e.target.value)} 
                              className={`glass-input w-full px-3 py-2 rounded-lg text-sm resize-y ${validationErrors.visits?.[visit.id]?.keluhan ? 'border-rose-500 ring-rose-500 focus:border-rose-500 focus:ring-rose-500 border-2' : ''}`}
                              disabled={visit.is_locked || saving}
                            />
                            {validationErrors.visits?.[visit.id]?.keluhan && (
                              <p className="text-rose-500 text-xs mt-1 font-medium">{validationErrors.visits[visit.id].keluhan}</p>
                            )}
                          </div>
                          <div>
                            <label htmlFor={`pemeriksaan-${visit.id}`} className="block text-xs font-semibold text-gray-500 dark:text-gray-400 mb-1.5">
                              Pemeriksaan (O)
                            </label>
                            <textarea
                              id={`pemeriksaan-${visit.id}`}
                              rows={2}
                              value={visit.pemeriksaan_fisik || ''}
                              onChange={e => updateVisit(visit.id, 'pemeriksaan_fisik', e.target.value)}
                              className="glass-input w-full px-3 py-2 rounded-lg text-sm resize-y"
                              disabled={visit.is_locked || saving}
                            />
                          </div>
                          <div>
                            <label className="block text-xs font-semibold text-gray-500 dark:text-gray-400 mb-1.5">
                              Diagnosa (A) <span className="text-rose-500">*</span>
                            </label>
                            <input 
                              type="text" 
                              value={visit.diagnosa || ''} 
                              onChange={e => updateVisit(visit.id, 'diagnosa', e.target.value)} 
                              className={`glass-input w-full px-3 py-2 rounded-lg text-sm ${validationErrors.visits?.[visit.id]?.diagnosa ? 'border-rose-500 ring-rose-500 focus:border-rose-500 focus:ring-rose-500 border-2' : ''}`}
                              disabled={visit.is_locked || saving}
                            />
                            {validationErrors.visits?.[visit.id]?.diagnosa && (
                              <p className="text-rose-500 text-xs mt-1 font-medium">{validationErrors.visits[visit.id].diagnosa}</p>
                            )}
                          </div>
                          <div>
                            <label className="block text-xs font-semibold text-gray-500 dark:text-gray-400 mb-1.5">
                              Terapi/Tindakan (P) <span className="text-rose-500">*</span>
                            </label>
                            <textarea
                              rows={2}
                              value={visit.terapi || ''} 
                              onChange={e => updateVisit(visit.id, 'terapi', e.target.value)} 
                              className={`glass-input w-full px-3 py-2 rounded-lg text-sm resize-y ${validationErrors.visits?.[visit.id]?.terapi ? 'border-rose-500 ring-rose-500 focus:border-rose-500 focus:ring-rose-500 border-2' : ''}`}
                              disabled={visit.is_locked || saving}
                            />
                            {validationErrors.visits?.[visit.id]?.terapi && (
                              <p className="text-rose-500 text-xs mt-1 font-medium">{validationErrors.visits[visit.id].terapi}</p>
                            )}
                          </div>
                        </div>

                        {/* Daftar Diagnosis ICD-10 Terstruktur (K-4: Awal / Primer / Sekunder) */}
                        <div className="mt-4 pt-4 border-t border-gray-100 dark:border-gray-800">
                          <div className="flex items-center justify-between gap-2 mb-2.5">
                            <div>
                              <label className="block text-xs font-semibold text-gray-600 dark:text-gray-300">
                                Daftar Diagnosis ICD-10 (Awal / Primer / Sekunder)
                              </label>
                              <p className="text-[11px] text-gray-400">
                                Diagnosis Awal opsional, Primer maksimal 1, Sekunder boleh lebih dari satu.
                              </p>
                            </div>
                            {!visit.is_locked && (
                              <button
                                type="button"
                                onClick={() => addVisitDiagnosaRow(visit.id)}
                                disabled={saving}
                                className="px-3 py-1.5 text-xs font-semibold rounded-lg bg-[var(--color-accent)]/10 text-[var(--color-accent)] hover:bg-[var(--color-accent)]/20 transition-colors flex items-center gap-1 no-print"
                              >
                                <Plus size={14} /> Tambah Diagnosis
                              </button>
                            )}
                          </div>

                          {validationErrors.visits?.[visit.id]?.daftar_diagnosa && (
                            <p className="text-rose-500 text-xs mb-2 font-medium">
                              {validationErrors.visits[visit.id].daftar_diagnosa}
                            </p>
                          )}

                          {(!visit.daftar_diagnosa || visit.daftar_diagnosa.length === 0) ? (
                            <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-500/10 border border-amber-300 dark:border-amber-500/30 text-amber-800 dark:text-amber-300 text-xs font-semibold flex items-center gap-2">
                              <AlertTriangle size={15} className="shrink-0 text-amber-600 dark:text-amber-400" />
                              <span>Wajib untuk SATUSEHAT: pilih minimal 1 diagnosis ICD-10 Primer.</span>
                            </div>
                          ) : (
                            <div className="space-y-2.5">
                              {visit.daftar_diagnosa.map((diagRow, dIdx) => (
                                <div
                                  key={`${visit.id}-diag-${dIdx}`}
                                  className="grid grid-cols-1 md:grid-cols-12 gap-2.5 items-center bg-gray-50/60 dark:bg-gray-800/30 p-2.5 rounded-xl border border-gray-100 dark:border-gray-800"
                                >
                                  <div className="md:col-span-3">
                                    <select
                                      aria-label={`Jenis diagnosis #${dIdx + 1}`}
                                      value={diagRow.jenis || 'primer'}
                                      onChange={(e) =>
                                        updateVisitDiagnosaRow(visit.id, dIdx, { jenis: e.target.value })
                                      }
                                      disabled={visit.is_locked || saving}
                                      className="glass-input w-full px-2.5 py-2 rounded-lg text-xs font-semibold"
                                    >
                                      {JENIS_DIAGNOSA_OPTIONS.map((opt) => (
                                        <option key={opt.value} value={opt.value}>
                                          {opt.label}
                                        </option>
                                      ))}
                                    </select>
                                  </div>
                                  <div className="md:col-span-5">
                                    <ICD10Picker
                                      value={diagRow.kode_icd10 || ''}
                                      onChange={(codeObj) =>
                                        updateVisitDiagnosaRow(visit.id, dIdx, {
                                          kode_icd10: codeObj?.code || '',
                                          ...(codeObj?.description && !diagRow.keterangan
                                            ? { keterangan: codeObj.description }
                                            : {}),
                                        })
                                      }
                                      disabled={visit.is_locked || saving}
                                      id={`icd10-${visit.id}-${dIdx}`}
                                    />
                                  </div>
                                  <div className="md:col-span-3">
                                    <input
                                      type="text"
                                      aria-label={`Keterangan diagnosis #${dIdx + 1}`}
                                      value={diagRow.keterangan || ''}
                                      onChange={(e) =>
                                        updateVisitDiagnosaRow(visit.id, dIdx, { keterangan: e.target.value })
                                      }
                                      disabled={visit.is_locked || saving}
                                      placeholder="Keterangan / regio..."
                                      className="glass-input w-full px-2.5 py-2 rounded-lg text-xs"
                                    />
                                  </div>
                                  <div className="md:col-span-1 flex justify-end">
                                    {!visit.is_locked && (
                                      <button
                                        type="button"
                                        onClick={() => removeVisitDiagnosaRow(visit.id, dIdx)}
                                        disabled={saving}
                                        className="p-1.5 text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-500/10 rounded-lg transition-colors no-print"
                                        title="Hapus baris diagnosis"
                                      >
                                        <Trash2 size={15} />
                                      </button>
                                    )}
                                  </div>
                                </div>
                              ))}
                            </div>
                          )}
                        </div>

                        {/* Consents List */}
                        <ConsentListItems
                          consents={consents.filter((c) => c.visit_id === visit.id)}
                          clinicSettings={clinicSettings}
                          patientId={simulasi ? null : patientId}
                        />

                        {/* Prescription Entry Component */}
                        <PrescriptionEntry
                          prescriptions={visit.prescriptions || []}
                          onChange={(newPrescriptions) => updateVisit(visit.id, 'prescriptions', newPrescriptions)}
                          patientAllergies={medicalHistory.alergi_detail}
                          disabled={visit.is_locked || saving}
                        />

                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>

        </div>
      {/* Pinned action wrapper for saving / printing */}
      {/* Sticky Bottom Actions Bar */}
      <div data-tur="rm-aksi" className="sticky bottom-6 [@media(max-height:760px)]:bottom-3 z-10 md:mr-16 flex flex-col md:flex-row justify-between items-center bg-white/80 dark:bg-gray-900/80 backdrop-blur-xl p-4 [@media(max-height:760px)]:p-2.5 rounded-2xl border border-gray-200/50 dark:border-gray-800/50 shadow-[0_8px_30px_rgb(0,0,0,0.12)] dark:shadow-[0_8px_30px_rgb(0,0,0,0.3)] print:hidden gap-4">
        <button onClick={() => (simulasi ? toast.info('Surat rujukan dibuat dari rekam medis pasien sungguhan, lalu bisa dicetak.') : setShowReferralModal(true))} className="w-full md:w-auto px-6 py-2.5 bg-[var(--color-accent)]/10 hover:bg-[var(--color-accent)]/20 dark:bg-[var(--color-accent)]/10 dark:hover:bg-[var(--color-accent)]/20 text-[var(--color-accent)] font-semibold rounded-xl flex items-center justify-center gap-2 transition-colors">
          <FileText size={18} /> Tambah Surat Rujukan
        </button>
        
        <div className="flex flex-col md:flex-row gap-3 w-full md:w-auto">
          <button onClick={handleReset} className="w-full md:w-auto px-5 py-2.5 rounded-lg border border-border bg-card text-text-primary hover:bg-background font-semibold flex items-center justify-center gap-2 transition-colors">Batal (Reset)</button>
          <button onClick={() => { if (!simulasi) catatAksesRekamMedis(patientId, 'cetak'); window.print(); }} className="w-full md:w-auto px-5 py-2.5 rounded-lg border border-border bg-card text-text-primary hover:bg-background font-semibold flex items-center justify-center gap-2 transition-colors">
            <Printer size={18} /> Cetak (PDF)
          </button>
          <button onClick={handleSaveAll} className="w-full md:w-auto px-6 py-2.5 bg-accent-primary hover:brightness-110 text-white font-semibold rounded-lg flex items-center justify-center gap-2 transition-colors" disabled={saving}>
            {saving ? <><div className="w-5 h-5 border-2 border-white border-t-transparent rounded-full animate-spin"/>Menyimpan...</> : <><Save size={18}/> Simpan Rekam Medis</>}
          </button>
        </div>
      </div>
      </>
      )}

      <RecallKonfirmasiModal
        buka={!!recallModal}
        visitId={recallModal?.visitId}
        tanggalKunjungan={recallModal?.tanggal}
        usulan={recallUsulan}
        namaPasien={patient?.nama_lengkap}
        onSelesai={(row) => { setRecallModal(null); setRecallTersimpan(row); }}
      />
      {/* Global CSS for Print (Medical Record) */}
      <style>{`
        @media print {
          /* Hide non-essential UI */
          aside, nav, .sticky, button, .print\\:hidden, .no-print {
            display: none !important;
          }
          
          /* Expand main container to fill page */
          html, body, #root, .h-screen, .flex-1, main, .main-content {
            height: auto !important;
            min-height: auto !important;
            overflow: visible !important;
          }
          
          main {
            margin: 0 !important;
            padding: 0 !important;
            width: 100% !important;
            max-width: 100% !important;
          }
          
          body {
            background: white !important;
            padding: 0 !important;
            margin: 0 !important;
            color: black !important;
          }

          /* General form styling for print */
          input, textarea, select {
            border: none !important;
            background: transparent !important;
            box-shadow: none !important;
            appearance: none !important;
            resize: none !important;
            padding: 0 !important;
            color: black !important;
          }

          /* Force dashed borders on specific wrappers to look like paper lines if needed */
          .input-field {
            border-bottom: 1px dashed #ccc !important;
            border-radius: 0 !important;
          }
          
          /* Odontogram SVG optimization */
          svg {
            max-width: 100% !important;
          }

          /* Prevent awkward page breaks */
          .break-inside-avoid {
            page-break-inside: avoid !important;
          }
        }
      `}</style>

      {/* Legend Modal */}
      {showLegend && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-sm flex items-center justify-center z-50 animate-fade-in p-4">
          <div className="bg-white dark:bg-gray-900 rounded-2xl p-6 max-w-4xl w-full max-h-[85vh] overflow-y-auto shadow-2xl animate-scale-in text-gray-900 dark:text-white">
            <div className="flex justify-between items-center mb-6 border-b pb-4 dark:border-gray-800">
              <h3 className="text-xl font-semibold text-gray-900 dark:text-white flex items-center gap-2"><Info className="text-[var(--color-accent)]"/> Legenda Simbol Odontogram v4.0</h3>
              <button onClick={() => setShowLegend(false)} className="w-8 h-8 flex items-center justify-center bg-gray-100 hover:bg-red-100 hover:text-red-600 rounded-full transition-colors font-semibold text-gray-500">✕</button>
            </div>
            <div className="grid md:grid-cols-2 gap-6">
              {CODE_CATEGORIES.map(group => (
                <div key={group.key} className="bg-gray-50 dark:bg-gray-800 rounded-xl p-4 border border-gray-200 dark:border-gray-700">
                  <h4 className="font-semibold text-gray-800 mb-3 text-xs flex items-center gap-2">
                    <span>{group.icon}</span> {group.label}
                  </h4>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {group.codes.map(sym => (
                      <div key={sym.code} className="flex items-center gap-3 p-2 bg-white border border-gray-100 rounded-lg shadow-sm">
                        {sym.swatch ? (
                          <div className="w-6 h-6 rounded shadow-inner flex items-center justify-center font-semibold text-xs" style={{ backgroundColor: sym.warna, color: '#000' }}>{sym.swatch}</div>
                        ) : (
                          <div className="w-6 h-6 rounded shadow-inner flex items-center justify-center font-semibold text-xs bg-white border" style={{ borderColor: sym.border || sym.warna, color: sym.warna }}>{sym.text}</div>
                        )}
                        <div className="flex flex-col">
                          <span className="text-sm font-semibold text-gray-900">{sym.code}</span>
                          <span className="text-xs text-gray-500 leading-tight">{sym.nama}</span>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Confirm Dialog */}
      <ConfirmDialog
        isOpen={confirmDialog.isOpen}
        onClose={() => setConfirmDialog({ isOpen: false, action: null, data: null })}
        onConfirm={() => {
          if (confirmDialog.action === 'clearTooth') handleConfirmClearTooth();
          else if (confirmDialog.action === 'deleteVisit') handleConfirmDeleteVisit();
          else if (confirmDialog.action === 'applySoapTemplate') handleConfirmApplySoapTemplate(confirmDialog.data);
          else if (confirmDialog.action === 'lockVisit') executeToggleLock(confirmDialog.data, true, '');
          else if (confirmDialog.action === 'tindakanBelumDipilih') handleSaveAll({ lewatiCekTindakan: true });
        }}
        onCancel={confirmDialog.action === 'tindakanBelumDipilih' ? bukaPemilihTindakan : undefined}
        cancelText={confirmDialog.action === 'tindakanBelumDipilih' ? 'Pilih Tindakan' : 'Batal'}
        title={
          confirmDialog.action === 'tindakanBelumDipilih' ? 'Tindakan Belum Dipilih' :
          confirmDialog.action === 'clearTooth' ? 'Hapus Kondisi Gigi?' :
          confirmDialog.action === 'applySoapTemplate' ? 'Terapkan Template SOAP?' :
          confirmDialog.action === 'lockVisit' ? 'Kunci Catatan Rekam Medis?' :
          'Hapus Kunjungan?'
        }
        message={
          confirmDialog.action === 'tindakanBelumDipilih' ? 'Terapi/Tindakan (P) sudah diisi, tetapi tindakan belum dipilih dari daftar "Perawatan (Tindakan)". Tanpa itu tindakan tidak tercatat di kasir dan tidak terkirim ke SATUSEHAT. Tetap simpan?' :
          confirmDialog.action === 'clearTooth' ? `Apakah Anda yakin ingin menghapus kondisi gigi ${confirmDialog.data}?` :
          confirmDialog.action === 'applySoapTemplate' ? `Ganti isi SOAP dengan template "${confirmDialog.data?.template?.treatment_type || ''}"? Isi yang ada saat ini akan tertimpa.${confirmDialog.data?.template?.bawaan_perlu_ditinjau ? ' Templat ini bawaan Dentiva dan belum ditinjau. Lengkapi titik-titiknya sesuai hasil pemeriksaan.' : ''}` :
          confirmDialog.action === 'lockVisit' ? 'Apakah Anda yakin ingin mengunci catatan ini? Catatan yang dikunci akan menjadi read-only.' :
          'Apakah Anda yakin ingin menghapus catatan kunjungan ini?'
        }
        confirmText={
          confirmDialog.action === 'tindakanBelumDipilih' ? 'Tetap Simpan' :
          confirmDialog.action === 'applySoapTemplate' ? 'Ya, Terapkan' :
          confirmDialog.action === 'lockVisit' ? 'Ya, Kunci' :
          'Ya, Hapus'
        }
        type={
          confirmDialog.action === 'applySoapTemplate' || confirmDialog.action === 'lockVisit' || confirmDialog.action === 'tindakanBelumDipilih'
            ? 'warning'
            : 'danger'
        }
      />

      {/* Input Dialog (Alasan Pemulihan Versi / Buka Kunci RM) */}
      <InputDialog
        isOpen={inputDialog.isOpen}
        onClose={() => setInputDialog({ isOpen: false, action: null, data: null })}
        onConfirm={(reason) => {
          if (inputDialog.action === 'restoreVersion') {
            executeRestoreVersion(inputDialog.data, reason);
          } else if (inputDialog.action === 'unlockVisit') {
            executeToggleLock(inputDialog.data, false, reason);
          }
        }}
        title={
          inputDialog.action === 'restoreVersion'
            ? `Pulihkan Rekam Medis ke Versi #${inputDialog.data}`
            : 'Buka Kunci Rekam Medis'
        }
        message={
          inputDialog.action === 'restoreVersion'
            ? 'Sesuai Permenkes 24/2022, pemulihan versi rekam medis harus disertai alasan (minimal 5 karakter).'
            : 'Masukkan alasan membuka kunci rekam medis (minimal 5 karakter).'
        }
        placeholder="Tulis alasan perubahan (minimal 5 karakter)..."
        confirmText={inputDialog.action === 'restoreVersion' ? 'Pulihkan Versi' : 'Buka Kunci'}
        required
        minLength={5}
        type="warning"
      />

      {/* Referral Letter Modal */}
      <ReferralLetterModal 
        isOpen={showReferralModal}
        onClose={() => setShowReferralModal(false)}
        patient={patient}
        userProfile={userProfile}
        visitId={activeVisitId}
        isianAwal={isianRujukan}
      />

      {/* Version History Modal */}
      {versionModal.isOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-fade-in no-print">
          <div className="bg-white dark:bg-gray-900 rounded-2xl shadow-xl w-full max-w-4xl max-h-[90vh] flex flex-col overflow-hidden border border-gray-100 dark:border-gray-800 animate-scale-up">
            {/* Modal Header */}
            <div className="px-6 py-4 border-b border-gray-100 dark:border-gray-800 flex justify-between items-center bg-gray-50/50 dark:bg-gray-800/30">
              <div>
                <h3 className="font-semibold text-lg text-gray-900 dark:text-white">Riwayat Versi Rekam Medis</h3>
                <p className="text-xs text-gray-500 dark:text-gray-400">Setiap perubahan rekam medis tercatat secara permanen di bawah ini.</p>
              </div>
              <button 
                onClick={() => setVersionModal({ isOpen: false, visitId: null, versions: [], loading: false })}
                className="text-gray-400 hover:text-gray-600 dark:hover:text-gray-200"
              >
                ✕
              </button>
            </div>

            {/* Modal Body */}
            <div className="flex-1 overflow-y-auto p-6 grid grid-cols-1 md:grid-cols-3 gap-6">
              {/* Left Column: Version list */}
              <div className="md:col-span-1 border-r border-gray-100 dark:border-gray-800 pr-4 space-y-3">
                <h4 className="font-semibold text-xs text-gray-400 mb-2">Daftar Versi</h4>
                {versionModal.loading ? (
                  <p className="text-sm text-gray-500 animate-pulse">Memuat...</p>
                ) : versionModal.versions.length === 0 ? (
                  <p className="text-sm text-gray-500">Belum ada riwayat versi.</p>
                ) : (
                  versionModal.versions.map(v => (
                    <button
                      key={v.id}
                      onClick={() => setSelectedVersion(v)}
                      className={`w-full text-left p-3.5 rounded-xl border transition-all flex flex-col gap-1 ${
                        selectedVersion?.id === v.id
                          ? 'border-amber-500 bg-amber-500/5 text-amber-700 dark:text-amber-400'
                          : 'border-gray-100 dark:border-gray-800 hover:bg-gray-50 dark:hover:bg-gray-800 text-gray-700 dark:text-gray-300'
                      }`}
                    >
                      <div className="flex justify-between items-center">
                        <span className="font-semibold text-sm">Versi #{v.version}</span>
                        <span className="text-xs text-gray-400">{new Date(v.changed_at).toLocaleDateString('id-ID')}</span>
                      </div>
                      <span className="text-xs text-gray-500 dark:text-gray-400 line-clamp-1">{v.change_summary || 'Perubahan tersimpan'}</span>
                      <span className="text-xs font-semibold text-gray-400 mt-1">Oleh: {v.users?.full_name || 'System'}</span>
                      {v.reason && <span className="text-xs text-gray-500 italic line-clamp-2">Alasan: {v.reason}</span>}
                    </button>
                  ))
                )}
              </div>

              {/* Right Column: Version Details & Diff */}
              <div className="md:col-span-2 space-y-4">
                <h4 className="font-semibold text-xs text-gray-400">Detail Konten Rekam Medis</h4>
                {selectedVersion ? (
                  <div className="bg-gray-50/50 dark:bg-gray-800/20 p-5 rounded-xl border border-gray-100 dark:border-gray-800 space-y-4">
                    <div className="flex justify-between items-center border-b border-gray-100 dark:border-gray-800 pb-3">
                      <div>
                        <span className="font-semibold text-sm text-gray-800 dark:text-white">Versi #{selectedVersion.version}</span>
                        <p className="text-xs text-gray-400 mt-0.5">Diedit pada {new Date(selectedVersion.changed_at).toLocaleString('id-ID')}</p>
                      </div>
                      {['admin', 'dokter'].includes(userProfile?.role) && (
                      <button
                        onClick={() => handleRestoreVersion(selectedVersion.version)}
                        className="px-3.5 py-1.5 bg-amber-500 hover:bg-amber-600 text-white text-xs font-semibold rounded-lg transition-colors active:scale-95 shadow-sm"
                      >
                        Pulihkan ke Versi Ini
                       </button>
                      )}
                     </div>

                     <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                       <div>
                         <span className="text-xs font-semibold text-gray-400">Keluhan (S)</span>
                         <p className="text-sm font-semibold text-gray-800 dark:text-gray-200 mt-0.5">{selectedVersion.keluhan || '-'}</p>
                       </div>
                       <div>
                         <span className="text-xs font-semibold text-gray-400">Pemeriksaan Fisik (O)</span>
                         <p className="text-sm font-semibold text-gray-800 dark:text-gray-200 mt-0.5">{selectedVersion.pemeriksaan_fisik || '-'}</p>
                       </div>
                       <div>
                         <span className="text-xs font-semibold text-gray-400">Diagnosa (A)</span>
                         <p className="text-sm font-semibold text-gray-800 dark:text-gray-200 mt-0.5">{selectedVersion.diagnosa || '-'}</p>
                       </div>
                       <div>
                         <span className="text-xs font-semibold text-gray-400">Terapi (P)</span>
                         <p className="text-sm font-semibold text-gray-800 dark:text-gray-200 mt-0.5">{selectedVersion.terapi || '-'}</p>
                       </div>
                       <div>
                         <span className="text-xs font-semibold text-gray-400">Kode ICD-10</span>
                         <p className="text-sm font-semibold text-gray-800 dark:text-gray-200 mt-0.5">{selectedVersion.kode_icd10 || '-'}</p>
                       </div>
                       <div>
                         <span className="text-xs font-semibold text-gray-400">Catatan Dokter</span>
                         <p className="text-sm font-semibold text-gray-800 dark:text-gray-200 mt-0.5">{selectedVersion.catatan_dokter || '-'}</p>
                       </div>
                     </div>
                   </div>
                 ) : (
                   <div className="flex flex-col items-center justify-center h-48 border-2 border-dashed border-gray-200 dark:border-gray-800 rounded-xl">
                     <p className="text-sm text-gray-400 font-medium">Pilih versi di sebelah kiri untuk melihat detail konten</p>
                   </div>
                 )}
               </div>
             </div>

             {/* Modal Footer */}
             <div className="px-6 py-4 border-t border-gray-100 dark:border-gray-800 bg-gray-50/50 dark:bg-gray-800/30 flex justify-end">
               <button 
                 onClick={() => setVersionModal({ isOpen: false, visitId: null, versions: [], loading: false })}
                 className="px-4 py-2 bg-gray-100 dark:bg-gray-800 text-gray-700 dark:text-gray-300 text-xs font-semibold rounded-lg hover:bg-gray-200 dark:hover:bg-gray-700 transition-colors"
               >
                 Tutup
               </button>
             </div>
           </div>
         </div>
       )}

      {/* Consent Modal */}
      {showConsentModal && selectedConsentVisit && (
        <ConsentFormModal
          patient={patient}
          visit={selectedConsentVisit}
          userProfile={userProfile}
          onClose={() => {
            setShowConsentModal(false);
            setSelectedConsentVisit(null);
          }}
          onSaveSuccess={async () => {
            const consRes = await consentService.getConsentsByPatient(patientId);
            if (consRes.success) setConsents(consRes.data || []);
          }}
        />
      )}

      {/* Modal tawaran tandai tahap rencana perawatan selesai (B3-2) */}
      <CompleteStageOfferModal
        isOpen={stageOffer.isOpen}
        visitId={stageOffer.visitId}
        activeCases={stageOffer.activeCases}
        onClose={() => setStageOffer({ isOpen: false, visitId: null, activeCases: [] })}
      />

      {/* Modal Order Lab Gigi dari EMR (B4-3) */}
      {showLabOrderModal && (
        <DentalLabOrderModal
          isOpen
          patientId={patientId}
          patientName={patient?.nama_lengkap || ''}
          visitId={kunjunganRecall?.id || null}
          initialToothNumbers={Object.keys(toothConditions || {}).filter((k) => /^\d{2}$/.test(k))}
          onClose={() => setShowLabOrderModal(false)}
        />
      )}

    </div>
  );
};

export default MedicalRecordForm;