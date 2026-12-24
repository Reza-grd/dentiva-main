/** Menyalin situs/ ke repo situs dentiva.id sebagai /panduan dengan alamat penuh (cleanUrls, tanpa garis miring akhir).
    node skrip/terbit.mjs <folder repo situs> */
import { cpSync, existsSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
const S = join(dirname(fileURLToPath(import.meta.url)), "..", "situs"), repo = process.argv[2];
if (!repo || !existsSync(join(repo, "sitemap.xml"))) throw new Error("Beri folder repo situs dentiva.id");
const T = join(resolve(repo), "panduan"), D = "/panduan";
rmSync(T, { recursive: true, force: true });
cpSync(S, T, { recursive: true });
const alamat = (u) => { // relatif -> penuh
  if (/^(#|\/|[a-z]+:)/i.test(u)) return u;
  const [f, id] = u.split("#"), p = f === "index.html" ? D : `${D}/${f.replace(/\.html$/, "")}`;
  return p + (id ? "#" + id : "");
};
for (const f of readdirSync(T).filter((x) => x.endsWith(".html"))) {
  let h = readFileSync(join(T, f), "utf8").replace(/\b(href|src)="([^"]*)"/g, (_, a, u) => `${a}="${alamat(u)}"`);
  const url = "https://dentiva.id" + alamat(f), judul = h.match(/<title>([^<]*)/)[1], ket = h.match(/name="description" content="([^"]*)/)[1];
  h = h.replace("</head>", `<link rel="canonical" href="${url}"><meta property="og:type" content="article"><meta property="og:url" content="${url}"><meta property="og:title" content="${judul}"><meta property="og:description" content="${ket}"><meta property="og:image" content="https://dentiva.id/og-image.png"></head>`);
  writeFileSync(join(T, f), h);
}
const I = join(T, "aset", "indeks.js");
writeFileSync(I, readFileSync(I, "utf8").replace(/"u":"([^"]*)"/g, (_, u) => `"u":"${alamat(u)}"`));
console.log("disalin ke", T);
