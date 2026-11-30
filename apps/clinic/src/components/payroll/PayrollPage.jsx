import React, { useState } from 'react';
import { Calculator, Users, Gift } from 'lucide-react';
import PayrollRunPage from './PayrollRunPage';
import StaffCompensationSettings from './StaffCompensationSettings';
import ClinicBonusRulesSettings from './ClinicBonusRulesSettings';

const TABS = [
  { id: 'hitung', label: 'Hitung & Slip Gaji', icon: Calculator },
  { id: 'kompensasi', label: 'Pengaturan Kompensasi Staf', icon: Users },
  { id: 'bonus', label: 'Aturan Bonus Klinik', icon: Gift },
];

/**
 * Halaman utama Penggajian & Fee Staf (Admin, rute `/admin/penggajian`).
 * Menggabungkan perhitungan periode bulanan dan pengaturan profil kompensasi staf.
 */
export default function PayrollPage({ initialTab = 'hitung' }) {
  const [activeTab, setActiveTab] = useState(initialTab);

  return (
    <div className="p-4 sm:p-6 max-w-7xl mx-auto space-y-6">
      <div className="border-b border-gray-200 dark:border-gray-700">
        <nav className="flex gap-2 overflow-x-auto" aria-label="Tab Penggajian">
          {TABS.map((t) => {
            const Icon = t.icon;
            const active = activeTab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setActiveTab(t.id)}
                className={`inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium border-b-2 whitespace-nowrap transition-colors ${
                  active
                    ? 'border-[var(--color-accent)] text-[var(--color-accent)]'
                    : 'border-transparent text-gray-500 dark:text-gray-400 hover:text-gray-800 dark:hover:text-gray-200'
                }`}
              >
                <Icon size={16} />
                {t.label}
              </button>
            );
          })}
        </nav>
      </div>

      {activeTab === 'hitung' ? (
        <PayrollRunPage />
      ) : activeTab === 'kompensasi' ? (
        <StaffCompensationSettings />
      ) : (
        <ClinicBonusRulesSettings />
      )}
    </div>
  );
}
