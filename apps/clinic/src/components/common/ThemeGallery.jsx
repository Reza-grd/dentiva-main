import React from 'react';
import { Check } from 'lucide-react';
import { useTheme } from '../../contexts/ThemeContext';
import { THEME_PALETTES } from '../../config/themePalettes';

const ThemeGallery = ({ onSelect, compact = false }) => {
  const { colorTheme, setColorTheme, uiHalus, setUiHalus } = useTheme();

  const handleSelect = (paletteId) => {
    setColorTheme(paletteId);
    if (onSelect) onSelect(paletteId);
  };

  const palettes = Object.values(THEME_PALETTES);

  return (
    <div className={`w-full ${compact ? 'space-y-2' : 'space-y-4'}`}>
      {!compact && (
        <div className="mb-4">
          <h3 className="text-lg font-semibold text-gray-900 dark:text-white">Galeri Tema & Gradient</h3>
          <p className="text-xs text-gray-500 dark:text-gray-400">
            Pilih skema warna aksen gradient untuk diterapkan ke seluruh aplikasi.
          </p>
        </div>
      )}

      <button
        type="button"
        role="switch"
        aria-checked={uiHalus}
        onClick={() => setUiHalus(!uiHalus)}
        className="flex w-full items-center justify-between gap-3 rounded-2xl border border-border bg-card p-3 text-left"
      >
        <span>
          <span className="block text-sm font-semibold text-text-primary">Tampilan baru</span>
          <span className="block text-xs text-text-muted">Susunan sama, warna dan gerak lebih halus</span>
        </span>
        <span className={`relative h-5 w-9 flex-none rounded-full transition-colors ${uiHalus ? 'bg-[var(--color-accent)]' : 'bg-gray-300 dark:bg-gray-600'}`}>
          <span className={`absolute left-0.5 top-0.5 h-4 w-4 rounded-full bg-white shadow transition-transform ${uiHalus ? 'translate-x-4' : ''}`} />
        </span>
      </button>

      <div className={`grid ${compact ? 'grid-cols-1 gap-2' : 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 gap-4'}`}>
        {palettes.map((palette) => {
          const isActive = colorTheme === palette.id;
          return (
            <button
              key={palette.id}
              type="button"
              onClick={() => handleSelect(palette.id)}
              className={`relative group text-left p-3 rounded-2xl transition-all duration-200 border cursor-pointer ${
                isActive
                  ? 'border-[var(--color-accent)] ring-2 ring-[var(--color-accent)]/30 shadow-md bg-white dark:bg-gray-800'
                  : 'border-gray-200 dark:border-gray-700/80 hover:border-gray-300 dark:hover:border-gray-600 bg-white/60 dark:bg-gray-850/60 hover:bg-white dark:hover:bg-gray-800'
              }`}
            >
              {/* Preview Gradient Box */}
              <div
                className="w-full h-16 sm:h-20 rounded-xl relative overflow-hidden flex items-end justify-end p-2 transition-transform duration-200 group-hover:scale-[1.02]"
                style={{
                  background: `linear-gradient(135deg, ${palette.accent} 0%, ${palette.accentSecondary} 100%)`,
                }}
              >
                {/* Visual accents in preview card */}
                <div className="absolute inset-0 bg-white/10 opacity-0 group-hover:opacity-100 transition-opacity" />
                <div className="w-8 h-8 rounded-full bg-white/20 backdrop-blur-md border border-white/30 flex items-center justify-center text-white text-xs font-semibold">
                  Aa
                </div>

                {/* Checkmark Indicator */}
                {isActive && (
                  <div className="absolute top-2 right-2 w-6 h-6 rounded-full bg-white text-gray-900 shadow-md flex items-center justify-center animate-in fade-in">
                    <Check size={14} className="stroke-[3]" style={{ color: palette.accent }} />
                  </div>
                )}
              </div>

              {/* Title & Metadata */}
              <div className="mt-2.5 flex items-center justify-between">
                <div>
                  <h4 className="text-xs sm:text-sm font-semibold text-gray-900 dark:text-white flex items-center gap-1.5">
                    {palette.name}
                  </h4>
                  <div className="flex items-center gap-1 mt-1">
                    <span
                      className="w-2.5 h-2.5 rounded-full inline-block"
                      style={{ backgroundColor: palette.accent }}
                      title={`Accent: ${palette.accent}`}
                    />
                    <span
                      className="w-2.5 h-2.5 rounded-full inline-block"
                      style={{ backgroundColor: palette.accentSecondary }}
                      title={`Secondary: ${palette.accentSecondary}`}
                    />
                  </div>
                </div>
                {isActive && (
                  <span className="text-xs font-semibold px-2 py-0.5 rounded-full bg-[var(--color-accent)]/10 text-[var(--color-accent)]">
                    Aktif
                  </span>
                )}
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
};

export default ThemeGallery;
