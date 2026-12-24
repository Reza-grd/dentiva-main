import React from 'react';

/** Ikon garis untuk enam layanan gigi: satu bentuk gigi dengan ciri khas tiap layanan. */
const GIGI = 'M12 6c-1.5-1-2.9-1.5-4.2-1.5C5.3 4.5 3.8 6.3 3.8 8.8c0 2 .7 3.4 1.3 5 .6 1.8.8 5.9 2.5 5.9 1.6 0 1.5-4.6 4.4-4.6s2.8 4.6 4.4 4.6c1.7 0 1.9-4.1 2.5-5.9.6-1.6 1.3-3 1.3-5 0-2.5-1.5-4.3-4-4.3-1.3 0-2.7.5-4.2 1.5z';
const ISI = {
  umum: <path d={GIGI} />,
  anak: <><path d={GIGI} /><path d="M9 9.4v.01M15 9.4v.01" strokeWidth="2.2" /><path d="M10.1 11.6c1.1.9 2.7.9 3.8 0" /></>,
  behel: <><path d={GIGI} /><rect x="9.7" y="8.2" width="4.6" height="3.8" rx=".9" /><path d="M1.8 10.1h7.9M14.3 10.1h7.9" /></>,
  implan: <><path d="M6.2 10.2C4.9 7 6.6 3.6 9.4 3.6c1 0 1.7.5 2.6.5s1.6-.5 2.6-.5c2.8 0 4.5 3.4 3.2 6.6-.3.8-1 1.2-1.8 1.2H8c-.8 0-1.5-.4-1.8-1.2z" /><path d="M9.6 11.4v6.8L12 21l2.4-2.8v-6.8M8.8 14.2h6.4M9.2 17.2h5.6" /></>,
  estetik: <><path d={GIGI} /><path d="M19.6 1.9v3.8M17.7 3.8h3.8" /><path d="M7.3 8.3c.2-.8.8-1.3 1.6-1.4" /></>,
  bedah: <><path d={GIGI} /><path d="M12 8v4.6M9.7 10.3h4.6" /></>,
};

export default function IkonLayanan({ id, size = 26 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {ISI[id] || ISI.umum}
    </svg>
  );
}
