import { bagan, rp } from "./komponen.mjs";
import { CONTOH, HASIL_A as A, HASIL_B as B, feeCicilan } from "../skrip/hitung-fee.mjs";

const baris = (n, k, v) => `<div class="rm-baris" data-dari="${n}" data-kini="${n}"><i>${n}</i><span>${k}</span><b>${v}</b></div>`;
export const baganRM = bagan({
  id: "bagan-rm", judul: "Dari pasien duduk sampai rekam medis terkunci",
  inti: "Isi dari atas ke bawah. Menyimpan membuat kunjungan selesai, mengunci membuatnya hanya bisa dibaca.",
  alt: "Kartu rekam medis yang terisi berurutan: riwayat, keluhan, tanda vital, odontogram, diagnosis dan tindakan, consent, resep, lalu disimpan dan dikunci.",
  panggung: `<div class="rm"><div class="rm-atas"><div><b>Siti Rahmawati</b><span>RM-2026-0002 · pasien contoh</span></div><div class="rm-status"><em data-hingga="7">Terjadwal</em><em data-dari="8" data-hingga="8" class="s1">Selesai</em><em data-dari="9" class="s2">Terkunci</em></div></div>
${baris(1, "Riwayat", "Alergi amoksisilin, asma")}${baris(2, "Keluhan", "Gigi 46 ngilu saat minum dingin")}${baris(3, "Tanda vital", "146/92 mmHg, nadi 82")}${baris(4, "Odontogram", "46 mesio-oklusal: car")}${baris(5, "Diagnosis, tindakan", "K02.1 · Tambal Komposit Kelas I")}${baris(6, "Consent", "Sesuai kebutuhan tindakan")}${baris(7, "Resep", "Asam Mefenamat 500 mg")}
<div class="rm-kaki"><span data-dari="8" data-kini="8"><i>8</i>Simpan Rekam Medis</span><span data-dari="9" data-kini="9"><i>9</i>Kunci Catatan</span></div></div>`,
  langkah: [
    ["Periksa riwayat", "Cocokkan nama pasien, lalu cek alergi, penyakit, dan obat yang sedang diminum."],
    ["Tulis keluhan", "Keluhan Utama wajib diisi."],
    ["Ukur tanda vital", "Isi hasil ukur hari ini. Hasil lama tampil sebagai pembanding."],
    ["Tandai odontogram", "Klik permukaan gigi, lalu pilih kodenya."],
    ["Pilih diagnosis dan tindakan", "Tindakan yang dipilih di sini masuk ke tagihan kasir."],
    ["Minta persetujuan", "Bila tindakan memerlukannya, tanda tangan consent dilakukan sebelum tindakan."],
    ["Tulis resep", "Bila perlu obat. Peringatan alergi muncul di sini."],
    ["Simpan", "Status kunjungan menjadi Selesai dan tagihan bisa dibuat di kasir."],
    ["Kunci", "Catatan hanya bisa dibaca. Membukanya lagi memerlukan alasan tertulis."],
  ],
});

