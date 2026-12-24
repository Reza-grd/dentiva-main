import React, { useState, useEffect, useRef } from 'react';
import { terjemahkanGalat } from '../../utils/galatDatabase';
import { Search, X, Plus, Trash2, Pill, AlertTriangle, CheckCircle2, Clock, Sparkles, Lock, Info } from 'lucide-react';
import { prescriptionService } from '../../services/prescriptionService';
import { useAuth } from '../../contexts/AuthContext';
import {
  SEDIAAN_OPTIONS,
  RUTE_OPTIONS,
  UNIT_DOSIS_OPTIONS,
  aturanPakaiBawaan,
  ringkasanAturanPakai,
} from '../../utils/aturanPakaiObat';
import { cekAlergiObat } from '../../utils/alergiObat';
import { cekStokObat, teksStokObat } from '../../utils/stokObat';

// Pilihan isian dipindah ke utils/aturanPakaiObat.js (dipakai juga di Master Bahan); tetap diekspor dari sini.
export { SEDIAAN_OPTIONS, RUTE_OPTIONS, UNIT_DOSIS_OPTIONS };

export const DENTAL_PRESCRIPTION_PRESETS = [
  {
    id: 'amoksisilin-500',
    label: 'Amoksisilin 500 mg',
    nama_obat: 'Amoksisilin 500 mg',
    keywords: ['amoksisilin', 'amoxicillin'],
    dosis: '500',
    unit_dosis: 'mg',
    sediaan: 'tablet',
    rute: 'oral',
    frekuensi: '3×1',
    aturan_tambahan: 'sesudah makan',
    qty: '10',
  },
  {
    id: 'asam-mefenamat-500',
    label: 'Asam Mefenamat 500 mg',
    nama_obat: 'Asam Mefenamat 500 mg',
    keywords: ['asam mefenamat', 'mefenamat', 'mefenamic'],
    dosis: '500',
    unit_dosis: 'mg',
    sediaan: 'tablet',
    rute: 'oral',
    frekuensi: '3×1',
    aturan_tambahan: 'sesudah makan',
    qty: '10',
  },
  {
    id: 'ibuprofen-400',
    label: 'Ibuprofen 400 mg',
    nama_obat: 'Ibuprofen 400 mg',
    keywords: ['ibuprofen'],
    dosis: '400',
    unit_dosis: 'mg',
    sediaan: 'tablet',
    rute: 'oral',
    frekuensi: '3×1',
    aturan_tambahan: 'sesudah makan',
    qty: '10',
  },
  {
    id: 'klorheksidin-02',
    label: 'Klorheksidin 0,2%',
    nama_obat: 'Klorheksidin 0,2%',
    keywords: ['klorheksidin', 'chlorhexidine'],
    dosis: '0,2%',
    unit_dosis: 'ml',
    sediaan: 'obat kumur',
    rute: 'kumur',
    frekuensi: '2×1',
    aturan_tambahan: 'kumur 30 detik sesudah sikat gigi',
    qty: '1',
  },
  {
    id: 'parasetamol-500',
    label: 'Parasetamol 500 mg',
    nama_obat: 'Parasetamol 500 mg',
    keywords: ['parasetamol', 'paracetamol'],
    dosis: '500',
    unit_dosis: 'mg',
    sediaan: 'tablet',
    rute: 'oral',
    frekuensi: '3×1',
    aturan_tambahan: 'bila nyeri/demam',
    qty: '10',
  },
  {
    id: 'metronidazol-500',
    label: 'Metronidazol 500 mg',
    nama_obat: 'Metronidazol 500 mg',
    keywords: ['metronidazol', 'metronidazole'],
    dosis: '500',
    unit_dosis: 'mg',
    sediaan: 'tablet',
    rute: 'oral',
    frekuensi: '3×1',
    aturan_tambahan: 'sesudah makan',
    qty: '10',
  },
];

/** Cari obat stok klinik yang cocok dengan preset (nama generik ID/EN). */
export function cariObatUntukPreset(preset, masterObat = []) {
  return masterObat.find((obat) => {
    const nameLower = (obat.nama_obat || '').toLowerCase();
    return preset.keywords.some((kw) => nameLower.includes(kw));
  }) || null;
}

