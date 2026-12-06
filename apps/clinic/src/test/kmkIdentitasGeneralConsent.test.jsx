import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';

const mocks = vi.hoisted(() => ({
  simpanGeneralConsent: vi.fn(),
  getGeneralConsentAktif: vi.fn(),
  generateGeneralConsentPdf: vi.fn(),
  getPatientById: vi.fn(),
  updatePatient: vi.fn(),
  getVisitsByPatient: vi.fn(),
  getAllDoctors: vi.fn(),
  getLatestSatuSehatConsent: vi.fn(),
  getConsentSummary: vi.fn(),
  getDataSubjectRequests: vi.fn(),
  checkRetentionStatus: vi.fn(),
  toastSuccess: vi.fn(),
  toastError: vi.fn(),
}));

vi.mock('../services/generalConsentService', () => ({
  simpanGeneralConsent: (...a) => mocks.simpanGeneralConsent(...a),
  getGeneralConsentAktif: (...a) => mocks.getGeneralConsentAktif(...a),
  generalConsentService: {
    simpanGeneralConsent: (...a) => mocks.simpanGeneralConsent(...a),
    getGeneralConsentAktif: (...a) => mocks.getGeneralConsentAktif(...a),
  },
}));

vi.mock('../utils/generalConsentPdfGenerator', async (importOriginal) => {
  const actual = await importOriginal();
  return {
    ...actual,
    generateGeneralConsentPdf: (...a) => mocks.generateGeneralConsentPdf(...a),
  };
});

vi.mock('../services/patientService', () => ({
  patientService: {
    getPatientById: (...a) => mocks.getPatientById(...a),
    updatePatient: (...a) => mocks.updatePatient(...a),
  },
}));

vi.mock('../services/visitService', () => ({
  visitService: {
    getVisitsByPatient: (...a) => mocks.getVisitsByPatient(...a),
    getAllDoctors: (...a) => mocks.getAllDoctors(...a),
  },
}));

vi.mock('../services/consentService', () => ({
  consentService: {
    getLatestSatuSehatConsent: (...a) => mocks.getLatestSatuSehatConsent(...a),
    getConsentSummary: (...a) => mocks.getConsentSummary(...a),
  },
}));

vi.mock('../services/pdpService', () => ({
  pdpService: {
    getDataSubjectRequests: (...a) => mocks.getDataSubjectRequests(...a),
    checkRetentionStatus: (...a) => mocks.checkRetentionStatus(...a),
  },
}));

vi.mock('../services/satusehatService', () => ({
  satusehatService: { syncPatient: vi.fn() },
}));

vi.mock('../contexts/AuthContext', () => ({
  useAuth: () => ({
    userProfile: { id: 'staff-1', full_name: 'Siti Resepsionis', role: 'resepsionis', clinic_id: 'c-1' },
  }),
}));

vi.mock('../contexts/ClinicSettingsContext', () => ({
  useClinicSettingsOptional: () => ({
    settings: { clinic_name: 'Klinik Gigi Dentiva', clinic_address: 'Jl. Kesehatan No. 1' },
  }),
}));

vi.mock('../components/common/ToastNotification', () => ({
  useToast: () => ({
    success: mocks.toastSuccess,
    error: mocks.toastError,
    info: vi.fn(),
  }),
}));

vi.mock('../components/common/PhotoUpload', () => ({
  default: () => <div data-testid="photo-upload-mock" />,
}));

vi.mock('../components/lab/DentalLabOrderModal', () => ({
  default: () => null,
}));

vi.mock('../components/treatment-plan/TreatmentPlanTab', () => ({
  default: () => null,
}));

import { validasiIdentitasKmk } from '../utils/wilayahLoader';
import { GENERAL_CONSENT_ITEMS } from '../utils/generalConsentPdfGenerator';
import GeneralConsentModal from '../components/patient/GeneralConsentModal';
import PatientDetail from '../components/patient/PatientDetail';

