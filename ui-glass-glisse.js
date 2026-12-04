import { Glass, createElement, createPortal, createRoot } from "./vendor/glisse.js";

// Keep the app's elements, event handlers and navigation in the existing DOM.
const html = document.documentElement;
const body = document.body;
const surfaces = [...document.querySelectorAll(".top, #focusCard, #tabbar, #island")];
const opaque = matchMedia("(prefers-reduced-transparency: reduce), (prefers-contrast: more), (forced-colors: active)");
const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
const darkScheme = matchMedia("(prefers-color-scheme: dark)");
const canFrost = CSS.supports("backdrop-filter", "blur(1px)") || CSS.supports("-webkit-backdrop-filter", "blur(1px)");
let root;
let rendered;

function updateMaterials() {
  const enabled = canFrost && html.classList.contains("glass") && !body.classList.contains("oled") && !opaque.matches;
  const refract = enabled && html.dataset.lgPhase !== "work" && !reducedMotion.matches && !body.classList.contains("rm");
  const theme = html.classList.contains("dark") || (!html.classList.contains("light") && darkScheme.matches) ? "dark" : "light";
  const next = enabled ? `${theme} ${refract}` : "opaque";
  if (next === rendered) return;
  rendered = next;
  if (enabled) root ??= createRoot(document.createElement("div"));
  root?.render(enabled ? surfaces.map((surface) => createPortal(
    createElement(Glass, {
      className: "focus-glisse",
      variant: "regular",
      "aria-hidden": "true",
      "data-theme": theme,
      "data-glisse-refraction": refract && surface.matches("#tabbar, #island") ? undefined : "off"
    }),
    surface,
    surface.id || "header"
  )) : null);
}

for (const preference of [opaque, reducedMotion, darkScheme]) preference.addEventListener("change", updateMaterials);
const appearance = new MutationObserver(updateMaterials);
appearance.observe(html, {attributeFilter: ["class", "data-lg-phase"]});
appearance.observe(body, {attributeFilter: ["class"]});
updateMaterials();
