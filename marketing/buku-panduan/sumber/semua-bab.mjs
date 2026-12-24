import { BAB1 } from "./bab-1.mjs";
import { BAB2 } from "./bab-2.mjs";
import { BAB3 } from "./bab-3.mjs";
import { BAB4 } from "./bab-4.mjs";
import { BAB5 } from "./bab-5.mjs";
import { BAB6 } from "./bab-6.mjs";
import { BAB7 } from "./bab-7.mjs";
import { BAB8 } from "./bab-8.mjs";
import { BAB9 } from "./bab-9.mjs";
import { BAB10 } from "./bab-10.mjs";
import { LAMPIRAN } from "./lampiran.mjs";
/** Semua bab yang sudah jadi, menurut urutan buku. */
export const SEMUA = [BAB1, BAB2, BAB3, BAB4, BAB5, BAB6, BAB7, BAB8, BAB9, BAB10, LAMPIRAN].map((b) => ({ ...b, sebut: b.no === "L" ? "Lampiran" : `Bab ${b.no}`, berkas: b.no === "L" ? "lampiran.html" : `bab-${b.no}.html` }));
