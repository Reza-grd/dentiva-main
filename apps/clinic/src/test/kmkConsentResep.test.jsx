import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';

const hoisted = vi.hoisted(() => ({
  rpc: vi.fn(),
  from: vi.fn(),
  toastSuccess: vi.fn(),
  toastError: vi.fn(),
  toastInfo: vi.fn(),
  pdfTextCalls: [],
  pdfImageCalls: [],
  pdfSaveCalls: [],
  autoTableCalls: [],
}));

vi.mock('../services/supabase', () => ({
  supabase: {
    rpc: hoisted.rpc,
    from: hoisted.from,
  },
}));

vi.mock('../components/common/ToastNotification', () => ({
  useToast: () => ({
    success: hoisted.toastSuccess,
    error: hoisted.toastError,
    info: hoisted.toastInfo,
  }),
}));

vi.mock('../contexts/AuthContext', () => ({
  useAuth: () => ({
    userProfile: { role: 'dokter', full_name: 'drg. Sari' },
  }),
}));

vi.mock('jspdf', () => ({
  default: class MockJsPDF {
    constructor() {
      this.internal = {
        pageSize: {
          getWidth: () => 210,
          getHeight: () => 297,
        },
      };
      this.lastAutoTable = { finalY: 120 };
    }
    setFontSize() {}
    setFont() {}
    setDrawColor() {}
    setLineWidth() {}
    rect() {}
    line() {}
    addPage() {}
    getNumberOfPages() {
      return 1;
    }
    setPage() {}
    splitTextToSize(str) {
      return [String(str)];
    }
    text(val) {
      hoisted.pdfTextCalls.push(Array.isArray(val) ? val.join(' ') : String(val));
    }
    addImage(...args) {
      hoisted.pdfImageCalls.push(args);
    }
    save(filename) {
      hoisted.pdfSaveCalls.push(filename);
    }
  },
}));

vi.mock('jspdf-autotable', () => ({
  default: (doc, opts) => {
    hoisted.autoTableCalls.push(opts);
    doc.lastAutoTable = { finalY: 130 };
  },
}));

import { consentService } from '../services/consentService';
import { prescriptionService } from '../services/prescriptionService';
import ConsentFormModal from '../components/medical-record/ConsentFormModal';
import ConsentListItems from '../components/medical-record/ConsentListItems';
import ConsentStatusBadge from '../components/medical-record/ConsentStatusBadge';
import { generateConsentPdf } from '../utils/consentPdfGenerator';
import PrescriptionEntry from '../components/medical-record/PrescriptionEntry';
import { generatePrescriptionPdf } from '../utils/prescriptionPdfGenerator';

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

const drawSignature = (label, pointerId) => {
  const canvas = screen.getByLabelText(label);
  fireEvent.pointerDown(canvas, { clientX: 10, clientY: 10, pointerId });
  fireEvent.pointerUp(canvas, { clientX: 50, clientY: 50, pointerId });
};

