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

function stripQueryString(url) {
  if (typeof url !== 'string') return url;
  const qIndex = url.indexOf('?');
  return qIndex === -1 ? url : url.slice(0, qIndex);
}

function scrubText(text) {
  if (typeof text !== 'string') return text;
  return text.replace(/\b\d{16}\b/g, '[SCRUBBED_NIK]');
}

export function beforeSend(event) {
  if (!event) return event;
  if (event.request) {
    delete event.request.headers;
    delete event.request.data;
    delete event.request.cookies;
    delete event.request.query_string;
    if (event.request.url) {
      event.request.url = stripQueryString(event.request.url);
    }
  }
  if (typeof event.message === 'string') {
    event.message = scrubText(event.message);
  }
  if (Array.isArray(event.exception?.values)) {
    event.exception.values = event.exception.values.map((ex) =>
      ex && typeof ex.value === 'string' ? { ...ex, value: scrubText(ex.value) } : ex
    );
  }
  if (event.extra) {
    event.extra = sanitizePII(event.extra);
  }
  if (event.contexts) {
    event.contexts = sanitizePII(event.contexts);
  }
  if (event.breadcrumbs) {
    event.breadcrumbs = event.breadcrumbs.map((b) => {
      if (!b || typeof b !== 'object') return b;
      const next = { ...b };
      if (typeof next.message === 'string') {
        next.message = scrubText(next.message);
      }
      if (next.data) {
        const cleanData = sanitizePII(next.data);
        if (typeof cleanData.url === 'string') {
          cleanData.url = stripQueryString(cleanData.url);
        }
        next.data = cleanData;
      }
      return next;
    });
  }
  if (event.user) {
    delete event.user.ip_address;
    delete event.user.email;
    delete event.user.username;
    delete event.user.name;
  }
  return event;
}

export function buildSentryOptions(dsn) {
  return {
    dsn,
    sendDefaultPii: false,
    tracesSampleRate: 0.1,
    beforeSend,
    beforeSendTransaction: beforeSend,
  };
}
