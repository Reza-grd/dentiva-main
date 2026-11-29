import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';

const { mockGetRingkasan } = vi.hoisted(() => ({
  mockGetRingkasan: vi.fn(),
}));

vi.mock('../services/treatmentPlanCaseService', () => ({
  treatmentPlanCaseService: {
    getRingkasanPiutangRencana: mockGetRingkasan,
  },
}));

import TreatmentPlanReceivablesCard from '../components/treatment-plan/TreatmentPlanReceivablesCard';

describe('B3-6 · TreatmentPlanReceivablesCard (Admin)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('menampilkan angka agregat piutang rencana perawatan tanpa data klinis pasien', async () => {
    mockGetRingkasan.mockResolvedValue({
      success: true,
      data: {
        paket_aktif: 4,
        paket_selesai: 2,
        nilai_paket_aktif_idr: 32000000,
        terbayar_idr: 16000000,
        piutang_jatuh_tempo_idr: 4500000,
      },
    });

    render(<TreatmentPlanReceivablesCard />);

    expect(await screen.findByText('Piutang Rencana Perawatan')).toBeInTheDocument();
    expect(screen.getByText('4 Paket Aktif')).toBeInTheDocument();
    expect(screen.getByText('2 Selesai')).toBeInTheDocument();
    expect(screen.getByText('Rp 32.000.000')).toBeInTheDocument();
    expect(screen.getByText('Rp 4.500.000')).toBeInTheDocument();
    expect(screen.getByText('50%')).toBeInTheDocument();
  });

  it('tidak merender apa pun bila RPC mengembalikan null (peran non-admin)', async () => {
    mockGetRingkasan.mockResolvedValue({ success: true, data: null });
    const { container } = render(<TreatmentPlanReceivablesCard />);
    await new Promise((r) => setTimeout(r, 20));
    expect(container.firstChild).toBeNull();
  });
});
