import React, { useState, useEffect } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Calculator, Users, Gift, Sliders } from 'lucide-react';
import PayrollRunPage from './PayrollRunPage';
import StaffCompensationSettings from './StaffCompensationSettings';
import ClinicBonusRulesSettings from './ClinicBonusRulesSettings';
import FinancialSimulatorPage from '../financial/FinancialSimulatorPage';

const TABS = [
  { id: 'hitung', label: 'Hitung & Slip Gaji', icon: Calculator },
  { id: 'kompensasi', label: 'Pengaturan Kompensasi Staf', icon: Users },
  { id: 'bonus', label: 'Aturan Bonus Klinik', icon: Gift },
  { id: 'simulator', label: 'Simulator', icon: Sliders },
];

const VALID_TABS = new Set(TABS.map((t) => t.id));

/**
 * Halaman utama Penggajian & Fee Staf (Admin, rute `/admin/penggajian`).
 * Menggabungkan perhitungan periode bulanan, kompensasi staf, aturan bonus, dan simulator skema gaji.
 */
export default function PayrollPage({ initialTab = 'hitung' }) {
  const [searchParams, setSearchParams] = useSearchParams();
  const queryTab = searchParams.get('tab');
  const resolvedInitial = VALID_TABS.has(queryTab) ? queryTab : initialTab;
  const [activeTab, setActiveTab] = useState(resolvedInitial);

  useEffect(() => {
    if (queryTab && VALID_TABS.has(queryTab)) {
      setActiveTab(queryTab);
    } else if (!queryTab) {
      setActiveTab(initialTab);
    }
  }, [queryTab, initialTab]);

  const selectTab = (tabId) => {
    setActiveTab(tabId);
    if (tabId === 'hitung') {
      const next = new URLSearchParams(searchParams);
      next.delete('tab');
      setSearchParams(next, { replace: true });
    } else {
      const next = new URLSearchParams(searchParams);
      next.set('tab', tabId);
      setSearchParams(next, { replace: true });
    }
  };

  return (
    <div className="p-4 sm:p-6 max-w-7xl mx-auto space-y-6">
      <div className="bilah-tab border-b border-gray-200 dark:border-gray-700">
        <nav className="flex gap-2 overflow-x-auto" aria-label="Tab Penggajian" role="tablist">
          {TABS.map((t) => {
            const Icon = t.icon;
            const active = activeTab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => selectTab(t.id)}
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
      ) : activeTab === 'bonus' ? (
        <ClinicBonusRulesSettings />
      ) : (
        <FinancialSimulatorPage />
      )}
    </div>
  );
}
