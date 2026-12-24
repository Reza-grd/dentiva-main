# Penyiapan klinik bersama Eira

Status: tampilan dan fungsi server selesai dan teruji di laptop. **Belum dirilis.**
Bila fungsi server belum ada, aplikasi tidak menampilkan penyiapan dan tur tetap berjalan seperti biasa.

## Mencoba di laptop

Dari akar repo:

```
node apps/clinic/tests/coba-penyiapan/mulai.mjs
```

| Alamat | Guna |
|---|---|
| `http://127.0.0.1:4180/ulang` | Mulai dari klinik kosong, masuk sebagai manajer |
| `http://127.0.0.1:4180/masuk` | Masuk lagi tanpa menghapus isian |
| `http://127.0.0.1:4180/masuk?peran=dokter` | Sambutan dan tur dokter |
| `http://127.0.0.1:4180/masuk?peran=resepsionis` | Sambutan dan tur resepsionis |

Tambahkan `--bangun` sesudah mengubah kode aplikasi. Untuk server coba kedua, isi `PORT_COBA` dan `FOLDER_COBA` (folder build) supaya yang pertama tidak terganggu. Data hanya ada di memori dan hilang saat server dimatikan.
Server ini tidak pernah menghubungi server Dentiva, dan berada di luar `src` sehingga tidak ikut bundel produksi.

## Letak kode

| Berkas (di `apps/clinic`) | Isi |
|---|---|
| `src/components/penyiapan/` | Jendela, layar, pemicu, tombol buka kembali |
| `src/utils/penyiapanKlinik.js` | Semua hitungan dan penyusunan isian, tanpa tampilan |
| `src/data/penyiapan/` | Data bawaan: layanan, biaya, bahan, takaran |
| `src/services/penyiapanService.js` | Pemanggilan RPC di bawah |
| `tests/coba-penyiapan/mesinPenyiapan.mjs` | Tiruan server untuk mode coba |

| Migrasi (di `supabase/migrations`) | Isi |
|---|---|
| `20261231140000_penyiapan_klinik_dasar` | Tabel kemajuan dan jejak di skema `private` |
| `20261231140100_stok_belum_dihitung` | Tanda "belum dihitung" dan penyesuaian peringatan stok Eira |
| `20261231140200_target_biaya_diteruskan` | Bulan tanpa target memakai target terakhir |
| `20261231140300_templat_bawaan` | Templat SOAP dan edukasi, tanda perlu ditinjau |
| `20261231140400_penyiapan_klinik` | Semua RPC di bawah dan bawaan untuk staf baru |

Uji: `node --test supabase/tests/agent/penyiapan-klinik.test.mjs`.

## Aturan pokok

1. Hanya peran `admin`, dan hanya untuk kliniknya sendiri. `clinic_id` diambil dari sesi, tidak pernah dari argumen.
2. Satu panggilan bagian = satu transaksi. Satu baris salah berarti semuanya batal.
3. Hanya mengisi yang kosong. Baris buatan klinik tidak pernah diubah atau dihapus.
4. Baris buatan penyiapan boleh diperbarui atau dihapus saat bagian disimpan ulang, selama belum diubah siapa pun. Server mencatat baris buatannya beserta sidik isinya di `private.penyiapan_jejak`.
5. `p_kunci` sama dengan panggilan terakhir bagian itu: kembalikan balasan yang sama, jangan menulis lagi.
6. `null` berarti belum diisi. Jangan pernah dianggap jawaban 0.

## RPC

### `penyiapan_klinik_status()`

```
{ boleh, kosong, status, layar, bagian, draf,
  ada: { nama, alamat, telepon, tindakan: [{kode,nama}], biaya: [nama], bahan: [{kode,nama}], dokter } }
```

- `boleh`: pemanggil manajer. Peran lain hanya menerima `{ boleh: false }`, bukan galat.
- `kosong`: belum ada tindakan, biaya, bahan, pasien, maupun kunjungan. Pop-up otomatis hanya untuk klinik kosong.
- `status`: `belum`, `berjalan`, `dilewati`, `selesai`.
- `bagian`: mis. `{ "profil": "selesai", "layanan": "dilewati" }`.
- `ada`: hanya baris milik klinik. Baris penyiapan yang belum disentuh tidak dimasukkan. `dokter` adalah jumlah dokter aktif.

### `penyiapan_klinik_kemajuan(p_status text, p_layar text, p_bagian jsonb, p_draf jsonb)`

Mencatat posisi dan isian sementara. Tidak mengubah data klinik. Balasan `{ ok: true }`.

- `p_status` hanya `berjalan` atau `dilewati`. Status `selesai` tidak pernah turun.
- Bagian yang sudah `selesai` tidak bisa mundur. Dari aplikasi hanya `dilewati` yang diterima.
- `p_draf` null: draf lama dipertahankan.
- Draf memuat rencana gaji, jadi disimpan di server dan hanya terbaca manajer. Jangan simpan di browser.

### Empat bagian: `(p_isi jsonb, p_kunci uuid)`

Balasan semuanya:

```
{ ok: true, ditambah: {…}, dibiarkan: {…}, belum_diisi: {…}, kemajuan: { profil: "selesai", … } }
```

`dibiarkan` = jumlah baris klinik yang tidak disentuh.

**`penyiapan_klinik_profil`**

```
{ alamat|null, telepon|null, ukuran, pasien_per_hari|null, jadwal: [{ hari 0–6, jam_mulai "09:00", jam_selesai "17:00" }] }
```

Menulis `clinic_settings` (`clinic_address`, `clinic_phone`) dan menyimpan jadwal sebagai bawaan klinik. Dokter yang belum punya jadwal langsung mendapatkannya.
Hitungan: `alamat`, `telepon`, `jadwal`.

