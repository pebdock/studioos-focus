import { Glass, createElement, createPortal, createRoot } from "./vendor/glisse.js";

// Presentation only: keep native controls, DOM events, IDs and study state intact.
const html = document.documentElement;
const body = document.body;
const standalone = html.dataset.glisseApp !== "focus";
const opaque = matchMedia("(prefers-reduced-transparency: reduce), (prefers-contrast: more), (forced-colors: active)");
const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
const darkScheme = matchMedia("(prefers-color-scheme: dark)");
const canFrost = CSS.supports("backdrop-filter", "blur(1px)") || CSS.supports("-webkit-backdrop-filter", "blur(1px)");
const panels = ".card,.sess,.sheet>div,.rel-card,.ui-glass-dialog,.pwatop,.prop,.kpi,.coverage-metric,.rp-card,.rp-big,.rp-mode,.rp-opt,.rp-kpis>div,.rp-results,.rp-material";
const lenses = "#tabbar,#island,#tabInd,.lg-seg,.lg-seg-ind,#lgStatus,.ui-glass-guide-open,.ui-glass-close,.top .chips.lg-popover,.btn,.chipbtn,.ckb,.pill,.rp-btn,.rp-ghost,.rp-back,.rp-a,.rp-chip,.rp-file";
const selector = "[data-glisse-surface]," + panels + "," + lenses;
const records = new Map();
const visible = new Set();
const initial = new Set(document.querySelectorAll("[data-glisse-surface],.ui-glass-dialog,.ui-glass-guide-open"));
let serial = 0, root, rendered = "", frame = 0, scanPending = true, sceneTheme;
const scene = document.createElement("img");
scene.className = "focus-glisse-scene";
scene.alt = "";
scene.setAttribute("aria-hidden", "true");
scene.setAttribute("data-glisse-backdrop", "");
scene.draggable = false;
scene.hidden = true;
body.prepend(scene);

// A real, local optical source for WebKit/Firefox as well as large lenses in
// Chromium. It is intentionally static; Glisse, not CSS, performs refraction.
function setScene(theme) {
  if (sceneTheme === theme) return;
  sceneTheme = theme;
  const dark = theme === "dark";
  const bg = dark ? "#101724" : "#edf1fb";
  const a = dark ? "#274777" : "#b9d1ff";
  const b = dark ? "#384669" : "#d1c5f7";
  const c = dark ? "#183e49" : "#bce6e4";
  const line = dark ? "#819ac7" : "#7299d1";
  const svg = '<svg xmlns="http://www.w3.org/2000/svg" width="1000" height="1000" viewBox="0 0 1000 1000"><defs><linearGradient id="a" x2="1" y2="1"><stop stop-color="'+a+'"/><stop offset="1" stop-color="'+b+'"/></linearGradient><radialGradient id="b"><stop stop-color="'+c+'"/><stop offset="1" stop-color="'+bg+'"/></radialGradient></defs><rect width="1000" height="1000" fill="'+bg+'"/><path d="M-180 220Q240 -60 560 200T1190 120L1190 370Q800 530 510 350T-180 430Z" fill="url(#a)" opacity=".72"/><ellipse cx="830" cy="790" rx="480" ry="370" fill="url(#b)"/><g fill="none" stroke="'+line+'" stroke-width="2.5" opacity=".28"><path d="M-120 295Q240 5 550 250T1150 205"/><path d="M-120 322Q240 32 550 277T1150 232"/><path d="M-120 349Q240 59 550 304T1150 259"/><path d="M-80 810Q270 490 580 710T1120 680"/><path d="M-80 838Q270 518 580 738T1120 708"/></g></svg>';
  scene.src = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svg);
}

function schedule(scan = false) {
  scanPending ||= scan;
  if (!frame) frame = requestAnimationFrame(() => {
    frame = 0;
    if (scanPending) { scanPending = false; discover(); }
    updateMaterials();
  });
}

const visibility = "IntersectionObserver" in window ? new IntersectionObserver(entries => {
  for (const { target, isIntersecting } of entries) {
    if (!records.has(target)) continue;
    if (isIntersecting) visible.add(target); else visible.delete(target);
  }
  schedule();
}, { rootMargin: "24px" }) : null;

function discover() {
  const found = new Set(document.querySelectorAll(selector));
  for (const [surface, rec] of records) {
    if (found.has(surface)) continue;
    visibility?.unobserve(surface);
    visible.delete(surface);
    rec.mount?.remove();
    surface.removeAttribute("data-glisse-auto");
    surface.removeAttribute("data-glisse-relative");
    records.delete(surface);
  }
  for (const surface of found) {
    if (surface.closest("#standby,.focus-glisse,.focus-glisse-mount") || surface.matches("input,select,textarea")) continue;
    if (records.has(surface)) continue;
    const type = surface.dataset.glisseSurface || (surface.matches(lenses) ? "lens" : "panel");
    surface.dataset.glisseAuto = type;
    if (getComputedStyle(surface).position === "static") surface.dataset.glisseRelative = "";
    records.set(surface, { id: ++serial, type, direct: initial.has(surface), mount: null });
    if (visibility) visibility.observe(surface); else visible.add(surface);
  }
}

