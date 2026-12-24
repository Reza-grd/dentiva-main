/** PostgREST mini di memori: cukup untuk pola pemanggilan supabase-js yang dipakai aplikasi klinik. */
import { randomUUID } from 'node:crypto';

const RELASI = {
  // tabel anak → { nama sematan: [tabel induk, kolom kunci] }
  doctor_schedules: { dokter: ['users', 'dokter_id'], users: ['users', 'dokter_id'] },
  stok_movements: { master_bahan: ['master_bahan', 'material_id'] },
  stok_opname: { master_bahan: ['master_bahan', 'material_id'], users: ['users', 'dilakukan_oleh'] },
  material_purchases: { master_bahan: ['master_bahan', 'material_id'], users: ['users', 'recorded_by'] },
  material_batches: { master_bahan: ['master_bahan', 'material_id'] },
  treatment_materials: { master_bahan: ['master_bahan', 'material_id'], treatments: ['treatments', 'treatment_id'], treatment: ['treatments', 'treatment_id'] },
  recall_sop: { treatments: ['treatments', 'treatment_id'] },
  clinic_subscriptions: { plan: ['subscription_plans', 'plan_id'], subscription_plans: ['subscription_plans', 'plan_id'] },
};
const KONFLIK = { clinic_settings: ['key'], tier_weights: ['tier'], overhead_monthly_target: ['periode'], doctor_schedules: ['dokter_id', 'hari'], recall_sop: ['treatment_id'], treatment_materials: ['treatment_id', 'material_id'] };
const PARAM = new Set(['select', 'order', 'limit', 'offset', 'on_conflict', 'columns', 'or', 'and', 'not']);

const nilai = (v) => (v === 'null' ? null : v === 'true' ? true : v === 'false' ? false : v);
const sama = (a, b) => (b === null ? a === null || a === undefined : String(a) === String(b));
const banding = (a, b) => (a === null || a === undefined ? NaN : !Number.isNaN(Number(a)) && !Number.isNaN(Number(b)) ? Number(a) - Number(b) : String(a).localeCompare(String(b)));
function cocok(baris, kolom, syarat) {
  let s = syarat; let balik = false;
  if (s.startsWith('not.')) { balik = true; s = s.slice(4); }
  const i = s.indexOf('.'); const op = s.slice(0, i); const v = s.slice(i + 1);
  const isi = kolom.split('.').reduce((x, k) => x?.[k], baris);
  const pola = () => new RegExp(`^${v.replace(/[.*+?^${}()|[\]\\]/g, (c) => (c === '*' ? '*' : `\\${c}`)).replace(/[%*]/g, '.*')}$`, 'i');
  const r = {
    eq: () => sama(isi, nilai(v)), neq: () => !sama(isi, nilai(v)), is: () => sama(isi, nilai(v)), gte: () => banding(isi, v) >= 0, gt: () => banding(isi, v) > 0, lte: () => banding(isi, v) <= 0, lt: () => banding(isi, v) < 0,
    in: () => v.slice(1, -1).split(',').map((x) => x.replace(/^"|"$/g, '')).some((x) => sama(isi, nilai(x))), ilike: () => pola().test(String(isi ?? '')), like: () => pola().test(String(isi ?? '')),
  }[op]?.() ?? true;
  return balik ? !r : r;
}

export function saring(baris, params) {
  let hasil = baris;
  for (const [k, v] of params) {
    if (k === 'or') {
      const bagian = v.slice(1, -1).match(/(?:[^,(]|\([^)]*\))+/g) || [];
      hasil = hasil.filter((b) => bagian.some((p) => { const i = p.indexOf('.'); return cocok(b, p.slice(0, i), p.slice(i + 1)); }));
    } else if (!PARAM.has(k)) hasil = hasil.filter((b) => cocok(b, k, v));
  }
  return hasil;
}

function sematkan(db, tabel, baris) {
  const r = RELASI[tabel];
  if (!r) return { ...baris };
  return { ...baris, ...Object.fromEntries(Object.entries(r).map(([nama, [induk, kunci]]) => [nama, db[induk]?.find((x) => x.id === baris[kunci]) || null])) };
}