const mockCtx = {
  save: vi.fn(),
  restore: vi.fn(),
  setTransform: vi.fn(),
  fillRect: vi.fn(),
  beginPath: vi.fn(),
  moveTo: vi.fn(),
  lineTo: vi.fn(),
  stroke: vi.fn(),
  drawImage: vi.fn(),
  fillStyle: '',
  strokeStyle: '',
  lineWidth: 1,
  lineCap: 'round',
  lineJoin: 'round',
};

function drawStrokeOnCanvas(canvas) {
  fireEvent.pointerDown(canvas, { clientX: 20, clientY: 20, pointerId: 1 });
  fireEvent.pointerMove(canvas, { clientX: 80, clientY: 50, pointerId: 1 });
  fireEvent.pointerUp(canvas, { clientX: 80, clientY: 50, pointerId: 1 });
}

describe('L13-1 · Validasi Identitas KMK 1423/2022 (RT, RW, Kode Pos, Negara)', () => {
  it('menerima seluruh field opsional dalam keadaan kosong atau null', () => {
    expect(validasiIdentitasKmk({}).valid).toBe(true);
    expect(validasiIdentitasKmk({ rt: '', rw: '', kode_pos: '', negara: '' }).valid).toBe(true);
    expect(validasiIdentitasKmk({ rt: null, rw: undefined, kode_pos: null, negara: null }).valid).toBe(true);
  });

  it('menerima angka RT/RW (1–3 digit), Kode Pos (5 digit), dan kode negara ISO-2 kapital', () => {
    const res = validasiIdentitasKmk({ rt: '5', rw: '012', kode_pos: '20153', negara: 'ID' });
    expect(res.valid).toBe(true);
    expect(res.errors).toEqual({});
  });

  it('menolak RT/RW/Kode Pos dengan huruf atau panjang tidak sesuai serta kode negara tidak valid', () => {
    const res = validasiIdentitasKmk({ rt: '1234', rw: 'AB', kode_pos: '1234', negara: 'id' });
    expect(res.valid).toBe(false);
    expect(res.errors.rt).toBeTruthy();
    expect(res.errors.rw).toBeTruthy();
    expect(res.errors.kode_pos).toBeTruthy();
    expect(res.errors.negara).toBeTruthy();
  });
});

