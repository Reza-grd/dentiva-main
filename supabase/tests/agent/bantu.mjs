/** Helper bersama tes RLS/RPC (PGlite): login sebagai pengguna, kueri singkat, ekspektasi galat. */
import assert from "node:assert/strict";

export function bantu(getDb) {
  const db = () => getDb();
  const asUser = async (uid, fn) => {
    await db().exec("reset role");
    const clinic = (await db().query("select clinic_id from public.users where id = $1", [uid])).rows[0]?.clinic_id;
    await db().query("select set_config('request.jwt.claims', $1, false), set_config('request.jwt.claim.sub', $2, false)",
      [JSON.stringify({ sub: uid, role: "authenticated", app_metadata: { clinic_id: clinic } }), uid]);
    await db().exec("set role authenticated");
    try { return await fn(); } finally {
      await db().exec("reset role");
      await db().query("select set_config('request.jwt.claims', '', false), set_config('request.jwt.claim.sub', '', false)");
    }
  };
  const rows = async (sql, p) => (await db().query(sql, p)).rows;
  const one = async (sql, p) => (await rows(sql, p))[0];
  const rejects = (p, re) => assert.rejects(p, (e) => re.test(e.message));
  /** Klinik + pengguna (id → [peran, klinik]) sekaligus. */
  const siapkanKlinik = async (klinik, pengguna) => {
    for (const [id, nama] of Object.entries(klinik))
      await db().query("insert into public.clinics (id, name, slug, status) values ($1, $2, $3, 'active')", [id, nama, id.slice(-6)]);
    for (const [id, [peran, cid, namaLengkap]] of Object.entries(pengguna)) {
      await db().query(`insert into auth.users (id, instance_id, aud, role, email, raw_app_meta_data)
        values ($1, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', $2, '{}')`, [id, `${id}@uji.local`]);
      await db().query("insert into public.users (id, email, full_name, role, clinic_id, status) values ($1, $2, $3, $4, $5, 'active')",
        [id, `${id}@uji.local`, namaLengkap ?? `${peran} ${id.slice(-2)}`, peran, cid]);
    }
  };
  return { asUser, rows, one, rejects, siapkanKlinik };
}
