import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';

const { mockToast, mockGetAdminList, mockCatatExpense } = vi.hoisted(() => ({
  mockToast: { success: vi.fn(), error: vi.fn(), warning: vi.fn(), info: vi.fn() },
  mockGetAdminList: vi.fn(),
  mockCatatExpense: vi.fn(),
}));

vi.mock('../components/common/ToastNotification', () => ({
  useToast: () => mockToast,
}));

vi.mock('../services/dentalLabService', async (importOriginal) => {
  const actual = await importOriginal();
  return {
    ...actual,
    dentalLabService: {
      ...actual.dentalLabService,
      getDaftarOrderAdmin: mockGetAdminList,
      catatBiayaKePengeluaran: mockCatatExpense,
    },
  };
});

import AdminLabCostsTable from '../components/lab/AdminLabCostsTable';

describe('B4-7 · AdminLabCostsTable', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockGetAdminList.mockResolvedValue({
      success: true,
      data: [
        { id: 'o-1', order_number: 'LAB-202611-001', lab_name: 'Lab Nusantara', prosthesis_type: 'crown', status: 'diterima', lab_cost_idr: 1500000, expense_id: null },
        { id: 'o-2', order_number: 'LAB-202611-002', lab_name: 'Lab Prima', prosthesis_type: 'veneer', status: 'terpasang', lab_cost_idr: 2000000, expense_id: 'exp-1' },
        { id: 'o-3', order_number: 'LAB-202611-003', lab_name: 'Lab Prima', prosthesis_type: 'retainer', status: 'draft', lab_cost_idr: 0, expense_id: null },
      ],
    });
    mockCatatExpense.mockResolvedValue({ success: true, data: 'exp-new' });
  });

  it('menampilkan total bulanan, menonaktifkan tombol saat biaya 0 atau sudah tercatat, dan memanggil RPC catat pengeluaran', async () => {
    render(<AdminLabCostsTable />);

    expect(await screen.findByText('LAB-202611-001')).toBeInTheDocument();
    expect(screen.getByText('Rp 3.500.000')).toBeInTheDocument();
    expect(screen.getByText('Tercatat')).toBeInTheDocument();

    const buttons = screen.getAllByRole('button', { name: /Catat sebagai Pengeluaran/i });
    expect(buttons).toHaveLength(2);
    expect(buttons[0]).not.toBeDisabled();
    expect(buttons[1]).toBeDisabled(); // biaya 0

    fireEvent.click(buttons[0]);
    await waitFor(() => {
      expect(mockCatatExpense).toHaveBeenCalledWith({ orderId: 'o-1' });
    });
  });
});