describe('L13-1 & L13-2 · PatientDetail kompatibilitas pasien lama & lencana General Consent', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.getAllDoctors.mockResolvedValue({ success: true, data: [] });
    mocks.getVisitsByPatient.mockResolvedValue({ success: true, data: [] });
    mocks.getLatestSatuSehatConsent.mockResolvedValue({ success: true, data: null });
    mocks.getConsentSummary.mockResolvedValue({ success: true, data: [] });
    mocks.getDataSubjectRequests.mockResolvedValue({ success: true, data: [] });
    mocks.checkRetentionStatus.mockReturnValue({ isExpired: false, label: 'Aktif', retentionYears: 5 });
  });

  it('pasien lama tanpa kode_provinsi tetap menampilkan nama wilayah lama dan lencana General Consent: Belum', async () => {
    mocks.getPatientById.mockResolvedValue({
      success: true,
      data: {
        id: 'pat-legacy-1',
        no_rm: 'RM-0001',
        nama_lengkap: 'Andi Pasien Lama',
        jenis_kelamin: 'Laki-laki',
        status: 'active',
        provinsi: 'Sumatera Utara',
        kabupaten: 'Kota Medan',
        kecamatan: 'Medan Baru',
        desa: 'Petisah Hulu',
        kode_provinsi: null,
        kode_kabupaten: null,
        kode_kecamatan: null,
        kode_desa: null,
        alamat_detail: 'Jl. Gatot Subroto No. 8',
      },
    });
    mocks.getGeneralConsentAktif.mockResolvedValue({ success: true, data: null });

    render(
      <MemoryRouter initialEntries={['/pasien/pat-legacy-1']}>
        <Routes>
          <Route path="/pasien/:patientId" element={<PatientDetail />} />
        </Routes>
      </MemoryRouter>
    );

    await waitFor(() => expect(screen.getAllByText('Andi Pasien Lama').length).toBeGreaterThan(0));
    expect(screen.getByText('Sumatera Utara')).toBeTruthy();
    expect(screen.getByText('Kota Medan')).toBeTruthy();
    expect(screen.getByText('Medan Baru')).toBeTruthy();
    expect(screen.getByText('Petisah Hulu')).toBeTruthy();
    expect(screen.getByTestId('general-consent-badge').textContent).toContain('General Consent: Belum');
    expect(screen.getByRole('button', { name: /Isi General Consent/i })).toBeTruthy();
  });

  it('menampilkan lencana General Consent: Sudah serta tombol Perbarui dan Cetak bila sudah ada', async () => {
    mocks.getPatientById.mockResolvedValue({
      success: true,
      data: {
        id: 'pat-2',
        no_rm: 'RM-0002',
        nama_lengkap: 'Dewi Kartika',
        jenis_kelamin: 'Perempuan',
        status: 'active',
        provinsi: 'Jawa Barat',
        kode_provinsi: '32',
      },
    });
    mocks.getGeneralConsentAktif.mockResolvedValue({
      success: true,
      data: {
        id: 'gc-1',
        patient_id: 'pat-2',
        ketentuan_pembayaran: true,
        hak_kewajiban: true,
        tata_tertib: true,
        kebutuhan_penerjemah: false,
        kebutuhan_rohaniawan: false,
        pelepasan_info_penjamin: true,
        pelepasan_info_fasyankes_rujukan: true,
        penanggung_jawab_nama: 'Dewi Kartika',
        penanggung_jawab_hubungan: 'diri_sendiri',
        petugas_nama: 'Siti Resepsionis',
        signed_at: '2026-12-06T03:00:00Z',
      },
    });

    render(
      <MemoryRouter initialEntries={['/pasien/pat-2']}>
        <Routes>
          <Route path="/pasien/:patientId" element={<PatientDetail />} />
        </Routes>
      </MemoryRouter>
    );

    await waitFor(() => expect(screen.getAllByText('Dewi Kartika').length).toBeGreaterThan(0));
    expect(screen.getByTestId('general-consent-badge').textContent).toContain('General Consent: Sudah');
    expect(screen.getByRole('button', { name: /Perbarui General Consent/i })).toBeTruthy();
    const btnCetak = screen.getByRole('button', { name: /^Cetak$/i });
    fireEvent.click(btnCetak);
    expect(mocks.generateGeneralConsentPdf).toHaveBeenCalledTimes(1);
  });
});

