import React, { useState, useEffect, useMemo, useRef } from 'react';
import { Columns2, SlidersHorizontal, Download, ZoomIn, ZoomOut, Lock, X, Calendar } from 'lucide-react';
import { consentService } from '../../services/consentService';
import { useClinicSettings } from '../../contexts/ClinicSettingsContext';
import { useToast } from '../common/ToastNotification';
import { catatAksesRekamMedis } from '../../lib/catatAksesRekamMedis';
import { getTodayLocal } from '../../utils/dateUtils';

const PHASE_LABEL = {
  before: 'Sebelum',
  progress: 'Progres',
  after: 'Sesudah',
};

const ANGLE_LABEL = {
  frontal: 'Frontal',
  smile: 'Senyum',
  lateral_left: 'Lateral Kiri',
  lateral_right: 'Lateral Kanan',
  occlusal_upper: 'Oklusal Atas',
  occlusal_lower: 'Oklusal Bawah',
  radiology: 'Radiologi',
  other: 'Lainnya',
};

const fmtTanggal = (iso) => {
  if (!iso) return '-';
  try {
    return new Date(iso).toLocaleDateString('id-ID', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    });
  } catch {
    return '-';
  }
};

/**
 * Pilih pasangan default: before & after terbaru dengan sudut sama; bila tidak ada,
 * pakai pasangan gambar pertama dan terakhir yang tersedia.
 */
export function pickDefaultPair(photos = []) {
  const images = photos.filter((m) => m && m.file_type !== 'application/pdf' && m.file_url);
  if (images.length < 2) return [images[0]?.id || '', ''];

  const byDateDesc = [...images].sort(
    (a, b) => new Date(b.taken_at || b.created_at || 0) - new Date(a.taken_at || a.created_at || 0)
  );
  const afters = byDateDesc.filter((m) => m.clinical_phase === 'after');
  const befores = byDateDesc.filter((m) => m.clinical_phase === 'before');

  for (const a of afters) {
    const match = befores.find((b) => b.clinical_angle && b.clinical_angle === a.clinical_angle);
    if (match) return [match.id, a.id];
  }
  if (befores[0] && afters[0]) return [befores[0].id, afters[0].id];
  return [images[images.length - 1].id, images[0].id];
}

function loadImage(src) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Gagal memuat gambar untuk kolase'));
    img.src = src;
  });
}

/**
 * BeforeAfterComparator — Pembanding foto klinis (mode geser & berdampingan)
 * + ekspor kolase PNG tanpa identitas pasien (terkunci sampai ada photo_publication_consent = true).
 */
