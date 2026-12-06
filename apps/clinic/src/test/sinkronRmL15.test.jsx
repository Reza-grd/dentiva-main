import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { ToastProvider } from '../components/common/ToastNotification';
import {
  htmlKeTeksPolos,
  gabungKeluhan,
  pisahKeluhan,
  cariKunjunganAktif,
  formatDiagnosaDariDaftar,
  diagnosisListKeDaftarDiagnosa,
  daftarDiagnosaKeDiagnosisList,
  getJamSekarangWIB,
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
  updateVisitStatus: vi.fn(),
  deleteVisit: vi.fn(),
  toggleLockVisit: vi.fn(),
  replaceVisitTreatments: vi.fn(),
  getVisitDiagnosa: vi.fn(),
  simpanDiagnosaKunjungan: vi.fn(),
  getClinicStaff: vi.fn(),
}));

const supabaseMock = vi.hoisted(() => {
  const deleteSelectMock = vi.fn();
  const makeChain = () => {
    const chain = {
      select: vi.fn(() => chain),
      eq: vi.fn(() => chain),
      not: vi.fn(() => Promise.resolve({ count: 0, error: null })),
      order: vi.fn(() => Promise.resolve({ data: [], error: null })),
      maybeSingle: vi.fn(() => Promise.resolve({ data: null, error: null })),
      single: vi.fn(() => Promise.resolve({ data: null, error: null })),
      delete: vi.fn(() => ({
        eq: vi.fn(() => ({
          select: deleteSelectMock,
        })),
      })),
    };
    return chain;
  };
  return {
    deleteSelectMock,
    from: vi.fn(() => makeChain()),
    rpc: vi.fn(() => Promise.resolve({ data: null, error: null })),
    auth: { getUser: vi.fn(() => Promise.resolve({ data: { user: { id: 'dok-1' } } })) },
  };
});

vi.mock('react-router-dom', () => ({
  useParams: () => ({ patientId: 'pat-l15' }),
  useNavigate: () => vi.fn(),
  Link: ({ children, to }) => <a href={to}>{children}</a>,
}));

vi.mock('../contexts/AuthContext', () => ({
  useAuth: () => ({
    userProfile: { id: 'dok-1', role: 'dokter', clinic_id: 'clinic-1', full_name: 'drg. Sari' },
  }),
}));