describe('L13-2 · GeneralConsentModal', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    HTMLCanvasElement.prototype.getContext = vi.fn(() => mockCtx);
    HTMLCanvasElement.prototype.toDataURL = vi.fn(() => 'data:image/png;base64,SIGNDATA');
    HTMLCanvasElement.prototype.getBoundingClientRect = vi.fn(() => ({
      left: 0,
      top: 0,
      width: 300,
      height: 140,
      right: 300,
      bottom: 140,
    }));
  });

  it('menolak simpan bila belum semua 7 butir dijawab atau TTD belum terisi', async () => {
    render(
      <GeneralConsentModal
        isOpen
        patient={{ id: 'p-1', nama_lengkap: 'Budi Santoso', no_rm: 'RM-101' }}
        onSaved={vi.fn()}
        onSkip={vi.fn()}
      />
    );

    // Belum mengisi 7 butir
    fireEvent.click(screen.getByRole('button', { name: /^Simpan$/i }));
    expect(screen.getByRole('alert').textContent).toContain('7 butir');
    expect(mocks.simpanGeneralConsent).not.toHaveBeenCalled();

    // Isi semua 7 butir tetapi belum tanda tangan
    for (const item of GENERAL_CONSENT_ITEMS) {
      fireEvent.click(screen.getByTestId(`gc-${item.key}-ya`));
    }
    fireEvent.click(screen.getByRole('button', { name: /^Simpan$/i }));
    expect(screen.getByRole('alert').textContent).toContain('Tanda tangan');
    expect(mocks.simpanGeneralConsent).not.toHaveBeenCalled();
  });

  it('mengirim payload persis sesuai kontrak simpan_general_consent (7 boolean + keluarga + TTD dataURL)', async () => {
    const onSaved = vi.fn();
    mocks.simpanGeneralConsent.mockResolvedValue({
      success: true,
      data: { id: 'gc-new-1', signed_at: '2026-12-06T04:00:00Z' },
    });

    render(
      <GeneralConsentModal
        isOpen
        patient={{ id: 'p-99', nama_lengkap: 'Rina Wijaya', no_rm: 'RM-099' }}
        onSaved={onSaved}
        onSkip={vi.fn()}
      />
    );

    // Jawab 7 butir dengan kombinasi Ya/Tidak
    fireEvent.click(screen.getByTestId('gc-ketentuan_pembayaran-ya'));
    fireEvent.click(screen.getByTestId('gc-hak_kewajiban-ya'));
    fireEvent.click(screen.getByTestId('gc-tata_tertib-ya'));
    fireEvent.click(screen.getByTestId('gc-kebutuhan_penerjemah-tidak'));
    fireEvent.click(screen.getByTestId('gc-kebutuhan_rohaniawan-tidak'));
    fireEvent.click(screen.getByTestId('gc-pelepasan_info_penjamin-ya'));
    fireEvent.click(screen.getByTestId('gc-pelepasan_info_fasyankes_rujukan-ya'));

    // Tambah 1 anggota keluarga
    fireEvent.click(screen.getByRole('button', { name: /Tambah Keluarga/i }));
    fireEvent.change(screen.getByLabelText('Nama keluarga 1'), { target: { value: 'Hendra Wijaya' } });
    fireEvent.change(screen.getByLabelText('Hubungan keluarga 1'), { target: { value: 'Suami' } });

    // Tanda tangan kedua kanvas
    drawStrokeOnCanvas(screen.getByLabelText('Tanda Tangan Pasien / Penanggung Jawab'));
    drawStrokeOnCanvas(screen.getByLabelText('Tanda Tangan Petugas'));

    fireEvent.click(screen.getByRole('button', { name: /^Simpan$/i }));

    await waitFor(() => expect(mocks.simpanGeneralConsent).toHaveBeenCalledTimes(1));
    expect(mocks.simpanGeneralConsent).toHaveBeenCalledWith({
      patient_id: 'p-99',
      ketentuan_pembayaran: true,
      hak_kewajiban: true,
      tata_tertib: true,
      kebutuhan_penerjemah: false,
      kebutuhan_rohaniawan: false,
      pelepasan_info_penjamin: true,
      pelepasan_info_fasyankes_rujukan: true,
      keluarga_boleh_diberi_info: [{ nama: 'Hendra Wijaya', hubungan: 'Suami' }],
      penanggung_jawab_nama: 'Rina Wijaya',
      penanggung_jawab_hubungan: 'diri_sendiri',
      ttd_penanggung_jawab: 'data:image/png;base64,SIGNDATA',
      petugas_nama: 'Siti Resepsionis',
      ttd_petugas: 'data:image/png;base64,SIGNDATA',
    });
    expect(onSaved).toHaveBeenCalledTimes(1);
  });

  it('tombol "Nanti" menutup modal tanpa memanggil simpanGeneralConsent', () => {
    const onSkip = vi.fn();
    render(
      <GeneralConsentModal
        isOpen
        patient={{ id: 'p-1', nama_lengkap: 'Budi Santoso', no_rm: 'RM-101' }}
        onSaved={vi.fn()}
        onSkip={onSkip}
      />
    );

    fireEvent.click(screen.getByRole('button', { name: /^Nanti$/i }));
    expect(onSkip).toHaveBeenCalledTimes(1);
    expect(mocks.simpanGeneralConsent).not.toHaveBeenCalled();
  });
});