export default function BeforeAfterComparator({ patientId, media = [], onClose }) {
  const { settings } = useClinicSettings();
  const toast = useToast();
  const sliderContainerRef = useRef(null);

  const imageMedia = useMemo(
    () => (media || []).filter((m) => m && m.file_type !== 'application/pdf' && m.file_url),
    [media]
  );

  const caseLabels = useMemo(
    () => Array.from(new Set(imageMedia.map((m) => m.case_label).filter(Boolean))),
    [imageMedia]
  );
  const angles = useMemo(
    () => Array.from(new Set(imageMedia.map((m) => m.clinical_angle).filter(Boolean))),
    [imageMedia]
  );

  const [filterCase, setFilterCase] = useState('');
  const [filterAngle, setFilterAngle] = useState('');

  const filtered = useMemo(
    () =>
      imageMedia.filter((m) => {
        if (filterCase && m.case_label !== filterCase) return false;
        if (filterAngle && m.clinical_angle !== filterAngle) return false;
        return true;
      }),
    [imageMedia, filterCase, filterAngle]
  );

  const [defaultLeft, defaultRight] = useMemo(() => pickDefaultPair(filtered), [filtered]);
  const [leftId, setLeftId] = useState(defaultLeft);
  const [rightId, setRightId] = useState(defaultRight);

  useEffect(() => {
    setLeftId((prev) => (filtered.some((m) => m.id === prev) ? prev : defaultLeft));
    setRightId((prev) => (filtered.some((m) => m.id === prev) ? prev : defaultRight));
  }, [filtered, defaultLeft, defaultRight]);

  const [mode, setMode] = useState('slider'); // 'slider' | 'side-by-side'
  const [splitPct, setSplitPct] = useState(50);
  const [zoom, setZoom] = useState(1);
  const [includeClinicName, setIncludeClinicName] = useState(true);
  const [exporting, setExporting] = useState(false);

  const [hasPhotoConsent, setHasPhotoConsent] = useState(false);
  const [checkingConsent, setCheckingConsent] = useState(true);

  useEffect(() => {
    let active = true;
    setCheckingConsent(true);
    consentService.getConsentSummary(patientId).then((res) => {
      if (!active) return;
      const allowed = Boolean(res.success && (res.data || []).some((c) => c.photo_publication_consent === true));
      setHasPhotoConsent(allowed);
      setCheckingConsent(false);
    });
    return () => { active = false; };
  }, [patientId]);

  const leftPhoto = filtered.find((m) => m.id === leftId) || null;
  const rightPhoto = filtered.find((m) => m.id === rightId) || null;

  const updateSliderFromClientX = (clientX) => {
    const el = sliderContainerRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    if (rect.width <= 0) return;
    const pct = Math.round(Math.min(100, Math.max(0, ((clientX - rect.left) / rect.width) * 100)));
    setSplitPct(pct);
  };

  const handleSliderPointerDown = (e) => {
    if (typeof e.currentTarget.setPointerCapture === 'function' && e.pointerId !== undefined) {
      try { e.currentTarget.setPointerCapture(e.pointerId); } catch { /* abaikan */ }
    }
    updateSliderFromClientX(e.clientX);
  };

  const handleSliderPointerMove = (e) => {
    if (e.buttons !== 1 && e.pointerType === 'mouse') return;
    updateSliderFromClientX(e.clientX);
  };

  const handleSliderKeyDown = (e) => {
    if (e.key === 'ArrowLeft') {
      e.preventDefault();
      setSplitPct((v) => Math.max(0, v - 5));
    } else if (e.key === 'ArrowRight') {
      e.preventDefault();
      setSplitPct((v) => Math.min(100, v + 5));
    }
  };

  const handleExportCollage = async () => {
    if (!hasPhotoConsent || !leftPhoto || !rightPhoto) return;
    setExporting(true);
    try {
      const [imgBefore, imgAfter] = await Promise.all([
        loadImage(leftPhoto.file_url),
        loadImage(rightPhoto.file_url),
      ]);

      const tileW = 600;
      const tileH = 480;
      const headerH = includeClinicName && settings?.clinic_name ? 52 : 20;
      const footerH = 46;
      const gap = 16;

      const canvas = document.createElement('canvas');
      canvas.width = tileW * 2 + gap * 3;
      canvas.height = headerH + tileH + footerH + gap;

      const ctx = canvas.getContext('2d');
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      // Header nama klinik opsional (TANPA nama/NIK/No. RM pasien)
      if (includeClinicName && settings?.clinic_name) {
        ctx.fillStyle = '#f8fafc';
        ctx.font = 'bold 20px sans-serif';
        ctx.fillText(settings.clinic_name, gap, 34);
      }

      const drawFitted = (img, x, y) => {
        const scale = Math.min(tileW / img.width, tileH / img.height);
        const dw = img.width * scale;
        const dh = img.height * scale;
        const dx = x + (tileW - dw) / 2;
        const dy = y + (tileH - dh) / 2;
        ctx.fillStyle = '#1e293b';
        ctx.fillRect(x, y, tileW, tileH);
        ctx.drawImage(img, dx, dy, dw, dh);
      };

      drawFitted(imgBefore, gap, headerH);
      drawFitted(imgAfter, tileW + gap * 2, headerH);

      // Label Before / After + tanggal (tanpa PII pasien)
      ctx.fillStyle = '#e2e8f0';
      ctx.font = 'bold 16px sans-serif';
      ctx.fillText(
        `${PHASE_LABEL[leftPhoto.clinical_phase] || 'Sebelum'} · ${fmtTanggal(leftPhoto.taken_at || leftPhoto.created_at)}`,
        gap,
        headerH + tileH + 30
      );
      ctx.fillText(
        `${PHASE_LABEL[rightPhoto.clinical_phase] || 'Sesudah'} · ${fmtTanggal(rightPhoto.taken_at || rightPhoto.created_at)}`,
        tileW + gap * 2,
        headerH + tileH + 30
      );

      const url = canvas.toDataURL('image/png');
      const a = document.createElement('a');
      a.href = url;
      a.download = `kolase-before-after-${getTodayLocal()}.png`;
      a.click();
      catatAksesRekamMedis(patientId, 'unduh');
      toast.success('Kolase before–after berhasil diunduh (tanpa identitas pasien).');
    } catch (e) {
      toast.error(e.message || 'Gagal mengekspor kolase.');
    } finally {
      setExporting(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Pembanding Foto Before–After"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-3 sm:p-4 overflow-y-auto"
    >
      <div className="bg-white dark:bg-gray-900 rounded-2xl shadow-2xl w-full max-w-4xl max-h-[92vh] flex flex-col border border-gray-200 dark:border-gray-800">
        {/* Header */}
        <div className="flex items-center justify-between gap-3 px-5 py-4 border-b border-gray-100 dark:border-gray-800 shrink-0">
          <div>
            <h2 className="text-base sm:text-lg font-semibold text-gray-900 dark:text-white">
              Pembanding Foto Klinis (Before–After)
            </h2>
            <p className="text-xs text-gray-500 dark:text-gray-400">
              Bandingkan progres perawatan secara berdampingan atau mode geser.
            </p>
          </div>
          {onClose && (
            <button
              type="button"
              onClick={onClose}
              aria-label="Tutup pembanding foto"
              className="p-2 rounded-lg text-gray-400 hover:text-gray-700 dark:hover:text-gray-200 hover:bg-gray-100 dark:hover:bg-gray-800"
            >
              <X size={18} />
            </button>
          )}
        </div>

        {/* Controls */}
        <div className="p-4 border-b border-gray-100 dark:border-gray-800 space-y-3 shrink-0">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="inline-flex rounded-xl border border-gray-200 dark:border-gray-700 p-0.5 bg-gray-50 dark:bg-gray-800">
              <button
                type="button"
                onClick={() => setMode('slider')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                  mode === 'slider'
                    ? 'bg-[var(--color-accent)] text-white'
                    : 'text-gray-600 dark:text-gray-300'
                }`}
              >
                <SlidersHorizontal size={14} /> Mode Geser
              </button>
              <button
                type="button"
                onClick={() => setMode('side-by-side')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                  mode === 'side-by-side'
                    ? 'bg-[var(--color-accent)] text-white'
                    : 'text-gray-600 dark:text-gray-300'
                }`}
              >
                <Columns2 size={14} /> Berdampingan
              </button>
            </div>

            {mode === 'side-by-side' && (
              <div className="inline-flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setZoom((z) => Math.max(1, Number((z - 0.5).toFixed(1))))}
                  disabled={zoom <= 1}
                  aria-label="Perkecil zoom"
                  className="p-1.5 rounded-lg border border-gray-200 dark:border-gray-700 text-gray-700 dark:text-gray-200 disabled:opacity-40"
                >
                  <ZoomOut size={14} />
                </button>
                <span className="text-xs font-mono text-gray-600 dark:text-gray-300 w-10 text-center">{zoom}×</span>
                <button
                  type="button"
                  onClick={() => setZoom((z) => Math.min(2.5, Number((z + 0.5).toFixed(1))))}
                  disabled={zoom >= 2.5}
                  aria-label="Perbesar zoom"
                  className="p-1.5 rounded-lg border border-gray-200 dark:border-gray-700 text-gray-700 dark:text-gray-200 disabled:opacity-40"
                >
                  <ZoomIn size={14} />
                </button>
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
            {caseLabels.length > 0 && (
              <select
                aria-label="Filter label kasus"
                value={filterCase}
                onChange={(e) => setFilterCase(e.target.value)}
                className="px-2.5 py-1.5 rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 text-xs text-gray-900 dark:text-white"
              >
                <option value="">Semua kasus</option>
                {caseLabels.map((c) => <option key={c} value={c}>{c}</option>)}
              </select>
            )}
            {angles.length > 0 && (
              <select
                aria-label="Filter sudut foto"
                value={filterAngle}
                onChange={(e) => setFilterAngle(e.target.value)}
                className="px-2.5 py-1.5 rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 text-xs text-gray-900 dark:text-white"
              >
                <option value="">Semua sudut</option>
                {angles.map((a) => <option key={a} value={a}>{ANGLE_LABEL[a] || a}</option>)}
              </select>
            )}
            <select
              aria-label="Pilih foto kiri (Sebelum)"
              value={leftId}
              onChange={(e) => setLeftId(e.target.value)}
              className="px-2.5 py-1.5 rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 text-xs text-gray-900 dark:text-white"
            >
              {filtered.map((m) => (
                <option key={m.id} value={m.id}>
                  Kiri: {PHASE_LABEL[m.clinical_phase] || 'Foto'} · {fmtTanggal(m.taken_at || m.created_at)}
                </option>
              ))}
            </select>
            <select
              aria-label="Pilih foto kanan (Sesudah)"
              value={rightId}
              onChange={(e) => setRightId(e.target.value)}
              className="px-2.5 py-1.5 rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 text-xs text-gray-900 dark:text-white"
            >
              {filtered.map((m) => (
                <option key={m.id} value={m.id}>
                  Kanan: {PHASE_LABEL[m.clinical_phase] || 'Foto'} · {fmtTanggal(m.taken_at || m.created_at)}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Viewport */}
        <div className="p-5 overflow-y-auto flex-1">
          {!leftPhoto || !rightPhoto ? (
            <div className="py-12 text-center text-sm text-gray-500 dark:text-gray-400">
              Minimal 2 foto klinis diperlukan untuk perbandingan Before–After.
            </div>
          ) : mode === 'slider' ? (
            <div className="space-y-2">
              <div
                ref={sliderContainerRef}
                role="slider"
                tabIndex={0}
                aria-label="Geser perbandingan sebelum dan sesudah"
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={splitPct}
                onPointerDown={handleSliderPointerDown}
                onPointerMove={handleSliderPointerMove}
                onKeyDown={handleSliderKeyDown}
                style={{ touchAction: 'none' }}
                className="relative w-full aspect-[4/3] max-h-[55vh] mx-auto rounded-xl overflow-hidden bg-gray-950 select-none cursor-ew-resize border border-gray-200 dark:border-gray-700"
              >
                {/* Kanan (Sesudah) — latar penuh */}
                <img
                  src={rightPhoto.file_url}
                  alt="Foto sesudah perawatan"
                  className="absolute inset-0 w-full h-full object-contain pointer-events-none"
                />
                {/* Kiri (Sebelum) — terpotong sesuai splitPct */}
                <div
                  className="absolute inset-0 overflow-hidden pointer-events-none"
                  style={{ clipPath: `inset(0 ${100 - splitPct}% 0 0)` }}
                >
                  <img
                    src={leftPhoto.file_url}
                    alt="Foto sebelum perawatan"
                    className="w-full h-full object-contain"
                  />
                </div>
                {/* Garis pemisah */}
                <div
                  className="tetap-putih absolute top-0 bottom-0 w-0.5 bg-white shadow pointer-events-none"
                  style={{ left: `${splitPct}%` }}
                >
                  <div className="absolute top-1/2 -translate-x-1/2 -translate-y-1/2 w-8 h-8 rounded-full bg-white text-gray-900 shadow-lg flex items-center justify-center text-xs font-bold">
                    ↔
                  </div>
                </div>
                {/* Label sudut */}
                <span className="absolute top-3 left-3 px-2.5 py-1 rounded-lg bg-black/65 text-white text-xs font-semibold">
                  {PHASE_LABEL[leftPhoto.clinical_phase] || 'Sebelum'} · {fmtTanggal(leftPhoto.taken_at || leftPhoto.created_at)}
                </span>
                <span className="absolute top-3 right-3 px-2.5 py-1 rounded-lg bg-black/65 text-white text-xs font-semibold">
                  {PHASE_LABEL[rightPhoto.clinical_phase] || 'Sesudah'} · {fmtTanggal(rightPhoto.taken_at || rightPhoto.created_at)}
                </span>
              </div>
              <p className="text-center text-xs text-gray-500 dark:text-gray-400">
                Geser dengan jari/mouse atau tombol panah ← / → pada keyboard ({splitPct}%).
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {[
                { label: 'Sebelum', item: leftPhoto },
                { label: 'Sesudah', item: rightPhoto },
              ].map(({ label, item }) => (
                <div key={item.id + label} className="rounded-xl border border-gray-200 dark:border-gray-700 overflow-hidden bg-gray-950">
                  <div className="aspect-[4/3] overflow-hidden flex items-center justify-center">
                    <img
                      src={item.file_url}
                      alt={`Foto ${label}`}
                      style={{ transform: `scale(${zoom})` }}
                      className="w-full h-full object-contain transition-transform duration-150"
                    />
                  </div>
                  <div className="px-3 py-2 bg-white dark:bg-gray-900 flex items-center justify-between text-xs text-gray-600 dark:text-gray-300">
                    <span className="font-semibold">
                      {PHASE_LABEL[item.clinical_phase] || label}
                      {item.clinical_angle ? ` · ${ANGLE_LABEL[item.clinical_angle] || item.clinical_angle}` : ''}
                    </span>
                    <span className="inline-flex items-center gap-1 text-gray-400">
                      <Calendar size={12} /> {fmtTanggal(item.taken_at || item.created_at)}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Footer Ekspor Kolase (Terkunci UU PDP) */}
        <div className="px-5 py-4 border-t border-gray-100 dark:border-gray-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shrink-0">
          <div>
            {checkingConsent ? (
              <p className="text-xs text-gray-500">Memeriksa izin dokumentasi foto pasien…</p>
            ) : hasPhotoConsent ? (
              <label className="inline-flex items-center gap-2 text-xs text-gray-700 dark:text-gray-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={includeClinicName}
                  onChange={(e) => setIncludeClinicName(e.target.checked)}
                />
                Sertakan nama klinik di kolase (tanpa nama/NIK/No. RM pasien)
              </label>
            ) : (
              <p className="text-xs text-amber-700 dark:text-amber-400 flex items-center gap-1.5">
                <Lock size={14} className="shrink-0" />
                Ekspor kolase dinonaktifkan: pasien belum memberikan izin dokumentasi/publikasi foto pada Informed Consent.
              </p>
            )}
          </div>

          <button
            type="button"
            onClick={handleExportCollage}
            disabled={!hasPhotoConsent || !leftPhoto || !rightPhoto || exporting || checkingConsent}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[var(--color-accent)] text-white text-sm font-semibold hover:opacity-90 disabled:opacity-40 disabled:cursor-not-allowed self-start sm:self-auto"
          >
            <Download size={15} />
            {exporting ? 'Menyusun PNG…' : 'Unduh Kolase PNG'}
          </button>
        </div>
      </div>
    </div>
  );
}
