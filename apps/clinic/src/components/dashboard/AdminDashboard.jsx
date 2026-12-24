import React, { useState, useEffect, useCallback } from 'react';
import { terjemahkanGalat } from '../../utils/galatDatabase';
import Memuat from '../ui/Memuat';
import TidakDitemukan from '../common/TidakDitemukan';
import { Routes, Route, useNavigate } from 'react-router-dom';
import { financialService } from '../../services/financialService';
import { dashboardService } from '../../services/dashboardService';
import { supabase } from '../../services/supabase';
import { getGreeting, formatDateFull, formatRupiah } from '../../utils/dateUtils';
import { Users, Calendar, DollarSign, TrendingUp, AlertCircle, BarChart2, RefreshCw, Clock, Stethoscope } from 'lucide-react';
import {
  AreaChart, Area,
  BarChart, Bar,
  XAxis, YAxis, CartesianGrid, Tooltip, Legend,
  ResponsiveContainer,
} from 'recharts';
import { Card, CardContent, CardHeader, CardTitle } from '@dentiva/ui';
import { Badge } from '@dentiva/ui';
import { Button } from '@dentiva/ui';
import OnboardingChecklist from './OnboardingChecklist';
import AiBriefCard from './AiBriefCard';
import { useAuth } from '../../contexts/AuthContext';
import StandarStat from '../ui/StatCard';
import EmptyState from '../ui/EmptyState';
import { namaPanggilan } from '../../utils/stringUtils';
import { gerakGrafik } from '../../utils/gerak';
import KartuLangganan from '../billing/KartuLangganan';

// ─── Custom Tooltip ──────────────────────────────────────────────────────────
const CustomTooltip = ({ active, payload, label, isCurrency }) => {
  if (!active || !payload?.length) return null;
  return (
    <div className="glass-panel p-3 text-sm min-w-[140px] z-50 relative">
      <p className="font-semibold text-gray-900 dark:text-gray-100 mb-2 border-b border-gray-100 dark:border-gray-800 pb-1">{label}</p>
      {payload.map((p) => (
        <div key={p.dataKey} className="flex justify-between items-center gap-3 py-0.5">
          <span className="flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full inline-block" style={{ background: p.color }} />
            <span className="text-gray-600">{p.name}</span>
          </span>
          <span className="font-semibold" style={{ color: p.color }}>
            {isCurrency || p.dataKey.toLowerCase().includes('revenue') || p.dataKey.toLowerCase().includes('expense') || p.dataKey.toLowerCase().includes('income')
              ? formatRupiah(p.value)
              : p.value.toLocaleString('id-ID')}
          </span>
        </div>
      ))}
    </div>
  );
};

// ─── KPI Card ────────────────────────────────────────────────────────────────
// Kartu angka memakai komponen standar (tanpa lingkaran ikon / ikon samar). Warna lama → nada makna.
const nadaDari = (c = '') => (/emerald|green/.test(c) ? 'baik' : /amber|orange|yellow/.test(c) ? 'waspada' : /red|rose/.test(c) ? 'bahaya' : 'netral');
const KpiCard = ({ label, value, valueColor, loading, subtitle, trend, trendLabel }) => (
  <StandarStat naik label={label} value={value} hint={subtitle} tone={nadaDari(valueColor)} loading={loading} trend={trend} trendLabel={trendLabel} />
);

// ─── Chart Card wrapper ──────────────────────────────────────────────────────
const ChartCard = ({ title, subtitle, children, loading, action }) => (
  <Card className="h-full flex flex-col">
    <CardHeader className="flex flex-row items-start justify-between pb-2 space-y-0">
      <div>
        <CardTitle>{title}</CardTitle>
        {subtitle && <p className="text-xs text-gray-600 dark:text-gray-400 mt-1">{subtitle}</p>}
      </div>
      {action && <div>{action}</div>}
    </CardHeader>
    <CardContent className="flex-1 pb-4">
      {loading ? (
        <Memuat bentuk="grafik"><div className="h-52 flex items-center justify-center">
          <div className="w-7 h-7 border-[3px] border-blue-500 border-t-transparent rounded-full animate-spin" />
        </div></Memuat>
      ) : children}
    </CardContent>
  </Card>
);

