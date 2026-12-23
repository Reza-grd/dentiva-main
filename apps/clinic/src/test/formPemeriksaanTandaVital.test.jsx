import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { ToastProvider } from '../components/common/ToastNotification';
import {
  migrasiDrafPemeriksaan,
  validasiTandaVital,
  formatRingkasanTandaVital,
  getTanggalHariIniWIB,
} from '../utils/pemeriksaanHelper';

const patientServiceMock = vi.hoisted(() => ({
  getPatientWithDetails: vi.fn(),
  getTandaVitalByPatient: vi.fn(),
  insertTandaVital: vi.fn(),
  saveMedicalHistory: vi.fn(),
  saveClinicalData: vi.fn(),
  saveToothConditions: vi.fn(),
  savePeriodontalData: vi.fn(),
  saveExtraOralData: vi.fn(),
  saveIntraOralData: vi.fn(),
  saveOdontogramMeta: vi.fn(),
  saveReferralLetter: vi.fn(),
}));

const visitServiceMock = vi.hoisted(() => ({
  createVisit: vi.fn(),
  updateVisit: vi.fn(),
  deleteVisit: vi.fn(),
  toggleLockVisit: vi.fn(),
  replaceVisitTreatments: vi.fn(),
}));

const supabaseChainMock = vi.hoisted(() => {
  const makeChain = () => {
    const chain = {
      select: vi.fn(() => chain),
      eq: vi.fn(() => chain),
      order: vi.fn(() => Promise.resolve({ data: [], error: null })),
      maybeSingle: vi.fn(() => Promise.resolve({ data: null, error: null })),
      single: vi.fn(() => Promise.resolve({ data: null, error: null })),
    };
    return chain;
  };
  return {
    from: vi.fn(() => makeChain()),
    rpc: vi.fn(() => Promise.resolve({ data: null, error: null })),
  };
});

vi.mock('react-router-dom', () => ({
  useParams: () => ({ patientId: 'pat-1' }),
  useNavigate: () => vi.fn(),
}));

vi.mock('../contexts/AuthContext', () => ({
  useAuth: () => ({
    userProfile: { id: 'dok-1', role: 'dokter', full_name: 'drg. Sari', gelar_depan: 'drg.' },
  }),
}));

vi.mock('../contexts/ClinicSettingsContext', () => ({
  useClinicSettings: () => ({
    settings: { clinic_name: 'Klinik Dentiva', clinic_city: 'Bandung' },
  }),
  useClinicSettingsOptional: () => ({
    settings: { clinic_name: 'Klinik Dentiva', clinic_city: 'Bandung' },
  }),
}));

vi.mock('../services/patientService', () => ({
  patientService: patientServiceMock,
}));

vi.mock('../services/visitService', () => ({
  visitService: visitServiceMock,
}));

vi.mock('../services/supabase', () => ({
  supabase: supabaseChainMock,
}));

vi.mock('../services/consentService', () => ({
  consentService: { getConsentsByPatient: vi.fn(() => Promise.resolve({ success: true, data: [] })) },
}));

vi.mock('../services/prescriptionService', () => ({
  prescriptionService: {
    getVisitObat: vi.fn(() => Promise.resolve({ success: true, data: [] })),
    replaceVisitObat: vi.fn(() => Promise.resolve({ success: true })),
  },
}));

vi.mock('../services/encryptionService', () => ({
  encryptionService: {
    decryptBatch: vi.fn(async (arr) => arr),
    encryptBatch: vi.fn(async (arr) => arr),
  },
}));

vi.mock('../services/recallService', () => ({
  recallService: {
    sopList: vi.fn(() => Promise.resolve({ success: true, data: [] })),
    keputusanKunjungan: vi.fn(() => Promise.resolve({ success: true, data: { id: 'rec-1' } })),
    simpanKeputusan: vi.fn(() => Promise.resolve({ success: true, data: { id: 'rec-1' } })),
  },
}));

vi.mock('../services/treatmentPlanCaseService', () => ({
  treatmentPlanCaseService: {
    getCasesByPatient: vi.fn(() => Promise.resolve({ success: true, data: [] })),
  },
}));

// Stub komponen anak berat agar pengujian fokus pada Form Pemeriksaan & Tanda Vital
vi.mock('../components/ui/RichTextEditor', () => ({
  RichTextEditor: ({ value, onChange, placeholder, error }) => (
    <div>
      <textarea
        placeholder={placeholder}
        value={value || ''}
        onChange={(e) => onChange(e.target.value)}
      />
      {error && <p>{error}</p>}
    </div>
  ),
}));