const kotak = (n, x, y, teks, sub) => `<g class="simpul" data-kini="${n}" data-dari="${n}"><rect x="${x - 72}" y="${y - 25}" width="144" height="50" rx="12"/><circle cx="${x - 72}" cy="${y - 25}" r="11"/><text class="n" x="${x - 72}" y="${y - 21}">${n}</text><text class="j" x="${x}" y="${sub ? y - 3 : y + 5}">${teks}</text>${sub ? `<text class="s" x="${x}" y="${y + 14}">${sub}</text>` : ""}</g>`;
const panah = (n, d) => `<path class="panah" data-dari="${n}" d="${d}" marker-end="url(#mp)"/>`;
export const baganLab = bagan({
  id: "bagan-lab", judul: "Perjalanan satu order lab",
  inti: "Order berpindah antara klinik dan lab. Revisi memutar order kembali ke lab sampai pasien cocok.",
  alt: "Dua jalur, klinik dan lab. Draf di klinik, dikirim ke lab, dikerjakan di lab, try-in di klinik, revisi kembali ke lab bila belum pas, diterima, lalu terpasang.",
  panggung: `<svg class="lab" viewBox="0 0 380 470" aria-hidden="true"><defs><marker id="mp" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M0 0L10 5L0 10z"/></marker></defs>
<rect class="jalur" x="2" y="2" width="184" height="466" rx="16"/><rect class="jalur l" x="194" y="2" width="184" height="466" rx="16"/><text class="kj" x="94" y="30">Klinik</text><text class="kj" x="286" y="30">Laboratorium</text>
${panah(2, "M166 82H210")}${panah(3, "M286 107V157")}${panah(4, "M214 192H94V245")}${panah(5, "M166 274H210")}${panah(5, "M286 249V211")}${panah(6, "M94 299V337")}${panah(7, "M94 391V407")}
<text class="lb" data-dari="5" x="286" y="320">bila belum pas</text><text class="lb k" data-dari="6" x="104" y="322">cocok</text>
${kotak(1, 94, 82, "Draf", "order dibuat")}${kotak(2, 286, 82, "Dikirim ke Lab")}${kotak(3, 286, 184, "Dikerjakan")}${kotak(4, 94, 274, "Try-In", "dicoba ke pasien")}${kotak(5, 286, 274, "Revisi", "alasan wajib")}${kotak(6, 94, 364, "Diterima")}${kotak(7, 94, 434, "Terpasang / Selesai")}</svg>`,
  langkah: [
    ["Draf", "Dokter membuat order. Spesifikasi masih bebas diubah."],
    ["Dikirim ke Lab", "Slip PDF atau pesan WhatsApp dikirim ke lab."],
    ["Dikerjakan", "Lab mulai mengerjakan. Pantau tanggal perkiraan siap."],
    ["Try-In", "Hasil sementara dicoba ke pasien. Tahap ini boleh dilewati bila tidak perlu."],
    ["Revisi", "Bila belum pas, tulis alasannya. Order kembali ke lab."],
    ["Diterima", "Hasil akhir sudah di klinik."],
    ["Terpasang / Selesai", "Dokter menandai selesai. Status ini tidak bisa diubah lagi."],
  ],
});

