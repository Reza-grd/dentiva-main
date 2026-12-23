import React, { useState, useEffect, useCallback } from 'react';
import { Routes, Route, useNavigate } from 'react-router-dom';
import { visitService } from '../../services/visitService';
import { paymentService } from '../../services/paymentService';
import { cashierShiftService } from '../../services/cashierShiftService';
import { supabase } from '../../services/supabase';
import { useAuth } from '../../contexts/AuthContext';
import { useToast } from '../common/ToastNotification';
import { getGreeting, formatDateFull, formatRupiah, formatLocalISO } from '../../utils/dateUtils';
import {
  UserPlus, DollarSign, Calendar, AlertCircle, CheckCircle,
  Clock, RefreshCw, Activity, ArrowRight, Users, Wallet,
} from 'lucide-react';
import {
  BarChart, Bar, XAxis, YAxis, ResponsiveContainer, Tooltip,
} from 'recharts';
import { Card, CardHeader, CardTitle, CardContent } from '@dentiva/ui';
import { Badge } from '@dentiva/ui';
import { Button } from '@dentiva/ui';
import PageTransition from '../common/PageTransition';
import AiBriefCard from './AiBriefCard';
import DueInstallmentsWidget from '../treatment-plan/DueInstallmentsWidget';
import LabAlertsWidget from '../lab/LabAlertsWidget';
import CashierClosingModal from '../payment/CashierClosingModal';
import StandarStat from '../ui/StatCard';
import { gerakGrafik } from '../../utils/gerak';
import { namaPanggilan } from '../../utils/stringUtils';
import { statusPembayaranKunjungan } from '../../utils/pembayaranKunjungan';

// ─── Status Badge ─────────────────────────────────────────────────────────────
const StatusBadge = ({ status }) => {
  const map = {
    scheduled: { label: 'Terjadwal',   cls: 'bg-blue-50 text-blue-700 border border-blue-200' },
    ongoing:   { label: 'Berlangsung', cls: 'bg-amber-50 text-amber-700 border border-amber-200' },
    completed: { label: 'Selesai',     cls: 'bg-emerald-50 text-emerald-700 border border-emerald-200' },
    cancelled: { label: 'Dibatalkan',  cls: 'bg-red-50 text-red-600 border border-red-200' },
  };
  const { label, cls } = map[status] || { label: status, cls: 'bg-gray-100 text-gray-600 border border-gray-200' };
  return (
    <span className={`px-2.5 py-1 text-xs font-semibold rounded-full ${cls}`}>
      {label}
    </span>
  );
};

// ─── Stat Card ────────────────────────────────────────────────────────────────
// Kartu angka memakai komponen standar (tanpa lingkaran ikon / ikon samar). Warna lama → nada makna.
const nadaDari = (c = '') => (/emerald|green/.test(c) ? 'baik' : /amber|orange|yellow/.test(c) ? 'waspada' : /red|rose/.test(c) ? 'bahaya' : 'netral');
const StatCard = ({ label, value, valueColor, loading, subtitle, trend, trendLabel }) => (
  <StandarStat naik label={label} value={value} hint={subtitle} tone={nadaDari(valueColor)} loading={loading} trend={trend} trendLabel={trendLabel} />
);

export function buildReceptionistLast7DaysSeries(visits = [], baseDate = new Date()) {
  const counts = new Map();
  for (const v of visits || []) {
    if (!v || v.status === 'cancelled' || !v.tanggal_kunjungan) continue;
    const key = String(v.tanggal_kunjungan).slice(0, 10);
    counts.set(key, (counts.get(key) || 0) + 1);
  }
  const series = [];
  for (let offset = 6; offset >= 0; offset -= 1) {
    const d = new Date(baseDate.getFullYear(), baseDate.getMonth(), baseDate.getDate() - offset);
    const iso = formatLocalISO(d);
    series.push({
      tanggal: iso,
      day: d.toLocaleDateString('id-ID', { weekday: 'short' }),
      label: d.toLocaleDateString('id-ID', { day: 'numeric', month: 'short' }),
      kunjungan: counts.get(iso) || 0,
    });
  }
  return series;
}

