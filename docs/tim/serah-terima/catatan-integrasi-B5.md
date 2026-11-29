# Catatan Integrasi Paket B5 · Penggajian & Fee Staf

Dokumen ini disiapkan oleh **Agen 2 (Pengembang B5)** untuk **Koordinator** agar pemasangan rute, menu, widget staf, dan dropdown asisten pendamping setelah merge cabang `antigravity/agen2-B5` dapat dilakukan dengan cepat dan tanpa konflik.

> Sesuai instruksi isolasi berkas, cabang `antigravity/agen2-B5` **tidak menyentuh** `App.jsx`, `Sidebar.jsx`, `SettingsPage.jsx`, `MedicalRecordForm.jsx`, `package.json`, `supabase/**`, `infra/**`, atau `.github/**`.

---

## 1. Berkas Baru yang Ditambahkan di Cabang `antigravity/agen2-B5`

- `apps/clinic/src/services/payrollService.js` — CRUD profil kompensasi & override aturan fee, pemanggil RPC K5 (`hitung_payroll_periode`, `finalisasi_payroll`, `daftar_asisten_pendamping`, `estimasi_fee_saya`), label Bahasa Indonesia, label `Basis: uang masuk` (aman bila kolom `fee_basis` belum ada), dan helper murni pratinjau `pratinjauFee`.
- `apps/clinic/src/utils/payrollSlipPdf.js` — Generator PDF slip gaji per staf (`unduhSlipGajiPdf`) & semua staf (`unduhSlipGajiSemuaPdf`) memakai `jspdf` & `jspdf-autotable` yang sudah ada (tanpa data pasien).
- `apps/clinic/src/components/payroll/PayrollPage.jsx` — Halaman utama Admin yang menggabungkan tab **Hitung & Slip Gaji** (`PayrollRunPage`) dan tab **Pengaturan Kompensasi Staf** (`StaffCompensationSettings`).
- `apps/clinic/src/components/payroll/PayrollRunPage.jsx` — Halaman hitung periode bulanan, edit bonus/potongan/catatan saat draf, modal rincian per tindakan tanpa data pasien, dialog **Setujui & Kunci**, dialog **Catat ke Pengeluaran** (dengan peringatan `ada_overhead_gaji`), serta unduh PDF.
- `apps/clinic/src/components/payroll/StaffCompensationSettings.jsx` — Pengaturan profil kompensasi staf (gabungan pengguna klinik + perawat/asisten tanpa akun) dan override aturan fee per tindakan/kategori.
- `apps/clinic/src/components/payroll/AssistantStaffSelect.jsx` — Dropdown opsional **Perawat / Asisten Pendamping** (dari RPC `daftar_asisten_pendamping`) untuk menyimpan `visits.asisten_staff_id`.
- `apps/clinic/src/components/payroll/PayrollStaffWidget.jsx` — Widget transparansi staf (Dokter & Resepsionis): kartu **Estimasi Fee Bulan Ini** (`Perkiraan, belum final` + `Basis: uang masuk`) dan daftar **Slip Gaji Saya** (rincian + unduh PDF).
- `apps/clinic/src/test/payrollService.test.jsx`, `payrollSlipPdf.test.jsx`, `payrollUi.test.jsx` — Rangkaian tes Vitest B5.

---

## 2. Pemasangan Rute di `apps/clinic/src/App.jsx`

1. Tambahkan lazy import di bagian atas `App.jsx`:
   ```jsx
   const PayrollPage = lazy(() => import('./components/payroll/PayrollPage'));
   const PayrollStaffWidget = lazy(() => import('./components/payroll/PayrollStaffWidget'));
   ```
2. Tambahkan rute Admin tepat setelah rute `/admin/pengeluaran` (sekitar baris 260):
   ```jsx
   <Route path="/admin/penggajian" element={
     <ProtectedRoute allowedRoles={['admin']}>
       <PayrollPage />
     </ProtectedRoute>
   } />
   ```
