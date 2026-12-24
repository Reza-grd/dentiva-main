/**
 * Takaran bahan per tindakan (bawaan Dentiva, "periksa dulu"): perkiraan pemakaian wajar untuk satu kali tindakan.
 * Klinik mengubahnya kapan saja di Biaya & Modal → Resep & HPP → Resep Bahan.
 * Isi: kode tindakan → [kode bahan, jumlah dalam satuan dasar]. Bahan yang tidak dipilih klinik dilewati.
 */
const DASAR = [['SKP-001', 2], ['SKP-002', 2], ['SKP-003', 1], ['SKP-004', 1]];
const KERING = [['SKP-005', 1], ['SKP-006', 4]];
const TAMBAL = [...DASAR, ...KERING, ['SKP-008', 2], ['TMB-003', 0.1], ['TMB-004', 0.2], ['TMB-008', 1], ['TMB-009', 1]];
const BIUS = [['BDM-001', 1], ['BDM-003', 1], ['BDM-004', 2]];
const CABUT = [...DASAR, ...BIUS, ['SKP-007', 3], ['SKP-006', 2]];
const STERIL = [['BDM-008', 2], ['BDM-006', 1], ['BDM-005', 1], ['BDM-007', 50], ['SKP-007', 10], ['SKP-005', 1]];
const BEDAH = [...DASAR, ['BDM-001', 2], ['BDM-003', 1], ['BDM-004', 5], ...STERIL];
const SALURAN = [...DASAR, ...KERING, ['PSA-001', 10], ['PSA-002', 6], ['TMB-007', 0.5]];
const CETAK = [...DASAR, ['CTK-001', 30], ['CTK-002', 100]];

export const TAKARAN_BAWAAN = {
  'PMR-001': DASAR,
  'RAD-001': [['SKP-001', 1], ['SKP-013', 1]],
  'RAD-002': [['SKP-001', 1]],
  'PRV-001': [...DASAR, ['SKP-005', 1], ['SKP-006', 2], ['SKP-012', 2]],
  'RST-001': [...TAMBAL, ['TMB-001', 0.3]],
  'RST-002': [...TAMBAL, ['TMB-001', 0.5], ['TMB-002', 0.1]],
  'RST-003': [...DASAR, ...KERING, ['TMB-005', 0.4], ['TMB-008', 1], ['TMB-009', 1]],
  'RST-004': [...CETAK, ['SKP-006', 4], ['CTK-004', 0.5], ['TMB-009', 1]],
  'ANK-001': [...DASAR, ...KERING, ['TMB-011', 2]],
  'ANK-002': [...DASAR, ...KERING, ['SKP-008', 1], ['TMB-004', 0.1], ['TMB-010', 0.1]],
  'ANK-003': [...DASAR, ...KERING, ['TMB-005', 0.3], ['TMB-009', 1]],
  'EKS-001': [...DASAR, ['BDM-002', 0.3], ['BDM-004', 2], ['SKP-007', 2], ['SKP-006', 2]],
  'EKS-002': CABUT,
  'END-001': [...SALURAN, ['PSA-005', 1], ['PSA-006', 0.1]],
  'END-002': [...DASAR, ...KERING, ['PSA-008', 0.1], ['TMB-007', 0.5]],
  'END-003': [...SALURAN, ['PSA-006', 0.1]],
  'PER-001': [...DASAR, ...BIUS, ['SKP-007', 5], ['SKP-005', 1]],
  'PER-002': [...DASAR, ...BIUS, ['SKP-007', 4], ['SKP-005', 1]],
  'BDH-001': [...BEDAH],
  'BDH-002': [...BEDAH],
  'BDH-003': [...DASAR, ...BIUS, ['BDM-007', 20], ['SKP-007', 5]],
  'BDH-004': [...BEDAH],
  'BDH-005': [...BEDAH],
  'PRS-001': [...CETAK, ['CTK-004', 0.5], ['TMB-009', 1]],
  'PRS-002': [...CETAK, ['CTK-004', 0.5], ['TMB-009', 1]],
  'PRS-003': [...CETAK, ['TMB-009', 1]],
  'PRS-004': [...DASAR, ['CTK-001', 60], ['CTK-002', 200], ['TMB-009', 2]],
  'EST-001': [...DASAR, ...KERING, ['TMB-012', 3], ['TMB-013', 1]],
  'EST-002': [...TAMBAL, ['TMB-001', 0.6]],
  'EST-003': [...CETAK, ['TMB-003', 0.1], ['TMB-004', 0.2], ['CTK-004', 0.3]],
  'ORT-001': [...DASAR, ...KERING, ['BHL-001', 1], ['BHL-002', 2], ['BHL-003', 20], ['BHL-005', 4], ['BHL-006', 1], ['TMB-004', 1]],
  'ORT-002': [...DASAR, ['BHL-003', 20], ['SKP-006', 2]],
  'ORT-003': [...DASAR, ['SKP-005', 1], ['SKP-012', 2]],
  'ORT-004': [...CETAK],
  'ORT-005': [...DASAR, ...KERING, ['TMB-004', 0.1], ['BHL-006', 0.1], ['BHL-003', 1]],
  'IMP-001': DASAR,
  'IMP-002': [...BEDAH, ['BDM-010', 1], ['BDM-011', 1]],
  'IMP-003': [...DASAR, ['CTK-001', 30], ['CTK-004', 0.5], ['TMB-009', 1]],
};
