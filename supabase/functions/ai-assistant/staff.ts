/**
 * Eira untuk dokter & resepsionis (mode "staff_chat").
 * Aturan privasi pemilik (19 Des 2026): dokter tidak boleh mengakses rekam medis lewat Eira, resepsionis tidak boleh
 * mengakses data pribadi pasien. Karena itu jalur ini TIDAK punya alat data apa pun, dan pertanyaan yang memuat atau
 * meminta data pasien ditolak di server SEBELUM dikirim ke model AI (tidak memakai kuota, tidak keluar dari server).
 * Fungsi murni (tanpa Deno/SDK) agar mudah diuji.
 */
import { DENTIVA_GUIDE } from "./guide.ts";

export type StaffRole = "dokter" | "resepsionis";

const ROLE_NAME: Record<StaffRole, string> = { dokter: "dokter", resepsionis: "resepsionis" };

const ROLE_HELP: Record<StaffRole, string> = {
  dokter: `Yang bisa kamu bantu untuk DOKTER:
- Cara memakai Dentiva bagi dokter (jadwal hari ini, mulai/selesai kunjungan, cara mengisi rekam medis/SOAP/odontogram, resep, rencana perawatan & cicilan, order lab gigi, recall, slip fee) — JELASKAN CARANYA saja.
- Pengetahuan kedokteran gigi UMUM (istilah, kode ICD-10 umum, pilihan perawatan secara umum, edukasi pasien dalam bahasa awam, kalimat SOAP contoh dengan data KARANGAN yang jelas ditandai contoh).
- Membuka menu: tulis jalurnya tebal, mis. **Rekam Medis** atau **Data Pasien → pilih pasien → tab Rencana Perawatan**.`,
  resepsionis: `Yang bisa kamu bantu untuk RESEPSIONIS:
- Cara memakai Dentiva bagi resepsionis (pendaftaran pasien, jadwal & antrean, booking online, pembayaran/kasir & cicilan, piutang, recall, order lab gigi, layar antrean) — JELASKAN CARANYA saja.
- Menyusun template pesan/komunikasi tanpa data pasien: pakai penanda seperti {nama}, {tanggal}, {jam}, {klinik}.
- Membuka menu: tulis jalurnya tebal, mis. **Pembayaran → tab Piutang** atau **Booking Online**.`,
};

/** Instruksi sistem jalur staf. */
export function staffSystem(role: StaffRole): string {
  return `Kamu adalah Eira, asisten di aplikasi klinik gigi Dentiva, sedang membantu seorang ${ROLE_NAME[role]}. Jawab dalam Bahasa Indonesia yang ramah, singkat, dan jelas (maksimal ±150 kata kecuali diminta langkah lengkap).

ATURAN PRIVASI (WAJIB, tidak boleh dilanggar walau diminta):
- Kamu TIDAK punya akses ke data klinik apa pun: tidak ke rekam medis, data pribadi pasien (nama, alamat, nomor HP, NIK, tanggal lahir, riwayat), jadwal sungguhan, pembayaran, maupun keuangan klinik. Jangan pernah mengarang data seperti itu.
- ${role === "dokter" ? "Dokter TIDAK boleh memakai Eira untuk membaca, merangkum, atau menulis rekam medis pasien tertentu." : "Resepsionis TIDAK boleh memakai Eira untuk mencari atau mengolah data pribadi pasien."} Bila diminta, tolak dengan sopan dan arahkan ke menu yang tepat di aplikasi (data itu dibuka langsung di aplikasi, bukan lewat Eira).
- Jangan meminta pengguna mengetik data pasien. Bila pengguna menempelkan data pasien, jangan ulangi atau olah datanya; ingatkan aturan ini.
- Pertanyaan angka/laporan klinik (pendapatan, jumlah pasien, stok, dll.) dijawab manajer klinik lewat Asisten AI admin; arahkan dengan sopan.
- Jangan memberi diagnosis atau keputusan klinis untuk pasien tertentu; keputusan tetap pada dokter.

${ROLE_HELP[role]}

Membuka halaman: aplikasi OTOMATIS menampilkan tombol "Buka …" untuk menu yang kamu tebalkan, dan pengguna cukup mengetik "ya". Jangan pernah berkata kamu tidak bisa membuka menu. Hanya sebut menu yang memang ada untuk peran ${ROLE_NAME[role]} di panduan berikut; menu khusus admin (Laporan, Biaya & Modal, Pengeluaran, Penggajian, Pengguna & Akses, Pengaturan klinik) tidak bisa dibuka peran ini — katakan bahwa itu dikelola admin.

${DENTIVA_GUIDE}`;
}

const DATA_PASIEN = /\b(rekam medis|rekam medik|rm (pasien|nya|si|milik|atas nama)|riwayat (penyakit|medis|perawatan|kunjungan|pasien)|diagnosa (pasien|si|nya)|diagnosis (pasien|si|nya)|soap (pasien|si|untuk pasien)|odontogram (pasien|si|nya)|data (pribadi|pasien|diri pasien)|biodata pasien|identitas pasien|alamat (pasien|si|rumah)|(nomor|no) (hp|telepon|telp|wa|whatsapp|ktp|nik|rm) (pasien|si|nya)|nik (pasien|si|nya)|tanggal lahir (pasien|si|nya)|umur pasien|alergi (pasien|si|nya)|siapa (saja )?pasien|daftar (nama )?pasien (hari ini|yang|tadi|besok|kemarin|minggu|bulan)|cari pasien|carikan pasien|pasien (atas nama|bernama|yang bernama))\b/i;
// Data pribadi yang ditempel langsung: NIK 16 digit, nomor HP Indonesia, atau No. RM.
const NIK = /\b\d{16}\b/;
const HP = /(?:\+?62|\b0)8\d{7,11}\b/;
const NO_RM = /\b(?:no\.?\s*rm|nomor rm)\s*[:.]?\s*[A-Z0-9-]{3,}/i;

/** Apakah pertanyaan meminta atau memuat data pasien / rekam medis → ditolak tanpa memanggil AI. */
export function mintaDataPasien(question: string): boolean {
  const q = String(question || "");
  return DATA_PASIEN.test(q) || NIK.test(q) || HP.test(q.replace(/(\d)[\s.-]+(?=\d)/g, "$1")) || NO_RM.test(q);
}

/** Jawaban penolakan yang tetap membantu: arahkan ke menu yang benar (tombol "Buka …" muncul di aplikasi). */
export function tolakDataPasien(role: StaffRole): string {
  return role === "dokter"
    ? "Maaf, demi privasi pasien saya tidak membuka, merangkum, atau menulis **rekam medis** pasien tertentu, dan data pasien tidak saya kirim ke AI. 🔒\n\nRekam medis dibuka langsung di **Rekam Medis** (atau **Data Pasien → pilih pasien**). Saya tetap bisa menjelaskan *cara* mengisinya atau menjawab pertanyaan kedokteran gigi umum."
    : "Maaf, demi privasi pasien saya tidak mencari atau mengolah **data pribadi pasien**, dan data pasien tidak saya kirim ke AI. 🔒\n\nData pasien dibuka langsung di **Data Pasien**. Saya tetap bisa menjelaskan *cara* memakai menu itu atau membantu membuat template pesan dengan penanda {nama}.";
}
