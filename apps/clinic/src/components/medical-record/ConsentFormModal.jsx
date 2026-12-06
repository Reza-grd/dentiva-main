import React, { useState, useEffect } from 'react';
import { X, PenTool, Save, ShieldCheck, Plus, Trash2, CheckCircle2, Camera, UserCheck, AlertTriangle } from 'lucide-react';
import { consentService } from '../../services/consentService';
import { useToast } from '../common/ToastNotification';
import SignaturePad from '../common/SignaturePad';

const DEFAULT_STATEMENTS = [
  'Saya telah menerima penjelasan lengkap mengenai tujuan, prosedur, manfaat, risiko, komplikasi, serta alternatif tindakan medis tersebut.',
  'Saya telah diberi kesempatan untuk bertanya dan seluruh pertanyaan saya telah dijawab dengan jelas oleh dokter.',
  'Saya menyetujui dilakukannya tindakan medis tersebut secara sadar dan tanpa paksaan dari pihak mana pun.',
];

const REJECTION_STATEMENTS = [
  'Saya telah menerima penjelasan lengkap mengenai tujuan, prosedur, manfaat, risiko, komplikasi, alternatif, serta konsekuensi dari penolakan tindakan kedokteran tersebut.',
  'Saya telah diberi kesempatan untuk bertanya dan seluruh pertanyaan saya telah dijawab dengan jelas oleh dokter.',
  'Saya menolak dilakukannya tindakan kedokteran tersebut secara sadar dan menanggung segala konsekuensi yang telah dijelaskan.',
];

const SIGNER_ROLES = [
  { id: 'pasien', label: 'Pasien sendiri' },
  { id: 'wali', label: 'Wali sah' },
  { id: 'keluarga', label: 'Keluarga' },
];

const toLineList = (val) => (Array.isArray(val) ? val.map((v) => String(v || '')).filter(Boolean) : []);

const toLocalDateTimeInput = (date = new Date()) => {
  const pad = (n) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
};

const MAX_FUTURE_MS = 5 * 60 * 1000;

/**
 * ConsentFormModal v3 — Persetujuan & Penolakan Tindakan Kedokteran digital.
 * Memakai RPC simpan_consent_v2; hash SHA-256, signed_at, dan doctor_name ditentukan server.
 */