// ─── MAIN ─────────────────────────────────────────────────────────────────────
const ReceptionistDashboard = () => {
  const [todayVisits, setTodayVisits] = useState([]);
  const [weeklyVisits, setWeeklyVisits] = useState([]);
  const [pendingPayments, setPendingPayments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [cashierModalOpen, setCashierModalOpen] = useState(false);
  const [hasOpenShift, setHasOpenShift] = useState(false);
  const { userProfile } = useAuth();
  const navigate = useNavigate();
  const toast = useToast();

  const handleUpdateStatus = async (visitId, newStatus) => {
    try {
      const res = await visitService.updateVisit(visitId, { status: newStatus });
      if (res.success) {
        toast.success(`Status kunjungan berhasil diubah menjadi ${newStatus === 'ongoing' ? 'Berlangsung' : 'Selesai'}`);
        loadDashboardData();
        if (newStatus === 'completed') {
          navigate(`/resepsionis/pembayaran/${visitId}`);
        }
      } else {
        toast.error(res.error || 'Gagal mengubah status');
      }
    } catch (err) {
      console.error('Error updating status:', err);
      toast.error('Terjadi kesalahan saat mengubah status');
    }
  };

  const loadDashboardData = useCallback(async () => {
    setLoading(true);
    const now = new Date();
    const start7 = formatLocalISO(new Date(now.getFullYear(), now.getMonth(), now.getDate() - 6));
    const endToday = formatLocalISO(now);

    const [visitsResult, weekResult, paymentsResult, shiftsResult] = await Promise.all([
      visitService.getTodayVisits(),
      visitService.getAllVisitsWithPayments({
        dateFrom: start7,
        dateTo: endToday,
        page: 1,
        limit: 200,
      }),
      paymentService.getPendingPayments(),
      cashierShiftService.getShifts({ limit: 5 }),
    ]);
    if (visitsResult.success) setTodayVisits(visitsResult.data || []);
    if (weekResult.success) {
      setWeeklyVisits(weekResult.data || []);
    } else {
      setWeeklyVisits([]);
    }
    if (paymentsResult.success) setPendingPayments(paymentsResult.data || []);
    if (shiftsResult.success && Array.isArray(shiftsResult.data)) {
      setHasOpenShift(shiftsResult.data.some((s) => s.status === 'buka'));
    }
    setLoading(false);
  }, []);

  
  useEffect(() => {
    loadDashboardData();

    // Subscribe to realtime visits changes
    const visitsChannel = supabase.channel('public:visits')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'visits' }, () => {
        loadDashboardData();
      })
      .subscribe();

    return () => {
      supabase.removeChannel(visitsChannel);
    };
  }, [loadDashboardData]);


  const sudahBayar = todayVisits.filter((v) => v.status === 'completed').length;
  // Kunjungan selesai 7 hari terakhir yang belum lunas, termasuk yang belum punya tagihan sama sekali
  // (dulu hanya menghitung baris payments berstatus pending, sehingga kunjungan tanpa tagihan tidak terhitung).
  const belumBayar = weeklyVisits.filter(
    (v) => v.status === 'completed' && statusPembayaranKunjungan(v) !== 'paid'
  ).length;
  const totalPending = pendingPayments.reduce((s, p) => s + parseFloat(p.total_bayar || 0), 0);

  const weekData = buildReceptionistLast7DaysSeries(weeklyVisits);
  const total7Hari = weekData.reduce((sum, item) => sum + item.kunjungan, 0);

  return (
    <Routes>
      <Route index element={
        <PageTransition>
        <div className="max-w-6xl mx-auto space-y-6">

          {/* ── Header ───────────────────────────────────────────── */}
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div>
              <h1 className="text-[22px] md:text-[26px] font-medium leading-tight text-text-primary">
                {getGreeting()}, {namaPanggilan(userProfile?.full_name) || 'Resepsionis'}
              </h1>
              <p className="text-gray-500 dark:text-gray-400 text-sm mt-1">{formatDateFull(new Date())}</p>
            </div>
            <div className="flex flex-wrap items-center gap-2.5 self-start sm:self-auto">
              <button
                type="button"
                onClick={() => setCashierModalOpen(true)}
                className={`flex items-center gap-2 px-4 py-2.5 text-sm font-semibold rounded-xl transition-colors shadow-sm ${
                  hasOpenShift
                    ? 'bg-amber-600 hover:bg-amber-700 text-white'
                    : 'border border-border bg-card text-text-primary hover:bg-background'
                }`}
              >
                <Wallet size={15} />
                {hasOpenShift ? 'Tutup Kasir' : 'Buka Kasir'}
              </button>
              <button
                onClick={() => navigate('/pasien/daftar')}
                className="flex items-center gap-2 px-5 py-2.5 bg-[var(--color-accent)] hover:bg-[var(--color-accent-secondary)] text-white text-sm font-semibold rounded-xl transition-colors shadow-sm"
              >
                <UserPlus size={15} />
                Tambah Kunjungan
              </button>
              <button
                onClick={loadDashboardData}
                className="flex items-center gap-2 px-4 py-2.5 rounded-xl glass-input text-sm hover:bg-gray-100/50 dark:hover:bg-gray-800/50 transition-colors shadow-sm"
              >
                <RefreshCw size={14} />
              </button>
            </div>
          </div>

          {/* ── Catatan tugas dari Asisten AI (tanpa angka keuangan) ── */}
          <AiBriefCard variant="staff" />

          {/* ── Stats Row ────────────────────────────────────────── */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <StatCard
              label="Antrean Hari Ini"
              value={todayVisits.length}
              icon={Calendar}
              iconBg="bg-[var(--color-accent)]/10"
              iconColor="text-[var(--color-accent)]"
              valueColor="text-[var(--color-accent)]"
              loading={loading}
            />
            <StatCard
              label="Sudah Selesai"
              value={sudahBayar}
              icon={CheckCircle}
              iconBg="bg-emerald-50"
              iconColor="text-emerald-600"
              valueColor="text-emerald-600"
              loading={loading}
            />
            <StatCard
              label="Belum Bayar"
              value={belumBayar}
              subtitle="kunjungan selesai 7 hari"
              icon={Clock}
              iconBg="bg-amber-50"
              iconColor="text-amber-500"
              valueColor="text-amber-600"
              loading={loading}
            />
            <StatCard
              label="Belum Lunas"
              value={formatRupiah(totalPending)}
              icon={DollarSign}
              iconBg="bg-red-50"
              iconColor="text-red-500"
              valueColor="text-red-600"
              loading={loading}
              subtitle="belum terbayar"
            />
          </div>

          {/* ── Antrian Real-time ────────────────────────────────── */}
          <Card>
            <CardHeader className="flex flex-row items-center justify-between py-4 border-b border-gray-100 dark:border-gray-800 bg-gray-50/50 dark:bg-gray-800/50">
              <div className="flex items-center gap-2">
                <div className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                <CardTitle className="text-base font-semibold text-gray-900 dark:text-gray-100">Antrean Langsung</CardTitle>
              </div>
              <Badge variant="default" className="bg-gray-100 text-gray-500">
                {todayVisits.length} antrean
              </Badge>
            </CardHeader>
            <CardContent className="p-0">

            {loading ? (
              <div className="p-5 space-y-3">
                {[1,2,3].map((i) => (
                  <div key={i} className="animate-pulse flex gap-3 items-center">
                    <div className="w-8 h-4 bg-gray-200 dark:bg-gray-700 rounded" />
                    <div className="flex-1 h-4 bg-gray-200 dark:bg-gray-700 rounded" />
                    <div className="w-20 h-6 bg-gray-200 dark:bg-gray-700 rounded-full" />
                    <div className="w-16 h-8 bg-gray-200 dark:bg-gray-700 rounded-lg" />
                  </div>
                ))}
              </div>
            ) : todayVisits.length === 0 ? (
              <div className="keadaan-kosong flex flex-col items-center justify-center py-14 text-gray-400 dark:text-gray-500 gap-3">
                <Calendar size={44} className="opacity-30" />
                <p className="text-sm font-medium">Belum ada antrean hari ini</p>
                <Button onClick={() => navigate('/pasien/daftar')} className="mt-1">
                  + Daftarkan Pasien
                </Button>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="bg-gray-50/50 dark:bg-gray-800/30 border-b border-gray-100 dark:border-gray-800">
                      <th className="px-5 py-3 text-left text-xs font-semibold text-gray-500 dark:text-gray-400">No</th>
                      <th className="px-5 py-3 text-left text-xs font-semibold text-gray-500 dark:text-gray-400">Pasien</th>
                      <th className="px-5 py-3 text-left text-xs font-semibold text-gray-500 dark:text-gray-400">Jam</th>
                      <th className="px-5 py-3 text-left text-xs font-semibold text-gray-500 dark:text-gray-400">Dokter</th>
                      <th className="px-5 py-3 text-left text-xs font-semibold text-gray-500 dark:text-gray-400">Status</th>
                      <th className="px-5 py-3 text-left text-xs font-semibold text-gray-500 dark:text-gray-400">Aksi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-50 dark:divide-gray-800">
                    {todayVisits.map((visit, idx) => (
                      <tr key={visit.id} className="hover:bg-gray-50 dark:hover:bg-gray-800/50 transition-colors">
                        <td className="px-5 py-3.5">
                          <span className="w-7 h-7 rounded-full bg-gray-100 dark:bg-gray-800 text-gray-600 dark:text-gray-400 text-xs font-semibold flex items-center justify-center">
                            {idx + 1}
                          </span>
                        </td>
                        <td className="px-5 py-3.5">
                          <div>
                            <p className="font-semibold text-gray-900 dark:text-gray-100">{visit.patient?.nama_lengkap}</p>
                            <p className="text-xs text-gray-400 dark:text-gray-500">{visit.patient?.no_rm}</p>
                          </div>
                        </td>
                        <td className="px-5 py-3.5 text-gray-600 dark:text-gray-400 font-medium">
                          {visit.jam_kunjungan ? visit.jam_kunjungan.slice(0, 5) : '—'}
                        </td>
                        <td className="px-5 py-3.5 text-gray-600 dark:text-gray-400">
                          {visit.dokter?.full_name || '—'}
                        </td>
                        <td className="px-5 py-3.5">
                          <StatusBadge status={visit.status} />
                        </td>
                        <td className="px-5 py-3.5">
                          <div className="flex items-center gap-2">
                            {visit.status === 'scheduled' && (
                              <button
                                onClick={() => handleUpdateStatus(visit.id, 'ongoing')}
                                className="px-3 py-1.5 rounded-lg border border-accent-primary/25 bg-accent-primary/10 text-accent-primary hover:bg-accent-primary/15 text-xs font-semibold transition-colors disabled:opacity-50"
                              >
                                Mulai Perawatan
                              </button>
                            )}
                            {visit.status === 'ongoing' && (
                              <button
                                onClick={() => handleUpdateStatus(visit.id, 'completed')}
                                className="px-3 py-1.5 rounded-lg border border-accent-primary/25 bg-accent-primary/10 text-accent-primary hover:bg-accent-primary/15 text-xs font-semibold transition-colors disabled:opacity-50"
                              >
                                Selesai Perawatan
                              </button>
                            )}
                            {visit.status === 'completed' && statusPembayaranKunjungan(visit) !== 'paid' && (
                              <button
                                onClick={() => navigate(`/pembayaran/${visit.id}`)}
                                className="px-3 py-1.5 rounded-lg border border-accent-primary/25 bg-accent-primary/10 text-accent-primary hover:bg-accent-primary/15 text-xs font-semibold transition-colors disabled:opacity-50"
                              >
                                Bayar
                              </button>
                            )}
                            {statusPembayaranKunjungan(visit) === 'paid' && (
                              <span className="px-3 py-1.5 bg-green-100 text-green-700 text-xs font-semibold rounded-lg">
                                Lunas
                              </span>
                            )}
                            <button
                              onClick={() => navigate(`/pasien/${visit.patient_id}`)}
                              className="px-3 py-1.5 bg-gray-100 dark:bg-gray-800 hover:bg-gray-200 dark:hover:bg-gray-700 text-gray-700 dark:text-gray-300 text-xs font-semibold rounded-lg transition-colors"
                            >
                              Detail
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </CardContent>
        </Card>

          {/* ── Bottom Row ───────────────────────────────────────── */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">

            {/* Pembayaran Pending */}
            <Card>
              <CardHeader className="flex flex-row items-center gap-2 py-4 border-b border-gray-100 dark:border-gray-800">
                <AlertCircle size={18} className="text-amber-500" />
                <CardTitle className="text-sm font-semibold text-gray-900 dark:text-gray-100">Pembayaran Belum Lunas</CardTitle>
                {pendingPayments.length > 0 && (
                  <Badge variant="secondary" className="ml-auto bg-amber-100 text-amber-700">
                    {pendingPayments.length}
                  </Badge>
                )}
              </CardHeader>
              <CardContent className="p-0">
              {pendingPayments.length === 0 ? (
                <div className="flex flex-col items-center justify-center flex-1 py-10 text-gray-400 dark:text-gray-500 gap-2">
                  <CheckCircle size={36} className="text-emerald-400 opacity-60" />
                  <p className="text-sm">Semua pembayaran sudah lunas!</p>
                </div>
              ) : (
                <div className="divide-y divide-gray-50 dark:divide-gray-800 max-h-64 overflow-y-auto">
                  {pendingPayments.map((payment) => (
                    <div key={payment.id} className="flex items-center gap-3 px-5 py-3.5 hover:bg-amber-50 dark:hover:bg-amber-500/10 transition-colors">
                      <div className="w-8 h-8 rounded-full bg-amber-100 dark:bg-amber-500/20 flex items-center justify-center flex-shrink-0">
                        <DollarSign size={14} className="text-amber-600 dark:text-amber-400" />
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="text-sm font-semibold text-gray-900 dark:text-gray-100 truncate">
                          {payment.patient?.nama_lengkap || payment.visit?.patient?.nama_lengkap}
                        </p>
                        <p className="text-xs text-gray-400 dark:text-gray-500">{payment.invoice_number}</p>
                      </div>
                      <div className="text-right flex-shrink-0">
                        <p className="text-sm font-semibold text-amber-700 dark:text-amber-400">{formatRupiah(payment.total_bayar)}</p>
                        <button
                          onClick={() => navigate(`/pembayaran/${payment.visit_id}`)}
                          className="text-xs text-[var(--color-accent)] hover:underline font-medium"
                        >
                          Proses →
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
              {pendingPayments.length > 5 && (
                <div className="px-5 py-3 border-t border-gray-100 dark:border-gray-800">
                  <button
                    onClick={() => navigate('/resepsionis/pembayaran')}
                    className="text-sm text-[var(--color-accent)] hover:underline font-medium"
                  >
                    Lihat semua ({pendingPayments.length}) →
                  </button>
                </div>
              )}
              </CardContent>
            </Card>

            {/* Quick stats + mini bar + quick actions */}
            <div className="space-y-4">
              {/* Mini chart — hanya tampil bila ada data kunjungan nyata dalam 7 hari terakhir */}
              {!loading && total7Hari > 0 && (
                <Card>
                  <CardHeader className="py-4">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <Activity size={16} className="text-[var(--color-accent)]" />
                        <CardTitle className="font-semibold text-gray-900 dark:text-gray-100 text-sm">Kunjungan 7 Hari Terakhir</CardTitle>
                      </div>
                      <span className="text-xs font-medium text-gray-500 dark:text-gray-400">{total7Hari} kunjungan</span>
                    </div>
                  </CardHeader>
                  <CardContent>
                  <ResponsiveContainer width="100%" height={70}>
                    <BarChart data={weekData} margin={{ top: 0, right: 0, left: -30, bottom: 0 }}>
                      <Bar {...gerakGrafik()} dataKey="kunjungan" fill="var(--color-accent)" radius={[4, 4, 0, 0]} maxBarSize={24} />
                      <XAxis dataKey="day" tick={{ fill: '#9ca3af', fontSize: 10, fontFamily: 'Onest, sans-serif' }} tickLine={false} axisLine={false} />
                      <YAxis hide allowDecimals={false} />
                      <Tooltip
                        content={({ active, payload }) =>
                          active && payload?.length ? (
                            <div className="bg-white dark:bg-gray-800 border border-gray-100 dark:border-gray-700 rounded-lg shadow px-2 py-1 text-xs">
                              <span className="font-semibold">{payload[0].payload.label}: </span>{payload[0].value} kunjungan
                            </div>
                          ) : null
                        }
                      />
                    </BarChart>
                  </ResponsiveContainer>
                  </CardContent>
                </Card>
              )}

              {/* Widget Cicilan Jatuh Tempo 7 Hari (B3-5) */}
              <DueInstallmentsWidget />

              {/* Widget Peringatan Order Lab (B4-5) */}
              <LabAlertsWidget />

              {/* Quick actions */}
              <Card>
                <CardHeader className="py-4">
                  <CardTitle className="font-semibold text-gray-900 dark:text-gray-100 text-sm">Akses Cepat</CardTitle>
                </CardHeader>
                <CardContent className="space-y-2">
                  <button
                    onClick={() => navigate('/pasien/daftar')}
                    className="w-full flex items-center justify-between p-3 bg-blue-50/50 dark:bg-blue-500/10 hover:bg-blue-50 dark:hover:bg-blue-500/20 rounded-xl text-blue-700 dark:text-blue-400 transition-colors group"
                  >
                    <div className="flex items-center gap-2.5">
                      <UserPlus size={16} />
                      <span className="font-medium text-sm">Daftarkan Pasien Baru</span>
                    </div>
                    <ArrowRight size={15} className="opacity-40 group-hover:opacity-100 transition-opacity" />
                  </button>
                  <button
                    onClick={() => navigate('/pasien')}
                    className="w-full flex items-center justify-between p-3 bg-emerald-50/50 dark:bg-emerald-500/10 hover:bg-emerald-50 dark:hover:bg-emerald-500/20 rounded-xl text-emerald-700 dark:text-emerald-400 transition-colors group"
                  >
                    <div className="flex items-center gap-2.5">
                      <Users size={16} />
                      <span className="font-medium text-sm">Data Pasien</span>
                    </div>
                    <ArrowRight size={15} className="opacity-40 group-hover:opacity-100 transition-opacity" />
                  </button>
                </CardContent>
              </Card>
            </div>
          </div>

        </div>
        <CashierClosingModal
          isOpen={cashierModalOpen}
          onClose={() => setCashierModalOpen(false)}
          onShiftChanged={loadDashboardData}
        />
        </PageTransition>
      } />
    </Routes>
  );
};

export default ReceptionistDashboard;
