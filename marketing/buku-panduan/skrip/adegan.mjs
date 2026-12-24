import { buatDb } from "./data-klinik.mjs";
/** Daftar adegan gambar layar. Angka penanda = nomor pada keterangan gambar di buku. */
export async function kelompok({ sesi, ambil, bagian, dialog, tombol, jeda, kunjungi, PASIEN, RM, hal }) {
  const D = { role: "dokter", lebar: 1160, tinggi: 1000 };
  const p = () => hal();
  const m = () => p().locator("main");
  const teks = (t, n = 0) => m().getByText(t, { exact: true }).nth(n);

  await sesi("d-beranda", { ...D, lebar: 1200, tinggi: 850, eira: true }, async () => {
    await kunjungi(p(), "/dokter"); await jeda(900);
    await ambil("d-beranda", { penanda: [[p().getByRole("link", { name: "Dashboard" }), "kanan"], [tombol("Mulai"), "atas"], [teks("Akses Cepat"), "kanan"], [p().getByText(/Cari pasien/).or(p().getByPlaceholder(/Cari pasien/)).first(), "kanan"]] });
  });

  await sesi("d-jadwal", { ...D, tinggi: 1100 }, async () => {
    await kunjungi(p(), "/dokter/jadwal"); await jeda(900);
    const baris = (n) => m().getByText(n).locator("xpath=ancestor::*[contains(@class,'rounded')][.//*[contains(text(),'Rekam Medis')]][1]");
    const siti = baris("Siti Rahmawati"), t = (x) => siti.getByText(x, { exact: true });
    await ambil("d-jadwal", { isi: [baris("Budi Santoso"), siti], penanda: [[t("Rekam Medis"), "atas"], [t("Mulai"), "atas"], [t("Batalkan"), "atas"]] });
  });

  await sesi("d-daftar", { ...D, lebar: 1280, tinggi: 900 }, async () => {
    await kunjungi(p(), "/dokter/rekam-medis"); await jeda(800);
    await ambil("d-daftar", { isi: p().locator("main > div"), tinggi: 640, penanda: [[m().locator("input").first(), "atas"], [p().locator("[data-tur='rm-latihan']"), "atas"], [m().locator("tbody").getByText("Rekam Medis").first(), "atas"]] });
  });

  /* Satu cerita: rekam medis Siti dari kosong sampai terkunci */
  await sesi("d-rm", { ...D, tinggi: 2400 }, async () => {
    await kunjungi(p(), RM(PASIEN.SITI)); await jeda(1500);
    await ambil("d-rm-atas", { isi: [await bagian("Rekam Medis Pasien", 60), await bagian("Riwayat Penyakit Medis")], penanda: [[teks("Siti Rahmawati"), "kanan"], [teks("Alergi"), "atas"], [teks("Detail Alergi"), "kanan"], [teks("Konsumsi Obat Saat Ini"), "kanan"]] });
    await ambil("d-rm-keluhan", { isi: await bagian("Keluhan Utama (Chief Complaint)"), tinggi: 285, penanda: [[teks("Keluhan Utama *").or(m().getByText(/^Keluhan Utama \*?$/)).first(), "kanan", 14], [m().getByText("Keluhan Tambahan").first(), "kanan"]] });
    const tv = await bagian("Keadaan Umum (Tanda Vital)");
    const inp = await tv.$$("input");
    for (const [i, v] of ["146", "92", "82", "18", "36.7"].entries()) await inp[i].fill(v);
    await jeda();
    await ambil("d-rm-vital", { isi: tv, penanda: [[m().getByText("Pengukuran terakhir"), "kiri"], [inp[0], "kiri"], [teks("Riwayat (5 terakhir)"), "kiri"]] });

    // Diagnosis & tindakan
    const isiCari = async (ph, kata, pilih) => { const c = m().getByPlaceholder(ph); await c.scrollIntoViewIfNeeded(); await c.fill(kata); await jeda(500); if (pilih) { await m().getByText(pilih).first().click(); await jeda(400); } };
    await isiCari("Cari kode / nama diagnosis...", "karies", null);
    await ambil("d-dx-cari", { isi: await bagian("Diagnosis & Perawatan"), tinggi: 420, penanda: [[m().getByPlaceholder("Cari kode / nama diagnosis..."), "kiri"], [m().getByPlaceholder("Cari nama tindakan/perawatan..."), "kiri"]] });
    await m().getByText("Karies dentin (Dentin caries)").first().click(); await jeda();
    await isiCari("Cari nama tindakan/perawatan...", "tambal", "Tambal Komposit Kelas I");
    await jeda(600);
    await ambil("d-dx-isi", { isi: await bagian("Diagnosis & Perawatan") });
    await ambil("d-dx-detail", { isi: await bagian("Detail Tindakan Kunjungan (No. Gigi, Petugas, Waktu & Alat Medis — Opsional)") });
    await ambil("d-recall-rm", { isi: await bagian("Rencana Recall", 90) });

    // Kartu kunjungan, resep, consent
    const kunj = async () => { const l = m().getByText("Kunjungan #1", { exact: false }).first(); await l.evaluate((x) => x.scrollIntoView({ block: "center" })); await jeda(300); return l.locator("xpath=ancestor::*[contains(@class,'rounded')][.//*[contains(text(),'E-Prescription')]][1]"); };
    let k = await kunj();
    await k.locator("textarea, input[type=text], input:not([type])").first().waitFor();
    await ambil("d-kunjungan", { isi: k, penanda: [[k.getByText("Informed Consent"), "atas"], [k.getByText("Kunci Catatan"), "atas"], [k.getByText("Riwayat Versi"), "atas"]] });
    await k.getByText("Amoksisilin 500 mg").first().click(); await jeda(500);
    await k.getByRole("button", { name: "Tambah", exact: true }).click(); await jeda(400);
    const resep = async () => bagian("E-Prescription (Resep Obat)");
    await ambil("d-resep-alergi", { isi: await resep(), penanda: [[k.getByText("Amoksisilin 500 mg").first(), "kiri"], [k.getByText(/Peringatan alergi/), "kiri", -20], [k.getByRole("button", { name: "Tetap Tambah" }), "atas"]] });
    await k.getByText("Asam Mefenamat 500 mg").first().click(); await jeda(400);
    await k.getByRole("button", { name: /Tambah$/ }).last().click(); await jeda(400);
    await ambil("d-resep-isi", { isi: await resep() });

    // Simpan sebelum "Terapi/Tindakan (P)" diisi → aplikasi menunjukkan bagian yang kurang
    const pTerapi = k.getByText("Terapi/Tindakan (P)").locator("xpath=following::*[self::input or self::textarea][1]").first();
    await pTerapi.fill(""); // aplikasi mengisinya dari tindakan; dikosongkan supaya terlihat tanda wajibnya
    await tombol("Simpan Rekam Medis").click(); await jeda(900);
    k = await kunj();
    await ambil("d-simpan-galat", { isi: k, tinggi: 330, penanda: [[k.getByText(/wajib diisi/).first(), "kanan"]] });
    await k.getByLabel("Pemeriksaan (O)").first().fill("Gigi 46 karies dentin di permukaan kunyah, tes dingin positif, perkusi negatif.");
    await pTerapi.fill("Tambal komposit kelas I gigi 46"); await jeda(4500);
    await m().getByPlaceholder("Mis. 36").first().fill("46");
    k = await kunj();
    await ambil("d-kunjungan-isi", { isi: k, tinggi: 330 });
    await tombol("Simpan Rekam Medis").click(); await jeda(1800);
    await ambil("d-recall-tanya", { isi: await dialog("Perlu recall"), penanda: [[p().getByText("Perlu recall", { exact: true }).last(), "kanan", 4], [p().getByText("Kontrol setelah (hari)").last(), "kanan"], [p().getByText("Recall wajib").last(), "kanan"], [tombol("Simpan keputusan").last(), "atas"]] });
  });

  /* Rekam medis Siti yang sudah tersimpan: kunci, buka kunci, riwayat versi */
  const dbSelesai = () => {
    const db = buatDb(), v = db.visits.find((x) => x.patient_id === PASIEN.SITI.id && x.tanggal_kunjungan === "2026-12-16");
    Object.assign(v, { status: "completed", diagnosa: "K02.1 Karies dentin (Dentin caries)", kode_icd10: "K02.1", terapi: "Tambal komposit kelas I gigi 46" });
    db.visit_diagnosa.push({ id: "d1", visit_id: v.id, jenis: "primer", kode_icd10: "K02.1", keterangan: "Karies dentin (Dentin caries)", urutan: 1 });
    db.visit_obat.push({ id: "o1", visit_id: v.id, nama_obat: "Asam Mefenamat 500 mg", dosis: "500", unit_dosis: "mg", frekuensi: "3×1", aturan_tambahan: "sesudah makan", qty: 10, harga_satuan: 1200, sediaan: "tablet", rute: "oral", status: "pending", nomor_resep: "R-CONTOH-0001", created_at: "2026-12-16T03:30:00Z" });
    const t = db.treatments.find((x) => x.nama_treatment === "Tambal Komposit Kelas I");
    db.visit_treatments.push({ id: "t1", visit_id: v.id, treatment_id: t.id, tooth_number: "46", quantity: 1, harga_satuan: t.harga, subtotal: t.harga });
    return db;
  };
  await sesi("d-kunci", { ...D, tinggi: 2000, db: dbSelesai() }, async () => {
    await kunjungi(p(), RM(PASIEN.SITI)); await jeda(1500);
    const kunj = async () => { const l = m().getByText("Kunjungan #1", { exact: false }).first(); await l.evaluate((x) => x.scrollIntoView({ block: "center" })); await jeda(300); return l.locator("xpath=ancestor::*[contains(@class,'rounded')][.//*[contains(text(),'E-Prescription')]][1]"); };
    let k = await kunj();
    await ambil("d-selesai", { isi: k, tinggi: 360 });
    await k.getByText("Kunci Catatan").click(); await jeda(600);
    await ambil("d-kunci", { isi: await dialog("Kunci Catatan Rekam Medis?") });
    await tombol("Ya, Kunci").click(); await jeda(5500);
    k = await kunj();
    await ambil("d-terkunci", { isi: k, tinggi: 330, penanda: [[k.getByText("Terkunci (Klik Buka)"), "atas"], [k.getByText("Riwayat Versi"), "atas"], [k.getByText("Cetak Resep"), "atas"]] });
    await p().locator("main").evaluate((x) => { x.scrollTop = 0; window.scrollTo(0, 0); });
    await jeda(400); await ambil("d-terkunci-atas", { isi: p().locator("main"), tinggi: 420 });
    k = await kunj(); await k.getByText("Terkunci (Klik Buka)").click(); await jeda(600);
    await p().locator("[role=dialog] textarea, [role=dialog] input, .fixed textarea, .fixed input").last().fill("Melengkapi catatan bahan tambal").catch(() => {});
    await ambil("d-buka-kunci", { isi: await dialog("Buka Kunci Rekam Medis") });
    await p().getByRole("button", { name: "Batal", exact: true }).last().click(); await jeda(500);
    const lama = m().getByText("Kunjungan #2").first(); await lama.evaluate((x) => x.scrollIntoView({ block: "center" })); await jeda(300);
    await m().getByText("Riwayat Versi").nth(1).click(); await jeda(900);
    await p().locator(".fixed").getByText(/Versi #?2|#2|v2/i).first().click().catch(() => {}); await jeda(500);
    await ambil("d-versi", { isi: await dialog("Riwayat Versi Rekam Medis"), penanda: [[p().getByText("Versi #1").first(), "kanan"], [p().getByText("Pulihkan ke Versi Ini"), "atas"]] });
  });

  await sesi("d-consent", { ...D, tinggi: 1500 }, async () => {
    await kunjungi(p(), RM(PASIEN.RIZKY)); await jeda(1500);
    await m().getByText("Informed Consent").first().click(); await jeda(900);
    await p().locator("#consent-template").selectOption({ label: /Pencabutan Gigi/ }).catch(async () => p().locator("#consent-template").selectOption({ index: 1 }));
    await jeda(500); await p().locator("#consent-gigi").fill("38"); await jeda();
    const d = await dialog("Informed Consent Digital");
    await ambil("d-consent-atas", { isi: d, tinggi: 720, penanda: [[p().getByText(/Keputusan Pasien/).first(), "kanan"], [p().getByText(/Templat Persetujuan/).first(), "kanan"], [p().getByText(/Nomor Gigi \(opsional\)/).last(), "kanan"], [p().getByText(/Risiko & Komplikasi/).first(), "kanan"]] });
    await p().locator("input[type=checkbox]").filter({ has: p().locator("xpath=.") }).first().waitFor({ timeout: 100 }).catch(() => {});
    await p().getByText("Pernyataan Persetujuan (Wajib):").click(); await jeda();
    await ambil("d-consent-ttd", { isi: [p().getByText("Pernyataan Persetujuan (Wajib):").locator("xpath=ancestor::*[contains(@class,'rounded')][1]"), tombol("Simpan & Kunci Consent")], pad: 20, penanda: [[p().getByText("Pernyataan Persetujuan (Wajib):"), "kiri", -14], [p().getByText("Keluarga", { exact: true }).last(), "kanan"], [p().getByText("Tanda Tangan Pasien").first(), "kanan", 6], [tombol("Simpan & Kunci Consent"), "atas"]] });
    const kv = p().locator("canvas"); const n = await kv.count();
    for (let i = 0; i < Math.min(n, 2); i++) { await kv.nth(i).scrollIntoViewIfNeeded(); const b = await kv.nth(i).boundingBox(); const x = b.x + b.width * 0.22, y = b.y + b.height * 0.6, w = b.width * 0.5; await p().mouse.move(x, y); await p().mouse.down(); for (let t = 0; t <= 60; t++) { const q = t / 60; await p().mouse.move(x + w * q, y - Math.sin(q * (i ? 17 : 13) + i) * b.height * (0.26 - q * 0.16)); } await p().mouse.up(); await jeda(200); }
    await tombol("Simpan & Kunci Consent").click(); await jeda(1200);
    await p().getByRole("button", { name: "Tutup", exact: true }).last().click(); await jeda(4500);
    const l = m().getByText("Kunjungan #1").first(); await l.evaluate((x) => x.scrollIntoView({ block: "center" })); await jeda(400);
    await ambil("d-consent-tersimpan", { isi: l.locator("xpath=ancestor::*[contains(@class,'rounded')][.//*[contains(text(),'E-Prescription')]][1]"), tinggi: 420, penanda: [[m().getByText("Periksa keaslian").first(), "kanan"]] });
  });

  await sesi("d-odonto", { ...D, tinggi: 1900 }, async () => {
    await kunjungi(p(), RM(PASIEN.SITI)); await jeda(1500);
    await bagian("Odontogram Anak & Dewasa");
    const gigi = p().getByLabel("Gigi 46 Permukaan Mes").last();
    await gigi.click(); await jeda(1500);
    await ambil("d-odonto-pilih", { isi: [await cari(p, "Odontogram Digital"), p().getByText("Migrasi / Rotasi").last()], pad: 14, penanda: [[gigi, "atas", 0, -14], [p().getByText(/Mesio-Oklusal/).last(), "kanan", 60], [p().getByText("car", { exact: true }).last(), "kanan", 8]] });
    await p().getByText("car", { exact: true }).last().click(); await jeda(500);
    await ambil("d-odonto-isi", { isi: await bagian("Odontogram Digital", 300), penanda: [[gigi, "atas", 0, -10]] });
  });

  await sesi("d-rencana", { ...D, tinggi: 1500 }, async () => {
    await kunjungi(p(), `/pasien/${PASIEN.DEWI.id}`); await jeda(900);
    await ambil("d-pasien-tab", { isi: p().locator("main > div"), tinggi: 365, penanda: [[m().getByText("Rencana Perawatan", { exact: true }), "atas"], [m().getByText("Buat Order Lab", { exact: true }), "atas"]] });
    await m().getByText("Rencana Perawatan", { exact: true }).click(); await jeda(1000);
    await ambil("d-rencana-daftar", { isi: p().locator("main > div"), tinggi: 800 });
    await m().getByText("Linimasa").first().click(); await jeda(900);
    await ambil("d-rencana-linimasa", { isi: p().locator("main > div"), tinggi: 850, penanda: [[m().getByText(/Progres Pembayaran/), "kanan"], [m().getByText("Rincian Termin (3)"), "kanan"], [m().getByText("Dijadwalkan").first(), "kiri", -10], [m().getByText("Buat Order Lab untuk Tahap Ini").nth(1), "kanan"]] });
  });
  await sesi("d-paket", { ...D, tinggi: 2300 }, async () => {
    await kunjungi(p(), `/pasien/${PASIEN.HENDRA.id}`); await jeda(900);
    await m().getByText("Rencana Perawatan", { exact: true }).click(); await jeda(800);
    await m().getByText("Buat Paket Baru").first().click(); await jeda(900);
    await m().getByPlaceholder(/Contoh: Perawatan Behel/).fill("Gigi tiruan jembatan 11 sampai 13");
    await m().locator("select").nth(0).selectOption("prostodonti");
    const angka = m().locator("input[type=number]");
    await angka.nth(0).fill("6000000"); await angka.nth(1).fill("300000"); await jeda();
    const isian = (l, i) => m().locator(`xpath=.//label[contains(.,'${l}')]/following::input[1]`).nth(i);
    for (const [i, [j, b, t]] of [["Persiapan gigi penyangga dan cetak", "1000000", "2026-12-18"], ["Pasang jembatan", "5000000", "2027-01-08"]].entries()) {
      await m().getByText("Tambah Tahap", { exact: true }).click(); await jeda(300);
      await isian("Judul Tahap", i).fill(j);
      await isian("Tanggal Target", i).fill(t);
      await isian("Estimasi Biaya", i).fill(b);
    }
    await m().getByText(/Bagi Rata/).click(); await jeda(500);
    await ambil("d-paket-isi", { isi: p().locator("main > div"), penanda: [[m().getByText(/Judul Paket Perawatan/), "kanan"], [m().getByText("Nilai Paket Disepakati"), "kanan"], [m().getByText("Tambah Tahap", { exact: true }), "atas"], [m().getByText(/Bagi Rata/), "kanan", 10], [m().getByText("Simpan Paket"), "atas"]] });
    await tombol("Simpan Paket").click(); await jeda(1500);
    await ambil("d-paket-draf", { isi: p().locator("main > div"), tinggi: 420 });
    await m().getByText("Kelola").first().click(); await jeda(800);
    await ambil("d-paket-kelola", { isi: p().locator("main > div"), tinggi: 420, penanda: [[m().getByText("Setujui Paket"), "atas"], [m().getByText("Batalkan Paket"), "atas"], [m().getByText("Hapus", { exact: true }).first(), "atas"]] });
  });
  await sesi("d-lab", { ...D, tinggi: 1300 }, async () => {
    await kunjungi(p(), "/dokter/lab-gigi"); await jeda(1000);
    const t = (x, n = 0) => m().getByText(x, { exact: true }).nth(n);
    await ambil("d-lab-daftar", { isi: p().locator("main > div"), tinggi: 800, penanda: [[t("PDF Lab Slip"), "atas"], [t("Kirim via WhatsApp"), "atas"], [m().getByRole("button", { name: "Dikerjakan" }).nth(1), "atas"], [t("Riwayat Status"), "kiri", -18], [m().getByText(/^Terlambat$/).last(), "kanan", 2]] });
    await kunjungi(p(), `/pasien/${PASIEN.DEWI.id}`); await jeda(900);
    await m().getByText("Buat Order Lab", { exact: true }).click(); await jeda(900);
    const dl = await dialog("Buat Order Laboratorium Gigi");
    const sl = await dl.$$("select"), il = await dl.$$("input:not([type=number]):not([type=date])");
    await il[0].fill("Zirconia"); await il[1].fill("A2");
    await p().getByRole("button", { name: "36", exact: true }).last().click();
    await p().getByPlaceholder(/Margin chamfer/).fill("Kontak proksimal rapat, oklusi ringan");
    await sl[1].selectOption({ index: 1 }); await jeda(300);
    await sl[2].selectOption({ index: 1 }).catch(() => {});
    await (await dl.$("input[type=number]")).fill("900000"); await jeda(300);
    const lb = (x) => p().getByText(x).last();
    await ambil("d-lab-form", { isi: dl, penanda: [[lb("Jenis Protesa"), "kiri"], [lb("Nomor Gigi (FDI)"), "kiri"], [lb("Laboratorium Mitra"), "kiri"], [lb("Kunjungan Terkait"), "kanan"], [p().getByText("Simpan").last().or(p().getByText("Buat Order Lab")).last(), "atas"]] });
  });
  await sesi("d-recall", { ...D, tinggi: 1000 }, async () => {
    await kunjungi(p(), "/dokter/recall"); await jeda(1200);
    await ambil("d-recall-daftar", { isi: p().locator("main > div"), tinggi: 780, penanda: [[p().getByRole("tab", { name: /Jatuh tempo/ }), "atas"], [p().getByRole("tab", { name: /Belum ditentukan/ }), "atas"], [m().getByText("Kirim WA").first(), "atas"], [m().getByText("Tidak jadi").first(), "kanan", 2]] });
    await p().getByRole("tab", { name: /Belum ditentukan/ }).click(); await jeda(900);
    await ambil("d-recall-belum", { isi: p().locator("main > div"), tinggi: 520 });
  });
  await sesi("d-riwayat", { ...D, tinggi: 1000 }, async () => {
    await kunjungi(p(), "/dokter/kunjungan"); await jeda(1200);
    await ambil("d-riwayat", { isi: p().locator("main > div"), tinggi: 640, penanda: [[teks("Pencarian"), "kanan"], [teks("Status Kunjungan"), "kanan"], [teks("Cepat:"), "atas"]] });
    await m().getByText("Budi Santoso").last().click(); await jeda(900);
    await ambil("d-riwayat-rinci", { isi: p().locator("main > div") });
  });
  await sesi("d-gaji", { ...D, tinggi: 1200 }, async () => {
    await kunjungi(p(), "/dokter/slip-gaji"); await jeda(1200);
    const t = (x) => m().getByText(x, { exact: true });
    await ambil("d-gaji", { isi: [await bagian("Estimasi Fee Bulan Ini", 150), await bagian("Slip Gaji Saya", 120)], penanda: [[t("Estimasi Fee (Perkiraan)"), "kanan"], [t("Omzet Net"), "kanan"], [t("Basis: uang masuk"), "kanan"], [t("Rincian"), "atas"]] });
    await m().getByText("Rincian").first().click(); await jeda(900);
    await ambil("d-gaji-rincian", { isi: await dialog("Rincian Slip") });
  });
  await sesi("d-audit", { ...D, tinggi: 1700 }, async () => {
    await kunjungi(p(), "/dokter/audit-klinis"); await jeda(1000);
    await ambil("d-audit-awal", { isi: p().locator("main > div"), tinggi: 700 });
    await m().getByText("Pilih 5 Rekam Medis Acak").first().click(); await jeda(1000);
    await m().getByText("#2 Dewi Anggraini").click(); await jeda(400);
    for (const i of [0, 1, 2, 3]) await m().getByRole("button", { name: i === 1 ? "Tidak" : "Ya", exact: true }).nth(i).click();
    await m().locator("textarea").fill("Persetujuan tertulis perawatan saluran akar belum ada. Lengkapi pada kunjungan berikutnya."); await jeda();
    const t = (x) => m().getByText(x, { exact: true });
    await ambil("d-audit", { isi: p().locator("main > div"), penanda: [[t("Pilih 5 Rekam Medis Acak"), "kanan", 14], [t("#2 Dewi Anggraini"), "kiri", -8], [m().getByRole("button", { name: "Tidak", exact: true }).nth(1), "atas"], [t("Tandai Selesai"), "atas"]] });
  });
  await sesi("d-profil", { ...D, tinggi: 1500 }, async () => {
    await kunjungi(p(), "/dokter/profil-dokter"); await jeda(1000);
    await ambil("d-profil", { isi: p().locator("main > div"), tinggi: 900 });
  });
  await sesi("d-latihan", { ...D, tinggi: 900 }, async () => {
    await kunjungi(p(), "/rekam-medis/simulasi"); await jeda(1000);
    await ambil("d-latihan", { isi: p().locator("main > div"), tinggi: 520 });
  });
  await sesi("d-rujukan", { ...D, tinggi: 1600, db: dbSelesai() }, async () => {
    await kunjungi(p(), RM(PASIEN.SITI)); await jeda(1500);
    await ambil("d-media", { isi: await bagian("Media Pasien (Radiologi & Foto Klinik)", 300) });
    await p().getByText("Tambah Surat Rujukan").last().click(); await jeda(1200);
    await ambil("d-rujukan", {});
  });
  await sesi("d-hp", { ...D, lebar: 390, tinggi: 780 }, async () => {
    await kunjungi(p(), "/dokter"); await jeda(900); await ambil("d-hp-beranda");
    await kunjungi(p(), RM(PASIEN.SITI)); await jeda(1500); await ambil("d-hp-rm");
  });
}
/** Seperti bagian(), tanpa menggulung halaman. */
const cari = async (p, j) => (await p().evaluateHandle((t) => { const e = [...document.querySelectorAll("main *")].find((x) => x.children.length === 0 && x.textContent.trim() === t); let q = e; while (q && q.getBoundingClientRect().height < 300) q = q.parentElement; return q; }, j)).asElement();
