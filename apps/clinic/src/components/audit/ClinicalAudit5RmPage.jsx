import React, { useCallback, useEffect, useState } from 'react';
import { terjemahkanGalat } from '../../utils/galatDatabase';
import {
  ClipboardCheck,
  ShieldCheck,
  Shuffle,
  CheckCircle2,
  Clock,
  AlertTriangle,
  Lock,
  Save,
  RefreshCw,
} from 'lucide-react';
import { Card, CardContent, Button, Badge } from '@dentiva/ui';
import StatCard from '../ui/StatCard';
import EmptyState from '../ui/EmptyState';
import LoadingSpinner from '../common/LoadingSpinner';
import { useAuth } from '../../contexts/AuthContext';
import { useToast } from '../common/ToastNotification';
import { formatDateID, getTodayLocal } from '../../utils/dateUtils';
import {
  clinicalAuditService,
  CHECKLIST_INDIKATOR_KV4,
  hitungSkorChecklist,
} from '../../services/clinicalAuditService';

function formatBulanLabel(periodMonth) {
  if (!periodMonth) return '-';
  const d = new Date(`${String(periodMonth).slice(0, 7)}-01T00:00:00`);
  if (Number.isNaN(d.getTime())) return String(periodMonth);
  return d.toLocaleDateString('id-ID', { month: 'long', year: 'numeric' });
}

function formatPersen(val) {
  if (val === null || val === undefined || Number.isNaN(Number(val))) return '—';
  return `${Number(val).toLocaleString('id-ID', { maximumFractionDigits: 1 })}%`;
}

/**
 * Halaman Audit Acak 5 Rekam Medis (KV4).
 * - Mode Dokter PJ Medis (`role === 'dokter' && is_medical_director`):
 *   memilih 5 RM acak per bulan (`pilih_audit_acak`) & menilai 4 indikator (`simpan_hasil_audit_klinis`).
 * - Mode Admin (`role === 'admin'`):
 *   hanya menampilkan ringkasan agregat skor & kepatuhan bulanan (`ringkasan_audit_klinis_admin`) — 0 PHI.
 * - Mode Dokter Non-PJ: pesan informasi sopan bahwa audit acak khusus Dokter PJ Medis.
 */
