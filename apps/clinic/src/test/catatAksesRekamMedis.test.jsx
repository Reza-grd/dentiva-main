import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';

const mocks = vi.hoisted(() => ({
  rpc: vi.fn(),
  from: vi.fn(),
  saveReferralLetter: vi.fn(),
  fetchPatientMedia: vi.fn(),
  toastSuccess: vi.fn(),
  toastError: vi.fn(),
  toastInfo: vi.fn(),
}));

vi.mock('../services/supabase', () => ({
  supabase: {
    rpc: mocks.rpc,
    from: mocks.from,
  },
}));

vi.mock('../services/patientService', () => ({
  patientService: {
    saveReferralLetter: mocks.saveReferralLetter,
  },
}));

vi.mock('../services/mediaService', () => ({
  mediaService: {
    fetchPatientMedia: mocks.fetchPatientMedia,
    uploadMedia: vi.fn(),
    deleteMedia: vi.fn(),
    updateMediaCaption: vi.fn(),
  },
}));

vi.mock('../components/common/ToastNotification', () => ({
  useToast: () => ({
    success: mocks.toastSuccess,
    error: mocks.toastError,
    info: mocks.toastInfo,
  }),
}));

vi.mock('../contexts/ClinicSettingsContext', () => ({
  useClinicSettingsOptional: () => ({
    settings: {
      clinic_name: 'Klinik Gigi Uji',
      clinic_address: 'Jl. Uji No. 1',
      clinic_phone: '08123456789',
      clinic_city: 'Bandung',
    },
  }),
  useClinicSettings: () => ({
    settings: { clinic_name: 'Klinik Gigi Uji' },
  }),
}));

import {
  catatAksesRekamMedis,
  useCatatLihatRekamMedis,
  JENIS_AKSES_RM,
} from '../lib/catatAksesRekamMedis';
import ReferralLetterModal from '../components/medical-record/ReferralLetterModal';
import PatientMediaUpload from '../components/medical-record/PatientMediaUpload';
import AuditLogPage from '../components/admin/AuditLogPage';

function DummyRekamMedisViewer({ patientId, aktif = true }) {
  useCatatLihatRekamMedis(patientId, aktif);
  return <div>Viewer {patientId || 'kosong'}</div>;
}

