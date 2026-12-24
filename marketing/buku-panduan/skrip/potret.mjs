/**
 * Mengambil gambar layar buku dari aplikasi asli (build _app) dengan klinik contoh.
 *   node potret.mjs [awalan sesi ...]   → menulis _mentah/*.png + _mentah/penanda.json
 */
import { mkdirSync, writeFileSync, readFileSync, existsSync } from "node:fs";
import { join } from "node:path";
import { bukaApp, chromium, CHROME, kunjungi, BUKU } from "./layar-app.mjs";
import { PASIEN } from "./data-klinik.mjs";
import { kelompok } from "./adegan.mjs";
import { lanjutan } from "./adegan-lanjut.mjs";

const OUT = join(BUKU, "_mentah");
mkdirSync(OUT, { recursive: true });
const FJ = join(OUT, "penanda.json");
const peta = existsSync(FJ) ? JSON.parse(readFileSync(FJ, "utf8")) : {};
const pilih = process.argv.slice(2);
const browser = await chromium.launch({ executablePath: CHROME, headless: true });
const catatan = new Set();
let page;

const jeda = (n = 350) => page.waitForTimeout(n);

/** Kartu (sudut membulat) yang memuat sebuah judul: naik dari teks sampai kotak yang cukup tinggi. */
const bagian = async (judul, min = 120, ke = 0) => {
  const e = await cariBagian(judul, min, ke);
  if (e) { await e.evaluate((x) => x.scrollIntoView({ block: "center" })); await jeda(250); }
  return e;
};
const cariBagian = async (judul, min, ke) =>
  (
    await page.evaluateHandle(
      ([j, min, ke]) => {
        const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
        let n;
        while ((n = w.nextNode())) {
          if (n.textContent.trim() !== j) continue;
          let e = n.parentElement;
          if (!e.getClientRects().length || e.closest("aside,nav,header")) continue;
          if (ke-- > 0) continue;
          while (e && e !== document.body) {
            const r = e.getBoundingClientRect();
            if (r.height > min && parseFloat(getComputedStyle(e).borderTopLeftRadius) >= 8) return e;
            e = e.parentElement;
          }
        }
        return null;
      },
      [judul, min, ke]
    )
  ).asElement();

/** Jendela pop-up paling depan. */
const dialog = async (judul) => {
  const h = await page.evaluateHandle((j) => {
    const semua = [...document.querySelectorAll("*")].filter((e) => e.children.length < 6 && e.textContent.trim().startsWith(j) && e.getClientRects().length).reverse();
    for (const s of semua) {
      let e = s, kotak = null;
      while (e && e !== document.body) {
        const cs = getComputedStyle(e);
        if (cs.position === "fixed" && e.getBoundingClientRect().height > 300) return kotak || e;
        if (parseFloat(cs.borderTopLeftRadius) >= 8 && e.getBoundingClientRect().height > 90) kotak = e;
        e = e.parentElement;
      }
    }
    return null;
  }, judul);
  return h.asElement();
};
const tombol = (nama, n = 0) => page.getByRole("button", { name: nama }).nth(n);
const kotakDari = async (l) => (l.first ? l.first() : l).boundingBox(l.first ? { timeout: 5000 } : undefined).catch(() => null);
/** Untuk elemen berisi teks saja, penanda menempel pada tulisannya (bukan pada kotak yang selebar kolom). */
const kotakTeks = async (l) => {
  const b = await kotakDari(l);
  if (!b) return null;
  const f = (e) => { if (e.children.length > 1 || !e.textContent.trim() || ["BUTTON", "INPUT", "TEXTAREA", "SELECT", "A"].includes(e.tagName)) return null; const r = document.createRange(); r.selectNodeContents(e); const k = r.getBoundingClientRect(); return k.width ? { x: k.x, y: k.y, width: k.width, height: k.height } : null; };
  return (await (l.first ? l.first().evaluate(f) : l.evaluate(f))) || b;
};

