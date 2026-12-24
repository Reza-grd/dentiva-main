/** Menjalankan aplikasi Dentiva asli di Chrome dengan SEMUA permintaan dijawab lokal (tanpa server, tanpa internet). */
import { readFileSync, existsSync } from "node:fs";
import { join, extname, dirname } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { createRequire } from "node:module";
import { jawabEira } from "./data-lanjutan.mjs";
import { buatDb, jawab, WAKTU, CLINIC } from "./data-klinik.mjs";
const sini = dirname(fileURLToPath(import.meta.url));
export const BUKU = join(sini, ".."), AKAR = join(BUKU, "..", "..");
export const { chromium } = createRequire(join(AKAR, "package.json"))("playwright-core");
export const CHROME = "C:/Program Files/Google/Chrome/Application/chrome.exe";
const SUMBER = process.env.SUMBER_APP_UJI || "D:/dentiva/wt-asesmen/apps/clinic"; // hanya berkas fixture uji
const DIST = join(BUKU, "_app");
export const APP = "http://127.0.0.1:4173";
const fx = await import(pathToFileURL(join(SUMBER, "tests/e2e/fixtures/syntheticClinic.js")).href);
Object.assign(fx.SYNTHETIC_CLINIC, { name: "Klinik Gigi Senyum Sehat", phone: "081200000090", address: "Jl. Contoh Riau No. 18, Bandung", email: "halo@kliniksenyum.example" });
for (const u of buatDb().users) Object.assign(fx.SYNTHETIC_USERS[u.role], u);
const MIME = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".svg": "image/svg+xml", ".png": "image/png", ".jpg": "image/jpeg", ".ico": "image/x-icon", ".json": "application/json", ".webmanifest": "application/manifest+json", ".woff2": "font/woff2" };

export async function bukaApp(browser, { role, lebar = 1280, tinggi = 800, skala = 2, waktu = WAKTU, db = buatDb(), catat = null }) {
  const ctx = await browser.newContext({ viewport: { width: lebar, height: tinggi }, deviceScaleFactor: skala, reducedMotion: "reduce", locale: "id-ID", timezoneId: "Asia/Jakarta", serviceWorkers: "block", hasTouch: lebar < 768, isMobile: lebar < 768 });
  const page = await ctx.newPage();
  // Token sesi fixture memakai jam Node; samakan dengan jam halaman.
  const asli = Date.now; const beda = Math.max(0, new Date(waktu) - asli()); Date.now = () => asli() + beda;
  await page.route("**/*", (r) => { const h = new URL(r.request().url()); if (["data:", "blob:"].includes(h.protocol)) return r.continue(); if (catat) catat(`DIBLOKIR ${h.origin}${h.pathname}`); return r.abort(); });
  const c = await fx.setupSyntheticClinic(page, { role, theme: "light" });
  Date.now = asli;
  if (c?.state?.settings) Object.assign(c.state.settings, { clinic_name: "Klinik Gigi Senyum Sehat", online_booking_enabled: "true" });
  await page.route(`${APP}/**`, (r) => { let f = join(DIST, decodeURIComponent(new URL(r.request().url()).pathname)); if (!extname(f) || !existsSync(f)) f = join(DIST, "index.html"); return r.fulfill({ status: 200, contentType: MIME[extname(f)] || "application/octet-stream", body: readFileSync(f) }); });
  await page.route("http://127.0.0.1:54321/**", async (r, q) => {
    const m = q.method(); if (m === "OPTIONS") return r.fallback();
    const u = new URL(q.url());
    if (u.pathname === "/functions/v1/ai-assistant") { const j = jawabEira(q.postDataJSON() || {}, role); if (j) return r.fulfill({ status: 200, contentType: "application/json", headers: { "Access-Control-Allow-Origin": "*" }, body: JSON.stringify(j) }); }
    let body = null; try { body = q.postDataJSON(); } catch { body = null; }
    const h = jawab(db, { u, p: u.pathname, m, body, headers: q.headers() });
    if (h === undefined) { if (catat) catat(`BELUM ${m} ${u.pathname}${u.search.slice(0, 140)}`); return r.fallback(); }
    const tabel = h && h.rows, tunggal = (q.headers().accept || "").includes("vnd.pgrst.object");
    let isi = tabel ? h.rows : h; if (tunggal && Array.isArray(isi)) { if (!isi.length) return r.fulfill({ status: 406, contentType: "application/json", headers: { "Access-Control-Allow-Origin": "*" }, body: JSON.stringify({ code: "PGRST116", details: "The result contains 0 rows", message: "0 rows" }) }); isi = isi[0]; }
    const n = Array.isArray(isi) ? isi.length : 1;
    return r.fulfill({ status: h?.__status || 200, contentType: "application/json; charset=utf-8", headers: { "Access-Control-Allow-Origin": "*", "Access-Control-Expose-Headers": "Content-Range", "Content-Range": `${n ? `0-${n - 1}` : "*"}/${h?.__total ?? n}` }, body: m === "HEAD" ? "" : JSON.stringify(isi) });
  });
  await page.clock.setSystemTime(new Date(waktu));
  await page.addInitScript(() => { try { for (const n of [1, 2, 3]) localStorage.setItem(`dentiva-tur-v2:00000000-0000-4000-8000-00000000000${n}`, "1"); } catch { /* */ } });
  // Peralihan antarhalaman kadang berhenti di tengah pada peramban tanpa layar; tampilkan isi halaman langsung.
  await page.addInitScript(() => document.addEventListener("DOMContentLoaded", () => { const st = document.createElement("style"); st.textContent = "main .min-h-full{opacity:1!important;transform:none!important}"; document.head.append(st); }));
  return { ctx, page, db };
}
export const CSS_BERSIH = "*{caret-color:transparent!important}::-webkit-scrollbar{display:none}html{scrollbar-width:none}";
export { CLINIC };
/** Buka satu alamat dan tunggu isi halaman benar-benar tampil. */
export async function kunjungi(page, jalur) {
  await page.goto(APP + jalur);
  await page.waitForFunction(() => { const m = document.querySelector("main"); const k = m?.querySelector(".min-h-full"); return m && m.innerText.trim().length > 60 && (!k || getComputedStyle(k).opacity === "1") && ![...m.querySelectorAll(".animate-pulse,.skeleton")].some((x) => x.offsetHeight > 10); }, null, { timeout: 25000 }).catch(() => console.log("  (lambat)", jalur));
  await page.waitForTimeout(700); await page.addStyleTag({ content: CSS_BERSIH }); await page.waitForTimeout(200);
}
