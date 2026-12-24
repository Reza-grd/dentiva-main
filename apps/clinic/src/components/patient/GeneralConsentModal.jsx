import React, { useState, useEffect, useRef } from 'react';
import { FileSignature, Plus, Trash2, Printer, Save, X, AlertCircle } from 'lucide-react';
import SignaturePad from '../common/SignaturePad';
import { simpanGeneralConsent } from '../../services/generalConsentService';
import {
  GENERAL_CONSENT_ITEMS,
  HUBUNGAN_LABELS,
  generateGeneralConsentPdf,
} from '../../utils/generalConsentPdfGenerator';
import { useAuth } from '../../contexts/AuthContext';
import { useClinicSettingsOptional } from '../../contexts/ClinicSettingsContext';

const HUBUNGAN_OPTIONS = Object.entries(HUBUNGAN_LABELS).map(([value, label]) => ({
  value,
  label,
}));

function buildInitialAnswers(existing) {
  const out = {};
  for (const item of GENERAL_CONSENT_ITEMS) {
    out[item.key] = typeof existing?.[item.key] === 'boolean' ? existing[item.key] : null;
  }
  return out;
}

/**
 * Modal Persetujuan Umum (General Consent) Klinik Gigi sesuai KMK 1423/2022 Rawat Jalan.
 * Dapat ditampilkan otomatis setelah pendaftaran pasien baru (dengan tombol "Nanti")
 * maupun dibuka kapan saja dari halaman Detail Pasien.
 */
