(function () {
  "use strict";
  var $$ = function (s, a) { return Array.prototype.slice.call((a || document).querySelectorAll(s)); };
  var tenang = matchMedia("(prefers-reduced-motion: reduce)");

  /* Bagan bergerak */
  $$(".bagan").forEach(function (b) {
    var n = +b.dataset.jumlah, kini = n, jam = 0, sudah = false;
    var li = $$(".b-langkah li", b), bagian = $$(".panggung [data-dari]", b).concat($$(".panggung [data-hingga]:not([data-dari])", b));
    var kd = b.querySelector(".b-kendali"), pos = b.querySelector(".b-posisi"), k = {};
    $$("button", kd).forEach(function (x) { k[x.dataset.k] = x; });
    b.classList.add("main"); kd.hidden = false;
    function ke(i) {
      kini = Math.max(1, Math.min(n, i));
      bagian.forEach(function (e) {
        var dari = +(e.dataset.dari || 1), hingga = +(e.dataset.hingga || 99);
        e.classList.toggle("redup", dari > kini);
        e.classList.toggle("sembunyi", dari > kini || hingga < kini);
        e.classList.toggle("kini", +e.dataset.kini === kini);
      });
      li.forEach(function (e, j) {
        e.classList.toggle("kini", j + 1 === kini);
        var t = e.firstElementChild; if (j + 1 === kini) t.setAttribute("aria-current", "step"); else t.removeAttribute("aria-current");
      });
      k.mundur.disabled = kini === 1; k.maju.disabled = kini === n;
      pos.textContent = "Langkah " + kini + " dari " + n;
    }
    function jeda() { clearInterval(jam); jam = 0; k.putar.textContent = "Putar"; pos.setAttribute("aria-live", "polite"); }
    function putar() {
      if (kini === n) ke(1);
      clearInterval(jam); k.putar.textContent = "Jeda"; pos.setAttribute("aria-live", "off");
      jam = setInterval(function () { if (kini >= n) return jeda(); ke(kini + 1); if (kini === n) jeda(); }, 2600);
    }
    k.putar.onclick = function () { sudah = true; if (jam) jeda(); else putar(); };
    k.mundur.onclick = function () { sudah = true; jeda(); ke(kini - 1); };
    k.maju.onclick = function () { sudah = true; jeda(); ke(kini + 1); };
    k.ulang.onclick = function () { sudah = true; ke(1); putar(); };
    li.forEach(function (e, j) { e.firstElementChild.onclick = function () { sudah = true; jeda(); ke(j + 1); }; });
    ke(tenang.matches ? n : 1);
    if (!tenang.matches && "IntersectionObserver" in window) {
      new IntersectionObserver(function (a) {
        a.forEach(function (x) {
          if (x.isIntersecting && !sudah) { sudah = true; putar(); }
          else if (!x.isIntersecting && jam) jeda();
        });
      }, { threshold: 0.45 }).observe(b.querySelector(".panggung"));
    }
    addEventListener("beforeprint", function () { jeda(); ke(n); b.classList.remove("main"); });
    addEventListener("afterprint", function () { b.classList.add("main"); });
  });

  /* Pencarian */
  var norm = function (s) { return s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, ""); };
  $$(".cari").forEach(function (c) {
    var i = c.querySelector("input"), u = c.querySelector("ul");
    function tutup() { u.hidden = true; }
    i.oninput = function () {
      var q = norm(i.value.trim()).split(/\s+/).filter(Boolean);
      u.textContent = "";
      if (!q.length) return tutup();
      var h = (window.INDEKS || []).map(function (x) {
        var a = norm(x.j), b = norm(x.t);
        return { x: x, s: q.every(function (w) { return a.includes(w) || b.includes(w); }) ? q.reduce(function (s, w) { return s + (a.includes(w) ? 10 : 0) + Math.min(5, b.split(w).length); }, 0) : 0 };
      }).filter(function (x) { return x.s; }).sort(function (a, b) { return b.s - a.s; }).slice(0, 7);
      h.forEach(function (r) {
        var li = document.createElement("li"), a = document.createElement("a"), s = document.createElement("small");
        a.href = r.x.u; a.textContent = r.x.n + "  " + r.x.j + (r.x.b ? ", " + r.x.b : ""); s.textContent = r.x.g; a.append(s); a.onclick = tutup; li.append(a); u.append(li);
      });
      if (!h.length) { var li = document.createElement("li"); li.className = "kosong"; li.textContent = "Tidak ditemukan. Coba kata lain, misalnya “resep”."; u.append(li); }
      u.hidden = false;
    };
    c.onkeydown = function (e) {
      var a = $$("a", u), n = a.indexOf(document.activeElement);
      if (e.key === "Escape") { tutup(); i.focus(); }
      else if (e.key === "ArrowDown" && a.length) { e.preventDefault(); a[Math.min(n + 1, a.length - 1)].focus(); }
      else if (e.key === "ArrowUp") { e.preventDefault(); n > 0 ? a[n - 1].focus() : i.focus(); }
      else if (e.key === "Enter" && document.activeElement === i && a[0]) a[0].click();
    };
    document.addEventListener("click", function (e) { if (!c.contains(e.target)) tutup(); });
  });

  /* Halaman pembuka: di ponsel daftar topik tiap bab dilipat */
  if (innerWidth <= 760) $$(".bab details").forEach(function (x) { x.open = false; });
  addEventListener("resize", function () { if (innerWidth > 760) $$(".bab details").forEach(function (x) { x.open = true; }); });

  /* Navigasi topik */
  var m = document.querySelector(".menu"), s = document.querySelector(".sisi");
  if (s) {
    var atur = function (b) { s.classList.toggle("buka-menu", b); m.setAttribute("aria-expanded", b); m.textContent = b ? "Tutup" : "Topik"; document.body.style.overflow = b ? "hidden" : ""; };
    m.onclick = function () { atur(!s.classList.contains("buka-menu")); };
    s.onclick = function (e) { if (e.target.closest("a")) atur(false); };
    addEventListener("keydown", function (e) { if (e.key === "Escape" && s.classList.contains("buka-menu")) { atur(false); m.focus(); } });
    var tp = $$(".topik"), tl = $$("a", s), tunggu = 0;
    var tandai = function () {
      tunggu = 0; var id = "";
      tp.forEach(function (x) { if (x.getBoundingClientRect().top < 180) id = x.id; });
      tl.forEach(function (a) { if (a.hash === "#" + id) a.setAttribute("aria-current", "true"); else a.removeAttribute("aria-current"); });
    };
    addEventListener("scroll", function () { if (!tunggu) tunggu = requestAnimationFrame(tandai); }, { passive: true }); tandai();
  }

  /* Perbesar gambar */
  var d = document.querySelector("dialog.zum");
  if (d && d.showModal) {
    var kotakZ = d.querySelector(".z-isi");
    $$(".besar").forEach(function (a) {
      a.onclick = function (e) {
        e.preventDefault(); var g = a.firstElementChild, w = +g.getAttribute("width");
        $$(".tanda", kotakZ).forEach(function (x) { x.remove(); });
        d.querySelector("img").src = a.href; d.querySelector("img").alt = g.alt;
        kotakZ.style.setProperty("--zw", w + "px"); kotakZ.classList.toggle("kecil", w < 700);
        $$(".tanda", a.parentElement).forEach(function (x) { kotakZ.append(x.cloneNode(true)); });
        d.showModal(); d.scrollLeft = 0; d.scrollTop = 0;
      };
    });
    d.onclick = function (e) { if (e.target === d || e.target.tagName === "BUTTON") d.close(); };
  }
})();
