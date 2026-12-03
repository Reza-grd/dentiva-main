import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, it, expect } from 'vitest';
import {
  SENSITIVE_KEYS,
  sanitizePII,
  beforeSend,
  buildSentryOptions,
} from '../utils/sentryConfig';

describe('Konfigurasi Sentry & sanitasi PII klinik', () => {
  const REQUIRED_KEYS = [
    'nik',
    'nama_pasien',
    'nama_lengkap',
    'alamat',
    'alamat_detail',
    'no_wa',
    'no_telepon',
    'telepon',
    'email',
    'no_rm',
    'tanggal_lahir',
    'diagnosa',
    'keluhan',
    'terapi',
    'pemeriksaan',
    'catatan',
    'alergi',
    'odontogram',
    'subjective',
    'objective',
    'assessment',
    'plan',
    'ciphertext',
    'token',
    'password',
    'secret',
    'auth',
  ];

  it('SENSITIVE_KEYS mencakup seluruh kunci PHI/PII medis dan kredensial', () => {
    for (const key of REQUIRED_KEYS) {
      expect(SENSITIVE_KEYS).toContain(key);
    }
  });

  it('sanitizePII menyamarkan seluruh kunci sensitif termasuk di objek bersarang dan array', () => {
    const payload = {
      status: 'ok',
      visit_id: 'v-123',
      nested: {
        pemeriksaan_fisik: 'Gigi 16 karies profunda',
        catatan_dokter: 'Kontrol 1 minggu',
        odontogram_json: { '16': 'caries' },
      },
      items: [
        {
          subjective: 'Ngilu saat minum dingin',
          objective: 'Sondasi (+)',
          assessment: 'Pulpitis reversibel',
          plan: 'Penambalan komposit',
        },
      ],
    };

    for (const key of REQUIRED_KEYS) {
      payload[key] = `nilai-rahasia-${key}`;
    }

    const result = sanitizePII(payload);

    expect(result.status).toBe('ok');
    expect(result.visit_id).toBe('v-123');
    for (const key of REQUIRED_KEYS) {
      expect(result[key]).toBe('[SCRUBBED_PII]');
    }
    expect(result.nested.pemeriksaan_fisik).toBe('[SCRUBBED_PII]');
    expect(result.nested.catatan_dokter).toBe('[SCRUBBED_PII]');
    expect(result.nested.odontogram_json).toBe('[SCRUBBED_PII]');
    expect(result.items[0].subjective).toBe('[SCRUBBED_PII]');
    expect(result.items[0].objective).toBe('[SCRUBBED_PII]');
    expect(result.items[0].assessment).toBe('[SCRUBBED_PII]');
    expect(result.items[0].plan).toBe('[SCRUBBED_PII]');
  });

  it('beforeSend menghapus request headers/data/cookies, membersihkan extra, breadcrumbs, dan user PII', () => {
    const event = {
      request: {
        url: 'https://clinic.dentiva.co.id/api/visits',
        headers: { Authorization: 'Bearer secret-jwt' },
        data: { diagnosa: 'Karies', nama_pasien: 'Budi' },
        cookies: 'sb-access-token=xyz',
      },
      extra: {
        no_rm: 'RM-001',
        alergi: 'Penisilin',
        terapi: 'Amoxicillin 500mg',
        safeField: 42,
      },
      breadcrumbs: [
        {
          category: 'ui.click',
          data: {
            telepon: '08123456789',
            email: 'pasien@example.com',
            tanggal_lahir: '1990-01-01',
            buttonId: 'save-btn',
          },
        },
      ],
      user: {
        id: 'user-1',
        ip_address: '103.10.10.1',
        email: 'dokter@klinik.id',
      },
    };

    const cleaned = beforeSend(event);

    expect(cleaned.request.headers).toBeUndefined();
    expect(cleaned.request.data).toBeUndefined();
    expect(cleaned.request.cookies).toBeUndefined();
    expect(cleaned.request.url).toBe('https://clinic.dentiva.co.id/api/visits');

    expect(cleaned.extra.no_rm).toBe('[SCRUBBED_PII]');
    expect(cleaned.extra.alergi).toBe('[SCRUBBED_PII]');
    expect(cleaned.extra.terapi).toBe('[SCRUBBED_PII]');
    expect(cleaned.extra.safeField).toBe(42);

    expect(cleaned.breadcrumbs[0].data.telepon).toBe('[SCRUBBED_PII]');
    expect(cleaned.breadcrumbs[0].data.email).toBe('[SCRUBBED_PII]');
    expect(cleaned.breadcrumbs[0].data.tanggal_lahir).toBe('[SCRUBBED_PII]');
    expect(cleaned.breadcrumbs[0].data.buttonId).toBe('save-btn');

    expect(cleaned.user.id).toBe('user-1');
    expect(cleaned.user.ip_address).toBeUndefined();
    expect(cleaned.user.email).toBeUndefined();
  });

  it('buildSentryOptions menonaktifkan default PII, sampling traces 0.1, dan tanpa session replay', () => {
    const opts = buildSentryOptions('https://key@sentry.io/123');

    expect(opts.dsn).toBe('https://key@sentry.io/123');
    expect(opts.sendDefaultPii).toBe(false);
    expect(opts.tracesSampleRate).toBe(0.1);
    expect(opts.beforeSend).toBe(beforeSend);
    expect(opts).not.toHaveProperty('replaysSessionSampleRate');
    expect(opts).not.toHaveProperty('replaysOnErrorSampleRate');
    expect(opts).not.toHaveProperty('integrations');
  });

  it('beforeSend memotong query string URL, menyamarkan contexts/user/NIK di message & exception', () => {
    const cleaned = beforeSend({
      message: 'Gagal memuat pasien 3201234567890001',
      exception: { values: [{ value: 'NIK 3201234567890001 tidak ditemukan' }] },
      request: {
        url: 'https://api.dentiva.id/rest/v1/patients?nik=eq.3201234567890001&select=*',
        query_string: 'nik=eq.3201234567890001',
      },
      contexts: { pasien: { nama_pasien: 'Budi', alergi: 'Penisilin' } },
      breadcrumbs: [
        {
          message: 'Lookup 3201234567890001',
          data: { url: 'https://api.dentiva.id/rest/v1/visits?no_rm=RM-01' },
        },
      ],
      user: { id: 'u-1', username: 'drg.sari', name: 'drg. Sari' },
    });

    expect(cleaned.message).toBe('Gagal memuat pasien [SCRUBBED_NIK]');
    expect(cleaned.exception.values[0].value).toBe('NIK [SCRUBBED_NIK] tidak ditemukan');
    expect(cleaned.request.url).toBe('https://api.dentiva.id/rest/v1/patients');
    expect(cleaned.request.query_string).toBeUndefined();
    expect(cleaned.contexts.pasien.nama_pasien).toBe('[SCRUBBED_PII]');
    expect(cleaned.contexts.pasien.alergi).toBe('[SCRUBBED_PII]');
    expect(cleaned.breadcrumbs[0].message).toBe('Lookup [SCRUBBED_NIK]');
    expect(cleaned.breadcrumbs[0].data.url).toBe('https://api.dentiva.id/rest/v1/visits');
    expect(cleaned.user.username).toBeUndefined();
    expect(cleaned.user.name).toBeUndefined();
  });

  it('main.jsx tidak memuat replaysSessionSampleRate, replaysOnErrorSampleRate, atau replayIntegration', () => {
    const mainSource = readFileSync(resolve(process.cwd(), 'src/main.jsx'), 'utf8');
    expect(mainSource).not.toContain('replaysSessionSampleRate');
    expect(mainSource).not.toContain('replaysOnErrorSampleRate');
    expect(mainSource).not.toContain('replayIntegration');
    expect(mainSource).toContain('buildSentryOptions');
  });
});