/**
 * PrescriptionEntry component allows adding and managing structured prescriptions (K-7) for a visit.
 *
 * Props:
 *   prescriptions: Array of prescription objects
 *   onChange: Callback when prescriptions array changes
 *   patientAllergies: String containing patient allergies from medical history
 *   disabled: Boolean to lock inputs
 *   role: Optional user role override ('dokter' | 'resepsionis' | 'owner' | ...). Defaults to AuthContext userProfile.role.
 */
const PrescriptionEntry = ({
  prescriptions = [],
  onChange,
  patientAllergies = '',
  disabled = false,
  role: propRole,
}) => {
  const auth = useAuth();
  const effectiveRole = propRole ?? auth?.userProfile?.role ?? 'dokter';
  const isDokter = effectiveRole === 'dokter';
  const clinicalLocked = disabled || !isDokter;

  const [masterObat, setMasterObat] = useState([]);
  const [loadError, setLoadError] = useState(null);
  const [query, setQuery] = useState('');
  const [results, setResults] = useState([]);
  const [isOpen, setIsOpen] = useState(false);

  // Temporary state for the drug being added
  const [selectedDrug, setSelectedDrug] = useState(null);
  const [dosis, setDosis] = useState('');
  const [unitDosis, setUnitDosis] = useState('mg');
  const [sediaan, setSediaan] = useState('tablet');
  const [rute, setRute] = useState('oral');
  const [frekuensi, setFrekuensi] = useState('');
  const [aturanTambahan, setAturanTambahan] = useState('');
  const [qty, setQty] = useState('');

  const [allergyWarning, setAllergyWarning] = useState(null); // { tingkat, pesan }
  const [namaDikonfirmasi, setNamaDikonfirmasi] = useState(null); // klik "Tambah" pertama = peringatan, kedua = tetap tambah
  const [stokWarning, setStokWarning] = useState(null); // jumlah melebihi stok (F35): klik pertama = peringatan
  const [presetLuarStok, setPresetLuarStok] = useState(null);
  const [markingIdx, setMarkingIdx] = useState(null);
  const [statusError, setStatusError] = useState(null);

  const containerRef = useRef(null);
  const inputRef = useRef(null);

  useEffect(() => {
    // Load master obat on mount
    const fetchMasterObat = async () => {
      const res = await prescriptionService.getActiveObat();
      if (res.success && res.data) {
        setMasterObat(res.data);
        setLoadError(null);
      } else {
        setLoadError(res.error || 'Daftar obat gagal dimuat');
      }
    };
    fetchMasterObat();
  }, []);

  // Filter results when query changes
  useEffect(() => {
    // Obat yang sudah dipilih (dari daftar atau preset) tidak perlu membuka daftar/pesan "tidak ditemukan".
    if (selectedDrug && query === selectedDrug.nama_obat) {
      setIsOpen(false);
      return;
    }
    if (query.trim().length >= 2) {
      const q = query.trim().toLowerCase();
      setResults(masterObat.filter((obat) => obat.nama_obat.toLowerCase().includes(q)).slice(0, 10));
      setIsOpen(true);
    } else {
      setResults([]);
      setIsOpen(false);
    }
  }, [query, masterObat, selectedDrug]);

  // Click outside to close autocomplete
  useEffect(() => {
    const handleClickOutside = (e) => {
      if (containerRef.current && !containerRef.current.contains(e.target)) {
        setIsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const checkForAllergy = (drugName) => {
    setStokWarning(null);
    setAllergyWarning(cekAlergiObat(patientAllergies, drugName));
    setNamaDikonfirmasi(null);
  };

  // Obat dalam resep yang terkait alergi (termasuk resep yang ditulis sebelum alergi dicatat).
  const resepBerisiko = prescriptions
    .map((p) => ({ nama: p.nama_obat, cek: cekAlergiObat(patientAllergies, p.nama_obat) }))
    .filter((p) => p.cek);

  const handleSelectDrug = (obat) => {
    setPresetLuarStok(null);
    setSelectedDrug(obat);
    setQuery(obat.nama_obat);
    // Aturan pakai bawaan dari pengaturan obat (Inventori → Master Bahan), tetap bisa diubah dokter.
    const bawaan = aturanPakaiBawaan(obat);
    setDosis(bawaan.dosis);
    setUnitDosis(bawaan.unit_dosis);
    setSediaan(bawaan.sediaan);
    setRute(bawaan.rute);
    setFrekuensi(bawaan.frekuensi);
    setAturanTambahan(bawaan.aturan_tambahan);
    setQty(bawaan.qty);
    setIsOpen(false);
    checkForAllergy(obat.nama_obat);
  };

  const handleApplyPreset = (preset) => {
    if (clinicalLocked) return;
    const matched = cariObatUntukPreset(preset, masterObat);
    setPresetLuarStok(matched ? null : preset.nama_obat);
    const drugObj = matched || {
      id: null,
      nama_obat: preset.nama_obat,
      harga_satuan: 0,
    };
    setSelectedDrug(drugObj);
    setQuery(drugObj.nama_obat);
    // Pengaturan bawaan klinik untuk obat itu (bila diisi) lebih diutamakan daripada preset bawaan aplikasi.
    const klinik = matched || {};
    const pilih = (kolomKlinik, nilaiPreset) => {
      const v = klinik[kolomKlinik];
      return v === null || v === undefined || String(v).trim() === '' ? nilaiPreset : String(v).trim();
    };
    setDosis(pilih('dosis_default', preset.dosis));
    setUnitDosis(pilih('unit_dosis_default', preset.unit_dosis));
    setSediaan(pilih('sediaan_default', preset.sediaan));
    setRute(pilih('rute_default', preset.rute));
    setFrekuensi(pilih('frekuensi_default', preset.frekuensi));
    setAturanTambahan(pilih('aturan_tambahan_default', preset.aturan_tambahan));
    setQty(pilih('qty_default', preset.qty));
    setIsOpen(false);
    checkForAllergy(drugObj.nama_obat);
  };

  const clearSelection = () => {
    setSelectedDrug(null);
    setQuery('');
    setDosis('');
    setUnitDosis('mg');
    setSediaan('tablet');
    setRute('oral');
    setFrekuensi('');
    setAturanTambahan('');
    setQty('');
    setAllergyWarning(null);
    setNamaDikonfirmasi(null);
    setStokWarning(null);
    setPresetLuarStok(null);
  };

  const handleAdd = () => {
    if (clinicalLocked) return;
    const effectiveName = selectedDrug?.nama_obat || query.trim();
    if (!effectiveName || !qty) return;

    // Alergi diperiksa lagi di sini: nama obat bisa diketik bebas tanpa memilih dari daftar.
    const alergi = cekAlergiObat(patientAllergies, effectiveName);
    if (alergi && namaDikonfirmasi !== effectiveName) {
      setAllergyWarning(alergi);
      setNamaDikonfirmasi(effectiveName);
      return;
    }

    const jumlah = parseInt(qty, 10);
    if (!(jumlah > 0)) return;
    const pesanStok = cekStokObat(selectedDrug, jumlah, prescriptions);
    if (pesanStok && stokWarning !== pesanStok) {
      setStokWarning(pesanStok);
      return;
    }

    const newPrescription = {
      obat_id: selectedDrug?.id ?? null,
      nama_obat: effectiveName,
      dosis,
      unit_dosis: unitDosis,
      sediaan,
      rute,
      frekuensi,
      aturan_tambahan: aturanTambahan.trim(),
      qty: jumlah,
      harga_satuan: selectedDrug?.harga_satuan || 0,
      status: 'pending',
    };

    onChange([...prescriptions, newPrescription]);
    clearSelection();
  };

  const handleRemove = (index) => {
    if (clinicalLocked) return;
    const newArr = [...prescriptions];
    newArr.splice(index, 1);
    onChange(newArr);
  };

  const handleTandaiDiberikan = async (index) => {
    if (disabled) return;
    const target = prescriptions[index];
    if (!target || target.status === 'diberikan') return;

    setStatusError(null);
    setMarkingIdx(index);
    try {
      if (target.id) {
        const res = await prescriptionService.tandaiObatDiberikan(target.id);
        if (!res.success) {
          setStatusError(res.error || 'Gagal memperbarui status pemberian obat.');
          return;
        }
      }
      const updated = prescriptions.map((item, idx) =>
        idx === index ? { ...item, status: 'diberikan' } : item
      );
      onChange(updated);
    } finally {
      setMarkingIdx(null);
    }
  };

  return (
    <div className="bg-white dark:bg-gray-800/50 rounded-xl border border-gray-200 dark:border-gray-700 p-4 mt-4 space-y-4">
      <div className="flex items-center justify-between gap-2 mb-2">
        <div className="flex items-center gap-2">
          <Pill className="text-[var(--color-accent)]" size={18} />
          <h4 className="font-semibold text-sm text-gray-800 dark:text-gray-200">E-Prescription (Resep Obat)</h4>
        </div>
        {!isDokter && (
          <span className="inline-flex items-center gap-1 text-[11px] font-medium px-2 py-0.5 rounded-md bg-amber-50 dark:bg-amber-900/30 text-amber-700 dark:text-amber-300 border border-amber-200 dark:border-amber-800">
            <Lock size={12} />
            Input klinis khusus dokter
          </span>
        )}
      </div>

      {/* Input Section */}
      {!disabled && (
        <div className="space-y-3">
          {/* Preset Cepat Obat Gigi */}
          <div className="space-y-1.5">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-gray-500 dark:text-gray-400">
              <Sparkles size={13} className="text-[var(--color-accent)]" />
              Preset Cepat Obat Gigi
            </div>
            <div className="flex flex-wrap gap-1.5">
              {DENTAL_PRESCRIPTION_PRESETS.map((preset) => {
                const adaDiStok = !!cariObatUntukPreset(preset, masterObat);
                return (
                <button
                  key={preset.id}
                  type="button"
                  disabled={clinicalLocked}
                  onClick={() => handleApplyPreset(preset)}
                  title={adaDiStok ? 'Ada di stok klinik' : 'Tidak ada di stok klinik: dicatat sebagai resep luar tanpa harga'}
                  data-luar-stok={adaDiStok ? undefined : 'true'}
                  className="px-2.5 py-1 text-xs font-medium rounded-lg border border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-800 hover:border-[var(--color-accent)] hover:text-[var(--color-accent)] text-gray-700 dark:text-gray-200 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {preset.label}
                  {!adaDiStok && <span className="ml-1 text-[10px] text-gray-400">(luar stok)</span>}
                </button>
                );
              })}
            </div>
          </div>

          {/* Row 1: Obat, Sediaan, Rute */}
          <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-start">
            <div className="relative md:col-span-6" ref={containerRef}>
              <label htmlFor="rx-obat-search" className="block text-xs font-semibold text-gray-500 dark:text-gray-400 mb-1.5">
                Pilih Obat
              </label>
              <div className="relative">
                <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 pointer-events-none" />
                <input
                  id="rx-obat-search"
                  ref={inputRef}
                  type="text"
                  value={query}
                  disabled={clinicalLocked}
                  onChange={(e) => {
                    setQuery(e.target.value);
                    setPresetLuarStok(null);
                    setAllergyWarning(null);
                    setNamaDikonfirmasi(null);
                    setStokWarning(null);
                    if (selectedDrug && e.target.value !== selectedDrug.nama_obat) {
                      setSelectedDrug(null);
                    }
                  }}
                  onFocus={() => query.trim().length >= 2 && setIsOpen(true)}
                  placeholder="Cari nama obat..."
                  className="glass-input w-full pl-8 pr-8 py-2 rounded-lg text-sm disabled:opacity-60"
                  autoComplete="off"
                />
                {query && !clinicalLocked && (
                  <button
                    type="button"
                    onClick={clearSelection}
                    className="absolute right-2 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600 p-1"
                  >
                    <X size={12} />
                  </button>
                )}
              </div>

              {isOpen && results.length > 0 && (
                <div className="absolute z-50 w-full mt-1 bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-700 rounded-xl shadow-xl max-h-56 overflow-y-auto">
                  <ul className="py-1">
                    {results.map((obat) => (
                      <li
                        key={obat.id}
                        onMouseDown={(e) => { e.preventDefault(); handleSelectDrug(obat); }}
                        className="px-3 py-2.5 cursor-pointer hover:bg-gray-50 dark:hover:bg-gray-800 transition-colors"
                      >
                        <p className="text-sm font-medium text-gray-900 dark:text-gray-100">{obat.nama_obat}</p>
                        <p className="text-xs text-gray-500">
                          {[obat.satuan, teksStokObat(obat), ringkasanAturanPakai(obat)].filter(Boolean).join(' • ')}
                        </p>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {isOpen && results.length === 0 && (
                <div className="absolute z-50 w-full mt-1 bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-700 rounded-xl shadow-xl px-3 py-2.5 text-xs text-gray-600 dark:text-gray-300">
                  {loadError
                    ? `Daftar obat gagal dimuat: ${loadError}. Muat ulang halaman.`
                    : `Obat "${query.trim()}" tidak ditemukan. Hanya bahan berkategori "Obat" dan berstatus aktif di Inventori → Master Bahan yang muncul di sini (${masterObat.length} obat tersedia).`}
                </div>
              )}
            </div>

            <div className="md:col-span-3">
              <label htmlFor="rx-sediaan" className="block text-xs font-semibold text-gray-500 dark:text-gray-400 mb-1.5">
                Sediaan
              </label>
              <select
                id="rx-sediaan"
                value={sediaan}
                onChange={(e) => setSediaan(e.target.value)}
                disabled={clinicalLocked}
                className="glass-input w-full px-3 py-2 rounded-lg text-sm disabled:opacity-60"
              >
                {SEDIAAN_OPTIONS.map((opt) => (
                  <option key={opt} value={opt}>
                    {opt}
                  </option>
                ))}
              </select>
            </div>

            <div className="md:col-span-3">
              <label htmlFor="rx-rute" className="block text-xs font-semibold text-gray-500 dark:text-gray-400 mb-1.5">
                Rute
              </label>
              <select
                id="rx-rute"
                value={rute}
                onChange={(e) => setRute(e.target.value)}
                disabled={clinicalLocked}
                className="glass-input w-full px-3 py-2 rounded-lg text-sm disabled:opacity-60"
              >
                {RUTE_OPTIONS.map((opt) => (
                  <option key={opt} value={opt}>
                    {opt}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Row 2: Dosis, Unit Dosis, Frekuensi, Aturan Tambahan, Jumlah, Tambah */}
          <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
            <div className="md:col-span-2">
              <label htmlFor="rx-dosis" className="block text-xs font-semibold text-gray-500 dark:text-gray-400 mb-1.5">
                Dosis
              </label>
              <input
                id="rx-dosis"
                type="text"
                value={dosis}
                onChange={(e) => setDosis(e.target.value)}
                disabled={clinicalLocked}
                placeholder="cth: 500"
                className="glass-input w-full px-3 py-2 rounded-lg text-sm disabled:opacity-60"
              />
            </div>

            <div className="md:col-span-2">
              <label htmlFor="rx-unit-dosis" className="block text-xs font-semibold text-gray-500 dark:text-gray-400 mb-1.5">
                Unit Dosis
              </label>
              <select
                id="rx-unit-dosis"
                value={unitDosis}
                onChange={(e) => setUnitDosis(e.target.value)}
                disabled={clinicalLocked}
                className="glass-input w-full px-3 py-2 rounded-lg text-sm disabled:opacity-60"
              >
                {UNIT_DOSIS_OPTIONS.map((opt) => (
                  <option key={opt} value={opt}>
                    {opt}
                  </option>
                ))}
              </select>
            </div>

            <div className="md:col-span-2">
              <label htmlFor="rx-frekuensi" className="block text-xs font-semibold text-gray-500 dark:text-gray-400 mb-1.5">
                Frekuensi
              </label>
              <input
                id="rx-frekuensi"
                type="text"
                value={frekuensi}
                onChange={(e) => setFrekuensi(e.target.value)}
                disabled={clinicalLocked}
                placeholder="cth: 3×1"
                className="glass-input w-full px-3 py-2 rounded-lg text-sm disabled:opacity-60"
              />
            </div>

            <div className="md:col-span-3">
              <label htmlFor="rx-aturan-tambahan" className="block text-xs font-semibold text-gray-500 dark:text-gray-400 mb-1.5">
                Aturan Tambahan
              </label>
              <input
                id="rx-aturan-tambahan"
                type="text"
                value={aturanTambahan}
                onChange={(e) => setAturanTambahan(e.target.value)}
                disabled={clinicalLocked}
                placeholder="cth: sesudah makan"
                className="glass-input w-full px-3 py-2 rounded-lg text-sm disabled:opacity-60"
              />
            </div>

            <div className="md:col-span-1">
              <label htmlFor="rx-qty" className="block text-xs font-semibold text-gray-500 dark:text-gray-400 mb-1.5">
                Jumlah
              </label>
              <input
                id="rx-qty"
                type="number"
                value={qty}
                onChange={(e) => setQty(e.target.value)}
                disabled={clinicalLocked}
                placeholder="Qty"
                min="1"
                className="glass-input w-full px-3 py-2 rounded-lg text-sm disabled:opacity-60"
              />
            </div>

            <div className="md:col-span-2">
              <button
                type="button"
                onClick={handleAdd}
                disabled={clinicalLocked || (!selectedDrug && !query.trim()) || !qty}
                className="w-full h-[2.714rem] px-4 bg-[var(--color-accent)] hover:bg-[var(--color-accent-hover)] text-white font-semibold rounded-lg transition-colors flex items-center justify-center gap-2 whitespace-nowrap disabled:opacity-50 disabled:cursor-not-allowed"
              >
                <Plus size={16} className="shrink-0" /> {namaDikonfirmasi || stokWarning ? 'Tetap Tambah' : 'Tambah'}
              </button>
            </div>
          </div>

          {presetLuarStok && (
            <div role="note" className="flex items-center gap-2 p-3 bg-sky-50 dark:bg-sky-500/10 border border-sky-200 dark:border-sky-500/20 text-sky-700 dark:text-sky-300 rounded-lg text-xs font-medium">
              <Info size={16} className="shrink-0" />
              <p>{`"${presetLuarStok}" tidak ada di stok klinik (Inventori → Master Bahan). Obat ini dicatat sebagai resep luar tanpa harga dan tidak ditagihkan di kasir.`}</p>
            </div>
          )}

          {stokWarning && (
            <div role="alert" className="flex items-center gap-2 p-3 border rounded-lg text-xs font-medium bg-amber-50 dark:bg-amber-500/10 border-amber-200 dark:border-amber-500/20 text-amber-700 dark:text-amber-400">
              <AlertTriangle size={16} className="shrink-0" />
              <p>{stokWarning} Ubah jumlahnya, atau klik &quot;Tetap Tambah&quot; bila stok akan ditambah.</p>
            </div>
          )}

          {allergyWarning && (
            <div
              role="alert"
              className={`flex items-center gap-2 p-3 border rounded-lg text-xs font-medium ${
                allergyWarning.tingkat === 'tinggi'
                  ? 'bg-rose-50 dark:bg-rose-500/10 border-rose-200 dark:border-rose-500/20 text-rose-700 dark:text-rose-300'
                  : 'bg-amber-50 dark:bg-amber-500/10 border-amber-200 dark:border-amber-500/20 text-amber-700 dark:text-amber-400'
              }`}
            >
              <AlertTriangle size={16} className="shrink-0" />
              <p>
                {allergyWarning.pesan}
                {namaDikonfirmasi && ' Klik "Tetap Tambah" bila Anda yakin obat ini aman untuk pasien.'}
              </p>
            </div>
          )}
        </div>
      )}

      {resepBerisiko.length > 0 && (
        <div role="alert" className="flex items-start gap-2 p-3 bg-rose-50 dark:bg-rose-500/10 border border-rose-200 dark:border-rose-500/20 text-rose-700 dark:text-rose-300 rounded-lg text-xs font-medium">
          <AlertTriangle size={16} className="shrink-0" />
          <p>Resep ini berisi obat yang terkait alergi pasien: {[...new Set(resepBerisiko.map((p) => p.nama))].join(', ')}.</p>
        </div>
      )}

      {statusError && (
        <div role="alert" className="text-xs text-rose-600 dark:text-rose-400 font-medium">
          {terjemahkanGalat(statusError)}
        </div>
      )}

      {/* Added Prescriptions List */}
      {prescriptions.length > 0 && (
        <div className="mt-4 border border-gray-100 dark:border-gray-800 rounded-lg overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-gray-50 dark:bg-gray-800/50 text-gray-500 dark:text-gray-400">
              <tr>
                <th className="px-3 py-2 font-medium">Nama Obat</th>
                <th className="px-3 py-2 font-medium">Dosis</th>
                <th className="px-3 py-2 font-medium">Aturan Pakai</th>
                <th className="px-3 py-2 font-medium">Jumlah</th>
                <th className="px-3 py-2 font-medium">Status</th>
                {!clinicalLocked && <th className="px-3 py-2 w-10"></th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100 dark:divide-gray-800 text-gray-800 dark:text-gray-200">
              {prescriptions.map((p, idx) => {
                const isDiberikan = p.status === 'diberikan';
                const dosisDisplay = [p.dosis, p.unit_dosis].filter(Boolean).join(' ') || '-';
                const aturanDisplay = [p.frekuensi, p.aturan_tambahan].filter(Boolean).join(' · ') || '-';
                return (
                  <tr key={p.id || idx} className="hover:bg-gray-50 dark:hover:bg-gray-800/20">
                    <td className="px-3 py-2.5">
                      <div className="font-medium">{p.nama_obat}</div>
                      {(p.sediaan || p.rute) && (
                        <div className="text-xs text-gray-500 dark:text-gray-400">
                          {[p.sediaan, p.rute].filter(Boolean).join(' · ')}
                        </div>
                      )}
                    </td>
                    <td className="px-3 py-2.5">{dosisDisplay}</td>
                    <td className="px-3 py-2.5">{aturanDisplay}</td>
                    <td className="px-3 py-2.5">{p.qty}</td>
                    <td className="px-3 py-2.5">
                      <div className="flex flex-wrap items-center gap-1.5">
                        {isDiberikan ? (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 text-xs font-semibold rounded-md bg-emerald-50 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800">
                            <CheckCircle2 size={12} />
                            Diberikan
                          </span>
                        ) : (
                          <>
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 text-xs font-semibold rounded-md bg-amber-50 text-amber-700 dark:bg-amber-900/40 dark:text-amber-300 border border-amber-200 dark:border-amber-800">
                              <Clock size={12} />
                              Menunggu
                            </span>
                            {!disabled && (
                              <button
                                type="button"
                                onClick={() => handleTandaiDiberikan(idx)}
                                disabled={markingIdx === idx}
                                className="px-2 py-0.5 text-xs font-medium rounded-md border border-emerald-300 dark:border-emerald-700 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-50 dark:hover:bg-emerald-900/30 transition-colors disabled:opacity-50"
                              >
                                {markingIdx === idx ? 'Menyimpan…' : 'Tandai sudah diberikan'}
                              </button>
                            )}
                          </>
                        )}
                      </div>
                    </td>
                    {!clinicalLocked && (
                      <td className="px-3 py-2.5 text-center">
                        <button
                          type="button"
                          onClick={() => handleRemove(idx)}
                          aria-label={`Hapus ${p.nama_obat}`}
                          className="text-gray-400 hover:text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-500/10 p-1.5 rounded-lg transition-colors"
                        >
                          <Trash2 size={16} />
                        </button>
                      </td>
                    )}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
};

export default PrescriptionEntry;