const btg = (n, label, nilai, dari, lebar, kelas, ket = "") => `<div class="fb" data-dari="${n}" data-kini="${n}"><span>${label}</span><div class="rel"><i class="${kelas}" style="margin-left:${dari}%;width:${lebar}%"></i></div><b>${nilai}</b>${ket ? `<small>${ket}</small>` : ""}</div>`;
const pa = (x) => (x / A.tagihan) * 100, pb = (x) => (x / CONTOH.b.cicilan) * 100;
export const baganFee = bagan({
  id: "bagan-fee", judul: "Contoh hitungan fee dokter", tumpuk: true,
  inti: `Fee dihitung dari uang yang sudah diterima klinik, bukan dari harga tindakan. Semua angka di sini contoh, dengan fee ${CONTOH.persen}%.`,
  alt: `Contoh A: tagihan ${rp(A.tagihan)}, diterima ${rp(A.net)}, dikurangi bahan ${rp(A.bahan)}, dasar ${rp(A.dasar)}, fee ${rp(A.fee)}. Contoh B: cicilan ${rp(B.net)}, dikurangi bagian biaya lab ${rp(B.lab)}, dasar ${rp(B.dasar)}, fee ${rp(B.fee)}. Total ${rp(A.fee + B.fee)}.`,
  panggung: `<div class="fee"><div class="fp"><h4>A. Tambalan, baru dibayar separuh</h4>${btg(1, "Tagihan setelah diskon", rp(A.tagihan), 0, 100, "pucat")}${btg(2, "Uang diterima", rp(A.net), 0, pa(A.net), "biru")}${btg(3, "Bagian biaya bahan", "− " + rp(A.bahan), pa(A.dasar), pa(A.bahan), "kurang")}${btg(4, "Fee dokter", rp(A.fee), 0, pa(A.fee), "emas", `${CONTOH.persen}% × ${rp(A.dasar)}`)}</div>
<div class="fp"><h4>B. Cicilan paket perawatan</h4>${btg(5, "Cicilan diterima", rp(B.net), 0, 100, "biru")}${btg(6, "Bagian biaya lab", "− " + rp(B.lab), pb(B.dasar), pb(B.lab), "kurang")}${btg(7, "Fee dokter", rp(B.fee), 0, pb(B.fee), "emas", `${CONTOH.persen}% × ${rp(B.dasar)}`)}</div>
<div class="ft" data-dari="8" data-kini="8"><span>Perkiraan fee dari kedua contoh</span><b>${rp(A.fee + B.fee)}</b></div><p class="skala">Panjang batang hanya sebanding di dalam contoh yang sama.</p></div>`,
  langkah: [
    ["Tagihan setelah diskon", `Harga ${rp(CONTOH.a.harga)}, diskon ${rp(CONTOH.a.diskon)}.`],
    ["Uang yang diterima", "Pasien baru membayar separuh, jadi yang dihitung juga separuh."],
    ["Potong biaya bahan", `Biaya bahan ${rp(CONTOH.a.bahan)}, dihitung separuh juga.`],
    ["Kalikan persentase", `${CONTOH.persen}% × ${rp(A.dasar)} = ${rp(A.fee)}.`],
    ["Cicilan paket ikut dihitung", `Pasien membayar satu dari tiga cicilan, paket ${rp(CONTOH.b.nilaiPaket)}.`],
    ["Potong biaya lab", `Biaya lab paket ${rp(CONTOH.b.labPaket)}, dipotong sepertiganya.`],
    ["Kalikan persentase", `${CONTOH.persen}% × ${rp(B.dasar)} = ${rp(B.fee)}.`],
    ["Jumlahkan", `${rp(A.fee)} + ${rp(B.fee)} = ${rp(A.fee + B.fee)}.`],
  ],
});

const titik = (n, w, j) => `<li data-dari="${n}" data-kini="${n}"><i>${n}</i><b>${j}</b><span>${w}</span></li>`;
export const baganRecall = bagan({
  id: "bagan-recall", judul: "Perjalanan satu recall", tumpuk: true,
  inti: "Dokter cukup memutuskan sekali. Setelah itu recall pindah sendiri mengikuti tanggal dan jadwal pasien.",
  alt: "Kunjungan disimpan, dokter menentukan recall, recall masuk Jatuh tempo empat belas hari sebelum target, pasien dijadwalkan, lalu recall selesai saat pasien datang.",
  panggung: `<ol class="alur">${titik(1, "hari kunjungan", "Keputusan dokter")}${titik(2, "menunggu tanggal", "Mendatang")}${titik(3, "≤ 14 hari sebelum target", "Jatuh tempo")}${titik(4, "jadwal baru dibuat", "Sudah dijadwalkan")}${titik(5, "pasien datang", "Selesai")}</ol>`,
  langkah: [
    ["Tentukan", "Pilih Perlu recall, jarak hari, dan tujuannya saat menyimpan rekam medis."],
    ["Mendatang", "Recall menunggu di tab Mendatang."],
    ["Jatuh tempo", "Staf menghubungi pasien. Bila lewat lebih dari 7 hari, recall masuk tab Terlewat."],
    ["Dijadwalkan", "Kunjungan baru untuk pasien menandai recall Sudah dijadwalkan."],
    ["Selesai", "Recall tertutup setelah kunjungannya selesai."],
  ],
});

