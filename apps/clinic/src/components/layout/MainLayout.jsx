import React, { lazy, Suspense, useState } from 'react';
import { Outlet, useLocation } from 'react-router-dom';
import Sidebar from '../common/Sidebar';
import TopBar from './TopBar';
import BottomNav from '../common/BottomNav';
import AnnouncementBanner from './AnnouncementBanner';
import LoadingSpinner from '../common/LoadingSpinner';
import PageTransition from '../common/PageTransition';
import PemicuPenyiapan from '../penyiapan/PemicuPenyiapan';
import { usePenyiapan } from '../penyiapan/penyiapanState';

const DentiGuideWidget = lazy(() => import('../ai/DentiGuideWidget'));
const EiraTour = lazy(() => import('../tour/EiraTour'));
const PilihPaketModal = lazy(() => import('../billing/PilihPaketModal'));

const MainLayout = ({ children }) => {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const location = useLocation();
  const { versiLatar } = usePenyiapan();

  return (
    <div className="flex h-screen overflow-hidden bg-background transition-colors duration-300">
      {/* Skip to Content link for keyboard accessibility */}
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:absolute focus:top-3 focus:left-3 focus:z-50 focus:px-4 focus:py-2 focus:bg-[var(--color-accent)] focus:text-white focus:rounded-xl focus:shadow-lg focus:outline-none focus:ring-2 focus:ring-white"
      >
        Lompati ke Konten Utama
      </a>

      <Sidebar isOpen={sidebarOpen} onClose={() => setSidebarOpen(false)} />
      
      <div className="flex flex-1 flex-col overflow-hidden relative z-10">
        <TopBar onMenuClick={() => setSidebarOpen(true)} />
        
        <main
          id="main-content"
          tabIndex={-1}
          className="flex-1 overflow-y-auto overflow-x-hidden p-4 md:p-6 lg:px-8 lg:py-6 pb-20 md:pb-8 app-isi focus:outline-none"
        >
          <div className="max-w-[1400px] mx-auto w-full">
            <AnnouncementBanner />
            <Suspense fallback={<LoadingSpinner bentuk="halaman" />}>
              <PageTransition key={versiLatar ? `${location.pathname}#${versiLatar}` : location.pathname}>
                {children ?? <Outlet />}
              </PageTransition>
            </Suspense>
          </div>
        </main>

        {/* Mobile Bottom Navigation Bar */}
        <BottomNav />
      </div>

      {/* Eira Pemandu: pendamping mengambang untuk semua peran (otak lokal, tanpa kuota AI) */}
      <Suspense fallback={null}>
        <DentiGuideWidget />
      </Suspense>

      {/* Penyiapan klinik baru bersama Eira: khusus manajer, tampil sebelum tur dan popup paket */}
      <PemicuPenyiapan />

      {/* Tur pengenalan bersama Eira untuk pengguna baru (bisa diulang dari menu profil) */}
      <Suspense fallback={null}>
        <EiraTour />
      </Suspense>

      {/* Popup pilihan paket untuk Manajer Klinik yang masih uji coba / menunggak (sekali per login) */}
      <Suspense fallback={null}>
        <PilihPaketModal />
      </Suspense>
    </div>
  );
};

export default MainLayout;
