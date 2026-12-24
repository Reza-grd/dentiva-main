/** Membuat PDF A4 buku lengkap dan kartu ringkas tiap peran dari Chrome.   node skrip/cetak.mjs */
import { writeFileSync, unlinkSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { execFileSync } from "node:child_process";
import { naskahCetak, naskahKartu, S, PDF, KARTU, PDFK, SEMUA } from "./rakit.mjs";
import { chromium, CHROME } from "./layar-app.mjs";
const f = join(S, "_cetak.html"), out = join(S, PDF);
const b = await chromium.launch({ executablePath: CHROME, headless: true });
const p = await b.newPage();
const cetak = async (html, out) => {
  writeFileSync(f, html);
  await p.goto(pathToFileURL(f).href, { waitUntil: "load" });
  await p.evaluate(() => Promise.all([document.fonts.ready, ...[...document.images].map((i) => i.decode())]));
  // Tautan ke berkas lokal (gambar besar, kartu) mati di luar komputer ini: lepaskan href-nya, sisakan jangkar dan mailto.
  await p.evaluate(() => document.querySelectorAll("a[href]").forEach((a) => /^(#|mailto:|https?:)/.test(a.getAttribute("href")) || a.removeAttribute("href")));
  await p.pdf({ path: out, preferCSSPageSize: true, printBackground: true, tagged: true, outline: true });
};
const halaman = (out) => JSON.parse(execFileSync("python", ["-c", `
import sys,json
from pypdf import PdfReader
r=PdfReader(sys.argv[1]); d=r.named_destinations
o={k.lstrip('/'):r.get_destination_page_number(v)+1 for k,v in d.items()}
o['n']=len(r.pages); print(json.dumps(o))`, out], { encoding: "utf8" }));
await cetak(naskahCetak(), out);
const h = halaman(out); await cetak(naskahCetak(h), out);
const h2 = halaman(out);
for (const k of KARTU) { await cetak(naskahKartu(k), join(S, PDFK(k))); console.log(PDFK(k), halaman(join(S, PDFK(k))).n, "halaman"); }
await b.close(); unlinkSync(f);
const kunci = SEMUA.flatMap((b) => ["bab-" + b.no, ...b.topik.map((x) => x.id)]), beda = kunci.filter((x) => h[x] !== h2[x] || !h2[x]);
console.log("PDF", h2.n, "halaman; nomor daftar isi", beda.length ? "TIDAK COCOK: " + beda : "cocok", JSON.stringify(h2));
