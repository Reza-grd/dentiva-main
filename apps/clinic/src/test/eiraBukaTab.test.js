import { describe, it, expect } from 'vitest';
import { guideReply, offerFor, pageInAnswer, PAGES } from '../utils/dentiGuide';
import { smallTalk } from '../utils/dentiMood';

const BAHAN = '/admin/costing?tab=gudang&sub=bahan';

// Jawaban AI asli dari percakapan pemilik 19 Des 2026 (Eira bilang "belum bisa membuka menu").
const JAWABAN_AI = `Halo! Fitur bahan ada di menu **Biaya & Modal** (khusus admin). Cara pakainya:

1. Buka **Biaya & Modal** di menu samping (bagian Keuangan).
2. Di bagian **Gudang** ada beberapa submenu:

* **Daftar Bahan**: lihat semua bahan, stok, dan stok minimum.
* **Stok Masuk**: catat pembelian atau penerimaan bahan.
* **Kartu Stok**: riwayat keluar-masuk satu bahan.
* **Stok Opname**: cocokkan stok sistem dengan hitung fisik.`;

describe('Eira membuka tab', () => {
  it('"tunjukkan fitur bahan" langsung membuka Gudang › Daftar Bahan', () => {
    for (const q of ['tunjukkan fitur bahan', 'tolong tunjukkan fitur bahan', 'buka daftar bahan', 'buka gudang', 'buka stok bahan']) {
      const r = guideReply(q, { role: 'admin' });
      expect(r?.action, q).toEqual({ type: 'navigate', to: BAHAN, label: 'Gudang › Daftar Bahan' });
    }
  });

  it('sapaan di depan perintah tetap dikenali', () => {
    const r = smallTalk('halo tolong tunjukkan fitur bahan', { role: 'admin' });
    expect(r?.action?.to).toBe(BAHAN);
  });

  it('tab-tab baru bisa dibuka langsung', () => {
    const kasus = {
      'buka stok masuk': '/admin/costing?tab=gudang&sub=masuk',
      'buka kartu stok': '/admin/costing?tab=gudang&sub=kartu',
      'buka stok opname': '/admin/costing?tab=gudang&sub=opname',
      'buka resep bahan': '/admin/costing?tab=resep&sub=bom',
      'buka profitabilitas': '/admin/costing?tab=resep&sub=profit',
      'buka biaya operasional': '/admin/costing?tab=operasional',
      'buka piutang': '/admin/laporan?tab=piutang',
      'buka laba rugi': '/admin/laporan?tab=laba-rugi-kpi',
      'buka laporan tahunan': '/admin/laporan?tab=tahunan',
      'buka sop recall': '/admin/pengaturan?tab=sop-recall',
      'buka aturan bonus': '/admin/penggajian?tab=bonus',
      'buka audit klinis': '/admin/audit-klinis',
    };
    for (const [q, to] of Object.entries(kasus)) expect(guideReply(q, { role: 'admin' })?.action?.to, q).toBe(to);
    expect(guideReply('buka piutang', { role: 'resepsionis' })?.action?.to).toBe('/resepsionis/pembayaran?tab=piutang');
    expect(guideReply('buka lab gigi', { role: 'dokter' })?.action?.to).toBe('/dokter/lab-gigi');
  });

  it('jawaban AI yang menyebut menu mendapat tombol "Buka …" ke tab paling rinci', () => {
    expect(pageInAnswer(JAWABAN_AI, 'admin')?.id).toBe('gudang');
    expect(offerFor('halo tolong tunjukkan fitur bahan', JAWABAN_AI, 'admin')).toEqual({ type: 'offer', to: BAHAN, label: 'Gudang › Daftar Bahan' });
    expect(offerFor('di mana catat pengeluaran?', 'Buka **Pengeluaran** lalu klik Tambah.', 'admin')?.to).toBe('/admin/pengeluaran');
    expect(offerFor('x', 'Lihat **Biaya & Modal → Resep & HPP → Profitabilitas**.', 'admin')?.to).toBe('/admin/costing?tab=resep&sub=profit');
  });

  it('pertanyaan data tanpa menu tidak diberi tombol asal-asalan', () => {
    expect(offerFor('berapa pendapatan bulan ini?', 'Pendapatan bulan ini **Rp 12.500.000** dari 40 kunjungan.', 'admin')).toBeNull();
  });

  it('pertanyaan yang menyebut stok tetap ditawari Daftar Bahan', () => {
    expect(offerFor('berapa stok lidocaine?', 'Stok **Lidocaine** tinggal 3 box.', 'admin')?.to).toBe(BAHAN);
  });

  it('setelah tawaran: "dimana" menyebut letaknya, "coba bukain" membuka', () => {
    const offer = { to: BAHAN, label: 'Gudang › Daftar Bahan' };
    const where = guideReply('dimana', { role: 'admin', offer });
    expect(where.reply).toContain('Biaya & Modal → Gudang → Daftar Bahan');
    expect(where.action).toEqual({ type: 'offer', ...offer });
    for (const q of ['coba bukain', 'tolong bukain', 'ya', 'buka']) {
      expect(guideReply(q, { role: 'admin', offer })?.action, q).toEqual({ type: 'navigate', ...offer });
    }
  });

  it('peran tidak berhak tetap ditolak dengan alasan', () => {
    const r = guideReply('buka daftar bahan', { role: 'resepsionis' });
    expect(r.intent).toBe('navdeny');
    expect(r.action).toBeUndefined();
  });

  it('pertanyaan data tentang stok tetap diteruskan ke AI', () => {
    expect(smallTalk('terima kasih, sekarang cek stok bahan')).toBeNull();
    expect(smallTalk('bahan apa yang stoknya menipis?', { role: 'admin' })).toBeNull();
  });

  it('setiap halaman punya letak (untuk jawaban "di mana")', () => {
    for (const p of PAGES) expect(p.where, p.id).toBeTruthy();
  });
});