/* ── Perjalanan pasien ── */
const kp = (n, x, y, j, k) => kotak(n, x, y, j, k), pp = (n, d) => `<path class="panah" data-dari="${n}" d="${d}" marker-end="url(#mq)"/>`;
const kepalaPanah = (id) => `<defs><marker id="${id}" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M0 0L10 5L0 10z"/></marker></defs>`;
const duaJalur = (tinggi, a, b) => `<rect class="jalur" x="2" y="2" width="184" height="${tinggi - 4}" rx="16"/><rect class="jalur l" x="194" y="2" width="184" height="${tinggi - 4}" rx="16"/><text class="kj" x="94" y="30">${a}</text><text class="kj" x="286" y="30">${b}</text>`;
export const baganPasien = bagan({
  id: "bagan-pasien", judul: "Perjalanan pasien, dari datang sampai pulang",
  inti: "Satu kunjungan berpindah dari meja depan ke dokter, lalu kembali ke meja depan untuk dibayar.",
  alt: "Dua jalur, meja depan dan dokter. Pasien didaftarkan, dijadwalkan, dan ditampilkan di antrean oleh meja depan. Dokter memeriksa dan menyimpan rekam medis. Meja depan membuat tagihan, menerima pembayaran, lalu menghubungi pasien untuk kontrol.",
  panggung: `<svg class="lab" viewBox="0 0 380 520" aria-hidden="true">${kepalaPanah("mq")}${duaJalur(520, "Meja depan", "Dokter")}
${pp(2, "M94 107V137")}${pp(3, "M94 191V221")}${pp(4, "M166 246H210")}${pp(5, "M286 271V301")}${pp(6, "M214 330H170")}${pp(7, "M94 359V385")}${pp(8, "M94 439V465")}
${kp(1, 94, 82, "Didaftarkan", "dapat nomor RM")}${kp(2, 94, 164, "Dijadwalkan", "dokter dan jam")}${kp(3, 94, 246, "Menunggu", "nomor antrean")}${kp(4, 286, 246, "Diperiksa", "isi rekam medis")}${kp(5, 286, 330, "Selesai", "rekam medis disimpan")}${kp(6, 94, 330, "Siap Ditagih", "buat tagihan")}${kp(7, 94, 412, "Lunas", "cetak bukti bayar")}${kp(8, 94, 490, "Recall", "bila perlu kontrol")}</svg>`,
  langkah: [
    ["Didaftarkan", "Resepsionis mengisi data pasien. Nomor RM dibuat otomatis."],
    ["Dijadwalkan", "Pilih dokter, tanggal, dan jam. Pasien lama langsung ke langkah ini."],
    ["Menunggu", "Nama pasien masuk daftar hari ini. Layar antrean hanya menampilkan nomor, inisial, dan nama dokter."],
    ["Diperiksa", "Dokter mencatat pemeriksaan, diagnosis, tindakan, dan resep."],
    ["Selesai", "Saat rekam medis disimpan, kunjungan selesai dan muncul di kasir."],
    ["Siap Ditagih", "Tindakan dari dokter sudah tertulis di tagihan."],
    ["Lunas", "Uang diterima, bukti bayar dicetak atau dikirim."],
    ["Recall", "Bila dokter meminta kontrol, resepsionis menghubungi pasien saat waktunya tiba."],
  ],
});

