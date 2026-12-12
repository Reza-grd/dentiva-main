/** Gerak tampilan halus. Dibaca dari <html> agar komponen tidak bergantung pada ThemeContext. */
export const uiHalus = () => typeof document !== 'undefined' && document.documentElement.classList.contains('ui-halus');

export const gerakDikurangi = () => typeof window !== 'undefined' && Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches);

/** Props animasi untuk <Area>/<Bar>/<Line> Recharts. Tampilan lama: bawaan Recharts (1,5 detik). */
export const gerakGrafik = () => {
  if (!uiHalus()) return {};
  return gerakDikurangi() ? { isAnimationActive: false } : { animationDuration: 500, animationEasing: 'ease-out' };
};