export default function GeneralConsentModal({
  isOpen = true,
  patient,
  existingConsent = null,
  onSaved,
  onSkip,
  onClose,
  showSkipButton = true,
  defaultPetugasNama = '',
}) {
  const { userProfile } = useAuth();
  const clinicCtx = useClinicSettingsOptional();
  const clinicInfo = clinicCtx?.settings || {};

  const [answers, setAnswers] = useState(() => buildInitialAnswers(existingConsent));
  const [penanggungJawabNama, setPenanggungJawabNama] = useState(
    () => existingConsent?.penanggung_jawab_nama || patient?.nama_lengkap || ''
  );
  const [penanggungJawabHubungan, setPenanggungJawabHubungan] = useState(
    () => existingConsent?.penanggung_jawab_hubungan || 'diri_sendiri'
  );
  const [petugasNama, setPetugasNama] = useState(
    () => existingConsent?.petugas_nama || defaultPetugasNama || userProfile?.full_name || ''
  );
  const [keluargaList, setKeluargaList] = useState(() =>
    Array.isArray(existingConsent?.keluarga_boleh_diberi_info)
      ? existingConsent.keluarga_boleh_diberi_info.map((k) => ({
          nama: k?.nama || '',
          hubungan: k?.hubungan || '',
        }))
      : []
  );
  const [ttdPenanggungJawab, setTtdPenanggungJawab] = useState('');
  const [ttdPetugas, setTtdPetugas] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [saving, setSaving] = useState(false);

  const pjSigRef = useRef(null);
  const petugasSigRef = useRef(null);

  useEffect(() => {
    if (!isOpen) return;
    setAnswers(buildInitialAnswers(existingConsent));
    setPenanggungJawabNama(existingConsent?.penanggung_jawab_nama || patient?.nama_lengkap || '');
    setPenanggungJawabHubungan(existingConsent?.penanggung_jawab_hubungan || 'diri_sendiri');
    setPetugasNama(existingConsent?.petugas_nama || defaultPetugasNama || userProfile?.full_name || '');
    setKeluargaList(
      Array.isArray(existingConsent?.keluarga_boleh_diberi_info)
        ? existingConsent.keluarga_boleh_diberi_info.map((k) => ({
            nama: k?.nama || '',
            hubungan: k?.hubungan || '',
          }))
        : []
    );
    setTtdPenanggungJawab('');
    setTtdPetugas('');
    setErrorMsg('');
  }, [isOpen, patient?.id, patient?.nama_lengkap, existingConsent, defaultPetugasNama, userProfile?.full_name]);

  if (!isOpen) return null;

  const handleDismiss = () => {
    if (saving) return;
    if (onSkip) onSkip();
    else if (onClose) onClose();
  };

  const handleAnswer = (key, value) => {
    setAnswers((prev) => ({ ...prev, [key]: value }));
    if (errorMsg) setErrorMsg('');
  };

  const handleAddKeluarga = () => {
    setKeluargaList((prev) => [...prev, { nama: '', hubungan: '' }]);
  };

  const handleChangeKeluarga = (idx, field, value) => {
    setKeluargaList((prev) =>
      prev.map((row, i) => (i === idx ? { ...row, [field]: value } : row))
    );
  };

  const handleRemoveKeluarga = (idx) => {
    setKeluargaList((prev) => prev.filter((_, i) => i !== idx));
  };

  const validateForm = () => {
    const belumDijawab = GENERAL_CONSENT_ITEMS.filter((item) => typeof answers[item.key] !== 'boolean');
    if (belumDijawab.length > 0) {
      return `Seluruh 7 butir persetujuan umum wajib dijawab Ya atau Tidak (${belumDijawab.length} butir belum dipilih).`;
    }
    if (!penanggungJawabNama.trim()) {
      return 'Nama penanggung jawab wajib diisi.';
    }
    if (!petugasNama.trim()) {
      return 'Nama petugas penerima wajib diisi.';
    }
    const sigPj = ttdPenanggungJawab || pjSigRef.current?.toDataURL?.() || '';
    if (!sigPj) {
      return 'Tanda tangan pasien / penanggung jawab wajib diisi.';
    }
    const sigPetugas = ttdPetugas || petugasSigRef.current?.toDataURL?.() || '';
    if (!sigPetugas) {
      return 'Tanda tangan petugas klinik wajib diisi.';
    }
    return '';
  };

  const handleSubmit = async (andPrint = false) => {
    const validationError = validateForm();
    if (validationError) {
      setErrorMsg(validationError);
      return;
    }

    setErrorMsg('');
    setSaving(true);
    try {
      const keluargaBersih = keluargaList
        .map((row) => ({
          nama: (row.nama || '').trim(),
          hubungan: (row.hubungan || '').trim(),
        }))
        .filter((row) => row.nama.length > 0);

      const sigPj = ttdPenanggungJawab || pjSigRef.current?.toDataURL?.() || '';
      const sigPetugas = ttdPetugas || petugasSigRef.current?.toDataURL?.() || '';

      const payload = {
        patient_id: patient?.id,
        ketentuan_pembayaran: answers.ketentuan_pembayaran,
        hak_kewajiban: answers.hak_kewajiban,
        tata_tertib: answers.tata_tertib,
        kebutuhan_penerjemah: answers.kebutuhan_penerjemah,
        kebutuhan_rohaniawan: answers.kebutuhan_rohaniawan,
        pelepasan_info_penjamin: answers.pelepasan_info_penjamin,
        pelepasan_info_fasyankes_rujukan: answers.pelepasan_info_fasyankes_rujukan,
        keluarga_boleh_diberi_info: keluargaBersih,
        penanggung_jawab_nama: penanggungJawabNama.trim(),
        penanggung_jawab_hubungan: penanggungJawabHubungan,
        ttd_penanggung_jawab: sigPj,
        petugas_nama: petugasNama.trim(),
        ttd_petugas: sigPetugas,
      };

      const res = await simpanGeneralConsent(payload);
      if (!res.success) {
        setErrorMsg(res.error || 'Gagal menyimpan General Consent.');
        return;
      }

      const savedRecord = res.data || { ...payload, signed_at: new Date().toISOString() };
      if (andPrint) {
        generateGeneralConsentPdf(savedRecord, patient, clinicInfo);
      }
      if (onSaved) onSaved(savedRecord);
    } catch (err) {
      setErrorMsg(err?.message || 'Terjadi kesalahan saat menyimpan General Consent.');
    } finally {
      setSaving(false);
    }
  };

  const answeredCount = GENERAL_CONSENT_ITEMS.filter((i) => typeof answers[i.key] === 'boolean').length;

  return (
    <div
      className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-center justify-center p-3 sm:p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="general-consent-title"
    >
      <div className="bg-white dark:bg-[#14171F] border border-gray-200 dark:border-gray-800 rounded-2xl shadow-2xl w-full max-w-3xl max-h-[92vh] flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-6 py-4 border-b border-gray-100 dark:border-gray-800 flex items-center justify-between gap-3 bg-gray-50/70 dark:bg-gray-900/50">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-[var(--color-accent)]/10 text-[var(--color-accent)] flex items-center justify-center shrink-0">
              <FileSignature size={20} />
            </div>
            <div>
              <h2 id="general-consent-title" className="text-lg font-semibold text-gray-900 dark:text-white">
                Persetujuan Umum (General Consent)
              </h2>
              <p className="text-xs text-gray-500 dark:text-gray-400">
                {patient?.nama_lengkap || 'Pasien'} {patient?.no_rm ? `· ${patient.no_rm}` : ''} · KMK 1423/2022 Rawat Jalan
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleDismiss}
            disabled={saving}
            aria-label="Tutup modal General Consent"
            className="p-1.5 rounded-lg text-gray-400 hover:text-gray-600 dark:hover:text-gray-200 hover:bg-gray-100 dark:hover:bg-gray-800 transition-colors"
          >
            <X size={20} />
          </button>
        </div>

        {/* Body */}
        <div className="p-6 overflow-y-auto space-y-6 text-left">
          {/* Naskah Ringkas General Consent */}
          <div className="p-4 rounded-xl bg-blue-50/60 dark:bg-blue-500/10 border border-blue-100 dark:border-blue-900/40 text-xs sm:text-sm text-gray-700 dark:text-gray-200 leading-relaxed space-y-2">
            <p className="font-semibold text-gray-900 dark:text-white">
              Pernyataan Persetujuan Umum Pelayanan Rawat Jalan Klinik Gigi
            </p>
            <p>
              Dengan mengisi formulir ini, pasien atau penanggung jawab menyatakan telah memperoleh penjelasan umum
              mengenai hak dan kewajiban pasien, tata tertib klinik, ketentuan biaya pelayanan, kerahasiaan rekam medis
              elektronik, serta ketentuan pelepasan informasi medis kepada pihak penjamin, fasilitas rujukan, maupun
              keluarga yang ditunjuk.
            </p>
          </div>

          {errorMsg && (
            <div
              role="alert"
              className="p-3.5 rounded-xl bg-rose-50 dark:bg-rose-500/10 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 text-sm flex items-start gap-2.5"
            >
              <AlertCircle size={18} className="shrink-0 mt-0.5" />
              <span>{errorMsg}</span>
            </div>
          )}

          {/* 7 Butir Ya / Tidak */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-gray-900 dark:text-white">
                Butir Persetujuan Umum <span className="text-rose-500">*</span>
              </h3>
              <span className="text-xs font-medium text-gray-500 dark:text-gray-400">
                Terisi {answeredCount} / {GENERAL_CONSENT_ITEMS.length}
              </span>
            </div>

            <div className="divide-y divide-gray-100 dark:divide-gray-800 border border-gray-200 dark:border-gray-800 rounded-xl overflow-hidden">
              {GENERAL_CONSENT_ITEMS.map((item, idx) => {
                const val = answers[item.key];
                return (
                  <div
                    key={item.key}
                    className="p-3.5 bg-white dark:bg-gray-900/30 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <div className="flex-1">
                      <p className="text-sm font-semibold text-gray-900 dark:text-white">
                        {idx + 1}. {item.label}
                      </p>
                      <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">{item.deskripsi}</p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0" role="radiogroup" aria-label={item.label}>
                      <button
                        type="button"
                        role="radio"
                        aria-checked={val === true}
                        data-testid={`gc-${item.key}-ya`}
                        onClick={() => handleAnswer(item.key, true)}
                        disabled={saving}
                        className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold border transition-colors ${
                          val === true
                            ? 'bg-emerald-600 text-white border-emerald-600 shadow-sm'
                            : 'bg-white dark:bg-gray-800 text-gray-700 dark:text-gray-300 border-gray-200 dark:border-gray-700 hover:bg-gray-50 dark:hover:bg-gray-700'
                        }`}
                      >
                        Ya
                      </button>
                      <button
                        type="button"
                        role="radio"
                        aria-checked={val === false}
                        data-testid={`gc-${item.key}-tidak`}
                        onClick={() => handleAnswer(item.key, false)}
                        disabled={saving}
                        className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold border transition-colors ${
                          val === false
                            ? 'bg-rose-600 text-white border-rose-600 shadow-sm'
                            : 'bg-white dark:bg-gray-800 text-gray-700 dark:text-gray-300 border-gray-200 dark:border-gray-700 hover:bg-gray-50 dark:hover:bg-gray-700'
                        }`}
                      >
                        Tidak
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Penanggung Jawab & Petugas */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label
                htmlFor="gc-penanggung-jawab-nama"
                className="block text-xs font-semibold text-gray-700 dark:text-gray-300 mb-1.5"
              >
                Nama Penanggung Jawab <span className="text-rose-500">*</span>
              </label>
              <input
                id="gc-penanggung-jawab-nama"
                type="text"
                value={penanggungJawabNama}
                onChange={(e) => setPenanggungJawabNama(e.target.value)}
                disabled={saving}
                placeholder="Nama pasien atau wali"
                className="glass-input w-full px-3.5 py-2 rounded-xl text-sm"
              />
            </div>
            <div>
              <label
                htmlFor="gc-penanggung-jawab-hubungan"
                className="block text-xs font-semibold text-gray-700 dark:text-gray-300 mb-1.5"
              >
                Hubungan dengan Pasien <span className="text-rose-500">*</span>
              </label>
              <select
                id="gc-penanggung-jawab-hubungan"
                value={penanggungJawabHubungan}
                onChange={(e) => setPenanggungJawabHubungan(e.target.value)}
                disabled={saving}
                className="glass-input w-full px-3.5 py-2 rounded-xl text-sm appearance-none"
              >
                {HUBUNGAN_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label
                htmlFor="gc-petugas-nama"
                className="block text-xs font-semibold text-gray-700 dark:text-gray-300 mb-1.5"
              >
                Nama Petugas Klinik <span className="text-rose-500">*</span>
              </label>
              <input
                id="gc-petugas-nama"
                type="text"
                value={petugasNama}
                onChange={(e) => setPetugasNama(e.target.value)}
                disabled={saving}
                placeholder="Nama staf penerima"
                className="glass-input w-full px-3.5 py-2 rounded-xl text-sm"
              />
            </div>
          </div>

          {/* Daftar Keluarga yang Boleh Diberi Informasi Medis */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-semibold text-gray-900 dark:text-white">
                  Keluarga yang Boleh Diberi Informasi Medis (Opsional)
                </h3>
                <p className="text-xs text-gray-500 dark:text-gray-400">
                  Tambahkan nama pihak keluarga yang diizinkan menerima informasi kondisi kesehatan pasien.
                </p>
              </div>
              <button
                type="button"
                onClick={handleAddKeluarga}
                disabled={saving}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-[var(--color-accent)]/10 text-[var(--color-accent)] hover:bg-[var(--color-accent)]/20 transition-colors shrink-0"
              >
                <Plus size={14} /> Tambah Keluarga
              </button>
            </div>

            {keluargaList.length > 0 && (
              <div className="space-y-2">
                {keluargaList.map((row, idx) => (
                  <div key={idx} className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center">
                    <input
                      type="text"
                      value={row.nama}
                      onChange={(e) => handleChangeKeluarga(idx, 'nama', e.target.value)}
                      disabled={saving}
                      placeholder="Nama anggota keluarga"
                      aria-label={`Nama keluarga ${idx + 1}`}
                      className="sm:col-span-6 glass-input px-3 py-2 rounded-xl text-sm"
                    />
                    <input
                      type="text"
                      value={row.hubungan}
                      onChange={(e) => handleChangeKeluarga(idx, 'hubungan', e.target.value)}
                      disabled={saving}
                      placeholder="Hubungan (mis. Istri, Ibu)"
                      aria-label={`Hubungan keluarga ${idx + 1}`}
                      className="sm:col-span-5 glass-input px-3 py-2 rounded-xl text-sm"
                    />
                    <button
                      type="button"
                      onClick={() => handleRemoveKeluarga(idx)}
                      disabled={saving}
                      aria-label={`Hapus keluarga ${idx + 1}`}
                      className="sm:col-span-1 p-2 rounded-lg text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-500/10 flex items-center justify-center transition-colors"
                    >
                      <Trash2 size={16} />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Tanda Tangan Digital */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5 pt-2 border-t border-gray-100 dark:border-gray-800">
            <SignaturePad
              ref={pjSigRef}
              label="Tanda Tangan Pasien / Penanggung Jawab"
              signerName={penanggungJawabNama}
              treatmentTitle="Persetujuan Umum (General Consent)"
              required
              disabled={saving}
              onChange={({ dataUrl }) => {
                setTtdPenanggungJawab(dataUrl);
                if (errorMsg) setErrorMsg('');
              }}
            />
            <SignaturePad
              ref={petugasSigRef}
              label="Tanda Tangan Petugas"
              allowFullscreen={false}
              signerName={petugasNama}
              treatmentTitle="Persetujuan Umum (General Consent)"
              required
              disabled={saving}
              onChange={({ dataUrl }) => {
                setTtdPetugas(dataUrl);
                if (errorMsg) setErrorMsg('');
              }}
            />
          </div>
        </div>

        {/* Footer Actions */}
        <div className="px-6 py-4 border-t border-gray-100 dark:border-gray-800 bg-gray-50/70 dark:bg-gray-900/50 flex flex-wrap items-center justify-between gap-3">
          {showSkipButton ? (
            <button
              type="button"
              onClick={handleDismiss}
              disabled={saving}
              className="px-4 py-2.5 rounded-xl text-sm font-semibold text-gray-600 dark:text-gray-300 hover:bg-gray-200/70 dark:hover:bg-gray-800 transition-colors"
            >
              Nanti
            </button>
          ) : (
            <button
              type="button"
              onClick={handleDismiss}
              disabled={saving}
              className="px-4 py-2.5 rounded-xl text-sm font-semibold text-gray-600 dark:text-gray-300 hover:bg-gray-200/70 dark:hover:bg-gray-800 transition-colors"
            >
              Batal
            </button>
          )}

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => handleSubmit(false)}
              disabled={saving}
              className="px-4 py-2.5 rounded-xl text-sm font-semibold bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 text-gray-800 dark:text-gray-100 hover:bg-gray-50 dark:hover:bg-gray-700 transition-colors flex items-center gap-2 disabled:opacity-50"
            >
              {saving ? (
                <div className="w-4 h-4 border-2 border-gray-500 border-t-transparent rounded-full animate-spin" />
              ) : (
                <Save size={16} />
              )}
              Simpan
            </button>
            <button
              type="button"
              onClick={() => handleSubmit(true)}
              disabled={saving}
              className="px-5 py-2.5 rounded-xl text-sm font-semibold bg-[var(--color-accent)] hover:bg-[var(--color-accent-secondary)] text-white shadow-sm transition-colors flex items-center gap-2 disabled:opacity-50"
            >
              {saving ? (
                <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
              ) : (
                <Printer size={16} />
              )}
              Simpan &amp; Cetak
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
