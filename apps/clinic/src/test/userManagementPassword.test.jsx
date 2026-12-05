import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { userManagementSchema } from '../utils/validationSchemas';

vi.mock('../services/userManagementService', () => ({
  userManagementService: {
    listUsers: vi.fn().mockResolvedValue({ success: true, data: [] }),
    createStaffUser: vi.fn().mockResolvedValue({ success: true }),
    toggleUserActive: vi.fn(),
    setStaffPassword: vi.fn(),
  },
}));

vi.mock('../components/common/ToastNotification', () => ({
  useToast: () => ({ success: vi.fn(), error: vi.fn(), info: vi.fn() }),
}));

vi.mock('../contexts/AuthContext', () => ({
  useAuth: () => ({ userProfile: { id: 'admin-1', role: 'admin' } }),
}));

import UserManagementPage from '../components/admin/UserManagementPage';

describe('Modal tambah staf — sandi sementara (B1-6)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('userManagementSchema menolak sandi < 8 karakter atau tanpa huruf+angka, dan menerima sandi valid', () => {
    const base = { email: 'staf@klinik.id', full_name: 'Budi Santoso', role: 'resepsionis', phone: '08123456789' };

    expect(userManagementSchema.safeParse({ ...base, password: 'abc123' }).success).toBe(false);
    expect(userManagementSchema.safeParse({ ...base, password: 'abcdefgh' }).success).toBe(false);
    expect(userManagementSchema.safeParse({ ...base, password: '12345678' }).success).toBe(false);
    expect(userManagementSchema.safeParse({ ...base, password: 'Klinik2026' }).success).toBe(true);
  });

  it('kolom password sementara memakai type="password" dengan tombol mata untuk menampilkan/menyembunyikan', async () => {
    render(
      <MemoryRouter initialEntries={['/admin/pengguna']}>
        <UserManagementPage />
      </MemoryRouter>
    );

    await waitFor(() => expect(screen.getByRole('button', { name: /Tambah Staf/i })).toBeInTheDocument());
    fireEvent.click(screen.getByRole('button', { name: /Tambah Staf/i }));

    const input = screen.getByLabelText('Password Sementara');
    expect(input).toHaveAttribute('type', 'password');

    fireEvent.click(screen.getByRole('button', { name: 'Tampilkan sandi' }));
    expect(input).toHaveAttribute('type', 'text');

    fireEvent.click(screen.getByRole('button', { name: 'Sembunyikan sandi' }));
    expect(input).toHaveAttribute('type', 'password');
  });
});
