import { test } from '@playwright/test';

test.describe('Enterprise RBAC Matrix Tests', () => {
  test.skip(
    'Super Admin dapat mengakses modul medis dan pengaturan (membutuhkan akun uji E2E multi-peran ter-seed)',
    async () => {
      // Belum ada fixture autentikasi E2E multi-peran; jangan jalankan tes kosong yang lulus semu.
    }
  );

  test.skip(
    'Kasir/Resepsionis ditolak membuat rekam medis baru (membutuhkan akun uji E2E multi-peran ter-seed)',
    async () => {
      // Belum ada fixture autentikasi E2E kasir; jangan jalankan tes kosong yang lulus semu.
    }
  );

  test.skip(
    'Resepsionis dapat membuat jadwal tetapi tidak dapat mengakses laporan keuangan (membutuhkan akun uji E2E multi-peran ter-seed)',
    async () => {
      // Belum ada fixture autentikasi E2E resepsionis; jangan jalankan tes kosong yang lulus semu.
    }
  );

  test.skip(
    'PostgreSQL RLS memblokir panggilan API langsung lintas peran/tenant (membutuhkan token sesi E2E; diuji via suite SQL RLS)',
    async () => {
      // Pengujian RLS langsung memerlukan environment Supabase uji dengan JWT per peran.
    }
  );
});
