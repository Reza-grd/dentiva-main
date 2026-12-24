/**
 * Bahan yang stoknya belum pernah dihitung (tanda dari penyiapan klinik) tidak dianggap 0, habis, atau menipis.
 * Tanda hilang di server setelah opname atau stok masuk pertama. Server lama tidak mengirim kolomnya: dianggap sudah dihitung.
 */
export const stokBelumDihitung = (bahan) => bahan?.stok_belum_dihitung === true;

export const teksStokBahan = (bahan) => (stokBelumDihitung(bahan) ? 'Belum dihitung' : `${bahan?.stok_saat_ini} ${bahan?.satuan_dasar || ''}`.trim());

export const stokDiBawahMinimum = (bahan) => !stokBelumDihitung(bahan) && Number(bahan?.stok_saat_ini) <= Number(bahan?.stok_minimum || 0);
