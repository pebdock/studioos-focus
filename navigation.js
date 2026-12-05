/* The dock tracks a horizontal scrub with a finite spring.
   Layout is read at the gesture boundary; animation frames only write the lens transform. */
(function (root) {
  "use strict";
  const motion = root.STUDIOOS_MOTION || (typeof require === "function" ? require("./motion.js") : null);
  const dragSpring = motion ? motion.params(.24, 0) : { stiffness: 685, damping: 2 * Math.sqrt(685) };
  const axes = [["x", "vx"], ["y", "vy"], ["sx", "vsx"], ["sy", "vsy"]];
  const clamp = (value, min, max) => Math.max(min, Math.min(max, value));

  function mount(bar, {
    select,
    reducedMotion = () => false,
    strength = () => 1,
    raf = requestAnimationFrame,
    caf = cancelAnimationFrame,
    now = () => performance.now()
  } = {}) {
    const tabs = Array.from(bar.querySelectorAll(".tab"));
    const indicator = bar.querySelector("#tabInd");
    const doc = bar.ownerDocument;
    const win = doc.defaultView;
    const motionPreference = win?.matchMedia?.("(prefers-reduced-motion: reduce)");
    const state = { x: 0, y: 0, vx: 0, vy: 0, sx: 1, sy: 1, vsx: 0, vsy: 0 };
    const target = { x: 0, y: 0, sx: 1, sy: 1 };
    let geometry = [], bounds, gesture = null, previewed = null, captureClickUntil = 0;
    let pending = null, previousFrame = null, deadline = 0, ready = false, destroyed = false;
    let releaseAmount, releaseSpring, paintedTransform;

    function measure() {
      geometry = tabs.map(tab => ({
        tab, rect: tab.getBoundingClientRect(),
        x: tab.offsetLeft, y: tab.offsetTop, w: tab.offsetWidth, h: tab.offsetHeight
      })).filter(({ w, h }) => w && h);
      if (!geometry.length) return;
      bounds = {
        minX: Math.min(...geometry.map(tab => tab.x)),
        maxX: Math.max(...geometry.map(tab => tab.x)),
        minY: Math.min(...geometry.map(tab => tab.y)),
        maxY: Math.max(...geometry.map(tab => tab.y)),
        left: Math.min(...geometry.map(tab => tab.rect.left)),
        right: Math.max(...geometry.map(tab => tab.rect.right)),
        top: Math.min(...geometry.map(tab => tab.rect.top)),
        bottom: Math.max(...geometry.map(tab => tab.rect.bottom))
      };
    }

    const selected = () => geometry.find(({ tab }) => tab.getAttribute("aria-selected") === "true");
    const amount = () => clamp(strength(), .2, 1);

    function nearest(x, y) {
      if (x < bounds.left - 10 || x > bounds.right + 10 || y < bounds.top - 10 || y > bounds.bottom + 10) return null;
      let candidate = null, shortest = Infinity;
      for (const entry of geometry) {
        const { rect } = entry;
        if (x >= rect.left && x <= rect.right && y >= rect.top && y <= rect.bottom) return entry;
        const dx = x - (rect.left + rect.right) / 2;
        const dy = y - (rect.top + rect.bottom) / 2;
        const distance = dx * dx + dy * dy;
        if (distance < shortest) {
          shortest = distance;
          candidate = entry;
        }
      }
      return candidate;
    }

    function size({ w, h }) {
      if (indicator.style.width !== w + "px") indicator.style.width = w + "px";
      if (indicator.style.height !== h + "px") indicator.style.height = h + "px";
    }

    function paint() {
      const transform = `translate3d(${state.x.toFixed(3)}px,${state.y.toFixed(3)}px,0) scale(${state.sx.toFixed(4)},${state.sy.toFixed(4)})`;
      if (paintedTransform === transform) return;
      indicator.style.transform = paintedTransform = transform;
    }

    function snap() {
      if (pending !== null) caf(pending);
      pending = previousFrame = null;
      bar.classList.remove("nav-moving");
      for (const [position, velocity] of axes) {
        state[position] = target[position];
        state[velocity] = 0;
      }
      paint();
    }

    function spring() {
      if (gesture?.dragging) return dragSpring;
      const next = amount();
      if (releaseAmount !== next) {
        releaseAmount = next;
        releaseSpring = motion ? motion.params(.34, .18 * next) : { stiffness: 341, damping: 32 };
      }
      return releaseSpring;
    }

    function frame(stamp) {
      pending = null;
      if (reducedMotion() || doc.hidden) {
        cancel();
        return;
      }
      const time = Number.isFinite(stamp) ? stamp : now();
      const dt = Math.max(.001, (time - (previousFrame ?? time - 1000 / 60)) / 1000);
      previousFrame = time;
      const { stiffness, damping } = spring();
      const halfDamping = damping / 2;
      const frequency = Math.sqrt(Math.max(0, stiffness - halfDamping * halfDamping));
      const cosine = Math.cos(frequency * dt);
      const sine = frequency > .0001 ? Math.sin(frequency * dt) / frequency : dt;
      const decay = Math.exp(-halfDamping * dt);
      // Exact damped step for a fixed target, stable across different refresh rates and dropped frames.
      const positionScale = decay * (cosine + halfDamping * sine);
      const velocityMix = decay * sine;
      const velocityScale = decay * (cosine - halfDamping * sine);
      for (const [position, velocity] of axes) {
        const offset = state[position] - target[position];
        const speed = state[velocity];
        state[position] = target[position] + offset * positionScale + speed * velocityMix;
        state[velocity] = speed * velocityScale - stiffness * offset * velocityMix;
      }
      state.x = clamp(state.x, bounds.minX - 2, bounds.maxX + 2);
      state.y = clamp(state.y, bounds.minY - 2, bounds.maxY + 2);
      state.sx = clamp(state.sx, .9, 1.26);
      state.sy = clamp(state.sy, .9, 1.26);
      if (time >= deadline || (
        Math.abs(target.x - state.x) + Math.abs(target.y - state.y) < .15 &&
        Math.abs(state.vx) + Math.abs(state.vy) < 1 &&
        Math.abs(target.sx - state.sx) + Math.abs(target.sy - state.sy) < .001 &&
        Math.abs(state.vsx) + Math.abs(state.vsy) < .015
      )) {
        snap();
        return;
      }
      paint();
      pending = raf(frame);
    }

    function animate() {
      if (reducedMotion() || doc.hidden) {
        snap();
        return;
      }
      deadline = now() + 680;
      if (pending === null) {
        bar.classList.add("nav-moving");
        pending = raf(frame);
      }
    }

    function aim(entry) {
      size(entry);
      target.x = entry.x;
      target.y = entry.y;
      target.sx = target.sy = 1;
    }

    function sync({ immediate = false, remeasure = true } = {}) {
      if (destroyed || gesture?.dragging) return;
      if (remeasure) measure();
      const active = selected();
      if (!active) {
        snap();
        ready = false;
        return;
      }
      const atTarget = active.x === target.x && active.y === target.y && target.sx === 1 && target.sy === 1;
      aim(active);
      if (immediate || !ready || reducedMotion()) {
        ready = true;
        snap();
      } else if (!atTarget) {
        animate();
      }
    }

    function setPreview(tab) {
      if (previewed === tab) return;
      previewed?.classList.remove("nav-preview");
      previewed = tab;
      previewed?.classList.add("nav-preview");
    }

    function onMove(event) {
      if (event.pointerId !== gesture?.id) return;
      const drag = gesture;
      const dx = event.clientX - drag.startX, dy = event.clientY - drag.startY;
      if (!drag.dragging) {
        const threshold = drag.type === "mouse" ? 5 : 8;
        if (Math.abs(dy) >= threshold && Math.abs(dy) > Math.abs(dx)) {
          end();
          return;
        }
        if (Math.abs(dx) < threshold || Math.abs(dx) < 1.15 * Math.abs(dy)) return;
        drag.dragging = true;
        bar.classList.add("nav-scrub");
        try { bar.setPointerCapture?.(drag.id); } catch { /* Document listeners still track the pointer. */ }
      }
      const candidate = nearest(event.clientX, event.clientY);
      setPreview(candidate?.tab ?? null);
      if (reducedMotion()) {
        aim(candidate || selected() || drag.origin);
      } else {
        const time = event.timeStamp;
        const speed = clamp((event.clientX - drag.lastX) / Math.max(8, time - drag.lastTime) * 1000, -900, 900);
        const force = amount(), lift = 1 + .10 * force, stretch = Math.abs(speed) / 18000 * force;
        drag.vx = (drag.vx + speed) / 2;
        drag.lastX = event.clientX;
        drag.lastTime = time;
        size(drag.origin);
        target.x = clamp(drag.origin.x + dx, bounds.minX, bounds.maxX);
        target.y = clamp(drag.origin.y + dy * .15, bounds.minY, bounds.maxY);
        target.sx = lift * (1 + stretch);
        target.sy = lift * (1 - stretch * .55);
      }
      animate();
    }

    function end(event, commit = false) {
      const drag = gesture;
      if (!drag) return;
      const candidate = commit && drag.dragging ? nearest(event.clientX, event.clientY) : null;
      gesture = null;
      doc.removeEventListener("pointermove", onMove, true);
      doc.removeEventListener("pointerup", onUp, true);
      doc.removeEventListener("pointercancel", onCancel, true);
      doc.removeEventListener("keydown", onKey, true);
      if (bar.hasPointerCapture?.(drag.id)) bar.releasePointerCapture(drag.id);
      bar.classList.remove("nav-scrub");
      setPreview(null);
      if (drag.dragging || !commit) captureClickUntil = now() + 500;
      if (candidate) {
        if (!reducedMotion()) {
          const velocity = event.timeStamp - drag.lastTime < 90 ? drag.vx : 0;
          state.vx = clamp(state.vx + velocity * .18 * amount(), -420, 420);
        }
        select(candidate.tab.dataset.v);
        if (drag.type === "mouse") candidate.tab.focus({ preventScroll: true });
      }
      if (drag.dragging) sync({ remeasure: false });
    }

    function onDown(event) {
      if (gesture) {
        if (event.pointerId !== gesture.id) end();
        return;
      }
      if (event.isPrimary === false || event.button !== 0) return;
      captureClickUntil = 0;
      const tab = event.target.closest(".tab");
      if (!tab) return;
      measure();
      const origin = geometry.find(entry => entry.tab === tab);
      if (!origin) return;
      gesture = {
        id: event.pointerId, type: event.pointerType, origin, dragging: false,
        startX: event.clientX, startY: event.clientY, lastX: event.clientX, lastTime: event.timeStamp, vx: 0
      };
      doc.addEventListener("pointermove", onMove, { capture: true, passive: true });
      doc.addEventListener("pointerup", onUp, true);
      doc.addEventListener("pointercancel", onCancel, true);
      doc.addEventListener("keydown", onKey, true);
    }

    function onUp(event) {
      if (event.pointerId === gesture?.id) end(event, true);
    }

    function onCancel(event) {
      if (event.pointerId === gesture?.id) end();
    }

    function onLostCapture(event) {
      if (event.target === bar) onCancel(event);
    }

    function onKey(event) {
      if (event.key === "Escape") {
        event.preventDefault();
        event.stopPropagation();
        cancel();
        if (bar.contains(doc.activeElement)) selected()?.tab.focus({ preventScroll: true });
      } else if (bar.contains(event.target) && ["ArrowLeft", "ArrowRight", "Home", "End", "Enter", " "].includes(event.key)) {
        cancel();
      }
    }

    function onClick(event) {
      if (event.detail > 0 && now() < captureClickUntil) {
        captureClickUntil = 0;
        event.preventDefault();
        event.stopImmediatePropagation();
      }
    }

    function cancel() {
      end();
      sync({ immediate: true });
    }

    const onVisibility = () => { if (doc.hidden) cancel(); };
    const onResize = () => { if (gesture) cancel(); };
    if (!indicator || !tabs.length) return { sync() {}, cancel() {}, destroy() {} };
    bar.addEventListener("pointerdown", onDown);
    bar.addEventListener("lostpointercapture", onLostCapture);
    bar.addEventListener("click", onClick, true);
    doc.addEventListener("visibilitychange", onVisibility);
    win?.addEventListener("blur", cancel);
    win?.addEventListener("resize", onResize);
    motionPreference?.addEventListener?.("change", cancel);
    sync({ immediate: true });
    return {
      sync,
      cancel,
      destroy() {
        cancel();
        destroyed = true;
        bar.removeEventListener("pointerdown", onDown);
        bar.removeEventListener("lostpointercapture", onLostCapture);
        bar.removeEventListener("click", onClick, true);
        doc.removeEventListener("visibilitychange", onVisibility);
        win?.removeEventListener("blur", cancel);
        win?.removeEventListener("resize", onResize);
        motionPreference?.removeEventListener?.("change", cancel);
      }
    };
  }

  const api = { mount };
  root.STUDIOOS_NAV = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof window !== "undefined" ? window : globalThis);
