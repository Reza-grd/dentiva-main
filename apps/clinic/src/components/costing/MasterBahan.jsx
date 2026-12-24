import React, { useState, useEffect } from 'react';
import { Plus, Pencil, Trash2, CheckCircle, AlertCircle, Package, Layers } from 'lucide-react';
import LoadingSpinner from '../common/LoadingSpinner';
import { terjemahkanGalat } from '../../utils/galatDatabase';
import ConfirmDialog from '../common/ConfirmDialog';
import { useToast } from '../common/ToastNotification';
import { inventoryService } from '../../services/inventoryService';
import { supabase } from '../../services/supabase';
import KfaPicker from './KfaPicker';
import { stokBelumDihitung, stokDiBawahMinimum, teksStokBahan } from '../../utils/stokBahan';
import {
  SEDIAAN_OPTIONS,
  RUTE_OPTIONS,
  UNIT_DOSIS_OPTIONS,
  normalisasiAturanPakaiBawaan,
  validasiAturanPakaiBawaan,
} from '../../utils/aturanPakaiObat';

// Isian "Aturan pakai bawaan" (revisi pemilik 23 Des 2026): terisi otomatis di form resep saat obat dipilih.
const ATURAN_BAWAAN_KOSONG = {
  dosis_default: '',
  unit_dosis_default: '',
  sediaan_default: '',
  rute_default: '',
  frekuensi_default: '',
  aturan_tambahan_default: '',
  qty_default: '',
};
const aturanBawaanDari = (item) => ({
  dosis_default: item?.dosis_default || '',
  unit_dosis_default: item?.unit_dosis_default || '',
  sediaan_default: item?.sediaan_default || '',
  rute_default: item?.rute_default || '',
  frekuensi_default: item?.frekuensi_default || '',
  aturan_tambahan_default: item?.aturan_tambahan_default || '',
  qty_default: item?.qty_default ? String(item.qty_default) : '',
});

