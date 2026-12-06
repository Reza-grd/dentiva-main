import jsPDF from 'jspdf';
import { format } from 'date-fns';
import { id } from 'date-fns/locale';

const formatWib = (iso) => {
  if (!iso) return '-';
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

function addImageSafe(doc, dataUrl, x, y, w, h) {
  if (!dataUrl) return;
  const formatType = dataUrl.startsWith('data:image/jpeg') ? 'JPEG' : 'PNG';
  try {
    doc.addImage(dataUrl, formatType, x, y, w, h);
  } catch (e) {
    console.error('Gagal menyisipkan gambar tanda tangan ke PDF:', e);
  }
}

function buildConsentV1(doc, consent, clinic) {
  const clinicName = clinic?.name || clinic?.clinic_name || 'Klinik Gigi';
  const clinicAddress = clinic?.address || clinic?.clinic_address || '';

  doc.setFontSize(18);
  doc.setFont('helvetica', 'bold');
  doc.text(clinicName, 105, 20, { align: 'center' });

  doc.setFontSize(10);
  doc.setFont('helvetica', 'normal');
  if (clinicAddress) doc.text(clinicAddress, 105, 26, { align: 'center' });
  if (clinic?.city) doc.text(clinic.city, 105, 31, { align: 'center' });

  doc.line(20, 35, 190, 35);

  doc.setFontSize(14);
  doc.setFont('helvetica', 'bold');
  doc.text((consent.title || 'INFORMED CONSENT').toUpperCase(), 105, 45, { align: 'center' });

  doc.setFontSize(11);
  doc.setFont('helvetica', 'normal');
  const textY = 60;
  doc.text('Yang bertanda tangan di bawah ini, menyatakan persetujuan terhadap tindakan medis:', 20, textY);

  doc.setFont('helvetica', 'bold');
  doc.text('Nama Pasien', 20, textY + 10);
  doc.text(`: ${consent.patient_name || '-'}`, 60, textY + 10);

  doc.text('Jenis Tindakan', 20, textY + 17);
  doc.text(`: ${consent.treatment_type || '-'}`, 60, textY + 17);

  doc.text('Dokter Penanggung Jawab', 20, textY + 24);
  doc.text(`: ${consent.doctor_name || '-'}`, 60, textY + 24);

  doc.setFont('helvetica', 'normal');
  const statement =
    'Dengan ini saya menyatakan bahwa saya telah menerima penjelasan lengkap mengenai tindakan medis tersebut di atas, termasuk risiko, komplikasi yang mungkin terjadi, serta alternatif tindakan lainnya. Saya menyetujui dilakukannya tindakan medis tersebut secara sadar dan tanpa paksaan dari pihak mana pun.';
  doc.text(doc.splitTextToSize(statement, 170), 20, textY + 38);

  const dateStr = format(new Date(consent.created_at || Date.now()), 'dd MMMM yyyy', { locale: id });
  const signY = textY + 70;
  doc.text(dateStr, 130, signY);
  doc.text('Dokter Pemeriksa,', 30, signY + 10);
  doc.text('Pasien,', 140, signY + 10);

  addImageSafe(doc, consent.signature_data, 130, signY + 15, 40, 20);

  doc.setFont('helvetica', 'bold');
  doc.text(`(${consent.doctor_name || 'Dokter'})`, 30, signY + 45);
  doc.text(`(${consent.patient_name || 'Pasien'})`, 140, signY + 45);
}

function buildConsentV2(doc, consent, clinic) {
  const clinicName = clinic?.name || clinic?.clinic_name || 'Klinik Gigi';
  const clinicAddress = clinic?.address || clinic?.clinic_address || '';
  const content = consent.consent_content || {};

  let y = 18;
  const ensureSpace = (needed = 16) => {
    if (y + needed > 270) {
      doc.addPage();
      y = 18;
    }
  };

  // Identitas klinik
  doc.setFontSize(16);
  doc.setFont('helvetica', 'bold');
  doc.text(clinicName, 105, y, { align: 'center' });
  y += 6;

  doc.setFontSize(9.5);
  doc.setFont('helvetica', 'normal');
  if (clinicAddress) {
    const addrLines = doc.splitTextToSize(clinicAddress, 160);
    doc.text(addrLines, 105, y, { align: 'center' });
    y += addrLines.length * 4.5;
  }
  if (clinic?.city) {
    doc.text(clinic.city, 105, y, { align: 'center' });
    y += 5;
  }

  doc.line(18, y, 192, y);
  y += 8;

  // Judul dokumen
  const isTolak = consent.keputusan === 'tolak';
  doc.setFontSize(13);
  doc.setFont('helvetica', 'bold');
  const docTitle = isTolak
    ? 'PENOLAKAN TINDAKAN KEDOKTERAN'
    : (consent.title || 'PERSETUJUAN TINDAKAN MEDIS').toUpperCase();
  doc.text(docTitle, 105, y, { align: 'center' });
  y += 8;

  // Metadata pasien & tindakan
  doc.setFontSize(10);
  const rows = [
    ['Keputusan', isTolak ? 'Menolak Tindakan Kedokteran' : 'Menyetujui Tindakan Kedokteran'],
    ['Nama Pasien', consent.patient_name || '-'],
    ['Jenis Tindakan', consent.treatment_type || '-'],
    ...(content.gigi ? [['Nomor Gigi', String(content.gigi)]] : []),
    ['Dokter Penanggung Jawab', consent.doctor_name || '-'],
    ...(consent.petugas_pendamping ? [['Petugas Pendamping', String(consent.petugas_pendamping)]] : []),
    ...(consent.dijelaskan_pada ? [['Waktu Penjelasan', formatWib(consent.dijelaskan_pada)]] : []),
    [
      'Penanda Tangan',
      consent.signer_role && consent.signer_role !== 'pasien'
        ? `${consent.signer_name || '-'} (${consent.signer_role}${consent.signer_relation ? ` — ${consent.signer_relation}` : ''})`
        : `${consent.patient_name || '-'} (Pasien sendiri)`,
    ],
    ['Waktu Tanda Tangan', formatWib(consent.signed_at || consent.created_at)],
    [
      'Izin Dokumentasi/Publikasi Foto',
      consent.photo_publication_consent ? 'Diizinkan (tanpa identitas pribadi)' : 'Tidak diizinkan',
    ],
  ];

  for (const [label, val] of rows) {
    ensureSpace(8);
    doc.setFont('helvetica', 'bold');
    doc.text(label, 18, y);
    doc.setFont('helvetica', 'normal');
    const wrapped = doc.splitTextToSize(`: ${val}`, 120);
    doc.text(wrapped, 72, y);
    y += Math.max(wrapped.length * 5, 6);
  }

  y += 3;

  // Kotak Konsekuensi Penolakan (wajib untuk keputusan 'tolak')
  if (isTolak && consent.konsekuensi) {
    const konsLines = doc.splitTextToSize(String(consent.konsekuensi), 166);
    const boxHeight = Math.max(konsLines.length * 4.8 + 12, 18);
    ensureSpace(boxHeight + 6);
    if (typeof doc.setDrawColor === 'function') doc.setDrawColor(180, 40, 40);
    if (typeof doc.rect === 'function') {
      doc.rect(18, y - 2, 174, boxHeight);
    } else {
      doc.line(18, y - 2, 192, y - 2);
      doc.line(18, y - 2 + boxHeight, 192, y - 2 + boxHeight);
    }
    if (typeof doc.setDrawColor === 'function') doc.setDrawColor(0);
    doc.setFont('helvetica', 'bold');
    doc.text('Konsekuensi Penolakan:', 22, y + 4);
    doc.setFont('helvetica', 'normal');
    doc.text(konsLines, 22, y + 9.5);
    y += boxHeight + 4;
  }

  // Isi penjelasan
  if (content.isi) {
    ensureSpace(14);
    doc.setFont('helvetica', 'bold');
    doc.text('Penjelasan Tindakan:', 18, y);
    y += 5;
    doc.setFont('helvetica', 'normal');
    const lines = doc.splitTextToSize(String(content.isi), 174);
    doc.text(lines, 18, y);
    y += lines.length * 4.8 + 3;
  }

  // Risiko
  if (Array.isArray(content.risiko) && content.risiko.length > 0) {
    ensureSpace(14);
    doc.setFont('helvetica', 'bold');
    doc.text('Risiko & Komplikasi yang Dijelaskan:', 18, y);
    y += 5;
    doc.setFont('helvetica', 'normal');
    for (const item of content.risiko) {
      const lines = doc.splitTextToSize(`• ${item}`, 170);
      ensureSpace(lines.length * 4.8 + 2);
      doc.text(lines, 21, y);
      y += lines.length * 4.8;
    }
    y += 3;
  }

  // Alternatif
  if (Array.isArray(content.alternatif) && content.alternatif.length > 0) {
    ensureSpace(14);
    doc.setFont('helvetica', 'bold');
    doc.text('Alternatif Tindakan:', 18, y);
    y += 5;
    doc.setFont('helvetica', 'normal');
    for (const item of content.alternatif) {
      const lines = doc.splitTextToSize(`• ${item}`, 170);
      ensureSpace(lines.length * 4.8 + 2);
      doc.text(lines, 21, y);
      y += lines.length * 4.8;
    }
    y += 3;
  }

  // Pernyataan persetujuan / penolakan
  const defaultStmt = isTolak
    ? ['Saya menolak dilakukannya tindakan kedokteran tersebut secara sadar setelah menerima penjelasan lengkap mengenai konsekuensinya.']
    : ['Saya menyetujui tindakan medis tersebut secara sadar setelah menerima penjelasan lengkap.'];
  const statements = Array.isArray(content.pernyataan) && content.pernyataan.length > 0
    ? content.pernyataan
    : defaultStmt;
  ensureSpace(14);
  doc.setFont('helvetica', 'bold');
  doc.text(isTolak ? 'Pernyataan Penolakan:' : 'Pernyataan Persetujuan:', 18, y);
  y += 5;
  doc.setFont('helvetica', 'normal');
  const stmtLines = doc.splitTextToSize(statements.join(' '), 174);
  doc.text(stmtLines, 18, y);
  y += stmtLines.length * 4.8 + 6;

  // Kotak tanda tangan (2, 3, atau 4 kolom: Dokter, Pasien/Wali, Saksi 1, Saksi 2)
  const hasWitness1 = Boolean(consent.witness_name && consent.witness_signature_data);
  const hasWitness2 = Boolean(consent.witness2_name && consent.witness2_signature_data);
  const signerLabel = consent.signer_role && consent.signer_role !== 'pasien' ? 'Wali / Keluarga,' : 'Pasien,';
  const signerNameDisplay = consent.signer_role && consent.signer_role !== 'pasien'
    ? consent.signer_name
    : consent.patient_name;

  const baseCols = [
    { label: 'Dokter Pemeriksa,', name: consent.doctor_name || 'Dokter', sig: consent.doctor_signature_data },
    { label: signerLabel, name: signerNameDisplay, sig: consent.signature_data },
  ];
  const witnessCols = [
    ...(hasWitness1
      ? [{ label: hasWitness2 ? 'Saksi 1,' : 'Saksi,', name: consent.witness_name, sig: consent.witness_signature_data }]
      : []),
    ...(hasWitness2
      ? [{ label: 'Saksi 2,', name: consent.witness2_name, sig: consent.witness2_signature_data }]
      : []),
  ];

  const renderSignatureRow = (rowCols) => {
    ensureSpace(44);
    const xPositions = rowCols.length === 3 ? [18, 78, 138] : [25, 120];
    doc.setFontSize(9.5);
    rowCols.forEach((col, idx) => {
      const x = xPositions[idx] ?? 25;
      doc.setFont('helvetica', 'normal');
      doc.text(col.label, x, y);
      addImageSafe(doc, col.sig, x, y + 3, 46, 22);
      doc.setFont('helvetica', 'bold');
      doc.text(`(${col.name || '-'})`, x, y + 31);
    });
    y += 38;
  };

  if (witnessCols.length === 2) {
    renderSignatureRow(baseCols);
    renderSignatureRow(witnessCols);
  } else {
    renderSignatureRow([...baseCols, ...witnessCols]);
  }

  // Kaki halaman: hash SHA-256 lengkap + instruksi verifikasi
  const pageCount = doc.getNumberOfPages();
  doc.setPage(pageCount);
  doc.setDrawColor(200);
  doc.line(18, 274, 192, 274);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.5);
  doc.text(`SHA-256: ${consent.content_sha256 || '-'}`, 18, 279);
  doc.text('Verifikasi di Dentiva: Rekam Medis -> Consent -> Periksa keaslian', 18, 284);
}

/**
 * Bangun instance jsPDF untuk Informed Consent (v1, v2, atau v3).
 * Diekspor terpisah agar mudah diuji unit.
 */
export function buildConsentPdfDocument(consent, clinic) {
  const doc = new jsPDF();
  if (Number(consent?.versi) >= 2 || consent?.content_sha256) {
    buildConsentV2(doc, consent, clinic);
  } else {
    buildConsentV1(doc, consent, clinic);
  }
  return doc;
}

export const generateConsentPdf = (consent, clinic) => {
  const doc = buildConsentPdfDocument(consent, clinic);
  const ts = consent?.signed_at || consent?.created_at || Date.now();
  const safeName = (consent?.patient_name || 'Pasien').replace(/[^A-Za-z0-9_-]+/g, '_');
  doc.save(`Informed_Consent_${safeName}_${format(new Date(ts), 'yyyyMMdd')}.pdf`);
};
