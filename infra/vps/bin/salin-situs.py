#!/usr/bin/env python3
"""Salinan cadangan app & console di server sendiri (cron tiap 10 menit, server utama).

Kenapa: 16 Des 2026 Vercel wilayah Singapura terganggu ±1 jam; app/console tidak terbuka padahal server kita sehat.
Cara kerja: mengambil berkas versi LIVE dari app.dentiva.id / console.dentiva.id (halaman, potongan JS/CSS, ikon), lalu menyajikannya
lewat Caddy di app2.dentiva.id / console2.dentiva.id. Tidak perlu build dan tidak perlu akses GitHub; isinya selalu sama dengan versi live.
  - Versi baru hanya dipakai bila lengkap; bila gagal (mis. Vercel sedang mati) salinan terakhir tetap dipakai.
  - Blok Caddy dibuat otomatis (header keamanan ikut versi live) dan baru aktif setelah DNS mengarah ke server ini.
Pakai:  salin-situs.py            jalankan biasa
        salin-situs.py --paksa    salin ulang walau tidak ada perubahan
Pasang: */10 * * * * /opt/dentiva/bin/salin-situs.py >> /opt/dentiva/pantau/situs.log 2>&1
"""
import fcntl, hashlib, json, os, re, shutil, socket, subprocess, sys, time, urllib.error, urllib.request

IP = os.environ.get("SITUS_IP", "177.202.255.171")
CADDY = os.environ.get("SITUS_CADDY", "/opt/dentiva/supabase/volumes/proxy/caddy")  # = /etc/caddy di dalam kontainer
PANTAU = os.environ.get("SITUS_PANTAU", "/opt/dentiva/pantau")
AKAR = f"{CADDY}/situs"
SITUS = {
    "app": {"asal": "https://app.dentiva.id", "cadangan": "app2.dentiva.id",
            # nama berkasnya dirangkai saat aplikasi berjalan (kode provinsi), jadi tidak terlihat di potongan JS: (pola, jumlah minimal)
            "tambahan": (["data/wilayah/provinces.json"] + [f"data/wilayah/{i}.json" for i in range(11, 100)], 39)},
    "console": {"asal": "https://console.dentiva.id", "cadangan": "console2.dentiva.id"},
}
HEADER_IKUT = ["Content-Security-Policy", "X-Frame-Options", "X-Content-Type-Options", "Referrer-Policy",
               "Permissions-Policy", "Cross-Origin-Opener-Policy", "Strict-Transport-Security"]
EKST = r"(?:js|mjs|css|wasm|woff2?|ttf|otf|png|jpe?g|gif|svg|webp|avif|ico|json|webmanifest|mp3|mp4|webm|pdf|txt|xlsx|docx|glb|bin|onnx)"
RE_ASET = re.compile(r"[A-Za-z0-9_.$~-]*-[A-Za-z0-9_-]{8}\." + EKST + r"\b")        # potongan ber-hash buatan Vite (folder /assets)
RE_JALUR = re.compile(r"""["'`(](?:\./|/)?((?:[A-Za-z0-9_.-]+/)*[A-Za-z0-9_.-]+\.""" + EKST + r""")(?:\?[^"'`)]*)?["'`)]""")
MAKS_BERKAS, MAKS_UKURAN = 1500, 60 * 1024 * 1024


def catat(s):
    print(time.strftime("%F %T"), s, flush=True)


def ambil(url, coba=3):
    """(isi, header) atau None bila berkas tidak ada. Galat jaringan dilempar setelah beberapa kali coba."""
    for i in range(coba):
        try:
            r = urllib.request.urlopen(urllib.request.Request(url, headers={
                "User-Agent": "salin-situs/1", "Accept": "*/*", "Cache-Control": "no-cache"}), timeout=30)
            isi = r.read(MAKS_UKURAN + 1)
            if len(isi) > MAKS_UKURAN:
                raise RuntimeError(f"berkas terlalu besar: {url}")
            return isi, r.headers
        except urllib.error.HTTPError as e:
            if e.code in (404, 410):
                return None
            galat = e
        except (urllib.error.URLError, OSError) as e:
            galat = e
        time.sleep(2 * (i + 1))
    raise RuntimeError(f"gagal mengambil {url}: {galat}")


