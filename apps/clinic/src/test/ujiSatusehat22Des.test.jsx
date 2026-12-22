/**
 * Cacat aplikasi dari uji sandbox SATUSEHAT 22 Des 2026 (klinik "Review").
 *  1. P terisi tetapi tindakan tidak dipilih → peringatan sebelum simpan.
 *  4. Sesi dicabut / akun berganti di tab lain → hentikan simpan; keluar hanya sesi lokal.
 *  6. Simpan Profil Dokter dari Chrome Android tidak mengirim apa pun.
 */
import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor, act } from '@testing-library/react';
import { perluPeringatanTindakan } from '../utils/pemeriksaanHelper';
import { periksaSesiSebelumSimpan } from '../utils/sesiSebelumSimpan';
import ConfirmDialog from '../components/common/ConfirmDialog';

const mocks = vi.hoisted(() => ({
  getSession: vi.fn(),
  getUser: vi.fn(),
  signOut: vi.fn(),
  rpc: vi.fn(),
  from: vi.fn(),
  authCallback: null,
  toast: { info: vi.fn(), success: vi.fn(), warning: vi.fn(), error: vi.fn() },
}));

vi.mock('../services/supabase', () => ({
  supabase: {
    auth: {
      getSession: mocks.getSession,
      getUser: mocks.getUser,
      onAuthStateChange: (cb) => {
        mocks.authCallback = cb;
        return { data: { subscription: { unsubscribe: vi.fn() } } };
      },
      signOut: mocks.signOut,
    },
    rpc: mocks.rpc,
    from: mocks.from,
    storage: { from: () => ({ getPublicUrl: () => ({ data: { publicUrl: '' } }) }) },
  },
}));

vi.mock('../components/common/ToastNotification', () => ({ useToast: () => mocks.toast }));

import { AuthProvider, useAuth, bacaAktivitasTerakhir, catatAktivitas, KUNCI_AKTIVITAS_TERAKHIR } from '../contexts/AuthContext';

describe('1 · Tindakan belum dipilih dari daftar', () => {
  it('perluPeringatanTindakan: P terisi + treatment_list kosong pada kunjungan baru/terbuka → true', () => {
    expect(perluPeringatanTindakan([{ _isNew: true, terapi: 'Tambal komposit' }], [])).toBe(true);
    expect(perluPeringatanTindakan([{ status: 'ongoing', is_locked: false, terapi: '<p>Scaling</p>' }], undefined)).toBe(true);
  });

  it('tidak memperingatkan bila tindakan sudah dipilih, P kosong, atau kunjungan sudah selesai/terkunci', () => {
    expect(perluPeringatanTindakan([{ _isNew: true, terapi: 'Tambal' }], [{ id: 't1' }])).toBe(false);
    expect(perluPeringatanTindakan([{ _isNew: true, terapi: '  ' }], [])).toBe(false);
    expect(perluPeringatanTindakan([{ _isNew: true, terapi: '<p><br></p>' }], [])).toBe(false);
    expect(perluPeringatanTindakan([{ status: 'completed', terapi: 'Tambal' }], [])).toBe(false);
    expect(perluPeringatanTindakan([{ status: 'ongoing', is_locked: true, terapi: 'Tambal' }], [])).toBe(false);
    expect(perluPeringatanTindakan(null, [])).toBe(false);
  });

  it('ConfirmDialog: onCancel hanya dipanggil oleh tombol batal, bukan oleh tombol konfirmasi', () => {
    const onCancel = vi.fn();
    const onConfirm = vi.fn();
    const onClose = vi.fn();
    const { rerender } = render(
      <ConfirmDialog isOpen onClose={onClose} onConfirm={onConfirm} onCancel={onCancel} cancelText="Pilih Tindakan" confirmText="Tetap Simpan" />
    );
    fireEvent.click(screen.getByText('Tetap Simpan'));
    expect(onConfirm).toHaveBeenCalledTimes(1);
    expect(onCancel).not.toHaveBeenCalled();
    rerender(<ConfirmDialog isOpen onClose={onClose} onConfirm={onConfirm} onCancel={onCancel} cancelText="Pilih Tindakan" confirmText="Tetap Simpan" />);
    fireEvent.click(screen.getByText('Pilih Tindakan'));
    expect(onCancel).toHaveBeenCalledTimes(1);
  });
});

