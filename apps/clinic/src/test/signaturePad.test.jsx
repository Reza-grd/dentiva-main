import React, { createRef } from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import SignaturePad from '../components/common/SignaturePad';

const mockCtx = {
  save: vi.fn(),
  restore: vi.fn(),
  setTransform: vi.fn(),
  fillRect: vi.fn(),
  beginPath: vi.fn(),
  moveTo: vi.fn(),
  lineTo: vi.fn(),
  stroke: vi.fn(),
  drawImage: vi.fn(),
  fillStyle: '',
  strokeStyle: '',
  lineWidth: 1,
  lineCap: 'round',
  lineJoin: 'round',
};

describe('SignaturePad (B2-1)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    HTMLCanvasElement.prototype.getContext = vi.fn(() => mockCtx);
    HTMLCanvasElement.prototype.toDataURL = vi.fn(() => 'data:image/png;base64,iVBORw0KGgo=');
    HTMLCanvasElement.prototype.getBoundingClientRect = vi.fn(() => ({
      left: 0, top: 0, width: 320, height: 140, right: 320, bottom: 140,
    }));
  });

  it('mulai dalam keadaan kosong, terisi setelah goresan pointer, dan mengeluarkan data URL PNG', () => {
    const ref = createRef();
    const onChange = vi.fn();

    render(<SignaturePad ref={ref} label="Tanda Tangan Pasien" onChange={onChange} />);

    expect(ref.current.isEmpty()).toBe(true);
    expect(ref.current.toDataURL()).toBe('');

    const canvas = screen.getByLabelText('Tanda Tangan Pasien');
    fireEvent.pointerDown(canvas, { clientX: 20, clientY: 20, pointerId: 1 });
    fireEvent.pointerMove(canvas, { clientX: 80, clientY: 60, pointerId: 1 });
    fireEvent.pointerUp(canvas, { clientX: 80, clientY: 60, pointerId: 1 });

    expect(ref.current.isEmpty()).toBe(false);
    expect(ref.current.toDataURL()).toMatch(/^data:image\/png;base64,/);
    expect(onChange).toHaveBeenLastCalledWith({
      isEmpty: false,
      dataUrl: 'data:image/png;base64,iVBORw0KGgo=',
    });
  });

  it('tombol Ulangi membersihkan kanvas dengan latar putih dan mengembalikan isEmpty = true', () => {
    const ref = createRef();
    const onChange = vi.fn();

    render(<SignaturePad ref={ref} label="Tanda Tangan Dokter" onChange={onChange} />);

    const canvas = screen.getByLabelText('Tanda Tangan Dokter');
    fireEvent.pointerDown(canvas, { clientX: 10, clientY: 10, pointerId: 1 });
    fireEvent.pointerUp(canvas, { clientX: 40, clientY: 40, pointerId: 1 });
    expect(ref.current.isEmpty()).toBe(false);

    fireEvent.click(screen.getByRole('button', { name: /Ulangi/i }));
    expect(ref.current.isEmpty()).toBe(true);
    expect(mockCtx.fillStyle).toBe('#ffffff');
    expect(mockCtx.fillRect).toHaveBeenCalled();
    expect(onChange).toHaveBeenLastCalledWith({ isEmpty: true, dataUrl: '' });
  });

  it('mode layar penuh ("Serahkan ke pasien") membuka dialog modal dan menyinkronkan goresan saat Selesai', () => {
    const onChange = vi.fn();

    render(
      <SignaturePad
        label="Tanda Tangan Pasien"
        signerName="Budi Santoso"
        treatmentTitle="Pencabutan Gigi"
        onChange={onChange}
      />
    );

    fireEvent.click(screen.getByRole('button', { name: /Serahkan ke pasien/i }));
    const dialog = screen.getByRole('dialog');
    expect(dialog).toHaveAttribute('aria-modal', 'true');
    expect(screen.getByText('Pencabutan Gigi')).toBeInTheDocument();
    expect(screen.getByText('Budi Santoso')).toBeInTheDocument();

    const fsCanvas = screen.getByLabelText('Kanvas layar penuh Tanda Tangan Pasien');
    fireEvent.pointerDown(fsCanvas, { clientX: 30, clientY: 30, pointerId: 2 });
    fireEvent.pointerUp(fsCanvas, { clientX: 90, clientY: 70, pointerId: 2 });

    fireEvent.click(screen.getByRole('button', { name: /Selesai/i }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(onChange).toHaveBeenLastCalledWith({
      isEmpty: false,
      dataUrl: 'data:image/png;base64,iVBORw0KGgo=',
    });
  });

  it('goresan yang baru dibuat tidak dihapus: kanvas tidak dikosongkan lagi setelah pena diangkat', () => {
    render(<SignaturePad label="Tanda Tangan Pasien" />);
    const canvas = screen.getByLabelText('Tanda Tangan Pasien');
    mockCtx.fillRect.mockClear();

    fireEvent.pointerDown(canvas, { clientX: 20, clientY: 20, pointerId: 1 });
    fireEvent.pointerMove(canvas, { clientX: 80, clientY: 60, pointerId: 1 });
    fireEvent.pointerUp(canvas, { clientX: 80, clientY: 60, pointerId: 1 });

    expect(screen.getByText('Tanda tangan tercatat.')).toBeInTheDocument();
    expect(mockCtx.fillRect).not.toHaveBeenCalled();
  });
});
