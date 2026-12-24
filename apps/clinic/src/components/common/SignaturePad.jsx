import React, { useRef, useState, useEffect, useCallback, forwardRef, useImperativeHandle } from 'react';
import { Maximize2, RotateCcw, Check, PenTool } from 'lucide-react';

/**
 * Menggambar latar belakang putih penuh pada kanvas (bukan transparan)
 * agar hasil PNG bersih saat dicetak ke PDF dan pemeriksaan kosong akurat.
 */
function fillWhite(ctx, width, height) {
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, width, height);
  ctx.restore();
}

/**
 * Kanvas gambar internal dengan dukungan Pointer Events (jari, stylus, mouse)
 * dan penskalaan HiDPI (`devicePixelRatio`).
 */
function DrawingCanvas({
  canvasRef,
  heightClass = 'h-40',
  strokeColor = '#0f172a',
  strokeWidth = 2.2,
  disabled = false,
  initialDataUrl = null,
  onStrokeEnd,
  ariaLabel = 'Area tanda tangan',
}) {
  const drawingRef = useRef(false);
  // Isi terakhir yang diketahui. Goresan yang baru dibuat di kanvas ini tidak perlu digambar ulang.
  const isiRef = useRef(null);
  const muatRef = useRef(0);

  const setupCanvas = useCallback((preserveDataUrl) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const cssW = Math.max(Math.round(rect.width), 240);
    const cssH = Math.max(Math.round(rect.height), 120);
    const dpr = typeof window !== 'undefined' ? Math.max(window.devicePixelRatio || 1, 1) : 1;

    const targetW = Math.round(cssW * dpr);
    const targetH = Math.round(cssH * dpr);

    if (canvas.width !== targetW || canvas.height !== targetH) {
      canvas.width = targetW;
      canvas.height = targetH;
    }

    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    fillWhite(ctx, canvas.width, canvas.height);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = strokeColor;
    ctx.lineWidth = strokeWidth;

    muatRef.current += 1;
    const muatan = muatRef.current;
    if (preserveDataUrl) {
      const img = new Image();
      img.onload = () => {
        // Abaikan gambar lama bila kanvas sudah dibersihkan atau disiapkan ulang.
        if (muatan !== muatRef.current) return;
        ctx.save();
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        ctx.restore();
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      };
      img.src = preserveDataUrl;
    }
  }, [canvasRef, strokeColor, strokeWidth]);

  useEffect(() => {
    if (isiRef.current !== null && isiRef.current === (initialDataUrl || '')) return;
    isiRef.current = initialDataUrl || '';
    setupCanvas(initialDataUrl);
  }, [setupCanvas, initialDataUrl]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || typeof ResizeObserver === 'undefined') return undefined;
    const ukuran = () => {
      const r = canvas.getBoundingClientRect();
      return `${Math.round(r.width)}x${Math.round(r.height)}`;
    };
    let terakhir = ukuran();
    const ro = new ResizeObserver(() => {
      // ResizeObserver selalu memanggil sekali di awal; siapkan ulang hanya bila ukurannya berubah.
      const kini = ukuran();
      if (kini === terakhir) return;
      terakhir = kini;
      setupCanvas(drawingRef.current ? canvas.toDataURL('image/png') : isiRef.current);
    });
    ro.observe(canvas);
    return () => ro.disconnect();
  }, [setupCanvas, canvasRef]);

  const getPoint = (e) => {
    const canvas = canvasRef.current;
    const rect = canvas.getBoundingClientRect();
    return {
      x: e.clientX - rect.left,
      y: e.clientY - rect.top,
    };
  };

  const handlePointerDown = (e) => {
    if (disabled) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    e.preventDefault();
    if (typeof canvas.setPointerCapture === 'function' && e.pointerId !== undefined) {
      try {
        canvas.setPointerCapture(e.pointerId);
      } catch {
        /* abaikan pada lingkungan sintetis */
      }
    }

    const { x, y } = getPoint(e);
    drawingRef.current = true;
    ctx.strokeStyle = strokeColor;
    ctx.lineWidth = strokeWidth;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + 0.1, y + 0.1);
    ctx.stroke();
  };

  const handlePointerMove = (e) => {
    if (!drawingRef.current || disabled) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    e.preventDefault();
    const { x, y } = getPoint(e);
    ctx.lineTo(x, y);
    ctx.stroke();
  };

  const finishStroke = (e) => {
    if (!drawingRef.current) return;
    drawingRef.current = false;
    const canvas = canvasRef.current;
    if (canvas && typeof canvas.releasePointerCapture === 'function' && e?.pointerId !== undefined) {
      try {
        canvas.releasePointerCapture(e.pointerId);
      } catch {
        /* abaikan */
      }
    }
    if (canvas && onStrokeEnd) {
      const url = canvas.toDataURL('image/png');
      isiRef.current = url;
      onStrokeEnd(url);
    }
  };

  return (
    <canvas
      ref={canvasRef}
      aria-label={ariaLabel}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={finishStroke}
      onPointerCancel={finishStroke}
      style={{ touchAction: 'none' }}
      className={`w-full ${heightClass} bg-white rounded-xl border border-gray-200 dark:border-gray-700 cursor-crosshair block select-none ${
        disabled ? 'opacity-60 pointer-events-none' : ''
      }`}
    />
  );
}

/**
 * SignaturePad — Komponen tanda tangan digital reusable (Pointer Events + HiDPI + Layar Penuh).
 */
