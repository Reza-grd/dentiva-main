import React, { useMemo, useState } from 'react';
import { Sliders, RotateCcw, Info, TrendingUp, Scale } from 'lucide-react';
import { Card, CardContent, Button, Badge } from '@dentiva/ui';
import StatCard from '../ui/StatCard';
import { formatRupiah } from '../../utils/dateUtils';
import {
  KV4_SIMULATOR_DEFAULT_ASSUMPTIONS,
  KV4_SIMULATOR_SCHEMES,
} from '../../test/fixtures/kv4SimulatorAuditFixtures';

const inputCls =
  'w-full rounded-lg border border-border bg-background px-3 py-2 text-sm text-text-primary tabular-nums focus:outline-none focus:ring-2 focus:ring-accent-primary';
const labelCls = 'block text-xs font-medium text-text-muted mb-1';

/**
 * Fungsi hitung murni 100% di klien untuk satu skenario omzet & satu skema kompensasi.
 */
export function hitungSkenarioSkema(omzetIdr, asumsi, skema) {
  const omzet = Math.max(0, Number(omzetIdr) || 0);
  const rasioBahan = Math.max(0, Number(asumsi?.rasioBahanPct) || 0);
  const rasioLab = Math.max(0, Number(asumsi?.rasioLabPct) || 0);
  const biayaTetap = Math.max(0, Number(asumsi?.biayaTetapIdr) || 0);

  const biayaBahan = Math.round((omzet * rasioBahan) / 100);
  const biayaLab = Math.round((omzet * rasioLab) / 100);
  const totalModal = biayaBahan + biayaLab;

  const basisFee =
    skema?.modePotongModal === 'bruto' ? omzet : Math.max(0, omzet - biayaBahan - biayaLab);

  let feeDokter = 0;
  if (skema?.tipeFee === 'tier_progresif') {
    const batas = Math.max(0, Number(skema.batasTierIdr) || 0);
    const rate1 = Math.max(0, Math.min(100, Number(skema.rateTier1) || 0));
    const rate2 = Math.max(0, Math.min(100, Number(skema.rateTier2) || 0));
    const porsi1 = Math.min(basisFee, batas);
    const porsi2 = Math.max(0, basisFee - batas);
    feeDokter = Math.round((porsi1 * rate1) / 100) + Math.round((porsi2 * rate2) / 100);
  } else {
    const rate = Math.max(0, Math.min(100, Number(skema?.persenDatar) || 0));
    feeDokter = Math.round((basisFee * rate) / 100);
  }

  const gajiPokok = Math.max(0, Number(skema?.gajiPokokIdr) || 0);
  const pendapatanDokter = gajiPokok + feeDokter;
  const labaOwner = omzet - totalModal - biayaTetap - pendapatanDokter;
  const marginOwnerPct = omzet > 0 ? Math.round((labaOwner / omzet) * 10000) / 100 : 0;

  return {
    omzet,
    biayaBahan,
    biayaLab,
    totalModal,
    biayaTetap,
    basisFee,
    gajiPokok,
    feeDokter,
    pendapatanDokter,
    labaOwner,
    marginOwnerPct,
  };
}

/**
 * Bandingkan Skema A dan Skema B pada 3 skenario (Sepi, Sedang, Rame).
 */
export function bandingkanDuaSkema(asumsi, skemaA, skemaB) {
  const skenarioList = [
    { key: 'sepi', label: 'Sepi', omzet: asumsi.omzetSepi },
    { key: 'sedang', label: 'Sedang', omzet: asumsi.omzetSedang },
    { key: 'rame', label: 'Rame', omzet: asumsi.omzetRame },
  ];

  return skenarioList.map((sk) => {
    const hasilA = hitungSkenarioSkema(sk.omzet, asumsi, skemaA);
    const hasilB = hitungSkenarioSkema(sk.omzet, asumsi, skemaB);
    return {
      ...sk,
      hasilA,
      hasilB,
      selisihLabaOwner: hasilB.labaOwner - hasilA.labaOwner,
      selisihDokter: hasilB.pendapatanDokter - hasilA.pendapatanDokter,
    };
  });
}

