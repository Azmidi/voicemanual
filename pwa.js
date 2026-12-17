/*
 * Makes the Voice Manual installable ("Add to Home screen") and usable without signal.
 * Shows a small "Install app" button in the bottom-left corner when the phone allows it.
 */
(function () {
  "use strict";
  // pwa.js sits at the top of the app, next to sw.js and app-icons, while the manuals are in
  // sub-folders. Work out those addresses from where this script was loaded.
  const BASE = new URL(".", document.currentScript ? document.currentScript.src : location.href);
  if ("serviceWorker" in navigator && location.protocol !== "file:") {
    window.addEventListener("load", () => {
      navigator.serviceWorker.register(new URL("sw.js", BASE).href, { scope: BASE.pathname }).catch((e) => console.warn("[Voice Manual] Offline support unavailable:", e));
    });
  }

  const DISMISS_KEY = "voice_manual_install_dismissed";
  const standalone = window.matchMedia("(display-mode: standalone)").matches || navigator.standalone === true;
  if (standalone) return;
  let dismissed = false;
  try { dismissed = localStorage.getItem(DISMISS_KEY) === "1"; } catch (_) {}
  if (dismissed) return;

  const isIOS = /iphone|ipad|ipod/i.test(navigator.userAgent) ||
    (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);

  function showBanner(text, buttonLabel, onClick) {
    if (document.getElementById("vm-install")) return;
    const style = document.createElement("style");
    style.textContent =
      "#vm-install{position:fixed;left:16px;bottom:20px;z-index:2147482000;max-width:min(320px,calc(100vw - 120px));" +
      "display:flex;align-items:center;gap:10px;padding:10px 12px;border-radius:14px;background:#0b4fb3;color:#fff;" +
      "font:14px/1.35 system-ui,-apple-system,'Segoe UI',Roboto,Arial,sans-serif;box-shadow:0 6px 18px rgba(0,0,0,.25)}" +
      "#vm-install img{width:32px;height:32px;border-radius:8px;flex:none}" +
      "#vm-install button{font:inherit;border:0;border-radius:999px;cursor:pointer}" +
      "#vm-install .vm-go{background:#fff;color:#0b4fb3;font-weight:600;padding:6px 12px;flex:none}" +
      "#vm-install .vm-x{background:transparent;color:#fff;font-size:20px;line-height:1;padding:0 4px;flex:none}";
    document.head.appendChild(style);
    const box = document.createElement("div");
    box.id = "vm-install";
    box.setAttribute("role", "dialog");
    box.setAttribute("aria-label", "Install the Voice Manual app");
    box.innerHTML = '<img alt=""><span></span>';
    box.querySelector("img").src = new URL("app-icons/icon-192.png", BASE).href;
    box.querySelector("span").textContent = text;
    if (buttonLabel) {
      const go = document.createElement("button");
      go.className = "vm-go";
      go.textContent = buttonLabel;
      go.onclick = onClick;
      box.appendChild(go);
    }
    const x = document.createElement("button");
    x.className = "vm-x";
    x.setAttribute("aria-label", "Not now");
    x.textContent = "×";
    x.onclick = () => {
      box.remove();
      try { localStorage.setItem(DISMISS_KEY, "1"); } catch (_) {}
    };
    box.appendChild(x);
    document.body.appendChild(box);
  }

  // Chrome, Edge and Samsung Internet on Android (and desktop): offer a one-tap install.
  let deferred = null;
  window.addEventListener("beforeinstallprompt", (e) => {
    e.preventDefault();
    deferred = e;
    showBanner("Install the Voice Manual as an app", "Install", async () => {
      document.getElementById("vm-install")?.remove();
      deferred.prompt();
      await deferred.userChoice.catch(() => {});
      deferred = null;
    });
  });
  window.addEventListener("appinstalled", () => document.getElementById("vm-install")?.remove());

  // iPhone and iPad have no install button, so explain the two taps instead.
  if (isIOS) {
    window.addEventListener("load", () => {
      setTimeout(() => showBanner("To install: tap the Share button, then “Add to Home Screen”.", "", null), 1500);
    });
  }
})();
