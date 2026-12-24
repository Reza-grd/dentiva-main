import React, { useState, useEffect } from 'react';
import { ringkasGalatFormulir } from '../../utils/stringUtils';
import { useParams, useNavigate } from 'react-router-dom';
import LoadingSpinner from '../common/LoadingSpinner';
import { paymentService } from '../../services/paymentService';
import { visitService } from '../../services/visitService';
import { treatmentService } from '../../services/treatmentService';
import { useAuth } from '../../contexts/AuthContext';
import { usePermission } from '../../contexts/PermissionsContext';
import { Plus, Trash2, Printer, Search, Check, AlertCircle, ChevronLeft, MessageSquare, Lock } from 'lucide-react';
import { useToast } from '../common/ToastNotification';
import { parseDateLocal } from '../../utils/dateUtils';
import { cekStokObat, teksStokObat } from '../../utils/stokObat';
import { escapeHtml as esc } from '../../utils/sanitize';
import { supabase } from '../../services/supabase';
import { useClinicSettings } from '../../contexts/ClinicSettingsContext';
import QrisPanel from './QrisPanel';
import CashierInstallmentPanel from '../treatment-plan/CashierInstallmentPanel';
import { treatmentPlanCaseService } from '../../services/treatmentPlanCaseService';
import { cashierShiftService } from '../../services/cashierShiftService';

/** Normalisasi nomor gigi untuk perbandingan duplikat (trim/kosong). */
export function normalizeToothNumber(tooth) {
  if (tooth === null || tooth === undefined) return '';
  return String(tooth).trim();
}

/** Cek apakah tindakan + nomor gigi yang sama sudah ada pada daftar (opsional abaikan index baris sendiri). */
export function findDuplicateTreatment(treatments = [], treatmentId, toothNumber, excludeIndex = -1) {
  const targetTooth = normalizeToothNumber(toothNumber);
  return (
    treatments.find(
      (item, idx) =>
        idx !== excludeIndex &&
        item.treatment_id === treatmentId &&
        normalizeToothNumber(item.tooth_number) === targetTooth
    ) || null
  );
}

/**
 * Baris ganda yang BARU dibuat kasir. Baris ganda yang sudah tercatat dokter (punya id) sah ditagih:
 * dokter memang mengerjakan tindakan yang sama dua kali (bug F46).
 */
export function cariDuplikatBaruKasir(treatments = []) {
  return treatments.find((row, i) => treatments.some((lain, j) =>
    j !== i && !(row.id && lain.id) && lain.treatment_id === row.treatment_id &&
    normalizeToothNumber(lain.tooth_number) === normalizeToothNumber(row.tooth_number))) || null;
}

/**
 * Uang yang sudah masuk untuk tagihan yang belum lunas (bug F47). `jumlah_bayar` di database adalah total
 * kumulatif, sedangkan kolom "Uang Diterima" hanya uang yang diterima SEKARANG.
 */
export function uangSudahDibayar(payment) {
  if (!payment || ['paid', 'cancelled'].includes(payment.status_pembayaran)) return 0;
  return Math.max(0, Number(payment.jumlah_bayar) || 0);
}

/** Pesan penolakan duplikat tindakan + gigi yang sama. */
export function formatDuplicateTreatmentMessage(toothNumber) {
  const norm = normalizeToothNumber(toothNumber);
  if (norm) {
    return `Tindakan ini sudah ditambahkan untuk gigi ${norm}`;
  }
  return 'Tindakan ini sudah ditambahkan. Isi nomor gigi terlebih dahulu jika untuk gigi berbeda.';
}

let treatmentRowSeq = 0;
function nextTreatmentRowKey() {
  treatmentRowSeq += 1;
  return `tr-${Date.now()}-${treatmentRowSeq}`;
}

/** Ambil info klinik dari ClinicSettingsContext tanpa alamat/cabang statis palsu. */
export function buildReceiptClinicInfo(settings = {}) {
  return {
    nama: (settings?.clinic_name || '').trim() || 'Dentiva Dental Clinic',
    alamat: (settings?.clinic_address || '').trim(),
    phone: (settings?.clinic_phone || '').trim() || '-',
  };
}

/**
 * Gabungkan biaya tambahan non-cicilan dengan porsi termin cicilan (A2).
 * Mengembalikan biaya_tambahan gabungan, keterangan gabungan, dan nominal alokasi RPC (hanya porsi termin).
 */
export function gabungBiayaTambahan(biayaLain = 0, keteranganLain = '', selectedInstallment = null) {
  const nominalLain = Math.max(0, Number(biayaLain) || 0);
  const nominalTermin = selectedInstallment ? Math.max(0, Number(selectedInstallment.amountIdr) || 0) : 0;
  const ketLain = String(keteranganLain || '').trim();
  const ketTermin = selectedInstallment
    ? `Cicilan ${selectedInstallment.caseTitle} — ${selectedInstallment.label}`
    : '';
  return {
    biaya_tambahan: nominalLain + nominalTermin,
    keterangan_tambahan: [ketLain, ketTermin].filter(Boolean).join('; '),
    alokasi_termin_idr: nominalTermin,
  };
}

