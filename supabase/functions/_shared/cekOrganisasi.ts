// Health-check SATUSEHAT: baca Organization berdasarkan ID resource (UUID dari
// SATUSEHAT Platform → Kode Akses API). Pencarian `Organization?identifier=<UUID>`
// selalu total 0 karena UUID itu bukan identifier — uji sandbox 22 Des 2026.

export function jalurCekOrganisasi(orgId: string): string {
  return `Organization/${encodeURIComponent(String(orgId || '').trim())}`;
}

export function nilaiCekOrganisasi(
  res: { ok: boolean; status: number; data: any },
  orgId: string,
): { status: 'ok' | 'failed'; httpStatus: number; organisasi: { id: string; nama: string | null; aktif: boolean | null } | null; pesan: string | null } {
  const data = res?.data;
  const cocok = Boolean(res?.ok) && data?.resourceType === 'Organization' && String(data?.id) === String(orgId).trim();
  if (cocok) {
    return {
      status: 'ok',
      httpStatus: res.status,
      organisasi: { id: String(data.id), nama: data.name ?? null, aktif: typeof data.active === 'boolean' ? data.active : null },
      pesan: null,
    };
  }
  const isu = Array.isArray(data?.issue) ? data.issue : [];
  const pesanIsu = isu.map((i: any) => i?.details?.text || i?.diagnostics || i?.code).filter(Boolean).join('; ');
  return {
    status: 'failed',
    httpStatus: res?.status ?? 0,
    organisasi: null,
    pesan: pesanIsu || (res?.status === 404 ? 'Organization ID tidak ditemukan di SATUSEHAT' : 'Respons SATUSEHAT bukan Organization yang diminta'),
  };
}
