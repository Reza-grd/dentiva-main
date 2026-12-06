# Data Wilayah Administrasi Indonesia (Kemendagri)

Folder ini berisi dataset statis wilayah administrasi Indonesia (Provinsi, Kabupaten/Kota, Kecamatan, Desa/Kelurahan) dengan kode resmi Kemendagri tanpa titik untuk kebutuhan dropdown bertingkat pada pendaftaran dan profil pasien (KMK No. HK.01.07/MENKES/1423/2022).

## Sumber & Lisensi
- **Sumber**: [cahyadsn/wilayah](https://github.com/cahyadsn/wilayah) (`db/wilayah.sql`)
- **Acuan Regulasi**: Kepmendagri No. 300.2.2-2138 Tahun 2025
- **Lisensi**: MIT License (Copyright (c) 2017–2025 Cahya DSN)

## Cakupan & Ukuran
- **38 Provinsi**, **514 Kabupaten/Kota**, **7.285 Kecamatan**, **83.762 Desa/Kelurahan**
- **Ukuran total folder**: ~3,14 MB (3.289.968 byte untuk 39 berkas JSON)
- **Berkas terbesar**: `35.json` (Jawa Timur, ~313 KB)

## Format Kode & Struktur Berkas
Kode Kemendagri disimpan **tanpa titik**:
- Provinsi: 2 digit (`"31"`)
- Kabupaten/Kota: 4 digit (`"3171"`)
- Kecamatan: 6 digit (`"317101"`)
- Desa/Kelurahan: 10 digit (`"3171011001"`)

Berkas:
- `provinces.json`: daftar ringkas seluruh provinsi `[{ "k": "11", "n": "Aceh" }, ...]`
- `<kode_provinsi>.json`: pohon lengkap per provinsi (dimuat secara *lazy* saat provinsi dipilih):
  ```json
  {
    "k": "31",
    "n": "Daerah Khusus Ibukota Jakarta",
    "kab": [
      {
        "k": "3171",
        "n": "Kota Adm. Jakarta Pusat",
        "kec": [
          {
            "k": "317101",
            "n": "Gambir",
            "des": [
              { "k": "3171011001", "n": "Gambir" }
            ]
          }
        ]
      }
    ]
  }
  ```