const PaymentForm = () => {
  const { visitId } = useParams();
  const { userProfile } = useAuth();
  const { hasFeature } = usePermission();
  const toast = useToast();
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [sendingWA, setSendingWA] = useState(false);
  const [visit, setVisit] = useState(null);
  const [existingPayment, setExistingPayment] = useState(null);
  const [allTreatments, setAllTreatments] = useState([]);
  const [selectedTreatments, setSelectedTreatments] = useState([]);
  const [searchTreatment, setSearchTreatment] = useState('');
  const [showTreatmentSearch, setShowTreatmentSearch] = useState(false);
  const [formErrors, setFormErrors] = useState({});
  const navigate = useNavigate();

  const [paymentData, setPaymentData] = useState({
    biaya_tambahan: 0,
    keterangan_tambahan: '',
    diskon: 0,
    metode_pembayaran: 'cash',
    status_pembayaran: 'paid',
    jumlah_bayar: 0,
  });

  const { settings } = useClinicSettings();
  const [allObat, setAllObat] = useState([]);
  const [selectedObat, setSelectedObat] = useState([]);
  // Resep luar stok (tanpa id Master Bahan): catatan klinis dokter, tidak ditagihkan kasir.
  const [resepLuar, setResepLuar] = useState([]);
  // Jumlah tindakan/obat yang sudah dicatat dokter saat form dimuat (aturan kunci server save_visit_payment).
  const [jumlahAwal, setJumlahAwal] = useState({ tindakan: 0, obat: 0 });
  const [searchObat, setSearchObat] = useState('');
  const [showObatSearch, setShowObatSearch] = useState(false);

  // State biaya tambahan non-cicilan terpisah agar memilih/melepas termin tidak menimpa biaya lain (A2)
  const [otherExtraCost, setOtherExtraCost] = useState(0);
  const [otherExtraNote, setOtherExtraNote] = useState('');

  // State cicilan rencana perawatan (B3-4)
  const [selectedInstallment, setSelectedInstallment] = useState(null);
  const [claimedInstallmentId, setClaimedInstallmentId] = useState(null);
  const [failedAllocation, setFailedAllocation] = useState(null);
  const [retryingAllocation, setRetryingAllocation] = useState(false);
  const [installmentRefreshKey, setInstallmentRefreshKey] = useState(0);

  const handleSelectInstallment = (info) => {
    setSelectedInstallment(info);
    const merged = gabungBiayaTambahan(otherExtraCost, otherExtraNote, info);
    setPaymentData((prev) => ({
      ...prev,
      biaya_tambahan: merged.biaya_tambahan,
      keterangan_tambahan: merged.keterangan_tambahan,
    }));
  };

  const handleClearInstallment = () => {
    setSelectedInstallment(null);
    const merged = gabungBiayaTambahan(otherExtraCost, otherExtraNote, null);
    setPaymentData((prev) => ({
      ...prev,
      biaya_tambahan: merged.biaya_tambahan,
      keterangan_tambahan: merged.keterangan_tambahan,
    }));
  };

  const handleRetryAllocation = async () => {
    if (!failedAllocation) return;
    setRetryingAllocation(true);
    const res = await treatmentPlanCaseService.bayarCicilan({
      installmentId: failedAllocation.installmentId,
      paymentId: failedAllocation.paymentId,
      amountIdr: failedAllocation.amountIdr,
    });
    setRetryingAllocation(false);
    if (res.success) {
      toast.success('Alokasi cicilan berhasil disimpan!');
      setSelectedInstallment((prev) =>
        prev ? { ...prev, allocated: true, sisaPaketSetelah: res.data?.sisa_paket_idr ?? prev.sisaPaketSetelah } : prev
      );
      setFailedAllocation(null);
      setInstallmentRefreshKey((k) => k + 1);
    } else {
      setFailedAllocation((prev) => (prev ? { ...prev, error: res.error } : null));
      toast.error(res.error || 'Alokasi cicilan gagal');
    }
  };

  useEffect(() => {
    loadData();
  }, [visitId]);

  const loadData = async () => {
    setLoading(true);

    const visitResult = await visitService.getVisitById(visitId);
    if (visitResult.success) {
      setVisit(visitResult.data);
      const nTindakan = visitResult.data.treatments?.length || 0;
      setJumlahAwal((prev) => ({ ...prev, tindakan: nTindakan }));
      if (visitResult.data.treatments && visitResult.data.treatments.length > 0) {
        setSelectedTreatments(visitResult.data.treatments.map((vt, idx) => ({
          _rowKey: vt.id || `loaded-${idx}-${nextTreatmentRowKey()}`,
          id: vt.id,
          treatment_id: vt.treatment.id,
          nama_treatment: vt.treatment.nama_treatment,
          tooth_number: vt.tooth_number,
          quantity: vt.quantity,
          harga_satuan: vt.harga_satuan,
          subtotal: vt.subtotal
        })));
      }
    }

    const treatmentsResult = await treatmentService.getAllTreatments();
    if (treatmentsResult.success) {
      setAllTreatments(treatmentsResult.data || []);
    }

    // Load master obat dari master_bahan
    const { data: obatData, error: obatErr } = await supabase
      .from('master_bahan')
      .select('*')
      .eq('is_active', true)
      .eq('kategori', 'Obat')
      .order('nama_bahan', { ascending: true });
    
    if (!obatErr) {
      const mappedData = obatData.map(item => ({
        ...item,
        id: item.id,
        nama_obat: item.nama_bahan,
        satuan: item.satuan_dasar,
        harga_satuan: item.harga_rata2 || 0
      }));
      setAllObat(mappedData || []);
    }

    // Load existing visit obat
    const { data: existingObatData, error: existingObatErr } = await supabase
      .from('visit_obat')
      .select('*')
      .eq('visit_id', visitId);

    const obatStok = (existingObatData || []).filter((vo) => vo.master_bahan_id || vo.obat_id);
    setResepLuar(existingObatErr ? [] : (existingObatData || []).filter((vo) => !(vo.master_bahan_id || vo.obat_id)));
    setJumlahAwal((prev) => ({ ...prev, obat: existingObatErr ? 0 : obatStok.length }));
    if (!existingObatErr && obatStok.length > 0) {
      setSelectedObat(obatStok.map(vo => ({
        id: vo.id,
        master_bahan_id: vo.master_bahan_id,
        obat_id: vo.obat_id || vo.master_bahan_id,
        nama_obat: vo.nama_obat,
        status: vo.status,
        qty: vo.qty,
        harga_satuan: vo.harga_satuan,
        subtotal: vo.subtotal,
        dosis: vo.dosis || '',
        frekuensi: vo.frekuensi || ''
      })));
    } else {
      setSelectedObat([]);
    }

    const paymentResult = await paymentService.getPaymentByVisitId(visitId);
    if (paymentResult.success && paymentResult.data) {
      setExistingPayment(paymentResult.data);
      const savedExtraCost = paymentResult.data.biaya_tambahan || 0;
      const savedExtraNote = paymentResult.data.keterangan_tambahan || '';
      setOtherExtraCost(savedExtraCost);
      setOtherExtraNote(savedExtraNote);
      setPaymentData({
        biaya_tambahan: savedExtraCost,
        keterangan_tambahan: savedExtraNote,
        diskon: paymentResult.data.diskon || 0,
        metode_pembayaran: paymentResult.data.metode_pembayaran || 'cash',
        status_pembayaran: paymentResult.data.status_pembayaran || 'paid',
        // Tagihan belum lunas: kolom ini untuk uang yang diterima sekarang, mulai dari kosong.
        jumlah_bayar: uangSudahDibayar(paymentResult.data) > 0 ? 0 : paymentResult.data.jumlah_bayar || 0,
      });
    }

    setLoading(false);
  };

  const addTreatment = (treatment, toothNumber = null) => {
    const duplicate = findDuplicateTreatment(selectedTreatments, treatment.id, toothNumber);
    if (!duplicate) {
      setSelectedTreatments((prev) => [
        ...prev,
        {
          _rowKey: nextTreatmentRowKey(),
          treatment_id: treatment.id,
          nama_treatment: treatment.nama_treatment,
          tooth_number: toothNumber ?? null,
          quantity: 1,
          harga_satuan: treatment.harga_dasar,
          subtotal: treatment.harga_dasar,
        },
      ]);
      if (formErrors.treatments) {
        setFormErrors((prev) => ({ ...prev, treatments: null }));
      }
    } else {
      toast.warning(formatDuplicateTreatmentMessage(toothNumber));
    }
    setShowTreatmentSearch(false);
    setSearchTreatment('');
  };

  const updateTreatment = (index, field, value) => {
    if (field === 'tooth_number') {
      const currentRow = selectedTreatments[index];
      if (currentRow) {
        const duplicate = findDuplicateTreatment(selectedTreatments, currentRow.treatment_id, value, index);
        if (duplicate) {
          toast.warning(formatDuplicateTreatmentMessage(value));
          return;
        }
      }
    }
    const updated = selectedTreatments.map((row, idx) => {
      if (idx !== index) return row;
      const nextRow = { ...row, [field]: value };
      if (field === 'quantity' || field === 'harga_satuan') {
        const qty = parseFloat(field === 'quantity' ? value : nextRow.quantity) || 0;
        const harga = parseFloat(field === 'harga_satuan' ? value : nextRow.harga_satuan) || 0;
        nextRow.subtotal = qty * harga;
      }
      return nextRow;
    });
    setSelectedTreatments(updated);
  };

  const removeTreatment = (rowKeyOrIndex) => {
    setSelectedTreatments((prev) =>
      prev.filter((item, idx) =>
        typeof rowKeyOrIndex === 'string' ? item._rowKey !== rowKeyOrIndex : idx !== rowKeyOrIndex
      )
    );
  };

  const addObat = (obat) => {
    const exists = selectedObat.find(o => o.obat_id === obat.id);
    if (!exists) {
      // Jumlah bawaan dari pengaturan obat (Master Bahan), bila ada; tetap bisa diubah.
      const qtyBawaan = Number.parseInt(obat.qty_default, 10) > 0 ? Number.parseInt(obat.qty_default, 10) : 1;
      setSelectedObat([...selectedObat, {
        obat_id: obat.id,
        nama_obat: obat.nama_obat,
        qty: qtyBawaan,
        harga_satuan: obat.harga_satuan,
        subtotal: (Number(obat.harga_satuan) || 0) * qtyBawaan,
        dosis: obat.dosis_default || '',
        frekuensi: obat.frekuensi_default || ''
      }]);
    } else {
      toast.warning('Obat ini sudah ditambahkan');
    }
    setShowObatSearch(false);
    setSearchObat('');
  };

  const updateObat = (index, field, value) => {
    const updated = [...selectedObat];
    updated[index][field] = value;
    if (field === 'qty' || field === 'harga_satuan') {
      const qty = parseInt(field === 'qty' ? value : updated[index].qty) || 0;
      const harga = parseFloat(field === 'harga_satuan' ? value : updated[index].harga_satuan) || 0;
      updated[index].subtotal = qty * harga;
    }
    setSelectedObat(updated);
  };

  const removeObat = (index) => {
    setSelectedObat(selectedObat.filter((_, i) => i !== index));
  };

  const calculateTotals = () => {
    const totalTreatment = selectedTreatments.reduce((sum, t) => sum + (parseFloat(t.subtotal) || 0), 0);
    const totalObat = selectedObat.reduce((sum, o) => sum + (parseFloat(o.subtotal) || 0), 0);
    const biayaTambahan = parseFloat(paymentData.biaya_tambahan) || 0;
    const diskon = parseFloat(paymentData.diskon) || 0;
    const totalBayar = totalTreatment + totalObat + biayaTambahan - diskon;
    return { totalTreatment, totalObat, biayaTambahan, diskon, totalBayar };
  };

  const sudahDibayar = uangSudahDibayar(existingPayment);

  const validateForm = (pd = paymentData) => {
    const errors = {};
    const totals = calculateTotals();

    if (selectedTreatments.length === 0) {
      errors.treatments = 'Minimal 1 treatment harus dipilih';
    } else {
      const dup = cariDuplikatBaruKasir(selectedTreatments);
      if (dup) errors.treatments = formatDuplicateTreatmentMessage(dup.tooth_number);
    }
    if (!pd.metode_pembayaran) {
      errors.metode_pembayaran = 'Metode pembayaran wajib dipilih';
    }
    if (!pd.status_pembayaran) {
      errors.status_pembayaran = 'Status pembayaran wajib dipilih';
    }
    if (parseFloat(pd.diskon) < 0) {
      errors.diskon = 'Diskon tidak boleh negatif';
    }
    // gabungBiayaTambahan membulatkan angka negatif ke 0, jadi yang diperiksa isian aslinya (F49).
    if (parseFloat(pd.biaya_tambahan) < 0 || Number(otherExtraCost) < 0) {
      errors.biaya_tambahan = 'Biaya tambahan tidak boleh negatif';
    }
    if (totals.totalBayar < 0) {
      errors.total = 'Total bayar tidak boleh negatif. Periksa diskon.';
    }

    const diterima = Number(pd.jumlah_bayar ?? 0);
    const paid = sudahDibayar + diterima;
    if (!Number.isFinite(diterima) || diterima < 0) errors.jumlah_bayar = 'Jumlah bayar tidak valid';
    else if (pd.status_pembayaran === 'paid' && paid < totals.totalBayar) {
      errors.jumlah_bayar = sudahDibayar > 0
        ? `Belum cukup untuk melunasi. Sisa tagihan ${formatCurrency(totals.totalBayar - sudahDibayar)}.`
        : 'Pembayaran lunas harus mencukupi total tagihan';
    } else if (pd.status_pembayaran === 'partial' && paid <= 0) {
      errors.jumlah_bayar = 'Isi jumlah uang yang diterima untuk pembayaran sebagian';
    } else if (pd.status_pembayaran === 'partial' && paid >= totals.totalBayar) {
      errors.jumlah_bayar = 'Uang yang diterima sudah menutup seluruh tagihan. Ubah status menjadi Lunas.';
    } else if (pd.status_pembayaran === 'pending' && paid > 0) {
      errors.status_pembayaran = 'Sudah ada uang yang diterima. Pilih Bayar Sebagian atau Lunas.';
    }
    setFormErrors(errors);
    return errors;
  };

  const handleSavePayment = async () => {
    // Lunas tanpa mengisi "Uang Diterima" → dianggap dibayar pas sesuai total.
    let pdata = paymentData;
    if (pdata.status_pembayaran === 'paid' && !(Number(pdata.jumlah_bayar) > 0)) {
      pdata = { ...pdata, jumlah_bayar: Math.max(0, calculateTotals().totalBayar - sudahDibayar) };
      setPaymentData(pdata);
    }
    const galatIsian = validateForm(pdata);
    if (Object.keys(galatIsian).length > 0) {
      toast.error(ringkasGalatFormulir(galatIsian), 8000);
      return;
    }

    setSaving(true);
    try {
      const treatmentsPayload = selectedTreatments.map(({ _rowKey, ...rest }) => rest);
      const result = await paymentService.saveVisitPayment(visitId, treatmentsPayload, selectedObat, {
        ...pdata,
        jumlah_bayar: sudahDibayar + (Number(pdata.jumlah_bayar) || 0),
      });
      if (result.success) {
        if (paymentData.status_pembayaran === 'paid') {
          toast.success('Pembayaran lunas tersimpan!');

          // Alokasikan cicilan rencana perawatan bila dipilih (B3-4)
          if (selectedInstallment && !selectedInstallment.allocated) {
            let newPaymentId = result.data?.payment_id || result.data?.id || existingPayment?.id;
            if (!newPaymentId) {
              const latestPay = await paymentService.getPaymentByVisitId(visitId);
              if (latestPay.success && latestPay.data?.id) {
                newPaymentId = latestPay.data.id;
              }
            }
            if (newPaymentId) {
              const allocRes = await treatmentPlanCaseService.bayarCicilan({
                installmentId: selectedInstallment.installmentId,
                paymentId: newPaymentId,
                amountIdr: selectedInstallment.amountIdr,
              });
              if (allocRes.success) {
                toast.success('Cicilan pasien berhasil dialokasikan.');
                setSelectedInstallment((prev) =>
                  prev
                    ? {
                        ...prev,
                        allocated: true,
                        sisaPaketSetelah: allocRes.data?.sisa_paket_idr ?? prev.sisaPaketSetelah,
                      }
                    : prev
                );
                setFailedAllocation(null);
                setInstallmentRefreshKey((k) => k + 1);
              } else {
                toast.error('Alokasi cicilan gagal: ' + allocRes.error);
                setFailedAllocation({
                  installmentId: selectedInstallment.installmentId,
                  paymentId: newPaymentId,
                  amountIdr: selectedInstallment.amountIdr,
                  label: selectedInstallment.label,
                  error: allocRes.error || 'Gagal mengalokasikan cicilan',
                });
              }
            }
          }

          setClaimedInstallmentId(null);

          // Invoice & edukasi disusun dan dikirim SERVER dari data tercatat.
          await notifyAfterPayment();
        } else {
          // F2: Tandai / hapus klaim termin K3 pada tagihan pending/partial agar tidak terhitung ganda di AR aging.
          const isPendingOrPartial =
            pdata.status_pembayaran === 'pending' || pdata.status_pembayaran === 'partial';
          if (isPendingOrPartial && ((selectedInstallment && !selectedInstallment.allocated) || claimedInstallmentId)) {
            let targetPaymentId = result.data?.payment_id || result.data?.id || existingPayment?.id;
            if (!targetPaymentId) {
              const latestPay = await paymentService.getPaymentByVisitId(visitId);
              if (latestPay.success && latestPay.data?.id) {
                targetPaymentId = latestPay.data.id;
              }
            }
            if (targetPaymentId) {
              if (selectedInstallment && !selectedInstallment.allocated) {
                if (claimedInstallmentId && claimedInstallmentId !== selectedInstallment.installmentId) {
                  await cashierShiftService.klaimTerminTagihan({
                    paymentId: targetPaymentId,
                    installmentId: claimedInstallmentId,
                    amountIdr: 0,
                  });
                }
                const claimRes = await cashierShiftService.klaimTerminTagihan({
                  paymentId: targetPaymentId,
                  installmentId: selectedInstallment.installmentId,
                  amountIdr: selectedInstallment.amountIdr,
                });
                if (claimRes.success) {
                  setClaimedInstallmentId(selectedInstallment.installmentId);
                } else {
                  toast.warning('Tagihan tersimpan, namun penanda termin piutang gagal dicatat: ' + claimRes.error);
                }
              } else if (!selectedInstallment && claimedInstallmentId) {
                const clearRes = await cashierShiftService.klaimTerminTagihan({
                  paymentId: targetPaymentId,
                  installmentId: claimedInstallmentId,
                  amountIdr: 0,
                });
                if (clearRes.success) {
                  setClaimedInstallmentId(null);
                }
              }
            }
          } else if (pdata.status_pembayaran === 'cancelled') {
            setClaimedInstallmentId(null);
          }

          toast.success('Pembayaran berhasil disimpan!');
        }

        await loadData();
        setSaving(false);
        return; 
      } else {
        toast.error('Gagal menyimpan pembayaran: ' + result.error, 12000);
      }
    } catch (error) {
      toast.error('Terjadi kesalahan: ' + error.message);
    } finally {
      setSaving(false);
    }
  };

  // Invoice & edukasi WhatsApp disusun dan dikirim oleh SERVER (send-visit-notifications) dari data
  // tercatat: sekali per kunjungan, dan dicoba ulang otomatis bila WhatsApp sedang tidak tersambung.
  const NOTIF_LABEL = {
    sent: 'terkirim',
    deferred: 'akan dikirim otomatis begitu WhatsApp tersambung',
    skipped_no_consent: 'tidak dikirim — pasien tidak memberi izin WA',
    skipped_disabled: 'tidak dikirim — dinonaktifkan di Pengaturan',
    skipped_no_phone: 'tidak dikirim — pasien tidak punya nomor WA',
    skipped_no_template: 'tidak ada edukasi yang cocok untuk tindakan ini',
    skipped_plan: 'tidak tersedia di paket langganan klinik',
    failed: 'gagal dikirim',
  };

  const callVisitNotifications = async (extra = {}) => {
    const { data, error } = await supabase.functions.invoke('send-visit-notifications', { body: { visitId, ...extra } });
    if (error) throw error;
    if (data?.error) throw new Error(data.error);
    return data?.results || [];
  };

  const notifyAfterPayment = async () => {
    try {
      const results = await callVisitNotifications();
      for (const r of results) {
        if (r.status.startsWith('already_')) continue;
        const label = r.type === 'receipt' ? 'Invoice WhatsApp' : 'Edukasi perawatan';
        const text = `${label}: ${NOTIF_LABEL[r.status] || r.status}`;
        if (r.status === 'sent') toast.success(text);
        else if (r.status === 'failed') toast.warning(text + (r.detail ? ` (${r.detail})` : ''));
        else toast.info(text);
      }
    } catch (e) {
      console.error('Notifikasi WhatsApp:', e);
      toast.info('Invoice & edukasi akan dikirim otomatis oleh server (dijadwalkan ulang).');
    }
  };

  const handleResendWhatsApp = async () => {
    setSendingWA(true);
    try {
      const [r] = await callVisitNotifications({ resend: true });
      if (r?.status === 'sent') toast.success('Invoice berhasil dikirim ulang ke WhatsApp pasien!');
      else toast.warning('Invoice: ' + (NOTIF_LABEL[r?.status] || r?.status || 'tidak terkirim') + (r?.detail ? ` (${r.detail})` : ''));
    } catch (err) {
      console.error('Kirim ulang invoice gagal:', err);
      toast.error('Gagal mengirim ulang invoice: ' + err.message);
    } finally {
      setSendingWA(false);
      await loadData();
    }
  };

  const handlePrintInvoice = () => {
    const klinikInfo = buildReceiptClinicInfo(settings);

    const now = new Date();
    const waktuCetak = now.toLocaleString('id-ID', {
      day: '2-digit', month: '2-digit', year: 'numeric',
      hour: '2-digit', minute: '2-digit'
    });

    const formatRp = (val) => {
      const num = parseFloat(val) || 0;
      return num.toLocaleString('id-ID');
    };

    const tindakanRows = selectedTreatments.map((t, i) => `
      <tr>
        <td colspan="2">${i + 1}. ${esc(t.nama_treatment)}${t.tooth_number ? ' [No Gigi: ' + esc(t.tooth_number) + ']' : ''}</td>
      </tr>
      <tr>
        <td style="padding-left:16px;">${formatRp(t.harga_satuan)} X ${esc(t.quantity)}</td>
        <td style="text-align:right;">-0</td>
      </tr>
      <tr>
        <td></td>
        <td style="text-align:right;">${formatRp(t.subtotal)}</td>
      </tr>
    `).join('');

    const obatRows = selectedObat.map((o, i) => `
      <tr>
        <td colspan="2">${i + 1}. ${esc(o.nama_obat)}</td>
      </tr>
      <tr>
        <td style="padding-left:16px;">${formatRp(o.harga_satuan)} X ${esc(o.qty)}</td>
        <td style="text-align:right;">${formatRp(o.subtotal)}</td>
      </tr>
    `).join('');

    const { totalTreatment, totalObat, biayaTambahan, diskon, totalBayar } = calculateTotals();
    const jumlahBayarPrint = sudahDibayar + Number(paymentData.jumlah_bayar ?? 0);
    const kembalianPrint = paymentData.metode_pembayaran === 'cash' ? Math.max(0, jumlahBayarPrint - totalBayar) : 0;

    const html = `<!DOCTYPE html>
<html>
<head>
<meta charset="UTF-8"/>
<title>Kwitansi - ${esc(existingPayment?.invoice_number || '-')}</title>
<style>
  * { margin:0; padding:0; box-sizing:border-box; }
  body {
    font-family: 'Courier New', Courier, monospace;
    font-size: 10pt;
    width: 80mm;
    margin: 0 auto;
    padding: 4mm;
    color: #000;
  }
  .klinik-nama { font-size: 13pt; font-weight: bold; text-align: center; }
  .klinik-alamat { font-size: 8pt; text-align: center; color: #333; margin-bottom: 4px; }
  .top-info { display: flex; justify-content: space-between; font-size: 8pt; margin-bottom: 6px; }
  .separator { border: none; border-top: 1px dashed #000; margin: 6px 0; }
  .separator-solid { border: none; border-top: 2px solid #000; margin: 6px 0; }
  .judul { text-align: center; font-size: 11pt; font-weight: bold; margin: 6px 0; }
  .info-row { display: flex; justify-content: space-between; font-size: 9pt; margin: 2px 0; }
  .info-label { color: #333; }
  table.tindakan { width: 100%; border-collapse: collapse; font-size: 9pt; margin: 4px 0; }
  table.tindakan td { padding: 1px 0; }
  table.total { width: 100%; border-collapse: collapse; font-size: 9pt; }
  table.total td { padding: 2px 0; }
  .bold { font-weight: bold; }
  .total-row td { font-weight: bold; font-size: 10pt; border-top: 1px solid #000; padding-top: 3px; }
  .footer { text-align: center; font-size: 8pt; margin-top: 10px; color: #555; }
  @media print {
    @page { margin: 0; size: 80mm auto; }
    body { width: 72mm; }
  }
</style>
</head>
<body>
  <div class="klinik-nama">${esc(klinikInfo.nama)}</div>
  ${klinikInfo.alamat ? `<div class="klinik-alamat">${esc(klinikInfo.alamat)}</div>` : ''}
  <div class="top-info" style="margin-top:4px;">
    <span></span>
    <span>Phone : ${esc(klinikInfo.phone)}</span>
  </div>

  <hr class="separator-solid"/>
  <div class="judul">*** KWITANSI PEMBAYARAN ***</div>
  <hr class="separator-solid"/>

  <div class="info-row">
    <span class="info-label">Tgl : ${now.toLocaleDateString('id-ID', {day:'2-digit',month:'2-digit',year:'numeric'})} - No.Kwitansi : ${esc(existingPayment?.invoice_number || '-')}</span>
  </div>
  <div class="info-row">
    <span class="info-label">Waktu Cetak : ${esc(waktuCetak)}</span>
    <span>Kasir : ${esc(userProfile?.full_name || 'Admin')}</span>
  </div>
  <div class="info-row">
    <span class="info-label">Pelanggan : ${esc(visit?.patient?.no_rm)} - ${esc(visit?.patient?.nama_lengkap)}</span>
    <span>Jenis Pelanggan : ${esc(visit?.patient?.jaminan_kesehatan || 'NON-MEMBER')}</span>
  </div>
  <div class="info-row">
    <span class="info-label">Dokter : ${esc(visit?.dokter?.full_name || '-')}</span>
    <span>Kunjungan Berikutnya : 00-00-0000 00:00:00</span>
  </div>

  <hr class="separator-solid"/>
  <table class="tindakan">
    <thead>
      <tr>
        <td class="bold">Tindakan</td>
        <td class="bold" style="text-align:right;">Harga Satuan&nbsp;&nbsp;Diskon&nbsp;&nbsp;Total</td>
      </tr>
    </thead>
    <tbody>
      ${tindakanRows}
    </tbody>
  </table>

  ${selectedObat.length > 0 ? `
    <hr class="separator"/>
    <table class="tindakan">
      <thead>
        <tr>
          <td class="bold">Resep Obat</td>
          <td class="bold" style="text-align:right;">Harga Satuan&nbsp;&nbsp;Qty&nbsp;&nbsp;Total</td>
        </tr>
      </thead>
      <tbody>
        ${obatRows}
      </tbody>
    </table>
  ` : ''}

  <hr class="separator"/>

  ${biayaTambahan > 0 ? `
  <div class="info-row">
    <span class="info-label">${esc(paymentData.keterangan_tambahan || 'Biaya Tambahan')}</span>
    <span style="text-align:right;">${formatRp(biayaTambahan)}</span>
  </div>
  ${selectedInstallment ? `
  <div class="info-row">
    <span class="info-label">Cicilan: ${esc(selectedInstallment.label)}</span>
    <span style="text-align:right;">${formatRp(selectedInstallment.amountIdr)}</span>
  </div>
  <div class="info-row">
    <span class="info-label">Sisa Paket Rencana</span>
    <span style="text-align:right;">${formatRp(selectedInstallment.sisaPaketSetelah ?? 0)}</span>
  </div>
  ` : ''}
  <hr class="separator"/>
  ` : ''}

  <table class="total">
    <tr>
      <td class="bold">Subtotal :</td>
      <td style="text-align:right;" class="bold">${formatRp(totalTreatment + totalObat + biayaTambahan)}</td>
    </tr>
    <tr>
      <td>Administrasi :</td>
      <td style="text-align:right;">0</td>
    </tr>
    <tr class="total-row">
      <td>Total Akhir :</td>
      <td style="text-align:right;">${formatRp(totalBayar)}</td>
    </tr>
    <tr>
      <td>Pembayaran &gt; ${esc(paymentData.metode_pembayaran === 'cash' ? 'tunai' : paymentData.metode_pembayaran)}</td>
      <td style="text-align:right;">${formatRp(jumlahBayarPrint)}</td>
    </tr>
    <tr>
      <td class="bold">Kembalian :</td>
      <td style="text-align:right;" class="bold">${formatRp(kembalianPrint)}</td>
    </tr>
  </table>

  <hr class="separator-solid"/>
  <div style="font-size:9pt; margin: 4px 0;">Catatan Pemeriksaan :</div>
  <hr class="separator-solid"/>

  <div class="footer">Terima kasih atas kunjungan Anda</div>
</body>
</html>`;

    const win = window.open('', '_blank', 'width=400,height=700');
    win.document.write(html);
    win.document.close();
    win.focus();
    setTimeout(() => { win.print(); }, 500);
  };

  const formatCurrency = (amount) => {
    return new Intl.NumberFormat('id-ID', {
      style: 'currency',
      currency: 'IDR',
      minimumFractionDigits: 0,
    }).format(amount || 0);
  };

  const totals = calculateTotals();
  const filteredTreatments = allTreatments.filter(t =>
    t.nama_treatment?.toLowerCase().includes(searchTreatment.toLowerCase()) ||
    t.kode_treatment?.toLowerCase().includes(searchTreatment.toLowerCase())
  );

  const FieldError = ({ name }) =>
    formErrors[name] ? (
      <p className="text-red-500 text-xs mt-1.5 flex items-center gap-1">
        <AlertCircle size={12} /> {formErrors[name]}
      </p>
    ) : null;

  if (loading) {
    return (
      <div className="flex items-center justify-center h-full min-h-[400px]">
        <LoadingSpinner bentuk="halaman" />
      </div>
    );
  }

  if (!visit) {
    return (
      <div className="flex items-center justify-center h-full min-h-[400px]">
        <div className="text-center p-8">
          <AlertCircle size={48} className="text-red-500 mx-auto mb-4" />
          <h2 className="text-xl font-semibold text-gray-800 dark:text-gray-200 mb-2">Kunjungan Tidak Ditemukan</h2>
          <p className="text-gray-600 dark:text-gray-400 mb-4">Data kunjungan tidak dapat dimuat.</p>
          <button onClick={() => navigate(-1)} className="px-5 py-2.5 bg-gray-100 hover:bg-gray-200 dark:bg-gray-800 dark:hover:bg-gray-700 text-gray-800 dark:text-gray-200 rounded-xl font-semibold transition-colors">Kembali</button>
        </div>
      </div>
    );
  }

  const isAdmin = userProfile?.role === 'admin';

  if (isAdmin) {
    const { totalTreatment, totalObat, biayaTambahan, diskon, totalBayar } = calculateTotals();
    const jumlahBayarPrint = sudahDibayar + (parseFloat(paymentData.jumlah_bayar) || 0) || totalBayar;
    const kembalianPrint = paymentData.metode_pembayaran === 'cash' ? Math.max(0, jumlahBayarPrint - totalBayar) : 0;

    return (
      <div className="max-w-2xl mx-auto space-y-6">
        {/* Header */}
        <div className="flex items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <button 
              onClick={() => navigate(-1)}
              className="p-2 bg-white/50 dark:bg-gray-800/50 hover:bg-white dark:hover:bg-gray-800 rounded-xl transition-all shadow-sm"
            >
              <ChevronLeft className="w-5 h-5 text-gray-700 dark:text-gray-300" />
            </button>
            <div>
              <h1 className="text-[22px] md:text-[26px] font-medium leading-tight text-text-primary">Detail Transaksi</h1>
              <p className="text-sm text-gray-500 dark:text-gray-400">Mode Baca-Saja (Admin)</p>
            </div>
          </div>
          <button 
            onClick={handlePrintInvoice} 
            className="flex items-center gap-2 px-5 py-2.5 bg-[var(--color-accent)] text-white hover:bg-[var(--color-accent-secondary)] rounded-xl font-semibold transition-colors shadow-lg"
          >
            <Printer size={18} /> Cetak Kwitansi
          </button>
        </div>

        {/* Thermal Invoice Card */}
        <div className="glass-panel p-6 sm:p-8 rounded-2xl relative overflow-hidden bg-white dark:bg-[#141822]">
          {/* Aesthetic receipt top jagged border simulation */}
          <div className="absolute top-0 inset-x-0 h-1 bg-[repeating-linear-gradient(45deg,transparent,transparent_8px,var(--color-accent)_8px,var(--color-accent)_16px)] opacity-20" />
          
          <div className="text-center pb-6 border-b border-dashed border-gray-200 dark:border-gray-800 mt-2">
            <h2 className="text-xl font-semibold text-gray-900 dark:text-white tracking-wide">
              {settings.clinic_name || 'Dentiva Dental Clinic'}
            </h2>
            {settings.clinic_address?.trim() && (
              <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">{settings.clinic_address.trim()}</p>
            )}
            <p className="text-xs text-gray-500 dark:text-gray-400 mt-1 font-mono">Invoice: {existingPayment?.invoice_number || 'BELUM DIBAYAR'}</p>
            <div className="mt-3 inline-block">
              <span className={`px-3 py-1 rounded-full text-xs font-semibold ${
                paymentData.status_pembayaran === 'paid' 
                  ? 'bg-emerald-500/10 text-emerald-500 border border-emerald-500/20' 
                  : 'bg-amber-500/10 text-amber-500 border border-amber-500/20'
              }`}>
                {paymentData.status_pembayaran === 'paid' ? 'LUNAS' : paymentData.status_pembayaran === 'partial' ? 'SEBAGIAN' : 'PENDING'}
              </span>
            </div>
          </div>

          {/* Receipt Info Section */}
          <div className="py-6 border-b border-dashed border-gray-200 dark:border-gray-800 font-mono text-xs space-y-2 text-gray-600 dark:text-gray-300">
            <div className="flex justify-between">
              <span>No. RM:</span>
              <span className="font-semibold text-gray-900 dark:text-white">{visit?.patient?.no_rm}</span>
            </div>
            <div className="flex justify-between">
              <span>Nama Pasien:</span>
              <span className="font-semibold text-gray-900 dark:text-white">{visit?.patient?.nama_lengkap}</span>
            </div>
            <div className="flex justify-between">
              <span>Dokter Gigi:</span>
              <span className="font-semibold text-gray-900 dark:text-white">{visit?.dokter?.full_name || '-'}</span>
            </div>
            <div className="flex justify-between">
              <span>Tgl Kunjungan:</span>
              <span className="font-semibold text-gray-900 dark:text-white">
                {visit?.tanggal_kunjungan
                  ? parseDateLocal(visit.tanggal_kunjungan).toLocaleDateString('id-ID', { day:'2-digit', month:'long', year:'numeric' })
                  : '-'}
              </span>
            </div>
            <div className="flex justify-between">
              <span>Metode Pembayaran:</span>
              <span className="font-semibold uppercase text-gray-900 dark:text-white">{paymentData.metode_pembayaran || '-'}</span>
            </div>
          </div>

          {/* Items Section */}
          <div className="py-6 border-b border-dashed border-gray-200 dark:border-gray-800">
            <h4 className="text-xs font-mono font-semibold text-gray-400 mb-3 uppercase tracking-wider">Tindakan / Perawatan</h4>
            <div className="space-y-4">
              {selectedTreatments.map((t, idx) => (
                <div key={t._rowKey || t.id || idx} className="font-mono text-xs">
                  <div className="flex justify-between text-gray-900 dark:text-white font-medium">
                    <span>{idx + 1}. {t.nama_treatment}</span>
                    <span>{formatCurrency(t.subtotal)}</span>
                  </div>
                  <div className="text-xs text-gray-500 dark:text-gray-400 pl-4 mt-0.5 font-mono">
                    {t.quantity} x {formatCurrency(t.harga_satuan)}
                    {t.tooth_number ? ` (Gigi: ${t.tooth_number})` : ''}
                  </div>
                </div>
              ))}
            </div>
            
            {selectedObat.length > 0 && (
              <>
                <h4 className="text-xs font-mono font-semibold text-gray-400 mt-6 mb-3 uppercase tracking-wider">Resep Obat</h4>
                <div className="space-y-4">
                  {selectedObat.map((o, idx) => (
                    <div key={idx} className="font-mono text-xs">
                      <div className="flex justify-between text-gray-900 dark:text-white font-medium">
                        <span>{idx + 1}. {o.nama_obat}</span>
                        <span>{formatCurrency(o.subtotal)}</span>
                      </div>
                      <div className="text-xs text-gray-500 dark:text-gray-400 pl-4 mt-0.5 font-mono">
                        {o.qty} x {formatCurrency(o.harga_satuan)} ${o.dosis ? `[${o.dosis}, ${o.frekuensi}]` : ''}
                      </div>
                    </div>
                  ))}
                </div>
              </>
            )}
          </div>

          {/* Financial Breakdown */}
          <div className="pt-6 font-mono text-xs space-y-2.5">
            <div className="flex justify-between text-gray-600 dark:text-gray-300">
              <span>Total Perawatan:</span>
              <span>{formatCurrency(totalTreatment)}</span>
            </div>
            
            {totalObat > 0 && (
              <div className="flex justify-between text-gray-600 dark:text-gray-300">
                <span>Total Obat:</span>
                <span>{formatCurrency(totalObat)}</span>
              </div>
            )}
            
            {biayaTambahan > 0 && (
              <div className="flex justify-between text-gray-600 dark:text-gray-300">
                <span>{paymentData.keterangan_tambahan || 'Biaya Tambahan'}:</span>
                <span>{formatCurrency(biayaTambahan)}</span>
              </div>
            )}

            {diskon > 0 && (
              <div className="flex justify-between text-rose-500">
                <span>Diskon / Potongan:</span>
                <span>-{formatCurrency(diskon)}</span>
              </div>
            )}

            <div className="flex justify-between text-sm font-semibold text-gray-900 dark:text-white pt-3 border-t border-gray-100 dark:border-gray-800">
              <span>TOTAL BAYAR:</span>
              <span>{formatCurrency(totalBayar)}</span>
            </div>

            <div className="flex justify-between text-gray-600 dark:text-gray-300 pt-2">
              <span>Jumlah Diterima:</span>
              <span>{formatCurrency(jumlahBayarPrint)}</span>
            </div>

            <div className="flex justify-between text-gray-900 dark:text-white font-semibold">
              <span>Kembalian:</span>
              <span>{formatCurrency(kembalianPrint)}</span>
            </div>
          </div>

          {/* Aesthetic receipt bottom jagged border simulation */}
          <div className="absolute bottom-0 inset-x-0 h-1 bg-[repeating-linear-gradient(45deg,transparent,transparent_8px,var(--color-accent)_8px,var(--color-accent)_16px)] opacity-20" />
        </div>
      </div>
    );
  }

  const isLocked = existingPayment?.status_pembayaran === 'paid';
  const sisaTagihan = Math.max(0, calculateTotals().totalBayar - sudahDibayar);
  // Sama dengan aturan server: RM terkunci, atau kunjungan selesai yang daftarnya sudah dicatat dokter,
  // tidak boleh diubah kasir (server menolak 'Tindakan/obat kunjungan terkunci atau selesai').
  const visitRmTerkunci = visit?.is_locked === true;
  const visitSelesai = visit?.status === 'completed';
  const tindakanTerkunci = isLocked || visitRmTerkunci || (visitSelesai && jumlahAwal.tindakan > 0);
  const obatTerkunci = isLocked || visitRmTerkunci || (visitSelesai && jumlahAwal.obat > 0);

  return (
    <div className="max-w-5xl mx-auto space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 no-print">
        <div className="flex items-center gap-4">
          <button 
            onClick={() => navigate(-1)}
            className="p-2 bg-white/50 dark:bg-gray-800/50 hover:bg-white dark:hover:bg-gray-800 rounded-xl transition-all shadow-sm"
          >
            <ChevronLeft className="w-5 h-5 text-gray-700 dark:text-gray-300" />
          </button>
          <div className="flex items-center gap-3">
            <div>
              <h1 className="text-[22px] md:text-[26px] font-medium leading-tight text-text-primary">Form Pembayaran</h1>
              <p className="text-sm text-gray-500 dark:text-gray-400">
                {existingPayment ? `Invoice #${existingPayment.invoice_number}` : 'Buat transaksi baru'}
              </p>
            </div>
          </div>
        </div>
        <div className="flex flex-col sm:flex-row sm:items-center gap-2 w-full sm:w-auto">
          {existingPayment && (
            <button onClick={handlePrintInvoice} className="flex items-center justify-center gap-2 px-5 py-2.5 bg-gray-100 hover:bg-gray-200 dark:bg-gray-800 dark:hover:bg-gray-700 text-gray-700 dark:text-gray-300 rounded-xl font-semibold transition-colors shadow-sm w-full sm:w-auto">
              <Printer size={18} /> Cetak Invoice
            </button>
          )}
          {existingPayment && paymentData.status_pembayaran === 'paid' && (
            hasFeature('whatsapp_reminders') ? (
              <button 
                onClick={handleResendWhatsApp} 
                disabled={sendingWA} 
                className="flex items-center justify-center gap-2 px-5 py-2.5 bg-emerald-50 hover:bg-emerald-100 dark:bg-emerald-500/10 dark:hover:bg-emerald-500/20 text-emerald-600 dark:text-emerald-400 rounded-xl font-semibold transition-colors shadow-sm w-full sm:w-auto disabled:opacity-50"
              >
                <MessageSquare size={18} /> {sendingWA ? 'Mengirim...' : 'Kirim Ulang Invoice WA'}
              </button>
            ) : (
              <button 
                onClick={() => toast.showToast('Fitur WhatsApp Notifikasi terkunci. Upgrade ke Paket Pro/Enterprise untuk membuka fitur ini.', 'warning')}
                className="flex items-center justify-center gap-2 px-5 py-2.5 bg-gray-100 dark:bg-gray-800 text-gray-400 dark:text-gray-500 rounded-xl font-semibold transition-colors shadow-sm w-full sm:w-auto cursor-pointer"
                title="Fitur terkunci — Upgrade Paket Langganan"
              >
                <Lock size={16} className="text-amber-500" />
                <MessageSquare size={18} className="opacity-50" /> Kirim Invoice WA (Paket Pro)
              </button>
            )
          )}
        </div>
      </div>

      {!isLocked && (tindakanTerkunci || obatTerkunci) && (
        <div role="note" className="bg-sky-50 dark:bg-sky-900/20 border border-sky-200 dark:border-sky-800 rounded-xl p-4 flex items-center gap-3 no-print">
          <AlertCircle className="text-sky-600 dark:text-sky-400 shrink-0" size={20} />
          <p className="text-sky-800 dark:text-sky-300 text-sm">
            {visitRmTerkunci ? 'Rekam medis kunjungan ini sudah dikunci dokter. ' : 'Kunjungan ini sudah diselesaikan dokter. '}
            {tindakanTerkunci && obatTerkunci ? 'Daftar tindakan dan obat' : tindakanTerkunci ? 'Daftar tindakan' : 'Daftar obat'}
            {' '}mengikuti catatan dokter dan tidak dapat diubah di kasir. Bila ada yang keliru, minta dokter memperbaikinya.
          </p>
        </div>
      )}

      {isLocked && (
        <div className="bg-amber-100 dark:bg-amber-900/30 border border-amber-200 dark:border-amber-800 rounded-xl p-4 flex items-center gap-3 no-print">
          <AlertCircle className="text-amber-600 dark:text-amber-400" size={24} />
          <div>
            <h3 className="text-amber-800 dark:text-amber-300 font-semibold">Pembayaran Telah Dikunci</h3>
            <p className="text-amber-700 dark:text-amber-400 text-sm">Pembayaran ini sudah lunas. Form tidak dapat diubah lagi.</p>
          </div>
        </div>
      )}

      {/* Patient Info */}
      <div className="glass-panel p-6">
        <h3 className="font-semibold text-lg text-gray-900 dark:text-white mb-4 border-b border-gray-100 dark:border-gray-800 pb-2">Informasi Pasien</h3>
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4 text-sm">
          <div>
            <span className="text-gray-500 dark:text-gray-400 block mb-1">No. RM</span>
            <p className="font-semibold text-gray-900 dark:text-white">{visit?.patient?.no_rm}</p>
          </div>
          <div>
            <span className="text-gray-500 dark:text-gray-400 block mb-1">Nama</span>
            <p className="font-semibold text-gray-900 dark:text-white">{visit?.patient?.nama_lengkap}</p>
          </div>
          <div>
            <span className="text-gray-500 dark:text-gray-400 block mb-1">Tanggal Kunjungan</span>
            <p className="font-semibold text-gray-900 dark:text-white">
              {visit?.tanggal_kunjungan
                ? parseDateLocal(visit.tanggal_kunjungan).toLocaleDateString('id-ID', { day:'2-digit', month:'short', year:'numeric' })
                : '-'}
            </p>
          </div>
          <div>
            <span className="text-gray-500 dark:text-gray-400 block mb-1">Jaminan</span>
            <p className="font-semibold text-gray-900 dark:text-white">{visit?.patient?.jaminan_kesehatan || 'Umum'}</p>
          </div>
        </div>
      </div>

      {/* Panel Cicilan Pasien (khusus resepsionis, B3-4) */}
      {userProfile?.role === 'resepsionis' && (visit?.patient_id || visit?.patient?.id) && (
        <CashierInstallmentPanel
          patientId={visit?.patient_id || visit?.patient?.id}
          isPaymentLocked={isLocked}
          selectedInstallment={selectedInstallment}
          onSelectInstallment={handleSelectInstallment}
          onClearInstallment={handleClearInstallment}
          failedAllocation={failedAllocation}
          onRetryAllocation={handleRetryAllocation}
          retryingAllocation={retryingAllocation}
          refreshKey={installmentRefreshKey}
        />
      )}

      {/* Treatment List */}
      <div className="glass-panel p-6">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between mb-6 gap-4">
          <h3 className="font-semibold text-lg text-gray-900 dark:text-white">Daftar Perawatan</h3>
          {!tindakanTerkunci && (
            <button
              className="flex items-center justify-center gap-2 px-4 py-2 bg-[var(--color-accent)]/10 text-[var(--color-accent)] hover:bg-[var(--color-accent)]/20 rounded-xl font-semibold transition-colors text-sm w-full sm:w-auto no-print"
              onClick={() => setShowTreatmentSearch(!showTreatmentSearch)}
            >
              <Plus size={16} /> Tambah Perawatan
            </button>
          )}
        </div>

        {formErrors.treatments && (
          <div className="mb-4 p-4 bg-red-50 dark:bg-red-500/10 border-l-4 border-red-500 rounded-r-xl flex items-center gap-2 text-red-700 dark:text-red-400 text-sm no-print">
            <AlertCircle size={16} /> {formErrors.treatments}
          </div>
        )}

        {/* Search Dropdown */}
        {showTreatmentSearch && (
          <div className="mb-6 p-4 bg-gray-50/50 dark:bg-gray-800/30 rounded-xl border border-gray-100 dark:border-gray-800 no-print">
            <div className="relative mb-3">
              <input
                type="text"
                placeholder="Cari treatment..."
                value={searchTreatment}
                onChange={(e) => setSearchTreatment(e.target.value)}
                className="glass-input w-full pl-10 pr-4 py-2.5 rounded-xl text-sm"
                autoFocus
              />
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" size={18} />
            </div>
            <div className="max-h-56 overflow-y-auto space-y-2 pr-2">
              {filteredTreatments.length === 0 ? (
                <p className="text-center text-gray-500 dark:text-gray-400 py-4 text-sm">Tidak ada treatment ditemukan</p>
              ) : filteredTreatments.map(treatment => (
                <button
                  key={treatment.id}
                  className="w-full text-left p-3 bg-white dark:bg-gray-900 hover:bg-blue-50 dark:hover:bg-blue-900/30 rounded-xl border border-gray-100 dark:border-gray-800 transition-colors shadow-sm"
                  onClick={() => addTreatment(treatment)}
                >
                  <div className="flex justify-between items-center">
                    <div>
                      <p className="font-semibold text-sm text-gray-900 dark:text-white">{treatment.nama_treatment}</p>
                      <p className="text-xs text-gray-500 dark:text-gray-400">{treatment.kode_treatment}</p>
                    </div>
                    <p className="font-semibold text-[var(--color-accent)] text-sm">
                      {formatCurrency(treatment.harga_dasar)}
                    </p>
                  </div>
                </button>
              ))}
            </div>
          </div>
        )}

        {selectedTreatments.length === 0 ? (
          <div className="text-center py-10 border-2 border-dashed border-gray-200 dark:border-gray-800 rounded-xl">
            <p className="text-gray-500 dark:text-gray-400 text-sm">Belum ada perawatan dipilih</p>
          </div>
        ) : (
          <div className="overflow-x-auto rounded-xl border border-gray-100 dark:border-gray-800">
            <table className="w-full text-sm">
              <thead className="bg-gray-50/80 dark:bg-gray-800/50 border-b border-gray-100 dark:border-gray-800">
                <tr>
                  <th className="px-4 py-3 text-left font-semibold text-gray-700 dark:text-gray-300 text-xs">Perawatan</th>
                  <th className="px-4 py-3 text-left font-semibold text-gray-700 dark:text-gray-300 text-xs">Gigi</th>
                  <th className="px-4 py-3 text-center font-semibold text-gray-700 dark:text-gray-300 text-xs">Qty</th>
                  <th className="px-4 py-3 text-right font-semibold text-gray-700 dark:text-gray-300 text-xs">Harga</th>
                  <th className="px-4 py-3 text-right font-semibold text-gray-700 dark:text-gray-300 text-xs">Subtotal</th>
                  <th className="px-4 py-3 text-center font-semibold text-gray-700 dark:text-gray-300 text-xs no-print">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-50 dark:divide-gray-800/50">
                {selectedTreatments.map((treatment, index) => (
                  <tr key={treatment._rowKey || treatment.id || index} className="hover:bg-gray-50/50 dark:hover:bg-gray-800/20 transition-colors">
                    <td className="px-4 py-3 text-gray-900 dark:text-white font-medium">{treatment.nama_treatment}</td>
                    <td className="px-4 py-3">
                      <input
                        type="number"
                        min="1"
                        max="48"
                        value={treatment.tooth_number || ''}
                        onChange={(e) => updateTreatment(index, 'tooth_number', e.target.value ? parseInt(e.target.value) : null)}
                        disabled={tindakanTerkunci}
                        placeholder="No"
                        className="glass-input w-16 px-2 py-1.5 rounded-lg text-sm text-center no-print disabled:opacity-50 disabled:cursor-not-allowed"
                      />
                      <span className="hidden print:inline">{treatment.tooth_number || '-'}</span>
                    </td>
                    <td className="px-4 py-3 text-center">
                      <input
                        type="number"
                        min="1"
                        value={treatment.quantity}
                        onChange={(e) => updateTreatment(index, 'quantity', parseInt(e.target.value) || 1)}
                        disabled={tindakanTerkunci}
                        className="glass-input w-16 px-2 py-1.5 rounded-lg text-sm text-center no-print disabled:opacity-50 disabled:cursor-not-allowed"
                      />
                      <span className="hidden print:inline">{treatment.quantity}</span>
                    </td>
                    <td className="px-4 py-3 text-right">
                        <input
                          type="number"
                          value={treatment.harga_satuan}
                          onChange={(e) => updateTreatment(index, 'harga_satuan', parseFloat(e.target.value) || 0)}
                          disabled={tindakanTerkunci}
                          className="glass-input w-28 px-2 py-1.5 rounded-lg text-sm text-right no-print disabled:opacity-50 disabled:cursor-not-allowed"
                        />
                        <span className="hidden print:inline">{formatCurrency(treatment.harga_satuan)}</span>
                    </td>
                    <td className="px-4 py-3 text-right font-semibold text-gray-900 dark:text-white">
                      {formatCurrency(treatment.subtotal)}
                    </td>
                    <td className="px-4 py-3 text-center no-print">
                      {!tindakanTerkunci && (
                        <button
                          onClick={() => removeTreatment(treatment._rowKey || index)}
                          className="text-rose-500 hover:text-rose-700 hover:bg-rose-50 dark:hover:bg-rose-500/10 p-1.5 rounded-lg transition-colors inline-flex"
                        >
                          <Trash2 size={16} />
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Obat/Prescription List */}
      <div className="glass-panel p-6">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between mb-6 gap-4">
          <h3 className="font-semibold text-lg text-gray-900 dark:text-white">Resep Obat / Farmasi</h3>
          {!obatTerkunci && (
            <button
              type="button"
              className="flex items-center justify-center gap-2 px-4 py-2 bg-[var(--color-accent)]/10 text-[var(--color-accent)] hover:bg-[var(--color-accent)]/20 rounded-xl font-semibold transition-colors text-sm w-full sm:w-auto no-print"
              onClick={() => setShowObatSearch(!showObatSearch)}
            >
              <Plus size={16} /> Tambah Obat
            </button>
          )}
        </div>

        {/* Search Obat Dropdown */}
        {showObatSearch && (
          <div className="mb-6 p-4 bg-gray-50/50 dark:bg-gray-800/30 rounded-xl border border-gray-100 dark:border-gray-800 no-print">
            <div className="relative mb-3">
              <input
                type="text"
                placeholder="Cari obat..."
                value={searchObat}
                onChange={(e) => setSearchObat(e.target.value)}
                className="glass-input w-full pl-10 pr-4 py-2.5 rounded-xl text-sm"
                autoFocus
              />
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" size={18} />
            </div>
            <div className="max-h-56 overflow-y-auto space-y-2 pr-2">
              {allObat.filter(o => o.nama_obat?.toLowerCase().includes(searchObat.toLowerCase())).length === 0 ? (
                <p className="text-center text-gray-500 dark:text-gray-400 py-4 text-sm">Tidak ada obat ditemukan</p>
              ) : allObat.filter(o => o.nama_obat?.toLowerCase().includes(searchObat.toLowerCase())).map(obat => (
                <button
                  key={obat.id}
                  type="button"
                  className="w-full text-left p-3 bg-white dark:bg-gray-900 hover:bg-blue-50 dark:hover:bg-blue-900/30 rounded-xl border border-gray-100 dark:border-gray-800 transition-colors shadow-sm"
                  onClick={() => addObat(obat)}
                >
                  <div className="flex justify-between items-center">
                    <div>
                      <p className="font-semibold text-sm text-gray-900 dark:text-white">{obat.nama_obat}</p>
                      <p className="text-xs text-gray-500 dark:text-gray-400">Satuan: {obat.satuan} {obat.dosis_default ? `(${obat.dosis_default})` : ''}{teksStokObat(obat) ? ` • ${teksStokObat(obat)}` : ''}</p>
                    </div>
                    <p className="font-semibold text-[var(--color-accent)] text-sm">
                      {formatCurrency(obat.harga_satuan)}
                    </p>
                  </div>
                </button>
              ))}
            </div>
          </div>
        )}

        {resepLuar.length > 0 && (
          <div className="mb-4 p-4 rounded-xl border border-gray-200 dark:border-gray-800 bg-gray-50/60 dark:bg-gray-800/30" data-testid="resep-luar">
            <p className="text-xs font-semibold text-gray-600 dark:text-gray-300 mb-2">
              Resep luar stok (tidak ditagihkan, pasien menebus di luar klinik)
            </p>
            <ul className="space-y-1">
              {resepLuar.map((r) => (
                <li key={r.id} className="text-sm text-gray-700 dark:text-gray-200">
                  {r.nama_obat}
                  <span className="text-gray-500 dark:text-gray-400">
                    {' '}· {r.qty} {r.sediaan || ''}{r.frekuensi ? ` · ${r.frekuensi}` : ''}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        )}

        {selectedObat.length === 0 ? (
          <div className="text-center py-10 border-2 border-dashed border-gray-200 dark:border-gray-800 rounded-xl">
            <p className="text-gray-500 dark:text-gray-400 text-sm">{resepLuar.length > 0 ? 'Tidak ada obat dari stok klinik yang ditagihkan' : 'Belum ada obat yang diresepkan'}</p>
          </div>
        ) : (
          <div className="overflow-x-auto rounded-xl border border-gray-100 dark:border-gray-800">
            <table className="w-full text-sm">
              <thead className="bg-gray-50/80 dark:bg-gray-800/50 border-b border-gray-100 dark:border-gray-800">
                <tr>
                  <th className="px-4 py-3 text-left font-semibold text-gray-700 dark:text-gray-300 text-xs">Nama Obat</th>
                  <th className="px-4 py-3 text-center font-semibold text-gray-700 dark:text-gray-300 text-xs">Qty</th>
                  <th className="px-4 py-3 text-left font-semibold text-gray-700 dark:text-gray-300 text-xs">Dosis</th>
                  <th className="px-4 py-3 text-left font-semibold text-gray-700 dark:text-gray-300 text-xs">Frekuensi</th>
                  <th className="px-4 py-3 text-right font-semibold text-gray-700 dark:text-gray-300 text-xs">Harga</th>
                  <th className="px-4 py-3 text-right font-semibold text-gray-700 dark:text-gray-300 text-xs">Subtotal</th>
                  <th className="px-4 py-3 text-center font-semibold text-gray-700 dark:text-gray-300 text-xs no-print">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-50 dark:divide-gray-800/50">
                {selectedObat.map((obat, index) => (
                  <tr key={index} className="hover:bg-gray-50/50 dark:hover:bg-gray-800/20 transition-colors">
                    <td className="px-4 py-3 text-gray-900 dark:text-white font-medium">
                      {obat.nama_obat}
                      {!obatTerkunci && obat.status !== 'diberikan' && existingPayment?.status_pembayaran !== 'paid' && (() => {
                        const pesan = cekStokObat(allObat.find((o) => o.id === (obat.master_bahan_id || obat.obat_id)), obat.qty);
                        return pesan ? <span role="alert" className="block text-xs font-medium text-amber-700 dark:text-amber-400 no-print">{pesan}</span> : null;
                      })()}
                    </td>
                    <td className="px-4 py-3 text-center">
                      <input
                        type="number"
                        min="1"
                        value={obat.qty}
                        disabled={obatTerkunci}
                        onChange={(e) => updateObat(index, 'qty', parseInt(e.target.value) || 1)}
                        className="glass-input w-16 px-2 py-1.5 rounded-lg text-sm text-center no-print"
                      />
                      <span className="hidden print:inline">{obat.qty}</span>
                    </td>
                    <td className="px-4 py-3">
                      <input
                        type="text"
                        value={obat.dosis}
                        disabled={obatTerkunci}
                        onChange={(e) => updateObat(index, 'dosis', e.target.value)}
                        placeholder="1 tablet"
                        className="glass-input w-28 px-2 py-1.5 rounded-lg text-sm no-print"
                      />
                      <span className="hidden print:inline">{obat.dosis || '-'}</span>
                    </td>
                    <td className="px-4 py-3">
                      <input
                        type="text"
                        value={obat.frekuensi}
                        disabled={obatTerkunci}
                        onChange={(e) => updateObat(index, 'frekuensi', e.target.value)}
                        placeholder="3x sehari"
                        className="glass-input w-36 px-2 py-1.5 rounded-lg text-sm no-print"
                      />
                      <span className="hidden print:inline">{obat.frekuensi || '-'}</span>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <input
                        type="number"
                        value={obat.harga_satuan}
                        disabled={obatTerkunci}
                        onChange={(e) => updateObat(index, 'harga_satuan', parseFloat(e.target.value) || 0)}
                        className="glass-input w-24 px-2 py-1.5 rounded-lg text-sm text-right no-print disabled:opacity-50"
                      />
                      <span className="hidden print:inline">{formatCurrency(obat.harga_satuan)}</span>
                    </td>
                    <td className="px-4 py-3 text-right font-semibold text-gray-900 dark:text-white">
                      {formatCurrency(obat.subtotal)}
                    </td>
                    <td className="px-4 py-3 text-center no-print">
                      {!obatTerkunci && (
                        <button
                          type="button"
                          onClick={() => removeObat(index)}
                          className="text-rose-500 hover:text-rose-700 hover:bg-rose-50 dark:hover:bg-rose-500/10 p-1.5 rounded-lg transition-colors inline-flex"
                        >
                          <Trash2 size={16} />
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Payment Details */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 no-print">
        {/* Extra Charges */}
        <div className="glass-panel p-6">
          <h3 className="font-semibold text-lg text-gray-900 dark:text-white mb-6 border-b border-gray-100 dark:border-gray-800 pb-2">Biaya & Diskon</h3>
          <div className="space-y-5">
            <div>
              <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1.5">
                {selectedInstallment ? 'Biaya Tambahan Non-Cicilan (Rp)' : 'Biaya Tambahan (Rp)'}
              </label>
              <input
                type="number"
                min="0"
                value={otherExtraCost}
                onChange={(e) => {
                  const nextOther = parseFloat(e.target.value) || 0;
                  setOtherExtraCost(nextOther);
                  const merged = gabungBiayaTambahan(nextOther, otherExtraNote, selectedInstallment);
                  setPaymentData((prev) => ({
                    ...prev,
                    biaya_tambahan: merged.biaya_tambahan,
                    keterangan_tambahan: merged.keterangan_tambahan,
                  }));
                  if (formErrors.biaya_tambahan) setFormErrors(p => ({...p, biaya_tambahan: null}));
                }}
                disabled={isLocked}
                className={`glass-input w-full px-4 py-2.5 rounded-xl ${formErrors.biaya_tambahan ? 'border-red-500 ring-1 ring-red-500' : ''} disabled:opacity-50`}
              />
              {selectedInstallment && (
                <p className="text-xs text-teal-700 dark:text-teal-300 mt-1">
                  + Cicilan {formatCurrency(selectedInstallment.amountIdr)} = Total biaya tambahan {formatCurrency(paymentData.biaya_tambahan)}
                </p>
              )}
              <FieldError name="biaya_tambahan" />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1.5">
                {selectedInstallment ? 'Keterangan Biaya Tambahan Non-Cicilan' : 'Keterangan Biaya Tambahan'}
              </label>
              <input
                type="text"
                value={otherExtraNote}
                onChange={(e) => {
                  const nextNote = e.target.value;
                  setOtherExtraNote(nextNote);
                  const merged = gabungBiayaTambahan(otherExtraCost, nextNote, selectedInstallment);
                  setPaymentData((prev) => ({
                    ...prev,
                    biaya_tambahan: merged.biaya_tambahan,
                    keterangan_tambahan: merged.keterangan_tambahan,
                  }));
                }}
                placeholder="Opsional"
                disabled={isLocked}
                className="glass-input w-full px-4 py-2.5 rounded-xl disabled:opacity-50"
              />
              {selectedInstallment && (
                <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">
                  Keterangan tagihan: {paymentData.keterangan_tambahan}
                </p>
              )}
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1.5">Diskon (Rp)</label>
              <input
                type="number"
                min="0"
                value={paymentData.diskon}
                onChange={(e) => {
                  setPaymentData({...paymentData, diskon: parseFloat(e.target.value) || 0});
                  if (formErrors.diskon) setFormErrors(p => ({...p, diskon: null}));
                }}
                disabled={isLocked}
                className={`glass-input w-full px-4 py-2.5 rounded-xl ${formErrors.diskon ? 'border-red-500 ring-1 ring-red-500' : ''} disabled:opacity-50`}
              />
              <FieldError name="diskon" />
            </div>
            <div>
              {sudahDibayar > 0 && (
                <div className="mb-3 p-3 rounded-xl border border-amber-200 dark:border-amber-500/20 bg-amber-50 dark:bg-amber-500/10 text-sm text-amber-800 dark:text-amber-300 space-y-1">
                  <div className="flex justify-between"><span>Sudah dibayar:</span><span className="font-semibold">{formatCurrency(sudahDibayar)}</span></div>
                  <div className="flex justify-between"><span>Sisa tagihan:</span><span className="font-semibold">{formatCurrency(sisaTagihan)}</span></div>
                </div>
              )}
              <label htmlFor="uang-diterima" className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1.5">{sudahDibayar > 0 ? 'Uang Diterima Sekarang (Rp)' : 'Uang Diterima (Rp)'} <span className="text-gray-400 text-xs font-normal">{sudahDibayar > 0 ? '— di luar yang sudah dibayar' : '— untuk hitung kembalian'}</span></label>
              <input
                id="uang-diterima"
                type="number"
                min="0"
                value={paymentData.jumlah_bayar || ''}
                placeholder={String(sisaTagihan)}
                onChange={(e) => {
                  setPaymentData({...paymentData, jumlah_bayar: parseFloat(e.target.value) || 0});
                  if (formErrors.jumlah_bayar) setFormErrors(p => ({...p, jumlah_bayar: null}));
                }}
                disabled={isLocked}
                className={`glass-input w-full px-4 py-2.5 rounded-xl disabled:opacity-50 ${formErrors.jumlah_bayar ? 'border-red-500 ring-1 ring-red-500' : ''}`}
              />
              <FieldError name="jumlah_bayar" />
              {paymentData.metode_pembayaran === 'cash' && paymentData.jumlah_bayar > 0 && (
                <p className="text-sm text-emerald-600 dark:text-emerald-400 mt-2 font-semibold bg-emerald-50 dark:bg-emerald-500/10 p-2 rounded-lg inline-block">
                  Kembalian: {formatCurrency(Math.max(0, paymentData.jumlah_bayar - sisaTagihan))}
                </p>
              )}
            </div>
          </div>
        </div>

        {/* Payment Method & Summary */}
        <div className="glass-panel p-6">
          <h3 className="font-semibold text-lg text-gray-900 dark:text-white mb-6 border-b border-gray-100 dark:border-gray-800 pb-2">Metode & Status Pembayaran</h3>
          <div className="space-y-5">
            <div>
              <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1.5">Metode Pembayaran <span className="text-red-500">*</span></label>
              <select
                value={paymentData.metode_pembayaran}
                onChange={(e) => {
                  setPaymentData({...paymentData, metode_pembayaran: e.target.value});
                  if (formErrors.metode_pembayaran) setFormErrors(p => ({...p, metode_pembayaran: null}));
                }}
                disabled={isLocked}
                className={`glass-input w-full px-4 py-2.5 rounded-xl appearance-none ${formErrors.metode_pembayaran ? 'border-red-500 ring-1 ring-red-500' : ''} disabled:opacity-50`}
              >
                <option value="">-- Pilih Metode --</option>
                <option value="cash">Cash</option>
                <option value="qris">QRIS</option>
                <option value="transfer">Transfer Bank</option>
                <option value="debit">Debit Card</option>
                <option value="credit">Credit Card</option>
                <option value="insurance">Asuransi</option>
              </select>
              <FieldError name="metode_pembayaran" />
            </div>
            {paymentData.metode_pembayaran === 'qris' && <QrisPanel amount={paymentData.status_pembayaran === 'partial' && paymentData.jumlah_bayar > 0 ? paymentData.jumlah_bayar : sisaTagihan} />}
            <div>
              <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1.5">Status Pembayaran <span className="text-red-500">*</span></label>
              <select
                value={paymentData.status_pembayaran}
                onChange={(e) => {
                  setPaymentData({...paymentData, status_pembayaran: e.target.value});
                  if (formErrors.status_pembayaran) setFormErrors(p => ({...p, status_pembayaran: null}));
                }}
                disabled={isLocked}
                className={`glass-input w-full px-4 py-2.5 rounded-xl appearance-none ${formErrors.status_pembayaran ? 'border-red-500 ring-1 ring-red-500' : ''} disabled:opacity-50`}
              >
                <option value="">-- Pilih Status --</option>
                <option value="paid">Lunas</option>
                <option value="partial">Bayar Sebagian</option>
                <option value="pending">Belum lunas</option>
              </select>
              <FieldError name="status_pembayaran" />
            </div>

            {/* Total Summary */}
            <div className="pt-6 border-t border-gray-100 dark:border-gray-800 space-y-3 mt-8">
              <div className="flex justify-between text-sm">
                <span className="text-gray-600 dark:text-gray-400">Total Perawatan:</span>
                <span className="font-semibold text-gray-900 dark:text-white">{formatCurrency(totals.totalTreatment)}</span>
              </div>
              {totals.totalObat > 0 && (
                <div className="flex justify-between text-sm">
                  <span className="text-gray-600 dark:text-gray-400">Total Resep Obat:</span>
                  <span className="font-semibold text-gray-900 dark:text-white">{formatCurrency(totals.totalObat)}</span>
                </div>
              )}
              {totals.biayaTambahan > 0 && (
                <div className="flex justify-between text-sm">
                  <span className="text-gray-600 dark:text-gray-400">Biaya Tambahan:</span>
                  <span className="font-semibold text-gray-900 dark:text-white">{formatCurrency(totals.biayaTambahan)}</span>
                </div>
              )}
              {totals.diskon > 0 && (
                <div className="flex justify-between text-sm">
                  <span className="text-gray-600 dark:text-gray-400">Diskon:</span>
                  <span className="font-semibold text-rose-600 dark:text-rose-400">-{formatCurrency(totals.diskon)}</span>
                </div>
              )}
              <div className={`flex justify-between text-xl font-semibold pt-4 mt-2 border-t border-gray-100 dark:border-gray-800 ${totals.totalBayar < 0 ? 'text-rose-600 dark:text-rose-400' : 'text-emerald-600 dark:text-emerald-400'}`}>
                <span>TOTAL BAYAR:</span>
                <span>{formatCurrency(totals.totalBayar)}</span>
              </div>
              {formErrors.total && <FieldError name="total" />}
            </div>

            {/* Submit Button */}
            {!isLocked && (
              <div className="pt-6">
                <button
                  onClick={handleSavePayment}
                  disabled={saving}
                  className="w-full flex items-center justify-center gap-2 py-3.5 px-4 bg-[var(--color-accent)] hover:bg-[var(--color-accent-secondary)] text-white font-semibold rounded-xl transition-all shadow-sm active:scale-95 disabled:opacity-70 disabled:cursor-not-allowed"
                >
                  {saving ? (
                    <><div className="w-5 h-5 border-2 border-white border-t-transparent rounded-full animate-spin"></div> Menyimpan...</>
                  ) : (
                    <><Check size={20} /> Simpan Pembayaran</>
                  )}
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

export default PaymentForm;
