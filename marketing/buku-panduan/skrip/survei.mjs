/** Survei cepat: buka banyak alamat, simpan gambar kecil + daftar permintaan yang belum punya data contoh. */
import { bukaApp, chromium, CHROME, kunjungi } from "./layar-app.mjs";
const [out, ...daftar] = process.argv.slice(2);
const b = await chromium.launch({ executablePath: CHROME, headless: true });
let r = null, s = null; const c = new Set(); let kini = "";
for (const d of daftar) {
  const [n, role, jalur, t = "900"] = d.split("|");
  if (role !== r) { if (s) await s.ctx.close(); s = await bukaApp(b, { role: role === "-" ? null : role, lebar: 1200, tinggi: 900, skala: 1, catat: (x) => c.add(kini + "  " + x) }); r = role; s.page.on("pageerror", (e) => c.add(kini + " GALAT " + e.message.slice(0, 200))); }
  kini = n; await s.page.setViewportSize({ width: 1200, height: +t });
  await kunjungi(s.page, jalur); await s.page.waitForTimeout(700);
  await s.page.screenshot({ path: `${out}/${n}.png` });
}
await b.close();
console.log([...c].filter((x) => !/clinic_settings|account_status|get_my_perm|clinic_subs|announcements|catat_akses|get_onboarding|record_login/.test(x)).join("\n"));
