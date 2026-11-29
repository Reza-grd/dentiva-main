import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import {
  STAFF_CATEGORY_LABELS,
  COMPENSATION_SCHEME_LABELS,
  MODAL_DEDUCTION_MODE_LABELS,
  PAYROLL_STATUS_LABELS,
  formatRupiahPayroll,
  formatPeriodeBulan,
  formatTarifFee,
  getFeeBasisLabel,
} from '../services/payrollService.js';

function sanitizeFileSlug(text) {
  return String(text || 'staf')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '') || 'staf';
}

function formatTanggalSingkat(dateStr) {
  if (!dateStr) return '-';
  const d = new Date(`${String(dateStr).slice(0, 10)}T00:00:00`);
  if (Number.isNaN(d.getTime())) return String(dateStr);
  return d.toLocaleDateString('id-ID', { day: '2-digit', month: 'short', year: 'numeric' });
}

/**
 * Render satu halaman (atau lebih jika tabel rincian panjang) slip gaji untuk 1 staf ke dokumen jsPDF.
 * Tidak pernah menyertakan data pasien (nama/NIK/diagnosis).
 */
function renderSlipStafKeDoc(doc, { item, details = [], run = {}, clinic = {}, profil = null }) {
  const pageWidth = doc.internal.pageSize.getWidth();
  const margin = 14;
  let y = 16;

  // Kop klinik
  const namaKlinik = clinic?.nama_klinik || clinic?.clinic_name || 'KLINIK GIGI DENTIVA';
  const alamatKlinik = clinic?.alamat || clinic?.clinic_address || '';
  const telpKlinik = clinic?.no_telepon || clinic?.clinic_phone || '';

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(14);
  doc.setTextColor(15, 76, 129);
  doc.text(namaKlinik.toUpperCase(), margin, y);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(90, 100, 115);
  const subKop = [alamatKlinik, telpKlinik].filter(Boolean).join('  |  ');
  if (subKop) {
    y += 5;
    doc.text(subKop, margin, y);
  }

  // Judul & status kanan atas
  const statusText = PAYROLL_STATUS_LABELS[run?.status] || 'Draf';
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.setTextColor(20, 30, 45);
  doc.text('SLIP GAJI & FEE STAF', pageWidth - margin, 16, { align: 'right' });

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(90, 100, 115);
  doc.text(
    `Periode: ${formatPeriodeBulan(run?.period_month)}  •  Status: ${statusText}`,
    pageWidth - margin,
    21,
    { align: 'right' }
  );
  doc.text(getFeeBasisLabel(profil || item), pageWidth - margin, 26, { align: 'right' });

  y = Math.max(y + 6, 30);
  doc.setDrawColor(210, 218, 226);
  doc.setLineWidth(0.4);
  doc.line(margin, y, pageWidth - margin, y);

  // Identitas staf
  y += 6;
  const namaStaf = item?.staff_name_snapshot || '-';
  const kategoriStaf =
    STAFF_CATEGORY_LABELS[item?.staff_category_snapshot] || item?.staff_category_snapshot || '-';
  const skemaStaf =
    COMPENSATION_SCHEME_LABELS[item?.compensation_scheme_snapshot] ||
    item?.compensation_scheme_snapshot ||
    '-';

  autoTable(doc, {
    startY: y,
    theme: 'plain',
    styles: { fontSize: 9, cellPadding: 1.5, textColor: [30, 41, 59] },
    columnStyles: {
      0: { cellWidth: 36, fontStyle: 'bold', textColor: [71, 85, 105] },
      1: { cellWidth: 56 },
      2: { cellWidth: 36, fontStyle: 'bold', textColor: [71, 85, 105] },
      3: { cellWidth: 'auto' },
    },
    body: [
      ['Nama Staf', namaStaf, 'Periode', formatPeriodeBulan(run?.period_month)],
      ['Kategori', kategoriStaf, 'Status Periode', statusText],
      ['Skema Kompensasi', skemaStaf, 'Kunjungan / Tindakan', `${item?.patient_count ?? 0} pasien / ${item?.treatment_count ?? 0} tindakan`],
    ],
  });

  y = (doc.lastAutoTable?.finalY || y + 18) + 6;

  // Komponen Gaji & Fee
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.setTextColor(15, 23, 42);
  doc.text('Ringkasan Komponen Pembayaran', margin, y);
  y += 3;

  const komponenRows = [
    ['Gaji Pokok', formatRupiahPayroll(item?.base_salary_idr)],
    ['Tunjangan Tetap', formatRupiahPayroll(item?.fixed_allowance_idr)],
    [
      item?.threshold_reached === false
        ? 'Total Fee Tindakan / Pasien (Ambang omzet belum tercapai)'
        : 'Total Fee Tindakan / Pasien',
      formatRupiahPayroll(item?.total_fee_idr),
    ],
    ['Bonus Manual', formatRupiahPayroll(item?.manual_bonus_idr)],
    ['Potongan Manual', `- ${formatRupiahPayroll(item?.manual_deduction_idr)}`],
  ];

  autoTable(doc, {
    startY: y,
    theme: 'grid',
    head: [['Komponen', 'Nominal']],
    body: komponenRows,
    foot: [['TOTAL DIBAYARKAN', formatRupiahPayroll(item?.net_payout_idr)]],
    headStyles: { fillColor: [15, 76, 129], textColor: 255, fontSize: 9, fontStyle: 'bold' },
    bodyStyles: { fontSize: 9, textColor: [30, 41, 59] },
    footStyles: {
      fillColor: [241, 245, 249],
      textColor: [15, 23, 42],
      fontSize: 10,
      fontStyle: 'bold',
    },
    columnStyles: {
      0: { cellWidth: 'auto' },
      1: { cellWidth: 50, halign: 'right' },
    },
  });

  y = (doc.lastAutoTable?.finalY || y + 40) + 7;

  // Catatan slip (jika ada)
  if (item?.notes) {
    doc.setFont('helvetica', 'italic');
    doc.setFontSize(8.5);
    doc.setTextColor(71, 85, 105);
    doc.text(`Catatan: ${item.notes}`, margin, y, { maxWidth: pageWidth - margin * 2 });
    y += 7;
  }

  // Rincian Fee per Tindakan (TANPA data pasien)
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.setTextColor(15, 23, 42);
  doc.text('Rincian Fee per Tindakan (Tanpa Data Pasien)', margin, y);
  y += 3;

  if (!details || details.length === 0) {
    y += 4;
    doc.setFont('helvetica', 'italic');
    doc.setFontSize(8.5);
    doc.setTextColor(100, 116, 139);
    doc.text('Tidak ada rincian fee tindakan pada periode ini.', margin, y);
    y += 6;
  } else {
    const detailRows = details.map((d) => [
      formatTanggalSingkat(d.visit_date),
      d.treatment_name || '-',
      String(d.quantity ?? 1),
      formatRupiahPayroll(d.harga_jual_net_idr),
      formatRupiahPayroll(d.biaya_bahan_idr),
      formatRupiahPayroll(d.biaya_lab_idr),
      formatRupiahPayroll(d.biaya_overhead_idr),
      formatRupiahPayroll(d.basis_fee_idr),
      d.modal_mode_applied
        ? MODAL_DEDUCTION_MODE_LABELS[d.modal_mode_applied] || d.modal_mode_applied
        : '-',
      formatTarifFee(d.fee_type_applied, d.fee_rate_applied),
      formatRupiahPayroll(d.fee_amount_idr),
    ]);

    autoTable(doc, {
      startY: y,
      theme: 'striped',
      head: [[
        'Tanggal',
        'Tindakan',
        'Qty',
        'Harga Net',
        'Bahan',
        'Lab',
        'Overhead',
        'Basis',
        'Mode',
        'Tarif',
        'Fee',
      ]],
      body: detailRows,
      headStyles: { fillColor: [30, 64, 104], textColor: 255, fontSize: 7, fontStyle: 'bold' },
      bodyStyles: { fontSize: 7, textColor: [30, 41, 59] },
      columnStyles: {
        2: { halign: 'center' },
        3: { halign: 'right' },
        4: { halign: 'right' },
        5: { halign: 'right' },
        6: { halign: 'right' },
        7: { halign: 'right' },
        10: { halign: 'right', fontStyle: 'bold' },
      },
      margin: { left: margin, right: margin },
    });
    y = (doc.lastAutoTable?.finalY || y + 20) + 6;
  }

  // Footer
  const footerY = Math.min(y + 4, doc.internal.pageSize.getHeight() - 12);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.5);
  doc.setTextColor(120, 130, 145);
  doc.text(
    `Dicetak pada ${new Date().toLocaleString('id-ID')} • Dokumen ini hanya berisi ringkasan kompensasi dan tidak memuat data pasien.`,
    margin,
    footerY
  );
}