vi.mock('../components/medical-record/odontogram/Odontogram', () => ({
  default: () => <div data-testid="odontogram-stub" />,
}));

vi.mock('../components/medical-record/DiagnosisTreatment', () => ({
  default: () => <div data-testid="diagnosis-treatment-stub" />,
}));

vi.mock('../components/medical-record/PatientMediaUpload', () => ({
  default: () => <div data-testid="media-upload-stub" />,
}));

vi.mock('../components/medical-record/PrescriptionEntry', () => ({
  default: () => <div data-testid="prescription-stub" />,
}));

vi.mock('../components/common/ICD10Picker', () => ({
  default: () => <div data-testid="icd10-stub" />,
}));

vi.mock('../components/payroll/AssistantStaffSelect', () => ({
  default: () => <div data-testid="assistant-stub" />,
}));

vi.mock('../components/recall/RecallSectionRM', () => ({
  default: () => null,
}));

vi.mock('../components/recall/RecallKonfirmasiModal', () => ({
  default: () => null,
}));

vi.mock('../components/treatment-plan/CompleteStageOfferModal', () => ({
  default: () => null,
}));

vi.mock('../components/lab/DentalLabOrderModal', () => ({
  default: () => null,
}));

import MedicalRecordForm from '../components/medical-record/MedicalRecordForm';
import ReferralLetterModal from '../components/medical-record/ReferralLetterModal';

function renderWithToast(ui) {
  return render(<ToastProvider>{ui}</ToastProvider>);
}

function basePatientResponse(overrides = {}) {
  return {
    success: true,
    data: {
      patient: {
        id: 'pat-1',
        nama_lengkap: 'Budi Santoso',
        no_rm: 'RM-2026-001',
        umur: 32,
        jenis_kelamin: 'Laki-laki',
        no_wa: '08123456789',
        golongan_darah: 'O',
      },
      medicalHistory: {
        hipertensi: false,
        jantung: false,
        asma: false,
        diabetes: false,
        alergi: false,
        alergi_detail: '',
        konsumsi_obat: '',
        riwayat_lain: '',
      },
      clinicalData: {
        chief_complaint: 'Gigi geraham bawah sakit berdenyut',
        treatment_list: [],
        diagnosis_list: [],
      },
      periodontalData: {},
      ekstraOralData: null,
      intraOralData: null,
      odontogramMeta: { relasi_molar_kanan: '', relasi_molar_kiri: '', catatan_odontogram: '' },
      toothConditions: {},
      visits: [
        {
          id: 'visit-aktif-1',
          tanggal_kunjungan: getTanggalHariIniWIB(),
          keluhan: 'Sakit gigi 36',
          diagnosa: 'Pulpitis ireversibel',
          terapi: 'Perawatan saluran akar',
          kode_icd10: 'K04.0',
          is_locked: false,
        },
      ],
      ...overrides,
    },
  };
}

