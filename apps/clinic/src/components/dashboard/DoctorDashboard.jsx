import React, { useState, useEffect, useCallback } from 'react';
import { Routes, Route, useNavigate } from 'react-router-dom';
import TidakDitemukan from '../common/TidakDitemukan';
import { visitService } from '../../services/visitService';
import { useAuth } from '../../contexts/AuthContext';
import { useToast } from '../../components/common/ToastNotification';
import { getGreeting, formatDateFull, formatDoctorName, formatLocalISO } from '../../utils/dateUtils';
import PageTransition from '../common/PageTransition';
import ConfirmDialog from '../common/ConfirmDialog';
import { htmlKeTeksPolos } from '../../utils/pemeriksaanHelper';
import StandarStat from '../ui/StatCard';
import { gerakGrafik } from '../../utils/gerak';
import { Calendar, Users, FileText, Clock, CheckCircle, ArrowRight, Stethoscope, RefreshCw, Activity, TrendingUp } from 'lucide-react';
import {
  BarChart, Bar, XAxis, YAxis, ResponsiveContainer, Tooltip, CartesianGrid,
} from 'recharts';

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
// ─── Stat Card ────────────────────────────────────────────────────────────────
// Kartu angka memakai komponen standar (tanpa lingkaran ikon / ikon samar). Warna lama → nada makna.
const nadaDari = (c = '') => (/emerald|green/.test(c) ? 'baik' : /amber|orange|yellow/.test(c) ? 'waspada' : /red|rose/.test(c) ? 'bahaya' : 'netral');
const StatCard = ({ label, value, valueColor, loading, subtitle, trend, trendLabel }) => (
  <StandarStat naik label={label} value={value} hint={subtitle} tone={nadaDari(valueColor)} loading={loading} trend={trend} trendLabel={trendLabel} />
);

export function buildLast7DaysSeries(visits = [], baseDate = new Date()) {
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
      label: d.toLocaleDateString('id-ID', { day: 'numeric', month: 'short' }),
      pasien: counts.get(iso) || 0,
    });
  }
  return series;
}

