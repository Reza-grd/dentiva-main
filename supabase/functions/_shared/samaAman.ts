/**
 * Perbandingan rahasia waktu-konstan & IP klien tepercaya (K1 · LOW-3).
 */
const enc = new TextEncoder();

/** true bila a === b, tanpa bocor waktu per karakter (panjang tetap dibandingkan lebih dulu). */
export function samaAman(a: string | null | undefined, b: string | null | undefined): boolean {
  if (typeof a !== "string" || typeof b !== "string") return false;
  const x = enc.encode(a), y = enc.encode(b);
  let beda = x.length ^ y.length;
  for (let i = 0; i < Math.max(x.length, y.length); i++) beda |= (x[i] ?? 0) ^ (y[i] ?? 0);
  return beda === 0;
}

/** Header Authorization berisi kunci service role? */
export const pemanggilLayanan = (authHeader: string | null | undefined, serviceKey: string | null | undefined) =>
  !!serviceKey && samaAman(authHeader ?? "", `Bearer ${serviceKey}`);

/**
 * IP klien untuk pembatas laju. Di VPS, Caddy MENGGANTI X-Forwarded-For kiriman klien
 * (nilai pertama = IP klien asli, diuji 22 Nov 2026); header lain (cf-connecting-ip, x-real-ip)
 * bisa dipalsukan klien sehingga tidak dipakai.
 */
export function ipKlien(req: Request): string {
  return req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "tanpa-ip";
}
