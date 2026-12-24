"""Ubah gambar mentah (_mentah/*.png) menjadi WebP untuk situs, sekaligus memotong dan menghitung ulang letak penanda.
   python skrip/gambar.py   -> situs/aset/layar/*.webp + sumber/gambar.json"""
import json, os
from PIL import Image
B = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
M, OUT = os.path.join(B, "_mentah"), os.path.join(B, "situs", "aset", "layar")
os.makedirs(OUT, exist_ok=True)
os.makedirs(os.path.join(M, "jpg"), exist_ok=True)  # untuk PDF, supaya berkasnya kecil
P = json.load(open(os.path.join(M, "penanda.json"), encoding="utf8"))
UTUH = """d-beranda d-jadwal d-daftar d-rm-atas d-rm-keluhan d-rm-vital d-latihan d-odonto-isi d-dx-isi d-consent-atas d-consent-ttd
d-consent-tersimpan d-resep-alergi d-resep-isi d-simpan-galat d-terkunci d-buka-kunci d-versi d-pasien-tab d-paket-kelola d-rencana-linimasa
d-lab-form d-lab-daftar d-recall-tanya d-recall-daftar d-riwayat d-media d-gaji d-gaji-rincian d-audit d-hp-beranda d-hp-rm
u-masuk u-masuk-galat r-daftar-1 r-daftar-wa  r-detail r-satusehat   r-kunjungan r-jadwal  r-booking r-booking-ok p-booking
r-antrean p-antrean r-kasir-buka  r-siap r-cicilan r-piutang m-dash m-tim m-tim-tambah m-jadwal m-tarif m-tarif-form  m-stok-masuk m-opname
m-operasional m-untung  m-kompensasi-form m-lap m-laba m-kpi m-shift m-audit s-kosong s-kirim e-staf e-wa e-wa-isi e-recall e-tautan k-akun
s-pilih s-panel s-tersimpan s-jam s-pasien s-layanan s-harga s-biaya s-gaji s-perawat s-bahan s-sisa s-gerak s-takaran s-ringkasan s-siap """.split()
# nama baru: (asal, kiri, atas, kanan, bawah) dalam persen
POTONG = {
    "d-profil": ("d-profil", 0, 0, 100, 95),
    "d-odonto-pilih": ("d-odonto-pilih", 0, 31, 100, 78),
    "d-paket-atas": ("d-paket-isi", 0, 8.4, 100, 38.4),
    "d-paket-bawah": ("d-paket-isi", 0, 38.7, 100, 100),
    "u-atas": ("u-atas", 0, 0, 100, 100),
    "u-menu": ("u-menu", 66, 0, 100, 48),
    "r-beranda": ("r-beranda", 0, 0, 100, 71),
    "r-daftar-2": ("r-daftar-2", 0, 91.5, 100, 100),
    "r-daftar-3": ("r-daftar-3", 5, 54.8, 95, 100),
    "r-daftar-sukses": ("r-daftar-sukses", 4.5, 3, 95.5, 96.5),
    "r-gc-atas": ("r-gc", 0, 0, 100, 62.8),
    "r-gc-bawah": ("r-gc", 0, 62.8, 100, 100),
    "r-pasien": ("r-pasien", 0, 0, 100, 63),
    "r-recall": ("r-recall", 0, 0, 100, 93.5),
    "r-kasir-tutup": ("r-kasir-tutup", 0, 0, 100, 81.6),
    "r-lama": ("r-lama", 5, 16, 95, 100),
    "m-stok": ("m-stok", 0, 0, 100, 74),
    "m-keluar": ("m-keluar", 0, 0, 100, 79),
    "k-log": ("k-log", 0, 0, 100, 72),
    "r-form-atas": ("r-form", 0, 7.2, 100, 43),
    "r-form-bawah": ("r-form", 0, 61.2, 100, 100),
    "m-bom": ("m-bom", 0, 0, 100, 80),
    "m-kompensasi": ("m-kompensasi", 0, 36.5, 100, 97),
    "m-hitung": ("m-hitung", 0, 0, 100, 97),
    "e-usulan": ("e-usulan", 6, 30, 93.5, 96),
    "d-rujukan": ("d-rujukan", 16, 2, 84, 81.5),
}
data = {}
for nama, (asal, x0, y0, x1, y1) in {**{n: (n, 0, 0, 100, 100) for n in UTUH}, **POTONG}.items():
    g = Image.open(os.path.join(M, asal + ".png")).convert("RGB")
    W, H = g.size
    g = g.crop((round(W*x0/100), round(H*y0/100), round(W*x1/100), round(H*y1/100)))
    p = [[round((x-x0)/(x1-x0)*100, 2), round((y-y0)/(y1-y0)*100, 2)] for x, y in P[asal]["p"]]
    p = [q for q in p if -4 <= q[0] <= 104 and -4 <= q[1] <= 104]
    if nama == "d-lab-daftar": p[2] = [1.7, round(p[2][1] + 3.7, 2)]  # jangan menutupi nomor RM
    if nama == "d-paket-bawah": p[0] = [83, 2.6]  # tetap di dalam gambar supaya tidak terpisah halaman saat dicetak
    g.save(os.path.join(M, "jpg", nama + ".jpg"), quality=80)
    g.save(os.path.join(OUT, nama + ".webp"), quality=88, method=6)
    data[nama] = {"w": g.width // 2, "h": g.height // 2, "p": p}
json.dump(data, open(os.path.join(B, "sumber", "gambar.json"), "w", encoding="utf8"), indent=1)
print(len(data), "gambar,", sum(os.path.getsize(os.path.join(OUT, n + ".webp")) for n in data) // 1024, "KB")