3. (Opsional, bila staf juga ingin membuka halaman khusus slip gaji dari menu) Tambahkan rute Dokter & Resepsionis:
   ```jsx
   <Route path="/dokter/slip-gaji" element={
     <ProtectedRoute allowedRoles={['dokter']}>
       <div className="p-4 sm:p-6 max-w-5xl mx-auto">
         <PayrollStaffWidget />
       </div>
     </ProtectedRoute>
   } />
   <Route path="/resepsionis/slip-gaji" element={
     <ProtectedRoute allowedRoles={['resepsionis']}>
       <div className="p-4 sm:p-6 max-w-5xl mx-auto">
         <PayrollStaffWidget />
       </div>
     </ProtectedRoute>
   } />
   ```

---

## 3. Pemasangan Menu di `apps/clinic/src/components/common/Sidebar.jsx`

1. Import ikon `Wallet` dari `lucide-react`.
2. Pada grup `KEUANGAN` milik `admin` (setelah `Pengeluaran`):
   ```jsx
   { icon: Wallet, label: 'Penggajian & Fee', path: `${baseUrl}/penggajian` },
   ```
3. (Opsional) Pada grup `AKUN` milik `dokter` dan bagian akhir menu `resepsionis`:
   ```jsx
   { icon: Wallet, label: 'Fee & Slip Gaji', path: `${baseUrl}/slip-gaji` },
   ```

---

## 4. Pemasangan Dropdown Asisten Pendamping di `apps/clinic/src/components/medical-record/MedicalRecordForm.jsx`

1. Import komponen:
   ```jsx
   import AssistantStaffSelect from '../payroll/AssistantStaffSelect';
   ```
2. Tambahkan state `asistenStaffId` (inisialisasi dari `visit.asisten_staff_id || null` saat memuat kunjungan yang sudah ada):
   ```jsx
   const [asistenStaffId, setAsistenStaffId] = useState(null);
   ```
3. Render `<AssistantStaffSelect />` di bagian informasi kunjungan / sebelum tombol simpan:
   ```jsx
   <AssistantStaffSelect
     value={asistenStaffId}
     onChange={setAsistenStaffId}
     disabled={simulasi || saving}
   />
   ```
4. Sertakan `asisten_staff_id: asistenStaffId || null` pada payload `insert` / `update` tabel `visits` (di `MedicalRecordForm.jsx` atau `visitService.js`).

---

## 5. Pemasangan Widget Transparansi Staf di Dashboard & (Opsional) `SettingsPage.jsx`

- **Dashboard Dokter (`apps/clinic/src/components/dashboard/DoctorDashboard.jsx`)** dan **Dashboard Resepsionis (`apps/clinic/src/components/dashboard/ReceptionistDashboard.jsx`)**:
  Import `PayrollStaffWidget` dari `../payroll/PayrollStaffWidget` dan tampilkan sebagai bagian/kartu di bawah ringkasan utama dashboard (atau cukup lewat rute `/dokter/slip-gaji` & `/resepsionis/slip-gaji` di atas).
- **SettingsPage (`apps/clinic/src/components/settings/SettingsPage.jsx`)** (opsional):
  `StaffCompensationSettings` sudah tersedia sebagai tab kedua di `PayrollPage` (`/admin/penggajian`). Jika Koordinator juga ingin menampilkannya di tab `SettingsPage`, cukup tambahkan tab `'kompensasi-staf'` (admin only) yang merender `<StaffCompensationSettings />`.

---

## 6. Catatan KV2 (Basis: uang masuk)

Seluruh tampilan B5 (`StaffCompensationSettings`, `PayrollRunPage`, `PayrollStaffWidget`, dan `payrollSlipPdf`) sudah menampilkan badge **`Basis: uang masuk`** lewat helper `getFeeBasisLabel(profil)` yang membaca `profil?.fee_basis` bila kolom tersebut sudah hadir setelah migrasi KV2, dan jatuh aman ke `'Basis: uang masuk'` bila belum ada.
