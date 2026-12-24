import React, { useState, useEffect, useCallback } from 'react';
import { terjemahkanGalat } from '../../utils/galatDatabase';
import { Activity, Download, RefreshCw, BarChart3 } from 'lucide-react';
import LoadingSpinner from '../common/LoadingSpinner';
import StatCard from '../ui/StatCard';
import { gerakGrafik } from '../../utils/gerak';
import EmptyState from '../ui/EmptyState';
import { costingService } from '../../services/costingService';
import { formatLocalISO, getTodayLocal, formatRupiah } from '../../utils/dateUtils';
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Cell,
} from 'recharts';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import { useTheme } from '../../contexts/ThemeContext';

const formatPersen = (val) =>
  `${(Number.isFinite(Number(val)) ? Number(val) : 0).toLocaleString('id-ID', {
    minimumFractionDigits: 1,
    maximumFractionDigits: 2,
  })}%`;

const RINGKASAN_KOSONG = {
  total_transaksi: 0,
  total_kuantitas: 0,
  total_pendapatan_idr: 0,
  total_bahan_idr: 0,
  total_overhead_idr: 0,
  total_modal_idr: 0,
  total_margin_idr: 0,
  margin_persen: 0,
};

const ProfitabilityReport = ({ initialStartDate, initialEndDate } = {}) => {
  const [report, setReport] = useState({
    periode: { start_date: null, end_date: null },
    ringkasan: RINGKASAN_KOSONG,
    per_tindakan: [],
  });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const { isDarkMode } = useTheme();

  const [dateRange, setDateRange] = useState(() => {
    const now = new Date();
    const awalBulan = formatLocalISO(new Date(now.getFullYear(), now.getMonth(), 1));
    return {
      startDate: initialStartDate || awalBulan,
      endDate: initialEndDate || getTodayLocal(),
    };
  });

  const loadReport = useCallback(async () => {
    if (dateRange.startDate && dateRange.endDate && dateRange.startDate > dateRange.endDate) {
      setError('Tanggal mulai tidak boleh lebih besar dari tanggal akhir.');
      setLoading(false);
      return;
    }

    setLoading(true);
    setError(null);
    const res = await costingService.getProfitabilityReport(dateRange.startDate, dateRange.endDate);
    if (res.success && res.data) {
      setReport(res.data);
    } else {
      setReport({
        periode: { start_date: dateRange.startDate, end_date: dateRange.endDate },
        ringkasan: RINGKASAN_KOSONG,
        per_tindakan: [],
      });
      setError(res.error || 'Gagal memuat laporan profitabilitas');
    }
    setLoading(false);
  }, [dateRange.startDate, dateRange.endDate]);

  useEffect(() => {
    loadReport();
  }, [loadReport]);

  const ringkasan = report.ringkasan || RINGKASAN_KOSONG;
  const rows = [...(report.per_tindakan || [])].sort(
    (a, b) => (Number(b.total_margin_idr) || 0) - (Number(a.total_margin_idr) || 0)
  );

  const chartData = rows.slice(0, 5).map((item) => ({
    name: item.nama_treatment,
    margin: Number(item.total_margin_idr) || 0,
    transaksi: Number(item.jumlah_transaksi) || 0,
  }));

  const exportPDF = () => {
    const doc = new jsPDF();
    doc.setFontSize(16);
    doc.text('Laporan Profitabilitas Perawatan (Agregat)', 14, 20);
    doc.setFontSize(10);
    doc.text(`Periode: ${dateRange.startDate} s/d ${dateRange.endDate}`, 14, 28);

    doc.text(`Total Pendapatan: ${formatRupiah(ringkasan.total_pendapatan_idr)}`, 14, 38);
    doc.text(
      `Total Modal (Bahan + Overhead): ${formatRupiah(ringkasan.total_modal_idr)} (Bahan ${formatRupiah(ringkasan.total_bahan_idr)} + Overhead ${formatRupiah(ringkasan.total_overhead_idr)})`,
      14,
      44
    );
    doc.text(
      `Total Margin: ${formatRupiah(ringkasan.total_margin_idr)} (${formatPersen(ringkasan.margin_persen)})`,
      14,
      50
    );

    const tableColumn = [
      'Perawatan',
      'Kategori',
      'Transaksi',
      'Pendapatan',
      'Bahan',
      'Overhead',
      'Total Modal',
      'Margin',
      'Margin %',
    ];
    const tableRows = rows.map((item) => [
      item.nama_treatment,
      item.kategori,
      `${item.jumlah_transaksi} (${item.total_kuantitas})`,
      formatRupiah(item.total_harga_jual_idr),
      formatRupiah(item.total_bahan_idr),
      formatRupiah(item.total_overhead_idr),
      formatRupiah(item.total_modal_idr),
      formatRupiah(item.total_margin_idr),
      formatPersen(item.margin_persen),
    ]);

    autoTable(doc, {
      head: [tableColumn],
      body: tableRows,
      startY: 58,
      styles: { fontSize: 8 },
      headStyles: { fillColor: [15, 76, 129] },
    });

    doc.save(`Profitabilitas_${dateRange.startDate}_${dateRange.endDate}.pdf`);
  };

  return (
    <div className="space-y-6">
      {/* Header & Filter Tanggal */}
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
        <div>
          <h3 className="text-lg font-semibold text-text-primary flex items-center gap-2">
            <Activity className="text-accent-primary" size={20} />
            Laporan Profitabilitas Perawatan
          </h3>
          <p className="text-xs text-text-muted mt-0.5">
            Ringkasan agregat pendapatan, modal bahan + overhead, dan margin per tindakan (tanpa data pasien).
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 w-full md:w-auto">
          <label className="sr-only" htmlFor="profit-start-date">Tanggal mulai</label>
          <input
            id="profit-start-date"
            aria-label="Tanggal mulai"
            type="date"
            value={dateRange.startDate}
            onChange={(e) => setDateRange((prev) => ({ ...prev, startDate: e.target.value }))}
            className="border border-border rounded-xl px-3 py-2 text-sm bg-card text-text-primary"
          />
          <span className="text-xs text-text-muted">s/d</span>
          <label className="sr-only" htmlFor="profit-end-date">Tanggal akhir</label>
          <input
            id="profit-end-date"
            aria-label="Tanggal akhir"
            type="date"
            value={dateRange.endDate}
            onChange={(e) => setDateRange((prev) => ({ ...prev, endDate: e.target.value }))}
            className="border border-border rounded-xl px-3 py-2 text-sm bg-card text-text-primary"
          />
          <button
            type="button"
            onClick={loadReport}
            aria-label="Muat ulang laporan profitabilitas"
            className="flex items-center gap-1.5 px-3 py-2 rounded-xl border border-border bg-card text-sm text-text-primary hover:bg-background transition-colors"
          >
            <RefreshCw size={15} className={loading ? 'animate-spin' : ''} />
            <span className="hidden sm:inline">Muat ulang</span>
          </button>
          <button
            type="button"
            onClick={exportPDF}
            disabled={rows.length === 0 || loading}
            className="flex items-center gap-1.5 px-4 py-2 bg-accent-primary text-white rounded-xl text-sm font-medium hover:opacity-90 disabled:opacity-50"
          >
            <Download size={15} />
            PDF
          </button>
        </div>
      </div>

      {loading ? (
        <div className="py-16">
          <LoadingSpinner bentuk="isi" />
        </div>
      ) : error ? (
        <div
          role="alert"
          className="rounded-xl border border-red-200 dark:border-red-900/50 bg-red-50 dark:bg-red-950/30 p-4 text-sm text-red-700 dark:text-red-300 flex items-center justify-between gap-3"
        >
          <span>{terjemahkanGalat(error)}</span>
          <button
            type="button"
            onClick={loadReport}
            className="shrink-0 rounded-lg border border-red-300 dark:border-red-800 px-3 py-1 text-xs font-medium hover:bg-red-100 dark:hover:bg-red-900/40"
          >
            Coba lagi
          </button>
        </div>
      ) : (
        <>
          {/* Kartu Ringkasan */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <StatCard
              label="Total Pendapatan"
              value={formatRupiah(ringkasan.total_pendapatan_idr)}
              hint={`${ringkasan.total_transaksi} transaksi · ${ringkasan.total_kuantitas} tindakan`}
            />
            <StatCard
              label="Modal Bahan + Overhead"
              value={formatRupiah(ringkasan.total_modal_idr)}
              tone="waspada"
              hint={`Bahan ${formatRupiah(ringkasan.total_bahan_idr)} · Overhead ${formatRupiah(ringkasan.total_overhead_idr)}`}
            />
            <StatCard
              label="Total Margin"
              value={formatRupiah(ringkasan.total_margin_idr)}
              tone={ringkasan.total_margin_idr < 0 ? 'bahaya' : 'baik'}
              hint="Pendapatan dikurangi total modal"
            />
            <StatCard
              label="Margin Rata-rata"
              value={formatPersen(ringkasan.margin_persen)}
              tone={ringkasan.margin_persen >= 50 ? 'baik' : ringkasan.margin_persen < 0 ? 'bahaya' : 'netral'}
              hint="Persentase margin bersih"
            />
          </div>

          {rows.length === 0 ? (
            <div className="rounded-2xl border border-border bg-card p-6">
              <EmptyState
                icon={BarChart3}
                title="Belum ada data profitabilitas pada periode ini"
                description="Laporan terisi otomatis setelah kunjungan selesai dengan snapshot biaya bahan dan overhead tercatat."
              />
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
              {/* Grafik Top 5 Margin */}
              <div className="lg:col-span-1 rounded-2xl border border-border bg-card p-5">
                <h4 className="text-sm font-semibold text-text-primary mb-4">
                  5 Penyumbang Margin Terbesar
                </h4>
                <div className="h-64">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart
                      data={chartData}
                      layout="vertical"
                      margin={{ top: 4, right: 20, left: 8, bottom: 4 }}
                    >
                      <CartesianGrid
                        strokeDasharray="3 3"
                        horizontal={false}
                        stroke={isDarkMode ? '#374151' : '#e5e7eb'}
                      />
                      <XAxis type="number" hide />
                      <YAxis
                        dataKey="name"
                        type="category"
                        width={100}
                        tick={{ fontSize: 11, fill: isDarkMode ? '#9ca3af' : '#4b5563' }}
                      />
                      <Tooltip
                        formatter={(value) => [formatRupiah(value), 'Margin']}
                        contentStyle={{
                          backgroundColor: isDarkMode ? '#1f2937' : '#ffffff',
                          borderColor: isDarkMode ? '#374151' : '#e5e7eb',
                          color: isDarkMode ? '#f3f4f6' : '#111827',
                          borderRadius: '8px',
                          fontSize: '12px',
                        }}
                      />
                      <Bar {...gerakGrafik()} dataKey="margin" radius={[0, 4, 4, 0]}>
                        {chartData.map((entry, index) => (
                          <Cell
                            key={`cell-${entry.name}-${index}`}
                            fill={index === 0 ? '#10b981' : '#0ea5e9'}
                          />
                        ))}
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>

              {/* Tabel Agregat per Tindakan */}
              <div className="lg:col-span-2 rounded-2xl border border-border bg-card overflow-hidden flex flex-col">
                <div className="p-4 border-b border-border flex items-center justify-between gap-2">
                  <div>
                    <h4 className="text-sm font-semibold text-text-primary">
                      Profitabilitas per Tindakan
                    </h4>
                    <p className="text-xs text-text-muted">
                      Diurutkan dari margin tertinggi ({rows.length} jenis tindakan)
                    </p>
                  </div>
                </div>
                <div className="overflow-x-auto">
                  <table className="min-w-full text-sm">
                    <thead className="bg-background/60 border-b border-border text-xs text-text-muted">
                      <tr>
                        <th className="px-4 py-3 text-left font-medium">Tindakan</th>
                        <th className="px-3 py-3 text-right font-medium">Trx / Qty</th>
                        <th className="px-3 py-3 text-right font-medium">Pendapatan</th>
                        <th className="px-3 py-3 text-right font-medium">Bahan</th>
                        <th className="px-3 py-3 text-right font-medium">Overhead</th>
                        <th className="px-3 py-3 text-right font-medium">Total Modal</th>
                        <th className="px-4 py-3 text-right font-medium">Margin</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border tabular-nums">
                      {rows.map((item) => (
                        <tr
                          key={item.treatment_id || `${item.nama_treatment}-${item.kategori}`}
                          className="hover:bg-background/40 transition-colors"
                        >
                          <td className="px-4 py-3">
                            <div className="font-medium text-text-primary">{item.nama_treatment}</div>
                            <div className="text-xs text-text-muted">{item.kategori}</div>
                          </td>
                          <td className="px-3 py-3 text-right text-text-muted whitespace-nowrap">
                            {item.jumlah_transaksi} / {item.total_kuantitas}
                          </td>
                          <td className="px-3 py-3 text-right text-text-primary whitespace-nowrap">
                            {formatRupiah(item.total_harga_jual_idr)}
                          </td>
                          <td className="px-3 py-3 text-right text-text-muted whitespace-nowrap">
                            {formatRupiah(item.total_bahan_idr)}
                          </td>
                          <td className="px-3 py-3 text-right text-text-muted whitespace-nowrap">
                            {formatRupiah(item.total_overhead_idr)}
                          </td>
                          <td className="px-3 py-3 text-right text-amber-700 dark:text-amber-400 whitespace-nowrap">
                            {formatRupiah(item.total_modal_idr)}
                          </td>
                          <td className="px-4 py-3 text-right whitespace-nowrap">
                            <div
                              className={`font-semibold ${
                                item.total_margin_idr < 0
                                  ? 'text-red-700 dark:text-red-400'
                                  : 'text-emerald-700 dark:text-emerald-400'
                              }`}
                            >
                              {formatRupiah(item.total_margin_idr)}
                            </div>
                            <div className="text-xs text-text-muted">
                              {formatPersen(item.margin_persen)}
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                    <tfoot className="bg-background/70 border-t border-border font-semibold tabular-nums">
                      <tr>
                        <td className="px-4 py-3 text-text-primary">Total</td>
                        <td className="px-3 py-3 text-right text-text-primary whitespace-nowrap">
                          {ringkasan.total_transaksi} / {ringkasan.total_kuantitas}
                        </td>
                        <td className="px-3 py-3 text-right text-text-primary whitespace-nowrap">
                          {formatRupiah(ringkasan.total_pendapatan_idr)}
                        </td>
                        <td className="px-3 py-3 text-right text-text-muted whitespace-nowrap">
                          {formatRupiah(ringkasan.total_bahan_idr)}
                        </td>
                        <td className="px-3 py-3 text-right text-text-muted whitespace-nowrap">
                          {formatRupiah(ringkasan.total_overhead_idr)}
                        </td>
                        <td className="px-3 py-3 text-right text-amber-700 dark:text-amber-400 whitespace-nowrap">
                          {formatRupiah(ringkasan.total_modal_idr)}
                        </td>
                        <td className="px-4 py-3 text-right whitespace-nowrap">
                          <div className="text-emerald-700 dark:text-emerald-400">
                            {formatRupiah(ringkasan.total_margin_idr)}
                          </div>
                          <div className="text-xs font-normal text-text-muted">
                            {formatPersen(ringkasan.margin_persen)}
                          </div>
                        </td>
                      </tr>
                    </tfoot>
                  </table>
                </div>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
};

export default ProfitabilityReport;
