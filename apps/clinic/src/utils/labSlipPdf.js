import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import { PROSTHESIS_TYPES, LAB_STATUS_LABELS } from '../services/dentalLabService';

/**
 * Ubah nama lengkap pasien menjadi inisial saja (mis. "Budi Santoso" -> "B.S.").
 * Mencegah kebocoran identitas lengkap pasien ke pihak lab eksternal.
 */
export function inisialPasien(namaLengkap = '') {
  const parts = String(namaLengkap || '')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) return '-';
  return parts.map((p) => `${p[0].toUpperCase()}.`).join('');
}

function labelProtesa(value) {
  return PROSTHESIS_TYPES.find((p) => p.value === value)?.label || value || '-';
}

function formatTanggalId(iso) {
  if (!iso) return '-';
  try {
    return new Date(iso).toLocaleDateString('id-ID', {
      day: '2-digit',
      month: 'long',
      year: 'numeric',
    });
  } catch {
    return String(iso);
  }
}

/**
 * Normalisasi nomor telepon lab untuk tautan wa.me (hanya digit, 0xxx -> 62xxx).
 */
export function normalisasiNomorLabWa(phone = '') {
  const digits = String(phone || '').replace(/\D/g, '');
  if (!digits) return '';
  if (digits.startsWith('0')) return `62${digits.slice(1)}`;
  return digits;
}

/**
 * Susun tautan wa.me manual ke lab gigi (tanpa nama pasien).
 * Mengembalikan null bila nomor telepon lab belum diisi.
 */
export function buatTautanWaLab(order, klinikInfo = {}) {
  const phoneDigits = normalisasiNomorLabWa(order?.lab?.phone || order?.lab_phone || '');
  if (!phoneDigits) return null;

  const klinik = (klinikInfo?.clinic_name || klinikInfo?.nama || 'Klinik Gigi').trim();
  const gigi = Array.isArray(order?.tooth_numbers) && order.tooth_numbers.length > 0
    ? order.tooth_numbers.join(', ')
    : '-';
  const noRm = order?.patient?.no_rm || '-';
  const inisial = inisialPasien(order?.patient?.nama_lengkap);

  const lines = [
    `Halo ${order?.lab?.name || 'Tim Lab Gigi'},`,
    `Order Lab Baru dari *${klinik}*`,
    `• No. Order: ${order?.order_number || '-'}`,
    `• Pasien: ${inisial} (No. RM: ${noRm})`,
    `• Jenis Protesa: ${labelProtesa(order?.prosthesis_type)}`,
    `• Nomor Gigi (FDI): ${gigi}`,
    `• Material: ${order?.material || '-'}`,
    `• Shade: ${order?.shade_guide || '-'}`,
    `• Perkiraan Siap: ${formatTanggalId(order?.estimated_ready_date)}`,
  ];
  if (order?.instructions) {
    lines.push(`• Instruksi: ${order.instructions}`);
  }
  lines.push('Surat Order Lab (PDF) terlampir. Mohon konfirmasi penerimaan. Terima kasih.');

  return `https://wa.me/${phoneDigits}?text=${encodeURIComponent(lines.join('\n'))}`;
}

/**
 * Bangun dokumen jsPDF Surat Order Lab (A4) tanpa identitas lengkap/NIK/alamat/diagnosis pasien.
 */
