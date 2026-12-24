/**
 * Server coba penyiapan klinik: menyajikan build aplikasi klinik dan menjawab semua panggilan Supabase dari memori.
 * Hanya mendengarkan di 127.0.0.1. Halaman dibatasi (CSP) supaya tidak bisa menghubungi server lain (kecuali huruf Google Fonts).
 */
import http from 'node:http';
import { randomUUID } from 'node:crypto';
import { createReadStream, existsSync, statSync } from 'node:fs';
import { extname, join, normalize, sep } from 'node:path';
import { WebSocketServer } from 'ws';
import { klinikKosong, TIM_CONTOH } from './dataKlinik.mjs';
import { jawabTabel } from './postgrest.mjs';
import { GalatPenyiapan, jawabRpc, stafBaru } from './mesinPenyiapan.mjs';

const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.ico': 'image/x-icon', '.json': 'application/json', '.woff2': 'font/woff2', '.wasm': 'application/wasm', '.mp3': 'audio/mpeg', '.webmanifest': 'application/manifest+json' };
const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');

export function buatServer({ dist, port = 4180, catat = () => {} }) {
  const alamat = `http://127.0.0.1:${port}`;
  let db = klinikKosong();
  let masukPada = new Date().toISOString();

  const akun = (u) => ({
    id: u.id, aud: 'authenticated', role: 'authenticated', email: u.email, email_confirmed_at: u.created_at, confirmed_at: u.created_at, phone: '', last_sign_in_at: masukPada,
    app_metadata: { provider: 'email', providers: ['email'], clinic_id: u.clinic_id, role: u.role }, user_metadata: { full_name: u.full_name, role: u.role, ...(db.tur[u.id] || {}) },
    identities: [], factors: [], created_at: u.created_at, updated_at: u.created_at,
  });
  const sesi = (u) => {
    const exp = Math.floor(Date.now() / 1000) + 12 * 3600;
    return { access_token: `${b64({ alg: 'none', typ: 'JWT' })}.${b64({ sub: u.id, role: 'authenticated', aal: 'aal1', exp, session_id: 'sesi-coba' })}.coba`, token_type: 'bearer', expires_in: 12 * 3600, expires_at: exp, refresh_token: `segar-${u.id}`, user: akun(u) };
  };
  const siapa = (req) => {
    try { const { sub } = JSON.parse(Buffer.from((req.headers.authorization || '').split('.')[1], 'base64url').toString()); return db.users.find((u) => u.id === sub) || null; } catch { return null; }
  };

  const rpc = (nama, a, u) => {
    const penyiapan = jawabRpc(db, nama, a, u);
    if (penyiapan !== undefined) return penyiapan;
    const punya = (k) => Boolean(db.clinic_settings.find((s) => s.key === k)?.value);
    switch (nama) {
      case 'get_my_account_status': return { has_access: true, clinic_status: 'active', user_status: 'active', user_is_active: true, role: u?.role };
      case 'record_login': return { ok: true };
      case 'get_my_permissions': return ['manage_users', 'manage_finance', 'manage_settings'].map((permission_name) => ({ permission_name }));
      case 'get_onboarding_status': return {
        dismissed: db.clinic_settings.some((s) => s.key === 'onboarding_dismissed' && s.value === 'true'), profile: punya('clinic_address') && punya('clinic_phone'), treatments: db.treatments.length > 0,
        doctors: db.users.some((x) => x.role === 'dokter'), schedules: db.doctor_schedules.length > 0, staff: db.users.some((x) => x.role === 'resepsionis'), satusehat: false,
      };
      case 'encrypt_batch': case 'decrypt_batch': return a.p_payloads || [];
      case 'ai_status': return { paket: 'Starter', tersedia_di_paket: false, aktif: false, kuota_bulanan: 0, terpakai_bulan_ini: 0 };
      case 'ai_staff_chat_status': return { peran: u?.role, aktif: false, tersedia_di_paket: false, kuota_bulanan: 0, terpakai_bulan_ini: 0, batas_harian: 0, terpakai_hari_ini: 0 };
      case 'report_counts': return [{ patients_total: db.patients.length, patients_new: 0, visits_in_range: 0 }];
      case 'kode_klinik_saya': return 'CNTH';
      case 'report_pnl': case 'report_kpi': case 'recall_ringkasan': case 'ringkasan_pembayaran': case 'ringkasan_piutang_rencana': case 'report_ar_aging': case 'estimasi_fee_saya': catat(`rpc ${nama} → {}`); return {};
      default: catat(`rpc ${nama} → []`); return [];
    }
  };

  const tambahStaf = (isi, u) => {
    if (u?.role !== 'admin') return [403, { error: 'Hanya manajer yang dapat menambah staf.' }];
    if (db.users.some((x) => x.email.toLowerCase() === String(isi.email).toLowerCase())) return [400, { error: 'Email ini sudah dipakai akun lain.' }];
    const b = { id: randomUUID(), clinic_id: db.clinic.id, email: isi.email, full_name: isi.full_name, role: isi.role, no_telepon: isi.phone, phone: isi.phone, status: 'active', is_active: true, created_at: new Date().toISOString() };
    db.users.push(b);
    stafBaru(db, b);
    return [200, { success: true, user: b }];
  };

  const halamanMasuk = (u, tujuan) => `<!doctype html><meta charset="utf-8"><title>Masuk ke klinik contoh</title><script>
localStorage.clear(); sessionStorage.clear();
localStorage.setItem('sb-127-auth-token', ${JSON.stringify(JSON.stringify(sesi(u))).replace(/</g, '\\u003c')});
location.replace(${JSON.stringify(tujuan)});</script>`;

  const server = http.createServer(async (req, res) => {
    const url = new URL(req.url, alamat);
    const p = decodeURIComponent(url.pathname);
    const kirim = (status, data, h = {}) => { res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...h }); res.end(status === 204 || req.method === 'HEAD' ? undefined : JSON.stringify(data)); };
    if (!['127.0.0.1', 'localhost'].includes((req.headers.host || '').split(':')[0])) { kirim(403, { message: 'Hanya untuk laptop ini.' }); return; }
    try {
      let body = null;
      if (['POST', 'PATCH', 'PUT', 'DELETE'].includes(req.method)) {
        const potong = []; for await (const c of req) potong.push(c);
        try { body = JSON.parse(Buffer.concat(potong).toString() || 'null'); } catch { body = null; }
      }
      const u = siapa(req);

      if (p === '/masuk' || p === '/ulang') {
        if (p === '/ulang') db = klinikKosong();
        const peran = url.searchParams.get('peran');
        let orang = db.users.find((x) => x.role === (peran || 'admin'));
        if (!orang && TIM_CONTOH[peran]) { orang = TIM_CONTOH[peran](); db.users.push(orang); stafBaru(db, orang); }
        orang = orang || db.users[0];
        masukPada = new Date().toISOString();
        res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' });
        res.end(halamanMasuk(orang, { admin: '/admin', dokter: '/dokter', resepsionis: '/resepsionis' }[orang.role] || '/'));
        return;
      }

      if (p === '/auth/v1/token') {
        const lama = url.searchParams.get('grant_type') === 'refresh_token' ? db.users.find((x) => `segar-${x.id}` === body?.refresh_token) : db.users.find((x) => x.email === body?.email);
        if (lama) kirim(200, sesi(lama)); else kirim(400, { error: 'invalid_grant', error_code: 'invalid_credentials', msg: 'Invalid login credentials' });
        return;
      }
      if (p === '/auth/v1/user') {
        if (!u) { kirim(401, { msg: 'Belum masuk' }); return; }
        if (req.method === 'PUT') db.tur[u.id] = { ...(db.tur[u.id] || {}), ...(body?.data || {}) };
        kirim(200, akun(u)); return;
      }
      if (p === '/auth/v1/logout') { kirim(204); return; }
      if (p.startsWith('/auth/v1/')) { kirim(200, {}); return; }

      if (p === '/functions/v1/admin-create-user') { const [s, d] = tambahStaf(body || {}, u); kirim(s, d); return; }
      if (p.startsWith('/functions/v1/')) { catat(`fungsi ${p}`); kirim(200, { configured: false }); return; }
      if (p.startsWith('/storage/v1/')) { kirim(200, []); return; }

      if (p.startsWith('/rest/v1/')) {
        const tunggal = (req.headers.accept || '').includes('vnd.pgrst.object');
        const balas = (status, data, total = Array.isArray(data) ? data.length : 1, mulai = 0) => {
          if (tunggal && Array.isArray(data)) {
            if (!data.length) { kirim(406, { code: 'PGRST116', details: 'The result contains 0 rows', message: 'Cannot coerce the result to a single JSON object' }); return; }
            kirim(status, data[0]); return;
          }
          kirim(status, data, { 'Content-Range': Array.isArray(data) && data.length ? `${mulai}-${mulai + data.length - 1}/${total}` : `*/${total}` });
        };
        if (p.startsWith('/rest/v1/rpc/')) { balas(200, rpc(p.slice(13), body || Object.fromEntries(url.searchParams), u)); return; }
        const r = jawabTabel(db, p.slice(9), req.method, url.searchParams, body, String(req.headers.prefer || ''));
        balas(r.status, r.data, r.total, r.mulai); return;
      }

      // Berkas aplikasi. Alamat halaman (tanpa akhiran berkas) selalu dijawab index.html.
      const asal = normalize(join(dist, p));
      const berkas = (asal.startsWith(dist + sep) && existsSync(asal) && statSync(asal).isFile()) ? asal : extname(p) ? null : join(dist, 'index.html');
      if (!berkas) { res.writeHead(404); res.end(); return; }
      const html = berkas.endsWith('.html');
      res.writeHead(200, {
        'Content-Type': MIME[extname(berkas)] || 'application/octet-stream', 'Cache-Control': html ? 'no-store' : 'max-age=60',
        ...(html ? { 'Content-Security-Policy': `default-src 'self' data: blob: 'unsafe-inline' 'unsafe-eval'; connect-src 'self' ws://127.0.0.1:${port} data: blob:; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' data: https://fonts.gstatic.com` } : {}),
      });
      createReadStream(berkas).pipe(res);
    } catch (e) {
      if (e instanceof GalatPenyiapan) { kirim(400, { code: 'P0001', message: e.message }); return; }
      console.error(`[coba] ${req.method} ${p}:`, e);
      kirim(500, { message: 'Server coba bermasalah. Lihat jendela terminal.' });
    }
  });

  // Realtime: cukup menjawab "ok" supaya aplikasi tidak mencoba menyambung ulang terus.
  const ws = new WebSocketServer({ server });
  ws.on('connection', (s) => s.on('message', (m) => {
    try {
      const d = JSON.parse(m.toString());
      const larik = Array.isArray(d);
      const [join_ref, ref, topic, event] = larik ? d : [d.join_ref, d.ref, d.topic, d.event];
      if (!['phx_join', 'heartbeat', 'phx_leave', 'access_token'].includes(event)) return;
      const payload = { status: 'ok', response: { postgres_changes: ((larik ? d[4] : d.payload)?.config?.postgres_changes || []).map((x, i) => ({ ...x, id: i + 1 })) } };
      s.send(JSON.stringify(larik ? [join_ref, ref, topic, 'phx_reply', payload] : { join_ref, ref, topic, event: 'phx_reply', payload }));
    } catch { /* abaikan */ }
  }));

  return { server, alamat, db: () => db, mulai: () => new Promise((ok, gagal) => { server.once('error', gagal); server.listen(port, '127.0.0.1', ok); }), tutup: () => new Promise((ok) => { ws.close(); server.closeAllConnections?.(); server.close(ok); }) };
}