describe('4 · Sesi sebelum simpan & keluar lokal', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
    sessionStorage.clear();
    mocks.authCallback = null;
  });

  it('periksaSesiSebelumSimpan: sesi hilang/dicabut → berakhir; akun lain → berganti; jaringan putus → lanjut', async () => {
    const klien = (hasil) => ({ auth: { getUser: vi.fn().mockResolvedValue(hasil) } });
    expect(await periksaSesiSebelumSimpan('u1', klien({ data: { user: { id: 'u1' } }, error: null }))).toEqual({ ok: true });
    const dicabut = await periksaSesiSebelumSimpan('u1', klien({ data: { user: null }, error: { status: 403, name: 'AuthApiError', message: 'Session not found' } }));
    expect(dicabut.ok).toBe(false);
    expect(dicabut.alasan).toBe('berakhir');
    expect(dicabut.pesan).toMatch(/BELUM disimpan/);
    const hilang = await periksaSesiSebelumSimpan('u1', klien({ data: { user: null }, error: { name: 'AuthSessionMissingError', status: 400 } }));
    expect(hilang.alasan).toBe('berakhir');
    expect((await periksaSesiSebelumSimpan('u1', klien({ data: { user: { id: 'u2' } }, error: null }))).alasan).toBe('berganti');
    expect(await periksaSesiSebelumSimpan('u1', klien({ data: { user: null }, error: { name: 'AuthRetryableFetchError', status: 0 } }))).toEqual({ ok: true });
    expect(await periksaSesiSebelumSimpan('u1', {})).toEqual({ ok: true });
  });

  const siapkanSesi = () => {
    mocks.getSession.mockResolvedValue({ data: { session: { user: { id: 'u1' }, access_token: 'a.e30=.c' } }, error: null });
    mocks.rpc.mockReturnValue({ maybeSingle: () => Promise.resolve({ data: { has_access: true, user_status: 'active' }, error: null }) });
    mocks.from.mockReturnValue({
      select: () => ({ eq: () => ({ maybeSingle: () => Promise.resolve({ data: { id: 'u1', role: 'dokter', status: 'active' }, error: null }) }) }),
    });
    mocks.signOut.mockResolvedValue({ error: null });
  };

  it('signOut() hanya mengakhiri sesi lokal (scope local), bukan semua sesi pengguna', async () => {
    siapkanSesi();
    let ctx;
    const Capture = () => { ctx = useAuth(); return null; };
    render(<AuthProvider><Capture /></AuthProvider>);
    await waitFor(() => expect(ctx.loading).toBe(false));
    await act(async () => { await ctx.signOut(); });
    expect(mocks.signOut).toHaveBeenCalledWith({ scope: 'local' });
  });

  it('akun berganti di tab lain → data sesi dibersihkan dan halaman dimuat ulang', async () => {
    siapkanSesi();
    const reload = vi.fn();
    const asli = window.location;
    Object.defineProperty(window, 'location', { configurable: true, value: { ...asli, reload } });
    try {
      let ctx;
      const Capture = () => { ctx = useAuth(); return null; };
      render(<AuthProvider><Capture /></AuthProvider>);
      await waitFor(() => expect(ctx.loading).toBe(false));
      sessionStorage.setItem('Dentiva_draft_rm_p1', '{"terapi":"x"}');
      await act(async () => { await mocks.authCallback('SIGNED_IN', { user: { id: 'u2' }, access_token: 'a.e30=.c' }); });
      expect(reload).toHaveBeenCalledTimes(1);
      expect(sessionStorage.getItem('Dentiva_draft_rm_p1')).toBeNull();
      // Pembaruan token akun yang sama tidak memicu muat ulang.
      await act(async () => { await mocks.authCallback('TOKEN_REFRESHED', { user: { id: 'u2' }, access_token: 'a.e30=.c' }); });
      expect(reload).toHaveBeenCalledTimes(1);
    } finally {
      Object.defineProperty(window, 'location', { configurable: true, value: asli });
    }
  });

  it('aktivitas terakhir dibagi antar-tab lewat localStorage', () => {
    catatAktivitas(1234567);
    expect(localStorage.getItem(KUNCI_AKTIVITAS_TERAKHIR)).toBe('1234567');
    expect(bacaAktivitasTerakhir()).toBe(1234567);
    expect(bacaAktivitasTerakhir({ getItem: () => { throw new Error('diblokir'); } })).toBe(0);
  });

  it('timer menganggur tidak mengeluarkan pengguna bila tab lain masih aktif', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    try {
      siapkanSesi();
      let ctx;
      const Capture = () => { ctx = useAuth(); return null; };
      render(<AuthProvider><Capture /></AuthProvider>);
      await waitFor(() => expect(ctx.user?.id).toBe('u1'));
      // Tab lain mencatat aktivitas tepat sebelum timer tab ini habis.
      await act(async () => { vi.advanceTimersByTime(14 * 60 * 1000); });
      catatAktivitas(Date.now());
      await act(async () => { vi.advanceTimersByTime(60 * 1000 + 10); });
      expect(mocks.signOut).not.toHaveBeenCalled();
      // Tanpa aktivitas di mana pun selama 15 menit berikutnya → keluar.
      await act(async () => { vi.advanceTimersByTime(15 * 60 * 1000 + 10); });
      expect(mocks.signOut).toHaveBeenCalledWith({ scope: 'local' });
    } finally {
      vi.useRealTimers();
    }
  });
});