vi.mock('../contexts/ClinicSettingsContext', () => ({
  useClinicSettings: () => ({
    settings: { clinic_name: 'Klinik Dentiva', clinic_city: 'Bandung' },
    updateSettings: vi.fn(),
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
  supabase: supabaseMock,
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
    keputusanKunjungan: vi.fn(() => Promise.resolve({ success: true, data: null })),
    simpanKeputusan: vi.fn(() => Promise.resolve({ success: true, data: { id: 'rec-1' } })),
  },
}));

vi.mock('../services/treatmentPlanCaseService', () => ({
  treatmentPlanCaseService: {
    getCasesByPatient: vi.fn(() => Promise.resolve({ success: true, data: [] })),
  },
}));

vi.mock('../services/treatmentService', () => ({
  treatmentService: {
    getAllTreatments: vi.fn(() => Promise.resolve({ success: true, data: [] })),
  },
}));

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

vi.mock('../components/medical-record/PatientMediaUpload', () => ({
  default: () => <div data-testid="media-upload-stub" />,
}));

vi.mock('../components/medical-record/PrescriptionEntry', () => ({
  default: () => <div data-testid="prescription-stub" />,
}));

vi.mock('../components/common/ICD10Picker', () => ({
  default: ({ value, onChange, id }) => (
    <input
      data-testid={id || 'icd10-input'}
      value={value || ''}
      onChange={(e) => onChange({ code: e.target.value, description: '' })}
    />
  ),
}));

vi.mock('../components/payroll/AssistantStaffSelect', () => ({
  default: () => <div data-testid="assistant-stub" />,
}));

vi.mock('../components/recall/RecallSectionRM', () => ({ default: () => null }));
vi.mock('../components/recall/RecallKonfirmasiModal', () => ({ default: () => null }));
vi.mock('../components/treatment-plan/CompleteStageOfferModal', () => ({ default: () => null }));
vi.mock('../components/lab/DentalLabOrderModal', () => ({ default: () => null }));

import MedicalRecordForm, { formatPesanGagalHapusKunjungan } from '../components/medical-record/MedicalRecordForm';
import { hitungRasioOutbox } from '../components/settings/SettingsPage';

function renderWithToast(ui) {
  return render(<ToastProvider>{ui}</ToastProvider>);
}

function makePatientPayload(visitsOverride = []) {
  return {
    success: true,
    data: {
      patient: {
        id: 'pat-l15',
        nama_lengkap: 'Siti Aminah',
        no_rm: 'RM-L15-001',
        umur: 29,
        jenis_kelamin: 'Perempuan',
        no_wa: '081200001111',
        golongan_darah: 'A',
      },
      medicalHistory: { hipertensi: false, alergi: false },
      clinicalData: {
        diagnosis_list: [],
        treatment_list: [],
      },
      periodontalData: {},
      ekstraOralData: null,
      intraOralData: null,
      odontogramMeta: { relasi_molar_kanan: '', relasi_molar_kiri: '', catatan_odontogram: '' },
      toothConditions: {},
      visits: visitsOverride,
    },
  };
}

describe('L15 · Sinkronisasi Rekam Medis, Hapus Kunjungan Jujur, ICD-10 Primer, Jam WIB & Rasio Outbox', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    sessionStorage.clear();
    patientServiceMock.getTandaVitalByPatient.mockResolvedValue({ success: true, data: [], restricted: false });
    patientServiceMock.saveMedicalHistory.mockResolvedValue({ success: true, data: {} });
    patientServiceMock.saveClinicalData.mockResolvedValue({ success: true, data: {} });
    patientServiceMock.saveToothConditions.mockResolvedValue({ success: true, data: [] });
    patientServiceMock.savePeriodontalData.mockResolvedValue({ success: true, data: {} });
    patientServiceMock.saveExtraOralData.mockResolvedValue({ success: true, data: {} });
    patientServiceMock.saveIntraOralData.mockResolvedValue({ success: true, data: {} });
    patientServiceMock.saveOdontogramMeta.mockResolvedValue({ success: true, data: {} });
    visitServiceMock.getVisitDiagnosa.mockResolvedValue({ success: true, data: [] });
    visitServiceMock.getClinicStaff.mockResolvedValue({ success: true, data: [] });
    visitServiceMock.simpanDiagnosaKunjungan.mockResolvedValue({ success: true, data: [] });
    visitServiceMock.createVisit.mockResolvedValue({ success: true, data: { id: 'visit-created-1', tanggal_kunjungan: '2026-12-06' } });
    visitServiceMock.updateVisit.mockResolvedValue({ success: true, data: { id: 'visit-saved-1' } });
    visitServiceMock.updateVisitStatus.mockResolvedValue({ success: true, data: {} });
  });

  // ── P-1: deleteVisit 0 baris -> gagal, pesan tepat, tombol hapus tidak tampil pada kunjungan tersimpan ──
  it('P-1: visitService.deleteVisit mengembalikan TIDAK_DIIZINKAN bila 0 baris terhapus & tombol hapus disembunyikan untuk kunjungan tersimpan', async () => {
    // Uji implementasi asli visitService.deleteVisit lewat vi.importActual
    const actualVisitMod = await vi.importActual('../services/visitService');
    supabaseMock.deleteSelectMock.mockResolvedValueOnce({ data: [], error: null });
    const res = await actualVisitMod.visitService.deleteVisit('visit-saved-1');
    expect(res).toEqual({ success: false, error: 'TIDAK_DIIZINKAN' });

    expect(formatPesanGagalHapusKunjungan('TIDAK_DIIZINKAN')).toBe(
      'Kunjungan yang sudah tersimpan tidak dapat dihapus (rekam medis wajib disimpan). Ubah isinya bila ada kesalahan.'
    );

    // UI: kunjungan tersimpan tidak menampilkan tombol hapus, sedangkan draf (_isNew) menampilkannya
    patientServiceMock.getPatientWithDetails.mockResolvedValue(
      makePatientPayload([
        {
          id: 'visit-saved-1',
          tanggal_kunjungan: '2026-12-06',
          keluhan: 'Gigi ngilu',
          diagnosa: 'K02.1 Karies dentin',
          terapi: 'Tambal komposit',
          kode_icd10: 'K02.1',
          is_locked: false,
        },
      ])
    );

    renderWithToast(<MedicalRecordForm />);
    await waitFor(() => expect(screen.getAllByDisplayValue('Gigi ngilu').length).toBeGreaterThanOrEqual(2));

    // Tidak ada tombol hapus draf untuk kunjungan tersimpan
    expect(screen.queryByTitle('Hapus draf kunjungan')).toBeNull();

    // Tambah kunjungan baru (_isNew) -> tombol hapus draf muncul
    fireEvent.click(screen.getByRole('button', { name: /Tambah Kunjungan/i }));
    await waitFor(() => expect(screen.getByTitle('Hapus draf kunjungan')).toBeTruthy());
  });

  // ── P-2: Helper parse dua arah Keluhan Utama + Keluhan tambahan: ──
  it('P-2: htmlKeTeksPolos, gabungKeluhan, dan pisahKeluhan bekerja dua arah tanpa HTML ganda', () => {
    expect(htmlKeTeksPolos('<p>Gigi geraham <strong>nyeri</strong></p><p><br></p>')).toBe('Gigi geraham nyeri');
    expect(htmlKeTeksPolos('<p><br></p>')).toBe('');

    const gabungan = gabungKeluhan('<p>Nyeri saat mengunyah</p>', '<p>Gusi bengkak 2 hari</p>');
    expect(gabungan).toBe('Nyeri saat mengunyah\nKeluhan tambahan: Gusi bengkak 2 hari');

    const terpisah = pisahKeluhan(gabungan);
    expect(terpisah).toEqual({
      chief_complaint: 'Nyeri saat mengunyah',
      additional_complaint: 'Gusi bengkak 2 hari',
    });

    // Tanpa keluhan tambahan
    expect(pisahKeluhan('Ngilu minum dingin')).toEqual({
      chief_complaint: 'Ngilu minum dingin',
      additional_complaint: '',
    });

    // cariKunjunganAktif: utamakan _isNew terakhir, lalu tersimpan terbaru !is_locked
    const vLocked = { id: 'v1', tanggal_kunjungan: '2026-12-06', is_locked: true };
    const vSaved = { id: 'v2', tanggal_kunjungan: '2026-12-05', is_locked: false };
    const vNew = { id: 12345, _isNew: true, tanggal_kunjungan: '2026-12-06' };
    expect(cariKunjunganAktif([vLocked, vSaved])?.id).toBe('v2');
    expect(cariKunjunganAktif([vLocked, vSaved, vNew])?.id).toBe(12345);
  });

  // ── P-2 (UI): Sinkron Keluhan Utama ⇄ S dua arah & terisi ulang saat RM dibuka ──
  it('P-2 (UI): mengetik Keluhan Utama mengisi Keluhan (S) kunjungan aktif, dan sebaliknya, serta terisi ulang saat RM dibuka', async () => {
    patientServiceMock.getPatientWithDetails.mockResolvedValue(
      makePatientPayload([
        {
          id: 'visit-saved-1',
          tanggal_kunjungan: '2026-12-06',
          keluhan: 'Sakit gigi 36\nKeluhan tambahan: Demam ringan',
          diagnosa: 'K04.0 Pulpitis',
          terapi: 'PSA',
          kode_icd10: 'K04.0',
          is_locked: false,
        },
      ])
    );

    renderWithToast(<MedicalRecordForm />);

    // Saat dimuat, Keluhan Utama & Tambahan otomatis dipisah dari keluhan kunjungan aktif
    const chiefInput = await screen.findByPlaceholderText('Keluhan utama pasien saat ini...');
    const addInput = screen.getByPlaceholderText('Keluhan tambahan jika ada...');
    expect(chiefInput.value).toBe('Sakit gigi 36');
    expect(addInput.value).toBe('Demam ringan');

    // Ketik di Keluhan Utama (HTML) -> Keluhan (S) otomatis terisi teks polos gabungan
    const keluhanSLabel = screen.getByText(/Keluhan \(S\)/i);
    const keluhanSInput = keluhanSLabel.parentElement.querySelector('textarea');
    fireEvent.change(chiefInput, { target: { value: '<p>Nyeri berdenyut gigi 46</p>' } });
    await waitFor(() => {
      expect(keluhanSInput.value).toBe('Nyeri berdenyut gigi 46\nKeluhan tambahan: Demam ringan');
    });

    // Ketik balik di Keluhan (S) -> Keluhan Utama ikut berubah
    fireEvent.change(keluhanSInput, { target: { value: 'Ngilu saat makan manis' } });
    await waitFor(() => {
      expect(chiefInput.value).toBe('Ngilu saat makan manis');
      expect(addInput.value).toBe('');
    });
  });

  // ── P-3: Memilih ICD-10 di atas -> masuk daftar_diagnosa kunjungan aktif sebagai primer & Diagnosa (A) terisi otomatis ──
  it('P-3: memilih ICD-10 di Diagnosis (Temuan Masalah) mengisi daftar_diagnosa kunjungan aktif & Diagnosa (A), dan tidak menimpa setelah edit manual', async () => {
    patientServiceMock.getPatientWithDetails.mockResolvedValue(makePatientPayload([]));

    renderWithToast(<MedicalRecordForm />);
    await waitFor(() => expect(screen.getByPlaceholderText('Cari kode / nama diagnosis...')).toBeTruthy());

    // Tambah 1 kunjungan baru
    fireEvent.click(screen.getByRole('button', { name: /Tambah Kunjungan/i }));
    await waitFor(() =>
      expect(screen.getByText(/Wajib untuk SATUSEHAT: pilih minimal 1 diagnosis ICD-10 Primer/i)).toBeTruthy()
    );

    // Cari & pilih K02.1 di Diagnosis (Temuan Masalah)
    const searchDiag = screen.getByPlaceholderText('Cari kode / nama diagnosis...');
    fireEvent.change(searchDiag, { target: { value: 'K02.1' } });
    const k02Btn = await screen.findByRole('button', { name: /K02\.1/i });
    fireEvent.click(k02Btn);

    // Kartu kunjungan harus memuat K02.1 sebagai Primer dan Diagnosa (A) terisi otomatis
    await waitFor(() => {
      const jenisSelect = screen.getByLabelText('Jenis diagnosis #1');
      expect(jenisSelect.value).toBe('primer');
      const icdInputs = screen.getAllByTestId(/icd10-/);
      expect(icdInputs[0].value).toBe('K02.1');
    });

    const autoDiag = formatDiagnosaDariDaftar(
      diagnosisListKeDaftarDiagnosa([{ code: 'K02.1', name: 'Karies dentin' }])
    );
    expect(autoDiag).toBe('K02.1 Karies dentin');

    // Edit manual Diagnosa (A) -> tidak boleh ditimpa lagi saat tambah K04.0
    const diagLabel = screen.getByText(/Diagnosa \(A\)/i);
    const diagnosaAInput = diagLabel.parentElement.querySelector('input');
    expect(diagnosaAInput.value).toMatch(/^K02\.1/);
    fireEvent.change(diagnosaAInput, { target: { value: 'Karies profunda gigi 36 (catatan dokter)' } });

    fireEvent.change(searchDiag, { target: { value: 'K04.0' } });
    const k04Btn = await screen.findByRole('button', { name: /K04\.0/i });
    fireEvent.click(k04Btn);

    await waitFor(() => {
      expect(screen.getByLabelText('Jenis diagnosis #2').value).toBe('sekunder');
      expect(screen.getByDisplayValue('Karies profunda gigi 36 (catatan dokter)')).toBeTruthy();
    });

    // Helper reverse conversion
    expect(daftarDiagnosaKeDiagnosisList([{ jenis: 'primer', kode_icd10: 'K02.1', keterangan: 'Karies dentin' }])).toEqual([
      { code: 'K02.1', name: 'Karies dentin' },
    ]);
  });

  // ── P-3 & P-4: Simpan tanpa ICD-10 Primer diblok; dengan Primer memanggil createVisit membawa jam_kunjungan WIB ──
  it('P-3 & P-4: simpan tanpa ICD-10 Primer diblok tanpa memanggil createVisit/updateVisit; saat valid createVisit mengirim jam_kunjungan WIB', async () => {
    patientServiceMock.getPatientWithDetails.mockResolvedValue(makePatientPayload([]));

    renderWithToast(<MedicalRecordForm />);
    await waitFor(() => expect(screen.getByPlaceholderText('Keluhan utama pasien saat ini...')).toBeTruthy());

    fireEvent.click(screen.getByRole('button', { name: /Tambah Kunjungan/i }));
    const chiefInput = screen.getByPlaceholderText('Keluhan utama pasien saat ini...');
    fireEvent.change(chiefInput, { target: { value: 'Gigi berlubang' } });

    // Isi Diagnosa (A) dan Terapi (P) tetapi TANPA kode ICD-10 Primer
    const allTextInputs = document.querySelectorAll('input[type="text"]');
    // Cari input Diagnosa (A) dan Terapi (P) dari label terdekat
    const diagLabel = screen.getByText(/Diagnosa \(A\)/i);
    const diagInput = diagLabel.parentElement.querySelector('input');
    const terapiLabel = screen.getByText(/Terapi\/Tindakan \(P\)/i);
    const terapiInput = terapiLabel.parentElement.querySelector('input');
    fireEvent.change(diagInput, { target: { value: 'Karies dentin' } });
    fireEvent.change(terapiInput, { target: { value: 'Tambal komposit' } });

    // Klik Simpan -> harus diblok!
    const saveBtn = screen.getByRole('button', { name: /Simpan Rekam Medis/i });
    fireEvent.click(saveBtn);

    await waitFor(() => {
      expect(screen.getByText(/Pilih diagnosis ICD-10 Primer untuk kunjungan ini sebelum menyimpan/i)).toBeTruthy();
    });
    expect(visitServiceMock.createVisit).not.toHaveBeenCalled();
    expect(visitServiceMock.updateVisit).not.toHaveBeenCalled();

    // Sekarang pilih K02.1 sebagai primer lalu simpan -> createVisit dipanggil membawa jam_kunjungan HH:MM
    const searchDiag = screen.getByPlaceholderText('Cari kode / nama diagnosis...');
    fireEvent.change(searchDiag, { target: { value: 'K02.1' } });
    fireEvent.click(await screen.findByRole('button', { name: /K02\.1/i }));

    fireEvent.click(saveBtn);

    await waitFor(() => {
      expect(visitServiceMock.createVisit).toHaveBeenCalledTimes(1);
    });
    const payload = visitServiceMock.createVisit.mock.calls[0][0];
    expect(payload.jam_kunjungan).toMatch(/^([01]\d|2[0-3]):[0-5]\d$/);
    expect(payload.kode_icd10).toBe('K02.1');
    expect(allTextInputs.length).toBeGreaterThan(0);

    // Uji helper getJamSekarangWIB pada timestamp UTC yang diketahui (03:05 UTC = 10:05 WIB)
    expect(getJamSekarangWIB(new Date('2026-12-06T03:05:00.000Z'))).toBe('10:05');
  });

  // ── P-5: Rasio outbox tidak 0.00 bila ada encounter, dan tampil "—" bila tidak terbaca ──
  it('P-5: hitungRasioOutbox menghitung rasio dari jumlah encounter visits (bukan outbox) dan menampilkan "—" jika tidak terbaca', () => {
    const outbox = [
      { resource_type: 'Condition', status: 'success' },
      { resource_type: 'Condition', status: 'success' },
      { resource_type: 'Composition', status: 'success' },
      { resource_type: 'Condition', status: 'pending' },
    ];
    // Meski 0 item Encounter di outbox, bila ada 2 encounter di visits -> Condition:Encounter = 1.00, Composition:Encounter = 0.50
    expect(hitungRasioOutbox(outbox, 2)).toEqual({
      conditionRatio: '1.00',
      compositionRatio: '0.50',
    });

    // Bila kolom satusehat_encounter_id tidak dapat dibaca (null) -> "—", bukan 0.00
    expect(hitungRasioOutbox(outbox, null)).toEqual({
      conditionRatio: '—',
      compositionRatio: '—',
    });
  });
});
