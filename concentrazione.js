/* STUDIOOS Focus · concentrazione (2.7.0).
   Applica in app le regole di INIZIA QUI «Regole di concentrazione»:
   1 piano se… allora e lista «Prima di partire» al primo Avvia del giorno, con la regola dei due minuti;
   2 «Ho preso il telefono»: registra l'interruzione con il motivo «Telefono / notifiche» e riporta al passo in corso;
   3 pause senza schermo durante le pause del timer;
   4 «Prepara domani» la sera, con ora, file e pagina del primo passo del giorno dopo;
   5 «Revisione della domenica» con minuti fatti e pianificati della settimana.
   Legge soltanto lo stato già caricato dall'app (index, cur, run). L'unica scrittura è una chiave locale
   (sfocus.concentrazione) e le interruzioni passano dal foglio «Interruzione» già esistente. */
(function (root) {
  "use strict";
  const doc = root.document; if (!doc) return;
  const KEY = "sfocus.concentrazione", PHONE = "Telefono / notifiche";
  const $ = (id) => doc.getElementById(id);
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  // Stato dell'app: binding globali di app.js (let/function al livello più alto), letti per nome senza eval (CSP senza unsafe-eval).
  /* global index, cur, run, advance, PROGRESS, toast, openSheet, closeSheet */
  const G = {
    index: () => (typeof index !== "undefined" ? index : undefined), cur: () => (typeof cur !== "undefined" ? cur : undefined),
    run: () => (typeof run !== "undefined" ? run : undefined), advance: () => (typeof advance === "function" ? advance : undefined),
    PROGRESS: () => (typeof PROGRESS !== "undefined" ? PROGRESS : undefined), toast: () => (typeof toast === "function" ? toast : undefined),
    openSheet: () => (typeof openSheet === "function" ? openSheet : undefined), closeSheet: () => (typeof closeSheet === "function" ? closeSheet : undefined)
  };
  const g = (name) => { try { return G[name](); } catch (e) { return undefined; } };
  const romeIso = (d) => new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Rome", year: "numeric", month: "2-digit", day: "2-digit" }).format(d || new Date());
  const romeMin = (d) => { const p = new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Rome", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(d || new Date()).split(":"); return +p[0] * 60 + +p[1]; };
  const addDays = (iso, n) => { const d = new Date(iso + "T12:00:00Z"); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
  const weekday = (iso) => new Date(iso + "T12:00:00Z").getUTCDay(); // 0 = domenica
  const tm = (hm) => { const m = /^(\d\d):(\d\d)/.exec(String(hm || "")); return m ? +m[1] * 60 + +m[2] : NaN; };
  const load = () => { try { return Object.assign({ gate: "", phone: [], review: "" }, JSON.parse(root.localStorage.getItem(KEY) || "{}")); } catch (e) { return { gate: "", phone: [], review: "" }; } };
  const save = (s) => { try { s.phone = (s.phone || []).slice(-200); root.localStorage.setItem(KEY, JSON.stringify(s)); } catch (e) { } };
  const say = (t) => { const f = g("toast"); if (typeof f === "function") f(t, 4200); };
  const open = (id) => { const f = g("openSheet"); if (typeof f === "function") f(id); else $(id).classList.add("on"); };
  const close = (id) => { const f = g("closeSheet"); if (typeof f === "function") f(id); else $(id).classList.remove("on"); };
  const active = () => { const r = g("run"); return !!(r && r.status === "active"); };
  const phaseNow = () => { const r = g("run"), adv = g("advance"); if (!r || r.status !== "active") return ""; try { return typeof adv === "function" ? adv(r, Date.now()).phase : r.phase; } catch (e) { return r.phase || ""; } };
  const blocks = (ix) => Object.values(ix || g("index") || {}).filter((b) => b && b.date && b.from);
  // La sessione aperta (cur) non porta la scaletta: il blocco completo sta in index con lo stesso id.
  const curBlock = () => { const c = g("cur"); if (!c) return null; const ix = g("index") || {}; return ix[c.id] || c; };
  const todo = (b) => !b.stato || b.stato === "Da iniziare";
  const stepsOf = (b) => { const P = root.STUDIOOS_PROGRESS || g("PROGRESS"); try { return P ? P.steps(b.cons, b.min) : []; } catch (e) { return []; } };
  function firstStep(b) { const s = stepsOf(b).find((x) => !x.pause && !x.verify); return s ? { a: s.a || b.from, t: s.t || b.arg || "", open: s.open || "" } : { a: b.from, t: b.arg || "", open: "" }; }
  function currentStep(b, now) {
    if (!b) return null; const st = stepsOf(b).filter((x) => !x.pause && !x.verify && x.a); if (!st.length) return null;
    const m = romeMin(now), today = romeIso(now); if (b.date !== today) return st[0];
    return st.find((x) => m >= tm(x.a) && m < tm(x.b)) || st.find((x) => tm(x.a) > m) || st[st.length - 1];
  }
  function tomorrowFirst(ix, now) {
    const d = addDays(romeIso(now), 1), list = blocks(ix).filter((b) => b.date === d && todo(b)).sort((x, y) => tm(x.from) - tm(y.from));
    return list.length ? { date: d, block: list[0], step: firstStep(list[0]) } : { date: d, block: null, step: null };
  }
  function weekStats(ix, now) {
    const today = romeIso(now), mon = addDays(today, -((weekday(today) + 6) % 7)), sun = addDays(mon, 6);
    const w = blocks(ix).filter((b) => b.date >= mon && b.date <= sun && b.stato !== "Rinviato");
    const planned = w.reduce((s, b) => s + (+b.min || 0), 0), done = w.reduce((s, b) => s + (+b.fatti || 0), 0);
    const closed = w.filter((b) => b.stato && b.stato !== "Da iniziare").length, verified = w.filter((b) => b.stato === "Verificato autonomamente").length;
    const t0 = Date.parse(mon + "T00:00:00+01:00"), phone = (load().phone || []).filter((p) => p.at >= t0).length;
    return { mon, sun, planned, done, pct: planned ? Math.round((100 * done) / planned) : 0, blocks: w.length, closed, verified, phone };
  }
  const RULES = [
    ["Se… allora", "All’ora del primo blocco ti siedi alla scrivania e apri il primo passo. Se prendi il telefono, lo porti in un’altra stanza e riparti dal passo in corso."],
    ["Telefono fuori", "Durante i blocchi il telefono sta in un’altra stanza, con le notifiche spente."],
    ["Social bloccati", "Modalità concentrazione o blocco app sugli orari di PROGRAMMA, aperti solo nei pasti pianificati 12–12:45 e 19–19:45."],
    ["Letto solo per dormire", "Si studia solo alla scrivania. Se ti stendi, ti alzi e riparti dal passo in corso."],
    ["Postazione pronta", "La sera prima lasci aperto il file del primo passo di domani, con foglio e penna."],
    ["Due minuti", "Inizi anche senza voglia e decidi solo dopo due minuti se continuare."],
    ["Pause senza schermo", "Ti alzi, bevi, guardi lontano. Il telefono resta dov’è."],
    ["Impegno esterno", "Ogni sera registri i minuti fatti e mandi lo screenshot di OGGI a una persona fidata."],
    ["Revisione della domenica", "Dieci minuti: minuti fatti e pianificati, ESITI PROVE, voci aperte in ERRORI."]
  ];

  /* ---------- fogli (stessa struttura dei fogli dell'app) ---------- */
  function sheet(id, label, html) {
    let s = $(id); if (s) { s.firstElementChild.innerHTML = html; return s; }
    s = doc.createElement("div"); s.className = "sheet conc-sheet"; s.id = id; s.setAttribute("role", "dialog"); s.setAttribute("aria-modal", "true"); s.setAttribute("aria-label", label);
    s.innerHTML = "<div>" + html + "</div>"; doc.body.appendChild(s);
    s.addEventListener("click", (e) => { if (e.target === s) close(id); });
    return s;
  }
  function nextToday(now) {
    const d = romeIso(now), m = romeMin(now);
    return blocks().filter((b) => b.date === d && todo(b) && tm(b.to) > m).sort((x, y) => tm(x.from) - tm(y.from))[0] || null;
  }
  function gateHtml() {
    const now = new Date(), c0 = curBlock(), c = c0 && c0.date === romeIso(now) ? c0 : nextToday(now) || c0, st = c ? currentStep(c, now) || firstStep(c) : null;
    const checks = [["c1", "Il telefono è in un’altra stanza, con le notifiche spente"], ["c2", "Social bloccati fino al prossimo pasto"], ["c3", "Sono alla scrivania, non sul letto"], ["c4", "Il materiale del primo passo è aperto"]];
    return '<span class="grab" aria-hidden="true"></span><h2 id="concGateT">Prima di partire</h2>' +
      (st ? '<p class="small"><b>Primo passo</b> ' + esc(st.t) + (st.open ? '<br><span class="mute">Apri: ' + esc(st.open) + "</span>" : "") + "</p>" : "") +
      '<div class="conc-checks">' + checks.map(([k, t]) => '<label><input type="checkbox" data-conc-check="' + k + '"> <span>' + esc(t) + "</span></label>").join("") + "</div>" +
      '<p class="small mute">Regola dei due minuti: inizi anche senza voglia e decidi solo dopo due minuti se continuare.</p>' +
      '<div class="row" style="margin-top:6px"><button class="btn primary" id="concGo" disabled>Avvia</button><button class="btn" id="concNo">Annulla</button></div>';
  }
  function openGate(trigger) {
    const s = sheet("mConc", "Prima di partire", gateHtml());
    const boxes = [...s.querySelectorAll("[data-conc-check]")], go = $("concGo");
    const upd = () => { go.disabled = !boxes.every((b) => b.checked); };
    boxes.forEach((b) => b.addEventListener("change", upd));
    $("concNo").onclick = () => close("mConc");
    go.onclick = () => {
      const st = load(); st.gate = romeIso(); save(st); close("mConc");
      const b = $(trigger || "bStart"); if (b && !b.disabled) b.click();
      setTimeout(() => { if (active() && phaseNow() === "work") say("Due minuti fatti: ora continua fino alla fine del passo."); }, 120000);
    };
    open("mConc"); setTimeout(() => { if (boxes[0]) boxes[0].focus(); }, 60);
  }
  const needGate = () => load().gate !== romeIso() && !active();
  // Il blocco ferma l'avvio solo se la lista si è aperta davvero: con un errore qui, Avvia funziona come prima.
  /* ---------- orari protetti (2.7.1): pasti pianificati 12–12:45 e 19–19:45, sonno dopo le 22:30 ---------- */
  const MEALS = [[720, 765, "pranzo (12–12:45)"], [1140, 1185, "cena (19–19:45)"]], NIGHT = 1350;
  // +10′ a un ciclo che finisce al minuto m (ora di Roma): motivo del rifiuto o "".
  // fine: minuto di fine del blocco pianificato (il piano ha blocchi fino alle 23:30 quando il giorno dopo inizia più tardi)
  function extendBlock(m, fine) { for (const [s, e, n] of MEALS) if ((m < s && m + 10 > s) || (m >= s && m < e)) return "toccherebbe l’ora di " + n; const lim = Number.isFinite(fine) ? fine : 0; if (!lim) return "non ha una fine del blocco verificata"; return m + 10 > lim ? "andrebbe oltre la fine prevista (" + hm(lim) + "): prima il sonno" : ""; }
  function timeWarn(m, fine) { for (const [s, e, n] of MEALS) if (m >= s && m < e) return "È l’ora di " + n + ": il piano non prevede studio adesso."; if (Number.isFinite(fine) && m < fine && m >= 360) return ""; return m >= NIGHT || m < 360 ? "Fuori dagli orari del piano: prima il sonno." : ""; }
  const hm = (x) => String(Math.floor(x / 60)).padStart(2, "0") + ":" + String(x % 60).padStart(2, "0");
  const planEnd = () => { const b = curBlock(), now = new Date(); const blk = b && b.date === romeIso(now) ? b : nextToday(now); return blk ? tm(blk.to) : NaN; };
  const extReason = () => { const r = g("run"), adv = g("advance"); if (!r || r.status !== "active") return ""; let x = r; try { if (typeof adv === "function") x = adv(r, Date.now()); } catch (e) { } return x.phase === "work" && x.phaseEnd ? extendBlock(romeMin(new Date(x.phaseEnd)), planEnd()) : ""; };
  const blockExt = (e) => { const why = extReason(); if (!why) return false; e.preventDefault(); e.stopImmediatePropagation(); say("+10′ no: il ciclo " + why + ". Chiudilo e riprendi dopo."); return true; };
  doc.addEventListener("click", (e) => { const b = e.target && e.target.closest && e.target.closest("#bExt,#sbExt"); if (b) blockExt(e); }, true);
  root.addEventListener("keydown", (e) => { if (e.key && e.key.toLowerCase() === "e" && !(e.target && e.target.closest && e.target.closest("input,textarea,select,button,a,[contenteditable=true],[role=tab]"))) blockExt(e); }, true);
  let warnAt = 0;
  doc.addEventListener("click", (e) => { const b = e.target && e.target.closest && e.target.closest("#bStart,#bStudy"); if (b && !b.disabled && !active() && Date.now() - warnAt > 30000) { const w = timeWarn(romeMin(), planEnd()); if (w) { warnAt = Date.now(); say(w); } } }, true);

  // «Avvia» (bStart) e «Inizia a studiare» (bStudy, che chiama startRun direttamente) passano dalla lista.
  const tryGate = (trigger) => { try { if (!needGate()) return false; openGate(trigger); return !!($("mConc") && $("mConc").classList.contains("on")); } catch (x) { return false; } };
  doc.addEventListener("click", (e) => {
    const b = e.target && e.target.closest && e.target.closest("#bStart,#bStudy");
    if (!b || b.disabled || !tryGate(b.id)) return;
    e.preventDefault(); e.stopPropagation();
  }, true);
  root.addEventListener("keydown", (e) => {
    if (e.key !== " " || e.defaultPrevented || (e.target && e.target.closest && e.target.closest("input,textarea,select,button,a,[contenteditable=true],[role=tab]"))) return;
    if ($("mConc") && $("mConc").classList.contains("on")) { e.preventDefault(); e.stopImmediatePropagation(); return; }
    const b = $("bStart"); if (!g("cur") || !b || b.disabled || !tryGate("bStart")) return;
    e.preventDefault(); e.stopImmediatePropagation();
  }, true);
  doc.addEventListener("keydown", (e) => { if (e.key === "Escape") ["mConc", "mBack"].forEach((id) => { if ($(id) && $(id).classList.contains("on")) close(id); }); });

  /* ---------- telefono ---------- */
  function backHtml() {
    const st = currentStep(curBlock(), new Date());
    return '<span class="grab" aria-hidden="true"></span><h2>Torna al passo</h2>' +
      '<p>Porta il telefono in un’altra stanza. Poi riparti da qui:</p>' +
      (st ? '<p class="conc-step"><b>' + esc(st.a || "") + "</b> " + esc(st.t) + (st.open ? '<br><span class="mute">Apri: ' + esc(st.open) + "</span>" : "") + "</p>" : "") +
      '<div class="row" style="margin-top:6px"><button class="btn primary" id="concBackGo">Telefono fuori: riprendi</button><button class="btn" id="concBackNo">Resto in pausa</button></div>';
  }
  function phoneTaken() {
    if (!active()) return;
    const sel = $("miR"), ok = $("miOk");
    if (sel && ok) { sel.value = PHONE; ok.click(); }
    const st = load(); const c = g("cur"); st.phone.push({ at: Date.now(), id: c && c.id || "" }); save(st);
    sheet("mBack", "Torna al passo", backHtml());
    $("concBackGo").onclick = () => { close("mBack"); if (active() && phaseNow() === "paused") { const p = $("bPause"); if (p) p.click(); } };
    $("concBackNo").onclick = () => close("mBack");
    open("mBack");
  }
  function mountControls() {
    const bi = $("bInt"); if (!bi || $("bPhone")) return;
    const b = doc.createElement("button"); b.className = "btn conc-phone"; b.id = "bPhone"; b.type = "button"; b.textContent = "Ho preso il telefono"; b.hidden = true; b.disabled = true;
    b.addEventListener("click", phoneTaken); bi.insertAdjacentElement("afterend", b);
    const bar = doc.createElement("p"); bar.id = "concPause"; bar.className = "conc-pause small"; bar.hidden = true; bar.setAttribute("aria-live", "polite");
    const ctl = bi.closest(".controls"); if (ctl) ctl.insertAdjacentElement("beforebegin", bar);
  }
  function syncControls() {
    const bi = $("bInt"), b = $("bPhone"), bar = $("concPause"); if (!bi || !b) return;
    if (b.hidden !== bi.hidden) b.hidden = bi.hidden;
    if (b.disabled !== bi.disabled) b.disabled = bi.disabled;
    if (!bar) return; const t = pauseText(stateNow(), Date.now());
    if (bar.textContent !== t) bar.textContent = t;
    if (bar.hidden === Boolean(t)) bar.hidden = !t;
  }
  // Stato del timer adesso (fase, inizio fase, motivo dell'attesa), senza modificare la sessione.
  const stateNow = () => { const r = g("run"), adv = g("advance"); if (!r || r.status !== "active") return null; let x = r; try { if (typeof adv === "function") x = adv(r, Date.now()); } catch (e) { } return { phase: x.phase, start: x.phaseStart || 0, why: x.awaitWhy || "" }; };
  // Testo della fascia sopra i comandi. Richiamo libero nei primi 2′ di pausa (pratica di recupero), poi pausa senza schermo; avviso se la pausa è finita e non sei ripartito.
  let lastPh = "", warned = 0;
  function pauseText(s, now) {
    if (!s) { lastPh = ""; return ""; }
    if (s.phase !== lastPh) { if (s.phase === "break" && lastPh === "work") say("Ciclo finito. 1′ a libro chiuso: scrivi su carta 3 idee del ciclo, poi alzati."); lastPh = s.phase; warned = 0; }
    const el = (now - s.start) / 60000;
    if (s.phase === "break") return el < 2 ? "Richiamo libero (1′): a libro chiuso scrivi su carta 3 idee del ciclo appena finito. Poi alzati: pausa senza schermo." : "Pausa senza schermo: alzati, bevi, guarda lontano. Il telefono resta dov’è.";
    if (s.phase === "paused") return "In pausa. Quando torni, riparti dal passo in corso.";
    if (s.phase === "await" && s.why === "break") { if (el >= 3 && !warned) { warned = 1; say("Pausa finita da 3′: riparti dal passo in corso."); } return "Pausa finita" + (el >= 1 ? " da " + Math.floor(el) + "′" : "") + ": riparti dal passo in corso."; }
    if (s.phase === "await" && s.why === "meal") return "Ora del pasto: stacca dallo schermo. Si riprende dopo.";
    return "";
  }

  /* ---------- Oggi: prepara domani, revisione della domenica, regole ---------- */
  function cardsHtml(ix, now) {
    now = now || new Date(); const today = romeIso(now), m = romeMin(now), out = [];
    const left = blocks(ix).filter((b) => b.date === today && todo(b) && tm(b.to) > m).length;
    if (m >= 18 * 60 || (!left && m >= 12 * 60)) {
      const t = tomorrowFirst(ix, now);
      if (t.block) out.push('<div class="conc-card" data-conc="domani"><b>Prepara domani</b><p>Domani alle <b>' + esc(t.step.a) + "</b> · " + esc(t.block.mat) + " — " + esc(t.step.t) + "</p>" +
        (t.step.open ? '<p class="mute">Apri: ' + esc(t.step.open) + "</p>" : "") +
        '<p class="small">Stasera lascia il file aperto a quella pagina, con foglio e penna. Il telefono dorme fuori dalla stanza. Poi registra i minuti e manda lo screenshot di OGGI.</p></div>');
      else if (blocks(ix).length) out.push('<div class="conc-card" data-conc="domani"><b>Prepara domani</b><p>Domani nessun blocco in PROGRAMMA. Se è giorno d’esame: documento, penna e quanto ammesso pronti stasera.</p></div>');
    }
    if (weekday(today) === 0 && blocks(ix).length) {
      const w = weekStats(ix, now), done = load().review === today;
      out.push('<div class="conc-card" data-conc="domenica"><b>Revisione della domenica · 10′</b><p>Settimana ' + esc(w.mon.slice(8) + "/" + w.mon.slice(5, 7)) + "–" + esc(w.sun.slice(8) + "/" + w.sun.slice(5, 7)) + ": <b>" + w.done + "′</b> fatti su " + w.planned + "′ pianificati (" + w.pct + "%), " + w.closed + " blocchi su " + w.blocks + " affrontati, " + w.verified + " verificati autonomamente, " + w.phone + " volte il telefono.</p>" +
        '<p class="small">Poi apri ESITI PROVE e le voci ancora aperte in ERRORI, e scegli cosa riprendere per primo lunedì.</p>' +
        '<button class="btn" type="button" id="concReview"' + (done ? " disabled" : "") + ">" + (done ? "Revisione fatta" : "Ho fatto la revisione") + "</button></div>");
    }
    out.push('<details class="conc-rules"><summary>Regole di concentrazione</summary><ol>' + RULES.map(([t, d]) => "<li><b>" + esc(t) + ".</b> " + esc(d) + "</li>").join("") + "</ol></details>");
    return out.join("");
  }
  let lastHtml = "";
  function renderCards(ix, now) {
    let box = $("concCards"); const anchor = $("tdTodo");
    if (!box) { if (!anchor) return ""; box = doc.createElement("div"); box.id = "concCards"; box.className = "conc-cards"; anchor.insertAdjacentElement("afterend", box); }
    const html = cardsHtml(ix, now); if (html !== lastHtml) { box.innerHTML = html; lastHtml = html; }
    const r = $("concReview"); if (r && !r.disabled) r.onclick = () => { const s = load(); s.review = romeIso(); save(s); lastHtml = ""; renderCards(); };
    return html;
  }

  function start() {
    mountControls(); syncControls(); renderCards();
    setInterval(syncControls, 1500); setInterval(() => renderCards(), 60000);
    // il tasto telefono segue subito «Interrompi» (stesso stato), senza aspettare il prossimo giro
    const bi = $("bInt"); if (bi && root.MutationObserver) new root.MutationObserver(syncControls).observe(bi, { attributes: true, attributeFilter: ["hidden", "disabled"] });
    doc.addEventListener("visibilitychange", () => { if (doc.visibilityState === "visible") { syncControls(); renderCards(); } });
    // dopo il caricamento del piano l'app ridisegna Oggi: aggiorna anche le schede
    let pend = 0; const soon = () => { if (pend) return; pend = setTimeout(() => { pend = 0; renderCards(); }, 300); };
    const td = $("tdTodo"); if (td && root.MutationObserver) new root.MutationObserver(soon).observe(td, { childList: true });
  }
  root.STUDIOOS_CONC = { openGate, phoneTaken, renderCards, cardsHtml, tomorrowFirst, weekStats, firstStep, currentStep, needGate, extendBlock, timeWarn, pauseText, RULES, KEY };
  if (doc.readyState === "loading") doc.addEventListener("DOMContentLoaded", start); else start();
})(typeof window !== "undefined" ? window : globalThis);
