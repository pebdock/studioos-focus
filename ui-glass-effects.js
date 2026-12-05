/* Presentation only. Reads existing DOM geometry; never owns study state. */
function uiGlassEffects() {
  "use strict";
  const doc = document;
  const html = doc.documentElement;
  const motion = matchMedia("(prefers-reduced-motion: reduce)");
  const reduce = () => doc.body.classList.contains("rm") || motion.matches;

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
    let phase = html.dataset.lgPhase;
    let animation;
    new MutationObserver(() => {
      const previousRun = runId;
      const previousPhase = phase;
      runId = window.STUDIOOS_STUDY?.current().run?.runId;
      phase = html.dataset.lgPhase;
      if (phase === previousPhase || reduce() || doc.hidden || !doc.getElementById("v-focus").classList.contains("on")) return;
      const working = phase === "work";
      const resting = previousPhase === "work" && ["paused", "break"].includes(phase);
      const confirmed = previousRun && !runId && window.STUDIOOS_STUDY?.snapshot().runs
        .some(run => run.runId === previousRun && run.status === "confirmed");
      if (!working && !resting && !confirmed) return;
      animation?.cancel();
      animation = reflection.animate([
        {opacity: 0, transform: "rotate(-40deg) scale(.96)"},
        {opacity: resting ? .5 : 1, offset: .24},
        {opacity: 0, transform: "rotate(50deg) scale(1.02)"}
      ], {duration: confirmed ? 600 : resting ? 280 : 420, easing: "ease-out"});
    }).observe(html, {attributes: true, attributeFilter: ["data-lg-phase"]});
    motion.addEventListener("change", () => { if (reduce()) animation?.cancel(); });
    doc.addEventListener("visibilitychange", () => { if (doc.hidden) animation?.cancel(); });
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
    doc.addEventListener("visibilitychange", () => { if (doc.hidden) finish(); });
    motion.addEventListener("change", () => { if (reduce()) finish(); });
  }

  // Presentation observers do no work while an entire screen is hidden.
  if ("IntersectionObserver" in window) {
    const visibility = new IntersectionObserver(entries => {
      for (const entry of entries) entry.target.classList.toggle("ui-glass-offscreen", !entry.isIntersecting);
    }, {rootMargin: "80px"});
    doc.querySelectorAll("#focusCard,#todayCard,.top").forEach(element => visibility.observe(element));
  }
}
if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", uiGlassEffects, {once: true});
else uiGlassEffects();
