# Buku Panduan Dentiva

Sumber buku di https://dentiva.id/panduan (web, PDF, dan kartu ringkas). Semua gambar memakai data contoh.

- `sumber/` naskah tiap bab, bagan, gaya, dan letak penanda gambar (`gambar.json`).
- `skrip/` pengambil gambar layar, perakit, pencetak, pemeriksa, dan penerbit.
- `situs/aset/` huruf dan gambar WebP untuk web; `_mentah/jpg/` gambar untuk PDF.
- Hasil jadi (`situs/*.html`, `situs/*.pdf`), `_app/`, dan tangkapan layar PNG tidak disimpan di repo.

## Mengubah tulisan saja

Jalankan dari folder ini, satu per satu:

    node skrip/rakit.mjs
    node skrip/cetak.mjs
    node skrip/periksa.mjs
    node skrip/terbit.mjs <folder repo dentiva_website>

`terbit.mjs` menyalin hasilnya ke `panduan/` di repo situs. Commit dan push di repo itu yang menerbitkannya.
`cetak.mjs` perlu Chrome, serta Python dengan `pypdf`.

## Mengambil ulang gambar setelah tampilan aplikasi berubah

    SUMBER_APP=<repo>/apps/clinic bash skrip/bangun-app.sh
    node skrip/potret.mjs
    node <repo>/apps/clinic/tests/coba-penyiapan/mulai.mjs      # biarkan berjalan, untuk Bab 2
    node skrip/potret-penyiapan.mjs
    python skrip/gambar.py

Lalu ulangi langkah di atas. Alamat Chrome dan sumber data uji ada di `skrip/layar-app.mjs` (`SUMBER_APP_UJI`).