const ConsentFormModal = ({ patient, visit, userProfile, onClose, onSaveSuccess }) => {
  const toast = useToast();

  const [templates, setTemplates] = useState([]);
  const [loadingTemplates, setLoadingTemplates] = useState(true);
  const [selectedTemplateId, setSelectedTemplateId] = useState('');

  const [keputusan, setKeputusan] = useState('setuju');
  const [konsekuensi, setKonsekuensi] = useState('');
  const [petugasPendamping, setPetugasPendamping] = useState('');
  const [dijelaskanPada, setDijelaskanPada] = useState(() => toLocalDateTimeInput());
  const [validationError, setValidationError] = useState('');

  const [title, setTitle] = useState('Persetujuan Tindakan Medis');
  const [treatmentType, setTreatmentType] = useState('');
  const [gigi, setGigi] = useState('');
  const [isi, setIsi] = useState('');
  const [risikoText, setRisikoText] = useState('');
  const [alternatifText, setAlternatifText] = useState('');

  const [agreedMain, setAgreedMain] = useState(false);
  const [photoConsent, setPhotoConsent] = useState(false);

  const [signerRole, setSignerRole] = useState('pasien');
  const [signerName, setSignerName] = useState('');
  const [signerRelation, setSignerRelation] = useState('');

  const [patientSig, setPatientSig] = useState('');
  const [doctorSig, setDoctorSig] = useState('');

  const [includeWitness, setIncludeWitness] = useState(false);
  const [witnessName, setWitnessName] = useState('');
  const [witnessSig, setWitnessSig] = useState('');

  const [includeWitness2, setIncludeWitness2] = useState(false);
  const [witness2Name, setWitness2Name] = useState('');
  const [witness2Sig, setWitness2Sig] = useState('');

  const [saving, setSaving] = useState(false);
  const [savedResult, setSavedResult] = useState(null);

  const isTolak = keputusan === 'tolak';

  useEffect(() => {
    let active = true;
    consentService.getTemplates().then((res) => {
      if (!active) return;
      if (res.success) setTemplates(res.data || []);
      setLoadingTemplates(false);
    });
    return () => { active = false; };
  }, []);

  const handleKeputusanChange = (next) => {
    setKeputusan(next);
    setValidationError('');
    if (next === 'tolak') {
      if (title === 'Persetujuan Tindakan Medis' || title.startsWith('Persetujuan ')) {
        setTitle(
          treatmentType.trim()
            ? `Penolakan ${treatmentType.trim()}`
            : 'Penolakan Tindakan Kedokteran'
        );
      }
    } else if (title === 'Penolakan Tindakan Kedokteran' || title.startsWith('Penolakan ')) {
      setTitle(
        treatmentType.trim()
          ? `Persetujuan ${treatmentType.trim()}`
          : 'Persetujuan Tindakan Medis'
      );
    }
  };

  const handleSelectTemplate = (templateId) => {
    setSelectedTemplateId(templateId);
    const tpl = templates.find((t) => t.id === templateId);
    if (!tpl) return;
    setTitle(`${isTolak ? 'Penolakan' : 'Persetujuan'} ${tpl.title}`);
    setTreatmentType(tpl.title);
    setIsi(tpl.body_markdown || '');
    setRisikoText(toLineList(tpl.risks).join('\n'));
    setAlternatifText(toLineList(tpl.alternatives).join('\n'));
  };

  const failValidation = (message) => {
    setValidationError(message);
    toast.error(message);
  };

  const handleSave = async () => {
    setValidationError('');

    if (title.trim().length < 3 || treatmentType.trim().length < 2) {
      failValidation('Judul dan jenis tindakan wajib diisi.');
      return;
    }
    if (isTolak && !konsekuensi.trim()) {
      failValidation('Konsekuensi penolakan wajib diisi saat pasien menolak tindakan.');
      return;
    }

    let dijelaskanPadaIso = null;
    if (dijelaskanPada) {
      const parsed = new Date(dijelaskanPada);
      if (Number.isNaN(parsed.getTime())) {
        failValidation('Format waktu penjelasan tidak valid.');
        return;
      }
      if (parsed.getTime() > Date.now() + MAX_FUTURE_MS) {
        failValidation('Waktu penjelasan tidak boleh lebih dari 5 menit di masa depan.');
        return;
      }
      dijelaskanPadaIso = parsed.toISOString();
    }

    if (!agreedMain) {
      failValidation(
        isTolak
          ? 'Centang pernyataan penolakan tindakan kedokteran terlebih dahulu.'
          : 'Centang pernyataan persetujuan tindakan medis terlebih dahulu.'
      );
      return;
    }
    if (signerRole !== 'pasien' && (signerName.trim().length < 2 || signerRelation.trim().length < 2)) {
      failValidation('Nama dan hubungan wali/keluarga wajib diisi.');
      return;
    }
    if (!patientSig) {
      failValidation('Tanda tangan pasien/wali wajib diisi.');
      return;
    }
    if (!doctorSig) {
      failValidation('Tanda tangan dokter wajib diisi.');
      return;
    }
    if (includeWitness && (!witnessName.trim() || !witnessSig)) {
      failValidation('Nama dan tanda tangan Saksi 1 harus diisi bersamaan.');
      return;
    }

    const hasW2Name = Boolean(witness2Name.trim());
    const hasW2Sig = Boolean(witness2Sig);
    if (hasW2Name !== hasW2Sig) {
      failValidation('Nama dan tanda tangan Saksi 2 harus diisi bersamaan.');
      return;
    }

    const risiko = risikoText.split('\n').map((s) => s.trim()).filter(Boolean);
    const alternatif = alternatifText.split('\n').map((s) => s.trim()).filter(Boolean);

    const payload = {
      patient_id: patient.id,
      visit_id: visit?.id && !visit._isNew ? visit.id : null,
      template_id: selectedTemplateId || null,
      title: title.trim(),
      treatment_type: treatmentType.trim(),
      patient_name: patient.nama_lengkap,
      keputusan,
      ...(isTolak && konsekuensi.trim() ? { konsekuensi: konsekuensi.trim() } : {}),
      ...(petugasPendamping.trim() ? { petugas_pendamping: petugasPendamping.trim() } : {}),
      ...(dijelaskanPadaIso ? { dijelaskan_pada: dijelaskanPadaIso } : {}),
      consent_content: {
        isi: isi.trim(),
        risiko,
        alternatif,
        pernyataan: isTolak ? REJECTION_STATEMENTS : DEFAULT_STATEMENTS,
        ...(gigi.trim() ? { gigi: gigi.trim() } : {}),
      },
      signer_role: signerRole,
      ...(signerRole !== 'pasien'
        ? { signer_name: signerName.trim(), signer_relation: signerRelation.trim() }
        : {}),
      signature_data: patientSig,
      doctor_signature_data: doctorSig,
      ...(includeWitness
        ? { witness_name: witnessName.trim(), witness_signature_data: witnessSig }
        : {}),
      ...(hasW2Name && hasW2Sig
        ? { witness2_name: witness2Name.trim(), witness2_signature_data: witness2Sig }
        : {}),
      photo_publication_consent: photoConsent,
    };

    setSaving(true);
    const { success, data, error } = await consentService.saveConsentV2(payload);
    setSaving(false);

    if (success) {
      setSavedResult(data);
      toast.success(
        isTolak
          ? 'Penolakan tindakan kedokteran berhasil disimpan dan dikunci dengan hash SHA-256.'
          : 'Informed consent berhasil disimpan dan dikunci dengan hash SHA-256.'
      );
      if (onSaveSuccess) await onSaveSuccess(data);
    } else {
      toast.error(error || 'Gagal menyimpan informed consent.');
    }
  };

  const displaySignerName =
    signerRole === 'pasien' ? patient?.nama_lengkap || '' : signerName.trim() || 'Wali/Keluarga';

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={isTolak ? 'Form Penolakan Tindakan Kedokteran' : 'Form Informed Consent Digital'}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-3 sm:p-4 overflow-y-auto"
    >
      <div className="bg-white dark:bg-gray-900 rounded-2xl shadow-2xl w-full max-w-3xl max-h-[92vh] flex flex-col border border-gray-200 dark:border-gray-800">
        {/* Header */}
        <div className="flex justify-between items-center px-5 py-4 border-b border-gray-100 dark:border-gray-800 shrink-0">
          <div className="flex items-center gap-2.5">
            {isTolak ? (
              <AlertTriangle className="text-rose-600" size={20} />
            ) : (
              <PenTool className="text-[var(--color-accent)]" size={20} />
            )}
            <div>
              <h2 className="text-base sm:text-lg font-semibold text-gray-900 dark:text-white">
                {isTolak ? 'Penolakan Tindakan Kedokteran' : 'Informed Consent Digital (v3)'}
              </h2>
              <p className="text-xs text-gray-500 dark:text-gray-400">
                Pasien: <span className="font-medium text-gray-700 dark:text-gray-200">{patient?.nama_lengkap}</span>
                {userProfile?.full_name ? ` · Dokter: ${userProfile.full_name}` : ''}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup modal consent"
            className="p-2 rounded-lg text-gray-400 hover:text-gray-700 dark:hover:text-gray-200 hover:bg-gray-100 dark:hover:bg-gray-800"
          >
            <X size={18} />
          </button>
        </div>

        {/* Body */}
        <div className="p-5 overflow-y-auto space-y-5 flex-1">
          {savedResult ? (
            <div className="p-5 rounded-xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800 space-y-3">
              <div className="flex items-center gap-2 text-emerald-700 dark:text-emerald-300 font-semibold">
                <CheckCircle2 size={20} />
                {isTolak ? 'Penolakan Tindakan Tersimpan & Final' : 'Informed Consent Tersimpan & Final'}
              </div>
              <p className="text-sm text-emerald-800 dark:text-emerald-200">
                Dokumen telah dikunci di database dan tidak dapat diubah atau dihapus. Anda dapat mengunduh PDF dari daftar consent kunjungan.
              </p>
              <div className="text-xs font-mono bg-white dark:bg-gray-900 p-3 rounded-lg border border-emerald-200 dark:border-emerald-800 space-y-1 break-all">
                <div><span className="text-gray-500">Dokter:</span> {savedResult.doctor_name}</div>
                <div>
                  <span className="text-gray-500">Waktu:</span>{' '}
                  {savedResult.signed_at
                    ? new Date(savedResult.signed_at).toLocaleString('id-ID', { timeZone: 'Asia/Jakarta' }) + ' WIB'
                    : '-'}
                </div>
                <div><span className="text-gray-500">SHA-256:</span> {savedResult.content_sha256}</div>
              </div>
            </div>
          ) : (
            <>
              {/* 0. Keputusan Pasien (Setuju / Menolak) */}
              <div className="space-y-2">
                <span className="block text-xs font-semibold text-gray-600 dark:text-gray-300">
                  Keputusan Pasien / Wali *
                </span>
                <div className="grid grid-cols-2 gap-2.5" role="radiogroup" aria-label="Keputusan tindakan">
                  <button
                    type="button"
                    role="radio"
                    aria-checked={!isTolak}
                    onClick={() => handleKeputusanChange('setuju')}
                    className={`px-4 py-2.5 rounded-xl text-sm font-semibold border transition-colors ${
                      !isTolak
                        ? 'bg-emerald-600 text-white border-emerald-600'
                        : 'bg-white dark:bg-gray-800 text-gray-700 dark:text-gray-300 border-gray-200 dark:border-gray-700'
                    }`}
                  >
                    Setuju
                  </button>
                  <button
                    type="button"
                    role="radio"
                    aria-checked={isTolak}
                    onClick={() => handleKeputusanChange('tolak')}
                    className={`px-4 py-2.5 rounded-xl text-sm font-semibold border transition-colors ${
                      isTolak
                        ? 'bg-rose-600 text-white border-rose-600'
                        : 'bg-white dark:bg-gray-800 text-gray-700 dark:text-gray-300 border-gray-200 dark:border-gray-700'
                    }`}
                  >
                    Menolak
                  </button>
                </div>
                {isTolak && (
                  <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-800 text-xs text-rose-800 dark:text-rose-200">
                    <strong>Pratinjau Dokumen: Penolakan Tindakan Kedokteran.</strong> Jelaskan konsekuensi penolakan kepada pasien/wali dan dokumentasikan pada kolom Konsekuensi di bawah ini.
                  </div>
                )}
              </div>

              {validationError && (
                <div
                  role="alert"
                  className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-xs font-medium text-rose-700 dark:text-rose-300 flex items-center gap-2"
                >
                  <AlertTriangle size={15} className="shrink-0" />
                  <span>{validationError}</span>
                </div>
              )}

              {/* 1. Pilih Templat & Detail */}
              <div className="space-y-3">
                <div>
                  <label htmlFor="consent-template" className="block text-xs font-semibold text-gray-600 dark:text-gray-300 mb-1.5">
                    Templat Persetujuan (opsional)
                  </label>
                  <select
                    id="consent-template"
                    value={selectedTemplateId}
                    onChange={(e) => handleSelectTemplate(e.target.value)}
                    disabled={loadingTemplates}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 text-sm text-gray-900 dark:text-white"
                  >
                    <option value="">{loadingTemplates ? 'Memuat templat…' : '— Isi manual atau pilih templat —'}</option>
                    {templates.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.title} {t.clinic_id ? '(Klinik)' : '(Bawaan Dentiva)'}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label htmlFor="consent-title" className="block text-xs font-semibold text-gray-600 dark:text-gray-300 mb-1">
                      Judul Dokumen *
                    </label>
                    <input
                      id="consent-title"
                      type="text"
                      value={title}
                      onChange={(e) => setTitle(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 text-sm text-gray-900 dark:text-white"
                    />
                  </div>
                  <div>
                    <label htmlFor="consent-treatment" className="block text-xs font-semibold text-gray-600 dark:text-gray-300 mb-1">
                      Jenis Tindakan *
                    </label>
                    <input
                      id="consent-treatment"
                      type="text"
                      value={treatmentType}
                      onChange={(e) => setTreatmentType(e.target.value)}
                      placeholder="Mis. Pencabutan Gigi"
                      className="w-full px-3 py-2 rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 text-sm text-gray-900 dark:text-white"
                    />
                  </div>
                  <div>
                    <label htmlFor="consent-gigi" className="block text-xs font-semibold text-gray-600 dark:text-gray-300 mb-1">
                      Nomor Gigi (opsional)
                    </label>
                    <input
                      id="consent-gigi"
                      type="text"
                      value={gigi}
                      onChange={(e) => setGigi(e.target.value)}
                      placeholder="Mis. 36, 37"
                      className="w-full px-3 py-2 rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 text-sm text-gray-900 dark:text-white"
                    />
                  </div>
                </div>

                {/* Petugas Pendamping & Waktu Penjelasan */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label htmlFor="consent-petugas-pendamping" className="block text-xs font-semibold text-gray-600 dark:text-gray-300 mb-1">
                      Petugas Pendamping (opsional)
                    </label>
                    <input
                      id="consent-petugas-pendamping"
                      type="text"
                      value={petugasPendamping}
                      onChange={(e) => setPetugasPendamping(e.target.value)}
                      placeholder="Nama perawat gigi / asisten dokter"
                      className="w-full px-3 py-2 rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 text-sm text-gray-900 dark:text-white"
                    />
                  </div>
                  <div>
                    <label htmlFor="consent-dijelaskan-pada" className="block text-xs font-semibold text-gray-600 dark:text-gray-300 mb-1">
                      Waktu Penjelasan
                    </label>
                    <input
                      id="consent-dijelaskan-pada"
                      type="datetime-local"
                      value={dijelaskanPada}
                      onChange={(e) => setDijelaskanPada(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 text-sm text-gray-900 dark:text-white"
                    />
                  </div>
                </div>

                {isTolak && (
                  <div>
                    <label htmlFor="consent-konsekuensi" className="block text-xs font-semibold text-rose-700 dark:text-rose-300 mb-1">
                      Konsekuensi Penolakan *
                    </label>
                    <textarea
                      id="consent-konsekuensi"
                      rows={2}
                      required
                      value={konsekuensi}
                      onChange={(e) => {
                        setKonsekuensi(e.target.value);
                        if (validationError) setValidationError('');
                      }}
                      placeholder="Jelaskan risiko/konsekuensi klinis apabila tindakan tidak dilakukan…"
                      className="w-full px-3 py-2 rounded-xl border border-rose-300 dark:border-rose-700 bg-rose-50/40 dark:bg-rose-950/20 text-sm text-gray-900 dark:text-white"
                    />
                  </div>
                )}

                <div>
                  <label htmlFor="consent-body" className="block text-xs font-semibold text-gray-600 dark:text-gray-300 mb-1">
                    Penjelasan Tindakan
                  </label>
                  <textarea
                    id="consent-body"
                    rows={2}
                    value={isi}
                    onChange={(e) => setIsi(e.target.value)}
                    placeholder="Ringkasan penjelasan tindakan yang disampaikan dokter…"
                    className="w-full px-3 py-2 rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 text-sm text-gray-900 dark:text-white"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label htmlFor="consent-risks" className="block text-xs font-semibold text-gray-600 dark:text-gray-300 mb-1">
                      Risiko &amp; Komplikasi (satu poin per baris)
                    </label>
                    <textarea
                      id="consent-risks"
                      rows={3}
                      value={risikoText}
                      onChange={(e) => setRisikoText(e.target.value)}
                      placeholder="Nyeri dan bengkak&#10;Perdarahan"
                      className="w-full px-3 py-2 rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 text-sm text-gray-900 dark:text-white"
                    />
                  </div>
                  <div>
                    <label htmlFor="consent-alternatives" className="block text-xs font-semibold text-gray-600 dark:text-gray-300 mb-1">
                      Alternatif Tindakan (satu poin per baris)
                    </label>
                    <textarea
                      id="consent-alternatives"
                      rows={3}
                      value={alternatifText}
                      onChange={(e) => setAlternatifText(e.target.value)}
                      placeholder="Perawatan saluran akar&#10;Observasi tanpa tindakan"
                      className="w-full px-3 py-2 rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 text-sm text-gray-900 dark:text-white"
                    />
                  </div>
                </div>
              </div>

              {/* 2. Pernyataan Persetujuan / Penolakan & Izin Foto (Terpisah) */}
              <div className="space-y-3 p-4 rounded-xl bg-gray-50 dark:bg-gray-800/60 border border-gray-200 dark:border-gray-700">
                <label className="flex items-start gap-2.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={agreedMain}
                    onChange={(e) => setAgreedMain(e.target.checked)}
                    className="mt-1 rounded border-gray-300 text-[var(--color-accent)]"
                  />
                  <span className="text-xs sm:text-sm text-gray-800 dark:text-gray-200">
                    <strong>{isTolak ? 'Pernyataan Penolakan (Wajib):' : 'Pernyataan Persetujuan (Wajib):'}</strong>{' '}
                    {(isTolak ? REJECTION_STATEMENTS : DEFAULT_STATEMENTS).join(' ')}
                  </span>
                </label>

                <div className="pt-2 border-t border-gray-200 dark:border-gray-700">
                  <label className="flex items-start gap-2.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={photoConsent}
                      onChange={(e) => setPhotoConsent(e.target.checked)}
                      className="mt-1 rounded border-gray-300 text-[var(--color-accent)]"
                    />
                    <span className="text-xs sm:text-sm text-gray-700 dark:text-gray-300 flex flex-col">
                      <span className="font-medium flex items-center gap-1.5">
                        <Camera size={14} className="text-[var(--color-accent)]" />
                        Izin dokumentasi &amp; edukasi foto klinis (opsional — UU PDP)
                      </span>
                      <span className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">
                        Saya mengizinkan foto klinis sebelum–sesudah (tanpa nama/identitas pribadi) digunakan untuk edukasi pasien atau ekspor kolase.
                      </span>
                    </span>
                  </label>
                </div>
              </div>

              {/* 3. Penanda Tangan */}
              <div className="space-y-3">
                <div className="flex items-center gap-2 text-xs font-semibold text-gray-600 dark:text-gray-300">
                  <UserCheck size={15} />
                  {isTolak ? 'Penanda Tangan Penolakan' : 'Penanda Tangan Persetujuan'}
                </div>
                <div className="flex flex-wrap gap-2">
                  {SIGNER_ROLES.map((r) => (
                    <button
                      key={r.id}
                      type="button"
                      onClick={() => setSignerRole(r.id)}
                      className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold border transition-colors ${
                        signerRole === r.id
                          ? 'bg-[var(--color-accent)] text-white border-transparent'
                          : 'bg-white dark:bg-gray-800 text-gray-700 dark:text-gray-300 border-gray-200 dark:border-gray-700'
                      }`}
                    >
                      {r.label}
                    </button>
                  ))}
                </div>

                {signerRole !== 'pasien' && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label htmlFor="consent-signer-name" className="block text-xs font-semibold text-gray-600 dark:text-gray-300 mb-1">
                        Nama Wali / Keluarga *
                      </label>
                      <input
                        id="consent-signer-name"
                        type="text"
                        value={signerName}
                        onChange={(e) => setSignerName(e.target.value)}
                        placeholder="Nama lengkap penanda tangan"
                        className="w-full px-3 py-2 rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 text-sm text-gray-900 dark:text-white"
                      />
                    </div>
                    <div>
                      <label htmlFor="consent-signer-relation" className="block text-xs font-semibold text-gray-600 dark:text-gray-300 mb-1">
                        Hubungan dengan Pasien *
                      </label>
                      <input
                        id="consent-signer-relation"
                        type="text"
                        value={signerRelation}
                        onChange={(e) => setSignerRelation(e.target.value)}
                        placeholder="Mis. Orang tua, Suami, Istri"
                        className="w-full px-3 py-2 rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 text-sm text-gray-900 dark:text-white"
                      />
                    </div>
                  </div>
                )}
              </div>

              {/* 4. Kotak Tanda Tangan */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <SignaturePad
                  label={signerRole === 'pasien' ? 'Tanda Tangan Pasien' : 'Tanda Tangan Wali / Keluarga'}
                  signerName={displaySignerName}
                  treatmentTitle={treatmentType || title}
                  required
                  allowFullscreen
                  disabled={saving}
                  onChange={({ dataUrl }) => setPatientSig(dataUrl)}
                />
                <SignaturePad
                  label="Tanda Tangan Dokter"
                  signerName={userProfile?.full_name || 'Dokter'}
                  treatmentTitle={treatmentType || title}
                  required
                  allowFullscreen={false}
                  disabled={saving}
                  onChange={({ dataUrl }) => setDoctorSig(dataUrl)}
                />
              </div>

              {/* 5. Saksi 1 & Saksi 2 Opsional */}
              <div className="border-t border-gray-100 dark:border-gray-800 pt-3 space-y-3">
                {!includeWitness ? (
                  <button
                    type="button"
                    onClick={() => setIncludeWitness(true)}
                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--color-accent)] hover:underline"
                  >
                    <Plus size={14} /> Tambah Tanda Tangan Saksi 1 (opsional)
                  </button>
                ) : (
                  <div className="space-y-3 p-4 rounded-xl border border-gray-200 dark:border-gray-700 bg-gray-50/50 dark:bg-gray-800/40">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold text-gray-700 dark:text-gray-200">Data Saksi 1</span>
                      <button
                        type="button"
                        onClick={() => {
                          setIncludeWitness(false);
                          setWitnessName('');
                          setWitnessSig('');
                        }}
                        className="inline-flex items-center gap-1 text-xs text-rose-600 hover:underline"
                      >
                        <Trash2 size={13} /> Hapus Saksi 1
                      </button>
                    </div>
                    <div>
                      <label htmlFor="consent-witness-name" className="block text-xs font-medium text-gray-600 dark:text-gray-300 mb-1">
                        Nama Saksi 1 *
                      </label>
                      <input
                        id="consent-witness-name"
                        type="text"
                        value={witnessName}
                        onChange={(e) => setWitnessName(e.target.value)}
                        placeholder="Nama perawat / keluarga saksi"
                        className="w-full px-3 py-2 rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 text-sm text-gray-900 dark:text-white"
                      />
                    </div>
                    <SignaturePad
                      label="Tanda Tangan Saksi 1"
                      signerName={witnessName}
                      treatmentTitle={treatmentType || title}
                      required
                      allowFullscreen={false}
                      disabled={saving}
                      onChange={({ dataUrl }) => setWitnessSig(dataUrl)}
                    />
                  </div>
                )}

                {!includeWitness2 ? (
                  <div>
                    <button
                      type="button"
                      onClick={() => setIncludeWitness2(true)}
                      className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--color-accent)] hover:underline"
                    >
                      <Plus size={14} /> Tambah Tanda Tangan Saksi 2 (opsional)
                    </button>
                  </div>
                ) : (
                  <div className="space-y-3 p-4 rounded-xl border border-gray-200 dark:border-gray-700 bg-gray-50/50 dark:bg-gray-800/40">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold text-gray-700 dark:text-gray-200">Data Saksi 2</span>
                      <button
                        type="button"
                        onClick={() => {
                          setIncludeWitness2(false);
                          setWitness2Name('');
                          setWitness2Sig('');
                        }}
                        className="inline-flex items-center gap-1 text-xs text-rose-600 hover:underline"
                      >
                        <Trash2 size={13} /> Hapus Saksi 2
                      </button>
                    </div>
                    <div>
                      <label htmlFor="consent-witness2-name" className="block text-xs font-medium text-gray-600 dark:text-gray-300 mb-1">
                        Nama Saksi 2
                      </label>
                      <input
                        id="consent-witness2-name"
                        type="text"
                        value={witness2Name}
                        onChange={(e) => setWitness2Name(e.target.value)}
                        placeholder="Nama saksi kedua (keluarga / staf klinik)"
                        className="w-full px-3 py-2 rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 text-sm text-gray-900 dark:text-white"
                      />
                    </div>
                    <SignaturePad
                      label="Tanda Tangan Saksi 2"
                      signerName={witness2Name}
                      treatmentTitle={treatmentType || title}
                      allowFullscreen={false}
                      disabled={saving}
                      onChange={({ dataUrl }) => setWitness2Sig(dataUrl)}
                    />
                  </div>
                )}
              </div>
            </>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between gap-3 px-5 py-4 border-t border-gray-100 dark:border-gray-800 shrink-0">
          <div className="text-xs text-gray-500 dark:text-gray-400 flex items-center gap-1.5">
            <ShieldCheck size={14} className="text-emerald-600" />
            Hash SHA-256 &amp; waktu tanda tangan dikunci oleh server.
          </div>
          <div className="flex items-center gap-2">
            {savedResult ? (
              <button
                type="button"
                onClick={onClose}
                className="px-5 py-2 rounded-xl bg-[var(--color-accent)] text-white text-sm font-semibold hover:opacity-90"
              >
                Tutup
              </button>
            ) : (
              <>
                <button
                  type="button"
                  onClick={onClose}
                  disabled={saving}
                  className="px-4 py-2 rounded-xl border border-gray-200 dark:border-gray-700 text-sm font-medium text-gray-700 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-800"
                >
                  Batal
                </button>
                <button
                  type="button"
                  onClick={handleSave}
                  disabled={saving}
                  className="inline-flex items-center gap-2 px-5 py-2 rounded-xl bg-[var(--color-accent)] text-white text-sm font-semibold hover:opacity-90 disabled:opacity-50"
                >
                  <Save size={15} />
                  {saving ? 'Menyimpan…' : 'Simpan & Kunci Consent'}
                </button>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

export default ConsentFormModal;
