/**
 * Pemeriksaan alergi obat untuk E-Prescription (bug F31, 24 Des 2026).
 * Dulu hanya mencocokkan nama: pasien alergi "penisilin" yang diresepkan Amoxicillin tidak diberi peringatan.
 * Sekarang nama disamakan ejaannya (Inggris/Indonesia) lalu dibandingkan per GOLONGAN obat.
 *
 * Ini alat bantu, bukan pengganti penilaian dokter: obat di luar daftar tetap dicocokkan dengan namanya saja.
 */

/** Samakan ejaan Inggris/Indonesia: amoxicillin = amoksisilin, erythromycin = eritromisin. */
export function samakanEjaan(kata) {
  let t = String(kata || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  t = t
    .replace(/ch/g, 'k')
    .replace(/ph/g, 'f')
    .replace(/th/g, 't')
    .replace(/qu/g, 'ku')
    .replace(/x/g, 'ks')
    .replace(/c(?=[eiy])/g, 's')
    .replace(/c/g, 'k')
    .replace(/y/g, 'i')
    .replace(/([a-z])\1+/g, '$1');
  return t.length > 5 ? t.replace(/e$/, '') : t;
}

const pecahKata = (teks) => String(teks || '')
  .replace(/<[^>]*>/g, ' ')
  .split(/[^\p{L}\p{N}]+/u)
  .map(samakanEjaan)
  .filter((k) => k.length >= 3 && !/^\d/.test(k));

/**
 * `awalan`: kata yang DIAWALI teks ini termasuk golongan. `tepat`: harus sama persis
 * (mis. "sulfa" tidak boleh cocok dengan "sulfat"). Semua sudah dalam ejaan samakanEjaan().
 */
export const GOLONGAN_OBAT = [
  {
    id: 'penisilin', label: 'penisilin', antibiotik: true, silang: ['sefalosporin'],
    awalan: ['penisil', 'pinisil', 'amoksi', 'ampisil', 'kloksasil', 'dikloksasil', 'flukloksasil', 'sultamisil', 'piperasil', 'fenoksimetil', 'klavulan', 'koamoksi', 'augmentin'],
  },
  {
    id: 'sefalosporin', label: 'sefalosporin', antibiotik: true, silang: ['penisilin'],
    awalan: ['sefalosporin', 'sefadroksil', 'sefaleksin', 'sefaklor', 'sefazolin', 'sefiksim', 'sefuroksim', 'seftriakson', 'sefotaksim', 'sefditoren', 'sefpodoksim', 'sefoperazon', 'sefepim', 'sefdinir', 'seftazidim'],
  },
  {
    id: 'nsaid', label: 'anti nyeri NSAID/aspirin', pereda: true,
    awalan: ['nsaid', 'oains', 'aspirin', 'aspilet', 'asetosal', 'asetilsalisil', 'salisilat', 'mefenam', 'mefinal', 'ponstan', 'ibuprofen', 'ketoprofen', 'deksketoprofen', 'flurbiprofen', 'naproksen', 'diklofenak', 'kataflam', 'voltaren', 'ketorolak', 'piroksikam', 'meloksikam', 'selekoksib', 'etorikoksib', 'indometasin', 'nimesulid', 'metampiron', 'metamizol', 'antalgin'],
    tepat: ['ains'],
  },
  { id: 'parasetamol', label: 'parasetamol', pereda: true, awalan: ['parasetamol', 'asetaminofen', 'panadol', 'sanmol'], tepat: ['pct'] },
  { id: 'opioid', label: 'opioid', pereda: true, awalan: ['opioid', 'kodein', 'tramadol', 'morfin', 'fentanil', 'petidin'] },
  {
    id: 'sulfa', label: 'sulfa', antibiotik: true,
    awalan: ['sulfonamid', 'sulfametoksazol', 'sulfadiazin', 'sulfasalazin', 'sulfadoksin', 'kotrimoksazol', 'trimetoprim', 'baktrim'], tepat: ['sulfa'],
  },
  { id: 'makrolida', label: 'makrolida', antibiotik: true, awalan: ['makrolid', 'eritromisin', 'azitromisin', 'klaritromisin', 'roksitromisin', 'spiramisin'] },
  { id: 'linkosamid', label: 'linkosamid', antibiotik: true, awalan: ['linkosamid', 'klindamisin', 'linkomisin'] },
  { id: 'tetrasiklin', label: 'tetrasiklin', antibiotik: true, awalan: ['tetrasiklin', 'doksisiklin', 'minosiklin', 'oksitetrasiklin'] },
  { id: 'kuinolon', label: 'kuinolon', antibiotik: true, awalan: ['kuinolon', 'fluorokuinolon', 'siprofloksasin', 'levofloksasin', 'ofloksasin', 'moksifloksasin', 'norfloksasin'] },
  { id: 'nitroimidazol', label: 'metronidazol', antibiotik: true, awalan: ['nitroimidazol', 'metronidazol', 'tinidazol', 'ornidazol', 'flagil'] },
  {
    id: 'anestesi', label: 'anestesi lokal',
    awalan: ['lidokain', 'lignokain', 'ksilokain', 'artikain', 'mepivakain', 'bupivakain', 'levobupivakain', 'prilokain', 'ropivakain', 'benzokain', 'prokain', 'tetrakain', 'pehakain', 'anestesi', 'anestetik'], tepat: ['bius'],
  },
  { id: 'klorheksidin', label: 'klorheksidin', awalan: ['klorheksidin', 'minosep'] },
  { id: 'iodin', label: 'iodin/povidone iodine', awalan: ['iodin', 'iodium', 'povidon', 'betadin'] },
  {
    id: 'steroid', label: 'kortikosteroid',
    awalan: ['kortikosteroid', 'steroid', 'deksametason', 'prednison', 'prednisolon', 'metilprednisolon', 'hidrokortison', 'triamsinolon', 'betametason'],
  },
];

// Kata umum pada nama obat/catatan alergi yang tidak menunjuk obat tertentu.
const KATA_UMUM = new Set([
  'tablet', 'kaplet', 'kapsul', 'sirup', 'suspensi', 'salep', 'krim', 'gel', 'injeksi', 'ampul', 'obat', 'obatan', 'kumur',
  'tetes', 'oral', 'dental', 'gigi', 'mulut', 'anak', 'dewasa', 'forte', 'generik', 'asam', 'sodium', 'natrium', 'kalium', 'sulfa', 'sulfat',
  'alergi', 'alergik', 'riwaiat', 'pasien', 'tidak', 'ada', 'belum', 'pernah', 'diketahui', 'golongan', 'jenis', 'gatal', 'ruam', 'bengkak', 'sesak', 'dan', 'atau',
].map(samakanEjaan));

/** Beda paling banyak satu huruf (salah ketik), untuk kata panjang saja. */
function bedaSatuHuruf(a, b) {
  if (Math.abs(a.length - b.length) > 1) return false;
  let i = 0;
  while (i < a.length && i < b.length && a[i] === b[i]) i += 1;
  let x = a.length - 1;
  let y = b.length - 1;
  while (x >= i && y >= i && a[x] === b[y]) { x -= 1; y -= 1; }
  return x - i <= 0 && y - i <= 0;
}

const masukGolongan = (kata, g) =>
  (g.tepat || []).includes(kata) ||
  g.awalan.some((a) => kata.startsWith(a) || (a.length >= 8 && kata.length >= 8 && bedaSatuHuruf(kata, a)));

const golonganDari = (daftarKata) => GOLONGAN_OBAT.filter((g) => daftarKata.some((k) => masukGolongan(k, g)));

/**
 * Bandingkan catatan alergi pasien dengan nama obat.
 * @returns {null | { tingkat: 'tinggi' | 'waspada', pesan: string }}
 */
export function cekAlergiObat(catatanAlergi, namaObat) {
  const kataAlergi = pecahKata(catatanAlergi);
  const kataObat = pecahKata(namaObat);
  if (kataAlergi.length === 0 || kataObat.length === 0) return null;

  const golAlergi = golonganDari(kataAlergi);
  const golObat = golonganDari(kataObat);
  const nama = String(namaObat).trim();

  const sama = golObat.find((g) => golAlergi.includes(g));
  if (sama) {
    return { tingkat: 'tinggi', pesan: `Peringatan alergi: pasien tercatat alergi golongan ${sama.label}, dan ${nama} termasuk golongan itu.` };
  }

  // Nama obat di luar daftar golongan: cocokkan katanya.
  const kataKhas = (k) => k.length >= 4 && !KATA_UMUM.has(k);
  const cocokNama = kataObat.filter(kataKhas).some((o) =>
    kataAlergi.filter(kataKhas).some((a) => a === o || (Math.min(a.length, o.length) >= 5 && (a.includes(o) || o.includes(a)))));
  if (cocokNama) {
    return { tingkat: 'tinggi', pesan: `Peringatan alergi: catatan alergi pasien menyebut obat ini (${nama}).` };
  }

  // Catatan umum: "alergi antibiotik", "alergi obat nyeri".
  const teksAlergi = ` ${kataAlergi.join(' ')} `;
  if (/ antibioti[a-z]* /.test(teksAlergi) && golObat.some((g) => g.antibiotik)) {
    return { tingkat: 'waspada', pesan: `Peringatan alergi: pasien tercatat alergi antibiotik, dan ${nama} adalah antibiotik. Pastikan jenisnya ke pasien.` };
  }
  if (/ (?:anti|pereda|penghilang|obat) ?(?:rasa )?(?:nieri|sakit) | antinieri | analgesi[a-z]* | analgetik /.test(teksAlergi) && golObat.some((g) => g.pereda)) {
    return { tingkat: 'waspada', pesan: `Peringatan alergi: pasien tercatat alergi obat nyeri, dan ${nama} adalah obat nyeri. Pastikan jenisnya ke pasien.` };
  }

  for (const g of golObat) {
    const silang = golAlergi.find((a) => (a.silang || []).includes(g.id));
    if (silang) {
      return { tingkat: 'waspada', pesan: `Hati-hati: pasien alergi ${silang.label}. ${nama} (${g.label}) dapat menimbulkan reaksi silang.` };
    }
  }
  return null;
}