**`penyiapan_klinik_layanan`**

```
{ layanan: [id], tindakan: [{ kode_treatment, nama_treatment, kategori, harga_dasar, durasi_menit, tier, kode_icd9cm|null, harga_contoh }] }
```

Menulis `treatments`. `harga_contoh` bukan kolom tabel, hanya penanda harga belum diperiksa. Tindakan yang sudah dipakai (kunjungan, rencana perawatan, aturan fee) tidak dihapus.
Sesudah tersimpan, aturan kontrol ulang (`recall_sop_isi_default`) dan templat bawaan ikut terpasang untuk tindakan yang belum punya.
Hitungan: `tindakan`.

**`penyiapan_klinik_keuangan`**

```
{ biaya: [{ nama_biaya, kategori, jumlah_bulanan|null, catatan|null }],
  bobot_estimasi|null,
  gaji: { dokter|null, perawat|null, resepsionis|null } }
```

- Biaya tanpa nominal tidak dibuat barisnya, karena `overhead_costs.jumlah_bulanan` NOT NULL. Dihitung di `belum_diisi.biaya`. Sewa tahunan sudah dibagi 12 oleh aplikasi.
- `overhead_monthly_target` bulan berjalan dibuat hanya bila total dan `bobot_estimasi` ada.
- `gaji.<peran>` = `{ lengkap, compensation_scheme, base_salary_idr|null, default_fee_type, default_fee_value, modal_deduction_mode, … }`, sesuai kolom `staff_compensation_profiles`. Disimpan sebagai bawaan per peran. Bila `lengkap` false, profil tidak dibuat.

Hitungan: `biaya`, `gaji`.

**`penyiapan_klinik_stok`**

```
{ bahan: [{ kode_bahan, nama_bahan, kategori, satuan_dasar, stok_awal|null, stok_minimum|null, harga_beli|null, …aturan pakai obat }],
  takaran: [{ kode_treatment, kode_bahan, qty_rata2 }] }
```

- Menulis `master_bahan` dan `treatment_materials`. Kode KFA selalu dikosongkan.
- `stok_awal` terisi dicatat lewat `stok_opname` dan `stok_movements`, bukan pembelian, supaya tidak muncul di pengeluaran.
- `stok_awal` null ditandai `master_bahan.stok_belum_dihitung`. `harga_beli` null tersimpan 0 karena kolomnya NOT NULL, tetapi tidak ikut dirata-ratakan saat stok masuk. Dihitung di `belum_diisi.stok` dan `belum_diisi.harga_beli`.
- Takaran hanya dipasang pada tindakan yang resepnya kosong atau masih bawaan.

Hitungan: `bahan`, `stok`, `takaran` (jumlah tindakan).

### `penyiapan_klinik_selesai()`

Melengkapi kontrol ulang dan templat, lalu menandai `selesai`. Balasan `{ ok: true, kontrol_ulang: n }`, n = jumlah tindakan yang punya jadwal kontrol ulang.

### `penyiapan_klinik_gaji_bawaan()`

Aturan gaji per peran, atau null. Dipakai formulir staf di Penggajian, terutama perawat yang tidak punya akun.

### `templat_tandai_ditinjau(p_jenis 'soap'|'edukasi', p_id uuid)`

Dokter atau manajer menyatakan templat bawaan sudah diperiksa. Menyunting templat juga menghapus tandanya.

## Galat

| Dari server | Yang dilihat manajer |
|---|---|
| `P0001` dengan pesan Indonesia, mis. "Jam tutup harus sesudah jam buka." | Pesan itu |
| `PGRST202`, `42883`, 404 | Penyiapan tidak tampil |
| Koneksi putus | Isian tetap ada, tombol Coba lagi memakai kunci yang sama |

## Perilaku yang ikut berubah

- **Staf baru**: pemicu di tabel `users` memasang jadwal dan aturan gaji bawaan, dari jalur mana pun akunnya dibuat. Yang sudah diatur tidak ditimpa. Klinik tanpa bawaan tidak berubah. Bila bawaan gagal dipasang, akun tetap jadi.
- **Stok belum dihitung**: tampil "Belum dihitung", tidak masuk peringatan, saran pesan, atau ekspor sebagai 0. Pemakaian tetap tercatat di kartu stok. Tanda hilang setelah opname atau stok masuk pertama. Stok masuk pertama dimulai dari 0.
- **Target biaya bulanan**: bulan yang belum diatur memakai target terakhir. **Ini berlaku untuk semua klinik**, termasuk klinik lama yang pernah mengatur target lalu berhenti. Kunjungan baru mereka kembali memuat biaya operasional. Snapshot lama tidak berubah.
- **Templat edukasi yang belum ditinjau** tidak dikirim lewat WhatsApp. Setelan WhatsApp tidak disentuh.
- **Gaji di Biaya Operasional** tidak lagi disarankan. Data dan rumus yang ada tidak diubah.

## Urutan rilis

1. Edge function `send-visit-notifications` dan `ai-assistant`. Keduanya tetap jalan di server lama.
2. Lima migrasi, berurutan. Aplikasi lama tetap jalan.
3. Aplikasi klinik.

`send-visit-notifications` harus lebih dulu daripada migrasi, karena versi lamanya tidak mengenal tanda "belum ditinjau".

## Membatalkan

- Cukup kembalikan aplikasi ke versi sebelumnya. Server baru aman untuk aplikasi lama.
- Bila server juga harus dikembalikan, langkahnya ada di akhir setiap berkas migrasi. Jalankan dari yang terakhir ke yang pertama.
