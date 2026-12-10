/* اللغة المشتركة بين صفحات الموقع: ar / fr / en. تُحمَّل في <head> لتُضبط lang وdir قبل رسم الصفحة. */
window.ICL = (function () {
  var OK = ["ar", "fr", "en"], KEY = "ic_lang", cur = "ar";
  function read() {
    try { var q = new URLSearchParams(location.search).get("lang"); if (OK.indexOf(q) >= 0) { try { localStorage.setItem(KEY, q); } catch (e) {} return q; } } catch (e) {}
    try { var s = localStorage.getItem(KEY); if (OK.indexOf(s) >= 0) return s; } catch (e) {}
    var n = String(navigator.language || "ar").slice(0, 2).toLowerCase();
    return n === "fr" ? "fr" : n === "en" ? "en" : "ar";
  }
  function apply(l) {
    cur = OK.indexOf(l) >= 0 ? l : "ar";
    var h = document.documentElement; h.lang = cur; h.dir = cur === "ar" ? "rtl" : "ltr";
    try { localStorage.setItem(KEY, cur); } catch (e) {}
    return cur;
  }
  apply(read());
  return {
    get: function () { return cur; },
    set: function (l) { if (l === cur) return; apply(l); document.dispatchEvent(new CustomEvent("iclang", { detail: cur })); },
    /* مبدّل اللغة: ثلاثة أزرار داخل العنصر المعطى */
    mount: function (el) {
      if (!el) return;
      el.innerHTML = "";
      [["ar", "ع", "العربية"], ["fr", "FR", "Français"], ["en", "EN", "English"]].forEach(function (x) {
        var b = document.createElement("button"); b.type = "button"; b.dataset.l = x[0]; b.textContent = x[1]; b.lang = x[0]; b.title = x[2]; b.setAttribute("aria-label", x[2]);
        b.onclick = function () { window.ICL.set(x[0]); }; el.appendChild(b);
      });
      function mark() { el.querySelectorAll("button").forEach(function (b) { b.setAttribute("aria-pressed", String(b.dataset.l === cur)); }); }
      mark(); document.addEventListener("iclang", mark);
    }
  };
})();