/** Pemicu database yang terlihat di layar: stok masuk menambah stok dan harga rata-rata, target bulanan menghitung pembagi. */
function pemicu(db, tabel, b) {
  if (tabel === 'overhead_monthly_target') b.overhead_per_unit_bobot = Number(b.total_bobot_estimasi) > 0 ? Number(b.total_overhead_bulanan) / Number(b.total_bobot_estimasi) : 0;
  if (tabel === 'stok_opname') {
    b.selisih = Number(b.stok_fisik) - Number(b.stok_sistem);
    const m = db.master_bahan.find((x) => x.id === b.material_id);
    if (m) m.stok_belum_dihitung = false;
  }
  if (tabel === 'material_purchases' && !b.total_harga) {
    b.total_harga = Number(b.jumlah_beli) * Number(b.harga_satuan_beli);
    const m = db.master_bahan.find((x) => x.id === b.material_id);
    if (!m) return;
    if (m.stok_belum_dihitung && Number(m.stok_saat_ini)) { // stok masuk pertama dimulai dari 0
      db.stok_movements.push({ id: randomUUID(), clinic_id: b.clinic_id, material_id: m.id, tipe: 'penyesuaian', jumlah: -m.stok_saat_ini, stok_sebelum: m.stok_saat_ini, stok_sesudah: 0, referensi_tipe: 'purchase', referensi_id: b.id, catatan: 'Stok belum pernah dihitung: dimulai dari 0 sebelum stok masuk pertama', created_at: new Date().toISOString() });
      m.stok_saat_ini = 0;
    }
    m.stok_belum_dihitung = false;
    const lama = Number(m.stok_saat_ini) || 0; const masuk = Number(b.jumlah_dasar) || 0; const satuan = masuk ? b.total_harga / masuk : 0;
    m.harga_rata2 = Number(m.harga_rata2) > 0 && lama > 0 ? (lama * Number(m.harga_rata2) + b.total_harga) / (lama + masuk) : satuan;
    m.stok_saat_ini = lama + masuk;
    db.stok_movements.push({ id: randomUUID(), clinic_id: b.clinic_id, material_id: m.id, tipe: 'masuk', jumlah: masuk, stok_sebelum: lama, stok_sesudah: lama + masuk, referensi_tipe: 'purchase', referensi_id: b.id, harga_saat_itu: satuan, created_at: new Date().toISOString() });
  }
}

/** Jawab satu permintaan tabel. Balasan: { status, data, total }. */
export function jawabTabel(db, tabel, metode, params, body, prefer = '') {
  if (!db[tabel]) db[tabel] = [];
  const semua = db[tabel];
  if (metode === 'GET' || metode === 'HEAD') {
    let hasil = saring(semua.map((b) => sematkan(db, tabel, b)), params);
    const urut = (params.get('order') || '').split(',').filter(Boolean).map((o) => o.split('.'));
    if (urut.length) {
      hasil = [...hasil].sort((a, b) => {
        for (const [k, arah] of urut) {
          const x = a[k]; const y = b[k];
          if (x === y) continue;
          if (x === null || x === undefined) return 1;
          if (y === null || y === undefined) return -1;
          const n = typeof x === 'number' && typeof y === 'number' ? x - y : String(x).localeCompare(String(y));
          if (n) return arah === 'desc' ? -n : n;
        }
        return 0;
      });
    }
    const total = hasil.length; const mulai = Number(params.get('offset') || 0);
    return { status: 200, data: hasil.slice(mulai, params.has('limit') ? mulai + Number(params.get('limit')) : undefined), total, mulai };
  }
  if (metode === 'POST') {
    const gabung = prefer.includes('resolution=merge-duplicates');
    const kunci = (params.get('on_conflict')?.split(',').filter((k) => k !== 'clinic_id')) || KONFLIK[tabel] || ['id'];
    const hasil = (Array.isArray(body) ? body : [body]).map((isi) => {
      const lama = gabung && semua.find((b) => (isi.id && b.id === isi.id) || kunci.every((k) => isi[k] !== undefined && sama(b[k], isi[k])));
      if (lama) { Object.assign(lama, isi, { updated_at: new Date().toISOString() }); pemicu(db, tabel, lama); return lama; }
      const { id, ...sisa } = isi;
      const b = { id: id || randomUUID(), clinic_id: db.clinic.id, created_at: new Date().toISOString(), updated_at: new Date().toISOString(), is_active: true, ...sisa };
      semua.push(b); pemicu(db, tabel, b);
      return b;
    });
    return { status: 201, data: hasil.map((b) => sematkan(db, tabel, b)), total: hasil.length };
  }
  const kena = saring(semua, params);
  if (metode === 'PATCH') { kena.forEach((b) => { if (tabel.endsWith('_templates')) b.bawaan_perlu_ditinjau = false; Object.assign(b, body, { updated_at: new Date().toISOString() }); pemicu(db, tabel, b); }); return { status: 200, data: kena.map((b) => sematkan(db, tabel, b)), total: kena.length }; }
  if (metode === 'DELETE') { db[tabel] = semua.filter((b) => !kena.includes(b)); return { status: 200, data: kena, total: kena.length }; }
  return { status: 405, data: { message: 'Metode tidak didukung' } };
}
