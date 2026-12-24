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

vi.mock('../components/medical-record/ConsentFormModal', () => ({ default: ({ visit }) => <div data-testid="consent-stub">{visit.id}</div> }));
vi.mock('../components/recall/RecallSectionRM', () => ({ default: () => null }));
vi.mock('../components/recall/RecallKonfirmasiModal', () => ({ default: () => null }));
vi.mock('../components/treatment-plan/CompleteStageOfferModal', () => ({ default: () => null }));
vi.mock('../components/lab/DentalLabOrderModal', () => ({ default: () => null }));

import MedicalRecordForm, { formatPesanGagalHapusKunjungan } from '../components/medical-record/MedicalRecordForm';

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
    const hariIni = getTanggalHariIniWIB();
    patientServiceMock.getPatientWithDetails.mockResolvedValue(
      makePatientPayload([
        {
          id: 'visit-saved-1',
          tanggal_kunjungan: hariIni,
          status: 'ongoing',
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

    // cariKunjunganAktif (K-3): utamakan _isNew terakhir, lalu hari ini WIB yg belum completed & belum locked; selain itu null
    const vLocked = { id: 'v1', tanggal_kunjungan: '2026-12-06', status: 'ongoing', is_locked: true };
    const vKemarin = { id: 'v2', tanggal_kunjungan: '2026-12-05', status: 'ongoing', is_locked: false };
    const vCompleted = { id: 'v3', tanggal_kunjungan: '2026-12-06', status: 'completed', is_locked: false };
    const vHariIni = { id: 'v4', tanggal_kunjungan: '2026-12-06', status: 'ongoing', is_locked: false };
    const vNew = { id: 12345, _isNew: true, tanggal_kunjungan: '2026-12-06' };
    expect(cariKunjunganAktif([vLocked, vKemarin, vCompleted], '2026-12-06')).toBeNull();
    expect(cariKunjunganAktif([vLocked, vKemarin, vHariIni], '2026-12-06')?.id).toBe('v4');
    expect(cariKunjunganAktif([vLocked, vHariIni, vNew], '2026-12-06')?.id).toBe(12345);
  });

  // ── P-2 (UI): Sinkron Keluhan Utama ⇄ S dua arah & terisi ulang saat RM dibuka ──
  it('P-2 (UI): mengetik Keluhan Utama mengisi Keluhan (S) kunjungan aktif, dan sebaliknya, serta terisi ulang saat RM dibuka', async () => {
    const hariIni = getTanggalHariIniWIB();
    patientServiceMock.getPatientWithDetails.mockResolvedValue(
      makePatientPayload([
        {
          id: 'visit-saved-1',
          tanggal_kunjungan: hariIni,
          status: 'ongoing',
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
    const terapiInput = terapiLabel.parentElement.querySelector('textarea');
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

    // Uji SATUSEHAT 22 Des 2026: P terisi tanpa tindakan dari daftar → konfirmasi dulu.
    expect(await screen.findByText('Tindakan Belum Dipilih')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Tetap Simpan' }));

    await waitFor(() => {
      expect(visitServiceMock.createVisit).toHaveBeenCalledTimes(1);
    });
    const payload = visitServiceMock.createVisit.mock.calls[0][0];
    expect(payload.jam_kunjungan).toMatch(/^([01]\d|2[0-3]):[0-5]\d$/);
    expect(payload.kode_icd10).toBe('K02.1');
    // D1 (24 Des 2026): kunjungan baru tidak boleh lahir berstatus selesai, tindakannya jadi tidak tercatat.
    expect(payload.status).toBe('scheduled');
    expect(allTextInputs.length).toBeGreaterThan(0);

    // Uji helper getJamSekarangWIB pada timestamp UTC yang diketahui (03:05 UTC = 10:05 WIB)
    expect(getJamSekarangWIB(new Date('2026-12-06T03:05:00.000Z'))).toBe('10:05');
  });

  // ── K-2: Pasien dengan 1 kunjungan lama completed tanpa ICD + 1 kunjungan baru K02.1 -> simpan berhasil ──
  it('K-2: pasien dengan kunjungan lama completed tanpa ICD-10 plus kunjungan baru K02.1 berhasil disimpan', async () => {
    patientServiceMock.getPatientWithDetails.mockResolvedValue(
      makePatientPayload([
        {
          id: 'visit-old-completed',
          tanggal_kunjungan: '2026-11-20',
          status: 'completed',
          keluhan: 'Kontrol lama',
          diagnosa: 'Gingivitis ringan',
          terapi: 'Scaling',
          kode_icd10: '',
          is_locked: false,
        },
      ])
    );

    renderWithToast(<MedicalRecordForm />);
    await waitFor(() => expect(screen.getByDisplayValue('Kontrol lama')).toBeTruthy());

    // Tambah kunjungan baru hari ini dengan K02.1
    fireEvent.click(screen.getByRole('button', { name: /Tambah Kunjungan/i }));
    const chiefInput = screen.getByPlaceholderText('Keluhan utama pasien saat ini...');
    fireEvent.change(chiefInput, { target: { value: 'Ngilu gigi 46 hari ini' } });

    const searchDiag = screen.getByPlaceholderText('Cari kode / nama diagnosis...');
    fireEvent.change(searchDiag, { target: { value: 'K02.1' } });
    fireEvent.click(await screen.findByRole('button', { name: /K02\.1/i }));

    // Isi Terapi (P) pada kunjungan baru (terakhir)
    const terapiLabels = screen.getAllByText(/Terapi\/Tindakan \(P\)/i);
    const newTerapiInput = terapiLabels[terapiLabels.length - 1].parentElement.querySelector('textarea');
    fireEvent.change(newTerapiInput, { target: { value: 'Tambal komposit' } });

    // "Pilih Tindakan" menutup peringatan, menggulir ke pemilih tindakan, dan TIDAK menyimpan.
    const gulir = vi.fn();
    Element.prototype.scrollIntoView = gulir;
    fireEvent.click(screen.getByRole('button', { name: /Simpan Rekam Medis/i }));
    expect(await screen.findByText('Tindakan Belum Dipilih')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Pilih Tindakan' }));
    expect(gulir).toHaveBeenCalled();
    expect(gulir.mock.contexts[0].id).toBe('pemilih-tindakan');
    expect(screen.queryByText('Tindakan Belum Dipilih')).not.toBeInTheDocument();
    expect(visitServiceMock.createVisit).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: /Simpan Rekam Medis/i }));

    // Uji SATUSEHAT 22 Des 2026: P terisi tanpa tindakan dari daftar → konfirmasi dulu.
    expect(await screen.findByText('Tindakan Belum Dipilih')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Tetap Simpan' }));

    await waitFor(() => {
      expect(visitServiceMock.createVisit).toHaveBeenCalledTimes(1);
    });
    expect(visitServiceMock.createVisit.mock.calls[0][0].kode_icd10).toBe('K02.1');
  });

  // ── K-3: Pasien lama tanpa kunjungan aktif -> Keluhan Utama kosong, mengetik membuat draf baru tanpa ubah catatan kemarin ──
  it('K-3: RM pasien lama tanpa kunjungan aktif menampilkan Keluhan Utama kosong, dan mengetik membuat draf baru tanpa mengubah kunjungan kemarin', async () => {
    patientServiceMock.getPatientWithDetails.mockResolvedValue(
      makePatientPayload([
        {
          id: 'visit-yesterday',
          tanggal_kunjungan: '2026-12-05',
          status: 'completed',
          keluhan: 'Keluhan kemarin utuh',
          diagnosa: 'K04.0 Pulpitis',
          terapi: 'PSA',
          kode_icd10: 'K04.0',
          is_locked: false,
        },
      ])
    );

    renderWithToast(<MedicalRecordForm />);
    const chiefInput = await screen.findByPlaceholderText('Keluhan utama pasien saat ini...');
    expect(chiefInput.value).toBe('');
    expect(screen.getByDisplayValue('Keluhan kemarin utuh')).toBeTruthy();

    // Mengetik di Keluhan Utama saat aktif=null otomatis membuat draf kunjungan baru
    fireEvent.change(chiefInput, { target: { value: 'Keluhan hari ini baru' } });
    await waitFor(() => {
      expect(screen.getAllByDisplayValue('Keluhan hari ini baru')).toHaveLength(2);
    });
    // Kunjungan kemarin tetap utuh tidak tertimpa
    expect(screen.getByDisplayValue('Keluhan kemarin utuh')).toBeTruthy();
  });

  // ── K-4: Kunjungan baru tidak mewarisi diagnosis lama (K04.0) ──
  it('K-4: pasien dengan K04.0 di kunjungan lama lalu klik Tambah Kunjungan -> daftar atas kosong & kunjungan baru tidak membawa K04.0', async () => {
    const payload = makePatientPayload([
      {
        id: 'visit-lama-k04',
        tanggal_kunjungan: '2026-12-01',
        status: 'completed',
        keluhan: 'Sakit gigi lalu',
        diagnosa: 'K04.0 Pulpitis',
        terapi: 'PSA',
        kode_icd10: 'K04.0',
        is_locked: false,
      },
    ]);
    payload.data.clinicalData.diagnosis_list = [{ code: 'K04.0', name: 'Pulpitis' }];
    patientServiceMock.getPatientWithDetails.mockResolvedValue(payload);

    renderWithToast(<MedicalRecordForm />);
    await waitFor(() => expect(screen.getByDisplayValue('Sakit gigi lalu')).toBeTruthy());

    // Saat dimuat tanpa kunjungan aktif, daftar diagnosis atas kosong
    expect(screen.getByText('Belum ada diagnosis terpilih')).toBeTruthy();

    // Klik Tambah Kunjungan -> daftar atas tetap kosong & kunjungan baru tidak mewarisi K04.0
    fireEvent.click(screen.getByRole('button', { name: /Tambah Kunjungan/i }));
    await waitFor(() => {
      expect(screen.getByText('Belum ada diagnosis terpilih')).toBeTruthy();
      expect(screen.getByText(/Wajib untuk SATUSEHAT: pilih minimal 1 diagnosis ICD-10 Primer/i)).toBeTruthy();
    });
    // Hanya 1 input ICD-10 (milik kunjungan lama K04.0), kunjungan baru punya 0 baris ICD
    const icdInputs = screen.getAllByTestId(/icd10-/);
    expect(icdInputs).toHaveLength(1);
    expect(icdInputs[0].value).toBe('K04.0');
  });

  // ── L15c (1): Pasien dengan kunjungan kemarin tanpa kunjungan aktif -> ringkasan tampil, simpan odontogram berhasil tanpa galat keluhan ──
  it('L15c-1: pasien dengan kunjungan kemarin tanpa kunjungan aktif menampilkan kartu ringkasan baca-saja dan simpan odontogram berhasil tanpa galat keluhan', async () => {
    patientServiceMock.getPatientWithDetails.mockResolvedValue(
      makePatientPayload([
        {
          id: 'visit-kemarin-ringkas',
          tanggal_kunjungan: '2026-12-05',
          status: 'completed',
          keluhan: 'Gigi geraham ngilu\nKeluhan tambahan: Gusi bengkak ringan',
          diagnosa: 'K02.1 Karies dentin',
          terapi: 'Tambal komposit',
          kode_icd10: 'K02.1',
          is_locked: false,
        },
      ])
    );

    renderWithToast(<MedicalRecordForm />);

    const card = await screen.findByTestId('ringkasan-kunjungan-terakhir');
    expect(card.textContent).toMatch(/Kunjungan terakhir ·/i);
    expect(card.textContent).toMatch(/Keluhan:\s*Gigi geraham ngilu/i);
    expect(card.textContent).toMatch(/Keluhan tambahan:\s*Gusi bengkak ringan/i);
    expect(card.textContent).toMatch(/Diagnosis:\s*K02\.1/i);
    expect(card.textContent).toMatch(/Lihat di riwayat/i);
    expect(card.textContent).toMatch(/Ketik keluhan baru di bawah untuk memulai kunjungan hari ini\./i);

    // Simpan odontogram / riwayat penyakit tanpa mengisi Keluhan Utama -> harus berhasil tanpa galat keluhan
    fireEvent.click(screen.getByRole('button', { name: /Simpan Rekam Medis/i }));

    await waitFor(() => {
      expect(patientServiceMock.saveToothConditions).toHaveBeenCalledTimes(1);
    });
    expect(screen.queryByText(/Keluhan Utama wajib diisi/i)).toBeNull();
  });

  // ── L15c (2): Setelah mengetik Keluhan Utama -> ringkasan hilang, draf kunjungan baru dibuat, dan validasi keluhan aktif ──
  it('L15c-2: setelah mengetik Keluhan Utama, kartu ringkasan hilang, draf kunjungan baru dibuat, dan validasi keluhan menjadi aktif', async () => {
    patientServiceMock.getPatientWithDetails.mockResolvedValue(
      makePatientPayload([
        {
          id: 'visit-kemarin-no-icd',
          tanggal_kunjungan: '2026-12-05',
          status: 'completed',
          keluhan: 'Kontrol rutin kemarin',
          diagnosa: 'Sehat',
          terapi: 'Edukasi',
          kode_icd10: '',
          is_locked: false,
        },
      ])
    );

    renderWithToast(<MedicalRecordForm />);

    const card = await screen.findByTestId('ringkasan-kunjungan-terakhir');
    expect(card.textContent).toMatch(/— belum ada ICD-10/i);

    // Ketik Keluhan Utama -> ringkasan hilang & draf kunjungan baru terbentuk
    const chiefInput = screen.getByPlaceholderText('Keluhan utama pasien saat ini...');
    fireEvent.change(chiefInput, { target: { value: 'Sakit gigi baru hari ini' } });

    await waitFor(() => {
      expect(screen.queryByTestId('ringkasan-kunjungan-terakhir')).toBeNull();
      expect(screen.getAllByDisplayValue('Sakit gigi baru hari ini')).toHaveLength(2);
    });

    // Kosongkan lagi Keluhan Utama sementara draf kunjungan aktif masih ada -> validasi keluhan wajib aktif!
    fireEvent.change(chiefInput, { target: { value: '' } });
    fireEvent.click(screen.getByRole('button', { name: /Simpan Rekam Medis/i }));

    await waitFor(() => {
      expect(screen.getByText(/Keluhan Utama wajib diisi/i)).toBeTruthy();
    });
    expect(visitServiceMock.createVisit).not.toHaveBeenCalled();
  });

  // ── F32 (24 Des 2026): jadwal mendatang & kunjungan yang tidak diubah tidak ikut disimpan atau diselesaikan ──
  it('F32: simpan kunjungan baru hari ini tidak menyentuh jadwal mendatang; tindakan menempel ke kunjungan baru', async () => {
    visitServiceMock.replaceVisitTreatments.mockResolvedValue({ success: true });
    const muat = makePatientPayload([
      { id: 'visit-depan', tanggal_kunjungan: '2099-12-28', status: 'scheduled', keluhan: '', diagnosa: '', terapi: '', kode_icd10: '' },
      { id: 'visit-lalu', tanggal_kunjungan: '2026-01-05', status: 'completed', keluhan: 'Ngilu', diagnosa: 'K02.1', terapi: 'Tambal', kode_icd10: 'K02.1' },
    ]);
    muat.data.clinicalData.treatment_list = [{ id: 't-lama', name: 'Scaling Lama', cost: 350000 }];
    patientServiceMock.getPatientWithDetails.mockResolvedValue(muat);
    renderWithToast(<MedicalRecordForm />);
    expect((await screen.findAllByText(/Scaling Lama/)).length).toBeGreaterThan(0);

    fireEvent.change(screen.getByPlaceholderText('Keluhan utama pasien saat ini...'), { target: { value: 'Gusi berdarah' } });
    // F33: tindakan kunjungan lama tidak terbawa
    await waitFor(() => expect(screen.queryByText(/Scaling Lama/)).toBeNull());

    fireEvent.click(screen.getByRole('button', { name: /Simpan Rekam Medis/i }));
    // Hanya kunjungan baru yang diminta lengkap (jadwal mendatang & kunjungan lama tidak).
    await waitFor(() => expect(screen.getAllByText(/Diagnosa \(A\) wajib diisi/)).toHaveLength(1));
    expect(visitServiceMock.updateVisit).not.toHaveBeenCalled();
  });

  it('F32: menyimpan tanpa kunjungan hari ini tidak mengubah jadwal mendatang', async () => {
    patientServiceMock.getPatientWithDetails.mockResolvedValue(makePatientPayload([
      { id: 'visit-depan', tanggal_kunjungan: '2099-12-28', status: 'scheduled', keluhan: '', diagnosa: '', terapi: '', kode_icd10: '' },
    ]));
    renderWithToast(<MedicalRecordForm />);
    fireEvent.click(await screen.findByRole('button', { name: /Simpan Rekam Medis/i }));
    await waitFor(() => expect(patientServiceMock.saveMedicalHistory).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(patientServiceMock.getPatientWithDetails).toHaveBeenCalledTimes(2));
    expect(visitServiceMock.updateVisit).not.toHaveBeenCalled();
    expect(visitServiceMock.createVisit).not.toHaveBeenCalled();
  });

  // ── Temuan saat menulis buku panduan (24 Des 2026) ──
  const hariIni = () => new Date(Date.now() + 7 * 3600 * 1000).toISOString().slice(0, 10);

  it('tanda vital kunjungan lama tidak mengisi formulir hari ini; pengukuran hari ini tetap terisi', async () => {
    const baris = { id: 'tv-1', sistol: 151, diastol: 97, nadi: 88, pernapasan: 20, suhu: 36.5, kesadaran: 0 };
    patientServiceMock.getPatientWithDetails.mockResolvedValue(makePatientPayload([]));
    patientServiceMock.getTandaVitalByPatient.mockResolvedValue({ success: true, data: [{ ...baris, diukur_pada: '2026-01-05T03:00:00Z' }] });
    const { unmount } = renderWithToast(<MedicalRecordForm />);
    expect(await screen.findByText(/151\/97 mmHg/)).toBeTruthy();
    expect(screen.queryByDisplayValue('151')).toBeNull();
    unmount();

    patientServiceMock.getTandaVitalByPatient.mockResolvedValue({ success: true, data: [{ ...baris, diukur_pada: new Date().toISOString() }] });
    renderWithToast(<MedicalRecordForm />);
    expect(await screen.findByDisplayValue('151')).toBeTruthy();
  });

  it('Informed Consent pada kunjungan baru mencatat kunjungan terjadwal lebih dulu, sekali saja', async () => {
    visitServiceMock.createVisit.mockResolvedValue({ success: true, data: { id: 'visit-consent', tanggal_kunjungan: hariIni(), status: 'scheduled' } });
    patientServiceMock.getPatientWithDetails.mockResolvedValue(makePatientPayload([
      { id: 'visit-lalu', tanggal_kunjungan: '2026-01-05', status: 'completed', is_locked: true, keluhan: 'Ngilu', diagnosa: 'K02.1', terapi: 'Tambal', kode_icd10: 'K02.1' },
    ]));
    renderWithToast(<MedicalRecordForm />);
    fireEvent.change(await screen.findByPlaceholderText('Keluhan utama pasien saat ini...'), { target: { value: 'Gigi goyang' } });
    fireEvent.click(await screen.findByRole('button', { name: /Informed Consent/ }));
    expect((await screen.findByTestId('consent-stub')).textContent).toBe('visit-consent');
    expect(visitServiceMock.createVisit).toHaveBeenCalledTimes(1);
    expect(visitServiceMock.createVisit.mock.calls[0][0]).toMatchObject({ status: 'scheduled', keluhan: 'Gigi goyang' });
    // Kunjungan sudah tercatat: membuka consent lagi tidak membuat kunjungan kedua.
    fireEvent.click(screen.getByRole('button', { name: /Informed Consent/ }));
    await waitFor(() => expect(screen.getByTestId('consent-stub')).toBeTruthy());
    expect(visitServiceMock.createVisit).toHaveBeenCalledTimes(1);
  });

  it('Pemeriksaan (O) terlihat dan bisa diubah; tindakan mengisi Terapi (P) tanpa menimpa tulisan dokter', async () => {
    const { treatmentService } = await import('../services/treatmentService');
    treatmentService.getAllTreatments.mockResolvedValue({ success: true, data: [
      { id: 't1', nama_treatment: 'Scaling', harga_dasar: 300000, is_active: true },
      { id: 't2', nama_treatment: 'Tambal Komposit', harga_dasar: 400000, is_active: true },
    ] });
    patientServiceMock.getPatientWithDetails.mockResolvedValue(makePatientPayload([
      { id: 'visit-kini', tanggal_kunjungan: hariIni(), status: 'scheduled', keluhan: 'Karang gigi', pemeriksaan_fisik: 'Kalkulus regio bawah', diagnosa: '', terapi: '', kode_icd10: '' },
    ]));
    const { container } = renderWithToast(<MedicalRecordForm />);
    const o = await screen.findByLabelText('Pemeriksaan (O)');
    expect(o.value).toBe('Kalkulus regio bawah');
    fireEvent.change(o, { target: { value: 'Kalkulus semua regio' } });
    expect(screen.getByLabelText('Pemeriksaan (O)').value).toBe('Kalkulus semua regio');

    const kolomP = () => screen.getByText(/Terapi\/Tindakan \(P\)/).parentElement.querySelector('textarea');
    const pilih = async (nama) => {
      const cari = container.querySelector('#cari-tindakan');
      fireEvent.focus(cari);
      fireEvent.change(cari, { target: { value: nama } });
      const opsi = await screen.findAllByText(nama);
      fireEvent.click(opsi[opsi.length - 1]);
    };
    await pilih('Scaling');
    await waitFor(() => expect(kolomP().value).toBe('Scaling'));
    fireEvent.change(kolomP(), { target: { value: 'Scaling rahang bawah, kontrol 1 minggu' } });
    await pilih('Tambal Komposit');
    expect(kolomP().value).toBe('Scaling rahang bawah, kontrol 1 minggu');
  });
});