export function buatSuratOrderLabPdf(order, klinikInfo = {}) {
  const doc = new jsPDF({ unit: 'mm', format: 'a4' });
  const klinikNama = (klinikInfo?.clinic_name || klinikInfo?.nama || 'Dentiva Dental Clinic').trim();
  const klinikAlamat = (klinikInfo?.clinic_address || klinikInfo?.alamat || '').trim();
  const klinikTelp = (klinikInfo?.clinic_phone || klinikInfo?.phone || '').trim();

  // Kop Klinik
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(15);
  doc.text(klinikNama, 14, 18);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  let y = 24;
  if (klinikAlamat) {
    doc.text(klinikAlamat, 14, y);
    y += 5;
  }
  if (klinikTelp) {
    doc.text(`Telp: ${klinikTelp}`, 14, y);
    y += 5;
  }

  doc.setDrawColor(20, 184, 166);
  doc.setLineWidth(0.7);
  doc.line(14, y + 1, 196, y + 1);
  y += 9;

  // Judul Dokumen
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13);
  doc.text('SURAT ORDER LABORATORIUM GIGI', 105, y, { align: 'center' });
  y += 8;

  const inisial = inisialPasien(order?.patient?.nama_lengkap);
  const noRm = order?.patient?.no_rm || '-';
  const dokterNama = order?.doctor?.full_name || '-';
  const labNama = order?.lab?.name || '-';
  const labKontak = [order?.lab?.contact_person, order?.lab?.phone].filter(Boolean).join(' • ') || '-';

  // Tabel Identitas Order
  autoTable(doc, {
    startY: y,
    theme: 'grid',
    styles: { fontSize: 9, cellPadding: 2.5 },
    headStyles: { fillColor: [15, 118, 110], textColor: 255 },
    head: [['Informasi Order', 'Detail']],
    body: [
      ['Nomor Order', order?.order_number || '-'],
      ['Tanggal Order', formatTanggalId(order?.created_at || new Date().toISOString())],
      ['Status', LAB_STATUS_LABELS[order?.status] || order?.status || 'Draf'],
      ['Dokter Penanggung Jawab', dokterNama],
      ['Laboratorium Mitra', `${labNama} (${labKontak})`],
      ['Identitas Pasien (Anonim)', `${inisial} — No. RM: ${noRm}`],
      ['Perkiraan Siap', formatTanggalId(order?.estimated_ready_date)],
    ],
    columnStyles: { 0: { fontStyle: 'bold', cellWidth: 58 } },
  });

  const specStartY = (doc.lastAutoTable?.finalY || y + 55) + 8;
  const gigi = Array.isArray(order?.tooth_numbers) && order.tooth_numbers.length > 0
    ? order.tooth_numbers.join(', ')
    : 'Tidak spesifik (rahang penuh / alat lepasan)';

  // Tabel Spesifikasi Teknis
  autoTable(doc, {
    startY: specStartY,
    theme: 'grid',
    styles: { fontSize: 9, cellPadding: 3 },
    headStyles: { fillColor: [30, 58, 95], textColor: 255 },
    head: [['Spesifikasi Teknis', 'Keterangan']],
    body: [
      ['Jenis Protesa', labelProtesa(order?.prosthesis_type)],
      ['Nomor Gigi (FDI)', gigi],
      ['Material', order?.material || '-'],
      ['Shade / Warna', order?.shade_guide || '-'],
      ['Instruksi Khusus Teknisi', order?.instructions || '-'],
    ],
    columnStyles: { 0: { fontStyle: 'bold', cellWidth: 58 } },
  });

  // Tanda Tangan Dokter (teks)
  const signY = Math.min(250, (doc.lastAutoTable?.finalY || 180) + 18);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.text('Dokter Pemesan,', 140, signY);
  doc.line(135, signY + 18, 190, signY + 18);
  doc.setFont('helvetica', 'bold');
  doc.text(dokterNama, 162.5, signY + 23, { align: 'center' });

  // Footer privasi
  doc.setFont('helvetica', 'italic');
  doc.setFontSize(8);
  doc.setTextColor(110);
  doc.text(
    'Dokumen ini hanya memuat inisial & No. RM pasien demi kerahasiaan rekam medis.',
    14,
    285
  );

  return doc;
}

export function unduhSuratOrderLabPdf(order, klinikInfo = {}) {
  const doc = buatSuratOrderLabPdf(order, klinikInfo);
  const safeNo = (order?.order_number || 'ORDER-LAB').replace(/[^A-Za-z0-9_-]/g, '_');
  doc.save(`Surat-Order-Lab-${safeNo}.pdf`);
  return doc;
}
