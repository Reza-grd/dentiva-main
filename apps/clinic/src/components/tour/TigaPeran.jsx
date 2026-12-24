import React from 'react';
import { ArrowRight, Briefcase, ClipboardPlus, Stethoscope } from 'lucide-react';
import './tiga-peran.css';

/** Tiga peran di Dentiva dan siapa mengerjakan apa. Dipakai di penyiapan klinik dan sambutan tur. */
export const PERAN = [
  { id: 'admin', nama: 'Manajer', Ikon: Briefcase, inti: 'Mengatur klinik', tugas: ['Harga dan gaji', 'Stok bahan', 'Laporan keuangan'] },
  { id: 'dokter', nama: 'Dokter', Ikon: Stethoscope, inti: 'Memeriksa pasien', tugas: ['Rekam medis', 'Tindakan', 'Resep obat'] },
  { id: 'resepsionis', nama: 'Resepsionis', Ikon: ClipboardPlus, inti: 'Melayani pasien', tugas: ['Pendaftaran', 'Jadwal', 'Pembayaran'] },
];

/** Perjalanan satu pasien, supaya terlihat bagaimana ketiga peran bersambung. */
const ALUR = [['Resepsionis', 'mendaftarkan'], ['Dokter', 'memeriksa'], ['Resepsionis', 'menerima bayaran'], ['Manajer', 'melihat hasilnya']];

export default function TigaPeran({ saya = null, alur = false }) {
  return (
    <div className="tiga-peran">
      <ul className="tiga-peran__kartu">
        {PERAN.map(({ id, nama, Ikon, inti, tugas }) => (
          <li key={id} data-saya={saya === id || undefined}>
            <span className="tiga-peran__ikon" aria-hidden="true"><Ikon size={19} /></span>
            <span className="tiga-peran__nama">{nama}{saya === id && <em>Anda</em>}</span>
            <span className="tiga-peran__inti">{inti}</span>
            <span className="tiga-peran__tugas">{tugas.map((t) => <span key={t}>{t}</span>)}</span>
          </li>
        ))}
      </ul>
      {alur && (
        <ol className="tiga-peran__alur" aria-label="Perjalanan satu pasien">
          {ALUR.map(([siapa, apa], i) => (
            <li key={apa}>
              {i > 0 && <ArrowRight size={13} aria-hidden="true" />}
              <span><b>{siapa}</b> {apa}</span>
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}