// ─── Status badge ────────────────────────────────────────────────────────────
const StatusBadge = ({ status }) => {
  const map = {
    scheduled:  { label: 'Terjadwal',   variant: 'primary', className: '!text-sky-800 dark:!text-sky-300' },
    ongoing:    { label: 'Berlangsung', variant: 'warning', className: '!text-amber-800 dark:!text-amber-300' },
    completed:  { label: 'Selesai',     variant: 'success', className: '!text-emerald-800 dark:!text-emerald-300' },
    cancelled:  { label: 'Batal',       variant: 'danger',  className: '!text-red-800 dark:!text-red-300' },
  };
  const { label, variant, className } = map[status] || { label: status, variant: 'default', className: '' };
  return (
    <Badge variant={variant} className={className}>{label}</Badge>
  );
};

// ─── MAIN ────────────────────────────────────────────────────────────────────
const AdminDashboard = () => {
  const { userProfile } = useAuth();
  const navigate = useNavigate();

  // stats
  const [stats, setStats] = useState(null);
  const [loadingStats, setLoadingStats] = useState(true);
  const [statsError, setStatsError] = useState(null);

  // charts
  const [dailyVisits, setDailyVisits] = useState([]);
  const [loadingVisits, setLoadingVisits] = useState(true);

  const [monthlyRevenue, setMonthlyRevenue] = useState([]);
  const [loadingRevenue, setLoadingRevenue] = useState(true);

  const [popularTreatments, setPopularTreatments] = useState([]);
  const [loadingTreatments, setLoadingTreatments] = useState(true);

  // recent activity
  const [recentVisits, setRecentVisits] = useState([]);
  const [loadingRecent, setLoadingRecent] = useState(true);

  // ── loaders ─────────────────────────────────────────────────────────────
  const loadStats = useCallback(async () => {
    setLoadingStats(true);
    setStatsError(null);
    const { success, data, error } = await financialService.getDashboardStatistics();
    if (success) setStats(data);
    else setStatsError(error);
    setLoadingStats(false);
  }, []);

  const loadVisits = useCallback(async () => {
    setLoadingVisits(true);
    const { success, data } = await dashboardService.getDailyVisits(30);
    if (success) setDailyVisits(data);
    setLoadingVisits(false);
  }, []);

  const loadRevenue = useCallback(async () => {
    setLoadingRevenue(true);
    const { success, data } = await dashboardService.getMonthlyRevenue(6);
    if (success) setMonthlyRevenue(data);
    setLoadingRevenue(false);
  }, []);

  const loadTreatments = useCallback(async () => {
    setLoadingTreatments(true);
    const { success, data } = await dashboardService.getPopularTreatments(5);
    if (success) setPopularTreatments(data);
    setLoadingTreatments(false);
  }, []);

  const loadRecentVisits = useCallback(async (silent = false) => {
    if (!silent) setLoadingRecent(true);
    // Antrean sederhana dari server: nomor, jam, dokter, status — tanpa identitas/keluhan pasien.
    const { data, error } = await supabase.rpc('queue_today');
    if (!error) setRecentVisits((data || []).slice(0, 5));
    setLoadingRecent(false);
  }, []);

  const loadAll = useCallback(() => {
    loadStats();
    loadVisits();
    loadRevenue();
    loadTreatments();
    loadRecentVisits();
  }, [loadStats, loadVisits, loadRevenue, loadTreatments, loadRecentVisits]);

  useEffect(() => { loadAll(); }, [loadAll]);

  // Antrean admin tidak membawa PII sehingga tidak ada langganan realtime: segarkan ringan tiap 30 dtk selama tab
  // terlihat, dan seketika saat tab kembali aktif.
  useEffect(() => {
    const tick = () => { if (document.visibilityState === 'visible') loadRecentVisits(true); };
    const timer = setInterval(tick, 30000);
    document.addEventListener('visibilitychange', tick);
    return () => { clearInterval(timer); document.removeEventListener('visibilitychange', tick); };
  }, [loadRecentVisits]);

  const maxTreatment = Math.max(...popularTreatments.map((t) => t.jumlah), 1);

  return (
    <Routes>
      <Route index element={
        <div className="space-y-6">

          {/* ── Hero Section ─────────────────────────────────────── */}
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div>
              <h1 className="text-[22px] md:text-[26px] font-medium leading-tight text-text-primary">
                {getGreeting()}{namaPanggilan(userProfile?.full_name) ? `, ${namaPanggilan(userProfile?.full_name)}` : ''}
              </h1>
              <p className="text-gray-500 text-sm mt-1">
                {formatDateFull(new Date())} · Ringkasan klinik hari ini
              </p>
            </div>
            <button
              onClick={loadAll}
              className="flex items-center gap-2 px-3.5 py-2 rounded-lg border border-border bg-card text-sm text-text-primary hover:bg-background transition-colors self-start sm:self-auto"
            >
              <RefreshCw size={14} />
              Muat ulang
            </button>
          </div>

          {/* ── Langganan: paket berjalan + tombol upgrade/perpanjang ── */}
          <KartuLangganan />

          {/* ── Catatan Asisten AI (sapaan + laporan singkat) ─────── */}
          <AiBriefCard variant="admin" />

          {/* ── Panduan klinik baru (hilang otomatis bila selesai) ─── */}
          <OnboardingChecklist />

          {/* ── Error Banner ─────────────────────────────────────── */}
          {statsError && (
            <div className="flex items-center gap-3 bg-red-50 border border-red-200 text-red-700 rounded-xl p-4 text-sm">
              <AlertCircle size={18} className="flex-shrink-0" />
              <div className="flex-1">
                <span className="font-semibold">Gagal memuat data: </span>
                {terjemahkanGalat(statsError)}
              </div>
              <button onClick={loadStats} className="text-red-600 hover:text-red-800 font-medium underline">
                Coba lagi
              </button>
            </div>
          )}

          {/* ── KPI Cards ────────────────────────────────────────── */}
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                  <KpiCard
                    label="Total Pasien"
                    value={(stats?.totalPatients || 0).toLocaleString('id-ID')}
                    icon={Users}
                    iconBg="bg-[var(--color-accent)]/10"
                    iconColor="text-[var(--color-accent)]"
                    loading={loadingStats}
                  />
                  <KpiCard
                    label="Kunjungan Hari Ini"
                    value={(stats?.todayVisits || 0).toLocaleString('id-ID')}
                    icon={Calendar}
                    iconBg="bg-cyan-50"
                    iconColor="text-cyan-600"
                    loading={loadingStats}
                  />
                  <KpiCard
                    label="Pendapatan Hari Ini"
                    value={formatRupiah(stats?.todayRevenue || 0)}
                    icon={DollarSign}
                    iconBg="bg-emerald-50"
                    iconColor="text-emerald-600"
                    loading={loadingStats}
                  />
                  <KpiCard
                    label="Pendapatan Bulan Ini"
                    value={formatRupiah(stats?.monthRevenue || 0)}
                    icon={TrendingUp}
                    iconBg="bg-orange-50"
                    iconColor="text-orange-500"
                    loading={loadingStats}
                  />
                </div>

                {/* ── Chart Row ────────────────────────────────────────── */}
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">

                  {/* Kunjungan 30 Hari */}
                  <ChartCard
                    title="Kunjungan 30 Hari"
                    subtitle="Tren kunjungan harian bulan ini"
                    loading={loadingVisits}
                  >
                    {dailyVisits.every((d) => !Number(d.kunjungan)) ? (
                      <EmptyState compact icon={Calendar} title="Belum ada kunjungan bulan ini" description="Grafik terisi otomatis setelah kunjungan pertama tercatat." />
                    ) : (
                    <ResponsiveContainer width="100%" height={210}>
                      <AreaChart data={dailyVisits} margin={{ top: 4, right: 8, left: -22, bottom: 0 }}>
                        <defs>
                          <linearGradient id="gradVisit" x1="0" y1="0" x2="0" y2="1">
                            <stop offset="5%" stopColor="var(--grafik-1, var(--color-accent))" stopOpacity={0.25} />
                            <stop offset="95%" stopColor="var(--grafik-1, var(--color-accent))" stopOpacity={0} />
                          </linearGradient>
                        </defs>
                        <CartesianGrid strokeDasharray="3 3" stroke="#f0f4f8" />
                        <XAxis dataKey="label" tick={{ fontSize: 10, fontFamily: 'Onest, sans-serif' }} interval={4} tickLine={false} axisLine={false} />
                        <YAxis tick={{ fontSize: 10, fontFamily: 'Onest, sans-serif' }} allowDecimals={false} tickLine={false} axisLine={false} />
                        <Tooltip content={<CustomTooltip />} />
                        <Area
                          {...gerakGrafik()}
                          type="monotone"
                          dataKey="kunjungan"
                          name="Kunjungan"
                          stroke="var(--grafik-1, var(--color-accent))"
                          fill="url(#gradVisit)"
                          strokeWidth={2.5}
                          dot={false}
                          activeDot={{ r: 4, fill: 'var(--grafik-1, var(--color-accent))' }}
                        />
                      </AreaChart>
                    </ResponsiveContainer>
                    )}
                  </ChartCard>

                  {/* Pendapatan vs Pengeluaran */}
                  <ChartCard
                    title="Pendapatan vs Pengeluaran"
                    subtitle="Perbandingan 6 bulan terakhir"
                    loading={loadingRevenue}
                  >
                    {monthlyRevenue.every((m) => !Number(m.revenue) && !Number(m.expense)) ? (
                      <EmptyState compact icon={BarChart2} title="Belum ada transaksi 6 bulan terakhir" description="Pendapatan dari kasir dan pengeluaran yang dicatat akan tampil di sini." />
                    ) : (
                    <ResponsiveContainer width="100%" height={210}>
                      <BarChart data={monthlyRevenue} margin={{ top: 4, right: 8, left: -10, bottom: 0 }}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#f0f4f8" vertical={false} />
                        <XAxis dataKey="label" tick={{ fontSize: 10, fontFamily: 'Onest, sans-serif' }} tickLine={false} axisLine={false} />
                        <YAxis tick={{ fontSize: 10, fontFamily: 'Onest, sans-serif' }} tickLine={false} axisLine={false}
                          tickFormatter={(v) => v >= 1000000 ? `${(v/1000000).toFixed(0)}jt` : `${(v/1000).toFixed(0)}rb`}
                        />
                        <Tooltip content={<CustomTooltip isCurrency />} />
                        <Legend wrapperStyle={{ fontSize: 11, fontFamily: 'Onest, sans-serif', paddingTop: 8 }} />
                        <Bar {...gerakGrafik()} dataKey="revenue" name="Pendapatan" fill="var(--grafik-1, #059669)" radius={[4, 4, 0, 0]} maxBarSize={28} />
                        <Bar {...gerakGrafik()} dataKey="expense" name="Pengeluaran" fill="var(--grafik-2, #dc2626)" radius={[4, 4, 0, 0]} maxBarSize={28} />
                        <Bar {...gerakGrafik()} dataKey="netIncome" name="Laba Bersih" fill="var(--grafik-3, var(--color-accent))" radius={[4, 4, 0, 0]} maxBarSize={28} />
                      </BarChart>
                    </ResponsiveContainer>
                    )}
                  </ChartCard>
                </div>

                {/* ── Bottom Row ───────────────────────────────────────── */}
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">

                  {/* Treatment Terpopuler */}
                  <ChartCard
                    title="Treatment Terpopuler"
                    subtitle="Top 5 tindakan paling sering dilakukan"
                    loading={loadingTreatments}
                  >
                    {popularTreatments.length === 0 ? (
                      <div className="keadaan-kosong h-48 flex flex-col items-center justify-center text-gray-400 gap-2">
                        <BarChart2 size={36} className="opacity-30" />
                        <p className="text-sm">Belum ada data treatment</p>
                      </div>
                    ) : (
                      <div className="space-y-3 py-1">
                        {popularTreatments.map((t, i) => (
                          <div key={i}>
                            <div className="flex justify-between items-center mb-1">
                              <div className="flex items-center gap-2 min-w-0">
                                <span className="text-xs font-semibold text-gray-400 w-4">{i + 1}</span>
                                <span className="text-sm font-medium text-gray-800 truncate">{t.nama}</span>
                              </div>
                              <span className="text-sm font-semibold text-gray-700 ml-3 flex-shrink-0">{t.jumlah}x</span>
                            </div>
                            <div className="batang-tindakan w-full bg-gray-100 rounded-full h-2 ml-6">
                              <div
                                className="h-2 rounded-full transition-all duration-700"
                                style={{
                                  width: `${(t.jumlah / maxTreatment) * 100}%`,
                                  background: `var(--grafik-1, ${['#6366f1','#06b6d4','#10b981','#f59e0b','#f87171'][i] || '#6366f1'})`,
                                }}
                              />
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </ChartCard>

                  {/* Aktivitas Terbaru */}
                  <ChartCard
                    title="Aktivitas Terbaru"
                    subtitle="5 kunjungan hari ini"
                    loading={loadingRecent}
                  >
                    {recentVisits.length === 0 ? (
                      <div className="keadaan-kosong h-48 flex flex-col items-center justify-center text-gray-400 gap-2">
                        <Clock size={36} className="opacity-30" />
                        <p className="text-sm">Belum ada kunjungan hari ini</p>
                      </div>
                    ) : (
                      <div className="space-y-2.5 py-1">
                        {recentVisits.map((visit, i) => (
                          <div key={`${visit.nomor}-${i}`} className="flex items-center gap-3 p-2.5 rounded-xl bg-gray-50 hover:bg-gray-100 transition-colors">
                            <div className="w-8 h-8 rounded-full bg-primary-100 flex items-center justify-center flex-shrink-0">
                              <Stethoscope size={14} className="text-primary-600" />
                            </div>
                            <div className="flex-1 min-w-0">
                              <p className="text-sm font-semibold text-gray-900 truncate">
                                Antrean #{visit.nomor ?? '—'}{visit.jam ? ` · ${String(visit.jam).slice(0, 5)}` : ''}
                              </p>
                              <p className="text-xs text-gray-400 truncate">
                                {visit.dokter || 'Dokter belum ditentukan'}
                              </p>
                            </div>
                            <StatusBadge status={visit.status} />
                          </div>
                        ))}
                      </div>
                    )}
                  </ChartCard>
                </div>

                {/* ── Footer Banner ────────────────────────────────────── */}
                <div className="flex items-center gap-3 bg-white rounded-2xl border border-gray-100 p-4 shadow-sm">
                  <div className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                  <p className="text-xs text-gray-500">
                    Sistem berjalan normal · Terakhir diperbarui: <span className="font-medium text-gray-700">{new Date().toLocaleString('id-ID')}</span>
                  </p>
                </div>

              </div>
      } />
      <Route path="*" element={<TidakDitemukan beranda="/admin" />} />
    </Routes>
  );
};

export default AdminDashboard;
