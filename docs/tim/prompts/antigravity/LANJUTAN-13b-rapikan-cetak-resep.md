# Prompt Antigravity — LANJUTAN 13b: Rapikan cetak resep (kecil, 1 agen)

> Kerjakan di cabang `antigravity/kmk-p1` yang sama, sebagai commit tambahan di atas 3ab8e31. Aturan LANJUTAN-4 §2 tetap berlaku.

L13 sudah divalidasi Ketua pada 6 Des: cakupan bersih, payload sesuai kontrak, dan Vitest 793/793 di pohon Anda. Tinggal dua hal kecil di `09-resep-tercetak.png`:

1. **Baris tanggal resep:** sekarang tertulis "Telp. 081234567800, 06 Desember 2026 pukul 11.41 WIB". Yang benar adalah **"<Kota klinik>, 06 Desember 2026 pukul 11.41 WIB"**.
   - Kota diambil dari profil klinik (kolom kota/kabupaten, bila ada). Bila tidak ada, tampilkan tanggal saja.
   - Nomor telepon dokter cukup satu baris terpisah di bawah nama dokter.
   - Periksa prop yang dikirim `MedicalRecordForm.jsx` ke `prescriptionPdfGenerator.js`.
2. **Header tabel:** kolom "No" dan "Jumlah" terbungkus menjadi 2 baris. Atur lebar kolom supaya satu baris pada A5/A4.

**Laporan:**
- commit;
- Vitest berkas terkait;
- screenshot `09-resep-tercetak.png` yang baru (timpa).