def salin(nama, asal, paksa, tambahan=((), 0)):
    """Salin satu situs. Mengembalikan header live. Melempar galat bila tidak lengkap."""
    html, hdr = ambil(asal + "/")
    if b'id="root"' not in html:
        raise RuntimeError("halaman utama tidak dikenali")
    kini = f"{AKAR}/{nama}"
    sidik = hashlib.sha256(html).hexdigest()[:16]
    try:
        info = json.load(open(f"{kini}/.salinan.json"))
    except (OSError, ValueError):
        info = {}
    if not paksa and info.get("sidik") == sidik and time.time() - info.get("waktu", 0) < 20 * 3600:
        return hdr

    baru = f"{AKAR}/.{nama}-{time.strftime('%Y%m%d%H%M%S')}"
    os.makedirs(baru)
    try:
        wajib = {p for p in re.findall(r'(?:src|href)="/([^"?#]+\.' + EKST + r')"', html.decode("utf-8", "replace"))}
        antre, sudah, ada, lewati = [(p, True) for p in sorted(wajib)], set(wajib), 0, []
        for p in ("sw.js", "registerSW.js", "manifest.webmanifest", "favicon.ico", "robots.txt"):
            if p not in sudah:
                antre.append((p, False)); sudah.add(p)
        for p in tambahan[0]:
            antre.append((p, False)); sudah.add(p)
        while antre:
            p, harus = antre.pop()
            if ada >= MAKS_BERKAS:
                raise RuntimeError("terlalu banyak berkas")
            lama = f"{kini}/{p}"
            if p.startswith("assets/") and os.path.isfile(lama):      # ber-hash: isinya tidak pernah berubah
                isi = open(lama, "rb").read()
            else:
                h = ambil(f"{asal}/{p}")
                # Vercel membalas halaman utama untuk alamat yang tidak ada → berarti berkas itu memang tidak ada
                if h is None or "text/html" in (h[1].get("Content-Type") or ""):
                    if harus:
                        raise RuntimeError(f"berkas wajib tidak ada: {p}")
                    if p not in tambahan[0]:
                        lewati.append(p)
                    continue
                isi = h[0]
            tujuan = os.path.normpath(f"{baru}/{p}")
            if not tujuan.startswith(baru + "/"):
                continue
            os.makedirs(os.path.dirname(tujuan), exist_ok=True)
            with open(tujuan, "wb") as f:
                f.write(isi)
            ada += 1
            if p.endswith((".js", ".mjs", ".css", ".webmanifest", ".json")):
                teks = isi.decode("utf-8", "replace")
                if p == "sw.js":                                       # pustaka service worker ditulis tanpa ".js"
                    for m in re.findall(r"\./(workbox-[a-z0-9]+)", teks):
                        if m + ".js" not in sudah:
                            sudah.add(m + ".js"); antre.append((m + ".js", True))
                calon = {"assets/" + m for m in RE_ASET.findall(teks)}
                for m in RE_JALUR.findall(teks):
                    if not RE_ASET.fullmatch(m.rsplit("/", 1)[-1]):
                        calon.add(m)
                for c in calon - sudah:
                    if ".." not in c and len(c) < 200:
                        sudah.add(c); antre.append((c, False))
        with open(f"{baru}/index.html", "wb") as f:
            f.write(html)
        n = sum(os.path.exists(f"{baru}/{p}") for p in tambahan[0])
        if n < tambahan[1]:
            raise RuntimeError(f"berkas tambahan hanya {n}, minimal {tambahan[1]}")
        # bila versi live berganti di tengah penyalinan, ulangi di putaran berikutnya
        if ambil(asal + "/")[0] != html:
            raise RuntimeError("versi live berganti saat disalin; dicoba lagi nanti")
        hilang = [x for x in lewati if x.startswith("assets/")]
        json.dump({"sidik": sidik, "waktu": int(time.time()), "berkas": ada, "lewati": sorted(lewati)[:200]},
                  open(f"{baru}/.salinan.json", "w"))
        subprocess.run(["chmod", "-R", "a+rX", baru], check=True)
    except BaseException:
        shutil.rmtree(baru, ignore_errors=True)
        raise
    os.symlink(os.path.basename(baru), f"{kini}.tmp")
    os.replace(f"{kini}.tmp", kini)                                    # ganti sekaligus, tanpa jeda
    for d in sorted(x for x in os.listdir(AKAR) if x.startswith(f".{nama}-"))[:-2]:
        shutil.rmtree(f"{AKAR}/{d}", ignore_errors=True)
    catat(f"✓ {nama}: {ada} berkas (versi {sidik}); rujukan aset tak ada: {len(hilang)}")
    return hdr


