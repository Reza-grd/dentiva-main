import { useToast } from '../common/ToastNotification';
import React, { useState, useEffect } from 'react';
import { Plus, Edit2, Trash2, Search, Package } from 'lucide-react';
import LoadingSpinner from '../common/LoadingSpinner';
import ConfirmDialog from '../common/ConfirmDialog';
import { treatmentService } from '../../services/treatmentService';
import ICD9CMPicker from '../common/ICD9CMPicker';
import { TREATMENT_TEMPLATES } from '../../data/treatmentTemplates';
import StatCard from '../ui/StatCard';

const TreatmentMaster = () => {
  const toast = useToast();
  const [treatments, setTreatments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [showModal, setShowModal] = useState(false);
  const [editingTreatment, setEditingTreatment] = useState(null);
  const [formData, setFormData] = useState({
    kode_treatment: '',
    nama_treatment: '',
    harga_dasar: '',
    kategori: '',
    deskripsi: '',
    kode_icd9cm: '',
    kode_snomed_ct: ''
  });

  useEffect(() => {
    loadTreatments();
  }, []);

  const loadTreatments = async () => {
    setLoading(true);
    const { success, data } = await treatmentService.getAllTreatments();
    if (success) {
      setTreatments(data || []);
    }
    setLoading(false);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    
    // Validasi form
    const errors = [];
    if (!formData.kode_treatment?.trim()) errors.push('Kode treatment wajib diisi');
    if (!formData.nama_treatment?.trim()) errors.push('Nama treatment wajib diisi');
    if (!formData.harga_dasar || parseFloat(formData.harga_dasar) < 0) errors.push('Harga dasar harus diisi dan tidak boleh negatif');
    if (errors.length > 0) {
      toast.error(errors.join('. '));
      return;
    }

    const treatmentData = {
      ...formData,
      harga_dasar: parseFloat(formData.harga_dasar)
    };

    let result;
    if (editingTreatment) {
      result = await treatmentService.updateTreatment(editingTreatment.id, treatmentData);
    } else {
      result = await treatmentService.createTreatment(treatmentData);
    }

    if (result.success) {
      toast.success(editingTreatment ? 'Treatment berhasil diupdate!' : 'Treatment berhasil ditambahkan!');
      loadTreatments();
      closeModal();
    } else {
      toast.error(result.error || 'Gagal menyimpan treatment');
    }
  };

  const [importing, setImporting] = useState(false);
  const [confirmAction, setConfirmAction] = useState(null); // { type: 'import' } | { type: 'delete', id }

  const handleImportTemplates = () => {
    setConfirmAction({ type: 'import' });
  };

  const executeImportTemplates = async () => {
    setImporting(true);
    const res = await treatmentService.importTemplates(TREATMENT_TEMPLATES, treatments.map(t => t.kode_treatment));
    setImporting(false);
    if (!res.success) return toast.error('Gagal impor: ' + res.error);
    toast.success(res.inserted ? `${res.inserted} tarif standar ditambahkan. Sesuaikan harganya.` : 'Semua tarif standar sudah ada.');
    loadTreatments();
  };

  const withoutIcd9 = treatments.filter(t => t.is_active !== false && !t.kode_icd9cm).length;

  const handleEdit = (treatment) => {
    setEditingTreatment(treatment);
    setFormData({
      kode_treatment: treatment.kode_treatment,
      nama_treatment: treatment.nama_treatment,
      harga_dasar: treatment.harga_dasar.toString(),
      kategori: treatment.kategori || '',
      deskripsi: treatment.deskripsi || '',
      kode_icd9cm: treatment.kode_icd9cm || '',
      kode_snomed_ct: treatment.kode_snomed_ct || ''
    });
    setShowModal(true);
  };

  const handleDelete = (id) => {
    setConfirmAction({ type: 'delete', id });
  };

  const executeDelete = async (id) => {
    const { success } = await treatmentService.deleteTreatment(id);
    if (success) {
      toast.success('Treatment berhasil dihapus!');
      loadTreatments();
    } else {
      toast.error('Gagal menghapus treatment');
    }
  };

  const closeModal = () => {
    setShowModal(false);
    setEditingTreatment(null);
    setFormData({
      kode_treatment: '',
      nama_treatment: '',
      harga_dasar: '',
      kategori: '',
      deskripsi: '',
      kode_icd9cm: '',
      kode_snomed_ct: ''
    });
  };

  const formatCurrency = (amount) => {
    return new Intl.NumberFormat('id-ID', {
      style: 'currency',
      currency: 'IDR',
      minimumFractionDigits: 0
    }).format(amount || 0);
  };

  const filteredTreatments = treatments.filter(t =>
    t.nama_treatment.toLowerCase().includes(searchTerm.toLowerCase()) ||
    t.kode_treatment.toLowerCase().includes(searchTerm.toLowerCase())
  );

  const categories = ['Pemeriksaan', 'Perawatan', 'Bedah', 'Ortodonti', 'Prostodonti', 'Estetik', 'Lainnya'];

  return (
    <div className="max-w-7xl mx-auto">
      {/* Header */}
      <div className="mb-8">
        <h1 className="text-[22px] md:text-[26px] font-medium leading-tight text-text-primary">Master Treatment</h1>
        <p className="text-gray-600">Kelola daftar perawatan dan harga</p>
      </div>

      {/* Actions Bar */}
      <div className="card mb-6">
        <div className="flex flex-col md:flex-row gap-4 justify-between items-center">
          <div className="relative flex-1 w-full md:max-w-md">
            <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 text-gray-400" size={20} />
            <input
              type="text"
              placeholder="Cari treatment..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="input-field pl-10"
            />
          </div>
          <div className="flex gap-2 w-full md:w-auto">
            <button
              onClick={handleImportTemplates}
              disabled={importing}
              className="btn btn-secondary w-full md:w-auto"
              title="Tambahkan daftar tindakan gigi umum lengkap dengan kode ICD-9-CM"
            >
              {importing ? 'Mengimpor…' : 'Impor tarif standar'}
            </button>
            <button
              onClick={() => setShowModal(true)}
              className="btn btn-primary w-full md:w-auto"
            >
              <Plus size={20} />
              Tambah Treatment
            </button>
          </div>
        </div>
      </div>

      {withoutIcd9 > 0 && (
        <div className="mb-6 rounded-xl border border-amber-200 bg-amber-50 dark:bg-amber-950/30 dark:border-amber-900 p-4 text-sm text-amber-800 dark:text-amber-300">
          <strong>{withoutIcd9} tindakan belum memiliki kode ICD-9-CM.</strong> Tindakan tanpa kode tidak akan terkirim ke
          SATUSEHAT sebagai Procedure. Edit tindakan lalu pilih kodenya (pemeriksaan/konsultasi dan estetik memang tidak punya kode).
        </div>
      )}

      {/* Statistics */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-6">
        <StatCard label="Total Treatment" value={treatments.length} />

        <StatCard label="Harga Rata-rata" value={formatCurrency(treatments.reduce((sum, t) => sum + t.harga_dasar, 0) / (treatments.length || 1))} />

        <StatCard label="Harga Tertinggi" value={formatCurrency(Math.max(...treatments.map(t => t.harga_dasar), 0))} />
      </div>

      {/* Treatment List */}
      <div className="card">
        <h2 className="text-xl font-semibold mb-4">Daftar Treatment</h2>
        {loading ? (
          <LoadingSpinner />
        ) : filteredTreatments.length === 0 ? (
          <div className="keadaan-kosong text-center py-12">
            <Package size={48} className="mx-auto text-gray-400 mb-4" />
            <p className="text-gray-600">Tidak ada treatment yang ditemukan</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="table">
              <thead className="table-header">
                <tr>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500">Kode</th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500">Nama Treatment</th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500">Kategori</th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500">ICD-9 / SNOMED</th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500">Harga</th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500">Aksi</th>
                </tr>
              </thead>
              <tbody className="bg-white divide-y divide-gray-200">
                {filteredTreatments.map((treatment) => (
                  <tr key={treatment.id} className="hover:bg-gray-50">
                    <td className="table-cell font-mono text-sm text-primary-600">
                      {treatment.kode_treatment}
                    </td>
                    <td className="table-cell">
                      <div className="font-semibold text-gray-900">{treatment.nama_treatment}</div>
                      {treatment.deskripsi && (
                        <div className="text-sm text-gray-500 mt-1">{treatment.deskripsi}</div>
                      )}
                    </td>
                    <td className="table-cell">
                      <span className="px-2 py-1 text-xs font-semibold rounded-full bg-blue-100 text-blue-800">
                        {treatment.kategori || 'Lainnya'}
                      </span>
                    </td>
                    <td className="table-cell text-xs">
                      <div>ICD-9: <span className="font-mono font-semibold text-gray-700">{treatment.kode_icd9cm || '-'}</span></div>
                      <div className="mt-1">SNOMED: <span className="font-mono font-semibold text-gray-700">{treatment.kode_snomed_ct || '-'}</span></div>
                    </td>
                    <td className="table-cell font-semibold text-green-600">
                      {formatCurrency(treatment.harga_dasar)}
                    </td>
                    <td className="table-cell">
                      <div className="flex gap-2">
                        <button
                          onClick={() => handleEdit(treatment)}
                          className="p-2 text-[var(--color-accent)] hover:bg-[var(--color-accent)]/10 dark:hover:bg-[var(--color-accent)]/20 rounded-lg transition-colors"
                          title="Edit"
                        >
                          <Edit2 size={18} />
                        </button>
                        <button
                          onClick={() => handleDelete(treatment.id)}
                          className="p-2 text-red-600 hover:bg-red-50 rounded-lg transition-colors"
                          title="Hapus"
                        >
                          <Trash2 size={18} />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Modal Form */}
      {showModal && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-lg shadow-xl max-w-2xl w-full max-h-[90vh] overflow-y-auto">
            <div className="p-6">
              <h2 className="text-2xl font-semibold mb-6">
                {editingTreatment ? 'Edit Treatment' : 'Tambah Treatment Baru'}
              </h2>

              <form onSubmit={handleSubmit} className="space-y-4">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">
                      Kode Treatment *
                    </label>
                    <input
                      type="text"
                      required
                      value={formData.kode_treatment}
                      onChange={(e) => setFormData({ ...formData, kode_treatment: e.target.value })}
                      className="input-field"
                      placeholder="e.g., TRT001"
                    />
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">
                      Kategori *
                    </label>
                    <select
                      required
                      value={formData.kategori}
                      onChange={(e) => setFormData({ ...formData, kategori: e.target.value })}
                      className="input-field"
                    >
                      <option value="">Pilih Kategori</option>
                      {categories.map((cat) => (
                        <option key={cat} value={cat}>{cat}</option>
                      ))}
                    </select>
                  </div>
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    Nama Treatment *
                  </label>
                  <input
                    type="text"
                    required
                    value={formData.nama_treatment}
                    onChange={(e) => setFormData({ ...formData, nama_treatment: e.target.value })}
                    className="input-field"
                    placeholder="e.g., Scaling + Polishing"
                  />
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    Harga (IDR) *
                  </label>
                  <input
                    type="number"
                    required
                    min="0"
                    step="1000"
                    value={formData.harga_dasar}
                    onChange={(e) => setFormData({ ...formData, harga_dasar: e.target.value })}
                    className="input-field"
                    placeholder="e.g., 250000"
                  />
                </div>

                 <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">
                      Kode ICD-9-CM (Tindakan SatuSehat)
                    </label>
                    <ICD9CMPicker
                      value={formData.kode_icd9cm}
                      onChange={(selected) => setFormData({ ...formData, kode_icd9cm: selected ? selected.code : '' })}
                    />
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">
                      Kode SNOMED-CT (Tindakan)
                    </label>
                    <input
                      type="text"
                      value={formData.kode_snomed_ct}
                      onChange={(e) => setFormData({ ...formData, kode_snomed_ct: e.target.value })}
                      className="input-field"
                      placeholder="e.g., 58207001"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    Deskripsi
                  </label>
                  <textarea
                    value={formData.deskripsi}
                    onChange={(e) => setFormData({ ...formData, deskripsi: e.target.value })}
                    className="input-field"
                    rows="3"
                    placeholder="Deskripsi treatment (opsional)"
                  />
                </div>

                <div className="flex gap-3 pt-4">
                  <button type="submit" className="btn btn-primary flex-1">
                    {editingTreatment ? 'Update' : 'Simpan'}
                  </button>
                  <button
                    type="button"
                    onClick={closeModal}
                    className="btn btn-secondary flex-1"
                  >
                    Batal
                  </button>
                </div>
              </form>
            </div>
          </div>
        </div>
      )}

      <ConfirmDialog
        isOpen={Boolean(confirmAction)}
        onClose={() => setConfirmAction(null)}
        onConfirm={() => {
          if (confirmAction?.type === 'import') executeImportTemplates();
          else if (confirmAction?.type === 'delete') executeDelete(confirmAction.id);
        }}
        title={confirmAction?.type === 'import' ? 'Impor Tarif Standar?' : 'Hapus Treatment?'}
        message={
          confirmAction?.type === 'import'
            ? `Impor ${TREATMENT_TEMPLATES.length} tarif standar? Kode yang sudah ada tidak diubah. Harga hanya contoh — sesuaikan setelah impor.`
            : 'Yakin ingin menghapus treatment ini?'
        }
        confirmText={confirmAction?.type === 'import' ? 'Ya, Impor' : 'Ya, Hapus'}
        type={confirmAction?.type === 'import' ? 'info' : 'danger'}
      />
    </div>
  );
};

export default TreatmentMaster;