describe('F-1 / F-2 / F-3 · Helper Pemeriksaan, Tanda Vital, MedicalRecordForm & Rujukan', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    sessionStorage.clear();
    patientServiceMock.saveMedicalHistory.mockResolvedValue({ success: true, data: {} });
    patientServiceMock.saveClinicalData.mockResolvedValue({ success: true, data: {} });
    patientServiceMock.saveToothConditions.mockResolvedValue({ success: true, data: [] });
    patientServiceMock.savePeriodontalData.mockResolvedValue({ success: true, data: {} });
    patientServiceMock.saveExtraOralData.mockResolvedValue({ success: true, data: {} });
    patientServiceMock.saveIntraOralData.mockResolvedValue({ success: true, data: {} });
    patientServiceMock.saveOdontogramMeta.mockResolvedValue({ success: true, data: {} });
    patientServiceMock.insertTandaVital.mockResolvedValue({ success: true, data: { id: 'tv-new-1' } });
    patientServiceMock.saveReferralLetter.mockResolvedValue({ success: true, data: { id: 'ref-1' } });
    visitServiceMock.updateVisit.mockResolvedValue({ success: true, data: { id: 'visit-aktif-1' } });
  });

  // ── 1. Unit test migrasiDrafPemeriksaan ──
  it('migrasiDrafPemeriksaan memigrasikan draf lama (extra_oral, intra_oral, general_condition) ke state baru dengan bersih', () => {
    const legacyDraft = {
      clinicalData: {
        chief_complaint: 'Sakit gigi',
        extra_oral: {
          wajah: 'ada_kelainan',
          wajah_kelainan: 'Asimetri pipi kiri',
          bibir: 'ada_kelainan',
          bibir_kelainan: 'Kering pecah-pecah',
          kgb_kiri: 'teraba',
          kgb_kiri_konsistensi: 'kenyal',
          kgb_kiri_sakit: 'sakit',
          kelenjar_lainnya: 'Parotis normal',
          kelainan_lainnya: 'Pembengkakan ringan',
        },
        intra_oral: {
          debri: 'ada',
          debri_regio: 'Regio 36',
          risiko_karies: 'ada',
          risiko_karies_regio: 'Posterior bawah',
          kelainan_gigi: 'ada',
          kelainan_gigi_regio: 'Impaksi 48',
          lain_lain: 'ada',
          lain_lain_regio: 'Torus palatinus',
          gingiva: 'ada_kelainan',
          gingiva_regio: 'Hiperemis anterior',
          ph_plak: '5.5',
          ph_saliva: '6.8',
          hubungan_rahang: 'ada_kelainan_lain',
          hubungan_rahang_lain: 'Crossbite anterior',
        },
        general_condition: {
          blood_pressure: '120/80',
          nadi: '78',
          pernapasan: '18',
          suhu: '36.6',
        },
      },
      timestamp: 1733470000000,
    };

    const migrated = migrasiDrafPemeriksaan(legacyDraft);

    // Kunci lama di clinicalData harus bersih
    expect(migrated.clinicalData.extra_oral).toBeUndefined();
    expect(migrated.clinicalData.intra_oral).toBeUndefined();
    expect(migrated.clinicalData.general_condition).toBeUndefined();
    expect(migrated.clinicalData.chief_complaint).toBe('Sakit gigi');

    // Ekstra Oral termigrasi tepat ke nama kolom DB
    expect(migrated.ekstraOralData).toMatchObject({
      wajah: 'ada_kelainan',
      wajah_keterangan: 'Asimetri pipi kiri',
      bibir: 'ada_kelainan',
      bibir_keterangan: 'Kering pecah-pecah',
      kgb_kiri: 'teraba',
      kgb_kiri_konsistensi: 'kenyal',
      kgb_kiri_sakit: 'sakit',
      kelenjar_lainnya: 'Parotis normal',
      keterangan: 'Pembengkakan ringan',
    });

    // Intra Oral termigrasi tepat ke nama kolom DB
    expect(migrated.intraOralData).toMatchObject({
      debri: 'ada',
      debri_regio: 'Regio 36',
      risiko_karies: 'ada',
      risiko_karies_regio: 'Posterior bawah',
      kelainan_gigi_geligi: 'ada',
      kelainan_gigi_geligi_keterangan: 'Impaksi 48',
      lain_lain: 'ada',
      lain_lain_regio: 'Torus palatinus',
      gingiva: 'ada_kelainan',
      gingiva_keterangan: 'Hiperemis anterior',
      ph_plak: '5.5',
      ph_saliva: '6.8',
      hubungan_rahang: 'ada_kelainan_lain',
      hubungan_rahang_lain: 'Crossbite anterior',
    });

    // Tanda Vital termigrasi bersih (termasuk parsing 120/80)
    expect(migrated.tandaVitalForm).toEqual({
      sistol: '120',
      diastol: '80',
      nadi: '78',
      pernapasan: '18',
      suhu: '36.6',
    });
  });

  // ── 2. Unit test validasiTandaVital & formatRingkasanTandaVital ──
  it('validasiTandaVital memvalidasi rentang DB CHECK dan pasangan tekanan darah', () => {
    // Kosong -> valid, hasValue false
    const kosong = validasiTandaVital({ sistol: '', diastol: '', nadi: '', pernapasan: '', suhu: '' });
    expect(kosong).toEqual({ valid: true, errors: {}, payload: null, hasValue: false });

    // Valid penuh
    const ok = validasiTandaVital({ sistol: '120', diastol: '80', nadi: '78', pernapasan: '18', suhu: '36.6' });
    expect(ok.valid).toBe(true);
    expect(ok.hasValue).toBe(true);
    expect(ok.errors).toEqual({});
    expect(ok.payload).toEqual({ sistol: 120, diastol: 80, nadi: 78, pernapasan: 18, suhu: 36.6 });

    // Di luar rentang CHECK DB
    const outOfRange = validasiTandaVital({ sistol: '35', diastol: '220', nadi: '15', pernapasan: '90', suhu: '46' });
    expect(outOfRange.valid).toBe(false);
    expect(outOfRange.payload).toBeNull();
    expect(outOfRange.errors.sistol).toMatch(/40–300/);
    expect(outOfRange.errors.diastol).toMatch(/20–200/);
    expect(outOfRange.errors.nadi).toMatch(/20–250/);
    expect(outOfRange.errors.pernapasan).toMatch(/4–80/);
    expect(outOfRange.errors.suhu).toMatch(/30–45/);

    // TD tidak berpasangan (hanya sistol)
    const unpaired = validasiTandaVital({ sistol: '120', diastol: '', nadi: '78', pernapasan: '', suhu: '' });
    expect(unpaired.valid).toBe(false);
    expect(unpaired.errors.diastol).toBeTruthy();
    expect(unpaired.errors.tekanan_darah).toMatch(/berpasangan/i);
  });

  it('formatRingkasanTandaVital memformat baris pengukuran sesuai standar tampilan', () => {
    const teks = formatRingkasanTandaVital({
      sistol: 120,
      diastol: 80,
      nadi: 78,
      pernapasan: 18,
      suhu: 36.6,
      diukur_pada: '2026-12-06T10:15:00',
    });
    expect(teks).toBe('120/80 mmHg · 78 x/mnt · 18 x/mnt · 36,6 °C — 6 Des 2026 10.15');
  });

  // ── 3. Integrasi MedicalRecordForm: Isi -> Simpan -> Verifikasi Payload ──
  it('MedicalRecordForm mengirim payload Ekstra Oral, Intra Oral, dan Tanda Vital tepat saat Simpan', async () => {
    patientServiceMock.getPatientWithDetails.mockResolvedValue(basePatientResponse());
    patientServiceMock.getTandaVitalByPatient.mockResolvedValue({ success: true, data: [], restricted: false });

    const { container } = renderWithToast(<MedicalRecordForm />);

    // Tunggu form selesai dimuat
    expect(await screen.findByText('Pemeriksaan Extra Oral')).toBeInTheDocument();

    // Isi Ekstra Oral: wajah, wajah_keterangan, kgb_kiri_konsistensi, keterangan
    fireEvent.click(container.querySelector('input[name="eo_wajah"][value="ada_kelainan"]'));
    fireEvent.change(screen.getByLabelText('Keterangan kelainan wajah'), {
      target: { value: 'Bengkak pipi kiri' },
    });
    fireEvent.click(container.querySelector('input[name="kgb_kiri"][value="teraba"]'));
    fireEvent.change(screen.getByLabelText('Konsistensi KGB Kiri'), {
      target: { value: 'kenyal' },
    });
    fireEvent.change(screen.getByLabelText('Kelainan Lainnya'), {
      target: { value: 'Nyeri tekan ringan' },
    });

    // Isi Intra Oral: debri, risiko_karies_regio, kelainan_gigi_geligi, lain_lain_regio, hubungan_rahang_lain
    fireEvent.click(container.querySelector('input[name="io_debri"][value="ada"]'));
    fireEvent.change(screen.getByLabelText('Regio Debri'), {
      target: { value: 'Regio 36-37' },
    });
    fireEvent.click(container.querySelector('input[name="io_risiko_karies"][value="ada"]'));
    fireEvent.change(screen.getByLabelText('Regio Risiko Karies'), {
      target: { value: 'Posterior kanan' },
    });
    fireEvent.click(container.querySelector('input[name="io_kelainan_gigi_geligi"][value="ada"]'));
    fireEvent.change(screen.getByLabelText('Regio Kelainan Gigi'), {
      target: { value: 'Impaksi 48' },
    });
    fireEvent.click(container.querySelector('input[name="io_lain_lain"][value="ada"]'));
    fireEvent.change(screen.getByLabelText('Regio Lain Lain'), {
      target: { value: 'Torus palatinus' },
    });
    fireEvent.click(container.querySelector('input[name="io_rahang"][value="ada_kelainan_lain"]'));
    fireEvent.change(screen.getByLabelText('Keterangan hubungan rahang lain'), {
      target: { value: 'Crossbite anterior' },
    });

    // Isi Tanda Vital: 120/80, nadi 78, pernapasan 18, suhu 36.6
    fireEvent.change(screen.getByLabelText('Sistol'), { target: { value: '120' } });
    fireEvent.change(screen.getByLabelText('Diastol'), { target: { value: '80' } });
    fireEvent.change(screen.getByLabelText('Nadi (x/mnt)'), { target: { value: '78' } });
    fireEvent.change(screen.getByLabelText('Pernapasan (x/mnt)'), { target: { value: '18' } });
    fireEvent.change(screen.getByLabelText('Suhu (°C)'), { target: { value: '36.6' } });

    // Klik Simpan Rekam Medis
    fireEvent.click(screen.getByRole('button', { name: /Simpan Rekam Medis/i }));

    // Uji SATUSEHAT 22 Des 2026: P terisi tanpa tindakan dari daftar → konfirmasi dulu.
    expect(await screen.findByText('Tindakan Belum Dipilih')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Tetap Simpan' }));

    await waitFor(() => {
      expect(patientServiceMock.saveExtraOralData).toHaveBeenCalledTimes(1);
      expect(patientServiceMock.saveIntraOralData).toHaveBeenCalledTimes(1);
      expect(patientServiceMock.insertTandaVital).toHaveBeenCalledTimes(1);
    });

    // Verifikasi payload saveExtraOralData
    const [, eoPayload] = patientServiceMock.saveExtraOralData.mock.calls[0];
    expect(eoPayload).toMatchObject({
      wajah: 'ada_kelainan',
      wajah_keterangan: 'Bengkak pipi kiri',
      kgb_kiri: 'teraba',
      kgb_kiri_konsistensi: 'kenyal',
      keterangan: 'Nyeri tekan ringan',
    });

    // Verifikasi payload saveIntraOralData
    const [, ioPayload] = patientServiceMock.saveIntraOralData.mock.calls[0];
    expect(ioPayload).toMatchObject({
      debri: 'ada',
      debri_regio: 'Regio 36-37',
      risiko_karies: 'ada',
      risiko_karies_regio: 'Posterior kanan',
      kelainan_gigi_geligi: 'ada',
      kelainan_gigi_geligi_keterangan: 'Impaksi 48',
      lain_lain: 'ada',
      lain_lain_regio: 'Torus palatinus',
      hubungan_rahang: 'ada_kelainan_lain',
      hubungan_rahang_lain: 'Crossbite anterior',
    });

    // Verifikasi payload insertTandaVital (tanpa clinic_id / diukur_oleh)
    const [tvPatientId, tvPayload] = patientServiceMock.insertTandaVital.mock.calls[0];
    expect(tvPatientId).toBe('pat-1');
    expect(tvPayload).toEqual({
      sistol: 120,
      diastol: 80,
      nadi: 78,
      pernapasan: 18,
      suhu: 36.6,
      visit_id: 'visit-aktif-1',
    });
    expect(tvPayload).not.toHaveProperty('clinic_id');
    expect(tvPayload).not.toHaveProperty('diukur_oleh');
  }, 15000);

  // ── 4. Integrasi MedicalRecordForm: Muat ulang menampilkan nilai DB & ringkasan Tanda Vital ──
  it('MedicalRecordForm menampilkan kembali nilai DB Ekstra Oral, Intra Oral, dan Pengukuran terakhir setelah muat ulang', async () => {
    patientServiceMock.getPatientWithDetails.mockResolvedValue(
      basePatientResponse({
        ekstraOralData: {
          wajah: 'ada_kelainan',
          wajah_keterangan: 'Bengkak pipi kiri',
          bibir: 'sehat',
          bibir_keterangan: '',
          kgb_kanan: 'tidak_teraba',
          kgb_kanan_konsistensi: '',
          kgb_kanan_sakit: '',
          kgb_kiri: 'teraba',
          kgb_kiri_konsistensi: 'kenyal',
          kgb_kiri_sakit: 'tidak_sakit',
          kelenjar_lainnya: '',
          keterangan: 'Nyeri tekan ringan',
        },
        intraOralData: {
          debri: 'ada',
          debri_regio: 'Regio 36-37',
          plak: 'tidak_ada',
          plak_regio: '',
          kalkulus: 'tidak_ada',
          kalkulus_regio: '',
          perdarahan_papila: 'tidak_ada',
          perdarahan_papila_regio: '',
          risiko_karies: 'ada',
          risiko_karies_regio: 'Posterior kanan',
          kelainan_gigi_geligi: 'ada',
          kelainan_gigi_geligi_keterangan: 'Impaksi 48',
          lain_lain: 'ada',
          lain_lain_regio: 'Torus palatinus',
          ph_plak: '6.0',
          ph_saliva: '7.0',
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
          hubungan_rahang: 'ada_kelainan_lain',
          hubungan_rahang_lain: 'Crossbite anterior',
        },
      })
    );
    patientServiceMock.getTandaVitalByPatient.mockResolvedValue({
      success: true,
      restricted: false,
      data: [
        {
          id: 'tv-2',
          sistol: 120,
          diastol: 80,
          nadi: 78,
          pernapasan: 18,
          suhu: 36.6,
          diukur_pada: '2026-12-06T10:15:00',
        },
        {
          id: 'tv-1',
          sistol: 118,
          diastol: 76,
          nadi: 74,
          pernapasan: 16,
          suhu: 36.4,
          diukur_pada: '2026-11-20T09:00:00',
        },
      ],
    });

    renderWithToast(<MedicalRecordForm />);

    expect(await screen.findByText(/Pengukuran terakhir:/i)).toBeInTheDocument();
    expect(screen.getByText(/120\/80 mmHg · 78 x\/mnt · 18 x\/mnt · 36,6 °C — 6 Des 2026 10\.15/)).toBeInTheDocument();

    // Verifikasi input terisi kembali dari DB
    expect(screen.getByLabelText('Keterangan kelainan wajah')).toHaveValue('Bengkak pipi kiri');
    expect(screen.getByLabelText('Konsistensi KGB Kiri')).toHaveValue('kenyal');
    expect(screen.getByLabelText('Kelainan Lainnya')).toHaveValue('Nyeri tekan ringan');
    expect(screen.getByLabelText('Regio Risiko Karies')).toHaveValue('Posterior kanan');
    expect(screen.getByLabelText('Regio Kelainan Gigi')).toHaveValue('Impaksi 48');
    expect(screen.getByLabelText('Regio Lain Lain')).toHaveValue('Torus palatinus');
    expect(screen.getByLabelText('Keterangan hubungan rahang lain')).toHaveValue('Crossbite anterior');
    expect(screen.getByLabelText('Sistol')).toHaveValue(120);
    expect(screen.getByLabelText('Diastol')).toHaveValue(80);
    expect(screen.getByLabelText('Nadi (x/mnt)')).toHaveValue(78);
    expect(screen.getByLabelText('Pernapasan (x/mnt)')).toHaveValue(18);
    expect(screen.getByLabelText('Suhu (°C)')).toHaveValue(36.6);

    // Toggle Riwayat (5 terakhir)
    fireEvent.click(screen.getByRole('button', { name: /Riwayat \(5 terakhir\)/i }));
    expect(screen.getByText(/118\/76 mmHg · 74 x\/mnt · 16 x\/mnt · 36,4 °C — 20 Nov 2026 09\.00/)).toBeInTheDocument();
  });

  // ── 5. Integrasi ReferralLetterModal: meneruskan visit_id kunjungan aktif ──
  it('ReferralLetterModal meneruskan visit_id kunjungan aktif saat menyimpan surat rujukan', async () => {
    const printSpy = vi.spyOn(window, 'print').mockImplementation(() => {});
    const onClose = vi.fn();

    const { container } = renderWithToast(
      <ReferralLetterModal
        isOpen
        onClose={onClose}
        patient={{ id: 'pat-1', nama_lengkap: 'Budi Santoso', tanggal_lahir: '1994-05-01', jenis_kelamin: 'Laki-laki', alamat: 'Jl. Merdeka' }}
        userProfile={{ full_name: 'drg. Sari', gelar_depan: 'drg.' }}
        visitId="visit-aktif-99"
      />
    );

    const textInputs = container.querySelectorAll('input[type="text"]');
    // [0]=referral_number, [1]=to_doctor, [2]=to_hospital, [3]=to_specialist
    fireEvent.change(textInputs[1], { target: { value: 'drg. Andi, Sp.BM' } });
    fireEvent.change(textInputs[2], { target: { value: 'RSUP Hasan Sadikin' } });
    fireEvent.change(textInputs[3], { target: { value: 'Bedah Mulut' } });

    fireEvent.click(screen.getByRole('button', { name: /Simpan & Cetak/i }));

    await waitFor(() => {
      expect(patientServiceMock.saveReferralLetter).toHaveBeenCalledTimes(1);
    });

    const [referralPayload] = patientServiceMock.saveReferralLetter.mock.calls[0];
    expect(referralPayload.patient_id).toBe('pat-1');
    expect(referralPayload.visit_id).toBe('visit-aktif-99');
    expect(referralPayload.to_doctor).toBe('drg. Andi, Sp.BM');

    printSpy.mockRestore();
  });
});
