// ---------------------------------------------------------------------------
// Shared by both pages: DOM helpers, storage, theme, installable app (PWA)
// ---------------------------------------------------------------------------
export const $ = (s, r = document) => r.querySelector(s);
export const $$ = (s, r = document) => [...r.querySelectorAll(s)];
export const LS = {
  get: (k, d = null) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } },
  set: (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} },
  del: (k) => { try { localStorage.removeItem(k); } catch {} },
};

// ---- theme
const root = document.documentElement;
const savedTheme = LS.get("ies.theme");
if (savedTheme) root.dataset.theme = savedTheme;
else if (matchMedia("(prefers-color-scheme: dark)").matches) root.dataset.theme = "dark";
$("#themeBtn")?.addEventListener("click", () => {
  const t = root.dataset.theme === "dark" ? "light" : "dark";
  root.dataset.theme = t;
  LS.set("ies.theme", t);
});

// ---- installable app: service worker + Install button
export const isInstalled = () =>
  matchMedia("(display-mode: standalone)").matches || matchMedia("(display-mode: window-controls-overlay)").matches || navigator.standalone === true;

if ("serviceWorker" in navigator && location.protocol !== "file:") {
  addEventListener("load", () => navigator.serviceWorker.register("sw.js").catch((e) => console.warn("Service worker:", e)));
}

const installBtn = $("#installBtn");
let deferredPrompt = null;
if (installBtn && !isInstalled()) {
  addEventListener("beforeinstallprompt", (e) => {
    e.preventDefault(); deferredPrompt = e; installBtn.hidden = false;
  });
  const isIOS = /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  if (isIOS) installBtn.hidden = false; // Safari has no prompt; show instructions instead
  installBtn.addEventListener("click", async () => {
    if (deferredPrompt) {
      deferredPrompt.prompt();
      const { outcome } = await deferredPrompt.userChoice.catch(() => ({}));
      if (outcome === "accepted") installBtn.hidden = true;
      deferredPrompt = null;
    } else if (isIOS) {
      alert("To install on iPad / iPhone:\n\n1. Tap the Share button in Safari\n2. Choose “Add to Home Screen”\n\nThe app then opens full-screen, and the upload box lets you pick from Photos or Files.");
    } else {
      alert("Use your browser menu → “Install app” (Chrome / Edge) to install Image Editing.");
    }
  });
  addEventListener("appinstalled", () => (installBtn.hidden = true));
}
