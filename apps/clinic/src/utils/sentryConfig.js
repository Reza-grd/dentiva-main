export const SENSITIVE_KEYS = [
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

export function sanitizePII(obj) {
  if (!obj || typeof obj !== 'object') return obj;
  if (Array.isArray(obj)) return obj.map(sanitizePII);

  const sanitized = {};
  for (const [key, value] of Object.entries(obj)) {
    const lowerKey = key.toLowerCase();
    if (SENSITIVE_KEYS.some((k) => lowerKey.includes(k))) {
      sanitized[key] = '[SCRUBBED_PII]';
    } else if (typeof value === 'object' && value !== null) {
      sanitized[key] = sanitizePII(value);
    } else {
      sanitized[key] = value;
    }
  }
  return sanitized;
}

export function beforeSend(event) {
  if (!event) return event;
  if (event.request) {
    delete event.request.headers;
    delete event.request.data;
    delete event.request.cookies;
  }
  if (event.extra) {
    event.extra = sanitizePII(event.extra);
  }
  if (event.breadcrumbs) {
    event.breadcrumbs = event.breadcrumbs.map((b) => {
      if (b && b.data) {
        return { ...b, data: sanitizePII(b.data) };
      }
      return b;
    });
  }
  if (event.user) {
    delete event.user.ip_address;
    delete event.user.email;
  }
  return event;
}

export function buildSentryOptions(dsn) {
  return {
    dsn,
    sendDefaultPii: false,
    tracesSampleRate: 0.1,
    beforeSend,
  };
}
