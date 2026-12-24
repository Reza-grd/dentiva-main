import React, { useState, useEffect, useCallback } from 'react';
import { terjemahkanGalat } from '../../utils/galatDatabase';
import { DollarSign, Search, Calendar, Filter, CheckCircle, Clock, XCircle, Wallet } from 'lucide-react';
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import LoadingSpinner from '../common/LoadingSpinner';
import { paymentService } from '../../services/paymentService';
import { cashierShiftService } from '../../services/cashierShiftService';
import StatCard from '../ui/StatCard';
import CashierClosingModal from './CashierClosingModal';
import AccountsReceivableTab from '../financial/AccountsReceivableTab';
import SiapDitagihTab from './SiapDitagihTab';
import { visitService } from '../../services/visitService';

const PaymentList = () => {
  const [payments, setPayments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [dateFilter, setDateFilter] = useState('all');
  const navigate = useNavigate();

  // Server-side pagination
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(20);
  const [totalCount, setTotalCount] = useState(0);
  // Ringkasan atas SELURUH hasil saringan dari server (bukan per halaman). null = gagal dimuat.
  const [ringkasan, setRingkasan] = useState(null);
  const [debouncedSearch, setDebouncedSearch] = useState('');
  // ?tab=piutang dipakai Eira untuk langsung membuka tab Piutang
  const [searchParams] = useSearchParams();
  const tabUrl = searchParams.get('tab') === 'piutang' ? 'piutang' : null;
  const [activeTab, setActiveTab] = useState(tabUrl || 'pembayaran');
  const { key: kunciLokasi } = useLocation();
  useEffect(() => { if (tabUrl) setActiveTab(tabUrl); }, [tabUrl, kunciLokasi]);
  const [cashierModalOpen, setCashierModalOpen] = useState(false);
  const [hasOpenShift, setHasOpenShift] = useState(false);

  const [jumlahBelumDitagih, setJumlahBelumDitagih] = useState(null);
  useEffect(() => {
    visitService.getAllVisitsWithPayments({ status: 'completed', statusBayar: 'none', page: 1, limit: 1 })
      .then((r) => { if (r?.success) setJumlahBelumDitagih(r.count || 0); });
  }, []);

  const loadShiftStatus = useCallback(async () => {
    const res = await cashierShiftService.getShifts({ limit: 5 });
    if (res.success && Array.isArray(res.data)) {
      setHasOpenShift(res.data.some((s) => s.status === 'buka'));
    }
  }, []);

  useEffect(() => {
    loadShiftStatus();
  }, [loadShiftStatus]);

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(searchTerm);
      setPage(1);
    }, 400);
    return () => clearTimeout(timer);
  }, [searchTerm]);

  useEffect(() => {
    loadPayments();
  }, [page, pageSize, debouncedSearch, statusFilter, dateFilter]);

  const loadPayments = async () => {
    setLoading(true);
    setLoadError('');
    const { success, data, count, error, ringkasan: r } = await paymentService.getAllPayments({
      page,
      limit: pageSize,
      searchTerm: debouncedSearch,
      statusFilter,
      dateFilter
    });
    if (success) {
      setPayments(data || []);
      setTotalCount(count || 0);
      setRingkasan(r || null);
    } else {
      // Jangan biarkan data lama tampak seperti hasil terbaru.
      setPayments([]);
      setTotalCount(0);
      setRingkasan(null);
      setLoadError(error || 'Gagal memuat daftar pembayaran');
    }
    setLoading(false);
  };

  const formatCurrency = (amount) => {
    return new Intl.NumberFormat('id-ID', {
      style: 'currency',
      currency: 'IDR',
      minimumFractionDigits: 0
    }).format(amount || 0);
  };

  const formatDate = (date) => {
    if (!date) return '-';
    const d = typeof date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(date)
      ? new Date(date.replace(/-/g, '/'))
      : new Date(date);
    return d.toLocaleDateString('id-ID', {
      day: 'numeric',
      month: 'short',
      year: 'numeric'
    });
  };

  const getStatusBadge = (status) => {
    const badges = {
      pending: 'bg-amber-100 text-amber-800 dark:bg-amber-500/10 dark:text-amber-400 border-amber-200 dark:border-amber-800',
      paid: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-500/10 dark:text-emerald-400 border-emerald-200 dark:border-emerald-800',
      partial: 'bg-blue-100 text-blue-800 dark:bg-blue-500/10 dark:text-blue-400 border-blue-200 dark:border-blue-800',
      cancelled: 'bg-rose-100 text-rose-800 dark:bg-rose-500/10 dark:text-rose-400 border-rose-200 dark:border-rose-800'
    };
    const labels = {
      pending: 'Belum lunas',
      paid: 'Lunas',
      partial: 'Cicilan',
      cancelled: 'Dibatalkan'
    };
    const icons = {
      pending: Clock,
      paid: CheckCircle,
      partial: DollarSign,
      cancelled: XCircle
    };
    const Icon = icons[status] || Clock;
    
    return (
      <span className={`px-2.5 py-1 text-xs font-semibold rounded-full border ${badges[status] || 'bg-gray-100 text-gray-800 dark:bg-gray-800 dark:text-gray-300'} flex items-center gap-1.5 w-fit`}>
        <Icon size={12} />
        {labels[status] || status}
      </span>
    );
  };

  // Server sudah menyaring (pencarian, status, tanggal) dan mengurutkan menurut tanggal_pembayaran.
  // Jangan menyaring ulang di layar: dulu tanggal disaring ulang dengan created_at dan pencarian No. RM
  // terbuang (audit 23 Des 2026, U1c & pencarian).
  const filteredPayments = payments;
  const rp = (nilai) => (ringkasan ? formatCurrency(nilai) : '–');

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div className="flex items-center gap-3">
          <div>
            <h1 className="text-[22px] md:text-[26px] font-medium leading-tight text-text-primary">Pembayaran & Kasir</h1>
            <p className="text-sm text-text-muted mt-1">
              Kelola transaksi pembayaran, tutup kasir harian, dan penagihan piutang
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2 self-start sm:self-auto">
          <button
            type="button"
            onClick={() => setCashierModalOpen(true)}
            className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-semibold transition-colors shadow-sm ${
              hasOpenShift
                ? 'bg-amber-600 hover:bg-amber-700 text-white'
                : 'bg-accent-primary hover:opacity-90 text-white'
            }`}
          >
            <Wallet size={16} />
            {hasOpenShift ? 'Tutup Kasir' : 'Buka Kasir'}
          </button>
        </div>
      </div>

      {/* Tab Kasir vs Piutang (AR) */}
      <div role="tablist" aria-label="Menu kasir dan piutang" className="flex flex-wrap gap-2">
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'pembayaran'}
          onClick={() => setActiveTab('pembayaran')}
          className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-medium border transition-colors ${
            activeTab === 'pembayaran'
              ? 'bg-accent-primary text-white border-transparent shadow-sm'
              : 'bg-card text-text-muted border-border hover:text-text-primary'
          }`}
        >
          <DollarSign size={15} />
          Daftar Pembayaran
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'ditagih'}
          onClick={() => setActiveTab('ditagih')}
          className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-medium border transition-colors ${
            activeTab === 'ditagih'
              ? 'bg-accent-primary text-white border-transparent shadow-sm'
              : 'bg-card text-text-muted border-border hover:text-text-primary'
          }`}
        >
          <CheckCircle size={15} />
          Siap Ditagih{jumlahBelumDitagih ? ` (${jumlahBelumDitagih})` : ''}
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'piutang'}
          onClick={() => setActiveTab('piutang')}
          className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-medium border transition-colors ${
            activeTab === 'piutang'
              ? 'bg-accent-primary text-white border-transparent shadow-sm'
              : 'bg-card text-text-muted border-border hover:text-text-primary'
          }`}
        >
          <Clock size={15} />
          Piutang (AR)
        </button>
      </div>

      {activeTab === 'piutang' ? (
        <AccountsReceivableTab />
      ) : activeTab === 'ditagih' ? (
        <SiapDitagihTab onJumlah={setJumlahBelumDitagih} />
      ) : (
        <>

      {/* Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard
          label="Total Transaksi"
          value={ringkasan ? ringkasan.jumlah : '–'}
          hint={ringkasan?.dibatalkan ? `${ringkasan.dibatalkan} dibatalkan` : 'sesuai saringan'}
          loading={loading}
        />

        <StatCard label="Total Tagihan" value={rp(ringkasan?.tagihan_aktif)} hint="tanpa tagihan batal" loading={loading} />

        <StatCard label="Diterima" value={rp(ringkasan?.diterima)} hint="uang masuk bersih" tone="baik" loading={loading} />

        <StatCard label="Belum Lunas" value={rp(ringkasan?.piutang)} hint="sisa tagihan & cicilan" tone="waspada" loading={loading} />
      </div>

      {/* Main List */}
      <div className="glass-panel overflow-hidden">
        {/* Filters */}
        <div className="p-4 border-b border-gray-100 dark:border-gray-800 bg-white/50 dark:bg-gray-900/50">
          <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
            <div className="md:col-span-2 relative">
              <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                <Search className="h-5 w-5 text-gray-400" />
              </div>
              <input
                type="text"
                aria-label="Cari nama pasien atau nomor invoice"
                placeholder="Cari nama pasien atau invoice..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="glass-input w-full pl-10 pr-4 py-2.5 rounded-xl text-sm"
              />
            </div>

            <div className="relative">
              <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                <Calendar className="h-4 w-4 text-gray-400" />
              </div>
              <select
                aria-label="Filter rentang waktu pembayaran"
                value={dateFilter}
                onChange={(e) => { setDateFilter(e.target.value); setPage(1); }}
                className="glass-input w-full pl-9 pr-4 py-2.5 rounded-xl text-sm appearance-none"
              >
                <option value="all">Semua Waktu</option>
                <option value="today">Hari Ini</option>
                <option value="week">7 Hari Terakhir</option>
                <option value="month">30 Hari Terakhir</option>
              </select>
            </div>

            <div className="relative">
              <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                <Filter className="h-4 w-4 text-gray-400" />
              </div>
              <select
                aria-label="Filter status pembayaran"
                value={statusFilter}
                onChange={(e) => { setStatusFilter(e.target.value); setPage(1); }}
                className="glass-input w-full pl-9 pr-4 py-2.5 rounded-xl text-sm appearance-none"
              >
                <option value="all">Semua Status</option>
                <option value="pending">Belum lunas</option>
                <option value="paid">Lunas</option>
                <option value="partial">Cicilan</option>
                <option value="cancelled">Dibatalkan</option>
              </select>
            </div>
          </div>
        </div>

        {/* Table */}
        {loading ? (
          <div className="p-8 flex justify-center">
            <LoadingSpinner />
          </div>
        ) : loadError ? (
          <div role="alert" className="m-4 rounded-xl border border-red-200 bg-red-50 dark:bg-red-950/30 p-4 text-sm text-red-700 dark:text-red-300 flex items-center justify-between gap-3">
            <span>{terjemahkanGalat(loadError)}</span>
            <button type="button" onClick={loadPayments} className="shrink-0 rounded-lg border border-red-300 px-3 py-1 font-medium hover:bg-red-100">Coba lagi</button>
          </div>
        ) : filteredPayments.length === 0 ? (
          <div className="keadaan-kosong text-center py-16">
            <DollarSign size={48} className="mx-auto text-gray-300 dark:text-gray-700 mb-4" />
            <p className="text-gray-600 dark:text-gray-400 font-medium">Tidak ada pembayaran yang ditemukan</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="text-xs text-gray-600 dark:text-gray-400 bg-gray-50/50 dark:bg-gray-800/30 border-b border-gray-100 dark:border-gray-800">
                <tr>
                  <th className="px-6 py-4 font-semibold">Tanggal</th>
                  <th className="px-6 py-4 font-semibold">No. Tagihan</th>
                  <th className="px-6 py-4 font-semibold">Pasien</th>
                  <th className="px-6 py-4 font-semibold">Total</th>
                  <th className="px-6 py-4 font-semibold">Metode</th>
                  <th className="px-6 py-4 font-semibold">Status</th>
                  <th className="px-6 py-4 font-semibold text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-50 dark:divide-gray-800/50">
                {filteredPayments.map((payment) => (
                  <tr key={payment.id} className="hover:bg-gray-50/50 dark:hover:bg-gray-800/20 transition-colors">
                    <td className="px-6 py-4 text-gray-600 dark:text-gray-400">
                      {formatDate(payment.tanggal_pembayaran || payment.created_at)}
                    </td>
                    <td className="px-6 py-4">
                      <span className="font-mono font-semibold text-sky-800 dark:text-sky-300 bg-sky-500/10 px-2 py-1 rounded">
                        {payment.invoice_number}
                      </span>
                    </td>
                    <td className="px-6 py-4">
                      <div className="font-semibold text-gray-900 dark:text-white">
                        {payment.patient?.nama_lengkap}
                      </div>
                      <div className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">
                        {payment.patient?.no_rm}
                      </div>
                    </td>
                    <td className="px-6 py-4 font-semibold text-gray-900 dark:text-white">
                      {formatCurrency(payment.total_bayar)}
                    </td>
                    <td className="px-6 py-4">
                      <span className="text-gray-700 dark:text-gray-300 capitalize bg-gray-100 dark:bg-gray-800 px-2.5 py-1 rounded-full text-xs">
                        {payment.metode_pembayaran}
                      </span>
                    </td>
                    <td className="px-6 py-4">
                      {getStatusBadge(payment.status_pembayaran)}
                    </td>
                    <td className="px-6 py-4 text-right">
                      <button
                        onClick={() => navigate(`/pembayaran/${payment.visit_id}`)}
                        className="px-4 py-2 bg-gray-100 hover:bg-gray-200 dark:bg-gray-800 dark:hover:bg-gray-700 text-gray-700 dark:text-gray-300 text-xs font-semibold rounded-lg transition-colors shadow-sm"
                      >
                        Detail
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {/* Pagination UI */}
        {!loading && totalCount > 0 && (
          <div className="kaki-tabel mt-6 flex flex-col sm:flex-row items-center justify-between gap-4 border-t border-gray-100 dark:border-gray-800 pt-6">
            <div className="text-sm font-medium text-gray-500 dark:text-gray-400">
              Menampilkan <span className="text-gray-900 dark:text-white font-semibold">{(page - 1) * pageSize + 1}</span> - <span className="text-gray-900 dark:text-white font-semibold">{Math.min(page * pageSize, totalCount)}</span> dari <span className="text-gray-900 dark:text-white font-semibold">{totalCount}</span> pembayaran
            </div>
            
            <div className="flex items-center gap-1.5">
              <button
                onClick={() => setPage(p => Math.max(1, p - 1))}
                disabled={page === 1}
                className="px-3 py-1.5 rounded-lg border border-gray-200 dark:border-gray-800 text-xs font-semibold text-gray-700 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-800/50 disabled:opacity-40 disabled:pointer-events-none transition-colors"
              >
                Sebelumnya
              </button>

              <button
                onClick={() => setPage(p => Math.min(p + 1, Math.ceil(totalCount / pageSize)))}
                disabled={page === Math.ceil(totalCount / pageSize) || totalCount === 0}
                className="px-3 py-1.5 rounded-lg border border-gray-200 dark:border-gray-800 text-xs font-semibold text-gray-700 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-800/50 disabled:opacity-40 disabled:pointer-events-none transition-colors"
              >
                Berikutnya
              </button>
            </div>
          </div>
        )}
      </div>
        </>
      )}

      <CashierClosingModal
        isOpen={cashierModalOpen}
        onClose={() => setCashierModalOpen(false)}
        onShiftChanged={loadShiftStatus}
      />
    </div>
  );
};

export default PaymentList;
