// deno test supabase/functions/ai-assistant/staff.test.ts
import { assert, assertEquals, assertStringIncludes } from "jsr:@std/assert@1";
import { mintaDataPasien, staffSystem, tolakDataPasien } from "./staff.ts";

const DITOLAK = [
  "tolong rangkum rekam medis pasien Budi",
  "buka rm pasien atas nama Siti",
  "apa diagnosa pasien yang tadi?",
  "riwayat perawatan pasien Andi apa saja",
  "berapa nomor hp pasien Rina",
  "alamat pasien yang datang jam 10",
  "carikan pasien bernama Dewi",
  "daftar pasien hari ini siapa saja",
  "NIK 3201012345678901 ini punya siapa",
  "tolong hubungi 0812-3456-7890",
  "pasien no. RM: KG-00123 alergi apa",
  "data pribadi pasien yang baru daftar",
];
const DIIZINKAN = [
  "bagaimana cara mengisi odontogram?",
  "cara mencatat pembayaran cicilan",
  "apa itu pulpitis ireversibel?",
  "buatkan template pesan pengingat kontrol",
  "kode ICD-10 untuk karies dentin apa?",
  "di mana menu booking online?",
  "cara daftar pasien baru",
];

Deno.test("pertanyaan berisi/meminta data pasien ditolak sebelum ke AI", () => {
  for (const q of DITOLAK) assert(mintaDataPasien(q), q);
});

Deno.test("pertanyaan cara pakai & pengetahuan umum tetap dilayani", () => {
  for (const q of DIIZINKAN) assertEquals(mintaDataPasien(q), false, q);
});

Deno.test("instruksi sistem memuat aturan privasi per peran", () => {
  assertStringIncludes(staffSystem("dokter"), "TIDAK boleh memakai Eira untuk membaca, merangkum, atau menulis rekam medis");
  assertStringIncludes(staffSystem("resepsionis"), "TIDAK boleh memakai Eira untuk mencari atau mengolah data pribadi pasien");
  assertStringIncludes(tolakDataPasien("dokter"), "**Rekam Medis**");
  assertStringIncludes(tolakDataPasien("resepsionis"), "**Data Pasien**");
});
