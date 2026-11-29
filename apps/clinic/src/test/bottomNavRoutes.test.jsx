import React from 'react';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import BottomNav, { getBottomNavItems } from '../components/common/BottomNav';

const mockRole = vi.hoisted(() => ({ current: 'admin' }));

vi.mock('../contexts/AuthContext', () => ({
  useAuth: () => ({ userProfile: { role: mockRole.current } }),
}));

// Baca semua deklarasi <Route path="..."> dari App.jsx untuk memastikan tidak ada tautan mati.
const appSource = readFileSync(resolve(process.cwd(), 'src/App.jsx'), 'utf8');
const declaredRoutes = new Set(
  Array.from(appSource.matchAll(/<Route\s+path="([^"]+)"/g), (m) => m[1])
);

function matchesDeclaredRoute(targetPath) {
  if (declaredRoutes.has(targetPath)) return true;
  // Izinkan rute beranda seperti /admin, /dokter, /resepsionis yang ditangani oleh /<role>/*
  if (declaredRoutes.has(`${targetPath}/*`)) return true;
  return false;
}

describe('BottomNav routes (B1-2)', () => {
  it('mengarahkan tab Jadwal dan Keuangan admin ke rute yang valid', () => {
    const adminItems = getBottomNavItems('admin');
    const paths = Object.fromEntries(adminItems.map((i) => [i.label, i.path]));
    expect(paths.Jadwal).toBe('/admin/jadwal-dokter');
    expect(paths.Keuangan).toBe('/admin/laporan');
  });

  it.each(['admin', 'dokter', 'resepsionis'])(
    'semua tautan BottomNav untuk peran %s cocok dengan daftar rute di App.jsx',
    (role) => {
      mockRole.current = role;
      render(
        <MemoryRouter initialEntries={[`/${role}`]}>
          <BottomNav />
        </MemoryRouter>
      );

      const links = screen.getAllByRole('link');
      expect(links.length).toBeGreaterThanOrEqual(4);
      for (const link of links) {
        const href = link.getAttribute('href');
        expect(matchesDeclaredRoute(href), `Rute tidak ditemukan di App.jsx: ${href}`).toBe(true);
      }
    }
  );
});