/* ── Tagihan ── */
const nota = (n, k, v, kls = "") => `<div class="rm-baris nota ${kls}" data-dari="${n}" data-kini="${n}"><i>${n}</i><span>${k}</span><b>${v}</b></div>`;
const T1 = 450000, OB = 20000, DK = 20000, TOT = T1 + OB - DK, UANG = 500000;
export const baganTagihan = bagan({
  id: "bagan-tagihan", judul: "Dari tindakan dokter sampai kwitansi",
  inti: "Kasir tidak mengetik ulang tindakan. Kasir memeriksa, menambah yang perlu, lalu mencatat uangnya. Angka di sini contoh.",
  alt: `Tagihan contoh yang terisi berurutan: tindakan ${rp(T1)}, obat ${rp(OB)}, diskon ${rp(DK)}, total ${rp(TOT)}, uang diterima ${rp(UANG)}, kembalian ${rp(UANG - TOT)}, lalu tagihan lunas dan dikunci.`,
  panggung: `<div class="rm"><div class="rm-atas"><div><b>Tagihan kunjungan</b><span>Lina Marlina · pasien contoh</span></div><div class="rm-status"><em data-hingga="5">Belum lunas</em><em data-dari="6" class="s1">Lunas</em></div></div>
${nota(1, "Tambal Komposit Kelas I", rp(T1))}${nota(2, "Obat dari stok klinik", rp(OB))}${nota(3, "Diskon", "− " + rp(DK))}${nota(4, "Total bayar", rp(TOT), "jumlah")}${nota(5, "Uang diterima, tunai", rp(UANG))}${nota(6, "Kembalian", rp(UANG - TOT))}
<div class="rm-kaki"><span data-dari="7" data-kini="7"><i>7</i>Kwitansi</span></div></div>`,
  langkah: [
    ["Tindakan sudah terisi", "Daftar tindakan mengikuti catatan dokter dan tidak bisa diubah di kasir."],
    ["Tambahkan obat", "Obat dari stok klinik ikut ditagih. Obat yang ditebus di luar tidak."],
    ["Biaya tambahan dan diskon", "Isi hanya bila ada, sesuai aturan klinik."],
    ["Periksa total", "Bacakan totalnya kepada pasien."],
    ["Catat uang yang diterima", "Pilih metode pembayaran, lalu isi jumlah uangnya."],
    ["Simpan sebagai Lunas", "Uang harus cukup menutup total. Setelah lunas, tagihan dikunci."],
    ["Berikan bukti bayar", "Cetak, atau kirim lewat WhatsApp bila pasien menyetujuinya."],
  ],
});

/* ── Cicilan paket ── */
const P = CONTOH.b, C = feeCicilan({ cicilan: P.cicilan, nilaiPaket: P.nilaiPaket, labPaket: P.labPaket, persen: CONTOH.persen });
const kol = (i) => { const a = i * 2; return `<div class="tm"><h4 data-dari="${a}" data-kini="${a}">Termin ${i}</h4><div class="tumpukan" data-dari="${a}" data-kini="${a}"><i class="kurang" style="height:${(C.lab / C.net) * 100}%"></i><i class="biru" style="height:${((C.dasar - C.fee) / C.net) * 100}%"></i><i class="emas" data-dari="${a + 1}" style="height:${(C.fee / C.net) * 100}%"></i></div><b data-dari="${a}">${rp(C.net)}</b><span data-dari="${a + 1}" data-kini="${a + 1}">Fee ${rp(C.fee)}</span></div>`; };
const jml = [[1, 1, 0, 0], [2, 2, 1, 0], [3, 3, 1, 1], [4, 4, 2, 1], [5, 5, 2, 2], [6, 6, 3, 2], [7, 99, 3, 3]];
export const baganCicilan = bagan({
  id: "bagan-cicilan", judul: "Cicilan paket: uang masuk, sisa, dan fee dokter", tumpuk: true,
  inti: `Setiap cicilan yang dibayar mengurangi sisa pasien dan menambah fee dokter pada bulan uang itu diterima. Contoh paket ${rp(P.nilaiPaket)}, biaya lab ${rp(P.labPaket)}, fee ${CONTOH.persen}%.`,
  alt: `Paket ${rp(P.nilaiPaket)} dibayar tiga termin masing-masing ${rp(P.cicilan)}. Setiap termin dikurangi biaya lab ${rp(C.lab)}, dasar fee ${rp(C.dasar)}, fee ${rp(C.fee)}. Setelah tiga termin, sisa nol dan total fee ${rp(C.fee * 3)}.`,
  panggung: `<div class="cicil">${kol(1)}${kol(2)}${kol(3)}<ul class="kunci"><li><i class="biru"></i>Bagian klinik</li><li><i class="kurang"></i>Biaya lab</li><li><i class="emas"></i>Fee dokter</li></ul>
<div class="saldo">${jml.map(([d, h, b, f]) => `<dl class="ganti" data-dari="${d}"${h < 99 ? ` data-hingga="${h}"` : ""}><div><dt>Sudah dibayar</dt><dd>${rp(P.cicilan * b)}</dd></div><div><dt>Sisa paket</dt><dd>${rp(P.nilaiPaket - P.cicilan * b)}</dd></div><div><dt>Fee terkumpul</dt><dd>${rp(C.fee * f)}</dd></div></dl>`).join("")}</div></div>`,
  langkah: [
    ["Paket disetujui", "Belum ada uang masuk, jadi belum ada fee."],
    ["Termin 1 dibayar", `Kasir memilih Bayar Termin. Sisa paket turun ${rp(P.cicilan)}.`],
    ["Fee termin 1", `(${rp(P.cicilan)} − lab ${rp(C.lab)}) × ${CONTOH.persen}% = ${rp(C.fee)}.`],
    ["Termin 2 dibayar", "Status paket tetap berjalan sampai semua termin lunas."],
    ["Fee termin 2", "Masuk penggajian bulan saat termin 2 diterima."],
    ["Termin 3 dibayar", "Sisa paket menjadi nol."],
    ["Fee termin 3", `Jumlah ketiga fee ${rp(C.fee * 3)}.`],
  ],
});

