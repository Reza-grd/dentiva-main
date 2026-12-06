import jsPDF from 'jspdf';
import { format } from 'date-fns';
import { id as idLocale } from 'date-fns/locale';

export const GENERAL_CONSENT_ITEMS = [
  {
    key: 'ketentuan_pembayaran',
    label: 'Ketentuan Pembayaran & Tarif Pelayanan',
    deskripsi: 'Telah menerima dan memahami ketentuan pembayaran, estimasi biaya, serta tarif pelayanan di klinik.',
  },
  {
    key: 'hak_kewajiban',
    label: 'Hak dan Kewajiban Pasien',
    deskripsi: 'Telah menerima dan memahami penjelasan mengenai hak serta kewajiban pasien selama perawatan.',
  },
  {
    key: 'tata_tertib',
    label: 'Tata Tertib Klinik',
    deskripsi: 'Bersedia mematuhi tata tertib, jadwal kunjungan, dan peraturan pelayanan yang berlaku di klinik.',
  },
  {
    key: 'kebutuhan_penerjemah',
    label: 'Kebutuhan Penerjemah Bahasa',
    deskripsi: 'Memerlukan bantuan penerjemah bahasa selama proses pemeriksaan dan perawatan.',
  },
  {
    key: 'kebutuhan_rohaniawan',
    label: 'Kebutuhan Pendampingan Rohaniawan',
    deskripsi: 'Memerlukan pendampingan rohaniawan atau fasilitas ibadah khusus selama pelayanan.',
  },
  {
    key: 'pelepasan_info_penjamin',
    label: 'Pelepasan Informasi ke Penjamin / Asuransi / BPJS',
    deskripsi: 'Menyetujui pelepasan informasi medis yang relevan kepada penjamin/asuransi/BPJS untuk keperluan klaim.',
  },
  {
    key: 'pelepasan_info_fasyankes_rujukan',
    label: 'Pelepasan Informasi ke Fasyankes Rujukan',
    deskripsi: 'Menyetujui pelepasan informasi medis kepada fasilitas pelayanan kesehatan rujukan bila diperlukan.',
  },
];

export const HUBUNGAN_LABELS = {
  diri_sendiri: 'Diri Sendiri',
  orang_tua: 'Orang Tua',
  suami_istri: 'Suami / Istri',
  anak: 'Anak',
  wali: 'Wali',
  lainnya: 'Lainnya',
};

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
  if (!dataUrl || typeof dataUrl !== 'string') return;
  const formatType = dataUrl.startsWith('data:image/jpeg') ? 'JPEG' : 'PNG';
  try {
    doc.addImage(dataUrl, formatType, x, y, w, h);
  } catch (e) {
    console.error('Gagal menyisipkan tanda tangan General Consent ke PDF:', e);
  }
}

/**
 * Bangun instance jsPDF untuk Persetujuan Umum (General Consent) sesuai KMK 1423/2022.
 * Diekspor terpisah agar mudah diuji unit.
 */