function eligible(surface) {
  return surface.isConnected && surface.getClientRects().length > 0 &&
    !surface.closest("[hidden],#standby,.ui-glass-offscreen") &&
    !surface.matches("#island:not(.on),.ui-glass-dialog:not(:popover-open)");
}

function updateMaterials() {
  const enabled = canFrost && html.classList.contains("glass") && !body.classList.contains("oled") && !opaque.matches;
  const refract = enabled && !reducedMotion.matches && !body.classList.contains("rm");
  const theme = html.classList.contains("dark") || (!html.classList.contains("light") && darkScheme.matches) ? "dark" : "light";
  scene.hidden = !enabled;
  if (enabled) setScene(theme);
  // Prioritize visible navigation and cards; cap optical work on small/mobile
  // screens and during the timer. Other surfaces keep the glass CSS material.
  const budget = html.dataset.lgPhase === "work" ? 14 : matchMedia("(max-width: 700px)").matches ? 24 : 38;
  const rank = s => s.matches("#tabbar,#tabInd,#island,#focusCard,.ui-glass-dialog,.sheet>div,.rel-card") ? 0 :
    s.matches(".top,.card,.rp-card,.lg-seg,.rp-material,.rp-results") ? 1 : 2;
  const active = enabled ? [...visible].filter(eligible).sort((a,b) => rank(a)-rank(b)).slice(0,budget) : [];
  const layers = active.map(surface => {
    const rec = records.get(surface);
    if (!rec.direct) {
      // A detached mount remains safe to unmount if the app replaces innerHTML.
      if (!rec.mount || rec.mount.parentNode !== surface) {
        rec.mount = document.createElement("span");
        rec.mount.className = "focus-glisse-mount";
        rec.mount.setAttribute("aria-hidden", "true");
        surface.append(rec.mount);
      }
    }
    return { surface, rec, target: rec.direct ? surface : rec.mount };
  });
  const next = layers.length ? theme + ":" + refract + ":" + layers.map(({rec})=>rec.id).join(",") : "opaque";
  // A replaced mount must be rendered even when the visible IDs are unchanged.
  const replaced = layers.some(({rec,target}) => rec.lastTarget !== target);
  if (next === rendered && !replaced) return;
  rendered = next;
  for (const {rec,target} of layers) rec.lastTarget = target;
  if (layers.length) root ??= createRoot(document.createElement("div"));
  root?.render(layers.map(({rec,target}) => createPortal(
    createElement(Glass, {
      className: "focus-glisse",
      variant: "regular",
      "aria-hidden": "true",
      "data-theme": theme,
      "data-glisse-refraction": refract ? undefined : "off"
    }), target, String(rec.id))));
}

function applyStandaloneAppearance() {
  let settings = {};
  try { settings = JSON.parse(localStorage.getItem("sfocus.settings")) || {}; } catch { /* Default appearance. */ }
  html.classList.toggle("glass", settings.look !== "std");
  html.classList.toggle("light", settings.theme === "light");
  html.classList.toggle("dark", settings.theme === "dark");
  html.dataset.theme = settings.theme === "light" || settings.theme === "dark" ? settings.theme : "auto";
  body.classList.toggle("rm", settings.rm === true);
  const tint = Number(settings.glass ?? 50);
  html.style.setProperty("--glass-tint", String(Number.isFinite(tint) ? Math.min(100, Math.max(0, tint)) / 100 : .5));
  schedule(true);
}

for (const preference of [opaque, reducedMotion, darkScheme]) preference.addEventListener("change", () => schedule());
window.addEventListener("resize", () => schedule(), { passive: true });
document.addEventListener("toggle", () => schedule(true), true);
const appearance = new MutationObserver(() => schedule());
appearance.observe(html, {attributeFilter: ["class", "data-lg-phase"]});
appearance.observe(body, {attributeFilter: ["class"]});
const dom = new MutationObserver(changes => {
  for (const change of changes) {
    if (change.target.closest?.(".focus-glisse,.focus-glisse-mount")) continue;
    if ([...change.addedNodes,...change.removedNodes].some(node => node.nodeType === 1 &&
      !node.matches(".focus-glisse,.focus-glisse-scene") &&
      (node.matches(selector + ",.focus-glisse-mount") || node.querySelector(selector)))) {
      schedule(true); break;
    }
  }
});
dom.observe(body, {childList:true,subtree:true});

if (standalone) {
  window.addEventListener("pageshow", applyStandaloneAppearance);
  window.addEventListener("storage", event => {
    if (event.key === "sfocus.settings" || event.key === null) applyStandaloneAppearance();
  });
  applyStandaloneAppearance();
} else schedule(true);
