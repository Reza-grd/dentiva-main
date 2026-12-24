/** Merakit situs statis dan naskah cetak dari sumber/.   node skrip/rakit.mjs */
import { writeFileSync, readFileSync, existsSync, mkdirSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { SEMUA } from "../sumber/semua-bab.mjs";
import { KARTU, kartu } from "../sumber/lampiran.mjs";
import { DAFTAR } from "../sumber/daftar-isi.mjs";
const B = dirname(dirname(fileURLToPath(import.meta.url))), S = join(B, "situs");
const PDF = "Buku-Panduan-Dentiva.pdf";
const baca = (f) => readFileSync(join(B, "sumber", f), "utf8");
const huruf = [["Nunito Sans", "nunito-sans-regular", "400"], ["Nunito Sans", "nunito-sans-bold", "700"], ["Newsreader", "newsreader", "400"], ["Onest", "onest", "400 700"]]
  .filter(([, f]) => existsSync(join(S, "aset/font", f + ".woff2")))
  .map(([n, f, w]) => `@font-face{font-family:"${n}";src:url(font/${f}.woff2) format("woff2");font-weight:${w};font-display:swap}`).join("\n");
mkdirSync(join(S, "aset"), { recursive: true });
writeFileSync(join(S, "aset/buku.css"), huruf + "\n" + baca("gaya.css"));
writeFileSync(join(S, "aset/buku.js"), baca("buku.js"));
const polos = (h) => h.replace(/<svg[\s\S]*?<\/svg>/g, " ").replace(/<[^>]+>/g, " ").replace(/&amp;/g, "&").replace(/\s+/g, " ").trim();
/* id topik unik di seluruh buku; tautan "#@id" dari lihat() diarahkan ke berkas babnya */
const RUMAH = {};
for (const b of SEMUA) for (const x of b.topik) { if (RUMAH[x.id]) throw new Error("id ganda: " + x.id); RUMAH[x.id] = b; }
const arah = (h, buat) => h.replace(/href="#@([\w-]+)"/g, (_, id) => { if (!RUMAH[id]) throw new Error("tautan ke topik yang tidak ada: " + id); return `href="${buat(id)}"`; });
const PDFK = (k) => `Kartu-Ringkas-${k.peran}.pdf`;
const unduh = `<p class="unduhan">${KARTU.map((k) => `<a class="tombol biru" href="${PDFK(k)}">PDF ${k.peran}</a>`).join("")}</p>`;
writeFileSync(join(S, "aset/indeks.js"), "window.INDEKS=" + JSON.stringify(SEMUA.flatMap((b) => b.topik.map((x) => ({ n: x.no, j: x.judul, b: b.judul, g: x.guna, u: `${b.berkas}#${x.id}`, t: polos(x.html) })))) + ";\n");

const merek = (h = "index.html") => `<a class="merek" href="${h}"><img src="aset/logo.svg" alt="" width="36" height="36"><span>Dentiva</span></a>`;
const cari = (id) => `<div class="cari" role="search"><input type="search" id="${id}" autocomplete="off" aria-label="Cari di buku panduan" placeholder="Cari, misalnya resep"><ul hidden></ul></div>`;
const kepala = (j, d, css = "") => `<!DOCTYPE html>
<html lang="id"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${j}</title><meta name="description" content="${d}"><meta name="theme-color" content="#0F2842"><link rel="icon" href="aset/logo.svg"><link rel="stylesheet" href="aset/buku.css">${css}</head>`;
const naskah = `<script src="aset/indeks.js"></script><script src="aset/buku.js"></script>`;
const LEAD = "Cara memakai Dentiva sehari-hari, untuk dokter gigi, resepsionis, dan manajer klinik.";
const DATA = "Nama, nomor, dan angka pada gambar adalah data contoh. Buku ini menjelaskan cara memakai aplikasi, bukan saran pengobatan.";

writeFileSync(join(S, "index.html"), `${kepala("Buku Panduan Dentiva", LEAD)}<body><a class="lewati" href="#daftar">Langsung ke daftar isi</a>
<header class="sampul"><div class="wrap"><div class="s-atas">${merek()}</div><div class="s-isi"><div><h1>Buku Panduan Dentiva</h1><p class="lead">${LEAD}</p><div class="s-aksi"><a class="tombol emas" href="#daftar">Lihat daftar isi</a><a class="tombol garis" href="${PDF}">Versi cetak (PDF)</a></div>${cari("c1")}<p class="s-info">Mulai dari bab untuk peran Anda: <a href="bab-4.html">resepsionis</a>, <a href="bab-5.html">dokter</a>, atau <a href="bab-6.html">manajer</a>.</p></div><div class="s-gambar"><img src="aset/eira-wave.webp" width="968" height="1180" alt="Eira, asisten Dentiva, melambaikan tangan"></div></div></div></header>
<main class="wrap daftar" id="daftar"><h2>Daftar isi</h2>
${DAFTAR.map(([n, j, d, u]) => { const b = SEMUA.find((x) => x.no === n); const no = `<span class="n"${n === "L" ? ' aria-hidden="true"' : ""}>${n === "L" ? "" : n}</span>`;
  return b ? `<section class="bab siap">${no}<div><h3><a href="${b.berkas}">${j}</a></h3><p>${d}</p></div><span class="st">${u}</span><ul class="topiknya">${b.topik.map((x) => `<li><a href="${b.berkas}#${x.id}"><span>${x.no}</span>${x.judul}</a></li>`).join("")}</ul></section>`
    : `<section class="bab">${no}<div><h3>${j}</h3><p>${d}</p></div><span class="st">${u}<br>Segera hadir</span></section>`; }).join("\n")}
</main><footer class="wrap kaki">${DATA}<br>Disusun dari versi aplikasi Desember 2026.</footer>${naskah}</body></html>`);

const isiBab = (b) => `<header class="buka"><p class="bno">${b.no === "L" ? "" : b.sebut}</p><h1>${b.judul}</h1><p class="lead">${b.lead}</p></header>
${b.topik.map((x) => x.html).join("\n")}
${b.ringkas ? `<section class="ringkas"><h2>Ringkasan bab</h2><div>${b.ringkas.map(([j, a]) => `<div><h3>${j}</h3><ul>${a.map((x) => `<li>${x}</li>`).join("")}</ul></div>`).join("")}</div></section>` : ""}`;
SEMUA.forEach((b, i) => {
  const s = SEMUA[i - 1], l = SEMUA[i + 1], nama = b.no === "L" ? "Lampiran" : `${b.sebut}: ${b.judul}`;
  const h = arah(isiBab(b), (id) => (RUMAH[id] === b ? "" : RUMAH[id].berkas) + "#" + id).replace("<!--UNDUH-->", unduh).replace("</header>", `<p class="data">${DATA}</p></header>`);
  writeFileSync(join(S, b.berkas), `${kepala(`${nama} | Buku Panduan Dentiva`, b.lead)}<body><a class="lewati" href="#isi">Langsung ke isi</a>
<header class="atas"><div class="wrap">${merek()}${cari("c2")}<button class="menu" type="button" aria-expanded="false" aria-controls="sisi">Topik</button></div></header>
<div class="rangka"><nav class="sisi" id="sisi" aria-label="Topik ${b.sebut}"><p>${nama}</p>${b.topik.map((x) => `<a href="#${x.id}"><span>${x.no}</span>${x.judul}</a>`).join("")}<a href="index.html#daftar">Semua bab</a></nav>
<main class="isi" id="isi">${h}<nav class="pindah" aria-label="Pindah bab">${s ? `<a href="${s.berkas}"><small>Sebelumnya</small>${s.judul}</a>` : `<a href="index.html#daftar"><small>Kembali</small>Daftar isi</a>`}${l ? `<a href="${l.berkas}"><small>Berikutnya</small>${l.judul}</a>` : `<a href="index.html#daftar"><small>Kembali</small>Daftar isi</a>`}</nav></main></div>
<dialog class="zum" aria-label="Gambar diperbesar"><button type="button">Tutup</button><div class="z-isi"><img src="data:image/gif;base64,R0lGODlhAQABAAAAACH5BAEKAAEALAAAAAABAAEAAAICTAEAOw==" alt=""></div></dialog>${naskah}</body></html>`);
});

const cetakCss = `<style>${baca("cetak.css")}</style>`;
/** Naskah cetak; hal = nomor halaman tiap topik (diisi cetak.mjs pada putaran kedua). */
export function naskahCetak(hal = {}) {
  const daftar = DAFTAR.map(([n, j]) => { const b = SEMUA.find((x) => x.no === n); return `<div class="b${b ? " siap" : ""}"><b>${n === "L" ? "" : n}</b><span>${j}</span><em>${b ? hal["bab-" + n] || "" : "Segera hadir"}</em></div>` + (b ? b.topik.map((x) => `<a href="#${x.id}"><span>${x.no}</span>${x.judul}<i></i>${hal[x.id] || ""}</a>`).join("") : ""); }).join("");
  const isi = SEMUA.map((b) => `<div class="babc" id="bab-${b.no}">${arah(isiBab(b), (id) => "#" + id)}</div>`).join("\n");
  return `${kepala("Buku Panduan Dentiva", LEAD, cetakCss)}<body><section class="p-sampul">${merek("#")}<h1>Buku Panduan Dentiva</h1><p class="lead">${LEAD}</p><img class="maskot" src="aset/eira-wave.webp" alt="Eira, asisten Dentiva"><p class="versi">Desember 2026</p></section>
<section class="p-daftar"><h2>Daftar isi</h2>${daftar}<p class="catat">${DATA} Tampilan di klinik Anda bisa sedikit berbeda setelah aplikasi diperbarui.${SEMUA.map((b) => `<a class="titik" href="#bab-${b.no}"></a>`).join("")}</p></section><main class="isi">${isi.replaceAll(' loading="lazy"', "").replace(/src="aset\/layar\/([\w-]+)\.webp"/g, 'src="../_mentah/jpg/$1.jpg"')}</main></body></html>`;
}
export const naskahKartu = (k) => `${kepala(`Kartu ringkas ${k.peran}, Dentiva`, LEAD, cetakCss)}<body><main class="isi">${kartu(k)}</main></body></html>`;
export { S, PDF, KARTU, PDFK, SEMUA };
console.log("situs dirakit:", SEMUA.length, "bab,", SEMUA.reduce((a, b) => a + b.topik.length, 0), "topik");
