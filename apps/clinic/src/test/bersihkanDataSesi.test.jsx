import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, act, waitFor } from '@testing-library/react';
import { bersihkanDataSesi } from '../utils/bersihkanDataSesi';

const mocks = vi.hoisted(() => ({
  getSession: vi.fn(),
  onAuthStateChange: vi.fn(),
  signOut: vi.fn(),
  rpc: vi.fn(),
  from: vi.fn(),
  authCallback: null,
}));

vi.mock('../services/supabase', () => ({
  supabase: {
    auth: {
      getSession: mocks.getSession,
      onAuthStateChange: (cb) => {
        mocks.authCallback = cb;
        return { data: { subscription: { unsubscribe: vi.fn() } } };
      },
      signOut: mocks.signOut,
    },
    rpc: mocks.rpc,
    from: mocks.from,
  },
}));

vi.mock('../components/common/ToastNotification', () => ({
  useToast: () => ({
    info: vi.fn(),
    success: vi.fn(),
    warning: vi.fn(),
    error: vi.fn(),
  }),
}));

import { AuthProvider, useAuth } from '../contexts/AuthContext';

describe('bersihkanDataSesi (B1-1 · MED-1)', () => {
  beforeEach(() => {
    sessionStorage.clear();
    localStorage.clear();
    vi.clearAllMocks();
    mocks.authCallback = null;
  });

  it('menghapus draf RM, riwayat chat Eira/AI, dan cache pengaturan klinik tanpa menyentuh kunci lain', () => {
    sessionStorage.setItem('Dentiva_draft_rm_p1', '{"keluhan":"sakit gigi"}');
    sessionStorage.setItem('Dentiva_draft_rm_p2', '{"keluhan":"bengkak"}');
    sessionStorage.setItem('dentiva-ai-chat', '[{"role":"user","content":"omzet"}]');
    sessionStorage.setItem('dentiva-denti-widget', '[{"role":"user","content":"halo"}]');
    sessionStorage.setItem('kunci_lain', 'tetap_ada');

    localStorage.setItem('clinic_settings', '{"clinic_name":"Klinik A"}');
    localStorage.setItem('Dentiva_clinic_settings', '{"currency":"IDR"}');
    localStorage.setItem('dentiva-denti-nickname', 'drg. Rina');
    localStorage.setItem('colorTheme', 'ocean');

    bersihkanDataSesi();

    expect(sessionStorage.getItem('Dentiva_draft_rm_p1')).toBeNull();
    expect(sessionStorage.getItem('Dentiva_draft_rm_p2')).toBeNull();
    expect(sessionStorage.getItem('dentiva-ai-chat')).toBeNull();
    expect(sessionStorage.getItem('dentiva-denti-widget')).toBeNull();
    expect(sessionStorage.getItem('kunci_lain')).toBe('tetap_ada');

    expect(localStorage.getItem('clinic_settings')).toBeNull();
    expect(localStorage.getItem('Dentiva_clinic_settings')).toBeNull();
    expect(localStorage.getItem('dentiva-denti-nickname')).toBeNull();
    expect(localStorage.getItem('colorTheme')).toBe('ocean');
  });

  it('aman dipanggil bila storage tidak tersedia atau melempar galat', () => {
    const brokenStore = {
      get length() { throw new Error('denied'); },
      removeItem() { throw new Error('denied'); },
    };
    expect(() => bersihkanDataSesi(brokenStore, brokenStore)).not.toThrow();
    expect(() => bersihkanDataSesi(null, null)).not.toThrow();
  });

  it('AuthProvider membersihkan data sesi saat signOut() dan saat sesi hilang (SIGNED_OUT)', async () => {
    mocks.getSession.mockResolvedValue({
      data: { session: { user: { id: 'u1' }, access_token: 'a.e30=.c' } },
      error: null,
    });
    mocks.rpc.mockReturnValue({
      maybeSingle: () => Promise.resolve({ data: { has_access: true, user_status: 'active' }, error: null }),
    });
    mocks.from.mockReturnValue({
      select: () => ({
        eq: () => ({
          maybeSingle: () => Promise.resolve({ data: { id: 'u1', role: 'dokter', status: 'active' }, error: null }),
        }),
      }),
    });
    mocks.signOut.mockResolvedValue({ error: null });

    let ctx;
    function Capture() {
      ctx = useAuth();
      return null;
    }

    render(
      <AuthProvider>
        <Capture />
      </AuthProvider>
    );

    await waitFor(() => expect(ctx.loading).toBe(false));

    // Simulasikan data sensitif selama sesi aktif
    sessionStorage.setItem('Dentiva_draft_rm_123', '{"diagnosa":"K02"}');
    sessionStorage.setItem('dentiva-ai-chat', '[{"role":"user","content":"rahasia"}]');
    localStorage.setItem('dentiva-denti-nickname', 'Dokter');

    await act(async () => {
      await ctx.signOut();
    });

    expect(sessionStorage.getItem('Dentiva_draft_rm_123')).toBeNull();
    expect(sessionStorage.getItem('dentiva-ai-chat')).toBeNull();
    expect(localStorage.getItem('dentiva-denti-nickname')).toBeNull();

    // Simulasikan sesi kedaluwarsa / hilang lewat onAuthStateChange
    sessionStorage.setItem('Dentiva_draft_rm_456', '{"diagnosa":"K04"}');
    sessionStorage.setItem('dentiva-denti-widget', '[{"role":"user","content":"uji"}]');

    await act(async () => {
      await mocks.authCallback('SIGNED_OUT', null);
    });

    expect(sessionStorage.getItem('Dentiva_draft_rm_456')).toBeNull();
    expect(sessionStorage.getItem('dentiva-denti-widget')).toBeNull();
  });
});
