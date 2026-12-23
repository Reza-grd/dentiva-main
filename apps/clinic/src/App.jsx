import React, { lazy, Suspense } from 'react';
import { Routes, Route, Navigate, useLocation } from 'react-router-dom';
import { useAuth, isPendingSignup } from './contexts/AuthContext';
import LoginPage from './components/auth/LoginPage';
import SetPasswordPage from './components/auth/SetPasswordPage';
import ClinicUnavailable from './components/auth/ClinicUnavailable';
import CompleteRegistration from './components/auth/CompleteRegistration';
import RegisterClinicPage from './components/auth/RegisterClinicPage';
import ProtectedRoute from './components/auth/ProtectedRoute';
import LoadingSpinner from './components/common/LoadingSpinner';
import TidakDitemukan from './components/common/TidakDitemukan';
import ErrorBoundary from './components/common/ErrorBoundary';
import { AlertTriangle } from 'lucide-react';
import { Card, CardContent } from '@dentiva/ui';
import { Button } from '@dentiva/ui';
import { DOWNLOAD_URL, isDesktop } from './utils/platform';

function ExternalRedirect({ to }) {
  React.useEffect(() => { window.location.replace(to); }, [to]);
  return null;
}

const MainLayout = lazy(() => import('./components/layout/MainLayout'));
const AdminDashboard = lazy(() => import('./components/dashboard/AdminDashboard'));
const DoctorDashboard = lazy(() => import('./components/dashboard/DoctorDashboard'));
const ReceptionistDashboard = lazy(() => import('./components/dashboard/ReceptionistDashboard'));
const PatientRegistration = lazy(() => import('./components/patient/PatientRegistration'));
const PatientList = lazy(() => import('./components/patient/PatientList'));
const PatientDetail = lazy(() => import('./components/patient/PatientDetail'));
const MedicalRecordForm = lazy(() => import('./components/medical-record/MedicalRecordForm'));
const MedicalRecordList = lazy(() => import('./components/medical-record/MedicalRecordList'));
const PaymentForm = lazy(() => import('./components/payment/PaymentForm'));
const PaymentList = lazy(() => import('./components/payment/PaymentList'));
const AiAssistantPage = lazy(() => import('./components/ai/AiAssistantPage'));
const ExpensesPage = lazy(() => import('./components/financial/ExpensesPage'));
const RecallPage = lazy(() => import('./components/recall/RecallPage'));
const CostingDashboard = lazy(() => import('./components/costing/CostingDashboard'));
const TreatmentMaster = lazy(() => import('./components/treatments/TreatmentMaster'));
const LaporanPage = lazy(() => import('./components/reports/LaporanPage'));
const SettingsPage = lazy(() => import('./components/settings/SettingsPage'));
const CheckoutStatusPage = lazy(() => import('./pages/CheckoutStatusPage'));
const PricingPage = lazy(() => import('./pages/PricingPage'));
const ProfilePage = lazy(() => import('./components/profile/ProfilePage'));
const DoctorProfilePage = lazy(() => import('./components/profile/DoctorProfilePage'));
const SchedulePage = lazy(() => import('./components/schedule/SchedulePage'));
const VisitHistory = lazy(() => import('./components/schedule/VisitHistory'));
const DoctorSchedulePage = lazy(() => import('./components/schedule/DoctorSchedulePage'));
const QueueDisplay = lazy(() => import('./components/queue/QueueDisplay'));
const QueueDisplayPage = lazy(() => import('./components/queue/QueueDisplayPage'));
const UserManagementPage = lazy(() => import('./components/admin/UserManagementPage'));
const BookingPage = lazy(() => import('./pages/BookingPage'));
const BookingRequests = lazy(() => import('./components/schedule/BookingRequests'));
const DentalLabPage = lazy(() => import('./components/lab/DentalLabPage'));
const PayrollPage = lazy(() => import('./components/payroll/PayrollPage'));
const PayrollStaffWidget = lazy(() => import('./components/payroll/PayrollStaffWidget'));
const ClinicalAudit5RmPage = lazy(() => import('./components/audit/ClinicalAudit5RmPage'));
const VerifikasiMfaPage = lazy(() => import('./components/auth/VerifikasiMfaPage'));
// Pembaruan otomatis hanya untuk aplikasi desktop (Tauri)
const DesktopUpdater = isDesktop ? lazy(() => import('./components/common/DesktopUpdater')) : null;