describe('6 · Simpan Profil Dokter', () => {
  const updateProfile = vi.fn();
  let DoctorProfilePage;

  beforeEach(async () => {
    vi.resetModules();
    // Objek stabil: useEffect([userProfile]) mengisi ulang form bila identitasnya berubah.
    const nilaiAuth = {
      user: { id: 'dok-1' },
      userProfile: { id: 'dok-1', role: 'dokter', full_name: 'Sari', nik: '' },
      updateProfile,
    };
    vi.doMock('../contexts/AuthContext', () => ({ useAuth: () => nilaiAuth }));
    vi.doMock('../components/profile/PengaturanAkun', () => ({ default: () => null }));
    vi.doMock('../services/satusehatService', () => ({ satusehatService: { syncPractitioner: vi.fn() } }));
    updateProfile.mockReset();
    Object.values(mocks.toast).forEach((f) => f.mockReset());
    DoctorProfilePage = (await import('../components/profile/DoctorProfilePage')).default;
  });

  it('form tanpa validasi bawaan browser (noValidate) agar validasi & pesan selalu dari aplikasi', () => {
    const { container } = render(<DoctorProfilePage />);
    expect(container.querySelector('form')).toHaveAttribute('novalidate');
  });

  it('NIK hanya menerima angka (maks. 16) walau keyboard Android menyisipkan spasi/karakter lain', () => {
    render(<DoctorProfilePage />);
    const nik = screen.getByPlaceholderText('16 digit NIK...');
    fireEvent.change(nik, { target: { value: '3201 2345-6789 00012' } });
    expect(nik.value).toBe('3201234567890001');
  });

  it('NIK tidak valid → toast berisi alasannya dan kolom digulir ke layar; tanpa permintaan ke server', async () => {
    const scroll = vi.fn();
    Element.prototype.scrollIntoView = scroll;
    render(<DoctorProfilePage />);
    fireEvent.change(screen.getByPlaceholderText('16 digit NIK...'), { target: { value: '12345' } });
    fireEvent.click(screen.getByRole('button', { name: /Simpan Perubahan/i }));
    await waitFor(() => expect(mocks.toast.error).toHaveBeenCalledWith('NIK harus berupa 16 digit angka'));
    expect(scroll).toHaveBeenCalled();
    expect(updateProfile).not.toHaveBeenCalled();
  });

  it('NIK valid → updateProfile dipanggil dan notifikasi sukses tampil; galat dilempar tetap memberi pesan', async () => {
    updateProfile.mockResolvedValueOnce({ success: true });
    render(<DoctorProfilePage />);
    fireEvent.change(screen.getByPlaceholderText('16 digit NIK...'), { target: { value: '3201234567890001' } });
    fireEvent.click(screen.getByRole('button', { name: /Simpan Perubahan/i }));
    await waitFor(() => expect(mocks.toast.success).toHaveBeenCalledWith('Profil dokter berhasil diperbarui!'));
    expect(updateProfile.mock.calls[0][0].nik).toBe('3201234567890001');

    updateProfile.mockRejectedValueOnce(new Error('Failed to fetch'));
    fireEvent.click(screen.getByRole('button', { name: /Simpan Perubahan/i }));
    await waitFor(() => expect(mocks.toast.error).toHaveBeenCalledWith('Gagal memperbarui profil: Failed to fetch'));
    expect(screen.getByRole('button', { name: /Simpan Perubahan/i })).not.toBeDisabled();
  });
});