describe('L13-5 · Informed Consent v3 (K-5)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    hoisted.pdfTextCalls.length = 0;
    hoisted.pdfImageCalls.length = 0;
    hoisted.pdfSaveCalls.length = 0;

    HTMLCanvasElement.prototype.getContext = vi.fn(() => mockCtx);
    HTMLCanvasElement.prototype.toDataURL = vi.fn(() => 'data:image/png;base64,iVBORw0KGgo=');
    HTMLCanvasElement.prototype.getBoundingClientRect = vi.fn(() => ({
      left: 0,
      top: 0,
      width: 320,
      height: 140,
      right: 320,
      bottom: 140,
    }));

    // Default mock untuk consent_templates
    hoisted.from.mockImplementation((table) => {
      if (table === 'consent_templates') {
        const chain = {
          select: vi.fn(() => chain),
          order: vi.fn(() => chain),
          eq: vi.fn(async () => ({
            data: [
              {
                id: 'tpl-cabut',
                clinic_id: null,
                title: 'Pencabutan Gigi',
                body_markdown: 'Penjelasan pencabutan gigi.',
                risks: ['Nyeri', 'Perdarahan'],
                alternatives: ['Perawatan saluran akar'],
              },
            ],
            error: null,
          })),
        };
        return chain;
      }
      return {};
    });

    hoisted.rpc.mockImplementation(async (fnName) => {
      if (fnName === 'simpan_consent_v2') {
        return {
          data: {
            id: 'cons-v3-1',
            versi: 3,
            keputusan: 'tolak',
            content_sha256: 'sha256_v3_tolak_001',
            signed_at: '2026-12-06T04:00:00Z',
            doctor_name: 'drg. Sari',
          },
          error: null,
        };
      }
      return { data: [], error: null };
    });
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('ConsentFormModal mode Menolak menolak submit bila konsekuensi kosong, lalu mengirim payload lengkap ke simpan_consent_v2', async () => {
    const onSaveSuccess = vi.fn();

    render(
      <ConsentFormModal
        patient={{ id: 'p-10', nama_lengkap: 'Siti Aminah' }}
        visit={{ id: 'v-10' }}
        userProfile={{ full_name: 'drg. Sari' }}
        onClose={vi.fn()}
        onSaveSuccess={onSaveSuccess}
      />
    );

    await waitFor(() => expect(screen.getByText(/Pencabutan Gigi/)).toBeInTheDocument());

    // Pilih mode Menolak
    fireEvent.click(screen.getByRole('radio', { name: 'Menolak' }));
    expect(screen.getByRole('heading', { name: /Penolakan Tindakan Kedokteran/i })).toBeInTheDocument();

    // Isi jenis tindakan, centang pernyataan wajib, tanda tangan pasien & dokter, tapi kosongkan konsekuensi
    fireEvent.change(screen.getByLabelText(/Jenis Tindakan/i), { target: { value: 'Pencabutan Gigi 36' } });
    const checkboxes = screen.getAllByRole('checkbox');
    fireEvent.click(checkboxes[0]);
    drawSignature('Tanda Tangan Pasien', 1);
    drawSignature('Tanda Tangan Dokter', 2);

    fireEvent.click(screen.getByRole('button', { name: /Simpan & Kunci Consent/i }));

    // Harus gagal validasi & tidak memanggil RPC
    expect(hoisted.rpc).not.toHaveBeenCalled();
    expect(screen.getByRole('alert')).toHaveTextContent(/Konsekuensi penolakan wajib diisi/i);

    // Isi konsekuensi, petugas pendamping, waktu penjelasan, dan Saksi 2
    fireEvent.change(screen.getByLabelText(/Konsekuensi Penolakan/i), {
      target: { value: 'Infeksi dapat menyebar dan nyeri berulang.' },
    });
    fireEvent.change(screen.getByLabelText(/Petugas Pendamping/i), {
      target: { value: 'Ns. Dewi' },
    });
    const pastTenMin = new Date(Date.now() - 10 * 60 * 1000);
    const pad = (n) => String(n).padStart(2, '0');
    const localPastVal = `${pastTenMin.getFullYear()}-${pad(pastTenMin.getMonth() + 1)}-${pad(pastTenMin.getDate())}T${pad(pastTenMin.getHours())}:${pad(pastTenMin.getMinutes())}`;
    fireEvent.change(screen.getByLabelText(/Waktu Penjelasan/i), {
      target: { value: localPastVal },
    });

    // Aktifkan Saksi 2: isi nama saja dulu -> harus gagal validasi
    fireEvent.click(screen.getByRole('button', { name: /Tambah Tanda Tangan Saksi 2/i }));
    fireEvent.change(screen.getByLabelText(/Nama Saksi 2/i), {
      target: { value: 'Ahmad (Suami)' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Simpan & Kunci Consent/i }));
    expect(hoisted.rpc).not.toHaveBeenCalled();
    expect(screen.getByRole('alert')).toHaveTextContent(/Saksi 2 harus diisi bersamaan/i);

    // Lengkapi tanda tangan Saksi 2
    drawSignature('Tanda Tangan Saksi 2', 3);

    fireEvent.click(screen.getByRole('button', { name: /Simpan & Kunci Consent/i }));

    await waitFor(() => expect(hoisted.rpc).toHaveBeenCalledWith('simpan_consent_v2', expect.any(Object)));
    const sent = hoisted.rpc.mock.calls[0][1].p;
    expect(sent.keputusan).toBe('tolak');
    expect(sent.konsekuensi).toBe('Infeksi dapat menyebar dan nyeri berulang.');
    expect(sent.petugas_pendamping).toBe('Ns. Dewi');
    expect(sent.dijelaskan_pada).toMatch(/^\d{4}-\d{2}-\d{2}T/);
    expect(sent.witness2_name).toBe('Ahmad (Suami)');
    expect(sent.witness2_signature_data).toMatch(/^data:image\/png;base64,/);
    expect(onSaveSuccess).toHaveBeenCalled();
  });

  it('ConsentListItems membedakan Setuju vs Menolak dan mendukung versi >= 2 (v2 & v3)', async () => {
    hoisted.rpc.mockResolvedValue({
      data: { versi: 3, utuh: true, content_sha256: 'hashv3' },
      error: null,
    });

    render(
      <ConsentListItems
        consents={[
          { id: 'c-3', treatment_type: 'Pencabutan Gigi', versi: 3, keputusan: 'tolak' },
          { id: 'c-2', treatment_type: 'PSA', versi: 2, keputusan: 'setuju' },
          { id: 'c-1', treatment_type: 'Scaling', versi: 1 },
        ]}
        clinicSettings={{ clinic_name: 'Klinik Dentiva' }}
      />
    );

    expect(screen.getByText('Menolak')).toBeInTheDocument();
    expect(screen.getAllByText('Setuju').length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText('v3')).toBeInTheDocument();
    expect(screen.getByText('v2')).toBeInTheDocument();

    // Kedua versi >= 2 (v3 dan v2) punya tombol Periksa keaslian; v1 tidak
    const verifyButtons = screen.getAllByRole('button', { name: /Periksa keaslian/i });
    expect(verifyButtons).toHaveLength(2);

    fireEvent.click(verifyButtons[0]);
    await waitFor(() => expect(screen.getByText('Utuh')).toBeInTheDocument());
  });

  it('ConsentStatusBadge membedakan secara visual keputusan Menolak vs Setuju dari ringkasan_consent_pasien', async () => {
    vi.spyOn(consentService, 'getConsentSummary').mockResolvedValueOnce({
      success: true,
      data: [
        {
          id: 'c-tolak',
          title: 'Penolakan Pencabutan',
          treatment_type: 'Pencabutan',
          versi: 3,
          keputusan: 'tolak',
          signed_at: '2026-12-06T03:00:00Z',
        },
      ],
    });

    const { rerender } = render(<ConsentStatusBadge patientId="p-tolak" />);
    await waitFor(() => {
      const badge = screen.getByText(/Penolakan · Consent: 1 ditandatangani/i);
      expect(badge).toBeInTheDocument();
      expect(badge).toHaveAttribute('data-keputusan', 'tolak');
    });

    vi.spyOn(consentService, 'getConsentSummary').mockResolvedValueOnce({
      success: true,
      data: [
        {
          id: 'c-setuju',
          title: 'Persetujuan Scaling',
          treatment_type: 'Scaling',
          versi: 3,
          keputusan: 'setuju',
          signed_at: '2026-12-06T04:00:00Z',
        },
      ],
    });

    rerender(<ConsentStatusBadge patientId="p-setuju" />);
    await waitFor(() => {
      const badgeText = screen.getByText(/Setuju · Consent: 1 ditandatangani/i);
      expect(badgeText).toBeInTheDocument();
    });
  });

  it('consentPdfGenerator mencetak judul "PENOLAKAN TINDAKAN KEDOKTERAN", kotak konsekuensi, petugas pendamping, waktu penjelasan, dan Saksi 2 untuk versi 3', () => {
    generateConsentPdf(
      {
        versi: 3,
        keputusan: 'tolak',
        title: 'Persetujuan Pencabutan Gigi',
        treatment_type: 'Pencabutan Gigi',
        patient_name: 'Siti Aminah',
        doctor_name: 'drg. Sari',
        petugas_pendamping: 'Ns. Dewi',
        dijelaskan_pada: '2026-12-06T02:30:00Z',
        konsekuensi: 'Abses dapat meluas ke jaringan sekitar.',
        signed_at: '2026-12-06T03:00:00Z',
        content_sha256: 'b'.repeat(64),
        signature_data: 'data:image/png;base64,AAA=',
        doctor_signature_data: 'data:image/png;base64,BBB=',
        witness_name: 'Ns. Dewi',
        witness_signature_data: 'data:image/png;base64,CCC=',
        witness2_name: 'Ahmad',
        witness2_signature_data: 'data:image/png;base64,DDD=',
        consent_content: {
          isi: 'Penjelasan prosedur.',
          risiko: ['Nyeri'],
          alternatif: ['Observasi'],
        },
      },
      { clinic_name: 'Klinik Gigi Sejahtera' }
    );

    const joined = hoisted.pdfTextCalls.join('\n');
    expect(joined).toContain('PENOLAKAN TINDAKAN KEDOKTERAN');
    expect(joined).toContain('Konsekuensi Penolakan:');
    expect(joined).toContain('Abses dapat meluas ke jaringan sekitar.');
    expect(joined).toContain('Petugas Pendamping');
    expect(joined).toContain('Ns. Dewi');
    expect(joined).toContain('Waktu Penjelasan');
    expect(joined).toContain('Saksi 2,');
    expect(joined).toContain('(Ahmad)');
    expect(hoisted.pdfImageCalls).toHaveLength(4);
  });
});

