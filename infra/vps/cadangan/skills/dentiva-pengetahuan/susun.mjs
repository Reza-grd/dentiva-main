// Menyusun berkas referensi pengetahuan agen dari sumber resmi di repo (versi rilis terbaru).
// Pakai: node susun.mjs <folder-repo-versi-main>   → menulis references/{menu-dan-letak,tutorial,glosarium,panduan-resmi}.md + bantuan/*.md
import { readFileSync, writeFileSync, readdirSync, copyFileSync, mkdirSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { join, dirname } from 'node:path';
const repo = process.argv[2];
const out = join(dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Z]:)/, '$1')), 'references');
const mod = (p) => import(pathToFileURL(join(repo, p)).href);
const strip = (s) => String(s).replace(/`/g, '');
const peran = { admin: 'Admin (Manajer Klinik)', dokter: 'Dokter', resepsionis: 'Resepsionis' };

const { PAGES, TUTORIALS } = await mod('apps/clinic/src/utils/dentiGuide.js');
const { GLOSSARY } = await mod('apps/clinic/src/utils/dentiGlossary.js');

// 1) Menu & letak per peran
let m = '# Letak menu & tab Dentiva per peran\n\nSumber: pemandu Eira di aplikasi (selalu sesuai rilis). Kolom "Dibuka" = alamat di app.dentiva.id.\nBila peran tidak berhak, alasannya tercantum — sampaikan alasan itu, jangan arahkan ke menu yang tidak bisa dibuka.\n\n';
for (const p of PAGES) {
  m += `## ${p.label}\n- Letak: ${p.where}\n- Kata yang dipakai pengguna: ${p.aliases.slice(0, 12).join(', ')}\n`;
  for (const r of ['admin', 'dokter', 'resepsionis']) {
    const to = typeof p.to === 'string' ? p.to : p.to?.[r];
    if (p.roles.includes(r) && to) m += `- ${peran[r]}: bisa — dibuka di \`${to}\`\n`;
    else m += `- ${peran[r]}: tidak bisa${p.deny?.[r] ? ` — ${p.deny[r].replace(/\*\*/g, '')}` : ''}\n`;
  }
  m += '\n';
}
writeFileSync(join(out, 'menu-dan-letak.md'), m);

// 2) Tutorial langkah demi langkah
let t = '# Tutorial langkah demi langkah (sama dengan yang diajarkan Eira di aplikasi)\n\n';
for (const tu of TUTORIALS) {
  t += `## Cara ${tu.title}\n- Untuk: ${(tu.roles || []).map((r) => peran[r] || r).join(', ') || 'semua peran'}${tu.label ? ` · Halaman: ${tu.label}` : ''}\n`;
  tu.steps.forEach((s, i) => { t += `${i + 1}. ${strip(s)}\n`; });
  if (tu.tip) t += `- Tips: ${strip(tu.tip)}\n`;
  t += '\n';
}
writeFileSync(join(out, 'tutorial.md'), t);

// 3) Glosarium
let g = '# Glosarium istilah Dentiva & kedokteran gigi\n\n';
for (const x of GLOSSARY) g += `- **${x.label}** (juga: ${x.aliases.slice(0, 5).join(', ')}): ${x.def}\n`;
writeFileSync(join(out, 'glosarium.md'), g);

// 4) Panduan resmi yang dipakai Asisten AI Dentiva
const guide = readFileSync(join(repo, 'supabase/functions/ai-assistant/guide.ts'), 'utf8');
const isi = guide.split('export const DENTIVA_GUIDE = `')[1].split('`;')[0];
writeFileSync(join(out, 'panduan-resmi.md'), '# Panduan resmi aplikasi Dentiva (sama dengan yang dipakai Asisten AI di aplikasi)\n\n' + isi.replace(/\\`/g, '`') + '\n');

// 5) Artikel pusat bantuan (Okt 2026). "Denti" = nama lama Eira.
const art = join(repo, 'docs/tim/hasil-gpt/G7/artikel');
mkdirSync(join(out, 'bantuan'), { recursive: true });
const daftar = [];
for (const f of readdirSync(art).filter((x) => x.endsWith('.md')).sort()) {
  const s = readFileSync(join(art, f), 'utf8').replace(/\bDenti\b/g, 'Eira');
  writeFileSync(join(out, 'bantuan', f), `> Artikel pusat bantuan (Okt 2026). Bila nama menu berbeda, ikuti menu-dan-letak.md (lebih baru).\n\n${s}`);
  daftar.push(`- \`references/bantuan/${f}\` — ${s.split('\n')[0].replace(/^#\s*/, '')}`);
}
writeFileSync(join(out, '..', '.daftar-bantuan.txt'), daftar.join('\n') + '\n');
for (const f of readdirSync(join(out, '..')).filter((x) => x.startsWith('.tmp-'))) { /* dibiarkan; dihapus pemanggil */ }
console.log(`menu ${PAGES.length}, tutorial ${TUTORIALS.length}, glosarium ${GLOSSARY.length}, artikel ${daftar.length}`);
