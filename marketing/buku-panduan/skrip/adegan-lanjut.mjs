import { buatDb } from "./data-klinik.mjs";
const id = (g, n) => `${g}-0000-4000-8000-${String(n).padStart(12, "0")}`;
/** Adegan gambar layar bab 1, 3, 4, 6–10 (manajer, resepsionis, halaman publik). */
export async function lanjutan({ sesi, ambil, bagian, dialog, tombol, jeda, kunjungi, PASIEN, hal }) {
  const p = () => hal(), m = () => p().locator("main"), T = (x, n = 0) => m().getByText(x, { exact: true }).nth(n), dg = (x, n = 0) => p().getByText(x, { exact: true }).nth(n);
  const R = { role: "resepsionis", lebar: 1160, tinggi: 1500 }, M = { role: "admin", lebar: 1160, tinggi: 1500 };
  const isi = () => p().locator("main > div").first();
  const alamat = () => p().evaluate(() => { const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT); let n; while ((n = w.nextNode())) n.textContent = n.textContent.replaceAll("http://127.0.0.1:4173", "https://app.dentiva.id"); document.querySelectorAll("input").forEach((i) => { if (i.value.includes("127.0.0.1")) i.value = i.value.replace("http://127.0.0.1:4173", "https://app.dentiva.id"); }); });
  const kolom = (label, n = 0) => p().locator(`xpath=(//label[contains(normalize-space(.),"${label}")]/following::*[self::input or self::select or self::textarea][1])[${n + 1}]`);

  /* ── Umum ── */
  await sesi("u-masuk", { role: null, lebar: 1160, tinggi: 800 }, async () => {
    await p().goto("http://127.0.0.1:4173/login"); await jeda(2500);
    const k = p().getByText("Masuk ke Dentiva").locator("xpath=ancestor::*[contains(@class,'rounded')][1]");
    await p().getByPlaceholder("nama@email.com").fill("resepsionis@kliniksenyum.example");
    await ambil("u-masuk", { isi: k, pad: 22, penanda: [[p().getByText("Lupa password?"), "atas"], [p().getByRole("button", { name: "Masuk", exact: true }), "kiri", 40], [p().getByText("Unduh aplikasi desktop"), "kiri"]] });
    await p().locator("input[type=password]").fill("salah-ketik"); await p().getByRole("button", { name: "Masuk", exact: true }).click(); await jeda(1500);
    await ambil("u-masuk-galat", { isi: k, pad: 22 });
  });
  await sesi("u-atas", { ...R, tinggi: 640, eira: true }, async () => {
    await kunjungi(p(), "/resepsionis"); await jeda(900);
    await ambil("u-atas", { penanda: [[p().getByRole("link", { name: "Data Pasien" }), "kanan"], [p().getByPlaceholder("Cari pasien...").first(), "kanan", 30], [p().locator("header button").filter({ has: p().locator("svg.lucide-bell") }).first(), "pojok"], [p().getByText("Maya Lestari").first(), "atas", 0, 4], [p().getByRole("button", { name: /Buka Eira/ }), "kiri", 4]] });
    await p().getByText("Maya Lestari").first().click(); await jeda(500);
    await ambil("u-menu", {});
    await p().keyboard.press("Escape");
  });

  /* ── Resepsionis ── */
  await sesi("r-beranda", R, async () => {
    await kunjungi(p(), "/resepsionis"); await jeda(1200);
    await ambil("r-beranda", { isi: isi(), tinggi: 1030, penanda: [[tombol(/Buka Kasir|Tutup Kasir/), "pojok"], [tombol("Tambah Kunjungan"), "pojok"], [T("Belum Lunas"), "kanan"], [T("Antrean Langsung"), "kanan"], [T("Pembayaran Belum Lunas"), "kanan"]] });
  });
  await sesi("r-daftar", { ...R, tinggi: 2000 }, async () => {
    await kunjungi(p(), "/pasien/daftar"); await jeda(800);
    await p().getByPlaceholder("Nama lengkap sesuai KTP").fill("Nadia Permata");
    await ambil("r-daftar-1", { isi: isi(), tinggi: 716, penanda: [[T("Pasien Lama"), "kanan", 14], [T("Identitas & Jaminan"), "kiri", -30], [m().getByText(/^Jenis Identitas/).first(), "kanan"], [m().getByText(/^NIK \(Nomor/).first(), "kanan"]] });
    await kolom("Jenis Identitas").selectOption({ label: "Lainnya" }); await jeda(300);
    await kolom("Nomor Identitas").fill("KARTU-CONTOH-01");
    await kolom("Jenis Kelamin").selectOption({ label: "Perempuan" });
    await kolom("No. WhatsApp").fill("081200000041");
    await ambil("r-daftar-wa", { isi: await bagian("Kontak & Jaminan Kesehatan", 160), penanda: [[m().getByText(/^No\. WhatsApp/).first(), "kanan"], [m().getByText(/^Pasien setuju menerima/).first(), "atas", -200]] });
    await tombol(/Lanjutkan/).click(); await jeda(900);
    await ambil("r-daftar-2", { isi: isi(), penanda: [[tombol("Daftar Pasien"), "pojok"], [tombol(/Daftar & Jadwalkan/), "pojok"]] });
    await tombol(/Daftar & Jadwalkan/).click(); await jeda(1800); await tombol("Nanti").click(); await jeda(1000);
    await p().locator("[name=jam_kunjungan]").fill("14:30"); await p().locator("[name=dokter_id]").selectOption({ index: 1 }); await jeda(900);
    await ambil("r-daftar-3", { isi: isi(), penanda: [[p().locator("[name=jam_kunjungan]"), "atas"], [p().locator("[name=dokter_id]"), "atas"], [tombol(/Simpan Jadwal/), "pojok"]] });
    await tombol(/Simpan Jadwal/).click(); await jeda(1500); await p().screenshot({ path: "../_mentah/_lihat-3c.png" });
    await ambil("r-daftar-sukses", { isi: await dialog("Pasien Berhasil Dijadwalkan") });
  });
  await sesi("r-lama", R, async () => {
    await kunjungi(p(), "/pasien/daftar"); await jeda(600); await T("Pasien Lama").click(); await jeda(400);
    await p().getByPlaceholder(/Masukkan Nama, No. RM/).fill("Dewi"); await jeda(1200);
    await ambil("r-lama-cari", { isi: isi(), tinggi: 420 });
    await tombol("Pilih").click(); await jeda(700);
    await ambil("r-lama", { isi: isi(), penanda: [[T("Pasien Terpilih").or(m().getByText("Pasien Terpilih")).first(), "kanan"], [m().getByText("Jadwal Kunjungan Baru").first(), "kanan"], [tombol("Jadwalkan Kunjungan"), "pojok"]] });
  });
  await sesi("r-ganda", { ...R, tinggi: 2000 }, async () => {
    await kunjungi(p(), `/pasien/${PASIEN.SITI.id}`); await jeda(1200);
    await ambil("r-detail", { isi: isi(), tinggi: 560, penanda: [[tombol("Edit Data"), "pojok"], [T("Isi General Consent"), "kanan", 8], [tombol("Jadwalkan Kunjungan Ulang"), "kiri", 18], [T("Persetujuan SatuSehat"), "kanan"]] });
    await ambil("r-satusehat", { isi: await bagian("Integrasi SATUSEHAT", 150), penanda: [[T("Belum Sinkron"), "kanan"], [T("Persetujuan SatuSehat"), "kanan"], [T("Sinkronkan ke SatuSehat"), "kanan"]] });
    await T("Isi General Consent").click(); await jeda(1000);
    await p().screenshot({ path: "../_mentah/_lihat-gc.png" });
    await ambil("r-gc", { isi: await dialog("Persetujuan Umum (General Consent)"), pad: 0, penanda: [[p().getByText("Butir Persetujuan Umum").first(), "kanan"], [p().getByText(/^Nama Penanggung Jawab/).first(), "kanan"], [p().getByText(/^Tanda Tangan Pasien/).first(), "kanan"], [tombol("Simpan & Cetak"), "pojok"]] });
  });
  await sesi("r-pasien", { ...R, tinggi: 1000 }, async () => {
    await kunjungi(p(), "/pasien"); await jeda(900);
    await ambil("r-pasien", { isi: isi(), penanda: [[tombol("Impor Excel"), "pojok"], [m().getByPlaceholder(/Cari nama, No. RM/), "kiri", 18, -22], [m().locator("tbody tr").first().getByRole("button").first(), "atas"]] });
  });
  await sesi("r-kunjungan", { ...R, tinggi: 1000 }, async () => {
    await kunjungi(p(), "/resepsionis/kunjungan"); await jeda(900);
    await ambil("r-kunjungan", { isi: isi(), tinggi: 478, penanda: [[T("Pencarian"), "kanan"], [T("Status Bayar"), "kanan"], [T("Belum Ditagih"), "kiri", 6, -14]] });
  });
  await sesi("r-jadwal", R, async () => {
    await kunjungi(p(), "/resepsionis/jadwal"); await jeda(1000);
    await ambil("r-jadwal", { isi: isi(), tinggi: 800, penanda: [[m().getByText("Rab", { exact: true }).first(), "kiri", -4], [m().locator("select").first(), "atas"], [m().getByText(/slot tersedia/).first(), "atas"], [m().getByRole("button", { name: /Batalkan/ }).first(), "pojok"]] });
  });
  await sesi("r-recall", { ...R, tinggi: 1000 }, async () => {
    await kunjungi(p(), "/resepsionis/recall"); await jeda(900);
    await ambil("r-recall", { isi: isi(), penanda: [[m().getByText(/^Jatuh tempo/).nth(1), "atas"], [m().getByText("Kirim WA").first(), "kiri"], [tombol("Pasien bisa"), "atas", 6], [tombol("Sudah dijadwalkan"), "kiri", 6], [tombol("Tidak jadi"), "kanan", -8]] });
  });
  await sesi("r-booking", { ...R, tinggi: 900 }, async () => {
    await kunjungi(p(), "/booking-requests"); await jeda(900);
    await ambil("r-booking", { isi: isi(), penanda: [[m().getByText(/^Bentrok: dokter/), "kanan"], [m().getByRole("button", { name: /^ ?Konfirmasi/ }).first(), "kiri", 4], [p().getByRole("button", { name: "Tolak", exact: true }).first(), "atas", 6]] });
    await tombol("Dikonfirmasi").click(); await jeda(900);
    await ambil("r-booking-ok", { isi: isi(), penanda: [[m().getByText("Kabari via WA").first(), "atas"], [m().getByText("Daftarkan pasien").first(), "atas"]] });
  });
  await sesi("p-booking", { role: null, lebar: 390, tinggi: 860 }, async () => {
    await p().goto("http://127.0.0.1:4173/booking/klinik-senyum-sehat"); await jeda(2500);
    const s = p().locator("select"); await s.nth(0).selectOption({ index: 1 }); await jeda(300); await s.nth(1).selectOption({ index: 1 }); await jeda(300); await s.nth(2).selectOption({ index: 2 });
    await p().locator("input[type=text],input:not([type])").first().fill("Nadia Permata"); await p().locator("input[type=tel]").fill("081200000041").catch(() => {});
    await p().locator("textarea").fill("Ingin membersihkan karang gigi"); await p().locator("input[type=checkbox]").check(); await jeda(300);
    await ambil("p-booking", {});
  });
  await sesi("r-antrean", { ...R, tinggi: 900 }, async () => {
    await kunjungi(p(), "/layar-antrean"); await jeda(700);
    await m().getByPlaceholder(/Nama layar/).fill("TV ruang tunggu"); await tombol("Buat tautan").click(); await jeda(1000); await alamat();
    await ambil("r-antrean", { isi: isi(), penanda: [[tombol("Buat tautan"), "pojok"], [m().getByRole("button", { name: /Salin/ }).first(), "kiri", 6], [m().getByText("Cabut").last(), "atas"]] });
  });
  await sesi("p-antrean", { role: null, lebar: 1160, tinggi: 660 }, async () => {
    await p().goto("http://127.0.0.1:4173/antrean/contohtautanlayarantrean0123456789abcd"); await jeda(14000);
    await ambil("p-antrean", {});
  });
  await sesi("r-kasir-buka", { ...R, tinggi: 900, db: (() => { const d = buatDb(); d.cashier_shifts.shift(); return d; })() }, async () => {
    await kunjungi(p(), "/resepsionis/pembayaran"); await jeda(700); await tombol("Buka Kasir").click(); await jeda(1000);
    await p().getByPlaceholder("Contoh: 500000").fill("500000"); await jeda(200);
    await ambil("r-kasir-buka", { isi: await dialog("Buka Shift Kasir"), pad: 0, tinggi: 460 });
  });
  await sesi("r-kasir-tutup", { ...R, tinggi: 1300 }, async () => {
    await kunjungi(p(), "/resepsionis/pembayaran"); await jeda(700); await tombol(/Buka Kasir|Tutup Kasir/).click(); await jeda(1200);
    await p().getByPlaceholder(/^Contoh: \d/).first().fill("1240000"); await jeda(300);
    await p().getByPlaceholder(/Jelaskan penyebab/).fill("Kurang kembalian Rp 10.000");
    await ambil("r-kasir-tutup", { isi: await dialog("Tutup Kasir Harian"), pad: 0, penanda: [[dg("Kas Diharapkan di Laci"), "kanan"], [p().getByText(/^Rincian Non-Tunai/).first(), "kanan"], [p().getByText(/^Kas Fisik Aktual/).first(), "kanan"], [p().getByText(/^Selisih Kurang/).first(), "kanan"], [tombol(/Tutup & Kunci/), "atas"]] });
  });
  await sesi("r-bayar", { ...R, tinggi: 1000 }, async () => {
    await kunjungi(p(), "/resepsionis/pembayaran"); await jeda(900);
    await p().getByRole("tab", { name: /Siap Ditagih/ }).click(); await jeda(900);
    await ambil("r-siap", { isi: isi(), penanda: [[p().getByRole("tab", { name: "Daftar Pembayaran" }), "pojok"], [p().getByRole("tab", { name: /Siap Ditagih/ }), "pojok"], [p().getByRole("tab", { name: /Piutang/ }), "pojok"], [m().getByText(/Buat Tagihan/).first(), "pojok"]] });
  });
  await sesi("r-form", { ...R, tinggi: 1500 }, async () => {
    await kunjungi(p(), "/pembayaran/33333333-0000-4000-8000-000000000325"); await jeda(1200);
    await kolom("Metode Pembayaran").selectOption({ label: "Cash" }); await kolom("Status Pembayaran").selectOption({ label: "Lunas" }); await kolom("Uang Diterima").fill("500000"); await jeda(500);
    await ambil("r-form", { isi: isi(), penanda: [[T("Daftar Perawatan"), "kanan"], [m().getByText(/^Diskon \(Rp\)/), "kanan"], [m().getByText(/^Uang Diterima/).first(), "kiri", 0], [m().getByText(/^Metode Pembayaran/).first(), "kanan"], [m().getByText(/^Status Pembayaran/).first(), "kanan"], [tombol(/Simpan Pembayaran/), "atas", 120]] });
  });
  await sesi("r-cicilan", { ...R, tinggi: 1500 }, async () => {
    await kunjungi(p(), "/pembayaran/33333333-0000-4000-8000-000000000323"); await jeda(1200);
    await ambil("r-cicilan", { isi: await bagian("Cicilan Pasien", 200), penanda: [[m().getByText(/^Terbayar:/).first(), "kiri"], [m().getByRole("button", { name: /Bayar Termin/ }).first(), "atas"]] });
    await m().getByRole("button", { name: /Bayar Termin/ }).first().click(); await jeda(700);
    await ambil("r-cicilan-2", { isi: isi() });
  });
  await sesi("r-piutang", { ...R, tinggi: 1000 }, async () => {
    await kunjungi(p(), "/resepsionis/pembayaran?tab=piutang"); await jeda(1000);
    await ambil("r-piutang", { isi: isi(), penanda: [[T("0–30 Hari").or(m().getByText(/^0.30 Hari/)).first(), "kanan"], [m().getByText("Kirim pengingat WA"), "atas"]] });
  });

  /* ── Manajer ── */
  await sesi("m-dash", M, async () => { await kunjungi(p(), "/admin"); await jeda(1500); await ambil("m-dash", { isi: isi(), tinggi: 712, penanda: [[m().getByText(/^Paket Pro/), "kiri", -50], [T("Catatan hari ini"), "kanan"], [T("Pendapatan Hari Ini"), "atas", 0, -14]] }); });
  await sesi("m-tim", { ...M, tinggi: 1000 }, async () => {
    await kunjungi(p(), "/admin/pengguna"); await jeda(900);
    const b = m().locator("tbody tr").first();
    await ambil("m-tim", { isi: isi(), penanda: [[T("Log Aktivitas"), "kanan"], [tombol("Tambah Staf"), "pojok"], [b.locator("select"), "kiri"], [b.getByRole("button").first(), "kiri"], [b.getByRole("button").last(), "kanan"]] });
    await tombol("Tambah Staf").click(); await jeda(700);
    await ambil("m-tim-tambah", { isi: await dialog("Tambah Staf Baru"), pad: 0 });
  });
  await sesi("m-jadwal", { ...M, tinggi: 900 }, async () => { await kunjungi(p(), "/admin/jadwal-dokter"); await jeda(800); await tombol("Tambah Jadwal").click(); await jeda(600); await ambil("m-jadwal", { isi: await dialog("Tambah Jadwal Praktek"), pad: 0 }); });
  await sesi("m-tarif", { ...M, tinggi: 1000 }, async () => {
    await kunjungi(p(), "/admin/treatments"); await jeda(900);
    await ambil("m-tarif", { isi: isi(), tinggi: 610, penanda: [[tombol("Impor tarif standar"), "pojok"], [tombol("Tambah Treatment"), "pojok"], [m().getByText(/belum memiliki kode ICD/).first(), "atas", 200], [m().locator("tbody tr").first().getByRole("button").first(), "kiri"]] });
    await tombol("Tambah Treatment").click(); await jeda(700); await ambil("m-tarif-form", { isi: await dialog("Tambah Treatment Baru"), pad: 0 });
  });
  await sesi("m-stok", { ...M, tinggi: 1200 }, async () => {
    await kunjungi(p(), "/admin/costing"); await jeda(1000);
    await ambil("m-stok", { isi: isi(), penanda: [[tombol("Catat stok masuk"), "kiri"], [T("Perlu dipesan"), "kanan"], [T("Stok menipis"), "kanan"], [tombol("Tambah Bahan Baru"), "kiri"]] });
    await kunjungi(p(), "/admin/costing?tab=gudang&sub=masuk"); await jeda(700);
    await kolom("Pilih Master Bahan").selectOption({ label: "BHN-7 - Lidokain 2% + Epinefrin" }); await kolom("Jumlah Beli").fill("2"); await kolom("Harga Satuan").fill("1100000"); await kolom("Supplier").fill("Dental Supply Contoh"); await jeda(400);
    await ambil("m-stok-masuk", { isi: await bagian("Catat Stok Masuk (Pembelian)", 250) });
    await kunjungi(p(), "/admin/costing?tab=gudang&sub=opname"); await jeda(600); await tombol("Lakukan Opname Baru").click(); await jeda(600);
    await kolom("Bahan").selectOption({ index: 3 }).catch(() => {}); await jeda(300); await kolom("Stok Fisik Aktual").fill("58"); await jeda(300);
    await ambil("m-opname", { isi: await dialog("Stok Opname"), pad: 0 });
  });
  await sesi("m-bom", { ...M, tinggi: 1100 }, async () => {
    await kunjungi(p(), "/admin/costing?tab=resep&sub=bom"); await jeda(800); await m().getByText("Tambal Komposit Kelas I", { exact: true }).click(); await jeda(900);
    await ambil("m-bom", { isi: [await bagian("Pilih Perawatan", 250), m().getByText(/^Total Estimasi Biaya/).first(), tombol(/Tambah Bahan/)], tinggi: 520, penanda: [[tombol(/Tambah Bahan/), "pojok"], [m().getByText(/^Total Estimasi Biaya/), "atas"]] });
    await kunjungi(p(), "/admin/costing?tab=resep&sub=profit"); await jeda(1200);
    await ambil("m-untung", { isi: await bagian("Laporan Profitabilitas Perawatan", 250), tinggi: 560 });
    await kunjungi(p(), "/admin/costing?tab=operasional"); await jeda(900);
    await ambil("m-operasional", { isi: [await bagian("Target & Alokasi Bulanan", 150), await bagian("Master Biaya Operasional", 150)], penanda: [[T("Alokasi per Unit"), "atas"], [tombol(/Edit Target/), "pojok"], [tombol(/Tambah Biaya Overhead/), "pojok"]] });
  });
  await sesi("m-keluar", { ...M, tinggi: 1000 }, async () => {
    await kunjungi(p(), "/admin/pengeluaran"); await jeda(900);
    await ambil("m-keluar", { isi: isi(), penanda: [[tombol(/Pindai nota/), "pojok"], [tombol("Tambah"), "pojok"], [T("Periode"), "kanan"]] });
  });
  await sesi("m-gaji", { ...M, lebar: 1400, tinggi: 1300 }, async () => {
    await kunjungi(p(), "/admin/penggajian?tab=kompensasi"); await jeda(900);
    await ambil("m-kompensasi", { isi: isi(), penanda: [[tombol(/Tambah Perawat/), "pojok"], [tombol("Tetapkan PJ Medis"), "pojok"], [tombol(/^Edit/).first(), "pojok"], [tombol(/Tier/).first(), "pojok"], [tombol(/override/i).first(), "kiri", 4]] });
    await tombol(/^Edit/).first().click(); await jeda(700);
    await ambil("m-kompensasi-form", { isi: await dialog("Edit Profil Kompensasi Staf"), pad: 0 });
    await kunjungi(p(), "/admin/penggajian"); await jeda(700); await tombol("Hitung Gaji & Fee").first().click(); await jeda(1500);
    await ambil("m-hitung", { isi: isi(), penanda: [[tombol(/Setujui & Kunci/), "pojok"], [tombol(/Catat ke Pengeluaran/), "pojok"], [m().getByText("Rincian", { exact: true }).first(), "atas"], [m().getByText("Bonus/Potongan", { exact: true }).first(), "atas"]] });
  });
  await sesi("m-lap", { ...M, tinggi: 1900 }, async () => {
    await kunjungi(p(), "/admin/laporan"); await jeda(1500);
    await ambil("m-lap", { isi: isi(), tinggi: 640, penanda: [[T("Laba Rugi & KPI"), "atas", 0, 2], [T("Bulan Ini"), "atas", 0, 6], [tombol("Shift Kasir"), "pojok"], [T("Laba bersih"), "kanan"]] });
    await kunjungi(p(), "/admin/laporan?tab=laba-rugi-kpi"); await jeda(1500);
    await ambil("m-laba", { isi: await bagian("Rincian Laba Rugi Berjenjang", 250) });
    await ambil("m-kpi", { isi: [m().getByText("7 Indikator Kesehatan Klinik Gigi"), m().getByText("Paket disetujui dibanding paket yang ditawarkan").locator("xpath=ancestor::*[contains(@class,'rounded')][1]")] });
  });
  await sesi("m-shift", { ...M, tinggi: 1000 }, async () => { await kunjungi(p(), "/admin/laporan"); await jeda(900); await tombol("Shift Kasir").click(); await jeda(1000); await ambil("m-shift", { isi: await dialog("Riwayat Shift Kasir"), pad: 0 }); });
  await sesi("m-audit", { ...M, tinggi: 900 }, async () => { await kunjungi(p(), "/admin/audit-klinis"); await jeda(900); await ambil("m-audit", { isi: isi() }); });
  await sesi("m-setelan", { ...M, tinggi: 1000 }, async () => { await kunjungi(p(), "/admin/pengaturan"); await jeda(900); await ambil("m-setelan", { isi: isi() }); });

  /* ── SATUSEHAT ── */
  await sesi("s-kosong", { ...M, tinggi: 1300 }, async () => {
    await kunjungi(p(), "/admin/pengaturan?tab=satusehat"); await jeda(1000);
    await ambil("s-kosong", { isi: [await bagian("Master Organisasi (DFO)", 150), await bagian("Master Lokasi (Ruangan & Unit Pelayanan)", 150)], penanda: [[m().getByText("Organization ID SATUSEHAT"), "kanan"], [tombol("Simpan & Verifikasi"), "pojok"], [tombol("Sinkronkan Organisasi"), "pojok"], [tombol("Tambah & Sinkronkan"), "pojok"]] });
  });
  const dbS = () => {
    const d = buatDb(), C = d.users[0].clinic_id, kini = "2026-12-16T02:35:00Z";
    d.satusehat_organizations = [{ clinic_id: C, satusehat_organization_id: "contoh-disamarkan", environment: "production", registered_at: kini, updated_at: kini }];
    d.satusehat_locations = [["Poli Gigi 1", true], ["Poli Gigi 2", false]].map(([n, u], i) => ({ id: id("c1c1c1c1", i + 1), clinic_id: C, nama_unit: n, satusehat_location_id: "disamarkan", is_default: u, created_at: kini }));
    d.satusehat_outbox = [["Encounter", "success", 1, null], ["Condition", "success", 1, null], ["Procedure", "success", 1, null], ["Composition", "success", 1, null], ["Patient", "failed_retryable", 1, "[HTTP 503] Layanan SATUSEHAT sedang sibuk"], ["Practitioner", "failed_permanent", 3, "Kelengkapan profil dokter kurang atau tidak valid: Nomor STR"]]
      .map(([r, s, n, e], i) => ({ id: id("c2c2c2c2", i + 1), clinic_id: C, resource_type: r, related_visit_id: null, related_patient_id: null, status: s, attempt_count: n, last_error: e, satusehat_resource_id: s === "success" ? "disamarkan" : null, created_at: `2026-12-16T02:3${5 - i}:00Z`, updated_at: kini, next_retry_at: null }));
    return d;
  };
  await sesi("s-kirim", { ...M, tinggi: 1700, db: dbS() }, async () => {
    await kunjungi(p(), "/admin/pengaturan?tab=satusehat"); await jeda(1200);
    await ambil("s-kirim", { isi: await bagian("Antrian Pengiriman (Outbox Queue) & Rasio Medis", 200), penanda: [[tombol(/Jalankan Antrean/), "atas"], [m().getByText(/^Menunggu \/ Dicoba ulang/).first(), "atas", 0, -10], [m().getByText("Gagal Permanen").first(), "atas", 0, -10]] });
  });

  /* ── Eira dan WhatsApp ── */
  await sesi("e-ai", { ...M, tinggi: 1000, eira: true }, async () => {
    await kunjungi(p(), "/admin/asisten-ai"); await jeda(1200);
    await ambil("e-ai", { isi: isi(), tinggi: 640 });
    const k = p().locator("textarea,input[type=text]").last(); await k.fill("Catat pengeluaran listrik bulan ini Rp 1.250.000"); await k.press("Enter"); await jeda(4500);
    await ambil("e-usulan", { isi: isi(), tinggi: 800, penanda: [[m().getByText("Risiko rendah"), "kiri"], [m().getByText("Setujui").last(), "pojok", -14], [m().getByText("Tolak").last(), "kanan", 8]] });
  });
  await sesi("e-staf", { ...R, tinggi: 860, eira: true }, async () => {
    await kunjungi(p(), "/resepsionis/pembayaran"); await jeda(1000); await p().locator("[class*='denti-widget__'],[class*='denti-fab']").last().click(); await jeda(1500);
    await p().getByRole("dialog", { name: /Eira/ }).locator("input,textarea").fill("Bagaimana cara membuat tagihan?"); await p().keyboard.press("Enter"); await jeda(4500);
    await ambil("e-staf", { isi: p().getByRole("dialog", { name: /Eira/ }), pad: 0 });
  });
  await sesi("e-wa", { ...M, tinggi: 1900 }, async () => {
    await kunjungi(p(), "/admin/pengaturan?tab=whatsapp"); await jeda(1000);
    await ambil("e-wa", { isi: [m().getByText("Kode klinik di pesan WhatsApp"), m().getByText(/^Kirim pengingat WhatsApp otomatis kepada pasien 1 jam/)], pad: 30 });
    await ambil("e-wa-isi", { isi: await bagian("Isi Pesan Pengingat", 400), tinggi: 500 });
    await kunjungi(p(), "/admin/pengaturan?tab=sop-recall"); await jeda(800);
    await ambil("e-recall", { isi: await bagian("Pesan recall otomatis lewat WhatsApp", 150) });
  });

  /* ── Keamanan ── */
  await sesi("k-akun", { ...M, tinggi: 1600 }, async () => {
    await kunjungi(p(), "/profil"); await jeda(1000);
    await ambil("k-akun", { isi: [await bagian("Email masuk", 60), await bagian("Perangkat yang sedang masuk", 100)], penanda: [[tombol("Ganti email"), "kiri"], [tombol("Aktifkan verifikasi dua langkah"), "kanan"], [m().getByText("Perangkat ini"), "kanan"], [tombol(/Keluar dari/), "kanan"]] });
    await ambil("e-tautan", { isi: await bagian("WhatsApp untuk Eira", 80) });
  });
  await sesi("k-log", { ...M, tinggi: 900 }, async () => { await kunjungi(p(), "/admin/pengguna?tab=log"); await jeda(900); await ambil("k-log", { isi: isi(), penanda: [[m().getByText("Dari Tanggal"), "kanan"], [m().getByText("Tingkat Risiko"), "kanan"], [m().getByText("Membuka rekam medis").first(), "kiri", 2]] }); });
}
