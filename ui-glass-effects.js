/* Presentation only. Reads existing DOM geometry; never owns study state. */
function uiGlassEffects() {
  "use strict";
  const doc = document;
  const html = doc.documentElement;
  const reduced = matchMedia("(prefers-reduced-motion: reduce), (prefers-reduced-transparency: reduce), (forced-colors: active)");
  const canReflect = () => !reduced.matches && !doc.hidden && html.classList.contains("glass") &&
    !doc.body.classList.contains("rm") && !doc.body.classList.contains("oled") &&
    html.dataset.lgPhase !== "work" && html.dataset.atmosphere !== "essential";
  const surfaces = ".top,#focusCard,#tabbar,#island,.sheet>div,.ui-glass-dialog,.lg-seg";
  let lightFrame = 0;
  let lightTarget = null;
  let lightX = 0;
  let lightY = 0;
  let bounds = null;
  let lastPoint = "";
  function light(event) {
    if (!canReflect() || (event.type === "pointermove" && event.pointerType === "touch")) return;
    const target = event.target.closest?.(surfaces);
    if (!target) return;
    if (lightTarget !== target) {
      bounds = null;
      lastPoint = "";
    }
    lightTarget = target;
    lightX = event.clientX;
    lightY = event.clientY;
    if (lightFrame) return;
    lightFrame = requestAnimationFrame(() => {
      lightFrame = 0;
      if (!canReflect() || !lightTarget?.isConnected) return;
      bounds ||= lightTarget.getBoundingClientRect();
      if (!bounds.width || !bounds.height) return;
      const snap = fraction => Math.round(Math.max(0, Math.min(100, 100 * fraction)) / 2) * 2;
      const x = snap((lightX - bounds.left) / bounds.width), y = snap((lightY - bounds.top) / bounds.height);
      const point = `${x}:${y}`;
      if (point === lastPoint) return;
      lastPoint = point;
      lightTarget.style.setProperty("--ui-light-x", `${x}%`);
      lightTarget.style.setProperty("--ui-light-y", `${y}%`);
    });
  }
  doc.addEventListener("pointermove", light, {passive: true});
  doc.addEventListener("pointerdown", light, {passive: true});
  const refreshBounds = () => {bounds = null;};
  doc.addEventListener("scroll", refreshBounds, {passive: true, capture: true});
  window.addEventListener("resize", refreshBounds, {passive: true});

  // The existing neutral-centre map is shared; no additional image or network request.
  const map = doc.querySelector("#lgLens feImage")?.getAttribute("href");
  if (map && CSS.supports("backdrop-filter", "url(#ui-glass-lens)")) {
    const svg = doc.createElementNS("http://www.w3.org/2000/svg", "svg");
    svg.setAttribute("width", "0");
    svg.setAttribute("height", "0");
    svg.setAttribute("aria-hidden", "true");
    svg.style.position = "absolute";
    // Subtle channel separation, confined by the neutral map to the outer rim.
    svg.innerHTML = `<defs><filter id="ui-glass-lens" x="0" y="0" width="1" height="1" primitiveUnits="objectBoundingBox" color-interpolation-filters="sRGB">
      <feImage href="${map}" x="0" y="0" width="1" height="1" preserveAspectRatio="none" result="edge"/>
      <feDisplacementMap in="SourceGraphic" in2="edge" scale=".012" xChannelSelector="R" yChannelSelector="G" result="red"/>
      <feColorMatrix in="red" type="matrix" values="1 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 1 0" result="r"/>
      <feDisplacementMap in="SourceGraphic" in2="edge" scale=".015" xChannelSelector="R" yChannelSelector="G" result="green"/>
      <feColorMatrix in="green" type="matrix" values="0 0 0 0 0 0 1 0 0 0 0 0 0 0 0 0 0 0 1 0" result="g"/>
      <feDisplacementMap in="SourceGraphic" in2="edge" scale=".018" xChannelSelector="R" yChannelSelector="G" result="blue"/>
      <feColorMatrix in="blue" type="matrix" values="0 0 0 0 0 0 0 0 0 0 0 0 1 0 0 0 0 0 1 0" result="b"/>
      <feBlend in="r" in2="g" mode="screen" result="rg"/><feBlend in="rg" in2="b" mode="screen"/>
    </filter></defs>`;
    doc.body.appendChild(svg);
    html.classList.add("ui-glass-lens-ready");
  }

  // The experimental tilt is optional and uses one frame only when readings change.
  if (typeof DeviceOrientationEvent !== "undefined" && typeof DeviceOrientationEvent.requestPermission !== "function") {
    let tiltFrame = 0, tiltX = 50, tiltY = 0, previousTilt = "";
    addEventListener("deviceorientation", event => {
      if (html.dataset.motion !== "experimental" || !canReflect() ||
          !Number.isFinite(event.gamma) || !Number.isFinite(event.beta)) return;
      tiltX = Math.round(Math.max(35, Math.min(65, 50 + event.gamma / 6)));
      tiltY = Math.round(Math.max(0, Math.min(20, event.beta / 8)));
      if (tiltFrame) return;
      tiltFrame = requestAnimationFrame(() => {
        tiltFrame = 0;
        if (!canReflect() || html.dataset.motion !== "experimental") return;
        const key = `${tiltX}:${tiltY}`;
        if (key === previousTilt) return;
        previousTilt = key;
        html.style.setProperty("--ui-tilt-x", `${tiltX}%`);
        html.style.setProperty("--ui-tilt-y", `${tiltY}%`);
      });
    }, {passive: true});
  }

  const steps = doc.getElementById("steps");
  if (steps) {
    const decorateChecks = () => {
      for (const check of steps.querySelectorAll(".ckb.s2")) {
        if (check.querySelector(".ui-glass-check")) continue;
        const svg = doc.createElementNS("http://www.w3.org/2000/svg", "svg");
        svg.setAttribute("viewBox", "0 0 24 24");
        svg.setAttribute("aria-hidden", "true");
        svg.setAttribute("class", "ui-glass-check");
        svg.innerHTML = '<path d="m5 12 4.5 4.5L19 7"/>';
        check.appendChild(svg);
      }
    };
    new MutationObserver(decorateChecks).observe(steps, {subtree: true, childList: true});
    decorateChecks();
  }

  // Presentation observers do no work while an entire screen is hidden.
  if ("IntersectionObserver" in window) {
    const visibility = new IntersectionObserver(entries => {
      for (const entry of entries) entry.target.classList.toggle("ui-glass-offscreen", !entry.isIntersecting);
    }, {rootMargin: "80px"});
    doc.querySelectorAll("#focusCard,.top").forEach(element => visibility.observe(element));
  }
}
if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", uiGlassEffects, {once: true});
else uiGlassEffects();
