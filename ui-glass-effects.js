/* Presentation only. Reads existing DOM geometry; never owns study state. */
function uiGlassEffects() {
  "use strict";
  const doc = document;
  const html = doc.documentElement;
  const reduce = () => doc.body.classList.contains("rm") || matchMedia("(prefers-reduced-motion: reduce)").matches;
  const surfaces = ".top,#focusCard,.sess,#tabbar,#island,.sheet>div,.ui-glass-dialog,.lg-seg";
  let lightFrame = 0;
  let lightTarget = null;
  let lightX = 0;
  let lightY = 0;
  function light(event) {
    if (reduce()) return;
    const target = event.target.closest?.(surfaces);
    if (!target) return;
    lightTarget = target;
    lightX = event.clientX;
    lightY = event.clientY;
    if (lightFrame) return;
    lightFrame = requestAnimationFrame(() => {
      lightFrame = 0;
      const bounds = lightTarget.getBoundingClientRect();
      if (!bounds.width || !bounds.height) return;
      lightTarget.style.setProperty("--ui-light-x", `${Math.max(0, Math.min(100, (lightX - bounds.left) / bounds.width * 100))}%`);
      lightTarget.style.setProperty("--ui-light-y", `${Math.max(0, Math.min(100, (lightY - bounds.top) / bounds.height * 100))}%`);
    });
  }
  doc.addEventListener("pointermove", light, {passive: true});
  doc.addEventListener("pointerdown", light, {passive: true});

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

  // No permission request: iOS devices requiring consent retain pointer reflections.
  if (typeof DeviceOrientationEvent !== "undefined" && typeof DeviceOrientationEvent.requestPermission !== "function") {
    addEventListener("deviceorientation", event => {
      if (reduce() || !Number.isFinite(event.gamma) || !Number.isFinite(event.beta)) return;
      html.style.setProperty("--ui-tilt-x", `${Math.max(35, Math.min(65, 50 + event.gamma / 6))}%`);
      html.style.setProperty("--ui-tilt-y", `${Math.max(0, Math.min(20, event.beta / 8))}%`);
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

  // The checklist already owns durations and states; the scale is decorative.
  const scale = doc.getElementById("ui-glass-ring-steps");
  if (steps && scale) {
    let last = "";
    const drawScale = () => {
      const items = [...steps.querySelectorAll("[data-focus-min]")].flatMap(item => {
        const duration = Number(item.dataset.focusMin);
        return duration > 0 && Number.isFinite(duration)
          ? [[duration, item.classList.contains("cur"), item.classList.contains("ck2")]]
          : [];
      });
      const signature = JSON.stringify(items);
      if (signature === last) return;
      last = signature;
      const total = items.reduce((sum, [duration]) => sum + duration, 0);
      let offset = 0;
      scale.replaceChildren(...items.map(([duration, current, complete]) => {
        const length = duration / total * 100;
        const gap = Math.min(1.05, length / 4);
        const segment = doc.createElementNS("http://www.w3.org/2000/svg", "circle");
        for (const [key, value] of Object.entries({
          cx: 150, cy: 150, r: 132, pathLength: 100,
          "stroke-dasharray": `${length - gap} ${100 - length + gap}`,
          "stroke-dashoffset": -offset,
          class: current ? "current" : complete ? "complete" : "pending"
        })) segment.setAttribute(key, value);
        offset += length;
        return segment;
      }));
    };
    new MutationObserver(drawScale).observe(steps, {
      subtree: true, childList: true, attributes: true, attributeFilter: ["class"]
    });
    drawScale();
  }

  // Trigger a short highlight for the same run the timer already displays.
  const reflection = doc.querySelector(".focus-reflection");
  if (reflection) {
    let runId = window.STUDIOOS_STUDY?.current().run?.runId;
    let animation;
    new MutationObserver(() => {
      const previous = runId;
      runId = window.STUDIOOS_STUDY?.current().run?.runId;
      if (reduce() || doc.hidden || !doc.getElementById("v-focus").classList.contains("on")) return;
      const started = !previous && runId && html.dataset.lgPhase === "work";
      const confirmed = previous && !runId && window.STUDIOOS_STUDY?.snapshot().runs
        .some(run => run.runId === previous && run.status === "confirmed");
      if (!started && !confirmed) return;
      animation?.cancel();
      animation = reflection.animate([
        {opacity: 0, transform: "rotate(-40deg) scale(.93)"},
        {opacity: 1, offset: .24},
        {opacity: 0, transform: "rotate(50deg) scale(1.03)"}
      ], {duration: confirmed ? 650 : 500, easing: "ease-out"});
    }).observe(html, {attributes: true, attributeFilter: ["data-lg-phase"]});
  }

  // Observe the completed navigation update. The app still selects and scrolls synchronously.
  const stage = doc.querySelector(".lg-views");
  if (stage) {
    const views = [...doc.querySelectorAll("#tabbar [aria-controls]")]
      .map(tab => doc.getElementById(tab.getAttribute("aria-controls")))
      .filter(view => view?.parentElement === stage);
    let selected = views.find(view => view.classList.contains("on"));
    let leaving = null;
    const finish = () => {
      if (!leaving) return;
      leaving.inert = false;
      leaving.classList.remove("lg-view-exit");
      leaving = null;
    };
    const observer = new MutationObserver(() => {
      const current = views.find(view => view.classList.contains("on"));
      if (!current || current === selected) return;
      finish();
      if (selected && !reduce()) {
        stage.dataset.lgDirection = views.indexOf(current) > views.indexOf(selected) ? "forward" : "backward";
        leaving = selected;
        leaving.inert = true;
        leaving.classList.add("lg-view-exit");
      } else {
        delete stage.dataset.lgDirection;
      }
      selected = current;
    });
    for (const view of views) observer.observe(view, {attributes: true, attributeFilter: ["class"]});
    const cleanup = event => {
      if (event.target === leaving && event.animationName === "lg-view-out") finish();
    };
    stage.addEventListener("animationend", cleanup);
    stage.addEventListener("animationcancel", cleanup);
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