describe('L13-7 · Resep Terstruktur (K-7)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    hoisted.pdfTextCalls.length = 0;
    hoisted.pdfSaveCalls.length = 0;
    hoisted.autoTableCalls.length = 0;
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('prescriptionService.replaceVisitObat mengirim field terstruktur, mempertahankan status diberikan & diresepkan_pada, dan TIDAK mengirim nomor_resep', async () => {
    let insertedPayload = null;

    hoisted.from.mockImplementation((table) => {
      if (table === 'visit_obat') {
        return {
          delete: vi.fn(() => ({
            eq: vi.fn(async () => ({ error: null })),
          })),
          insert: vi.fn((rows) => {
            insertedPayload = rows;
            return {
              select: vi.fn(async () => ({ data: rows, error: null })),
            };
          }),
        };
      }
      return {};
    });

    const res = await prescriptionService.replaceVisitObat('visit-77', [
      {
        obat_id: 'obat-1',
        nama_obat: 'Amoksisilin 500 mg',
        dosis: '500',
        unit_dosis: 'mg',
        sediaan: 'tablet',
        rute: 'oral',
        frekuensi: '3×1',
        aturan_tambahan: 'sesudah makan',
        qty: 10,
        harga_satuan: 2500,
        status: 'diberikan',
        diresepkan_pada: '2026-12-05T08:15:00.000Z',
        nomor_resep: 'R-20261205-0001', // tidak boleh ikut terkirim!
      },
      {
        obat_id: 'obat-2',
        nama_obat: 'Parasetamol 500 mg',
        dosis: '500',
        unit_dosis: 'mg',
        sediaan: 'tablet',
        rute: 'oral',
        frekuensi: '3×1',
        aturan_tambahan: 'bila nyeri',
        qty: 10,
        harga_satuan: 1500,
      },
    ]);

    expect(res.success).toBe(true);
    expect(insertedPayload).toHaveLength(2);

    const first = insertedPayload[0];
    expect(first.sediaan).toBe('tablet');
    expect(first.rute).toBe('oral');
    expect(first.unit_dosis).toBe('mg');
    expect(first.aturan_tambahan).toBe('sesudah makan');
    expect(first.status).toBe('diberikan');
    expect(first.diresepkan_pada).toBe('2026-12-05T08:15:00.000Z');
    expect('nomor_resep' in first).toBe(false);

    const second = insertedPayload[1];
    expect(second.status).toBe('pending');
    expect(second.diresepkan_pada).toMatch(/^\d{4}-\d{2}-\d{2}T/);
    expect('nomor_resep' in second).toBe(false);
  });

  it('PrescriptionEntry menerapkan preset gigi yang bisa diubah, menonaktifkan input klinis untuk resepsionis, dan tombol Tandai sudah diberikan bekerja', async () => {
    vi.spyOn(prescriptionService, 'getActiveObat').mockResolvedValue({
      success: true,
      data: [
        { id: 'obat-amox', nama_obat: 'Amoksisilin 500 mg', satuan: 'tablet', harga_satuan: 2000 },
      ],
    });
    const tandaiSpy = vi.spyOn(prescriptionService, 'tandaiObatDiberikan').mockResolvedValue({
      success: true,
      data: { id: 'vo-1', status: 'diberikan' },
    });

    const onChangeDokter = vi.fn();
    const { rerender } = render(
      <PrescriptionEntry
        prescriptions={[]}
        onChange={onChangeDokter}
        role="dokter"
      />
    );

    await waitFor(() => expect(prescriptionService.getActiveObat).toHaveBeenCalled());

    // Klik preset Amoksisilin 500 mg
    fireEvent.click(screen.getByRole('button', { name: 'Amoksisilin 500 mg' }));
    expect(screen.getByLabelText('Dosis')).toHaveValue('500');
    expect(screen.getByLabelText('Unit Dosis')).toHaveValue('mg');
    expect(screen.getByLabelText('Sediaan')).toHaveValue('tablet');
    expect(screen.getByLabelText('Rute')).toHaveValue('oral');
    expect(screen.getByLabelText('Frekuensi')).toHaveValue('3×1');
    expect(screen.getByLabelText('Aturan Tambahan')).toHaveValue('sesudah makan');

    // Pengguna tetap bisa mengubah hasil preset sebelum menambah
    fireEvent.change(screen.getByLabelText('Aturan Tambahan'), { target: { value: 'habiskan sesudah makan' } });
    fireEvent.click(screen.getByRole('button', { name: /Tambah/i }));

    expect(onChangeDokter).toHaveBeenCalledTimes(1);
    const added = onChangeDokter.mock.calls[0][0][0];
    expect(added.sediaan).toBe('tablet');
    expect(added.rute).toBe('oral');
    expect(added.unit_dosis).toBe('mg');
    expect(added.aturan_tambahan).toBe('habiskan sesudah makan');
    expect(added.status).toBe('pending');

    // Render sebagai resepsionis dengan 1 item resep tersimpan
    const onChangeResep = vi.fn();
    rerender(
      <PrescriptionEntry
        prescriptions={[
          {
            id: 'vo-1',
            nama_obat: 'Amoksisilin 500 mg',
            dosis: '500',
            unit_dosis: 'mg',
            sediaan: 'tablet',
            rute: 'oral',
            frekuensi: '3×1',
            aturan_tambahan: 'sesudah makan',
            qty: 10,
            status: 'pending',
          },
        ]}
        onChange={onChangeResep}
        role="resepsionis"
      />
    );

    // Input klinis harus nonaktif untuk resepsionis
    expect(screen.getByLabelText('Dosis')).toBeDisabled();
    expect(screen.getByLabelText('Frekuensi')).toBeDisabled();
    expect(screen.getByLabelText('Sediaan')).toBeDisabled();
    expect(screen.getByLabelText('Rute')).toBeDisabled();
    expect(screen.getByLabelText('Unit Dosis')).toBeDisabled();
    expect(screen.getByLabelText('Aturan Tambahan')).toBeDisabled();

    // Tombol Tandai sudah diberikan tetap bisa diklik
    expect(screen.getByText('Menunggu')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Tandai sudah diberikan/i }));

    await waitFor(() => expect(tandaiSpy).toHaveBeenCalledWith('vo-1'));
    expect(onChangeResep).toHaveBeenCalledWith([
      expect.objectContaining({ id: 'vo-1', status: 'diberikan' }),
    ]);
  });

  it('prescriptionPdfGenerator mencetak Nomor Resep, BB/TB pasien, tanggal & jam diresepkan_pada, serta sediaan/rute/unit_dosis/aturan_tambahan', () => {
    generatePrescriptionPdf(
      {
        tanggal_kunjungan: '2026-12-06',
        nomor_resep: 'R-20261206-0042',
        diresepkan_pada: '2026-12-06T04:15:00Z',
        berat_badan: 62,
        tinggi_badan: 168,
        prescriptions: [
          {
            nama_obat: 'Amoksisilin',
            sediaan: 'tablet',
            rute: 'oral',
            dosis: '500',
            unit_dosis: 'mg',
            qty: 10,
            frekuensi: '3×1',
            aturan_tambahan: 'sesudah makan',
          },
        ],
      },
      { nama_lengkap: 'Budi Santoso', umur_tahun: 32, alamat: 'Jl. Melati No. 5' },
      { full_name: 'drg. Sari', noStr: 'STR-123', noSip: 'SIP-456' },
      { name: 'Klinik Gigi Dentiva', address: 'Jl. Sudirman 10', city: 'Jakarta' }
    );

    const joined = hoisted.pdfTextCalls.join('\n');
    expect(joined).toContain('No. Resep: R-20261206-0042');
    expect(joined).toContain('WIB');
    expect(joined).toContain('BB / TB');
    expect(joined).toContain('62 kg / 168 cm');

    expect(hoisted.autoTableCalls).toHaveLength(1);
    const row = hoisted.autoTableCalls[0].body[0];
    expect(row[1]).toContain('Amoksisilin');
    expect(row[1]).toContain('tablet');
    expect(row[2]).toBe('500 mg');
    expect(row[3]).toBe('oral');
    expect(row[5]).toContain('3×1');
    expect(row[5]).toContain('sesudah makan');

    // Lebar kolom No & Jumlah cukup agar header tidak terbungkus 2 baris
    expect(hoisted.autoTableCalls[0].columnStyles[0].cellWidth).toBeGreaterThanOrEqual(13);
    expect(hoisted.autoTableCalls[0].columnStyles[4].cellWidth).toBeGreaterThanOrEqual(21);
  });

  it('prescriptionPdfGenerator menampilkan tanggal saja bila kota kosong dan nomor telepon dokter di baris terpisah bawah nama dokter', () => {
    generatePrescriptionPdf(
      {
        tanggal_kunjungan: '2026-12-06',
        nomor_resep: 'R-20261206-0099',
        diresepkan_pada: '2026-12-06T04:41:00Z',
        prescriptions: [
          {
            nama_obat: 'Amoksisilin',
            sediaan: 'tablet',
            rute: 'oral',
            dosis: '500',
            unit_dosis: 'mg',
            qty: 10,
            frekuensi: '3×1',
          },
        ],
      },
      { nama_lengkap: 'Budi Santoso', umur_tahun: 32 },
      { full_name: 'drg. Sinta Maharani', no_telepon: '081200000002', noStr: 'STR-01' },
      { name: 'Klinik Gigi Senyum', address: 'Jl. Uji No. 10', phone: '081234567800', city: '' }
    );

    const joined = hoisted.pdfTextCalls.join('\n');
    expect(joined).toContain('Telp: 081200000002');
    expect(joined).not.toMatch(/Telp\.\s*081234567800,/);
    expect(joined).not.toContain('Kota, ');
    // Baris tanggal tidak diawali koma bila city kosong
    const wibLine = hoisted.pdfTextCalls.find((t) => String(t).includes('WIB'));
    expect(wibLine).toBeTruthy();
    expect(String(wibLine).startsWith(',')).toBe(false);
  });
});
