// Galat aman untuk respons fungsi edge (OWASP A10 / ASVS V16): detail teknis (pesan database, stack, nama tabel)
// hanya ditulis ke log server; pengguna menerima pesan umum + kode rujukan agar operator bisa mencocokkan log.

/** Kode rujukan pendek, mis. "G-7K3Q9X2A". */
export function kodeRujukan(): string {
  const huruf = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  const acak = crypto.getRandomValues(new Uint8Array(8));
  return "G-" + Array.from(acak, (b) => huruf[b % huruf.length]).join("");
}

/**
 * Catat galat lengkap ke log server dan kembalikan isi respons yang aman ditampilkan.
 * @param konteks nama fungsi/langkah untuk log, mis. "admin-create-user"
 * @param galat apa pun yang tertangkap
 * @param pesan pesan umum untuk pengguna
 */
export function galatAman(konteks: string, galat: unknown, pesan = "Terjadi kesalahan di server. Silakan coba lagi."): { error: string; kode: string } {
  const kode = kodeRujukan();
  console.error(`[${konteks}] ${kode}`, galat);
  return { error: `${pesan} (kode ${kode})`, kode };
}

const NIK = /\d{16}/g;

/**
 * Pesan galat SATUSEHAT yang aman untuk klien (K1 · LOW-2): isi respons FHIR mentah dan pesan database
 * dibuang, NIK disamarkan; pesan validasi milik Dentiva (mis. "Validasi Gagal: …", "Kelengkapan profil …")
 * tetap utuh agar pengguna tahu apa yang harus diperbaiki.
 */
export function pesanSatusehatAman(pesan: unknown, umum = "Sinkronisasi SATUSEHAT gagal."): string {
  let m = String(pesan ?? "").trim();
  if (!m || /^(Failed to (query|find|fetch|retrieve)|Outbox creation failed)/i.test(m)) return umum;
  m = m.replace(/(HTTP \d{3})\s*-[\s\S]*$/, "$1"); // "…: HTTP 400 - {OperationOutcome…}" → "…: HTTP 400"
  const json = m.search(/[{[]/);
  if (json >= 0) m = m.slice(0, json).replace(/[\s:–-]+$/, "");
  return (m.replace(NIK, "[NIK]").slice(0, 300)) || umum;
}

/** Seperti galatAman, untuk fungsi SATUSEHAT: log server tanpa NIK, klien menerima pesan aman + kode rujukan. */
export function galatSatusehat(konteks: string, galat: unknown, umum = "Sinkronisasi SATUSEHAT gagal."): { error: string; kode: string } {
  const kode = kodeRujukan();
  const mentah = galat instanceof Error ? galat.message : String(galat);
  console.error(`[${konteks}] ${kode}`, mentah.replace(NIK, "[NIK]"));
  return { error: `${pesanSatusehatAman(mentah, umum)} (kode ${kode})`, kode };
}
