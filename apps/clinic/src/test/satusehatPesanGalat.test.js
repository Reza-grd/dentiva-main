import { describe, it, expect, vi, beforeEach } from 'vitest';

const invoke = vi.fn();
vi.mock('../services/supabase.js', () => ({
  supabase: { functions: { invoke: (...a) => invoke(...a) } },
}));

import { satusehatService, pesanGalatFungsi } from '../services/satusehatService';

/** Meniru FunctionsHttpError supabase-js: pesan umum + Response di `context`. */
const galatHttp = (body, status = 400) => {
  const e = new Error('Edge Function returned a non-2xx status code');
  e.name = 'FunctionsHttpError';
  e.context = new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
  return e;
};

describe('Pesan galat sinkron SATUSEHAT (uji sandbox 22 Des 2026)', () => {
  beforeEach(() => {
    invoke.mockReset();
    vi.spyOn(console, 'error').mockImplementation(() => {});
  });

  it('syncPractitioner menampilkan pesan asli dari server, bukan "non-2xx"', async () => {
    invoke.mockResolvedValue({
      data: null,
      error: galatHttp({ error: 'Kelengkapan profil dokter kurang atau tidak valid: NIK, Nomor STR' }),
    });
    const res = await satusehatService.syncPractitioner('u-1');
    expect(res.success).toBe(false);
    expect(res.error).toBe('Kelengkapan profil dokter kurang atau tidak valid: NIK, Nomor STR');
    expect(invoke).toHaveBeenCalledWith('satusehat-sync', { body: { action: 'syncPractitioner', userId: 'u-1' } });
  });

  it('syncPatient & syncVisit memakai pembaca galat yang sama', async () => {
    invoke.mockResolvedValue({ data: null, error: galatHttp({ error: 'Validasi Gagal: NIK pasien kosong' }) });
    expect((await satusehatService.syncPatient('p-1')).error).toBe('Validasi Gagal: NIK pasien kosong');
    invoke.mockResolvedValue({ data: null, error: galatHttp({ message: 'Kunjungan belum selesai' }, 422) });
    expect((await satusehatService.syncVisit('v-1')).error).toBe('Kunjungan belum selesai');
  });

  it('jatuh ke error.message bila body bukan JSON / tidak ada context', async () => {
    const e = new Error('Failed to send a request to the Edge Function');
    expect(await pesanGalatFungsi(e)).toBe('Failed to send a request to the Edge Function');
    const rusak = new Error('Edge Function returned a non-2xx status code');
    rusak.context = new Response('<html>502</html>', { status: 502 });
    expect(await pesanGalatFungsi(rusak)).toBe('Edge Function returned a non-2xx status code');
    const teks = new Error('Edge Function returned a non-2xx status code');
    teks.context = new Response('Batas permintaan terlampaui', { status: 429 });
    expect(await pesanGalatFungsi(teks)).toBe('Batas permintaan terlampaui');
  });

  it('sukses tetap mengembalikan data.data; processOutboxQueue mengembalikan seluruh data', async () => {
    invoke.mockResolvedValue({ data: { data: { id: 'P123' } }, error: null });
    expect(await satusehatService.syncOrganization('c-1')).toEqual({ success: true, data: { id: 'P123' } });
    invoke.mockResolvedValue({ data: { processedCount: 2 }, error: null });
    expect(await satusehatService.processOutboxQueue()).toEqual({ success: true, data: { processedCount: 2 } });
    expect(invoke).toHaveBeenLastCalledWith('satusehat-outbox-processor', undefined);
  });
});
