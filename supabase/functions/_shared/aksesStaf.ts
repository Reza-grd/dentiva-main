/**
 * Pemeriksaan bersama untuk fungsi pengelolaan akun & langganan (K1 · MED-3, MED-4).
 */
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.39.8";

/** Sesi pemanggil memenuhi MFA? (database: mfa_terpenuhi — aal2 bila pengguna memasang MFA) */
export async function mfaTerpenuhi(url: string, anonKey: string, authHeader: string): Promise<boolean> {
  const c = createClient(url, anonKey, { global: { headers: { Authorization: authHeader } }, auth: { persistSession: false } });
  const { data, error } = await c.rpc("mfa_terpenuhi");
  return !error && data === true;
}

/** Aturan password: ≥ 8 karakter, ada huruf & angka, ≤ 72 (batas bcrypt). */
export function cekPassword(pw: string): string | null {
  if (pw.length < 8) return "Password minimal 8 karakter.";
  if (pw.length > 72) return "Password maksimal 72 karakter.";
  if (!/[A-Za-z]/.test(pw) || !/\d/.test(pw)) return "Password harus memuat huruf dan angka.";
  return null;
}

/** Klinik yang boleh mengelola staf: hanya trial/active (bukan pending, suspended, closed). */
export const klinikAktif = (status: string | null | undefined) => status === "trial" || status === "active";

/**
 * Klinik yang boleh membeli/memperpanjang langganan: semua kecuali closed.
 * - pending: klinik baru mendaftar; membayar = langsung aktif (keputusan pemilik 15 Nov 2026,
 *   migrasi 20261115190000_checkout_midtrans.sql). Tanpa ini halaman daftar → bayar selalu ditolak.
 * - suspended: justru perlu membayar untuk aktif kembali.
 */
export const klinikBolehBerlangganan = (status: string | null | undefined) =>
  status === "trial" || status === "active" || status === "suspended" || status === "pending";