/** ambil(nama, { isi, pad, tinggi, penanda: [[elemen, 'kiri'|'atas'|'kanan'|'pojok', dx, dy]] }) */
async function ambil(nama, { isi, pad = 14, penanda = [], tinggi } = {}) {
  await jeda();
  const vp = page.viewportSize();
  let k = { x: 0, y: 0, x2: vp.width, y2: vp.height };
  if (isi) {
    const kot = [];
    for (const l of [].concat(isi)) {
      const b = l && (await kotakDari(l));
      if (!b) throw new Error(`${nama}: bagian ke-${kot.length + 1} tidak ditemukan`);
      kot.push(b);
    }
    k = {
      x: Math.max(0, Math.min(...kot.map((b) => b.x)) - pad), y: Math.max(0, Math.min(...kot.map((b) => b.y)) - pad),
      x2: Math.min(vp.width, Math.max(...kot.map((b) => b.x + b.width)) + pad), y2: Math.min(vp.height, Math.max(...kot.map((b) => b.y + b.height)) + pad),
    };
  }
  if (tinggi) k.y2 = Math.min(k.y2, k.y + tinggi);
  const w = k.x2 - k.x, h = k.y2 - k.y;
  await page.screenshot({ path: join(OUT, `${nama}.png`), clip: { x: k.x, y: k.y, width: w, height: h } });
  const p = [];
  for (const [l, pos = "pojok", dx = 0, dy = 0] of penanda) {
    const b = l && (await kotakTeks(l));
    if (!b) throw new Error(`${nama}: penanda ${p.length + 1} tidak ditemukan`);
    const x = pos === "kiri" ? b.x - 18 : pos === "kanan" ? b.x + b.width + 18 : pos === "atas" ? b.x + b.width / 2 : b.x;
    const y = pos === "atas" ? b.y - 15 : pos === "pojok" ? b.y : b.y + b.height / 2;
    p.push([+(((x + dx - k.x) / w) * 100).toFixed(2), +(((y + dy - k.y) / h) * 100).toFixed(2)]);
  }
  peta[nama] = { l: Math.round(w), t: Math.round(h), p };
  writeFileSync(FJ, JSON.stringify(peta, null, 1));
  console.log("ok", nama, Math.round(w), "x", Math.round(h));
}

/** Satu sesi = satu kali membuka aplikasi dengan basis data contoh yang masih bersih. */
async function sesi(nama, o, jalankan) {
  if (pilih.length && !pilih.some((p) => nama.startsWith(p))) return;
  const s = await bukaApp(browser, { ...o, catat: (x) => catatan.add(x) });
  page = s.page;
  page.setDefaultTimeout(6000);
  page.on("pageerror", (e) => catatan.add("GALAT " + e.message.slice(0, 160)));
  if (!o.eira) {
    await page.addInitScript(() => {
      // Tombol Eira yang melayang disembunyikan supaya tidak menutupi bagian yang dijelaskan.
      document.addEventListener("DOMContentLoaded", () => {
        const st = document.createElement("style");
        st.textContent = "[class*='denti-w'],[class*='eira-w'],[class*='denti-fab']{visibility:hidden!important}";
        document.head.append(st);
      });
    });
  }
  try { await jalankan(s); } catch (e) {
    console.log("GAGAL", nama, e.message.split("\n")[0]);
    await page.screenshot({ path: join(OUT, `_gagal-${nama}.png`) });
  }
  await s.ctx.close();
}

const alat = { sesi, ambil, bagian, dialog, tombol, jeda, kunjungi, PASIEN, RM: (p) => `/rekam-medis/${p.id}`, hal: () => page };
await kelompok(alat); await lanjutan(alat);
const biasa = /clinic_settings|account_status|get_my_perm|clinic_subs|announcements|catat_akses/;
console.log([...catatan].filter((x) => !biasa.test(x)).join("\n"));
await browser.close();
