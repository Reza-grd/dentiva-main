/**
 * Origin pengembangan lokal (vite/dev server) untuk CORS fungsi edge.
 * Hanya diizinkan bila env IZINKAN_ORIGIN_LOKAL=1 — JANGAN diisi di server produksi.
 * (Temuan pentest 22 Des 2026: produksi menerima origin http://localhost:*.)
 */
export const izinkanOriginLokal = (): boolean => Deno.env.get("IZINKAN_ORIGIN_LOKAL") === "1"

export const ASAL_LOKAL: string[] = izinkanOriginLokal()
  ? ["http://localhost:3000", "http://localhost:3001", "http://localhost:5173"]
  : []

/** Origin cadangan bila Origin permintaan tidak terdaftar (browser akan menolak respons). */
export const ASAL_BAWAAN = "https://app.dentiva.id"