def blok(nama, host, hdr, tls=""):
    baris = []
    for k in HEADER_IKUT:
        v = hdr.get(k)
        if v:
            if re.search(r"[`{}\r\n]", v):
                raise RuntimeError(f"header {k} berisi karakter tak terduga")
            baris.append(f"        {k} `{v}`")
    return f"""# Dibuat otomatis oleh salin-situs.py — jangan diubah tangan.
{host} {{
    {tls}
    root * /etc/caddy/situs/{nama}
    encode zstd gzip
    header {{
        -server
        X-Robots-Tag "noindex, nofollow"
{chr(10).join(baris)}
    }}
    @rahasia path /.*
    handle @rahasia {{
        respond 404
    }}
    handle /assets/* {{
        header Cache-Control "public, max-age=31536000, immutable"
        file_server
    }}
    handle {{
        header Cache-Control "public, max-age=0, must-revalidate"
        try_files {{path}} /index.html
        file_server
    }}
}}
"""


def dns_siap(host):
    try:
        return {a[4][0] for a in socket.getaddrinfo(host, 443, socket.AF_INET)} == {IP}
    except OSError:
        return False


def caddy(*a):
    return subprocess.run(["docker", "exec", "supabase-caddy", "caddy", *a, "--config", "/etc/caddy/Caddyfile"],
                          stdin=subprocess.DEVNULL, capture_output=True, text=True)


def pasang_blok(nama, host, hdr):
    berkas = f"{AKAR}/{nama}.caddy"
    lama = open(berkas).read() if os.path.exists(berkas) else None
    if lama is None and not dns_siap(host):
        return f"{host}: menunggu DNS"
    isi = blok(nama, host, hdr)
    if isi != lama:
        with open(berkas, "w") as f:
            f.write(isi)
        r = caddy("validate")
        if r.returncode == 0:
            r = caddy("reload")
        if r.returncode != 0:
            os.remove(berkas) if lama is None else open(berkas, "w").write(lama)
            raise RuntimeError(f"Caddy menolak pengaturan {host}: {r.stderr.strip()[-300:]}")
        catat(f"✓ {host} dipasang di Caddy")
    return f"{host}: aktif"


def main():
    os.makedirs(AKAR, exist_ok=True)
    kunci = open(f"{PANTAU}/.situs.lock", "w")
    try:
        fcntl.flock(kunci, fcntl.LOCK_EX | fcntl.LOCK_NB)
    except OSError:
        return 0
    status, gagal = [], 0
    for nama, s in SITUS.items():
        try:
            hdr = salin(nama, s["asal"], "--paksa" in sys.argv, s.get("tambahan", ((), 0)))
            status.append(pasang_blok(nama, s["cadangan"], hdr))
        except Exception as e:  # noqa: BLE001 — satu situs gagal tidak boleh menghentikan yang lain
            gagal += 1
            catat(f"✗ {nama}: {e}")
    if not gagal:  # waktu berkas ini = keberhasilan terakhir (dipantau pantau.sh)
        with open(f"{PANTAU}/situs.txt", "w") as f:
            f.write(f"OK {time.strftime('%F %T')} " + "; ".join(status) + "\n")
    return 1 if gagal else 0


if __name__ == "__main__":
    sys.exit(main())