// ─── MAIN ─────────────────────────────────────────────────────────────────────
const DoctorDashboard = () => {
  const [todayVisits, setTodayVisits] = useState([]);
  const [weeklyVisits, setWeeklyVisits] = useState([]);
  const [loading, setLoading] = useState(true);
  const [updatingId, setUpdatingId] = useState(null);
  const { userProfile } = useAuth();
  const navigate = useNavigate();
  const toast = useToast();

  const loadTodayVisits = useCallback(async () => {
    setLoading(true);
    const now = new Date();
    const start7 = formatLocalISO(new Date(now.getFullYear(), now.getMonth(), now.getDate() - 6));
    const endToday = formatLocalISO(now);
    const dokterIdFilter = userProfile?.role === 'dokter' ? userProfile.id : undefined;

    const [todayRes, weekRes] = await Promise.all([
      visitService.getTodayVisits(),
      visitService.getAllVisitsWithPayments({
        dokterIdFilter,
        dateFrom: start7,
        dateTo: endToday,
        page: 1,
        limit: 200,
      }),
    ]);

    if (todayRes.success) {
      // Sort by jam_kunjungan
      const sorted = (todayRes.data || []).sort((a, b) => {
        const ta = a.jam_kunjungan || '00:00';
        const tb = b.jam_kunjungan || '00:00';
        return ta.localeCompare(tb);
      });
      setTodayVisits(sorted);
    }
    if (weekRes.success) {
      setWeeklyVisits(weekRes.data || []);
    } else {
      setWeeklyVisits([]);
    }
    setLoading(false);
  }, [userProfile?.id, userProfile?.role]);

  useEffect(() => { loadTodayVisits(); }, [loadTodayVisits]);

  // F37: kunjungan yang rekam medisnya masih kosong tidak ditutup diam-diam.
  const [tutupKosong, setTutupKosong] = useState(null);
  const selesaikan = (visit) => {
    if (!htmlKeTeksPolos(visit.diagnosa || '') || !htmlKeTeksPolos(visit.terapi || '')) setTutupKosong(visit);
    else updateStatus(visit.id, 'completed');
  };

  // Update visit status
  const updateStatus = async (visitId, newStatus) => {
    setUpdatingId(visitId);
    try {
      const res = await visitService.updateVisitStatus(visitId, newStatus);
      if (res && res.success === false) {
        toast.error(res.error || 'Gagal memperbarui status kunjungan');
      } else {
        toast.success('Status kunjungan berhasil diperbarui');
        await loadTodayVisits();
      }
    } catch (e) {
      console.error('Update status error:', e);
      toast.error('Terjadi kesalahan koneksi');
    }
    setUpdatingId(null);
  };

  const completed = todayVisits.filter((v) => v.status === 'completed').length;
  const pending   = todayVisits.filter((v) => v.status !== 'completed' && v.status !== 'cancelled').length;

  const sparkData = buildLast7DaysSeries(weeklyVisits);
  const total7Hari = sparkData.reduce((sum, item) => sum + item.pasien, 0);

  return (
    <Routes>
      <Route index element={
        <PageTransition>
        <div className="max-w-5xl mx-auto space-y-6">

          {/* ── Header ───────────────────────────────────────────── */}
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div>
              <h1 className="text-[22px] md:text-[26px] font-medium leading-tight text-text-primary">
                {getGreeting()}, {formatDoctorName(userProfile) || 'Dokter'}
              </h1>
              <p className="text-gray-500 dark:text-gray-400 text-sm mt-1">
                {formatDateFull(new Date())}
                {userProfile?.role === 'dokter' && (
                  <span className="ml-2 px-2 py-0.5 bg-primary-50 dark:bg-blue-500/10 text-primary-700 dark:text-blue-400 text-xs rounded-full border border-primary-100 dark:border-blue-500/20 font-medium">
                    Dokter Gigi
                  </span>
                )}
              </p>
            </div>
            <button
              onClick={loadTodayVisits}
              className="flex items-center gap-2 px-3.5 py-2 rounded-lg border border-border bg-card text-sm text-text-primary hover:bg-background transition-colors self-start sm:self-auto"
            >
              <RefreshCw size={14} />
              Muat ulang
            </button>
          </div>

                {/* ── Stats Row ────────────────────────────────────────── */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <StatCard
                    label="Pasien Hari Ini"
                    value={todayVisits.length}
                    icon={Users}
                    iconBg="bg-[var(--color-accent)]/10"
                    iconColor="text-[var(--color-accent)]"
                    valueColor="text-[var(--color-accent)]"
                    loading={loading}
                  />
                  <StatCard
                    label="Selesai"
                    value={completed}
                    icon={CheckCircle}
                    iconBg="bg-emerald-50"
                    iconColor="text-emerald-600"
                    valueColor="text-emerald-600"
                    loading={loading}
                  />
                  <StatCard
                    label="Belum Selesai"
                    value={pending}
                    icon={Clock}
                    iconBg="bg-amber-50"
                    iconColor="text-amber-500"
                    valueColor="text-amber-600"
                    loading={loading}
                  />
                </div>

          {/* ── Jadwal Hari Ini ──────────────────────────────────── */}
          <div className="glass-panel overflow-hidden">
            <div className="flex items-center justify-between px-5 py-4 border-b border-gray-100 dark:border-gray-800">
              <div className="flex items-center gap-2">
                <Stethoscope size={20} className="text-[var(--color-accent)]" />
                <h2 className="font-semibold text-gray-900 dark:text-gray-100">Jadwal Hari Ini</h2>
              </div>
              {todayVisits.length > 0 && (
                <span className="text-xs font-medium text-[var(--color-accent)] bg-blue-50 dark:bg-blue-500/10 px-2 py-1 rounded-full">
                  {todayVisits.length} pasien
                </span>
              )}
            </div>

                  {loading ? (
                    <div className="p-6 space-y-3">
                      {[1,2,3].map((i) => (
                        <div key={i} className="animate-pulse flex gap-4 items-center p-3">
                          <div className="w-12 h-12 rounded-xl bg-gray-200" />
                          <div className="flex-1 space-y-2">
                            <div className="h-4 bg-gray-200 rounded w-1/3" />
                            <div className="h-3 bg-gray-200 rounded w-1/2" />
                          </div>
                        </div>
                      ))}
                    </div>
                  ) : todayVisits.length === 0 ? (
                    <div className="keadaan-kosong flex flex-col items-center justify-center py-16 text-gray-400 gap-3">
                      <Calendar size={48} className="opacity-30" />
                      <p className="text-sm font-medium">Tidak ada jadwal untuk hari ini</p>
                      <button
                        onClick={() => navigate('/pasien')}
                        className="text-sm text-primary-600 hover:underline font-medium"
                      >
                        Lihat semua pasien →
                      </button>
                    </div>
            ) : (
              <div className="divide-y divide-gray-50 dark:divide-gray-800">
                {todayVisits.map((visit) => (
                  <div key={visit.id} className="flex items-center gap-4 px-5 py-3.5 hover:bg-gray-50 dark:hover:bg-gray-800/50 transition-colors">
                    {/* Time */}
                    <div className="flex-shrink-0 w-14 text-center">
                      <div className="text-sm font-semibold text-gray-700 dark:text-gray-300">
                              {visit.jam_kunjungan
                                ? visit.jam_kunjungan.slice(0, 5)
                                : '—'}
                            </div>
                            <div className="text-xs text-gray-400">WIB</div>
                          </div>

                          {/* Avatar */}
                          <div className="w-9 h-9 rounded-full bg-primary-100 flex items-center justify-center flex-shrink-0 text-sm font-semibold text-primary-700">
                            {(visit.patient?.nama_lengkap || '?').charAt(0).toUpperCase()}
                          </div>

                    {/* Info */}
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-semibold text-gray-900 dark:text-gray-100 truncate">
                        {visit.patient?.nama_lengkap}
                      </p>
                      <p className="text-xs text-gray-400 dark:text-gray-500 truncate">
                        {visit.keluhan || 'Tidak ada keluhan tercatat'}
                      </p>
                    </div>

                          {/* Status */}
                          <StatusBadge status={visit.status} />

                          {/* Action Buttons */}
                          <div className="flex items-center gap-2 flex-shrink-0">
                            {visit.status === 'scheduled' && (
                              <button
                                onClick={() => updateStatus(visit.id, 'ongoing')}
                                disabled={updatingId === visit.id}
                                className="px-3 py-1.5 rounded-lg border border-accent-primary/25 bg-accent-primary/10 text-accent-primary hover:bg-accent-primary/15 text-xs font-semibold transition-colors disabled:opacity-50"
                              >
                                {updatingId === visit.id ? '...' : 'Mulai'}
                              </button>
                            )}
                            {visit.status === 'ongoing' && (
                              <button
                                onClick={() => selesaikan(visit)}
                                disabled={updatingId === visit.id}
                                className="px-3 py-1.5 rounded-lg border border-accent-primary/25 bg-accent-primary/10 text-accent-primary hover:bg-accent-primary/15 text-xs font-semibold transition-colors disabled:opacity-50"
                              >
                                {updatingId === visit.id ? '...' : 'Selesai'}
                              </button>
                            )}
                          </div>
                        </div>
                    ))}
                  </div>
                )}
              </div>

          {/* ── Bottom Row ───────────────────────────────────────── */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">

            {/* Pasien 7 Hari Terakhir + Sparkline */}
            <div className="glass-panel p-5">
              <div className="flex items-center gap-2 mb-1">
                <TrendingUp size={18} className="text-[var(--color-accent)]" />
                <h3 className="font-semibold text-gray-900 dark:text-gray-100">Pasien 7 Hari Terakhir</h3>
              </div>
              <p className="text-4xl font-semibold text-[var(--color-accent)] mb-1">{loading ? '—' : total7Hari}</p>
              <p className="text-xs text-gray-400 dark:text-gray-500 mb-3">7 hari terakhir · kunjungan aktual</p>
              {loading ? (
                <div className="h-[60px] rounded-lg bg-gray-100 dark:bg-gray-800 animate-pulse" />
              ) : total7Hari === 0 ? (
                <div className="h-[60px] flex items-center justify-center rounded-lg border border-dashed border-gray-200 dark:border-gray-700 text-xs text-gray-400 dark:text-gray-500">
                  Belum ada kunjungan dalam 7 hari terakhir
                </div>
              ) : (
                <ResponsiveContainer width="100%" height={60}>
                  <BarChart data={sparkData} margin={{ top: 0, right: 0, left: -30, bottom: 0 }}>
                    <Bar {...gerakGrafik()} dataKey="pasien" fill="var(--color-accent)" radius={[3, 3, 0, 0]} maxBarSize={16} />
                    <XAxis hide dataKey="label" />
                    <YAxis hide allowDecimals={false} />
                    <Tooltip
                      content={({ active, payload }) =>
                        active && payload?.length ? (
                          <div className="bg-white dark:bg-gray-800 border border-gray-100 dark:border-gray-700 rounded-lg shadow px-2 py-1 text-xs">
                            {payload[0].payload.label}: {payload[0].value} pasien
                          </div>
                        ) : null
                      }
                    />
                  </BarChart>
                </ResponsiveContainer>
              )}
            </div>

            {/* Quick Actions */}
            <div className="glass-panel p-5">
              <div className="flex items-center gap-2 mb-4">
                <Activity size={18} className="text-[var(--color-accent)]" />
                <h3 className="font-semibold text-gray-900 dark:text-gray-100">Akses Cepat</h3>
              </div>
              <div className="space-y-2">
                <button
                  onClick={() => navigate('/dokter/rekam-medis')}
                  className="w-full flex items-center justify-between p-3.5 bg-[var(--color-accent)]/5 dark:bg-[var(--color-accent)]/10 hover:bg-[var(--color-accent)]/10 dark:hover:bg-[var(--color-accent)]/20 rounded-xl text-[var(--color-accent)] transition-colors group"
                >
                  <div className="flex items-center gap-3">
                    <FileText size={18} />
                    <span className="font-medium text-sm">Lihat Rekam Medis</span>
                  </div>
                  <ArrowRight size={16} className="opacity-50 group-hover:opacity-100 group-hover:translate-x-0.5 transition-all" />
                </button>
                <button
                  onClick={() => navigate('/dokter/jadwal')}
                  className="w-full flex items-center justify-between p-3.5 bg-cyan-50/50 dark:bg-cyan-500/10 hover:bg-cyan-50 dark:hover:bg-cyan-500/20 rounded-xl text-cyan-700 dark:text-cyan-400 transition-colors group"
                >
                  <div className="flex items-center gap-3">
                    <Calendar size={18} />
                    <span className="font-medium text-sm">Jadwal Saya</span>
                  </div>
                  <ArrowRight size={16} className="opacity-50 group-hover:opacity-100 group-hover:translate-x-0.5 transition-all" />
                </button>
                <button
                  onClick={() => navigate('/pasien')}
                  className="w-full flex items-center justify-between p-3.5 bg-emerald-50/50 dark:bg-emerald-500/10 hover:bg-emerald-50 dark:hover:bg-emerald-500/20 rounded-xl text-emerald-700 dark:text-emerald-400 transition-colors group"
                >
                  <div className="flex items-center gap-3">
                    <Users size={18} />
                    <span className="font-medium text-sm">Semua Pasien</span>
                  </div>
                  <ArrowRight size={16} className="opacity-50 group-hover:opacity-100 group-hover:translate-x-0.5 transition-all" />
                </button>
              </div>
            </div>
          </div>
          </div>
          <ConfirmDialog
            isOpen={Boolean(tutupKosong)}
            onClose={() => setTutupKosong(null)}
            onCancel={() => updateStatus(tutupKosong.id, 'completed')}
            onConfirm={() => navigate(`/rekam-medis/${tutupKosong.patient_id}`)}
            title="Rekam medis belum diisi"
            message={`Diagnosis atau terapi ${tutupKosong?.patient?.nama_lengkap || 'pasien'} pada kunjungan ini masih kosong. Isi rekam medisnya dulu sebelum menyelesaikan kunjungan.`}
            confirmText="Isi Rekam Medis"
            cancelText="Tetap Selesaikan"
          />
          </PageTransition>
        } />
      <Route path="*" element={<TidakDitemukan beranda="/dokter" />} />
    </Routes>
  );
};

export default DoctorDashboard;