export function buildGeneralConsentPdfDocument(consent, patient = {}, clinic = {}) {
  const doc = new jsPDF();
  const clinicName = clinic?.clinic_name || clinic?.name || 'Klinik Gigi';
  const clinicAddress = clinic?.clinic_address || clinic?.address || '';
  const clinicPhone = clinic?.clinic_phone || clinic?.phone || '';

  let y = 16;
  const ensureSpace = (needed = 16) => {
    if (y + needed > 272) {
      doc.addPage();
      y = 18;
    }
  };

  // Kop Klinik
  doc.setFontSize(15);
  doc.setFont('helvetica', 'bold');
  doc.text(clinicName, 105, y, { align: 'center' });
  y += 5.5;

  doc.setFontSize(9);
  doc.setFont('helvetica', 'normal');
  if (clinicAddress) {
    const addrLines = doc.splitTextToSize(clinicAddress, 165);
    doc.text(addrLines, 105, y, { align: 'center' });
    y += addrLines.length * 4.2;
  }
  if (clinicPhone) {
    doc.text(`Telp: ${clinicPhone}`, 105, y, { align: 'center' });
    y += 4.5;
  }

  doc.setDrawColor(140);
  doc.line(18, y, 192, y);
  y += 7;

  // Judul Dokumen
  doc.setFontSize(12.5);
  doc.setFont('helvetica', 'bold');
  doc.text('PERSETUJUAN UMUM (GENERAL CONSENT)', 105, y, { align: 'center' });
  y += 5;
  doc.setFontSize(8.5);
  doc.setFont('helvetica', 'normal');
  doc.text('Pelayanan Rawat Jalan — KMK No. HK.01.07/MENKES/1423/2022', 105, y, { align: 'center' });
  y += 8;

  // Identitas Pasien & Penanggung Jawab
  const hubLabel = HUBUNGAN_LABELS[consent?.penanggung_jawab_hubungan] || consent?.penanggung_jawab_hubungan || '-';
  const metaRows = [
    ['Nama Pasien', patient?.nama_lengkap || consent?.patient_name || '-'],
    ['No. Rekam Medis', patient?.no_rm || '-'],
    ['Penanggung Jawab', `${consent?.penanggung_jawab_nama || '-'} (${hubLabel})`],
    ['Petugas Penerima', consent?.petugas_nama || '-'],
    ['Waktu Persetujuan', formatWib(consent?.signed_at || consent?.created_at)],
  ];

  doc.setFontSize(9.5);
  for (const [label, val] of metaRows) {
    ensureSpace(7);
    doc.setFont('helvetica', 'bold');
    doc.text(label, 18, y);
    doc.setFont('helvetica', 'normal');
    const wrapped = doc.splitTextToSize(`: ${val}`, 124);
    doc.text(wrapped, 66, y);
    y += Math.max(wrapped.length * 4.6, 5.5);
  }

  y += 3;

  // Pernyataan Pengantar
  ensureSpace(16);
  doc.setFontSize(9);
  doc.setFont('helvetica', 'normal');
  const intro =
    'Saya yang bertanda tangan di bawah ini menyatakan telah menerima penjelasan umum mengenai pelayanan rawat jalan di klinik gigi ini, dan memberikan persetujuan/pernyataan atas butir-butir berikut secara sadar tanpa paksaan:';
  const introLines = doc.splitTextToSize(intro, 174);
  doc.text(introLines, 18, y);
  y += introLines.length * 4.4 + 4;

  // 7 Butir Persetujuan Umum
  doc.setFontSize(9.5);
  doc.setFont('helvetica', 'bold');
  doc.text('Butir Pernyataan Persetujuan Umum', 18, y);
  doc.text('Jawaban', 175, y, { align: 'right' });
  y += 2;
  doc.setDrawColor(190);
  doc.line(18, y, 192, y);
  y += 5;

  GENERAL_CONSENT_ITEMS.forEach((item, idx) => {
    const val = consent?.[item.key];
    const jawaban = val === true ? 'Ya' : val === false ? 'Tidak' : '-';
    const descLines = doc.splitTextToSize(`${idx + 1}. ${item.label} — ${item.deskripsi}`, 148);
    ensureSpace(descLines.length * 4.3 + 3);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.8);
    doc.text(descLines, 18, y);
    doc.setFont('helvetica', 'bold');
    doc.text(jawaban, 188, y, { align: 'right' });
    y += descLines.length * 4.3 + 2.2;
  });

  y += 3;

  // Daftar Keluarga yang Boleh Diberi Informasi Medis
  const keluarga = Array.isArray(consent?.keluarga_boleh_diberi_info)
    ? consent.keluarga_boleh_diberi_info.filter((k) => k && (k.nama || k.hubungan))
    : [];
  ensureSpace(16);
  doc.setFontSize(9.5);
  doc.setFont('helvetica', 'bold');
  doc.text('Pihak Keluarga yang Diizinkan Menerima Informasi Medis:', 18, y);
  y += 5;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  if (keluarga.length === 0) {
    doc.text('- Tidak ada pihak keluarga tambahan yang didaftarkan.', 20, y);
    y += 5.5;
  } else {
    keluarga.forEach((k, i) => {
      ensureSpace(6);
      doc.text(`${i + 1}. ${k.nama || '-'}${k.hubungan ? ` (${k.hubungan})` : ''}`, 20, y);
      y += 4.8;
    });
  }

  y += 7;

  // Kolom Tanda Tangan
  ensureSpace(46);
  const tglCetak = format(new Date(consent?.signed_at || consent?.created_at || Date.now()), 'dd MMMM yyyy', {
    locale: idLocale,
  });
  doc.setFontSize(9);
  doc.setFont('helvetica', 'normal');
  doc.text(`Tanggal: ${tglCetak}`, 18, y);
  y += 6;

  const cols = [
    {
      label: 'Pasien / Penanggung Jawab,',
      name: consent?.penanggung_jawab_nama || patient?.nama_lengkap || '-',
      sig: consent?.ttd_penanggung_jawab,
      x: 24,
    },
    {
      label: 'Petugas Klinik,',
      name: consent?.petugas_nama || '-',
      sig: consent?.ttd_petugas,
      x: 122,
    },
  ];

  for (const col of cols) {
    doc.setFont('helvetica', 'normal');
    doc.text(col.label, col.x, y);
    addImageSafe(doc, col.sig, col.x, y + 3, 50, 22);
    doc.setFont('helvetica', 'bold');
    doc.text(`(${col.name})`, col.x, y + 31);
  }

  // Kaki Halaman
  const pageCount = doc.getNumberOfPages();
  doc.setPage(pageCount);
  doc.setDrawColor(210);
  doc.line(18, 278, 192, 278);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.5);
  doc.text(
    `Dokumen Persetujuan Umum Elektronik · ${consent?.content_sha256 ? `SHA-256: ${consent.content_sha256}` : 'Tercatat di Dentiva'}`,
    18,
    283
  );

  return doc;
}

export function generateGeneralConsentPdf(consent, patient = {}, clinic = {}) {
  const doc = buildGeneralConsentPdfDocument(consent, patient, clinic);
  const ts = consent?.signed_at || consent?.created_at || Date.now();
  const safeName = (patient?.nama_lengkap || consent?.penanggung_jawab_nama || 'Pasien').replace(
    /[^A-Za-z0-9_-]+/g,
    '_'
  );
  doc.save(`General_Consent_${safeName}_${format(new Date(ts), 'yyyyMMdd')}.pdf`);
}
