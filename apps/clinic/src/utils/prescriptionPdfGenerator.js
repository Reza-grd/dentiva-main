import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import { parseDateLocal } from './dateUtils';

const formatDateTimeWib = (iso) => {
  if (!iso) return null;
  try {
    return `${new Date(iso).toLocaleString('id-ID', {
      timeZone: 'Asia/Jakarta',
      day: '2-digit',
      month: 'long',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    })} WIB`;
  } catch {
    return String(iso);
  }
};

const formatDosisWithUnit = (dosis, unitDosis) => {
  const d = String(dosis || '').trim();
  const u = String(unitDosis || '').trim();
  if (!d && !u) return '-';
  if (!u) return d;
  if (!d) return u;
  if (d.toLowerCase().endsWith(u.toLowerCase())) return d;
  return `${d} ${u}`;
};

/**
 * Bangun instance jsPDF untuk Resep Dokter (K-7).
 * Diekspor terpisah agar mudah diuji unit.
 *
 * @param {Object} visit - Visit object (prescriptions, tanggal_kunjungan, nomor_resep, diresepkan_pada, berat_badan/tinggi_badan)
 * @param {Object} patient - Patient object (nama_lengkap, umur_tahun, alamat, berat_badan/tinggi_badan)
 * @param {Object} doctor - Doctor object (full_name, noStr, noSip)
 * @param {Object} clinic - Clinic settings object (name, address, phone, city)
 */
