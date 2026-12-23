import { supabase } from './supabase';

export const prescriptionService = {
  /**
   * Mengambil daftar obat aktif dari master_obat
   */
  async getActiveObat() {
    try {
      const { data, error } = await supabase
        .from('master_bahan')
        .select('*')
        .eq('is_active', true)
        .eq('kategori', 'Obat')
        .order('nama_bahan', { ascending: true });

      if (error) throw error;
      
      // Map it back to match the old expected format just in case UI hasn't been fully updated yet
      const mappedData = data.map(item => ({
        ...item,
        id: item.id,
        nama_obat: item.nama_bahan,
        satuan: item.satuan_dasar,
        harga_satuan: item.harga_rata2 || 0
      }));

      return { success: true, data: mappedData };
    } catch (error) {
      console.error('Error fetching active obat:', error);
      return { success: false, error: error.message };
    }
  },

  /**
   * Mengambil resep (obat) untuk kunjungan tertentu
   * @param {string} visitId - ID dari kunjungan
   */
  async getVisitObat(visitId) {
    try {
      if (!visitId) throw new Error('Visit ID is required');

      const { data, error } = await supabase
        .from('visit_obat')
        .select('*')
        .eq('visit_id', visitId)
        .order('created_at', { ascending: true });

      if (error) throw error;
      return { success: true, data };
    } catch (error) {
      console.error('Error fetching visit obat:', error);
      return { success: false, error: error.message };
    }
  },

  /**
   * Menyimpan resep sebuah kunjungan: baris yang sudah ada diperbarui, yang baru ditambah, yang dihapus dokter dihapus.
   * Baris lama tidak dihapus lalu dibuat ulang, supaya nomor resep, status "diberikan", dan catatan stok keluarnya tetap (F35).
   * @param {string} visitId
   * @param {Array} prescriptionsArray
   */
  async replaceVisitObat(visitId, prescriptionsArray) {
    try {
      if (!visitId) throw new Error('Visit ID is required');
      const resep = prescriptionsArray || [];

      const { data: lama, error: bacaError } = await supabase.from('visit_obat').select('id').eq('visit_id', visitId);
      if (bacaError) throw bacaError;
      const idLama = new Set((lama || []).map((x) => x.id));
      const dipakai = new Set(resep.map((p) => p.id).filter((id) => idLama.has(id)));

      const isi = (p) => ({
        obat_id: p.obat_id ?? null, // Tetap isi obat_id (legacy)
        master_bahan_id: p.master_bahan_id ?? p.obat_id ?? null, // Isi kolom baru master_bahan_id
        nama_obat: p.nama_obat,
        dosis: p.dosis || '',
        frekuensi: p.frekuensi || '',
        qty: parseInt(p.qty, 10) || 1,
        harga_satuan: parseFloat(p.harga_satuan) || 0,
        sediaan: p.sediaan || null,
        rute: p.rute || null,
        unit_dosis: p.unit_dosis || null,
        aturan_tambahan: p.aturan_tambahan || null,
        // nomor_resep diisi server oleh trigger — JANGAN pernah dikirim.
        // subtotal = kolom generated di database (qty * harga_satuan); tidak boleh dikirim.
      });

      const dihapus = [...idLama].filter((id) => !dipakai.has(id));
      if (dihapus.length) {
        const { error } = await supabase.from('visit_obat').delete().in('id', dihapus);
        if (error) throw error;
      }

      const hasil = [];
      for (const p of resep.filter((x) => dipakai.has(x.id))) {
        // Status hanya boleh maju ke "diberikan": layar yang lama terbuka tidak membatalkan penyerahan obat.
        const { data, error } = await supabase.from('visit_obat')
          .update({ ...isi(p), ...(p.status === 'diberikan' ? { status: 'diberikan' } : {}) })
          .eq('id', p.id).select().single();
        if (error) throw error;
        hasil.push(data);
      }

      const nowIso = new Date().toISOString();
      const baru = resep.filter((x) => !dipakai.has(x.id)).map((p) => ({
        visit_id: visitId, ...isi(p),
        status: p.status === 'diberikan' ? 'diberikan' : 'pending',
        diresepkan_pada: p.diresepkan_pada || nowIso,
      }));
      if (baru.length) {
        const { data, error } = await supabase.from('visit_obat').insert(baru).select();
        if (error) throw error;
        hasil.push(...(data || []));
      }
      return { success: true, data: hasil };
    } catch (error) {
      console.error('Error replacing visit obat:', error);
      return { success: false, error: error.message };
    }
  },

  /**
   * Menandai baris resep obat pada kunjungan sudah diberikan kepada pasien.
   * @param {string} visitObatId - ID baris visit_obat
   */
  async tandaiObatDiberikan(visitObatId) {
    try {
      if (!visitObatId) throw new Error('Visit obat ID is required');

      const { data, error } = await supabase
        .from('visit_obat')
        .update({ status: 'diberikan' })
        .eq('id', visitObatId)
        .select()
        .single();

      if (error) throw error;
      return { success: true, data };
    } catch (error) {
      console.error('Error marking visit obat as diberikan:', error);
      return { success: false, error: error.message };
    }
  }
};
