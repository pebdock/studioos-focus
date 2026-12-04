import { Glass, createElement, createPortal, createRoot } from "./vendor/glisse.js";

const html = document.documentElement;
const body = document.body;
const standalone = html.dataset.glisseApp !== "focus";
const surfaces = [...document.querySelectorAll("[data-glisse-surface]")];
const opaque = matchMedia("(prefers-reduced-transparency: reduce), (prefers-contrast: more), (forced-colors: active)");
const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
const darkScheme = matchMedia("(prefers-color-scheme: dark)");
const canFrost = CSS.supports("backdrop-filter", "blur(1px)") || CSS.supports("-webkit-backdrop-filter", "blur(1px)");
const visible = new Set("IntersectionObserver" in window ? [] : surfaces);
let root;
let rendered;

function updateMaterials() {
  const enabled = canFrost && html.classList.contains("glass") && !body.classList.contains("oled") && !opaque.matches;
  const refract = enabled && html.dataset.lgPhase !== "work" && !reducedMotion.matches && !body.classList.contains("rm");
  const theme = html.classList.contains("dark") || (!html.classList.contains("light") && darkScheme.matches) ? "dark" : "light";
  const layers = enabled ? surfaces.flatMap((surface, index) => visible.has(surface) ? [{ surface, index }] : []) : [];
  const next = layers.length ? `${theme}:${refract}:${layers.map(({ index }) => index).join(",")}` : "opaque";
  if (next === rendered) return;
  rendered = next;
  if (layers.length) root ??= createRoot(document.createElement("div"));
  root?.render(layers.map(({ surface, index }) => createPortal(
    createElement(Glass, {
      className: "focus-glisse",
      variant: "regular",
      "aria-hidden": "true",
      "data-theme": theme,
      "data-glisse-refraction": refract && surface.dataset.glisseSurface === "lens" ? undefined : "off"
    }),
    surface,
    String(index)
  )));
}

// Standalone pages inherit the appearance of Focus, including direct entry and offline reloads.
function applyStandaloneAppearance() {
  let settings = {};
  try { settings = JSON.parse(localStorage.getItem("sfocus.settings")) || {}; } catch { /* Use the default appearance. */ }
  html.classList.toggle("glass", settings.look !== "std");
  html.classList.toggle("light", settings.theme === "light");
  html.classList.toggle("dark", settings.theme === "dark");
  html.dataset.theme = settings.theme === "light" || settings.theme === "dark" ? settings.theme : "auto";
  body.classList.toggle("rm", settings.rm === true);
  const tint = Number(settings.glass ?? 50);
  html.style.setProperty("--glass-tint", String(Number.isFinite(tint) ? Math.min(100, Math.max(0, tint)) / 100 : .5));
  updateMaterials();
}

for (const preference of [opaque, reducedMotion, darkScheme]) preference.addEventListener("change", updateMaterials);
if ("IntersectionObserver" in window) {
  const visibility = new IntersectionObserver(entries => {
    for (const { target, isIntersecting } of entries) {
      if (isIntersecting) visible.add(target);
      else visible.delete(target);
    }
    updateMaterials();
  }, { rootMargin: "140px" });
  surfaces.forEach(surface => visibility.observe(surface));
}

if (standalone) {
  window.addEventListener("pageshow", applyStandaloneAppearance);
  window.addEventListener("storage", event => {
    if (event.key === "sfocus.settings" || event.key === null) applyStandaloneAppearance();
  });
  applyStandaloneAppearance();
} else {
  const appearance = new MutationObserver(updateMaterials);
  appearance.observe(html, {attributeFilter: ["class", "data-lg-phase"]});
  appearance.observe(body, {attributeFilter: ["class"]});
  updateMaterials();
}