describe('catatAksesRekamMedis & pemantauan akses data sensitif (#22)', () => {
  const originalPrint = window.print;

  beforeEach(() => {
    vi.clearAllMocks();
    mocks.rpc.mockResolvedValue({ data: null, error: null });
    mocks.saveReferralLetter.mockResolvedValue({ success: true });
    mocks.fetchPatientMedia.mockResolvedValue({ success: true, data: [] });
    window.print = vi.fn();
  });

  afterEach(() => {
    window.print = originalPrint;
  });

  it('memanggil supabase.rpc catat_akses_rekam_medis untuk semua jenis akses yang sah', () => {
    expect(Array.from(JENIS_AKSES_RM)).toEqual(['lihat', 'cetak', 'ekspor', 'unduh']);

    for (const jenis of ['lihat', 'cetak', 'ekspor', 'unduh']) {
      catatAksesRekamMedis('pasien-123', jenis);
    }

    expect(mocks.rpc).toHaveBeenCalledTimes(4);
    expect(mocks.rpc).toHaveBeenNthCalledWith(1, 'catat_akses_rekam_medis', {
      p_patient_id: 'pasien-123',
      p_jenis: 'lihat',
    });
    expect(mocks.rpc).toHaveBeenNthCalledWith(2, 'catat_akses_rekam_medis', {
      p_patient_id: 'pasien-123',
      p_jenis: 'cetak',
    });
    expect(mocks.rpc).toHaveBeenNthCalledWith(3, 'catat_akses_rekam_medis', {
      p_patient_id: 'pasien-123',
      p_jenis: 'ekspor',
    });
    expect(mocks.rpc).toHaveBeenNthCalledWith(4, 'catat_akses_rekam_medis', {
      p_patient_id: 'pasien-123',
      p_jenis: 'unduh',
    });
  });

  it('mengabaikan diam-diam jika patientId kosong atau jenis tidak valid', () => {
    catatAksesRekamMedis('', 'lihat');
    catatAksesRekamMedis('   ', 'lihat');
    catatAksesRekamMedis(null, 'cetak');
    catatAksesRekamMedis(undefined, 'ekspor');
    catatAksesRekamMedis('pasien-123', 'hapus');
    catatAksesRekamMedis('pasien-123', '');
    catatAksesRekamMedis('pasien-123', null);

    expect(mocks.rpc).not.toHaveBeenCalled();
  });

  it('bersifat fire-and-forget dan tidak melempar error saat RPC gagal atau reject', async () => {
    mocks.rpc.mockRejectedValueOnce(new Error('network error'));
    expect(() => catatAksesRekamMedis('pasien-123', 'lihat')).not.toThrow();

    mocks.rpc.mockImplementationOnce(() => {
      throw new Error('sync rpc error');
    });
    expect(() => catatAksesRekamMedis('pasien-123', 'cetak')).not.toThrow();

    // Tunggu microtask selesai agar memastikan tidak ada unhandled rejection
    await Promise.resolve();
    expect(mocks.rpc).toHaveBeenCalledTimes(2);
    expect(mocks.toastError).not.toHaveBeenCalled();
  });

  it('useCatatLihatRekamMedis dalam React.StrictMode hanya memanggil RPC 1 kali per patientId dan memanggil lagi bila patientId berubah', () => {
    const { rerender } = render(
      <React.StrictMode>
        <DummyRekamMedisViewer patientId="pasien-A" />
      </React.StrictMode>
    );

    expect(mocks.rpc).toHaveBeenCalledTimes(1);
    expect(mocks.rpc).toHaveBeenCalledWith('catat_akses_rekam_medis', {
      p_patient_id: 'pasien-A',
      p_jenis: 'lihat',
    });

    // Render ulang dengan patientId yang sama tidak menduplikasi log
    rerender(
      <React.StrictMode>
        <DummyRekamMedisViewer patientId="pasien-A" />
      </React.StrictMode>
    );
    expect(mocks.rpc).toHaveBeenCalledTimes(1);

    // Ganti patientId -> mencatat akses untuk pasien baru
    rerender(
      <React.StrictMode>
        <DummyRekamMedisViewer patientId="pasien-B" />
      </React.StrictMode>
    );
    expect(mocks.rpc).toHaveBeenCalledTimes(2);
    expect(mocks.rpc).toHaveBeenLastCalledWith('catat_akses_rekam_medis', {
      p_patient_id: 'pasien-B',
      p_jenis: 'lihat',
    });
  });

  it('useCatatLihatRekamMedis tidak memanggil RPC saat aktif=false (mode simulasi)', () => {
    render(
      <React.StrictMode>
        <DummyRekamMedisViewer patientId="simulasi" aktif={false} />
      </React.StrictMode>
    );
    expect(mocks.rpc).not.toHaveBeenCalled();
  });

  it('ReferralLetterModal mencatat akses cetak saat surat rujukan disimpan dan dicetak', async () => {
    const onClose = vi.fn();
    const { container } = render(
      <ReferralLetterModal
        isOpen
        onClose={onClose}
        patient={{
          id: 'pasien-rujuk-1',
          nama_lengkap: 'Budi Santoso',
          tanggal_lahir: '1990-05-10',
          jenis_kelamin: 'Laki-laki',
          alamat: 'Jl. Merdeka 1',
        }}
        userProfile={{ full_name: 'drg. Sari' }}
      />
    );

    // Isi 3 input tujuan rujukan (index 1: to_doctor, index 2: to_hospital, index 3: to_specialist)
    const textInputs = container.querySelectorAll('input[type="text"]');
    fireEvent.change(textInputs[1], { target: { value: 'drg. Sp.BM' } });
    fireEvent.change(textInputs[2], { target: { value: 'RS Gigi Mulut' } });
    fireEvent.change(textInputs[3], { target: { value: 'Bedah Mulut' } });

    fireEvent.click(screen.getByRole('button', { name: /Simpan & Cetak/i }));

    await waitFor(() => expect(mocks.saveReferralLetter).toHaveBeenCalledTimes(1));
    expect(mocks.rpc).toHaveBeenCalledWith('catat_akses_rekam_medis', {
      p_patient_id: 'pasien-rujuk-1',
      p_jenis: 'cetak',
    });
  });

  it('PatientMediaUpload mencatat akses unduh saat berkas media pasien diunduh', async () => {
    const clickSpy = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
    mocks.fetchPatientMedia.mockResolvedValue({
      success: true,
      data: [
        {
          id: 'media-1',
          category: 'panoramic',
          filename: 'panoramik-budi.jpg',
          file_url: 'https://signed.example/panoramik-budi.jpg',
          file_type: 'image/jpeg',
        },
      ],
    });

    render(<PatientMediaUpload patientId="pasien-media-1" visitId="visit-1" />);

    const downloadBtn = await screen.findByRole('button', { name: /Unduh panoramik-budi\.jpg/i });
    fireEvent.click(downloadBtn);

    expect(mocks.rpc).toHaveBeenCalledWith('catat_akses_rekam_medis', {
      p_patient_id: 'pasien-media-1',
      p_jenis: 'unduh',
    });
    expect(clickSpy).toHaveBeenCalledTimes(1);
    clickSpy.mockRestore();
  });

  it('AuditLogPage merender label modul Akses Rekam Medis dan 4 label aksi akses_rekam_medis', async () => {
    const sampleLogs = [
      {
        id: 'log-1',
        timestamp: '2026-12-05T10:00:00Z',
        module: 'akses_rekam_medis',
        action: 'lihat',
        user_role: 'dokter',
        risk_level: 'LOW',
        actor: { full_name: 'drg. Andi', email: 'andi@klinik.id' },
        patient: { nama_lengkap: 'Siti', no_rm: 'RM-001' },
      },
      {
        id: 'log-2',
        timestamp: '2026-12-05T10:01:00Z',
        module: 'akses_rekam_medis',
        action: 'cetak',
        user_role: 'dokter',
        risk_level: 'MEDIUM',
        actor: { full_name: 'drg. Andi', email: 'andi@klinik.id' },
        patient: { nama_lengkap: 'Siti', no_rm: 'RM-001' },
      },
      {
        id: 'log-3',
        timestamp: '2026-12-05T10:02:00Z',
        module: 'akses_rekam_medis',
        action: 'ekspor',
        user_role: 'admin',
        risk_level: 'HIGH',
        actor: { full_name: 'Admin Klinik', email: 'admin@klinik.id' },
        patient: { nama_lengkap: 'Siti', no_rm: 'RM-001' },
      },
      {
        id: 'log-4',
        timestamp: '2026-12-05T10:03:00Z',
        module: 'akses_rekam_medis',
        action: 'unduh',
        user_role: 'dokter',
        risk_level: 'MEDIUM',
        actor: { full_name: 'drg. Andi', email: 'andi@klinik.id' },
        patient: { nama_lengkap: 'Siti', no_rm: 'RM-001' },
      },
      {
        id: 'log-5',
        timestamp: '2026-12-05T10:04:00Z',
        module: 'patients',
        action: 'UPDATE',
        user_role: 'resepsionis',
        risk_level: 'LOW',
        actor: { full_name: 'Rina', email: 'rina@klinik.id' },
        patient: { nama_lengkap: 'Siti', no_rm: 'RM-001' },
      },
    ];

    const chain = {
      select: vi.fn(() => chain),
      order: vi.fn(() => chain),
      range: vi.fn(() => Promise.resolve({ data: sampleLogs, error: null, count: sampleLogs.length })),
      gte: vi.fn(() => chain),
      lte: vi.fn(() => chain),
      ilike: vi.fn(() => chain),
      eq: vi.fn(() => chain),
    };
    mocks.from.mockReturnValue(chain);

    render(<AuditLogPage />);

    expect(await screen.findByText('Membuka rekam medis')).toBeInTheDocument();
    expect(screen.getByText('Mencetak rekam medis')).toBeInTheDocument();
    expect(screen.getByText('Mengekspor rekam medis')).toBeInTheDocument();
    expect(screen.getByText('Mengunduh rekam medis')).toBeInTheDocument();
    expect(screen.getAllByText('Akses Rekam Medis')).toHaveLength(4);
    expect(screen.getAllByText('Pasien').length).toBeGreaterThan(1);
    expect(screen.getByText('Diubah')).toBeInTheDocument();
  });
});
