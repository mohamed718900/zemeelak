/*! Zemeelak chat widget loader. Usage:
 *  <script src="https://YOUR-DOMAIN/widget.js" data-workspace="ws_..." data-lang="ar" async></script>
 */
(function () {
  var s = document.currentScript;
  if (!s) return;
  var key = s.getAttribute("data-workspace");
  if (!key || !/^ws_[A-Za-z0-9_]{4,60}$/.test(key)) { console.warn("[zemeelak] missing or invalid data-workspace"); return; }
  var origin = new URL(s.src).origin;
  var lang = s.getAttribute("data-lang") || (document.documentElement.lang || "").slice(0, 2);
  var rtl = lang === "ar";
  var side = rtl ? "left" : "right";

  var btn = document.createElement("button");
  btn.type = "button";
  btn.setAttribute("aria-label", rtl ? "افتح الدردشة" : "Open chat");
  btn.style.cssText = "position:fixed;bottom:20px;" + side + ":20px;width:58px;height:58px;border-radius:50%;border:none;background:#4A2D52;color:#fff;box-shadow:0 8px 24px rgba(40,20,50,.25);cursor:pointer;z-index:2147483646;display:flex;align-items:center;justify-content:center";
  btn.innerHTML = '<svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M21 12a8 8 0 0 1-11.6 7.1L4 20l1-4.6A8 8 0 1 1 21 12z"/></svg>';

  var frame = null;
  function open() {
    if (!frame) {
      frame = document.createElement("iframe");
      frame.title = rtl ? "الدردشة" : "Chat";
      frame.src = origin + "/widget/" + encodeURIComponent(key) + (lang === "ar" || lang === "en" ? "?lang=" + lang : "");
      frame.style.cssText = "position:fixed;bottom:90px;" + side + ":20px;width:380px;max-width:calc(100vw - 24px);height:600px;max-height:calc(100vh - 110px);border:1px solid #ECE8EF;border-radius:18px;box-shadow:0 18px 48px rgba(40,20,50,.18);z-index:2147483647;background:#fff";
      document.body.appendChild(frame);
    }
    frame.style.display = "block";
  }
  function close() { if (frame) frame.style.display = "none"; }
  btn.onclick = function () { frame && frame.style.display !== "none" ? close() : open(); };
  window.addEventListener("message", function (e) { if (e.origin === origin && e.data && e.data.type === "zemeelak:close") close(); });
  document.body.appendChild(btn);
})();