export default function ClinicalAudit5RmPage({
  role: propRole,
  isMedicalDirector: propIsPj,
} = {}) {
  const auth = useAuth?.() || {};
  const toast = useToast?.() || { success: () => {}, error: () => {} };

  const userRole = propRole || auth.userProfile?.role || 'admin';
  const isMedicalDirector =
    propIsPj !== undefined ? Boolean(propIsPj) : Boolean(auth.userProfile?.is_medical_director);

  const isAdmin = userRole === 'admin';
  const isPjMedis = userRole === 'dokter' && isMedicalDirector;

  // State Mode Admin
  const [months, setMonths] = useState(6);
  const [adminLoading, setAdminLoading] = useState(isAdmin);
  const [adminError, setAdminError] = useState('');
  const [adminSummary, setAdminSummary] = useState(null);

  // State Mode Dokter PJ Medis
  const [periodMonth, setPeriodMonth] = useState(() => getTodayLocal().slice(0, 7));
  const [pjLoading, setPjLoading] = useState(isPjMedis);
  const [pjError, setPjError] = useState('');
  const [auditData, setAuditData] = useState(null);
  const [selectedId, setSelectedId] = useState(null);
  const [draftChecklist, setDraftChecklist] = useState({});
  const [draftCatatan, setDraftCatatan] = useState('');
  const [savingAudit, setSavingAudit] = useState(false);

  const loadAdminSummary = useCallback(async () => {
    setAdminLoading(true);
    setAdminError('');
    const res = await clinicalAuditService.ringkasanAuditAdmin(months);
    if (res.success) {
      setAdminSummary(res.data);
    } else {
      setAdminSummary(null);
      setAdminError(res.error || 'Gagal memuat ringkasan audit klinis.');
    }
    setAdminLoading(false);
  }, [months]);

  const loadPjAudit = useCallback(async () => {
    setPjLoading(true);
    setPjError('');
    const res = await clinicalAuditService.pilihAuditAcak(periodMonth);
    if (res.success && res.data) {
      setAuditData(res.data);
      const first = res.data.items?.[0] || null;
      if (first) {
        setSelectedId((prev) =>
          res.data.items.some((x) => x.id === prev) ? prev : first.id
        );
      } else {
        setSelectedId(null);
      }
    } else {
      setAuditData(null);
      setPjError(res.error || 'Gagal memuat sampel audit 5 rekam medis.');
    }
    setPjLoading(false);
  }, [periodMonth]);

  useEffect(() => {
    if (isAdmin) loadAdminSummary();
  }, [isAdmin, loadAdminSummary]);

  useEffect(() => {
    if (isPjMedis) loadPjAudit();
  }, [isPjMedis, loadPjAudit]);

  const items = auditData?.items || [];
  const selectedItem = items.find((x) => x.id === selectedId) || null;

  useEffect(() => {
    if (selectedItem) {
      setDraftChecklist({
        diagnosis_sesuai_tindakan: selectedItem.checklist?.diagnosis_sesuai_tindakan ?? null,
        consent_tindakan_berisiko: selectedItem.checklist?.consent_tindakan_berisiko ?? null,
        rencana_disetujui_pasien: selectedItem.checklist?.rencana_disetujui_pasien ?? null,
        dokumentasi_lengkap: selectedItem.checklist?.dokumentasi_lengkap ?? null,
      });
      setDraftCatatan(selectedItem.catatan || '');
    }
  }, [selectedItem]);

  const handleSaveAudit = async (selesai) => {
    if (!selectedItem) return;
    if (selesai) {
      const belumLengkap = CHECKLIST_INDIKATOR_KV4.some(
        (ind) => draftChecklist[ind.key] !== true && draftChecklist[ind.key] !== false
      );
      if (belumLengkap) {
        toast.error('Lengkapi seluruh 4 indikator checklist sebelum menandai audit selesai.');
        return;
      }
    }

    setSavingAudit(true);
    const res = await clinicalAuditService.simpanHasilAudit({
      auditId: selectedItem.id,
      checklist: draftChecklist,
      catatan: draftCatatan,
      selesai,
    });
    setSavingAudit(false);

    if (!res.success) {
      toast.error(res.error || 'Gagal menyimpan hasil audit klinis.');
      return;
    }

    toast.success(selesai ? 'Audit rekam medis ditandai selesai.' : 'Draf audit disimpan.');
    await loadPjAudit();
  };

  // ── MODE 3: Dokter Non-PJ Medis ─────────────────────────────────────────────
  if (!isAdmin && !isPjMedis) {
    return (
      <div className="p-4 sm:p-6 max-w-3xl mx-auto">
        <Card>
          <CardContent className="p-8 text-center space-y-3">
            <div className="w-12 h-12 rounded-2xl bg-amber-500/15 text-amber-600 dark:text-amber-400 flex items-center justify-center mx-auto">
              <Lock size={22} />
            </div>
            <h1 className="text-lg font-semibold text-text-primary">
              Audit Acak 5 Rekam Medis Khusus Dokter PJ Medis
            </h1>
            <p className="text-sm text-text-muted max-w-md mx-auto">
              Halaman audit klinis acak hanya dapat diakses oleh Dokter Penanggung Jawab Medis
              (PJ Medis) yang telah ditetapkan oleh admin klinik pada menu Penggajian &amp; Kompensasi Staf.
            </p>
          </CardContent>
        </Card>
      </div>
    );
  }

  // ── MODE 2: Admin (Agregat Bebas PHI) ───────────────────────────────────────
  if (isAdmin) {
    const bulanan = adminSummary?.bulanan || [];
    const terbaru = bulanan[0] || null;

    return (
      <div className="p-4 sm:p-6 max-w-7xl mx-auto space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h1 className="text-[22px] md:text-[26px] font-medium leading-tight text-text-primary flex items-center gap-2">
              <ClipboardCheck size={22} className="text-accent-primary" />
              Ringkasan Audit Klinis (5 RM Acak)
            </h1>
            <p className="text-sm text-text-muted mt-1">
              Agregat mutu dokumentasi rekam medis bulanan dari Dokter Penanggung Jawab Medis.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <label htmlFor="audit-admin-months" className="text-xs font-medium text-text-muted">
              Rentang
            </label>
            <select
              id="audit-admin-months"
              value={months}
              onChange={(e) => setMonths(Number(e.target.value))}
              className="rounded-xl border border-border bg-card px-3 py-2 text-sm text-text-primary"
            >
              <option value={3}>3 bulan terakhir</option>
              <option value={6}>6 bulan terakhir</option>
              <option value={12}>12 bulan terakhir</option>
            </select>
            <Button variant="outline" size="sm" onClick={loadAdminSummary}>
              <RefreshCw size={14} className={adminLoading ? 'animate-spin' : ''} />
            </Button>
          </div>
        </div>

        <div className="rounded-xl border border-border bg-background/60 px-4 py-3 text-xs text-text-muted flex items-start gap-2.5">
          <ShieldCheck size={16} className="text-accent-primary shrink-0 mt-0.5" />
          <span>
            Tampilan Admin hanya menyajikan ringkasan agregat skor dan kepatuhan bulanan tanpa nama
            pasien, No. RM, nama dokter, maupun catatan klinis. Detail rekam medis hanya diakses
            oleh Dokter Penanggung Jawab Medis.
          </span>
        </div>

        {adminLoading ? (
          <div className="py-16">
            <LoadingSpinner bentuk="isi" />
          </div>
        ) : adminError ? (
          <div
            role="alert"
            className="rounded-xl border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/30 p-4 text-sm text-red-700 dark:text-red-300 flex items-center gap-2"
          >
            <AlertTriangle size={16} />
            <span>{terjemahkanGalat(adminError)}</span>
          </div>
        ) : bulanan.length === 0 ? (
          <Card>
            <CardContent className="p-8">
              <EmptyState
                icon={ClipboardCheck}
                title="Belum ada hasil audit klinis pada rentang ini"
                description="Ringkasan agregat muncul otomatis setelah Dokter Penanggung Jawab Medis menjalankan audit 5 rekam medis bulanan."
              />
            </CardContent>
          </Card>
        ) : (
          <>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <StatCard
                label="Rata-rata Skor Terbaru"
                value={terbaru?.rata_rata_skor != null ? `${Number(terbaru.rata_rata_skor).toLocaleString('id-ID')} / 100` : '—'}
                tone={Number(terbaru?.rata_rata_skor) >= 85 ? 'baik' : 'waspada'}
                hint={formatBulanLabel(terbaru?.period_month)}
              />
              <StatCard
                label="Progres Sampel Bulan Ini"
                value={`${terbaru?.jumlah_selesai ?? 0} / ${terbaru?.jumlah_sampel ?? 0}`}
                hint="Rekam medis selesai diaudit"
              />
              <StatCard
                label="Kepatuhan Informed Consent"
                value={formatPersen(terbaru?.kepatuhan_consent_pct)}
                tone={Number(terbaru?.kepatuhan_consent_pct) >= 80 ? 'baik' : 'waspada'}
                hint="Tindakan berisiko bulan terbaru"
              />
              <StatCard
                label="Kepatuhan Dokumentasi"
                value={formatPersen(terbaru?.kepatuhan_dokumentasi_pct)}
                tone={Number(terbaru?.kepatuhan_dokumentasi_pct) >= 85 ? 'baik' : 'waspada'}
                hint="Kelengkapan SOAP & odontogram"
              />
            </div>

            <Card>
              <CardContent className="p-0 overflow-x-auto">
                <table className="w-full text-sm text-left tabular-nums">
                  <thead className="bg-background/70 text-xs uppercase text-text-muted border-b border-border">
                    <tr>
                      <th className="px-4 py-3">Periode</th>
                      <th className="px-3 py-3 text-right">Selesai / Sampel</th>
                      <th className="px-3 py-3 text-right">Rata-rata Skor</th>
                      <th className="px-3 py-3 text-right">Diagnosis</th>
                      <th className="px-3 py-3 text-right">Consent</th>
                      <th className="px-3 py-3 text-right">Rencana</th>
                      <th className="px-4 py-3 text-right">Dokumentasi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {bulanan.map((row) => (
                      <tr key={row.period_month} className="hover:bg-background/40">
                        <td className="px-4 py-3 font-semibold text-text-primary">
                          {formatBulanLabel(row.period_month)}
                        </td>
                        <td className="px-3 py-3 text-right">
                          {row.jumlah_selesai} / {row.jumlah_sampel}
                        </td>
                        <td className="px-3 py-3 text-right font-semibold text-accent-primary">
                          {row.rata_rata_skor != null
                            ? Number(row.rata_rata_skor).toLocaleString('id-ID')
                            : '—'}
                        </td>
                        <td className="px-3 py-3 text-right">{formatPersen(row.kepatuhan_diagnosis_pct)}</td>
                        <td className="px-3 py-3 text-right">{formatPersen(row.kepatuhan_consent_pct)}</td>
                        <td className="px-3 py-3 text-right">{formatPersen(row.kepatuhan_rencana_pct)}</td>
                        <td className="px-4 py-3 text-right">{formatPersen(row.kepatuhan_dokumentasi_pct)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </CardContent>
            </Card>
          </>
        )}
      </div>
    );
  }

  // ── MODE 1: Dokter Penanggung Jawab Medis ───────────────────────────────────
  const selesaiItems = items.filter((x) => x.status === 'selesai');
  const rataSkor =
    selesaiItems.length > 0
      ? Math.round(
          (selesaiItems.reduce((s, x) => s + Number(x.skor || 0), 0) / selesaiItems.length) * 100
        ) / 100
      : null;
  const pratinjauSkor = hitungSkorChecklist(draftChecklist);

  return (
    <div className="p-4 sm:p-6 max-w-7xl mx-auto space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 flex-wrap">
            <h1 className="text-[22px] md:text-[26px] font-medium leading-tight text-text-primary flex items-center gap-2">
              <ClipboardCheck size={22} className="text-accent-primary" />
              Audit Acak 5 Rekam Medis
            </h1>
            <Badge variant="info" className="text-xs">
              Dokter PJ Medis
            </Badge>
          </div>
          <p className="text-sm text-text-muted mt-1">
            Sampling acak 5 kunjungan selesai per bulan (prioritas kunjungan dokter lain, idempoten).
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <label htmlFor="audit-pj-month" className="sr-only">
            Bulan Audit
          </label>
          <input
            id="audit-pj-month"
            type="month"
            value={periodMonth}
            onChange={(e) => setPeriodMonth(e.target.value)}
            className="rounded-xl border border-border bg-card px-3 py-2 text-sm text-text-primary"
          />
          <Button variant="primary" onClick={loadPjAudit} disabled={pjLoading}>
            <Shuffle size={15} className="mr-2" />
            Pilih 5 Rekam Medis Acak
          </Button>
        </div>
      </div>

      {/* Ringkasan Progres Bulan Terpilih */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <StatCard
          label="Progres Audit Bulan Ini"
          value={`${selesaiItems.length} / ${items.length}`}
          hint={formatBulanLabel(auditData?.period_month || periodMonth)}
        />
        <StatCard
          label="Rata-rata Skor Selesai"
          value={rataSkor != null ? `${rataSkor.toLocaleString('id-ID')} / 100` : '—'}
          tone={rataSkor != null && rataSkor >= 85 ? 'baik' : 'waspada'}
          hint="Otomatis dari 4 indikator checklist"
        />
        <StatCard
          label="Menunggu Penilaian"
          value={`${items.length - selesaiItems.length} RM`}
          hint={auditData?.sudah_ada ? 'Sampel bulan ini sudah terkunci' : 'Sampel baru dipilih'}
        />
      </div>

      {pjLoading ? (
        <div className="py-16">
          <LoadingSpinner bentuk="isi" />
        </div>
      ) : pjError ? (
        <div
          role="alert"
          className="rounded-xl border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/30 p-4 text-sm text-red-700 dark:text-red-300 flex items-center gap-2"
        >
          <AlertTriangle size={16} />
          <span>{terjemahkanGalat(pjError)}</span>
        </div>
      ) : items.length === 0 ? (
        <Card>
          <CardContent className="p-8">
            <EmptyState
              icon={ClipboardCheck}
              title="Belum ada kunjungan selesai pada bulan ini"
              description="Sampel acak dipilih dari kunjungan berstatus selesai pada bulan yang dipilih."
            />
          </CardContent>
        </Card>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-5 gap-6">
          {/* Daftar 5 Sampel RM */}
          <div className="lg:col-span-2 space-y-2.5">
            {items.map((item, idx) => {
              const active = item.id === selectedId;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setSelectedId(item.id)}
                  className={`w-full text-left rounded-xl border p-4 transition-colors ${
                    active
                      ? 'border-accent-primary bg-accent-primary/5 ring-1 ring-accent-primary'
                      : 'border-border bg-card hover:bg-background/60'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="text-sm font-semibold text-text-primary">
                        #{idx + 1} {item.nama_pasien || 'Pasien'}
                      </div>
                      <div className="text-xs text-text-muted mt-0.5">
                        {item.no_rm || '-'} · {formatDateID(item.tanggal_kunjungan)}
                      </div>
                      <div className="text-xs text-text-muted mt-0.5">
                        Dokter: {item.nama_dokter || '-'}
                      </div>
                    </div>
                    <div className="text-right shrink-0">
                      <Badge variant={item.status === 'selesai' ? 'success' : 'warning'}>
                        {item.status === 'selesai' ? (
                          <span className="inline-flex items-center gap-1">
                            <CheckCircle2 size={11} /> Selesai
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1">
                            <Clock size={11} /> Draf
                          </span>
                        )}
                      </Badge>
                      {item.skor != null && (
                        <div className="text-xs font-bold text-accent-primary mt-1 tabular-nums">
                          Skor: {item.skor}
                        </div>
                      )}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>

          {/* Form Penilaian Checklist 4 Indikator */}
          <div className="lg:col-span-3">
            {selectedItem && (
              <Card>
                <CardContent className="p-5 space-y-5">
                  <div className="flex flex-wrap items-start justify-between gap-2 border-b border-border pb-4">
                    <div>
                      <h2 className="text-base font-semibold text-text-primary">
                        Penilaian RM — {selectedItem.nama_pasien} ({selectedItem.no_rm})
                      </h2>
                      <p className="text-xs text-text-muted mt-0.5">
                        Kunjungan {formatDateID(selectedItem.tanggal_kunjungan)} · Dokter:{' '}
                        {selectedItem.nama_dokter || '-'}
                      </p>
                    </div>
                    <div className="text-right">
                      <div className="text-xs text-text-muted">Skor Checklist</div>
                      <div className="text-xl font-bold text-accent-primary tabular-nums">
                        {pratinjauSkor != null ? `${pratinjauSkor} / 100` : '—'}
                      </div>
                    </div>
                  </div>

                  <div className="space-y-3">
                    {CHECKLIST_INDIKATOR_KV4.map((ind) => {
                      const val = draftChecklist[ind.key];
                      return (
                        <div
                          key={ind.key}
                          className="rounded-xl border border-border bg-background/50 p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                        >
                          <div>
                            <div className="text-sm font-medium text-text-primary">{ind.label}</div>
                            <div className="text-xs text-text-muted mt-0.5">{ind.keterangan}</div>
                          </div>
                          <div className="flex items-center gap-2 shrink-0">
                            <button
                              type="button"
                              onClick={() =>
                                setDraftChecklist((p) => ({ ...p, [ind.key]: true }))
                              }
                              className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors ${
                                val === true
                                  ? 'bg-emerald-600 text-white border-transparent'
                                  : 'bg-card text-text-muted border-border hover:text-text-primary'
                              }`}
                            >
                              Ya
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                setDraftChecklist((p) => ({ ...p, [ind.key]: false }))
                              }
                              className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors ${
                                val === false
                                  ? 'bg-red-600 text-white border-transparent'
                                  : 'bg-card text-text-muted border-border hover:text-text-primary'
                              }`}
                            >
                              Tidak
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  <div>
                    <label
                      htmlFor="audit-pj-notes"
                      className="block text-xs font-medium text-text-muted mb-1.5"
                    >
                      Catatan Pembinaan Klinis (hanya terlihat oleh Dokter PJ Medis)
                    </label>
                    <textarea
                      id="audit-pj-notes"
                      rows={3}
                      value={draftCatatan}
                      onChange={(e) => setDraftCatatan(e.target.value)}
                      placeholder="Tuliskan catatan perbaikan dokumentasi atau umpan balik klinis..."
                      className="w-full rounded-xl border border-border bg-background px-3.5 py-2.5 text-sm text-text-primary"
                    />
                  </div>

                  <div className="flex flex-wrap justify-end gap-2 pt-2 border-t border-border">
                    <Button
                      type="button"
                      variant="outline"
                      disabled={savingAudit}
                      onClick={() => handleSaveAudit(false)}
                    >
                      <Save size={15} className="mr-1.5" />
                      Simpan Draf
                    </Button>
                    <Button
                      type="button"
                      variant="primary"
                      disabled={savingAudit}
                      onClick={() => handleSaveAudit(true)}
                    >
                      <CheckCircle2 size={15} className="mr-1.5" />
                      Tandai Selesai
                    </Button>
                  </div>
                </CardContent>
              </Card>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