export const buildPrescriptionPdfDocument = (visit, patient, doctor, clinic) => {
  const doc = new jsPDF();
  const pageWidth = doc.internal?.pageSize?.getWidth ? doc.internal.pageSize.getWidth() : 210;
  const prescriptions = visit?.prescriptions || [];

  const nomorResep =
    visit?.nomor_resep ||
    prescriptions.find((p) => p?.nomor_resep)?.nomor_resep ||
    null;

  const diresepkanPada =
    visit?.diresepkan_pada ||
    prescriptions.find((p) => p?.diresepkan_pada)?.diresepkan_pada ||
    null;

  // --- Header: Clinic Info ---
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(18);
  doc.text(clinic?.name || 'Klinik Gigi', pageWidth / 2, 20, { align: 'center' });

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  doc.text(clinic?.address || 'Jl. Raya Kesehatan No. 123, Kota', pageWidth / 2, 26, { align: 'center' });
  doc.text(`Telp/WA: ${clinic?.phone || '0812-3456-7890'}`, pageWidth / 2, 31, { align: 'center' });

  // Draw separator line
  doc.setLineWidth(0.5);
  doc.line(20, 35, pageWidth - 20, 35);

  // --- Doctor Info ---
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.text(doctor?.full_name || 'Dokter', 20, 45);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  let docY = 50;
  const doctorPhone = String(doctor?.no_telepon || doctor?.phone || '').trim();
  if (doctorPhone) {
    doc.text(`Telp: ${doctorPhone}`, 20, docY);
    docY += 5;
  }
  if (doctor?.noStr) {
    doc.text(`No. STR: ${doctor.noStr}`, 20, docY);
    docY += 5;
  }
  if (doctor?.noSip) {
    doc.text(`No. SIP: ${doctor.noSip}`, 20, docY);
    docY += 5;
  }

  // --- Location, Date & Time, Nomor Resep (Right aligned) ---
  const today = visit?.tanggal_kunjungan ? parseDateLocal(visit.tanggal_kunjungan) : new Date();
  const dateStr = today.toLocaleDateString('id-ID', { year: 'numeric', month: 'long', day: 'numeric' });
  const dateTimeStr = diresepkanPada ? formatDateTimeWib(diresepkanPada) : dateStr;
  const cityClean = String(clinic?.city || clinic?.kota || clinic?.kabupaten || '').trim();
  const dateLine = cityClean ? `${cityClean}, ${dateTimeStr}` : dateTimeStr;
  doc.text(dateLine, pageWidth - 20, 45, { align: 'right' });

  if (nomorResep) {
    doc.setFont('helvetica', 'bold');
    doc.text(`No. Resep: ${nomorResep}`, pageWidth - 20, 51, { align: 'right' });
    doc.setFont('helvetica', 'normal');
  }

  // --- Rx Symbol ---
  doc.setFont('times', 'bolditalic');
  doc.setFontSize(28);
  doc.text('R/', 20, 70);

  // --- Prescription Table ---
  if (prescriptions.length === 0) {
    doc.setFont('helvetica', 'italic');
    doc.setFontSize(10);
    doc.text('Tidak ada obat yang diresepkan.', 35, 70);
  } else {
    const tableData = prescriptions.map((p, idx) => {
      const namaSediaan = p.sediaan ? `${p.nama_obat} (${p.sediaan})` : p.nama_obat;
      const dosisFormatted = formatDosisWithUnit(p.dosis, p.unit_dosis);
      const ruteStr = p.rute || '-';
      const aturanParts = [p.frekuensi, p.aturan_tambahan].filter(Boolean);
      const aturanFormatted = aturanParts.length > 0 ? aturanParts.join(' — ') : '-';
      return [
        idx + 1,
        namaSediaan,
        dosisFormatted,
        ruteStr,
        p.qty != null ? String(p.qty) : '-',
        aturanFormatted,
      ];
    });

    autoTable(doc, {
      startY: 75,
      margin: { left: 20, right: 20 },
      head: [['No', 'Nama Obat & Sediaan', 'Dosis', 'Rute', 'Jumlah', 'Aturan Pakai']],
      body: tableData,
      theme: 'grid',
      styles: {
        font: 'helvetica',
        fontSize: 9.5,
        cellPadding: 3,
      },
      headStyles: {
        fillColor: [66, 139, 202],
        textColor: 255,
        fontStyle: 'bold',
      },
      columnStyles: {
        0: { cellWidth: 13, halign: 'center' }, // No (1 baris pada A4/A5)
        1: { cellWidth: 'auto' }, // Nama Obat & Sediaan
        2: { cellWidth: 24 }, // Dosis
        3: { cellWidth: 19 }, // Rute
        4: { cellWidth: 21, halign: 'center' }, // Jumlah (1 baris pada A4/A5)
        5: { cellWidth: 42 }, // Aturan Pakai
      },
    });
  }

  // --- Footer: Patient Info & Signature ---
  const finalY = doc.lastAutoTable ? doc.lastAutoTable.finalY + 20 : 100;

  // Draw separator before patient info
  doc.setLineWidth(0.2);
  doc.line(20, finalY, pageWidth - 20, finalY);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);

  // Patient Info Block
  let infoY = finalY + 10;
  doc.text('Pro', 20, infoY);
  doc.text(':', 38, infoY);
  doc.text(patient?.nama_lengkap || '-', 43, infoY);

  infoY += 5;
  doc.text('Umur', 20, infoY);
  doc.text(':', 38, infoY);
  const ageStr = patient?.umur_tahun != null ? `${patient.umur_tahun} th` : '-';
  doc.text(ageStr, 43, infoY);

  const bb = visit?.berat_badan ?? visit?.bb ?? patient?.berat_badan ?? patient?.bb ?? null;
  const tb = visit?.tinggi_badan ?? visit?.tb ?? patient?.tinggi_badan ?? patient?.tb ?? null;
  if ((bb !== null && bb !== '') || (tb !== null && tb !== '')) {
    infoY += 5;
    doc.text('BB / TB', 20, infoY);
    doc.text(':', 38, infoY);
    const bbStr = bb !== null && bb !== '' ? `${bb} kg` : '-';
    const tbStr = tb !== null && tb !== '' ? `${tb} cm` : '-';
    doc.text(`${bbStr} / ${tbStr}`, 43, infoY);
  }

  infoY += 5;
  doc.text('Alamat', 20, infoY);
  doc.text(':', 38, infoY);
  const splitAddress = doc.splitTextToSize(patient?.alamat || '-', pageWidth / 2);
  doc.text(splitAddress, 43, infoY);

  // Signature Block
  const sigY = finalY + 10;
  doc.text('Dokter Pemeriksa,', pageWidth - 20, sigY, { align: 'right' });

  doc.setFont('helvetica', 'bold');
  doc.text(`( ${doctor?.full_name || '_______________________'} )`, pageWidth - 20, sigY + 25, { align: 'right' });

  return { doc, dateStr };
};

/**
 * Generate a PDF prescription (Resep Dokter)
 *
 * @param {Object} visit - Visit object (must include prescriptions array and tanggal_kunjungan)
 * @param {Object} patient - Patient object (nama_lengkap, umur_tahun/bulan, alamat, berat_badan, tinggi_badan)
 * @param {Object} doctor - Doctor object (full_name, noStr, noSip)
 * @param {Object} clinic - Clinic settings object (name, address, phone, city)
 */
export const generatePrescriptionPdf = (visit, patient, doctor, clinic) => {
  const { doc, dateStr } = buildPrescriptionPdfDocument(visit, patient, doctor, clinic);
  const patientNameSafe = (patient?.nama_lengkap || 'Pasien').replace(/[^a-z0-9]/gi, '_').toLowerCase();
  doc.save(`Resep_${patientNameSafe}_${dateStr.replace(/ /g, '')}.pdf`);
};
