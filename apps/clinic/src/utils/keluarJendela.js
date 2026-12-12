import { gerakDikurangi, uiHalus } from './gerak';

/**
 * Pudar keluar 0,12 detik untuk jendela buatan sendiri (`.fixed.inset-0`).
 *
 * React melepas jendela seketika, jadi simpul yang SUDAH dilepas ditempel lagi sebentar ke <body> sebagai gambar mati:
 * inert, tanpa klik, tak terbaca pembaca layar. Alur tutup, simpan, dan fokus di React tidak ditunda sama sekali.
 * Dialog Radix punya animasi keluar sendiri (data-state) dan dilewati.
 */
const LAMA = 120;

export const pasangKeluarJendela = () => {
  if (typeof MutationObserver === 'undefined' || !document.body?.animate) return () => {};
  const gulir = new WeakMap(); // posisi gulir hilang saat simpul dilepas
  const sisa = new Set();
  const catat = (e) => { if (e.target instanceof Element) gulir.set(e.target, e.target.scrollTop); };

  const pudar = (el) => {
    el.inert = true;
    el.setAttribute('aria-hidden', 'true');
    el.removeAttribute('role');
    el.style.pointerEvents = 'none';
    el.style.animation = 'none';
    el.dataset.keluar = '1';
    sisa.add(el);
    document.body.appendChild(el);
    [el, ...el.querySelectorAll('*')].forEach((n) => { const y = gulir.get(n); if (y) n.scrollTop = y; });
    const buang = () => { sisa.delete(el); el.remove(); };
    const gerak = el.animate([{ opacity: 1 }, { opacity: 0 }], { duration: LAMA, easing: 'ease', fill: 'forwards' });
    gerak.onfinish = buang;
    gerak.oncancel = buang;
    setTimeout(buang, LAMA * 3); // penjaga bila tab tersembunyi
  };

  const pengamat = new MutationObserver((daftar) => {
    if (!uiHalus() || gerakDikurangi() || document.hidden) return;
    for (const { removedNodes } of daftar) {
      for (const el of removedNodes) {
        if (el.nodeType !== 1 || el.isConnected || el.dataset.keluar || el.dataset.state) continue;
        if (el.classList.contains('fixed') && el.classList.contains('inset-0')) pudar(el);
      }
    }
  });
  pengamat.observe(document.body, { childList: true, subtree: true });
  document.addEventListener('scroll', catat, { capture: true, passive: true });
  return () => {
    pengamat.disconnect();
    document.removeEventListener('scroll', catat, { capture: true });
    sisa.forEach((el) => el.remove());
  };
};
