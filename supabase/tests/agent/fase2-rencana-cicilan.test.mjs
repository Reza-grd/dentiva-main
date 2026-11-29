/**
 * Uji K3 · Fase 2 (rencana perawatan bertahap & cicilan) pada skema produksi ASLI (PGlite).
 *   npm run db:fase2
 */
import test, { before } from "node:test";
import assert from "node:assert/strict";
import { buildDb } from "./schema.mjs";
import { bantu } from "./bantu.mjs";

const A = "f2000000-0000-4000-8000-000000000001";
const B = "f2000000-0000-4000-8000-000000000002";
const DOK = "f2000000-0000-4000-8000-0000000000d1";
const RESEP = "f2000000-0000-4000-8000-0000000000c1";
const ADMIN = "f2000000-0000-4000-8000-0000000000a1";
const DOK_B = "f2000000-0000-4000-8000-0000000000b1";
const RESEP_B = "f2000000-0000-4000-8000-0000000000b2";
const P1 = "f2000000-0000-4000-8000-0000000000e1";
const P2 = "f2000000-0000-4000-8000-0000000000e2";
const PB = "f2000000-0000-4000-8000-0000000000e3";

let db;
const { asUser, rows, one, rejects, siapkanKlinik } = bantu(() => db);
let urut = 0;
const kunjungan = async (pasien, clinic = A) =>
  (await one("insert into public.visits (patient_id, visit_number, tanggal_kunjungan, status, dokter_id, clinic_id) values ($1, $2, current_date, 'completed', $3, $4) returning id",
    [pasien, ++urut, clinic === A ? DOK : DOK_B, clinic])).id;
/** Pembayaran kasir (superuser) dengan biaya_tambahan sebagai wadah uang cicilan. */
const bayarKunjungan = async (pasien, tambahan, status = "paid", clinic = A) => {
  const v = await kunjungan(pasien, clinic);
  return (await one(`insert into public.payments (visit_id, patient_id, invoice_number, total_treatment, biaya_tambahan, diskon, total_bayar, jumlah_bayar,
      metode_pembayaran, status_pembayaran, clinic_id) values ($1, $2, $3, 0, $4, 0, $4, $4, 'cash', $5, $6) returning id`,
    [v, pasien, `INV-F2-${urut}`, tambahan, status, clinic])).id;
};
/** Dokter membuat paket + 3 tahap + 3 termin; kembalikan id. */
const buatPaket = async (pasien = P1, status = "disetujui") => asUser(DOK, async () => {
  const c = await one(`insert into public.treatment_plan_cases (clinic_id, patient_id, doctor_id, title, category, status,
      total_estimated_idr, discount_idr, payment_scheme) values ($1, $2, $3, 'Ortodonti cekat 18 bulan', 'ortodonti', $4, 10000000, 1000000, 'cicilan') returning id`,
    [A, pasien, DOK, status]);
  const s = [];
  for (const [n, judul, gigi] of [[1, "Pemasangan bracket", "{11,21}"], [2, "Kontrol bulan 1", "{}"], [3, "Pelepasan & retainer", "{}"]])
    s.push((await one(`insert into public.treatment_plan_stages (clinic_id, case_id, stage_order, title, tooth_numbers, notes, target_date)
      values ($1, $2, $3, $4, $5, 'catatan klinis rahasia', current_date + $3::int) returning id`, [A, c.id, n, judul, gigi])).id);
  const i = [];
  for (const [n, nominal, jt] of [[1, 4000000, -3], [2, 3000000, 10], [3, 2000000, 40]])
    i.push((await one(`insert into public.treatment_plan_installments (clinic_id, case_id, stage_id, installment_no, label, amount_due_idr, due_date)
      values ($1, $2, $3, $4, $5, $6, current_date + $7::int) returning id`, [A, c.id, s[n - 1], n, `Termin ${n}`, nominal, jt])).id);
  return { caseId: c.id, stages: s, inst: i };
});
const bayar = (inst, pay, nominal) => one("select public.bayar_cicilan_rencana($1, $2, $3) r", [inst, pay, nominal]).then((x) => x.r);

before(async () => {
  db = await buildDb();
  await siapkanKlinik({ [A]: "Klinik F2 A", [B]: "Klinik F2 B" }, {
    [DOK]: ["dokter", A, "drg. Raka"], [RESEP]: ["resepsionis", A], [ADMIN]: ["admin", A],
    [DOK_B]: ["dokter", B], [RESEP_B]: ["resepsionis", B],
  });
  await db.exec(`insert into public.patients (id, no_rm, nama_lengkap, clinic_id) values
    ('${P1}', 'RM-F2-1', 'Sari Dewi', '${A}'), ('${P2}', 'RM-F2-2', 'Andi', '${A}'), ('${PB}', 'RM-F2-B', 'Pasien B', '${B}')`);
});

