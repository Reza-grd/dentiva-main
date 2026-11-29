/**
 * Kunci anon untuk klien ber-JWT pengguna (K1 · LOW-1).
 * Gagal-tertutup: bila env kosong, fungsi berhenti dengan galat, BUKAN diam-diam memakai
 * service role (yang akan melewati RLS).
 */
export function kunciAnon(baca: (nama: string) => string | undefined = (n) => Deno.env.get(n)): string {
  const k = baca("SUPABASE_ANON_KEY");
  if (!k) throw new Error("Konfigurasi server belum lengkap (SUPABASE_ANON_KEY)");
  return k;
}
