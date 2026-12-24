import { readFileSync } from "node:fs";
const G = JSON.parse(readFileSync(new URL("./gambar.json", import.meta.url), "utf8"));
const H = "ABCDEFGH";
export const rp = (n) => "Rp\u00a0" + n.toLocaleString("id-ID");
/** Tombol / nama di layar */
export const t = (x) => `<b class="tb">${x}</b>`;
export const langkah = (a, mulai = 1) => `<ol class="langkah"${mulai > 1 ? ` start="${mulai}" style="counter-reset:l ${mulai - 1}"` : ""}>${a.map((x) => `<li><div>${x}</div></li>`).join("")}</ol>`;
/** ket = keterangan A, B, C … sesuai penanda pada gambar; letak = [[x%, y%]] bila penanda dipasang manual */
export function gambar(nama, alt, judul, ket = [], { letak, sempit } = {}) {
  const g = G[nama];
  if (!g) throw new Error("gambar tidak ada: " + nama);
  const p = letak || g.p;
  if (ket.length > p.length) throw new Error(`${nama}: ${ket.length} keterangan, ${p.length} penanda`);
  const tanda = ket.map((_, i) => `<span class="tanda" style="left:${p[i][0]}%;top:${p[i][1]}%" aria-hidden="true">${H[i]}</span>`).join("");
  return `<figure class="layar${sempit ? " sempit" : ""}${g.h / g.w > 1.25 ? " tinggi" : ""}"><div class="bingkai"><a href="aset/layar/${nama}.webp" class="besar" aria-label="Perbesar gambar: ${judul}"><img src="aset/layar/${nama}.webp" width="${g.w}" height="${g.h}" loading="lazy" alt="${alt}"></a>${tanda}</div><figcaption><strong>${judul}</strong>${ket.length ? `<ul class="ket">${ket.map((k, i) => `<li><span class="huruf">${H[i]}</span><span>${k}</span></li>`).join("")}</ul>` : ""}</figcaption></figure>`;
}
export const hasil = (x) => `<div class="kotak benar"><h4><svg viewBox="0 0 20 20" aria-hidden="true"><path d="M4 10.5l4 4 8-9"/></svg>Hasil yang benar</h4><p>${x}</p></div>`;
export const salah = (a) => `<div class="kotak salah"><h4><svg viewBox="0 0 20 20" aria-hidden="true"><path d="M10 4v7M10 14.6v.4"/></svg>Kesalahan yang sering terjadi</h4><dl>${a.map(([k, p]) => `<div><dt>${k}</dt><dd>${p}</dd></div>`).join("")}</dl></div>`;
export const eira = (x) => `<aside class="eira"><img src="aset/eira-wave.webp" alt="" width="52" height="63"><p>${x}</p></aside>`;
export const topik = (id, no, judul, guna, isi) => ({ id, no, judul, guna, html: `<section class="topik" id="${id}"><h2><span class="no">${no}</span> ${judul}</h2><p class="guna">${guna}</p>${isi.join("\n")}</section>` });
/** Bagan bergerak. langkah = [[judul, uraian]]; panggung = HTML yang memakai data-dari / data-kini */
export const bagan = ({ id, judul, inti, alt, panggung, langkah: l, tumpuk }) => `<figure class="bagan${tumpuk ? " tumpuk" : ""}" id="${id}" data-jumlah="${l.length}" aria-labelledby="${id}-j">
<div class="b-kepala"><h3 id="${id}-j">${judul}</h3><p>${inti}</p></div>
<div class="b-isi"><div class="panggung" role="img" aria-label="${alt}">${panggung}</div>
<ol class="b-langkah">${l.map(([j, u], i) => `<li><button type="button" data-n="${i + 1}"><strong>${j}</strong><span>${u}</span></button></li>`).join("")}</ol></div>
<div class="b-kendali" hidden><button type="button" data-k="mundur">Sebelumnya</button><button type="button" data-k="putar" class="utama">Putar</button><button type="button" data-k="maju">Berikutnya</button><button type="button" data-k="ulang">Ulangi</button><span class="b-posisi" aria-live="polite"></span></div>
</figure>`;

/** Tabel ringkas: di ponsel tiap baris menjadi kartu. */
export const tabel = (kepala, baris, lebar = "") => `<table class="tabel"${lebar ? ` style="--k1:${lebar}"` : ""}><thead><tr>${kepala.map((k) => `<th scope="col">${k}</th>`).join("")}</tr></thead><tbody>${baris.map((b) => `<tr>${b.map((x, i) => (i ? `<td data-k="${kepala[i]}">${x}</td>` : `<th scope="row">${x}</th>`)).join("")}</tr>`).join("")}</tbody></table>`;
export const h3 = (x) => `<h3>${x}</h3>`;
export const par = (x) => `<p>${x}</p>`;
/** Tautan ke topik lain; [bab, id topik, tulisan]. rakit.mjs mengubahnya sesuai situs atau cetak. */
export const lihat = (id, x) => `<a href="#@${id}">${x}</a>`;
export const periksa = (judul, a) => `<section class="periksa"><h3>${judul}</h3><ul>${a.map((x) => `<li>${x}</li>`).join("")}</ul></section>`;