/* ── Stok dan modal ── */
const L = { ada: 20, hl: 40000, beli: 10, hb: 46000, pakai: 0.4, buang: 5 };
L.jumlah = L.ada + L.beli; L.rata = (L.ada * L.hl + L.beli * L.hb) / L.jumlah; L.susut = +(L.pakai * (1 + L.buang / 100)).toFixed(3); L.modal = Math.round(L.susut * L.rata); L.sisa = +(L.jumlah - L.susut).toFixed(2);
const ang = (x) => x.toLocaleString("id-ID"), stok = (d, h, n, isi, ket) => `<div class="tb-stok ganti" data-dari="${d}"${h < 99 ? ` data-hingga="${h}"` : ""}><div class="rel"><i class="biru" style="width:${isi}%"></i></div><b>${ang(n)} gram</b><span>${ket}</span></div>`;
export const baganStok = bagan({
  id: "bagan-stok", judul: "Dari belanja bahan sampai modal tindakan",
  inti: "Harga bahan dirata-ratakan setiap kali belanja. Saat kunjungan selesai, stok berkurang dan modalnya dicatat. Angka di sini contoh.",
  alt: `Stok resin ${L.ada} gram seharga ${rp(L.hl)} ditambah belanja ${L.beli} gram seharga ${rp(L.hb)} menjadi ${L.jumlah} gram dengan harga rata-rata ${rp(L.rata)}. Satu tambalan memakai ${ang(L.susut)} gram, modalnya ${rp(L.modal)}, sisa ${ang(L.sisa)} gram.`,
  panggung: `<div class="rm stokk"><div class="rm-atas"><div><b>Resin Komposit A2</b><span>bahan contoh</span></div></div><div class="stok-isi">${stok(1, 1, L.ada, (L.ada / L.jumlah) * 100, "stok awal")}${stok(2, 4, L.jumlah, 100, "setelah belanja")}${stok(5, 99, L.sisa, (L.sisa / L.jumlah) * 100, "setelah satu tambalan")}</div>
${nota(1, "Stok awal", `${L.ada} g × ${rp(L.hl)}`)}${nota(2, "Belanja", `${L.beli} g × ${rp(L.hb)}`)}${nota(3, "Harga rata-rata", rp(L.rata) + " / g", "jumlah")}${nota(4, "Resep bahan", `${ang(L.pakai)} g + ${L.buang}% terbuang`)}${nota(5, "Terpakai", `${ang(L.susut)} g`)}${nota(6, "Modal bahan", rp(L.modal), "jumlah")}</div>`,
  langkah: [
    ["Stok awal", "Jumlah dan harga bahan yang sudah ada di gudang."],
    ["Belanja dicatat", "Stok bertambah begitu Anda menekan Proses Pembelian."],
    ["Harga dirata-ratakan", `(${L.ada} × ${rp(L.hl)} + ${L.beli} × ${rp(L.hb)}) ÷ ${L.jumlah} = ${rp(L.rata)}.`],
    ["Resep bahan menentukan pemakaian", "Manajer menulis sekali untuk setiap tindakan, termasuk bagian yang terbuang."],
    ["Kunjungan selesai", "Bahan wajib berkurang sendiri dari stok, dimulai dari yang paling dekat kedaluwarsa."],
    ["Modal dicatat", `${ang(L.susut)} × ${rp(L.rata)} = ${rp(L.modal)}. Angka ini tidak berubah walau harga beli berikutnya naik.`],
  ],
});