const MasterBahan = ({ onBerubah }) => {
  const toast = useToast();
  const [materials, setMaterials] = useState([]);
  const [deleteTargetId, setDeleteTargetId] = useState(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);
  const [success, setSuccess] = useState(null);

  const [showModal, setShowModal] = useState(false);
  const [editTarget, setEditTarget] = useState(null);
  
  const [formData, setFormData] = useState({
    kode_bahan: '',
    nama_bahan: '',
    kategori: '',
    satuan_dasar: '',
    satuan_beli: '',
    faktor_konversi: 1,
    stok_minimum: 0,
    supplier: '',
    is_active: true,
    kode_kfa: '',
    ...ATURAN_BAWAAN_KOSONG,
  });

  // Produk KFA yang dipilih di formulir; diverifikasi server setelah item disimpan.
  const [kfaSelected, setKfaSelected] = useState(null);

  const [showBatchModal, setShowBatchModal] = useState(false);
  const [selectedMaterial, setSelectedMaterial] = useState(null);
  const [batches, setBatches] = useState([]);
  const [batchLoading, setBatchLoading] = useState(false);

  useEffect(() => {
    loadData();
  }, []);

  const loadData = async () => {
    setLoading(true);
    setError(null);
    const res = await inventoryService.getMasterBahan();
    if (res.success) {
      setMaterials(res.data);
    } else {
      setError(res.error);
    }
    setLoading(false);
  };

  const handleSave = async () => {
    if (!formData.kode_bahan || !formData.nama_bahan || !formData.satuan_dasar) {
      setError('Kode, nama, dan satuan dasar wajib diisi');
      return;
    }
    const galatAturan = formData.kategori === 'Obat' ? validasiAturanPakaiBawaan(formData) : null;
    if (galatAturan) {
      setError(galatAturan);
      return;
    }
    setSaving(true);
    const payload = {
      ...formData,
      id: editTarget?.id,
      faktor_konversi: Number(formData.faktor_konversi) || 1,
      stok_minimum: Number(formData.stok_minimum) || 0,
      kode_kfa: formData.kode_kfa || null,
      // Aturan pakai bawaan hanya untuk obat; bahan lain disimpan tanpa bawaan.
      ...(formData.kategori === 'Obat'
        ? normalisasiAturanPakaiBawaan(formData)
        : normalisasiAturanPakaiBawaan(ATURAN_BAWAAN_KOSONG)),
    };

    const res = await inventoryService.upsertMasterBahan(payload);
    if (!res.success) {
      setError(res.error);
      setSaving(false);
      return;
    }

    let kfaWarning = null;
    if (kfaSelected) {
      const { data, error: fnError } = await supabase.functions.invoke('satusehat-kfa', {
        body: { action: 'verify', masterBahanId: res.data.id, kfaCode: kfaSelected.kfa_code },
      });
      if (fnError || data?.error) {
        const msg = data?.error || (await fnError?.context?.json?.().then((b) => b?.error).catch(() => null));
        kfaWarning = `Item tersimpan, tetapi kode KFA belum terverifikasi: ${msg || 'KFA SATUSEHAT tidak dapat dihubungi'}`;
      }
    }

    setSaving(false);
    closeModal();
    loadData();
    onBerubah?.();
    if (kfaWarning) setError(kfaWarning);
    else setSuccess('Master bahan berhasil disimpan');
  };

  const handleDelete = (id) => {
    setDeleteTargetId(id);
  };

  const confirmDelete = async () => {
    if (!deleteTargetId) return;
    const res = await inventoryService.deleteMasterBahan(deleteTargetId);
    if (res.success) {
      setSuccess('Bahan berhasil dihapus');
      onBerubah?.();
      loadData();
    } else {
      setError(res.error);
    }
  };

  const openAddModal = () => {
    setEditTarget(null);
    setFormData({
      kode_bahan: `BHN-${Date.now().toString().slice(-6)}`,
      nama_bahan: '',
      kategori: 'Consumable',
      satuan_dasar: 'pcs',
      satuan_beli: 'box',
      faktor_konversi: 1,
      stok_minimum: 5,
      supplier: '',
      is_active: true,
      kode_kfa: '',
      ...ATURAN_BAWAAN_KOSONG,
    });
    setError(null);
    setShowModal(true);
  };

  const openEditModal = (item) => {
    setEditTarget(item);
    setFormData({
      kode_bahan: item.kode_bahan,
      nama_bahan: item.nama_bahan,
      kategori: item.kategori || '',
      satuan_dasar: item.satuan_dasar,
      satuan_beli: item.satuan_beli || '',
      faktor_konversi: item.faktor_konversi,
      stok_minimum: item.stok_minimum,
      supplier: item.supplier || '',
      is_active: item.is_active,
      kode_kfa: item.kode_kfa || '',
      ...aturanBawaanDari(item),
    });
    setError(null);
    setShowModal(true);
  };

  const closeModal = () => {
    setShowModal(false);
    setEditTarget(null);
    setKfaSelected(null);
    setError(null);
  };

  const handleViewBatches = async (material) => {
    setSelectedMaterial(material);
    setShowBatchModal(true);
    setBatchLoading(true);
    const res = await inventoryService.getMaterialBatches(material.id);
    if (res.success) {
      setBatches(res.data);
    } else {
      toast.error(res.error || 'Gagal memuat riwayat batch bahan');
    }
    setBatchLoading(false);
  };

  const formatCurrency = (val) => new Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR', minimumFractionDigits: 0 }).format(val);

  if (loading && materials.length === 0) return <LoadingSpinner />;

  return (
    <div className="space-y-6">
      {error && !showModal && (
        <div className="bg-red-50 text-red-600 p-4 rounded-lg flex items-center gap-2">
          <AlertCircle size={20} />
          {terjemahkanGalat(error)}
        </div>
      )}
      {success && (
        <div className="bg-green-50 text-green-600 p-4 rounded-lg flex items-center gap-2">
          <CheckCircle size={20} />
          {success}
        </div>
      )}

      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <h3 className="text-lg font-semibold text-gray-800 dark:text-gray-100 flex items-center gap-2">
          <Package className="text-primary-600" />
          Master Bahan & Gudang
        </h3>
        <button
          onClick={openAddModal}
          className="flex items-center gap-2 px-4 py-2 bg-accent-primary text-white hover:opacity-90 transition-colors"
        >
          <Plus size={16} /> Tambah Bahan Baru
        </button>
      </div>

      <div className="bg-card rounded-xl shadow-sm border border-border overflow-hidden">
        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-gray-200 dark:divide-gray-700">
            <thead className="bg-gray-50 dark:bg-gray-900/50">
              <tr>
                <th className="px-4 py-3 text-left text-xs font-medium text-gray-500">Kode</th>
                <th className="px-4 py-3 text-left text-xs font-medium text-gray-500">Nama Bahan</th>
                <th className="px-4 py-3 text-left text-xs font-medium text-gray-500">Kategori</th>
                <th className="px-4 py-3 text-right text-xs font-medium text-gray-500">Stok (Satuan)</th>
                <th className="px-4 py-3 text-right text-xs font-medium text-gray-500">Hrg Rata2 (Dasar)</th>
                <th className="px-4 py-3 text-center text-xs font-medium text-gray-500">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-200 dark:divide-gray-700">
              {materials.length === 0 ? (
                <tr><td colSpan="6" className="px-4 py-8 text-center text-gray-500">Belum ada data bahan</td></tr>
              ) : (
                materials.map((m) => (
                  <tr key={m.id} className="hover:bg-gray-50 dark:hover:bg-gray-800/50">
                    <td className="px-4 py-3 text-sm text-gray-500 dark:text-gray-400 font-mono">{m.kode_bahan}</td>
                    <td className="px-4 py-3 text-sm font-medium text-gray-900 dark:text-white">
                      <div>{m.nama_bahan}</div>
                      {m.kode_kfa && (
                        <div className={`text-xs font-mono mt-0.5 ${m.kfa_verified_at ? 'text-emerald-600' : 'text-amber-600'}`}>
                          KFA {m.kode_kfa} · {m.kfa_verified_at ? 'terverifikasi' : 'belum terverifikasi'}
                        </div>
                      )}
                      {stokDiBawahMinimum(m) && (
                        <span className="mt-1 inline-flex px-1.5 py-0.5 rounded text-xs font-medium bg-red-100 text-red-700">
                          Stok menipis
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-sm text-gray-500 dark:text-gray-400">{m.kategori}</td>
                    <td className="px-4 py-3 text-sm text-right font-medium">
                      <span className={stokBelumDihitung(m) ? 'text-gray-500 dark:text-gray-400' : stokDiBawahMinimum(m) ? 'text-red-600' : 'text-gray-900 dark:text-gray-200'}>
                        {teksStokBahan(m)}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-sm text-gray-900 dark:text-gray-200 text-right">
                      {formatCurrency(m.harga_rata2)}
                    </td>
                    <td className="px-4 py-3 text-center">
                      <div className="flex justify-center gap-2">
                        <button 
                          onClick={() => handleViewBatches(m)}
                          title="Lihat Batch & Expired"
                          className="p-1.5 text-orange-600 hover:bg-orange-50 rounded-lg"
                        ><Layers size={16}/></button>
                        <button onClick={() => openEditModal(m)} className="p-1.5 text-[var(--color-accent)] hover:bg-[var(--color-accent)]/10 dark:hover:bg-[var(--color-accent)]/20 rounded-lg"><Pencil size={16}/></button>
                        <button onClick={() => handleDelete(m.id)} className="p-1.5 text-red-600 hover:bg-red-50 rounded-lg"><Trash2 size={16}/></button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Modal Add/Edit */}
      {showModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-gray-900/50 backdrop-blur-sm">
          <div className="bg-white dark:bg-gray-800 rounded-xl shadow-xl w-full max-w-2xl overflow-hidden max-h-[90vh] flex flex-col">
            <div className="px-6 py-4 border-b border-gray-200 dark:border-gray-700">
              <h3 className="text-lg font-semibold text-gray-900 dark:text-white">
                {editTarget ? 'Edit Master Bahan' : 'Tambah Master Bahan Baru'}
              </h3>
            </div>
            
            <div className="p-6 overflow-y-auto space-y-4">
              {error && <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700 dark:bg-red-500/10 dark:text-red-300">{terjemahkanGalat(error)}</p>}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">Kode Bahan *</label>
                  <input type="text" value={formData.kode_bahan} onChange={e => setFormData({...formData, kode_bahan: e.target.value})} className="w-full border rounded-lg px-3 py-2 dark:bg-gray-700 dark:border-gray-600 dark:text-white" />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">Kategori</label>
                  <select value={formData.kategori} onChange={e => setFormData({...formData, kategori: e.target.value})} className="w-full border rounded-lg px-3 py-2 dark:bg-gray-700 dark:border-gray-600 dark:text-white">
                    <option value="Consumable">Consumable (BHP)</option>
                    <option value="Obat">Obat</option>
                    <option value="Alat">Alat Sekali Pakai</option>
                  </select>
                </div>
                <div className="md:col-span-2">
                  <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">Nama Bahan *</label>
                  <input type="text" value={formData.nama_bahan} onChange={e => setFormData({...formData, nama_bahan: e.target.value})} className="w-full border rounded-lg px-3 py-2 dark:bg-gray-700 dark:border-gray-600 dark:text-white" />
                </div>
                
                {/* Konversi Satuan */}
                <div className="md:col-span-2 p-4 bg-gray-50 dark:bg-gray-900/50 rounded-lg space-y-3">
                  <h4 className="text-sm font-semibold text-gray-800 dark:text-gray-200">Konfigurasi Satuan (Pemakaian vs Pembelian)</h4>
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                    <div>
                      <label className="block text-xs text-gray-600 dark:text-gray-400 mb-1">Satuan Dasar (dipakai)</label>
                      <input type="text" placeholder="pcs, ml, gr..." value={formData.satuan_dasar} onChange={e => setFormData({...formData, satuan_dasar: e.target.value})} className="w-full border rounded-lg px-3 py-2 text-sm dark:bg-gray-700 dark:border-gray-600 dark:text-white" />
                    </div>
                    <div>
                      <label className="block text-xs text-gray-600 dark:text-gray-400 mb-1">Satuan Beli (kulakan)</label>
                      <input type="text" placeholder="box, botol, karton..." value={formData.satuan_beli} onChange={e => setFormData({...formData, satuan_beli: e.target.value})} className="w-full border rounded-lg px-3 py-2 text-sm dark:bg-gray-700 dark:border-gray-600 dark:text-white" />
                    </div>
                    <div>
                      <label className="block text-xs text-gray-600 dark:text-gray-400 mb-1">Faktor Konversi</label>
                      <input type="number" min="0.001" step="any" value={formData.faktor_konversi} onChange={e => setFormData({...formData, faktor_konversi: e.target.value})} className="w-full border rounded-lg px-3 py-2 text-sm dark:bg-gray-700 dark:border-gray-600 dark:text-white" />
                    </div>
                  </div>
                  <p className="text-xs text-gray-500 italic">Rumus: 1 {formData.satuan_beli || 'Satuan Beli'} = {formData.faktor_konversi || 1} {formData.satuan_dasar || 'Satuan Dasar'}. Saat treatment berlangsung, yang dikurangi adalah Satuan Dasar.</p>
                </div>

                 <div>
                  <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">Ambang Stok Minimum (Alert)</label>
                  <input type="number" value={formData.stok_minimum} onChange={e => setFormData({...formData, stok_minimum: e.target.value})} className="w-full border rounded-lg px-3 py-2 dark:bg-gray-700 dark:border-gray-600 dark:text-white" />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">Supplier / Merek</label>
                  <input type="text" value={formData.supplier} onChange={e => setFormData({...formData, supplier: e.target.value})} className="w-full border rounded-lg px-3 py-2 dark:bg-gray-700 dark:border-gray-600 dark:text-white" />
                </div>
                {formData.kategori === 'Obat' && (
                  <div className="md:col-span-2 p-4 bg-gray-50 dark:bg-gray-900/50 rounded-lg space-y-3">
                    <div>
                      <h4 className="text-sm font-semibold text-gray-800 dark:text-gray-200">Aturan Pakai Bawaan (Resep)</h4>
                      <p className="text-xs text-gray-500 mt-0.5">
                        Terisi otomatis saat dokter memilih obat ini di resep, dan tetap bisa diubah dokter. Kosongkan bila tidak perlu.
                      </p>
                    </div>
                    <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                      <div>
                        <label htmlFor="mb-dosis" className="block text-xs font-medium text-gray-500 mb-1">Dosis</label>
                        <input id="mb-dosis" type="text" placeholder="500" value={formData.dosis_default} onChange={e => setFormData({...formData, dosis_default: e.target.value})} className="w-full border rounded-lg px-3 py-2 text-sm dark:bg-gray-700 dark:border-gray-600 dark:text-white" />
                      </div>
                      <div>
                        <label htmlFor="mb-unit-dosis" className="block text-xs font-medium text-gray-500 mb-1">Satuan Dosis</label>
                        <select id="mb-unit-dosis" value={formData.unit_dosis_default} onChange={e => setFormData({...formData, unit_dosis_default: e.target.value})} className="w-full border rounded-lg px-3 py-2 text-sm dark:bg-gray-700 dark:border-gray-600 dark:text-white">
                          <option value="">—</option>
                          {UNIT_DOSIS_OPTIONS.map((opt) => <option key={opt} value={opt}>{opt}</option>)}
                        </select>
                      </div>
                      <div>
                        <label htmlFor="mb-sediaan" className="block text-xs font-medium text-gray-500 mb-1">Sediaan</label>
                        <select id="mb-sediaan" value={formData.sediaan_default} onChange={e => setFormData({...formData, sediaan_default: e.target.value})} className="w-full border rounded-lg px-3 py-2 text-sm dark:bg-gray-700 dark:border-gray-600 dark:text-white">
                          <option value="">—</option>
                          {SEDIAAN_OPTIONS.map((opt) => <option key={opt} value={opt}>{opt}</option>)}
                        </select>
                      </div>
                      <div>
                        <label htmlFor="mb-rute" className="block text-xs font-medium text-gray-500 mb-1">Rute</label>
                        <select id="mb-rute" value={formData.rute_default} onChange={e => setFormData({...formData, rute_default: e.target.value})} className="w-full border rounded-lg px-3 py-2 text-sm dark:bg-gray-700 dark:border-gray-600 dark:text-white">
                          <option value="">—</option>
                          {RUTE_OPTIONS.map((opt) => <option key={opt} value={opt}>{opt}</option>)}
                        </select>
                      </div>
                      <div>
                        <label htmlFor="mb-frekuensi" className="block text-xs font-medium text-gray-500 mb-1">Aturan Minum</label>
                        <input id="mb-frekuensi" type="text" placeholder="3×1" value={formData.frekuensi_default} onChange={e => setFormData({...formData, frekuensi_default: e.target.value})} className="w-full border rounded-lg px-3 py-2 text-sm dark:bg-gray-700 dark:border-gray-600 dark:text-white" />
                      </div>
                      <div>
                        <label htmlFor="mb-qty" className="block text-xs font-medium text-gray-500 mb-1">Jumlah</label>
                        <input id="mb-qty" type="number" min="1" max="999" step="1" placeholder="10" value={formData.qty_default} onChange={e => setFormData({...formData, qty_default: e.target.value})} className="w-full border rounded-lg px-3 py-2 text-sm dark:bg-gray-700 dark:border-gray-600 dark:text-white" />
                      </div>
                      <div className="col-span-2">
                        <label htmlFor="mb-aturan" className="block text-xs font-medium text-gray-500 mb-1">Aturan Tambahan</label>
                        <input id="mb-aturan" type="text" placeholder="Sesudah makan, habiskan" value={formData.aturan_tambahan_default} onChange={e => setFormData({...formData, aturan_tambahan_default: e.target.value})} className="w-full border rounded-lg px-3 py-2 text-sm dark:bg-gray-700 dark:border-gray-600 dark:text-white" />
                      </div>
                    </div>
                  </div>
                )}
                <div className="md:col-span-2">
                  <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
                    Kode KFA SatuSehat (Kamus Farmasi dan Alat Kesehatan)
                  </label>
                  <KfaPicker
                    value={editTarget && formData.kode_kfa === editTarget.kode_kfa ? editTarget : { kode_kfa: formData.kode_kfa }}
                    selected={kfaSelected}
                    defaultKeyword={formData.nama_bahan}
                    onSelect={(item) => {
                      setKfaSelected(item);
                      setFormData((f) => ({ ...f, kode_kfa: item.kfa_code }));
                    }}
                    onClear={() => {
                      setKfaSelected(null);
                      setFormData((f) => ({ ...f, kode_kfa: '' }));
                    }}
                  />
                  <p className="text-xs text-gray-500 mt-1">
                    Wajib untuk obat yang diresepkan: hanya kode yang terverifikasi dari KFA SATUSEHAT yang dikirim sebagai e-resep.
                  </p>
                </div>
                <div className="md:col-span-2 flex items-center gap-2 mt-2">
                  <input type="checkbox" id="is_active" checked={formData.is_active} onChange={e => setFormData({...formData, is_active: e.target.checked})} className="w-4 h-4 rounded text-primary-600" />
                  <label htmlFor="is_active" className="text-sm font-medium text-gray-700 dark:text-gray-300">Item Aktif</label>
                </div>
              </div>
            </div>

            <div className="px-6 py-4 border-t border-gray-200 dark:border-gray-700 flex justify-end gap-3 bg-gray-50 dark:bg-gray-900/50">
              <button onClick={closeModal} className="px-4 py-2 border rounded-lg text-sm hover:bg-gray-100 dark:border-gray-600 dark:text-gray-300 dark:hover:bg-gray-700">Batal</button>
              <button onClick={handleSave} disabled={saving} className="px-4 py-2 bg-primary-600 text-white rounded-lg text-sm hover:bg-primary-700 disabled:opacity-50">
                {saving ? 'Menyimpan...' : 'Simpan'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal Batches / Kadaluarsa */}
      {showBatchModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-gray-900/50 backdrop-blur-sm">
          <div className="bg-white dark:bg-gray-800 rounded-xl shadow-xl w-full max-w-2xl overflow-hidden flex flex-col">
            <div className="px-6 py-4 border-b border-gray-200 dark:border-gray-700 flex justify-between items-center">
              <h3 className="text-lg font-semibold text-gray-900 dark:text-white flex items-center gap-2">
                <Layers className="text-primary-600" /> 
                Info Batch & Kadaluarsa
              </h3>
              <button onClick={() => setShowBatchModal(false)} className="text-gray-400 hover:text-gray-600">&times;</button>
            </div>
            
            <div className="p-6 bg-gray-50 dark:bg-gray-900/20">
              <div className="mb-4">
                <p className="text-sm text-gray-500">Bahan: <span className="font-semibold text-gray-900 dark:text-gray-100">{selectedMaterial?.nama_bahan}</span></p>
                <p className="text-xs text-gray-400">Total Stok Sistem: {teksStokBahan(selectedMaterial)}</p>
              </div>

              {batchLoading ? (
                <div className="py-8 text-center"><LoadingSpinner /></div>
              ) : (
                <div className="bg-white dark:bg-gray-800 border rounded-lg overflow-hidden">
                  <table className="min-w-full divide-y divide-gray-200 dark:divide-gray-700">
                    <thead className="bg-gray-50 dark:bg-gray-900/50">
                      <tr>
                        <th className="px-4 py-2 text-left text-xs font-medium text-gray-500">No. Batch</th>
                        <th className="px-4 py-2 text-left text-xs font-medium text-gray-500">Tgl Masuk</th>
                        <th className="px-4 py-2 text-left text-xs font-medium text-gray-500">Expired</th>
                        <th className="px-4 py-2 text-right text-xs font-medium text-gray-500">Qty (Sisa/Awal)</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-200 dark:divide-gray-700">
                      {batches.length === 0 ? (
                        <tr><td colSpan="4" className="px-4 py-6 text-center text-sm text-gray-500">Belum ada catatan batch spesifik.</td></tr>
                      ) : (
                        batches.map(b => (
                          <tr key={b.id}>
                            <td className="px-4 py-2 text-sm font-mono text-gray-900 dark:text-gray-300">{b.no_batch}</td>
                            <td className="px-4 py-2 text-sm text-gray-500 dark:text-gray-400">{new Date(b.tanggal_masuk).toLocaleDateString('id-ID')}</td>
                            <td className="px-4 py-2 text-sm text-gray-500 dark:text-gray-400">
                              <span className={new Date(b.tanggal_kadaluarsa) < new Date() ? 'text-red-600 font-medium' : ''}>
                                {b.tanggal_kadaluarsa ? new Date(b.tanggal_kadaluarsa).toLocaleDateString('id-ID') : '-'}
                              </span>
                            </td>
                            <td className="px-4 py-2 text-sm text-right text-gray-900 dark:text-gray-300">
                              {b.qty_sisa} / {b.qty_awal}
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
            
            <div className="px-6 py-4 border-t border-gray-200 dark:border-gray-700 flex justify-end">
              <button onClick={() => setShowBatchModal(false)} className="px-4 py-2 bg-gray-100 hover:bg-gray-200 text-gray-800 rounded-lg text-sm font-medium dark:bg-gray-700 dark:text-gray-200 dark:hover:bg-gray-600">Tutup</button>
            </div>
          </div>
        </div>
      )}

      <ConfirmDialog
        isOpen={Boolean(deleteTargetId)}
        onClose={() => setDeleteTargetId(null)}
        onConfirm={confirmDelete}
        title="Hapus Master Bahan?"
        message="Yakin ingin menghapus master bahan ini? Data tidak bisa dihapus jika sudah memiliki riwayat stok."
        confirmText="Ya, Hapus"
        type="danger"
      />
    </div>
  );
};

export default MasterBahan;