test("paket & tahap hanya untuk dokter klinik sendiri; total disetujui = estimasi − diskon", async () => {
  const { caseId } = await buatPaket();
  await asUser(DOK, async () => {
    const c = await one("select total_agreed_idr::numeric t from public.treatment_plan_cases where id = $1", [caseId]);
    assert.equal(Number(c.t), 9000000);
    assert.equal((await rows("select id from public.treatment_plan_stages where case_id = $1", [caseId])).length, 3);
  });
  for (const uid of [RESEP, ADMIN, DOK_B]) {
    await asUser(uid, async () => {
      assert.equal((await rows("select id from public.treatment_plan_cases")).length, 0, uid);
      assert.equal((await rows("select id from public.treatment_plan_stages")).length, 0, uid);
    });
  }
  await asUser(RESEP, () => rejects(db.query(`insert into public.treatment_plan_cases (clinic_id, patient_id, title) values ($1, $2, 'Coba kasir')`, [A, P1]), /row-level security/));
  await asUser(DOK_B, () => rejects(db.query(`insert into public.treatment_plan_cases (clinic_id, patient_id, title) values ($1, $2, 'Lintas')`, [B, P1]), /lintas klinik|tidak ditemukan|row-level/i));
});

test("validasi: termin tidak boleh melebihi nilai paket; kunjungan tahap harus milik pasien yang sama", async () => {
  const { caseId, stages } = await buatPaket();
  const vLain = await kunjungan(P2);
  const vSendiri = await kunjungan(P1);
  await asUser(DOK, async () => {
    await rejects(db.query(`insert into public.treatment_plan_installments (clinic_id, case_id, installment_no, label, amount_due_idr)
      values ($1, $2, 4, 'Kelebihan', 1)`, [A, caseId]), /melebihi nilai paket/);
    await rejects(db.query("update public.treatment_plan_cases set discount_idr = 5000000 where id = $1", [caseId]), /lebih kecil dari total termin/);
    await rejects(db.query("update public.treatment_plan_stages set visit_id = $1 where id = $2", [vLain, stages[0]]), /bukan milik pasien/);
    await db.query("update public.treatment_plan_stages set visit_id = $1, status = 'selesai' where id = $2", [vSendiri, stages[0]]);
    assert.ok((await one("select completed_at from public.treatment_plan_stages where id = $1", [stages[0]])).completed_at);
  });
});

test("resepsionis: lihat paket lewat RPC tanpa data klinis, bayar cicilan, status termin otomatis", async () => {
  const { caseId, inst } = await buatPaket();
  const pay = await bayarKunjungan(P1, 5000000);
  await asUser(RESEP, async () => {
    const daftar = (await one("select public.rencana_untuk_kasir($1) r", [P1])).r;
    const paket = daftar.find((x) => x.id === caseId);
    assert.ok(paket);
    assert.deepEqual(Object.keys(paket.stages[0]).sort(), ["id", "stage_order", "status", "target_date", "title"]);
    assert.ok(!JSON.stringify(daftar).includes("rahasia"));
    assert.ok(!JSON.stringify(daftar).includes("tooth"));

    const r1 = await bayar(inst[0], pay, 4000000);
    assert.equal(r1.status, "lunas");
    const r2 = await bayar(inst[1], pay, 1000000);
    assert.equal(r2.status, "sebagian");
    assert.equal(Number(r2.sisa_termin_idr), 2000000);
    assert.equal(Number(r2.sisa_paket_idr), 4000000);
    // biaya_tambahan pembayaran ini (5 jt) sudah habis dialokasikan.
    await rejects(bayar(inst[1], pay, 1), /melebihi biaya tambahan/);
    // Kolom hasil hitung tidak bisa ditulis langsung.
    await rejects(db.query("update public.treatment_plan_installments set amount_paid_idr = 9 where id = $1", [inst[2]]), /permission denied/);
  });
  await asUser(DOK, async () => {
    assert.equal((await one("select status from public.treatment_plan_cases where id = $1", [caseId])).status, "berjalan");
  });
});

