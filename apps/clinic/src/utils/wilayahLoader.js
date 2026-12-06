import { PROVINSI } from './wilayahIndonesia';

/**
 * Daftar negara ISO 3166-1 alpha-2 yang umum dipakai di klinik Indonesia.
 * Default pada form pasien adalah 'ID' (Indonesia).
 */
export const NEGARA_OPTIONS = [
  { kode: 'ID', nama: 'Indonesia' },
  { kode: 'MY', nama: 'Malaysia' },
  { kode: 'SG', nama: 'Singapura' },
  { kode: 'BN', nama: 'Brunei Darussalam' },
  { kode: 'TL', nama: 'Timor-Leste' },
  { kode: 'AU', nama: 'Australia' },
  { kode: 'JP', nama: 'Jepang' },
  { kode: 'KR', nama: 'Korea Selatan' },
  { kode: 'CN', nama: 'Tiongkok' },
  { kode: 'IN', nama: 'India' },
  { kode: 'SA', nama: 'Arab Saudi' },
  { kode: 'US', nama: 'Amerika Serikat' },
  { kode: 'GB', nama: 'Inggris' },
  { kode: 'NL', nama: 'Belanda' },
  { kode: 'DE', nama: 'Jerman' },
  { kode: 'FR', nama: 'Prancis' },
  { kode: 'TH', nama: 'Thailand' },
  { kode: 'PH', nama: 'Filipina' },
  { kode: 'VN', nama: 'Vietnam' },
];

const BASE_PATH = '/data/wilayah';

let provincesCache = null;
const provinceDetailCache = new Map();

export function clearWilayahCache() {
  provincesCache = null;
  provinceDetailCache.clear();
}

function normalizeName(str) {
  return String(str || '')
    .trim()
    .toLowerCase()
    .replace(/\s+/g, ' ');
}

function fallbackProvinces() {
  return PROVINSI.map((nama, idx) => ({
    k: String(idx + 1).padStart(2, '0'),
    n: nama,
  }));
}

/**
 * Memuat daftar provinsi dari /data/wilayah/provinces.json (dengan cache memori).
 * Jika gagal (offline / lingkungan test tanpa fetch static), fallback ke daftar statis.
 */
export async function loadProvinces() {
  if (provincesCache) return provincesCache;
  if (typeof fetch !== 'function') {
    provincesCache = fallbackProvinces();
    return provincesCache;
  }
  try {
    const res = await fetch(`${BASE_PATH}/provinces.json`);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    if (Array.isArray(data) && data.length > 0) {
      provincesCache = data;
      return provincesCache;
    }
  } catch {
    // Fallback aman untuk lingkungan offline / unit test
  }
  return fallbackProvinces();
}

/**
 * Memuat pohon wilayah lengkap satu provinsi (/data/wilayah/<kode>.json) secara lazy.
 * Mengembalikan { k, n, kab: [{ k, n, kec: [{ k, n, des: [{ k, n }] }] }] } atau null.
 */
export async function loadProvinceDetail(kodeProvinsi) {
  const code = String(kodeProvinsi || '').trim();
  if (!/^\d{2}$/.test(code)) return null;
  if (provinceDetailCache.has(code)) return provinceDetailCache.get(code);
  if (typeof fetch !== 'function') return null;
  try {
    const res = await fetch(`${BASE_PATH}/${code}.json`);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    if (data && Array.isArray(data.kab)) {
      provinceDetailCache.set(code, data);
      return data;
    }
  } catch {
    // Kembalikan null agar UI tetap bisa menampilkan nama lama / input manual
  }
  return null;
}

export function findProvinsiByCodeOrName(provinces, code, nama) {
  if (!Array.isArray(provinces)) return null;
  if (code) {
    const byCode = provinces.find((p) => p.k === String(code).trim());
    if (byCode) return byCode;
  }
  if (nama) {
    const target = normalizeName(nama);
    return (
      provinces.find((p) => normalizeName(p.n) === target) ||
      provinces.find((p) => normalizeName(p.n).includes(target) || target.includes(normalizeName(p.n))) ||
      null
    );
  }
  return null;
}

export function findItemByCodeOrName(list, code, nama) {
  if (!Array.isArray(list)) return null;
  if (code) {
    const byCode = list.find((item) => item.k === String(code).trim());
    if (byCode) return byCode;
  }
  if (nama) {
    const target = normalizeName(nama);
    return list.find((item) => normalizeName(item.n) === target) || null;
  }
  return null;
}

/**
 * Validasi field identitas tambahan KMK 1423/2022 (K-1).
 * Semua field bersifat opsional: kosong/null/undefined dianggap sah.
 * - rt: 1–3 digit angka
 * - rw: 1–3 digit angka
 * - kode_pos: 5 digit angka
 * - negara: 2 huruf kapital ISO 3166 alpha-2
 */
export function validasiIdentitasKmk({ rt, rw, kode_pos, negara } = {}) {
  const errors = {};

  const rtStr = rt !== undefined && rt !== null ? String(rt).trim() : '';
  if (rtStr && !/^\d{1,3}$/.test(rtStr)) {
    errors.rt = 'RT harus berupa 1–3 digit angka';
  }

  const rwStr = rw !== undefined && rw !== null ? String(rw).trim() : '';
  if (rwStr && !/^\d{1,3}$/.test(rwStr)) {
    errors.rw = 'RW harus berupa 1–3 digit angka';
  }

  const kodePosStr = kode_pos !== undefined && kode_pos !== null ? String(kode_pos).trim() : '';
  if (kodePosStr && !/^\d{5}$/.test(kodePosStr)) {
    errors.kode_pos = 'Kode pos harus berupa 5 digit angka';
  }

  const negaraStr = negara !== undefined && negara !== null ? String(negara).trim() : '';
  if (negaraStr && !/^[A-Z]{2}$/.test(negaraStr)) {
    errors.negara = 'Kode negara harus 2 huruf kapital (contoh: ID)';
  }

  return {
    valid: Object.keys(errors).length === 0,
    errors,
  };
}

export function getNamaNegara(kode) {
  if (!kode) return '-';
  const found = NEGARA_OPTIONS.find((n) => n.kode === kode);
  return found ? `${found.nama} (${found.kode})` : kode;
}