function App() {
  const { loading, user, userProfile, accountStatus, signOut, mfaDiperlukan } = useAuth();
  const location = useLocation();

  if (loading) {
    return <LoadingSpinner fullScreen />;
  }

  // Sudah lolos password, menunggu kode verifikasi dua langkah.
  if (user && mfaDiperlukan && location.pathname !== '/atur-password') {
    return <Suspense fallback={<LoadingSpinner fullScreen />}><VerifikasiMfaPage /></Suspense>;
  }

  // Tautan undangan / reset password: boleh dibuka sebelum profil termuat.
  if (location.pathname === '/atur-password') {
    return <SetPasswordPage />;
  }

  // Status pembayaran langganan: harus bisa dibuka klinik yang masih menunggu aktivasi.
  if (user && location.pathname === '/langganan/status') {
    return <Suspense fallback={<LoadingSpinner fullScreen />}><CheckoutStatusPage /></Suspense>;
  }

  // Klinik ditangguhkan / ditutup / belum aktif (dikelola dari Dentiva Console).
  if (user && accountStatus && !accountStatus.has_access) {
    return <ClinicUnavailable />;
  }

  // Pendaftar mandiri yang sudah verifikasi email tapi belum mengirim data klinik.
  if (user && !userProfile && !accountStatus && isPendingSignup(user)) {
    return <CompleteRegistration />;
  }

  if (user && !userProfile) {
    return (
      <div className="min-h-screen flex items-center justify-center relative overflow-hidden bg-slate-50 dark:bg-[#0B0F17] p-4 transition-colors duration-300">
        {/* Decorative blobs */}
        <div className="absolute -top-20 -right-20 w-80 h-80 rounded-full bg-[var(--color-accent)]/10 blur-[60px]" />
        <div className="absolute -bottom-15 -left-10 w-60 h-60 rounded-full bg-[var(--color-accent-secondary)]/10 blur-[50px]" />
        
        <Card className="w-full max-w-md relative z-10">
          <CardContent className="p-8 text-center flex flex-col items-center">
            <div className="w-16 h-16 bg-red-50 dark:bg-red-500/10 rounded-2xl flex items-center justify-center mb-6">
              <AlertTriangle className="text-red-500 dark:text-red-400" size={32} />
            </div>
            
            <h2 className="text-xl font-bold text-gray-900 dark:text-white mb-3">Gagal Memuat Profil</h2>
            <p className="text-sm text-gray-600 dark:text-gray-400 mb-6 leading-relaxed">
              Koneksi ke database bermasalah atau data profil belum lengkap. Silakan hubungi admin atau coba lagi beberapa saat lagi.
            </p>
            
            <div className="w-full bg-gray-50 dark:bg-gray-800/40 p-3 rounded-xl border border-gray-100 dark:border-gray-800 mb-6 text-left">
              <span className="block text-[10px] font-bold text-gray-400 dark:text-gray-500 uppercase tracking-wider mb-1">User ID Debug</span>
              <span className="text-[11px] text-gray-500 dark:text-gray-400 font-mono break-all">{user.id}</span>
            </div>
            
            <div className="flex gap-3 w-full">
              <Button 
                onClick={() => window.location.reload()} 
                variant="primary"
                className="flex-1"
              >
                Coba Lagi
              </Button>
              <Button 
                onClick={signOut} 
                variant="outline"
                className="flex-1"
              >
                Logout
              </Button>
            </div>
          </CardContent>
        </Card>
      </div>
    );
  }

  const getDefaultRoute = () => {
    if (!userProfile) return '/login';
    
    switch (userProfile.role) {
      case 'admin':
        return '/admin';
      case 'dokter':
        return '/dokter';
      case 'resepsionis':
        return '/resepsionis';
      default:
        return '/login';
    }
  };

  return (
    <ErrorBoundary>
      {DesktopUpdater && <Suspense fallback={null}><DesktopUpdater /></Suspense>}
      <Suspense fallback={<LoadingSpinner fullScreen />}>
        <Routes>
          {/* Layar antrean TV (tanpa login): token dibuat admin/resepsionis di menu Layar Antrean.
              /queue-display lama tanpa token menampilkan petunjuk membuat tautan. */}
          <Route path="/antrean/:token" element={<QueueDisplay />} />
          {/* Booking online publik (tanpa login) */}
          <Route path="/booking/:slug" element={<BookingPage />} />
          {/* Halaman unduhan ada di website resmi (dentiva.id/unduh) */}
          <Route path="/unduh" element={<ExternalRedirect to={DOWNLOAD_URL} />} />
          <Route path="/queue-display" element={<QueueDisplay />} />

          <Route path="/login" element={<LoginPage />} />
          <Route path="/daftar" element={user ? <Navigate to="/" replace /> : <RegisterClinicPage />} />

          {/* Lap. Keuangan digabung ke Laporan (tab Keuangan); alamat lama dialihkan agar bookmark tetap jalan. */}
          <Route path="/keuangan" element={<Navigate to="/admin/laporan?tab=keuangan" replace />} />
          {/* Transaksi dulu duplikat Pembayaran; alamat lama dialihkan agar bookmark tetap jalan. */}
          <Route path="/resepsionis/transaksi" element={<Navigate to="/resepsionis/pembayaran" replace />} />

          {/* Satu shell MainLayout ter-mount untuk semua rute terproteksi (tanpa teardown Sidebar/TopBar/Eira saat pindah rute) */}
          <Route
            element={(
              <ProtectedRoute>
                <Suspense fallback={<LoadingSpinner fullScreen />}>
                  <MainLayout />
                </Suspense>
              </ProtectedRoute>
            )}
          >
            <Route path="/booking-requests" element={
              <ProtectedRoute allowedRoles={['resepsionis']}>
                <BookingRequests />
              </ProtectedRoute>
            } />

            <Route path="/layar-antrean" element={
              <ProtectedRoute allowedRoles={['admin', 'resepsionis']}>
                <QueueDisplayPage />
              </ProtectedRoute>
            } />

            <Route path="/admin/*" element={
              <ProtectedRoute allowedRoles={['admin']}>
                <AdminDashboard />
              </ProtectedRoute>
            } />

            <Route path="/dokter/*" element={
              <ProtectedRoute allowedRoles={['dokter']}>
                <DoctorDashboard />
              </ProtectedRoute>
            } />

            <Route path="/resepsionis/*" element={
              <ProtectedRoute allowedRoles={['resepsionis']}>
                <ReceptionistDashboard />
              </ProtectedRoute>
            } />

            <Route path="/pasien" element={
              <ProtectedRoute allowedRoles={['dokter', 'resepsionis']}>
                <PatientList />
              </ProtectedRoute>
            } />

            <Route path="/pasien/daftar" element={
              <ProtectedRoute allowedRoles={['resepsionis']}>
                <PatientRegistration />
              </ProtectedRoute>
            } />

            <Route path="/pasien/:patientId" element={
              <ProtectedRoute allowedRoles={['dokter', 'resepsionis']}>
                <PatientDetail />
              </ProtectedRoute>
            } />

            <Route path="/pasien/:patientId/kunjungan" element={
              <ProtectedRoute allowedRoles={['dokter', 'resepsionis']}>
                <VisitHistory />
              </ProtectedRoute>
            } />

            <Route path="/rekam-medis/:patientId" element={
              <ProtectedRoute allowedRoles={['dokter']}>
                <MedicalRecordForm />
              </ProtectedRoute>
            } />

            <Route path="/pembayaran/:visitId" element={
              <ProtectedRoute allowedRoles={['resepsionis']}>
                <PaymentForm />
              </ProtectedRoute>
            } />

            <Route path="/resepsionis/pembayaran/:visitId" element={
              <ProtectedRoute allowedRoles={['resepsionis']}>
                <PaymentForm />
              </ProtectedRoute>
            } />

            <Route path="/dokter/lab-gigi" element={
              <ProtectedRoute allowedRoles={['dokter']}>
                <DentalLabPage />
              </ProtectedRoute>
            } />

            <Route path="/resepsionis/lab-gigi" element={
              <ProtectedRoute allowedRoles={['resepsionis']}>
                <DentalLabPage />
              </ProtectedRoute>
            } />

            <Route path="/admin/treatments" element={
              <ProtectedRoute allowedRoles={['admin']}>
                <TreatmentMaster />
              </ProtectedRoute>
            } />

            <Route path="/admin/costing" element={
              <ProtectedRoute allowedRoles={['admin']}>
                <CostingDashboard />
              </ProtectedRoute>
            } />

            <Route path="/admin/pengeluaran" element={
              <ProtectedRoute allowedRoles={['admin']}>
                <ExpensesPage />
              </ProtectedRoute>
            } />

            <Route path="/admin/penggajian" element={
              <ProtectedRoute allowedRoles={['admin']}>
                <PayrollPage />
              </ProtectedRoute>
            } />

            <Route path="/admin/simulator" element={
              <ProtectedRoute allowedRoles={['admin']}>
                <Navigate to="/admin/penggajian?tab=simulator" replace />
              </ProtectedRoute>
            } />

            <Route path="/admin/audit-klinis" element={
              <ProtectedRoute allowedRoles={['admin']}>
                <ClinicalAudit5RmPage />
              </ProtectedRoute>
            } />

            <Route path="/dokter/audit-klinis" element={
              <ProtectedRoute allowedRoles={['dokter']}>
                <ClinicalAudit5RmPage />
              </ProtectedRoute>
            } />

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

            <Route path="/resepsionis/recall" element={
              <ProtectedRoute allowedRoles={['resepsionis']}>
                <RecallPage />
              </ProtectedRoute>
            } />
            <Route path="/dokter/recall" element={
              <ProtectedRoute allowedRoles={['dokter']}>
                <RecallPage />
              </ProtectedRoute>
            } />
            <Route path="/admin/recall" element={
              <ProtectedRoute allowedRoles={['admin']}>
                <Navigate to="/admin/pengaturan?tab=sop-recall" replace />
              </ProtectedRoute>
            } />

            <Route path="/admin/asisten-ai" element={
              <ProtectedRoute allowedRoles={['admin']}>
                <AiAssistantPage />
              </ProtectedRoute>
            } />

            <Route path="/admin/laporan" element={
              <ProtectedRoute allowedRoles={['admin']}>
                <LaporanPage />
              </ProtectedRoute>
            } />

            <Route path="/admin/pengaturan" element={
              <ProtectedRoute allowedRoles={['admin']}>
                <SettingsPage />
              </ProtectedRoute>
            } />

            <Route path="/admin/pengguna" element={
              <ProtectedRoute allowedRoles={['admin']}>
                <UserManagementPage />
              </ProtectedRoute>
            } />

            <Route path="/admin/audit-log" element={
              <ProtectedRoute allowedRoles={['admin']}>
                <Navigate to="/admin/pengguna?tab=log" replace />
              </ProtectedRoute>
            } />

            <Route path="/profil" element={<ProfilePage />} />
            <Route path="/pengaturan" element={<SettingsPage />} />
            <Route path="/pricing" element={<PricingPage />} />

            <Route path="/admin/jadwal-dokter" element={
              <ProtectedRoute allowedRoles={['admin']}>
                <DoctorSchedulePage />
              </ProtectedRoute>
            } />

            <Route path="/dokter/jadwal" element={
              <ProtectedRoute allowedRoles={['dokter']}>
                <SchedulePage />
              </ProtectedRoute>
            } />

            <Route path="/dokter/rekam-medis" element={
              <ProtectedRoute allowedRoles={['dokter']}>
                <MedicalRecordList />
              </ProtectedRoute>
            } />

            <Route path="/dokter/profil-dokter" element={
              <ProtectedRoute allowedRoles={['dokter']}>
                <DoctorProfilePage />
              </ProtectedRoute>
            } />

            <Route path="/dokter/kunjungan" element={
              <ProtectedRoute allowedRoles={['dokter']}>
                <VisitHistory />
              </ProtectedRoute>
            } />

            <Route path="/resepsionis/kunjungan" element={
              <ProtectedRoute allowedRoles={['resepsionis']}>
                <VisitHistory />
              </ProtectedRoute>
            } />

            <Route path="/resepsionis/jadwal" element={
              <ProtectedRoute allowedRoles={['resepsionis']}>
                <SchedulePage />
              </ProtectedRoute>
            } />

            <Route path="/resepsionis/pembayaran" element={
              <ProtectedRoute allowedRoles={['resepsionis']}>
                <PaymentList />
              </ProtectedRoute>
            } />
          </Route>

          <Route path="/" element={<Navigate to={getDefaultRoute()} replace />} />
          <Route path="*" element={userProfile ? <TidakDitemukan beranda={getDefaultRoute()} /> : <Navigate to={getDefaultRoute()} replace />} />
        </Routes>
      </Suspense>
    </ErrorBoundary>
  );
}

export default App;