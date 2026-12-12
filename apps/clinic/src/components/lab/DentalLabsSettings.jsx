import React, { useState, useEffect, useCallback } from 'react';
import Memuat from '../ui/Memuat';
import { FlaskConical, Plus, Edit3, Power, Save, X, Phone, Clock, MapPin } from 'lucide-react';
import { dentalLabService, isValidLabPhone } from '../../services/dentalLabService';
import { useAuth } from '../../contexts/AuthContext';
import { useToast } from '../common/ToastNotification';

const EMPTY_FORM = {
  name: '',
  contact_person: '',
  phone: '',
  address: '',
  default_turnaround_days: 7,
  notes: '',
};

/**
 * Pengaturan Master Laboratorium Gigi (admin, dokter, resepsionis).
 * Lab yang sudah dipakai order tidak dihapus melainkan dinonaktifkan.
 */
export default function DentalLabsSettings() {
  const { userProfile } = useAuth();
  const toast = useToast();

  const [loading, setLoading] = useState(true);
  const [labs, setLabs] = useState([]);
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [saving, setSaving] = useState(false);

  const loadLabs = useCallback(async () => {
    setLoading(true);
    const res = await dentalLabService.getLabs({ includeInactive: true });
    if (res.success) {
      setLabs(res.data || []);
    } else {
      toast.error('Gagal memuat master laboratorium: ' + res.error);
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    loadLabs();
  }, [loadLabs]);

  const openCreate = () => {
    setEditingId(null);
    setForm(EMPTY_FORM);
    setShowForm(true);
  };

  const openEdit = (lab) => {
    setEditingId(lab.id);
    setForm({
      name: lab.name || '',
      contact_person: lab.contact_person || '',
      phone: lab.phone || '',
      address: lab.address || '',
      default_turnaround_days: Number(lab.default_turnaround_days) || 7,
      notes: lab.notes || '',
    });
    setShowForm(true);
  };

  const phoneInvalid = form.phone.trim() !== '' && !isValidLabPhone(form.phone);

  const handleSubmit = async (e) => {
    e.preventDefault();
    const name = form.name.trim();
    if (name.length < 2 || name.length > 120) {
      toast.error('Nama laboratorium wajib diisi (2–120 karakter).');
      return;
    }
    if (phoneInvalid) {
      toast.error('Format telepon tidak valid. Gunakan angka, spasi, +, -, atau tanda kurung (6–20 karakter).');
      return;
    }
    const turnaround = Math.round(Number(form.default_turnaround_days) || 7);
    if (turnaround < 1 || turnaround > 120) {
      toast.error('Perkiraan pengerjaan harus antara 1 sampai 120 hari.');
      return;
    }

    setSaving(true);
    const payload = {
      name,
      contact_person: form.contact_person.trim() || null,
      phone: form.phone.trim() || null,
      address: form.address.trim() || null,
      default_turnaround_days: turnaround,
      notes: form.notes.trim() || null,
    };

    const res = editingId
      ? await dentalLabService.updateLab(editingId, payload)
      : await dentalLabService.createLab({
          ...payload,
          clinic_id: userProfile?.clinic_id,
          is_active: true,
        });

    setSaving(false);
    if (res.success) {
      toast.success(editingId ? 'Data laboratorium diperbarui' : 'Laboratorium gigi ditambahkan');
      setShowForm(false);
      setEditingId(null);
      setForm(EMPTY_FORM);
      await loadLabs();
    } else {
      toast.error('Gagal menyimpan laboratorium: ' + res.error);
    }
  };

  const handleToggleActive = async (lab) => {
    const nextActive = !lab.is_active;
    const res = await dentalLabService.updateLab(lab.id, { is_active: nextActive });
    if (res.success) {
      toast.success(nextActive ? `${lab.name} diaktifkan kembali` : `${lab.name} dinonaktifkan`);
      await loadLabs();
    } else {
      toast.error('Gagal mengubah status lab: ' + res.error);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-gray-100 dark:border-gray-800">
        <div>
          <h2 className="text-lg font-semibold text-gray-900 dark:text-white flex items-center gap-2">
            <FlaskConical size={20} className="text-[var(--color-accent)]" />
            Master Laboratorium Gigi
          </h2>
          <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">
            Kelola mitra lab gigi eksternal, nomor WhatsApp lab, dan perkiraan lama pengerjaan.
          </p>
        </div>
        {!showForm && (
          <button
            type="button"
            onClick={openCreate}
            className="px-4 py-2 rounded-xl text-xs font-semibold bg-[var(--color-accent)] hover:bg-[var(--color-accent-secondary)] text-white flex items-center gap-1.5 self-start sm:self-auto"
          >
            <Plus size={15} /> Tambah Lab
          </button>
        )}
      </div>

      {showForm && (
        <form
          onSubmit={handleSubmit}
          className="p-5 rounded-2xl bg-gray-50/90 dark:bg-gray-800/40 border border-gray-200 dark:border-gray-700 space-y-4"
        >
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-gray-900 dark:text-white">
              {editingId ? 'Edit Laboratorium Gigi' : 'Tambah Laboratorium Gigi'}
            </h3>
            <button
              type="button"
              onClick={() => setShowForm(false)}
              className="text-gray-400 hover:text-gray-600 dark:hover:text-gray-200"
              aria-label="Tutup form lab"
            >
              <X size={16} />
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-gray-700 dark:text-gray-300 mb-1">
                Nama Laboratorium *
              </label>
              <input
                type="text"
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                placeholder="Contoh: Lab Gigi Nusantara"
                className="glass-input w-full px-3 py-2 rounded-xl text-sm"
                required
                minLength={2}
                maxLength={120}
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-gray-700 dark:text-gray-300 mb-1">
                Nama Kontak / Teknisi
              </label>
              <input
                type="text"
                value={form.contact_person}
                onChange={(e) => setForm({ ...form, contact_person: e.target.value })}
                placeholder="Contoh: Pak Hendra"
                className="glass-input w-full px-3 py-2 rounded-xl text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-gray-700 dark:text-gray-300 mb-1">
                Nomor Telepon / WhatsApp Lab
              </label>
              <input
                type="text"
                value={form.phone}
                onChange={(e) => setForm({ ...form, phone: e.target.value })}
                placeholder="+62 812-3456-7890"
                className={`glass-input w-full px-3 py-2 rounded-xl text-sm ${
                  phoneInvalid ? 'border-rose-500 ring-1 ring-rose-500' : ''
                }`}
              />
              {phoneInvalid && (
                <p role="alert" className="text-xs text-rose-600 dark:text-rose-400 mt-1">
                  Format telepon tidak valid (6–20 karakter, hanya angka, +, -, spasi, kurung).
                </p>
              )}
            </div>

            <div>
              <label className="block text-xs font-semibold text-gray-700 dark:text-gray-300 mb-1">
                Estimasi Pengerjaan Default (Hari)
              </label>
              <input
                type="number"
                min={1}
                max={120}
                value={form.default_turnaround_days}
                onChange={(e) => setForm({ ...form, default_turnaround_days: Number(e.target.value) || 7 })}
                className="glass-input w-full px-3 py-2 rounded-xl text-sm"
              />
            </div>

            <div className="md:col-span-2">
              <label className="block text-xs font-semibold text-gray-700 dark:text-gray-300 mb-1">
                Alamat
              </label>
              <input
                type="text"
                value={form.address}
                onChange={(e) => setForm({ ...form, address: e.target.value })}
                placeholder="Alamat penjemputan / pengiriman cetakan"
                className="glass-input w-full px-3 py-2 rounded-xl text-sm"
              />
            </div>

            <div className="md:col-span-2">
              <label className="block text-xs font-semibold text-gray-700 dark:text-gray-300 mb-1">
                Catatan
              </label>
              <textarea
                rows={2}
                value={form.notes}
                onChange={(e) => setForm({ ...form, notes: e.target.value })}
                placeholder="Jadwal kurir, layanan unggulan, rekening pembayaran lab..."
                className="glass-input w-full px-3 py-2 rounded-xl text-sm"
              />
            </div>
          </div>

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowForm(false)}
              disabled={saving}
              className="px-4 py-2 rounded-xl text-xs font-semibold bg-gray-100 hover:bg-gray-200 dark:bg-gray-800 dark:hover:bg-gray-700 text-gray-700 dark:text-gray-300"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={saving || phoneInvalid}
              className="px-4 py-2 rounded-xl text-xs font-semibold bg-[var(--color-accent)] hover:bg-[var(--color-accent-secondary)] text-white flex items-center gap-1.5 disabled:opacity-50"
            >
              <Save size={14} /> {saving ? 'Menyimpan...' : 'Simpan Lab'}
            </button>
          </div>
        </form>
      )}

      {loading ? (
        <Memuat bentuk="kartu"><p className="text-xs text-gray-500 dark:text-gray-400 py-4">Memuat daftar laboratorium...</p></Memuat>
      ) : labs.length === 0 ? (
        <div className="text-center py-8 border-2 border-dashed border-gray-200 dark:border-gray-800 rounded-2xl text-xs text-gray-500 dark:text-gray-400">
          Belum ada mitra laboratorium gigi. Klik &ldquo;Tambah Lab&rdquo; untuk menambahkan.
        </div>
      ) : (
        <div className="space-y-3">
          {labs.map((lab) => (
            <div
              key={lab.id}
              className={`p-4 rounded-xl border flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                lab.is_active
                  ? 'bg-white dark:bg-gray-900/60 border-gray-200 dark:border-gray-800'
                  : 'bg-gray-50 dark:bg-gray-900/30 border-gray-200/70 dark:border-gray-800/60 opacity-70'
              }`}
            >
              <div className="space-y-1 text-xs">
                <div className="flex items-center gap-2">
                  <span className="text-sm font-semibold text-gray-900 dark:text-white">{lab.name}</span>
                  <span
                    className={`px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                      lab.is_active
                        ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300'
                        : 'bg-gray-200 text-gray-600 dark:bg-gray-800 dark:text-gray-400'
                    }`}
                  >
                    {lab.is_active ? 'Aktif' : 'Nonaktif'}
                  </span>
                </div>
                <div className="flex flex-wrap gap-x-4 gap-y-1 text-gray-600 dark:text-gray-400">
                  {lab.contact_person && <span>Kontak: {lab.contact_person}</span>}
                  {lab.phone && (
                    <span className="flex items-center gap-1">
                      <Phone size={12} /> {lab.phone}
                    </span>
                  )}
                  <span className="flex items-center gap-1">
                    <Clock size={12} /> Estimasi {lab.default_turnaround_days} hari
                  </span>
                </div>
                {lab.address && (
                  <p className="text-gray-500 dark:text-gray-400 flex items-center gap-1">
                    <MapPin size={12} /> {lab.address}
                  </p>
                )}
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => openEdit(lab)}
                  className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-gray-100 hover:bg-gray-200 dark:bg-gray-800 dark:hover:bg-gray-700 text-gray-700 dark:text-gray-200 flex items-center gap-1"
                >
                  <Edit3 size={13} /> Edit
                </button>
                <button
                  type="button"
                  onClick={() => handleToggleActive(lab)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1 ${
                    lab.is_active
                      ? 'bg-rose-50 hover:bg-rose-100 dark:bg-rose-500/10 text-rose-700 dark:text-rose-400'
                      : 'bg-emerald-50 hover:bg-emerald-100 dark:bg-emerald-500/10 text-emerald-700 dark:text-emerald-400'
                  }`}
                >
                  <Power size={13} /> {lab.is_active ? 'Nonaktifkan' : 'Aktifkan'}
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
