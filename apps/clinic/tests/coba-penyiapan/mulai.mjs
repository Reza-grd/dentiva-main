/**
 * Mode coba penyiapan klinik di laptop.
 *   node apps/clinic/tests/coba-penyiapan/mulai.mjs            → pakai build yang ada (dibuat bila belum ada)
 *   node apps/clinic/tests/coba-penyiapan/mulai.mjs --bangun   → buat ulang build dari kode terbaru
 * PORT_COBA dan FOLDER_COBA (folder build) boleh diisi untuk menjalankan server coba kedua tanpa mengganggu yang pertama.
 * Data hanya ada di memori: hilang saat server dimatikan (Ctrl+C) atau saat membuka /ulang.
 */
import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buatServer } from './server.mjs';

const sini = dirname(fileURLToPath(import.meta.url));
const klinik = resolve(sini, '..', '..');
const dist = process.env.FOLDER_COBA ? resolve(process.env.FOLDER_COBA) : join(sini, 'dist');
const port = Number(process.env.PORT_COBA) || 4180;

if (process.argv.includes('--bangun') || !existsSync(join(dist, 'index.html'))) {
  console.log('Menyiapkan aplikasi (1–3 menit)…');
  const vite = join(dirname(createRequire(import.meta.url).resolve('vite/package.json')), 'bin', 'vite.js');
  const r = spawnSync(process.execPath, [vite, 'build', '--mode', 'desktop', '--outDir', dist, '--emptyOutDir', '--logLevel', 'warn'], {
    cwd: klinik, stdio: 'inherit',
    env: { ...process.env, VITE_SUPABASE_URL: `http://127.0.0.1:${port}`, VITE_SUPABASE_ANON_KEY: 'kunci-contoh-lokal', VITE_E2E_ISOLATED_ENV: '1', VITE_TURNSTILE_SITE_KEY: 'off', VITE_SENTRY_DSN: '' },
  });
  if (r.status !== 0) { console.error('Aplikasi gagal disiapkan. Lihat pesan di atas.'); process.exit(1); }
}

const s = buatServer({ dist, port, catat: process.argv.includes('--catat') ? console.log : undefined });
try { await s.mulai(); } catch (e) {
  console.error(e.code === 'EADDRINUSE' ? `Alamat ${s.alamat} sudah dipakai. Tutup jendela coba yang lama dulu.` : e.message);
  process.exit(1);
}
console.log(`
Klinik contoh siap dicoba. Buka di browser:
  ${s.alamat}/masuk                      masuk sebagai manajer, lanjut dari keadaan terakhir
  ${s.alamat}/ulang                      kosongkan klinik dan mulai dari awal
  ${s.alamat}/masuk?peran=dokter         lihat sambutan dan tur dokter
  ${s.alamat}/masuk?peran=resepsionis    lihat sambutan dan tur resepsionis
Tekan Ctrl+C untuk berhenti.`);