test("tolak: bayar lebih dari sisa termin, pembayaran belum lunas, pasien lain, klinik lain, paket draft", async () => {
  const { inst } = await buatPaket();
  const draft = await buatPaket(P1, "draft");
  const payPending = await bayarKunjungan(P1, 9000000, "pending");
  const payP2 = await bayarKunjungan(P2, 9000000);
  const pay = await bayarKunjungan(P1, 9000000);
  await asUser(RESEP, async () => {
    await rejects(bayar(inst[0], pay, 4000001), /melebihi sisa termin/);
    await rejects(bayar(inst[0], payPending, 100), /belum lunas/);
    await rejects(bayar(inst[0], payP2, 100), /bukan milik pasien/);
    await rejects(bayar(inst[0], pay, 0), /tidak valid/);
    await rejects(bayar(draft.inst[0], pay, 100), /belum disetujui/);
  });
  for (const uid of [DOK, ADMIN]) await asUser(uid, () => rejects(bayar(inst[0], pay, 100), /Hanya kasir/));
  await asUser(RESEP_B, () => rejects(bayar(inst[0], pay, 100), /Termin tidak ditemukan/));
});

test("batalkan alokasi: status kembali, alasan wajib, tercatat di audit; paket berbayar tidak bisa dihapus", async () => {
  const { caseId, inst } = await buatPaket();
  const pay = await bayarKunjungan(P1, 4000000);
  const alokasi = await asUser(RESEP, async () => {
    await bayar(inst[0], pay, 4000000);
    return (await one("select id from public.treatment_plan_installment_payments where installment_id = $1", [inst[0]])).id;
  });
  await asUser(DOK, async () => {
    await rejects(db.query("delete from public.treatment_plan_cases where id = $1", [caseId]), /tidak dapat dihapus/);
    await rejects(db.query("update public.treatment_plan_installments set dibatalkan = true where id = $1", [inst[0]]), /sudah dibayar/);
  });
  await asUser(RESEP, async () => {
    await rejects(db.query("select public.batalkan_alokasi_cicilan($1, 'x')", [alokasi]), /Alasan/);
    await db.query("select public.batalkan_alokasi_cicilan($1, 'Salah pilih termin')", [alokasi]);
    const i = await one("select status, amount_paid_idr from public.treatment_plan_installments where id = $1", [inst[0]]);
    assert.equal(i.status, "belum_bayar");
    assert.equal(Number(i.amount_paid_idr), 0);
    // Uang pembayaran kembali bisa dialokasikan.
    assert.equal((await bayar(inst[0], pay, 4000000)).status, "lunas");
  });
  const log = await one("select count(*)::int c from public.audit_logs where action = 'VOID_INSTALLMENT_ALLOCATION' and clinic_id = $1", [A]);
  assert.ok(log.c >= 1);
});

test("jatuh tempo (resepsionis) & ringkasan piutang (admin, tanpa data pasien)", async () => {
  await buatPaket(P2);
  await asUser(RESEP, async () => {
    const jt = await rows("select * from public.cicilan_jatuh_tempo(current_date + 14)");
    assert.ok(jt.length > 0);
    assert.ok(jt.some((x) => x.terlambat === true));
    assert.ok(jt.every((x) => !("notes" in x)));
    assert.equal((await one("select public.ringkasan_piutang_rencana() r")).r, null);
  });
  await asUser(ADMIN, async () => {
    const r = (await one("select public.ringkasan_piutang_rencana() r")).r;
    assert.deepEqual(Object.keys(r).sort(), ["nilai_paket_aktif_idr", "paket_aktif", "paket_selesai", "piutang_jatuh_tempo_idr", "terbayar_idr"]);
    assert.ok(r.paket_aktif >= 1);
    assert.ok(Number(r.piutang_jatuh_tempo_idr) > 0);
    assert.deepEqual((await one("select public.rencana_untuk_kasir($1) r", [P2])).r, []);
    assert.equal((await rows("select * from public.cicilan_jatuh_tempo()")).length, 0);
  });
  await asUser(RESEP_B, async () => assert.deepEqual((await one("select public.rencana_untuk_kasir($1) r", [P2])).r, []));
});

test("foto klinis dapat ditautkan ke paket; anon tidak punya akses", async () => {
  const { caseId } = await buatPaket();
  await asUser(DOK, () => db.query(`insert into public.patient_media (patient_id, clinic_id, category, filename, file_url, clinical_phase, treatment_plan_case_id)
    values ($1, $2, 'intraoral', 'o.jpg', 'x/o.jpg', 'before', $3)`, [P1, A, caseId]));
  await db.exec("set role anon");
  try {
    await rejects(db.query("select id from public.treatment_plan_installments"), /permission denied/);
    await rejects(db.query("select public.rencana_untuk_kasir($1)", [P1]), /permission denied/);
  } finally { await db.exec("reset role"); }
});
