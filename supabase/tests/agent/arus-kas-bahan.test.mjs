/**
 * Uji proyeksi arus kas Eira (ai_cashflow_projection): pembelian bahan tidak dihitung dua kali.
 *   npm run db:arus-kas
 *
 * Klinik A, bulan lalu (M-1):
 *   - Stok masuk (material_purchases) 10 × Rp 700.000      = Rp  7.000.000
 *   - Pengeluaran 'Bahan & Alat Habis Pakai' (nota sama +)  = Rp  9.000.000
 *   - Pengeluaran 'Sewa Tempat'                              = Rp 10.000.000
 *   Sebelum perbaikan kas keluar = 26.000.000 (bahan terhitung ganda).
 *   Sesudah: pembelian_bahan = max(7.000.000, 9.000.000) = 9.000.000; pengeluaran = 10.000.000.
 * Klinik A, dua bulan lalu (M-2): hanya stok masuk 4 × Rp 500.000 = Rp 2.000.000 → pembelian_bahan 2.000.000.
 * Klinik B: data sendiri tidak bocor ke A.
 */
import test, { before } from "node:test";
import assert from "node:assert/strict";
import { buildDb } from "./schema.mjs";
import { bantu } from "./bantu.mjs";

const A = "a6000000-0000-4000-8000-000000000001";
const B = "a6000000-0000-4000-8000-000000000002";
const ADMIN_A = "a6000000-0000-4000-8000-0000000000a1";
const ADMIN_B = "a6000000-0000-4000-8000-0000000000b1";
const RESEP_A = "a6000000-0000-4000-8000-0000000000c1";

let db, M1, M2, M1_HARI, M2_HARI;
const { asUser, one, rejects, siapkanKlinik } = bantu(() => db);
const n = (x) => Number(x);

before(async () => {
  db = await buildDb();
  await siapkanKlinik(
    { [A]: "Klinik Arus Kas A", [B]: "Klinik Arus Kas B" },
    { [ADMIN_A]: ["admin", A], [ADMIN_B]: ["admin", B], [RESEP_A]: ["resepsionis", A] },
  );
  const t = await one(`select
      to_char(date_trunc('month', now() at time zone 'Asia/Jakarta') - interval '1 month', 'YYYY-MM') m1,
      to_char(date_trunc('month', now() at time zone 'Asia/Jakarta') - interval '2 month', 'YYYY-MM') m2,
      (date_trunc('month', now() at time zone 'Asia/Jakarta') - interval '1 month' + interval '4 day')::date::text h1,
      (date_trunc('month', now() at time zone 'Asia/Jakarta') - interval '2 month' + interval '9 day')::date::text h2`);
  [M1, M2, M1_HARI, M2_HARI] = [t.m1, t.m2, t.h1, t.h2];

  const bahan = async (cid, kode, harga) => (await one(
    `insert into public.master_bahan (clinic_id, kode_bahan, nama_bahan, satuan_dasar, stok_saat_ini, harga_rata2)
     values ($1, $2, $3, 'pcs', 0, $4) returning id`, [cid, kode, kode, harga])).id;
  const bA = await bahan(A, "BHN-AK-A", 700000);
  const bA2 = await bahan(A, "BHN-AK-A2", 500000);
  const bB = await bahan(B, "BHN-AK-B", 1000000);

  await db.query(
    `insert into public.material_purchases (clinic_id, material_id, tanggal, jumlah_beli, jumlah_dasar, harga_satuan_beli) values
       ($1, $2, $3, 10, 10, 700000),
       ($1, $4, $5, 4, 4, 500000),
       ($6, $7, $3, 50, 50, 1000000)`,
    [A, bA, M1_HARI, bA2, M2_HARI, B, bB],
  );
  await db.query(
    `insert into public.expenses (clinic_id, tanggal_expense, kategori, deskripsi, jumlah, sumber) values
       ($1, $2, 'Bahan & Alat Habis Pakai', 'Nota komposit (juga dicatat di stok masuk)', 9000000, 'manual'),
       ($1, $2, 'Sewa Tempat', 'Sewa ruko', 10000000, 'manual'),
       ($3, $2, 'Bahan & Alat Habis Pakai', 'Nota klinik B', 40000000, 'manual')`,
    [A, M1_HARI, B],
  );
});

const proyeksi = (uid) => asUser(uid, async () => (await one("select public.ai_cashflow_projection(3, 1) r")).r);

test("bulan dengan bahan tercatat di stok masuk DAN pengeluaran tidak dihitung ganda", async () => {
  const r = await proyeksi(ADMIN_A);
  const m1 = r.historis.find((h) => h.bulan === M1);
  assert.ok(m1, "bulan lalu ada di historis");
  assert.equal(n(m1.pembelian_bahan), 9000000, "bahan = nilai terbesar, bukan 16 juta");
  assert.equal(n(m1.pengeluaran), 10000000, "pengeluaran tanpa kategori Bahan");
  assert.equal(n(m1.arus_kas_bersih), -19000000);
  assert.match(r.catatan ?? "", /dua kali/);
});

test("bulan yang hanya mencatat stok masuk tetap utuh", async () => {
  const r = await proyeksi(ADMIN_A);
  const m2 = r.historis.find((h) => h.bulan === M2);
  assert.equal(n(m2.pembelian_bahan), 2000000);
  assert.equal(n(m2.pengeluaran), 0);
});

test("dasar proyeksi kas keluar memakai aturan yang sama (rata-rata 3 bulan: (19 + 2 + 0) juta / 3)", async () => {
  const r = await proyeksi(ADMIN_A);
  assert.equal(n(r.dasar_proyeksi_kas_keluar), 7000000);
});

test("isolasi klinik & hanya admin", async () => {
  const rB = await proyeksi(ADMIN_B);
  const m1B = rB.historis.find((h) => h.bulan === M1);
  assert.equal(n(m1B.pembelian_bahan), 50000000, "klinik B: max(50 jt stok, 40 jt pengeluaran)");
  await rejects(proyeksi(RESEP_A), /admin|izin|akses|permission/i);
});