const SignaturePad = forwardRef(function SignaturePad(
  {
    label = 'Tanda Tangan',
    signerName = '',
    treatmentTitle = '',
    required = false,
    allowFullscreen = true,
    disabled = false,
    onChange,
  },
  ref
) {
  const inlineCanvasRef = useRef(null);
  const fullscreenCanvasRef = useRef(null);
  const [dataUrl, setDataUrl] = useState('');
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [fullscreenDraft, setFullscreenDraft] = useState('');

  const isEmpty = !dataUrl;

  const notify = useCallback(
    (nextUrl) => {
      setDataUrl(nextUrl);
      if (onChange) {
        onChange({ isEmpty: !nextUrl, dataUrl: nextUrl });
      }
    },
    [onChange]
  );

  const clearCanvasElement = (canvas) => {
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    fillWhite(ctx, canvas.width, canvas.height);
    const dpr = typeof window !== 'undefined' ? Math.max(window.devicePixelRatio || 1, 1) : 1;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  };

  const clear = useCallback(() => {
    clearCanvasElement(inlineCanvasRef.current);
    clearCanvasElement(fullscreenCanvasRef.current);
    setFullscreenDraft('');
    notify('');
  }, [notify]);

  const toDataURL = useCallback(() => {
    if (!dataUrl) return '';
    return dataUrl;
  }, [dataUrl]);

  useImperativeHandle(
    ref,
    () => ({
      clear,
      isEmpty: () => !dataUrl,
      toDataURL,
    }),
    [clear, dataUrl, toDataURL]
  );

  // Kunci scroll halaman di belakang overlay saat mode layar penuh aktif
  useEffect(() => {
    if (!isFullscreen) return undefined;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, [isFullscreen]);

  const openFullscreen = () => {
    setFullscreenDraft(dataUrl);
    setIsFullscreen(true);
  };

  const clearFullscreen = () => {
    clearCanvasElement(fullscreenCanvasRef.current);
    setFullscreenDraft('');
  };

  const commitFullscreen = () => {
    notify(fullscreenDraft);
    setIsFullscreen(false);
  };

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <span className="text-sm font-medium text-gray-800 dark:text-gray-200 flex items-center gap-1.5">
          <PenTool size={14} className="text-[var(--color-accent)]" />
          {label}
          {required && <span className="text-rose-500">*</span>}
        </span>
        <div className="flex items-center gap-2">
          {allowFullscreen && !disabled && (
            <button
              type="button"
              onClick={openFullscreen}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-medium bg-[var(--color-accent)]/10 text-[var(--color-accent)] hover:bg-[var(--color-accent)]/15 transition-colors"
            >
              <Maximize2 size={13} />
              Serahkan ke pasien
            </button>
          )}
          <button
            type="button"
            onClick={clear}
            disabled={disabled || isEmpty}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-medium text-gray-600 dark:text-gray-300 border border-gray-200 dark:border-gray-700 hover:bg-gray-50 dark:hover:bg-gray-800 disabled:opacity-40 transition-colors"
          >
            <RotateCcw size={13} />
            Ulangi
          </button>
        </div>
      </div>

      <DrawingCanvas
        canvasRef={inlineCanvasRef}
        heightClass="h-36"
        disabled={disabled}
        initialDataUrl={dataUrl || null}
        onStrokeEnd={(url) => notify(url)}
        ariaLabel={label}
      />

      <p className="text-xs text-gray-500 dark:text-gray-400">
        {isEmpty
          ? 'Tanda tangani langsung di kotak putih menggunakan jari, stylus, atau mouse.'
          : 'Tanda tangan tercatat.'}
      </p>

      {isFullscreen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`Tanda tangan layar penuh — ${label}`}
          className="fixed inset-0 z-[100] bg-white dark:bg-gray-950 flex flex-col p-4 sm:p-6"
        >
          <div className="flex items-start justify-between gap-4 pb-4 border-b border-gray-200 dark:border-gray-800">
            <div>
              <p className="text-xs uppercase tracking-wider text-gray-500 dark:text-gray-400 font-semibold">
                Persetujuan Tindakan Medis
              </p>
              <h2 className="text-lg sm:text-xl font-semibold text-gray-900 dark:text-white mt-0.5">
                {treatmentTitle || label}
              </h2>
              {signerName && (
                <p className="text-sm text-gray-600 dark:text-gray-300 mt-0.5">
                  Penanda tangan: <span className="font-medium">{signerName}</span>
                </p>
              )}
            </div>
          </div>

          <div className="flex-1 flex flex-col justify-center py-4">
            <DrawingCanvas
              canvasRef={fullscreenCanvasRef}
              heightClass="h-[55vh] min-h-[260px]"
              strokeWidth={2.6}
              initialDataUrl={fullscreenDraft || null}
              onStrokeEnd={(url) => setFullscreenDraft(url)}
              ariaLabel={`Kanvas layar penuh ${label}`}
            />
          </div>

          <div className="flex items-center justify-between gap-3 pt-4 border-t border-gray-200 dark:border-gray-800">
            <button
              type="button"
              onClick={clearFullscreen}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-gray-300 dark:border-gray-700 text-sm font-medium text-gray-700 dark:text-gray-200 hover:bg-gray-50 dark:hover:bg-gray-800"
            >
              <RotateCcw size={16} />
              Ulangi
            </button>
            <button
              type="button"
              onClick={commitFullscreen}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[var(--color-accent)] text-white text-sm font-semibold hover:opacity-90"
            >
              <Check size={16} />
              Selesai
            </button>
          </div>
        </div>
      )}
    </div>
  );
});

export default SignaturePad;
