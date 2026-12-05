/* Smoke test del pannello viaggi con DOM finto: init, render, simula, esporta, rifiuto. node test/ui-smoke.test.js
 * Usa un piano sintetico con spazio libero (il piano reale è pieno: i viaggi reali vengono rifiutati, vedi travel.test.js). */
"use strict";
const fs = require("fs"), path = require("path"), vm = require("vm"), assert = require("assert");
const root = path.join(__dirname, "..");
const hm = t => { const a = t.split(":").map(Number); return a[0] * 60 + a[1]; };
const mk = (row, id, d, a, b, mat, unit) => {
  const n = hm(b) - hm(a);
  return { id, row, date: d, from: a, to: b, mat, arg: unit, min: n, stato: "Da iniziare", fatti: 0,
    cons: "SCALETTA: " + a + "–" + b + " «" + unit + "» quota [0," + n + ") (" + n + "') — Apri: dispensa.pdf · pp. 1–5 — Fai: Studia e ripeti senza appunti.\n\nVerifica: consegna l’esito richiesto.\n\nTraccia delle quote D-065: " + id + ".\n\nORIGINI DELLA SCALETTA:\n1. " + n + " min netti — origine " + id + ", unità «" + unit + "», quota [0, " + n + ") di " + n + " min." };
};
const index = {};
[mk(6, "S-1", "2026-12-02", "08:00", "10:00", "BD", "BD uno"), mk(7, "S-2", "2026-12-02", "14:00", "16:00", "MDP", "MDP uno"),
 mk(8, "S-4", "2026-12-03", "08:00", "10:00", "BD", "BD due"), mk(9, "S-3", "2026-12-03", "14:00", "16:00", "MDP", "MDP due")].forEach(b => { index[b.id] = b; });
const store = {}, listeners = {}, downloads = [], toasts = [];
const panel = { id: "", className: "", innerHTML: "", addEventListener: (t, f) => { listeners[t] = f; } };
const view = { insertBefore: n => { }, firstChild: null };
const doc = { readyState: "complete", getElementById: id => id === "v-settimana" ? view : id === "travelPanel" ? (panel.mounted ? panel : null) : null,
  createElement: t => t === "section" ? (panel.mounted = true, panel) : { click() { downloads.push(this.download); }, remove() { }, set href(v) { }, set download(v) { this._d = v; downloads.push(v); } },
  body: { appendChild() { } }, addEventListener() { } };
const win = { STUDIOOS_TRAVEL: require(path.join(root, "travel.js")) };
const ctx = vm.createContext({ window: win, document: doc, localStorage: { getItem: k => store[k] || null, setItem: (k, v) => { store[k] = v; } }, index, toast: t => toasts.push(t),
  Intl, Date, JSON, Math, Object, String, Number, Blob: function () { }, URL: { createObjectURL: () => "blob:x", revokeObjectURL() { } }, setTimeout, console });
vm.runInContext(fs.readFileSync(path.join(root, "travel-ui.js"), "utf8"), ctx);
const click = a => listeners.click({ target: { closest: () => ({ getAttribute: () => a }) } });
assert.ok(panel.innerHTML.includes("Viaggi della settimana"), "pannello non renderizzato");
const ui = win.STUDIOOS_TRAVEL_UI;
win.STUDIOOS_TRAVEL._bounds({ W0: "2026-12-02" });   /* scenario sintetico 02-03/12: dal 06/12 (D-075) il piano reale non ammette viaggi */
ui.state.wk = "2026-12-02"; ui.state.trips = [{ n: 1, dir: "andata", d: "2026-12-03", s: hm("13:30"), e: hm("16:30") }];
click("sim");
setTimeout(() => {
  assert.ok(ui.state.res && ui.state.res.ok === true, "simulazione del viaggio sintetico non fattibile: " + JSON.stringify(ui.state.res && ui.state.res.unresolved));
  assert.ok(ui.state.res.moves.length >= 1, "nessuno spostamento proposto");
  assert.ok(/FATTIBILE/.test(panel.innerHTML) && /Prima/.test(panel.innerHTML), "esito/diff mancanti");
  assert.ok(/pausa<7/.test(panel.innerHTML) && /materie>2/.test(panel.innerHTML), "vincoli D-065 non mostrati");
  click("json"); click("csv"); assert.strictEqual(downloads.length >= 2, true, "esportazioni mancanti");
  ui.state.trips[0].d = "2027-01-11"; ui.state.res = null; click("sim");
  setTimeout(() => { assert.strictEqual(ui.state.res.ok, false); assert.ok(/NON FATTIBILE/.test(panel.innerHTML)); console.log("ok   ui smoke (init, simula, esporta, vincoli D-065, rifiuto giorno esame)"); }, 30);
}, 30);