function SkemaEditor({ judul, badge, skema, onChange, prefix }) {
  const set = (field, val) => onChange({ ...skema, [field]: val });

  return (
    <Card>
      <CardContent className="p-5 space-y-3.5">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-sm font-semibold text-text-primary">{judul}</h3>
          <Badge variant="outline" className="text-[max(0.786rem,10.5px)]">
            {badge}
          </Badge>
        </div>

        <div>
          <label htmlFor={`${prefix}-nama`} className={labelCls}>
            Nama Skema
          </label>
          <input
            id={`${prefix}-nama`}
            type="text"
            value={skema.nama}
            onChange={(e) => set('nama', e.target.value)}
            className={inputCls}
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label htmlFor={`${prefix}-gaji`} className={labelCls}>
              Gaji Pokok + Tunjangan (Rp/bln)
            </label>
            <input
              id={`${prefix}-gaji`}
              type="number"
              min="0"
              step="500000"
              value={skema.gajiPokokIdr}
              onChange={(e) => set('gajiPokokIdr', Number(e.target.value) || 0)}
              className={inputCls}
            />
          </div>
          <div>
            <label htmlFor={`${prefix}-modal`} className={labelCls}>
              Mode Potong Modal
            </label>
            <select
              id={`${prefix}-modal`}
              value={skema.modePotongModal}
              onChange={(e) => set('modePotongModal', e.target.value)}
              className={inputCls}
            >
              <option value="bahan_dan_lab">Potong Bahan &amp; Lab</option>
              <option value="bruto">Bruto (Tanpa Potong Modal)</option>
            </select>
          </div>
        </div>

        <div>
          <label htmlFor={`${prefix}-tipe`} className={labelCls}>
            Tipe Fee
          </label>
          <select
            id={`${prefix}-tipe`}
            value={skema.tipeFee}
            onChange={(e) => set('tipeFee', e.target.value)}
            className={inputCls}
          >
            <option value="persen_datar">Persentase Datar (%)</option>
            <option value="tier_progresif">Tier Progresif (2 Braket)</option>
          </select>
        </div>

        {skema.tipeFee === 'persen_datar' ? (
          <div>
            <label htmlFor={`${prefix}-rate`} className={labelCls}>
              Persentase Fee (%)
            </label>
            <input
              id={`${prefix}-rate`}
              type="number"
              min="0"
              max="100"
              step="1"
              value={skema.persenDatar}
              onChange={(e) => set('persenDatar', Number(e.target.value) || 0)}
              className={inputCls}
            />
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            <div>
              <label htmlFor={`${prefix}-batas`} className={labelCls}>
                Batas Tier 1 (Rp)
              </label>
              <input
                id={`${prefix}-batas`}
                type="number"
                min="0"
                step="1000000"
                value={skema.batasTierIdr}
                onChange={(e) => set('batasTierIdr', Number(e.target.value) || 0)}
                className={inputCls}
              />
            </div>
            <div>
              <label htmlFor={`${prefix}-r1`} className={labelCls}>
                Tier 1 (%)
              </label>
              <input
                id={`${prefix}-r1`}
                type="number"
                min="0"
                max="100"
                step="1"
                value={skema.rateTier1}
                onChange={(e) => set('rateTier1', Number(e.target.value) || 0)}
                className={inputCls}
              />
            </div>
            <div>
              <label htmlFor={`${prefix}-r2`} className={labelCls}>
                Tier 2 (&gt; batas, %)
              </label>
              <input
                id={`${prefix}-r2`}
                type="number"
                min="0"
                max="100"
                step="1"
                value={skema.rateTier2}
                onChange={(e) => set('rateTier2', Number(e.target.value) || 0)}
                className={inputCls}
              />
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
}

/**
 * Simulator Keuangan & Skema Gaji Dokter (KV4 · 100% di klien, bebas PHI).
 */
export default function FinancialSimulatorPage() {
  const [asumsi, setAsumsi] = useState(() => ({ ...KV4_SIMULATOR_DEFAULT_ASSUMPTIONS }));
  const [skemaA, setSkemaA] = useState(() => ({ ...KV4_SIMULATOR_SCHEMES.skemaA }));
  const [skemaB, setSkemaB] = useState(() => ({ ...KV4_SIMULATOR_SCHEMES.skemaB }));

  const perbandingan = useMemo(
    () => bandingkanDuaSkema(asumsi, skemaA, skemaB),
    [asumsi, skemaA, skemaB]
  );

  const sedang = perbandingan[1];

  const handleReset = () => {
    setAsumsi({ ...KV4_SIMULATOR_DEFAULT_ASSUMPTIONS });
    setSkemaA({ ...KV4_SIMULATOR_SCHEMES.skemaA });
    setSkemaB({ ...KV4_SIMULATOR_SCHEMES.skemaB });
  };

  return (
    <div className="p-4 sm:p-6 max-w-7xl mx-auto space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 flex-wrap">
            <h1 className="text-[1.571rem] md:text-[1.857rem] font-medium leading-tight text-text-primary flex items-center gap-2">
              <Sliders size={22} className="text-accent-primary" />
              Simulator Keuangan &amp; Skema Gaji
            </h1>
            <Badge variant="warning" className="text-xs">
              Simulasi
            </Badge>
          </div>
          <p className="text-sm text-text-muted mt-1">
            Bandingkan proyeksi pendapatan dokter dan laba bersih owner pada skenario Sepi, Sedang, dan Rame.
          </p>
        </div>
        <Button type="button" variant="outline" onClick={handleReset} className="self-start sm:self-auto">
          <RotateCcw size={15} className="mr-2" />
          Reset Default
        </Button>
      </div>

      {/* Banner Simulasi */}
      <div className="rounded-xl border border-amber-200 dark:border-amber-800/70 bg-amber-50/70 dark:bg-amber-950/30 px-4 py-3 text-xs text-amber-900 dark:text-amber-200 flex items-start gap-2.5">
        <Info size={16} className="shrink-0 mt-0.5 text-amber-600 dark:text-amber-400" />
        <span>
          <strong>Simulasi — Perkiraan saja, tidak mengubah data penggajian atau keuangan sungguhan.</strong>{' '}
          Seluruh perhitungan berjalan di perangkat Anda tanpa memuat data pasien.
        </span>
      </div>

      {/* Ringkasan Cepat Skenario Sedang */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard
          label={`Pendapatan Dokter (${skemaA.nama})`}
          value={formatRupiah(sedang.hasilA.pendapatanDokter)}
          hint="Skenario Sedang · Simulasi"
        />
        <StatCard
          label={`Laba Owner (${skemaA.nama})`}
          value={formatRupiah(sedang.hasilA.labaOwner)}
          tone={sedang.hasilA.labaOwner >= 0 ? 'baik' : 'bahaya'}
          hint={`Margin ${sedang.hasilA.marginOwnerPct.toLocaleString('id-ID')}% · Simulasi`}
        />
        <StatCard
          label={`Pendapatan Dokter (${skemaB.nama})`}
          value={formatRupiah(sedang.hasilB.pendapatanDokter)}
          hint="Skenario Sedang · Simulasi"
        />
        <StatCard
          label={`Laba Owner (${skemaB.nama})`}
          value={formatRupiah(sedang.hasilB.labaOwner)}
          tone={sedang.hasilB.labaOwner >= 0 ? 'baik' : 'bahaya'}
          hint={`Selisih B−A: ${sedang.selisihLabaOwner >= 0 ? '+' : ''}${formatRupiah(sedang.selisihLabaOwner)}`}
        />
      </div>

      {/* Panel Asumsi Klinik */}
      <Card>
        <CardContent className="p-5 space-y-4">
          <div className="flex items-center gap-2 text-sm font-semibold text-text-primary">
            <TrendingUp size={16} className="text-accent-primary" />
            Asumsi Omzet &amp; Biaya Klinik (Bulanan)
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            <div>
              <label htmlFor="sim-sepi" className={labelCls}>
                Omzet Skenario Sepi (Rp)
              </label>
              <input
                id="sim-sepi"
                type="number"
                min="0"
                step="1000000"
                value={asumsi.omzetSepi}
                onChange={(e) => setAsumsi((p) => ({ ...p, omzetSepi: Number(e.target.value) || 0 }))}
                className={inputCls}
              />
            </div>
            <div>
              <label htmlFor="sim-sedang" className={labelCls}>
                Omzet Skenario Sedang (Rp)
              </label>
              <input
                id="sim-sedang"
                type="number"
                min="0"
                step="1000000"
                value={asumsi.omzetSedang}
                onChange={(e) => setAsumsi((p) => ({ ...p, omzetSedang: Number(e.target.value) || 0 }))}
                className={inputCls}
              />
            </div>
            <div>
              <label htmlFor="sim-rame" className={labelCls}>
                Omzet Skenario Rame (Rp)
              </label>
              <input
                id="sim-rame"
                type="number"
                min="0"
                step="1000000"
                value={asumsi.omzetRame}
                onChange={(e) => setAsumsi((p) => ({ ...p, omzetRame: Number(e.target.value) || 0 }))}
                className={inputCls}
              />
            </div>
            <div>
              <label htmlFor="sim-bahan" className={labelCls}>
                Rasio Biaya Bahan (%)
              </label>
              <input
                id="sim-bahan"
                type="number"
                min="0"
                max="100"
                step="0.5"
                value={asumsi.rasioBahanPct}
                onChange={(e) => setAsumsi((p) => ({ ...p, rasioBahanPct: Number(e.target.value) || 0 }))}
                className={inputCls}
              />
            </div>
            <div>
              <label htmlFor="sim-lab" className={labelCls}>
                Rasio Biaya Lab (%)
              </label>
              <input
                id="sim-lab"
                type="number"
                min="0"
                max="100"
                step="0.5"
                value={asumsi.rasioLabPct}
                onChange={(e) => setAsumsi((p) => ({ ...p, rasioLabPct: Number(e.target.value) || 0 }))}
                className={inputCls}
              />
            </div>
            <div>
              <label htmlFor="sim-tetap" className={labelCls}>
                Biaya Operasional Tetap + Gaji Tim (Rp)
              </label>
              <input
                id="sim-tetap"
                type="number"
                min="0"
                step="500000"
                value={asumsi.biayaTetapIdr}
                onChange={(e) => setAsumsi((p) => ({ ...p, biayaTetapIdr: Number(e.target.value) || 0 }))}
                className={inputCls}
              />
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Editor 2 Skema */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <SkemaEditor
          judul="Skema A"
          badge="Pembanding 1"
          skema={skemaA}
          onChange={setSkemaA}
          prefix="skema-a"
        />
        <SkemaEditor
          judul="Skema B"
          badge="Pembanding 2"
          skema={skemaB}
          onChange={setSkemaB}
          prefix="skema-b"
        />
      </div>

      {/* Tabel Hasil Perbandingan 3 Skenario */}
      <Card>
        <CardContent className="p-0 overflow-hidden">
          <div className="px-5 py-4 border-b border-border flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Scale size={17} className="text-accent-primary" />
              <h2 className="text-base font-semibold text-text-primary">
                Hasil Perbandingan 3 Skenario (Simulasi)
              </h2>
            </div>
            <span className="text-xs text-text-muted">Seluruh angka bulanan</span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left tabular-nums">
              <thead className="bg-background/70 text-xs uppercase text-text-muted border-b border-border">
                <tr>
                  <th className="px-4 py-3">Skenario</th>
                  <th className="px-3 py-3 text-right">Omzet</th>
                  <th className="px-3 py-3 text-right">Modal (Bahan+Lab)</th>
                  <th className="px-3 py-3 text-right">Dokter (A)</th>
                  <th className="px-3 py-3 text-right">Laba Owner (A)</th>
                  <th className="px-3 py-3 text-right">Dokter (B)</th>
                  <th className="px-3 py-3 text-right">Laba Owner (B)</th>
                  <th className="px-4 py-3 text-right">Selisih Owner (B−A)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {perbandingan.map((row) => (
                  <tr key={row.key} data-testid={`sim-row-${row.key}`} className="hover:bg-background/40">
                    <td className="px-4 py-3 font-semibold text-text-primary">{row.label}</td>
                    <td className="px-3 py-3 text-right whitespace-nowrap">{formatRupiah(row.omzet)}</td>
                    <td className="px-3 py-3 text-right whitespace-nowrap text-text-muted">
                      {formatRupiah(row.hasilA.totalModal)}
                    </td>
                    <td className="px-3 py-3 text-right whitespace-nowrap text-blue-700 dark:text-blue-400">
                      {formatRupiah(row.hasilA.pendapatanDokter)}
                    </td>
                    <td className="px-3 py-3 text-right whitespace-nowrap font-semibold">
                      {formatRupiah(row.hasilA.labaOwner)}
                    </td>
                    <td className="px-3 py-3 text-right whitespace-nowrap text-blue-700 dark:text-blue-400">
                      {formatRupiah(row.hasilB.pendapatanDokter)}
                    </td>
                    <td className="px-3 py-3 text-right whitespace-nowrap font-semibold">
                      {formatRupiah(row.hasilB.labaOwner)}
                    </td>
                    <td
                      className={`px-4 py-3 text-right whitespace-nowrap font-bold ${
                        row.selisihLabaOwner >= 0
                          ? 'text-emerald-700 dark:text-emerald-400'
                          : 'text-red-700 dark:text-red-400'
                      }`}
                    >
                      {row.selisihLabaOwner >= 0 ? '+' : ''}
                      {formatRupiah(row.selisihLabaOwner)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