/* ── SATUSEHAT ── */
const ks = (n, x, y, j, k) => kotak(n, x, y, j, k), ps = (n, d) => `<path class="panah" data-dari="${n}" d="${d}" marker-end="url(#mr)"/>`;
export const baganSatusehat = bagan({
  id: "bagan-satusehat", judul: "Bagaimana data kunjungan sampai ke SATUSEHAT",
  inti: "Setelah syaratnya lengkap, pengiriman berjalan sendiri. Anda hanya memeriksa yang gagal.",
  alt: "Dua jalur, Dentiva dan SATUSEHAT. Syarat lengkap, kunjungan selesai, masuk antrean, lalu diterima SATUSEHAT. Bila terganggu, dicoba ulang. Bila tetap gagal, manajer memperbaiki data dan mengirim ulang.",
  panggung: `<svg class="lab" viewBox="0 0 380 470" aria-hidden="true">${kepalaPanah("mr")}${duaJalur(470, "Dentiva", "SATUSEHAT")}
${ps(2, "M94 107V143")}${ps(3, "M94 197V233")}${ps(4, "M166 260H210")}${ps(5, "M94 289V325")}${ps(6, "M94 379V415")}<path class="panah" data-dari="6" d="M166 440H180V275H170" marker-end="url(#mr)"/>
<text class="lb k" data-dari="5" x="104" y="312">terganggu</text><text class="lb k" data-dari="6" x="104" y="402">tetap gagal</text><text class="lb" data-dari="4" x="286" y="310">Kunjungan, diagnosis,</text><text class="lb" data-dari="4" x="286" y="328">tindakan, resep, gigi,</text><text class="lb" data-dari="4" x="286" y="346">ringkasan</text>
${ks(1, 94, 82, "Syarat lengkap", "klinik, dokter, pasien")}${ks(2, 94, 170, "Kunjungan Selesai", "dokter menyimpan")}${ks(3, 94, 260, "Antrean", "tiap 5 menit")}${ks(4, 286, 260, "Diterima", "satu per satu")}${ks(5, 94, 352, "Dicoba ulang", "otomatis")}${ks(6, 94, 440, "Gagal Permanen", "perbaiki datanya")}</svg>`,
  langkah: [
    ["Syarat lengkap", "Klinik dan ruangan terhubung, data dokter lengkap, pasien setuju dan identitasnya terisi."],
    ["Kunjungan selesai", "Data mulai disiapkan saat dokter menyimpan rekam medis."],
    ["Masuk antrean", "Dentiva mengirim antrean setiap 5 menit."],
    ["Diterima SATUSEHAT", "Bagian kunjungan dikirim berurutan. Yang berhasil tertulis success."],
    ["Dicoba ulang", "Bila server sedang terganggu, Dentiva mencoba lagi sendiri."],
    ["Gagal Permanen", "Manajer membaca pesannya, memperbaiki data, lalu mengirim ulang."],
  ],
});
