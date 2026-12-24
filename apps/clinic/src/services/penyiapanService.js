import { supabase } from './supabase';
import { terjemahkanGalat } from '../utils/galatDatabase';

/**
 * Lapisan simpan penyiapan klinik baru. Kontrak lengkap: docs/penyiapan-klinik.md.
 *
 * Satu bagian = satu panggilan RPC yang disimpan utuh (gagal → batal seluruhnya). Server hanya mengisi yang kosong,
 * tidak pernah menimpa data klinik, dan aman bila dipanggil dua kali (kunci sama → balasan sama).
 * Nilai null berarti "belum diisi" dan tidak boleh disimpan sebagai 0.
 */
export const RPC_BAGIAN = {
  profil: 'penyiapan_klinik_profil',
  layanan: 'penyiapan_klinik_layanan',
  keuangan: 'penyiapan_klinik_keuangan',
  stok: 'penyiapan_klinik_stok',
};

const STATUS_SAH = ['belum', 'berjalan', 'dilewati', 'selesai'];

/** Fungsi server belum dipasang di klinik ini (mis. aplikasi lebih baru daripada server). */
const belumTersedia = (e) => e?.code === 'PGRST202' || e?.code === '42883' || e?.status === 404;

const pesan = (e) => {
  if (belumTersedia(e)) return 'Penyiapan otomatis belum tersedia. Isi klinik lewat menu seperti biasa dulu.';
  if (/failed to fetch|networkerror|load failed/i.test(e?.message || '')) return 'Koneksi internet terputus. Isian Anda masih ada di sini. Periksa internet, lalu tekan Coba lagi.';
  return terjemahkanGalat(e?.message) || 'Belum tersimpan. Isian Anda masih ada di sini. Tekan Coba lagi.';
};

const panggil = async (nama, argumen) => {
  try {
    const { data, error } = await supabase.rpc(nama, argumen);
    if (error) throw error;
    return { success: true, data: data || {} };
  } catch (e) {
    return { success: false, error: pesan(e), tersedia: !belumTersedia(e) };
  }
};

const kunciBaru = () => (globalThis.crypto?.randomUUID ? globalThis.crypto.randomUUID()
  : 'xxxxxxxx-xxxx-4xxx-8xxx-xxxxxxxxxxxx'.replace(/x/g, () => Math.floor(Math.random() * 16).toString(16)));

/** Isi yang sama memakai kunci yang sama, jadi tekan dua kali atau coba lagi sesudah putus tidak menggandakan data. */
const kunciTerakhir = new Map();
export function kunciUntuk(bagian, isi) {
  const sidik = JSON.stringify(isi);
  const lama = kunciTerakhir.get(bagian);
  if (lama?.sidik === sidik) return lama.kunci;
  const kunci = kunciBaru();
  kunciTerakhir.set(bagian, { sidik, kunci });
  return kunci;
}

/** Rapikan balasan status supaya layar tidak pernah menerima bentuk yang tidak dikenal. */
export function rapikanStatus(data) {
  const d = data && typeof data === 'object' ? data : {};
  return {
    boleh: d.boleh === true,
    kosong: d.kosong === true,
    status: STATUS_SAH.includes(d.status) ? d.status : 'belum',
    layar: typeof d.layar === 'string' ? d.layar : null,
    bagian: d.bagian && typeof d.bagian === 'object' ? d.bagian : {},
    draf: d.draf && typeof d.draf === 'object' ? d.draf : {},
    ada: { alamat: '', telepon: '', nama: '', tindakan: [], biaya: [], bahan: [], dokter: 0, ...(d.ada || {}) },
  };
}

export const penyiapanService = {
  /** Status penyiapan klinik ini + apa yang sudah ada di klinik (supaya tidak ditimpa). */
  async ambilStatus() {
    const r = await panggil('penyiapan_klinik_status');
    return r.success ? { ...r, data: rapikanStatus(r.data) } : r;
  },

  /**
   * Catat posisi, status, dan isian sementara. Tidak mengubah data klinik.
   * @param {{status?:'berjalan'|'dilewati', layar?:string, bagian?:object, draf?:object}} kemajuan
   */
  simpanKemajuan({ status = 'berjalan', layar = null, bagian = {}, draf = null } = {}) {
    return panggil('penyiapan_klinik_kemajuan', { p_status: status, p_layar: layar, p_bagian: bagian, p_draf: draf });
  },

  /** Simpan satu bagian utuh. `isi` dari isiBagian() di utils/penyiapanKlinik.js. */
  simpanBagian(bagian, isi) {
    const nama = RPC_BAGIAN[bagian];
    if (!nama) return Promise.resolve({ success: false, error: 'Bagian tidak dikenal.' });
    return panggil(nama, { p_isi: isi, p_kunci: kunciUntuk(bagian, isi) });
  },

  /** Aturan gaji bawaan klinik per peran, atau null (belum diatur, atau server belum mendukung). */
  async gajiBawaan() {
    const r = await panggil('penyiapan_klinik_gaji_bawaan');
    return r.success && r.data && typeof r.data === 'object' ? r.data : null;
  },

  /** Langkah terakhir: Dentiva mengisi setelan bawaan yang tidak ditanyakan, lalu menandai penyiapan selesai. */
  selesaikan() {
    return panggil('penyiapan_klinik_selesai');
  },
};