/**
 * Buat dokumen PDF slip gaji untuk 1 staf.
 */
export function buatSlipGajiPdf({ item, details = [], run = {}, clinic = {}, profil = null }) {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  renderSlipStafKeDoc(doc, { item, details, run, clinic, profil });
  return doc;
}

/**
 * Buat dan langsung unduh PDF slip gaji 1 staf.
 */
export function unduhSlipGajiPdf({ item, details = [], run = {}, clinic = {}, profil = null }) {
  const doc = buatSlipGajiPdf({ item, details, run, clinic, profil });
  const ym = String(run?.period_month || 'periode').slice(0, 7);
  const slug = sanitizeFileSlug(item?.staff_name_snapshot);
  doc.save(`Slip-Gaji-${slug}-${ym}.pdf`);
  return doc;
}

/**
 * Buat dokumen PDF gabungan seluruh staf dalam 1 periode (1 staf mulai halaman baru).
 */
export function buatSlipGajiSemuaPdf({ items = [], detailsByItem = {}, run = {}, clinic = {} }) {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  if (!items.length) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(10);
    doc.text('Belum ada slip gaji pada periode ini.', 14, 20);
    return doc;
  }
  items.forEach((item, idx) => {
    if (idx > 0) doc.addPage();
    renderSlipStafKeDoc(doc, {
      item,
      details: detailsByItem[item.id] || [],
      run,
      clinic,
    });
  });
  return doc;
}

/**
 * Buat dan langsung unduh PDF slip gaji semua staf dalam 1 periode.
 */
export function unduhSlipGajiSemuaPdf({ items = [], detailsByItem = {}, run = {}, clinic = {} }) {
  const doc = buatSlipGajiSemuaPdf({ items, detailsByItem, run, clinic });
  const ym = String(run?.period_month || 'periode').slice(0, 7);
  doc.save(`Slip-Gaji-Semua-${ym}.pdf`);
  return doc;
}
