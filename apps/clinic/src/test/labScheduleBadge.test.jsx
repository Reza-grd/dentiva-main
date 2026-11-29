import React from 'react';
import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import LabScheduleBadge, { getLabScheduleBadgeInfo } from '../components/lab/LabScheduleBadge';

describe('B4-6 · LabScheduleBadge (Jadwal)', () => {
  it('mengembalikan badge Lab: Diterima, Lab: Belum tiba, dan Lab: Kritis sesuai status & tanggal kontrol', () => {
    expect(getLabScheduleBadgeInfo({ status: 'diterima' }, '2026-12-05', '2026-11-29')?.label).toBe('Lab: Diterima');
    expect(getLabScheduleBadgeInfo({ status: 'try_in' }, '2026-12-05', '2026-11-29')?.label).toBe('Lab: Diterima');

    expect(
      getLabScheduleBadgeInfo(
        { status: 'dikirim', estimated_ready_date: '2026-12-01' },
        '2026-12-05',
        '2026-11-29'
      )?.label
    ).toBe('Lab: Belum tiba');

    expect(
      getLabScheduleBadgeInfo(
        { status: 'dikerjakan', estimated_ready_date: '2026-12-04' },
        '2026-12-05',
        '2026-11-29'
      )?.label
    ).toBe('Lab: Kritis');

    expect(getLabScheduleBadgeInfo({ status: 'terpasang' }, '2026-12-05', '2026-11-29')).toBeNull();
  });

  it('merender komponen LabScheduleBadge dengan label yang benar', () => {
    render(
      <LabScheduleBadge
        order={{ order_number: 'LAB-202611-001', status: 'diterima', lab: { name: 'Lab Nusantara' } }}
        visitDate="2026-12-05"
      />
    );
    expect(screen.getByText('Lab: Diterima')).toBeInTheDocument();
  });
});
