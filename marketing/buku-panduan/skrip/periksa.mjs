/** Periksa situs lewat file://: luber ke samping, tautan, teks alternatif, permintaan luar, galat, kontras, bagan.
    node skrip/periksa.mjs [folder tangkapan layar] */
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { existsSync, readdirSync } from "node:fs";
import { chromium, CHROME, BUKU } from "./layar-app.mjs";
const S = join(BUKU, "situs"), out = process.argv[2];
const b = await chromium.launch({ executablePath: CHROME, headless: true });
const HAL = ["index.html", ...readdirSync(S).filter((x) => /^(bab-|lampiran).*\.html$/.test(x))];
let gagal = 0; const cek = (ok, t) => { if (!ok) gagal++; console.log(ok ? "ok   " : "GAGAL", t); };
for (const lebar of [360, 375, 768, 1024, 1440]) for (const h of HAL) {
  const c = await b.newContext({ viewport: { width: lebar, height: 860 }, reducedMotion: "reduce" }); const p = await c.newPage();
  const luar = [], galat = [];
  p.on("request", (r) => /^https?:/.test(r.url()) && luar.push(r.url())); p.on("pageerror", (e) => galat.push(e.message)); p.on("requestfailed", (r) => galat.push(r.url()));
  await p.goto(pathToFileURL(join(S, h)).href);
  await p.evaluate(async () => { for (const i of document.images) i.loading = "eager"; await Promise.all([...document.images].map((i) => i.decode().catch(() => {}))); });
  const r = await p.evaluate(() => {
    const lum = (c) => { const v = c.map((x) => ((x /= 255) <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4)); return 0.2126 * v[0] + 0.7152 * v[1] + 0.0722 * v[2]; };
    const rgb = (s) => (s.match(/[\d.]+/g) || []).map(Number);
    const buruk = new Set(), kecil = new Set(), w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    let n;
    while ((n = w.nextNode())) {
      const e = n.parentElement; if (!n.textContent.trim() || !e.getClientRects().length || e.closest("svg,script,.lewati,dialog")) continue;
      const cs = getComputedStyle(e); if (parseFloat(cs.fontSize) < 13 && !e.matches(".tanda")) kecil.add(e.className || e.tagName);
      let q = e, bg; while (q) { bg = rgb(getComputedStyle(q).backgroundColor); if (bg.length === 3 || bg[3] > 0) break; q = q.parentElement; }
      const a = lum(rgb(cs.color).slice(0, 3)), z = lum(q ? bg.slice(0, 3) : [255, 255, 255]), k = (Math.max(a, z) + 0.05) / (Math.min(a, z) + 0.05);
      if (k < 4.5) buruk.add(`${e.className || e.tagName} ${k.toFixed(2)} "${n.textContent.trim().slice(0, 20)}"`);
    }
    return { luber: document.documentElement.scrollWidth - innerWidth, buruk: [...buruk], kecil: [...kecil],
      alt: [...document.images].filter((i) => !i.hasAttribute("alt")).length, rusak: [...document.images].filter((i) => !i.naturalWidth).map((i) => i.src),
      id: [...document.querySelectorAll("a[href^='#']")].filter((a) => !document.getElementById(a.hash.slice(1))).map((a) => a.hash), tautan: [...document.querySelectorAll("a[href]")].map((a) => a.href.split("#")[0]) };
  });
  const { fileURLToPath } = await import("node:url");
  const putus = [...new Set(r.tautan)].filter((x) => x.startsWith("file:") && !existsSync(fileURLToPath(x)));
  cek(r.luber <= 0 && !r.buruk.length && !r.kecil.length && !r.alt && !r.rusak.length && !r.id.length && !luar.length && !galat.length && !putus.length, `${h} ${lebar}px ` + JSON.stringify({ luber: r.luber, kontras: r.buruk, kecil: r.kecil, alt: r.alt, rusak: r.rusak, id: r.id, luar, galat, putus }));
  if (out && lebar !== 360) await p.screenshot({ path: join(out, `w-${h.replace(".html", "")}-${lebar}.png`), fullPage: true });
  await c.close();
}
// Bagan: berjalan sendiri, bisa dijeda, dilangkahi; pencarian; menu ponsel
const p = await b.newPage({ viewport: { width: 1280, height: 860 } });
const BG = [["bab-1", "bagan-pasien"], ["bab-4", "bagan-tagihan"], ["bab-4", "bagan-cicilan"], ["bab-6", "bagan-stok"], ["bab-7", "bagan-satusehat"], ["bab-5", "bagan-rm"], ["bab-5", "bagan-lab"], ["bab-5", "bagan-fee"], ["bab-5", "bagan-recall"]];
for (const [hal, id] of BG) {
  if (!p.url().includes(hal + ".html")) await p.goto(pathToFileURL(join(S, hal + ".html")).href);
  const g = p.locator("#" + id), pos = g.locator(".b-posisi"); await g.locator(".panggung").scrollIntoViewIfNeeded(); await g.locator(".panggung").evaluate((x) => x.scrollIntoView({ block: "center", behavior: "instant" }));
  await p.waitForTimeout(3300); const a = await pos.textContent();
  await g.getByText("Jeda", { exact: true }).click(); const c = await pos.textContent(); await p.waitForTimeout(2900); const d = await pos.textContent();
  await g.locator("[data-k=maju]").click(); const e = await pos.textContent(); await g.locator("[data-k=mundur]").click(); const f = await pos.textContent();
  const N = (s) => +s.match(/\d+/)[0];
  cek(N(a) >= 2 && c === d && N(e) === N(c) + 1 && N(f) === N(c), `${id}: jalan, jeda, maju, mundur`);
}
await p.locator("#c2").fill("alergi resep"); await p.keyboard.press("ArrowDown"); await p.keyboard.press("Enter"); await p.waitForTimeout(300); cek(p.url().endsWith("#resep"), "pencarian dengan papan ketik → " + p.url().split("#")[1]);
await p.locator(".besar").first().click(); cek(await p.locator("dialog.zum .z-isi .tanda").count() > 0, "gambar diperbesar beserta penandanya"); await p.keyboard.press("Escape");
await p.locator("#c2").fill("tutup kasir"); cek(/Tutup kasir/.test(await p.locator(".cari ul a").first().textContent()), "pencarian menemukan bab lain"); await p.locator("#c2").fill("");
await p.setViewportSize({ width: 375, height: 800 }); await p.locator(".menu").click(); cek(await p.locator(".sisi").isVisible(), "menu topik di ponsel"); await p.locator(".sisi a").nth(3).click(); cek(!(await p.locator(".sisi").isVisible()), "menu tertutup setelah memilih");
await b.close(); console.log(gagal ? gagal + " GAGAL" : "SEMUA LOLOS"); process.exitCode = gagal ? 1 : 0;
