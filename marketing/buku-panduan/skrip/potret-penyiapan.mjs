/**
 * Gambar Bab 2: penyiapan klinik bersama Eira, dari server coba (data hanya di memori).
 *   node apps/clinic/tests/coba-penyiapan/mulai.mjs   (di repo aplikasi, port 4180)
 *   node skrip/potret-penyiapan.mjs                   → menambah _mentah/s-*.png + penanda.json
 */
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { join } from "node:path";
import { chromium, CHROME, BUKU } from "./layar-app.mjs";
const U = process.env.COBA || "http://127.0.0.1:4180", OUT = join(BUKU, "_mentah"), FJ = join(OUT, "penanda.json");
const peta = existsSync(FJ) ? JSON.parse(readFileSync(FJ, "utf8")) : {};
const b = await chromium.launch({ executablePath: CHROME, headless: true });
const c = await b.newContext({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 2, reducedMotion: "reduce", locale: "id-ID", timezoneId: "Asia/Jakarta", serviceWorkers: "block" });
const p = await c.newPage(); p.setDefaultTimeout(15000);
const galat = []; p.on("pageerror", (e) => galat.push(e.message));
// Nama klinik contoh disamakan dengan bab lain.
const GANTI = [["Klinik Gigi Contoh", "Klinik Gigi Senyum Sehat"], ["Rina Contoh", "drg. Rina Pratiwi"], ["081200000000", "081200000090"]];
await p.route(`${U}/**`, async (r) => {
  if (!/fetch|xhr/.test(r.request().resourceType())) return r.continue();
  const j = await r.fetch({ maxRetries: 4 }); if (!/json/.test(j.headers()["content-type"] || "")) return r.fulfill({ response: j });
  let t = await j.text(); for (const [a, z] of GANTI) t = t.replaceAll(a, z);
  const h = { ...j.headers() }; delete h["content-length"]; return r.fulfill({ status: j.status(), headers: h, body: t });
});
const T = (n) => p.getByRole("button", { name: n });
const jendela = () => p.locator(".siap [role=dialog], .siap[role=dialog], [role=dialog]").last();
async function ambil(nama, penanda = [], { penuh = false, sampai } = {}) {
  await p.evaluate(() => { document.activeElement?.blur?.(); for (const e of document.querySelectorAll(".siap *")) if (e.scrollTop) e.scrollTop = 0; });
  await p.waitForTimeout(700);
  let k = { x: 0, y: 0, width: 1280, height: 800 };
  if (!penuh) { const d = await jendela().boundingBox(); k = { ...d }; if (sampai) k.height = (await sampai.boundingBox()).y - k.y - 6; }
  await p.screenshot({ path: join(OUT, nama + ".png"), clip: k });
  const q = [];
  for (const [l, pos = "kiri", dx = 0, dy = 0] of penanda) {
    const e = await l.first().boundingBox(); if (!e) throw new Error(nama + ": penanda " + (q.length + 1));
    const x = pos === "kiri" ? e.x : pos === "kanan" ? e.x + e.width : e.x + e.width / 2, y = pos === "atas" ? e.y : e.y + e.height / 2;
    q.push([+(((x + dx - k.x) / k.width) * 100).toFixed(2), +(((y + dy - k.y) / k.height) * 100).toFixed(2)]);
  }
  peta[nama] = { l: Math.round(k.width), t: Math.round(k.height), p: q }; console.log("ok", nama, Math.round(k.width), "x", Math.round(k.height));
}
const lanjut = async (n = /^Lanjut/) => { await T(n).last().click(); await p.waitForTimeout(600); };
try {
  await p.goto(U + "/ulang"); await T(/^Lanjut/).waitFor({ timeout: 30000 });
  await lanjut(); await lanjut();
  await ambil("s-pilih", [[T(/Dibantu Eira/), "kanan", -26, -40], [T(/Atur sendiri/), "kanan", -18, -18], [T(/Nanti saja/), "kanan", -18, -18]]);
  await T(/Dibantu Eira/).click(); await p.waitForTimeout(700);
  await p.getByPlaceholder(/Jalan dan nomor/).fill("Jl. Contoh Riau No. 18, Bandung");
  await ambil("s-panel", [[p.getByText("1. Profil"), "kanan", 24, 0], [p.getByText(/Di belakang/), "kiri", 262, 0], [T(/Lewati bagian ini/), "atas", 0, -8], [T(/^Lanjut/), "atas", 0, -8], [T(/Tutup penyiapan/), "kiri", -12, 0]], { penuh: true });
  await lanjut(); await ambil("s-jam", [[T(/^Sen/).or(p.getByText("Sen", { exact: true })), "atas", 0, -10], [p.locator("input[type=time]").first(), "kiri", 4, 0], [p.getByText("Ada hari yang jamnya berbeda"), "kanan", 18, 0]], { sampai: p.getByText(/Di belakang/) });
  await lanjut(); await p.getByRole("radio").nth(1).click(); await lanjut();
  await p.getByText("10", { exact: true }).last().click(); await ambil("s-pasien", [], { sampai: p.getByText(/Di belakang/) });
  await lanjut(/^Simpan bagian ini/); await p.waitForTimeout(1200); await ambil("s-tersimpan", [[T(/Ubah lagi/), "atas", 0, -10], [T(/^Lanjut: Layanan/), "atas", 0, -10]], { penuh: true });
  await lanjut(); await ambil("s-layanan", [], { sampai: p.getByText(/Di belakang/) });
  await lanjut();
  const harga = p.locator("input[inputmode]"); await harga.nth(0).fill("150000"); await harga.nth(1).fill("300000"); await harga.nth(2).fill("275000"); await harga.nth(2).blur();
  await ambil("s-harga", [[p.getByText("Harganya sudah cocok"), "kiri", -30, 0], [harga.nth(1), "kiri", -40, 0], [p.locator(".siap").getByText(/^Harga contoh/), "kanan", 16, 0]], { sampai: p.getByText(/Di belakang/) });
  await lanjut(/^Simpan bagian ini/); await p.waitForTimeout(1200); await lanjut();
  const isiBiaya = async (nama, n) => p.getByLabel(new RegExp("^" + nama + ", nominal")).fill(n);
  await isiBiaya("Sewa tempat", "60000000"); await p.getByText("per tahun", { exact: true }).first().evaluate((e) => e.click());
  await isiBiaya("Listrik", "1200000"); await isiBiaya("Air", "150000"); await isiBiaya("Internet dan telepon", "450000"); await isiBiaya("Kebersihan", "600000");
  await ambil("s-biaya", [[p.getByText("per tahun", { exact: true }), "kanan", 14, 0], [p.getByText("Total per bulan"), "kanan", 26, 0]], { sampai: p.getByText(/Di belakang/) });
  await lanjut(); await p.getByRole("radio").nth(0).click(); await p.locator("#siap-persen").fill("40"); await p.locator("#siap-persen").blur();
  await ambil("s-gaji", [[p.getByText("Persentase tindakan"), "kanan", 18, 0], [p.locator("#siap-persen"), "kanan", -46, 0], [p.getByText("Biaya bahan dan lab dipotong dulu?").first(), "kiri", 262, 0]], { sampai: p.getByText(/Di belakang/) });
  await lanjut(); await p.getByText("Ada perawat", { exact: true }).evaluate((e) => e.click()); await p.waitForTimeout(300); await p.locator(".siap input[inputmode]").first().fill("3200000"); await ambil("s-perawat", [], { sampai: p.getByText(/Di belakang/) });
  await lanjut(); await p.getByText("Ada resepsionis", { exact: true }).evaluate((e) => e.click()); await p.waitForTimeout(300); await p.locator(".siap input[inputmode]").first().fill("3000000");
  await lanjut(/^Simpan bagian ini/); await p.waitForTimeout(1200); await lanjut();
  await ambil("s-bahan", [[p.getByText("Sarung tangan periksa"), "kiri", -6, -14], [p.getByText("Cairan disinfektan permukaan"), "kiri", -6, -14], [p.getByText("Pilih semua di kelompok ini"), "kanan", 18, 0]], { sampai: p.getByText(/Di belakang/) });
  await lanjut(); const n = p.locator(".siap input[inputmode]");
  // urutan kolom tiap bahan: batas pengingat, sisa, harga beli
  for (const [i, v] of [[1, "300"], [2, "900"], [4, "250"], [5, "700"]]) await n.nth(i).fill(v); await n.nth(5).blur();
  await ambil("s-sisa", [[n.nth(0), "kanan", 54, 0], [n.nth(1), "kiri", 6, -20], [n.nth(2), "kiri", 6, -20]], { sampai: p.getByText(/Di belakang/) });
  for (let i = 0; i < 12 && !(await p.getByText("Begini stok bergerak").count()); i++) await lanjut();
  await ambil("s-gerak", [], { sampai: p.getByText(/Di belakang/) }); await lanjut();
  await ambil("s-takaran", [], { sampai: p.getByText(/Di belakang/) });
  await lanjut(/^Simpan bagian ini/); await p.waitForTimeout(1500); await lanjut(/Lihat ringkasan/);
  await ambil("s-ringkasan", [[jendela().locator("button", { hasText: "Ubah" }), "kiri", -16, 0], [T(/Selesaikan penyiapan/), "atas", 0, -10]]);
  await T(/Selesaikan penyiapan/).click(); await T(/Mulai tur/).waitFor({ timeout: 30000 });
  await ambil("s-siap", [[p.getByText("Perlu Anda periksa"), "kanan", 44, 0], [T(/Tambah anggota tim/), "kanan", -18, 0], [p.getByText("Diisi klinik sendiri"), "kanan", 18, 0], [T(/Mulai tur/), "atas", 0, -10]]);
} catch (e) { console.log("GAGAL", e.message.split("\n").slice(0, 3).join(" ")); await p.screenshot({ path: join(OUT, "_gagal-penyiapan.png") }); }
writeFileSync(FJ, JSON.stringify(peta, null, 1)); console.log("galat halaman:", galat); await b.close();
