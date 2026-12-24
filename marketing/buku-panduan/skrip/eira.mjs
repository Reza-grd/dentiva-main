/** Membuat gambar Eira (latar tembus) dari komponen maskot aplikasi → situs/aset/eira.png lalu WebP lewat gambar PIL. */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { chromium, CHROME, BUKU } from "./layar-app.mjs";
const SRC = process.env.SUMBER_APP || "D:/dentiva/wt-buku-acuan";
const M = SRC + "/apps/clinic/src/components/mascot/";
const { dentiSvg } = await import("data:text/javascript;base64," + Buffer.from(readFileSync(M + "dentiSvg.js", "utf8")).toString("base64"));
const css = readFileSync(M + "denti.css", "utf8");
const b = await chromium.launch({ executablePath: CHROME, headless: true });
const p = await b.newPage({ viewport: { width: 420, height: 500 }, deviceScaleFactor: 2.5, reducedMotion: "reduce" });
for (const s of ["wave", "point"]) {
  await p.setContent(`<style>${css}</style><body style="margin:10px;background:transparent"><svg class="denti" viewBox="0 0 400 480" width="400" height="480" data-state="${s}" data-lod="hero" data-kid="false" data-animate="off" data-blink="1">${dentiSvg("e", "hero")}</svg>`);
  await p.waitForTimeout(400);
  await p.screenshot({ path: join(BUKU, "_mentah", `eira-${s}.png`), omitBackground: true });
}
await b.close();
