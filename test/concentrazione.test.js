/* Test del modulo concentrazione (2.7.0) con DOM finto. Esecuzione: node test/concentrazione.test.js */
"use strict";
const fs = require("fs"), path = require("path"), vm = require("vm"), assert = require("assert");
const root = path.join(__dirname, "..");
const store = {};
function context(globals) {
  const doc = { readyState: "complete", getElementById: () => null, addEventListener() { }, createElement: () => ({}), body: { appendChild() { } }, visibilityState: "visible" };
  const ctx = vm.createContext(Object.assign({ document: doc, localStorage: { getItem: (k) => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); } },
    STUDIOOS_PROGRESS: require(path.join(root, "progress.js")), setInterval: () => 0, setTimeout: () => 0, addEventListener() { }, console }, globals));
  ctx.window = ctx;
  vm.runInContext(fs.readFileSync(path.join(root, "concentrazione.js"), "utf8"), ctx);
  return ctx;
}
const step = (a, b, unit, open, todo) => `${a}–${b} «${unit}» quota [0,10) (10') — Apri: ${open} — Fai: ${todo}`;
const cons = (parts) => "SCALETTA: " + parts.join("; ") + "\n\nVerifica: consegna.\n\nTracce\n\nORIGINI DELLA SCALETTA:\n1. 10 min netti — origine X.";
const index = {
  "R20-0001": { id: "R20-0001", date: "2026-11-30", from: "14:00", to: "15:00", mat: "BD", arg: "SQL", min: 50, stato: "Da iniziare", fatti: 0,
    cons: cons([step("14:00", "14:50", "SQL", "Compito.pdf · p. 3", "Esercizio 1")]) },
  "R20-0002": { id: "R20-0002", date: "2026-11-30", from: "09:00", to: "09:30", mat: "MDP", arg: "Combinatoria", min: 25, stato: "Da iniziare", fatti: 0,
    cons: cons([step("09:00", "09:12", "Cardinalità <img src=x onerror=alert(1)>", "lezioniNew.pdf · pp. 11–14", "Prima di partire: telefono fuori. Ora: conta le scelte"), "pausa 09:12–09:17", step("09:17", "09:30", "Combinatoria", "EserciziMDPnew.pdf · p. 2", "E1.2")]) },
  "R20-0003": { id: "R20-0003", date: "2026-11-27", from: "09:00", to: "10:00", mat: "MN", arg: "", min: 60, stato: "Affrontato", fatti: 55, cons: "" },
  "R20-0004": { id: "R20-0004", date: "2026-11-28", from: "09:00", to: "10:00", mat: "OOP", arg: "", min: 40, stato: "Rinviato", fatti: 0, cons: "" },
  "R20-0005": { id: "R20-0005", date: "2026-11-29", from: "09:00", to: "10:00", mat: "RETI", arg: "", min: 30, stato: "Verificato autonomamente", fatti: 30, cons: "" }
};
const SUN20 = new Date("2026-11-29T20:00:00+01:00"), MON0905 = new Date("2026-11-30T09:05:00+01:00"), MON0920 = new Date("2026-11-30T09:20:00+01:00");
const ctx = context({ index, cur: index["R20-0002"], run: null });
const C = ctx.STUDIOOS_CONC;
assert.ok(C, "API STUDIOOS_CONC assente");
// 1. primo passo di domani
const t = C.tomorrowFirst(index, SUN20);
assert.strictEqual(t.block.id, "R20-0002"); assert.strictEqual(t.step.a, "09:00"); assert.strictEqual(t.step.open, "lezioniNew.pdf · pp. 11–14");
// 2. schede della domenica sera, testo sicuro
const h = C.cardsHtml(index, SUN20);
for (const s of ["Prepara domani", "09:00", "lezioniNew.pdf · pp. 11–14", "Revisione della domenica", "Regole di concentrazione", "&lt;img"]) assert.ok(h.includes(s), "manca: " + s);
assert.ok(!/<img/.test(h), "HTML non sanificato");
// 3. lunedì mattina con blocchi ancora da fare: niente «Prepara domani» né revisione
const h2 = C.cardsHtml(index, MON0905); assert.ok(!h2.includes('data-conc="domani"') && !h2.includes('data-conc="domenica"'), "schede fuori orario");
assert.ok(h.includes('data-conc="domani"') && h.includes('data-conc="domenica"'), "schede della domenica sera assenti");
// 4. statistiche della settimana 23–29/11 (Rinviato escluso)
const w = C.weekStats(index, SUN20);
assert.deepStrictEqual([w.mon, w.sun, w.planned, w.done, w.blocks, w.closed, w.verified], ["2026-11-23", "2026-11-29", 90, 85, 2, 2, 1]); assert.strictEqual(w.pct, 94);
// 5. passo in corso
assert.strictEqual(C.currentStep(index["R20-0002"], MON0905).a, "09:00"); assert.strictEqual(C.currentStep(index["R20-0002"], MON0920).a, "09:17");
// 6. lista «Prima di partire» una volta al giorno, mai a sessione attiva
assert.strictEqual(C.needGate(), true);
store[C.KEY] = JSON.stringify({ gate: new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Rome", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date()) });
assert.strictEqual(C.needGate(), false); delete store[C.KEY];
const busy = context({ index, cur: index["R20-0002"], run: { status: "active", phase: "work" } }); assert.strictEqual(busy.STUDIOOS_CONC.needGate(), false);
// 7. regole: le nove di INIZIA QUI
assert.strictEqual(C.RULES.length, 9);
// 7b. orari protetti: +10′ rifiutato se tocca pranzo, cena o le 22:30; avviso se si avvia durante un pasto
assert.ok(/pranzo/.test(C.extendBlock(715)) && /cena/.test(C.extendBlock(1135)) && /22:30/.test(C.extendBlock(1345,1350)), "+10′ rifiutati");
assert.strictEqual(C.extendBlock(700,720), ""); assert.strictEqual(C.extendBlock(790,900), ""); assert.strictEqual(C.extendBlock(1330,1350), "");
assert.ok(/pranzo/.test(C.timeWarn(730)) && /cena/.test(C.timeWarn(1150)) && /sonno/.test(C.timeWarn(1360))); assert.strictEqual(C.timeWarn(600), "");
assert.ok(/verificata/.test(C.extendBlock(700)));
// blocchi pianificati oltre le 22:30 (es. 03/12 22:32–23:29): niente avviso e +10′ consentito fino alla fine del blocco
assert.strictEqual(C.timeWarn(1360, 1409), ""); assert.strictEqual(C.extendBlock(1345, 1409), ""); assert.ok(/23:29/.test(C.extendBlock(1400, 1409)));
// 7c. fascia del timer: richiamo libero nei primi 2′ di pausa, poi pausa senza schermo; pausa finita
const t0 = 1e12;
assert.strictEqual(C.pauseText({ phase: "work", start: t0 }, t0), "");
assert.ok(/Richiamo libero/.test(C.pauseText({ phase: "break", start: t0 }, t0 + 30e3)));
assert.ok(/senza schermo/.test(C.pauseText({ phase: "break", start: t0 }, t0 + 180e3)));
assert.ok(/Pausa finita da 4′/.test(C.pauseText({ phase: "await", why: "break", start: t0 }, t0 + 240e3)));
assert.ok(/pasto/.test(C.pauseText({ phase: "await", why: "meal", start: t0 }, t0)));
// 8. piano reale (se presente): ogni giorno ha un primo passo con ora e orario coerente
const fx = path.join(__dirname, "fixtures", "real", "programma.json");
if (fs.existsSync(fx)) {
  const hh = (m) => String(Math.floor(m / 60)).padStart(2, "0") + ":" + String(m % 60).padStart(2, "0");
  const B = JSON.parse(fs.readFileSync(fx, "utf8")), ix = {};
  B.forEach((b) => { ix[b.id] = { id: b.id, date: b.d, from: hh(b.s), to: hh(b.e), mat: b.mat, arg: "", cons: b.f, min: b.net, stato: b.st, fatti: b.mf }; });
  const days = [...new Set(B.filter((b) => !b.st || b.st === "Da iniziare").map((b) => b.d))].sort();
  let ok = 0;
  for (const d of days) { const prev = new Date(new Date(d + "T20:00:00+01:00").getTime() - 864e5), r = C.tomorrowFirst(ix, prev); if (r.block && r.step.a === r.block.from) ok++; }
  assert.ok(ok >= Math.floor(days.length * 0.95), "primo passo coerente in " + ok + "/" + days.length + " giorni");
  console.log("ok   piano reale: primo passo di domani coerente in " + ok + "/" + days.length + " giorni");
} else console.log("SKIP piano reale: fixture assente");
console.log("ok   concentrazione (domani, domenica, sanificazione, passo in corso, lista una volta al giorno)");
