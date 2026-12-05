/* Test del motore viaggi dinamici (travel.js, regole D-065-R28). Esecuzione: node test/travel.test.js
 * Fixture reale (privata, ignorata da git): test/fixtures/real/programma.json oppure env STUDIOOS_FIXTURE.
 * La fixture va rigenerata da PROGRAMMA quando il piano cambia (campi: id,row,d,s,e,net,mat,st,mf,f; s/e in minuti).
 * Con il piano pieno i viaggi reali hanno un solo esito accettabile oltre al successo: rifiuto senza modifiche;
 * il caso in cui il motore sposta davvero un blocco si prova su un piano sintetico con spazio libero. */
"use strict";
const fs = require("fs"), path = require("path"), vm = require("vm"), assert = require("assert");
const root = path.join(__dirname, "..");
const fixture = process.env.STUDIOOS_FIXTURE || path.join(__dirname, "fixtures", "real", "programma.json");
if (!fs.existsSync(fixture)) { console.log("SKIP: fixture reale assente (" + fixture + ")"); process.exit(0); }
const TRAVEL = require(path.join(root, "travel.js"));
const PROGRESS = require(path.join(root, "progress.js"));
const ctx = vm.createContext({ console, setTimeout, clearTimeout }); ctx.window = ctx; ctx.self = ctx; ctx.globalThis = ctx;
vm.runInContext(fs.readFileSync(path.join(root, "prerequisites.js"), "utf8"), ctx);
const PRE = ctx.STUDIOOS_PREREQUISITES;
const BASE = JSON.parse(fs.readFileSync(fixture, "utf8"));
const clone = x => JSON.parse(JSON.stringify(x));
const hm = t => { const a = String(t).split(":").map(Number); return a[0] * 60 + a[1]; };
const hh = t => String(Math.floor(t / 60)).padStart(2, "0") + ":" + String(t % 60).padStart(2, "0");
const active = bl => bl.filter(b => b.st !== "Rinviato");
let W0T = TRAVEL.constants.W0;   /* avvio effettivo: cambia solo nello scenario sintetico */
const protectedBlock = b => b.st !== "Da iniziare" || b.mf > 0 || b.d < W0T;
const key = bl => bl.map(b => [b.id, b.d, b.s, b.e, b.f]);
const netSum = bl => active(bl).reduce((a, b) => a + b.net, 0);

function parserPass(blocks) {
  let sp = 0, pp = 0, n = 0;
  for (const b of blocks) {
    if (b.st !== "Da iniziare") continue; n++;
    const st = PROGRESS.steps(b.f, b.net), tot = st.reduce((a, s) => a + PROGRESS.minutes(s), 0);
    const timed = st.filter(s => s.a && s.b);
    let chain = true;
    for (let i = 0; i < timed.length; i++) { if (hm(timed[i].b) <= hm(timed[i].a)) chain = false; if (i && hm(timed[i].a) < hm(timed[i - 1].b)) chain = false; }
    const inside = !timed.length || (hm(timed[0].a) >= b.s && hm(timed[timed.length - 1].b) <= b.e);
    if (st.some(s => !s.pause) && Math.abs(tot - b.net) < 0.5 && chain && inside) sp++;
    const r = PRE.parse(b.f);
    if (!/PREREQUISITI MIRATI/.test(b.f || "") || (r !== null && r.minutes >= 0)) pp++;
  }
  return { n, sp, pp };
}
const trip = (d1, a1, d2, a2) => [{ n: 1, dir: "andata", d: d1, s: hm(a1), e: hm(a1) + 180 }, { n: 2, dir: "ritorno", d: d2, s: hm(a2), e: hm(a2) + 180 }];

let pass = 0, fail = 0;
function test(name, fn) { try { fn(); pass++; console.log("ok   " + name); } catch (e) { fail++; console.log("FAIL " + name + "\n     " + String(e.message).split("\n")[0]); } }

/* invarianti di un esito riuscito: nessuna violazione, ordine per materia, blocchi protetti e minuti invariati, parser */
function checkSuccess(before, r, trips) {
  const after = r.blocks, v = TRAVEL.validate(after, trips);
  assert.strictEqual(v.violations.length, 0, "violazioni: " + JSON.stringify(v.violations.slice(0, 3)));
  assert.strictEqual(TRAVEL.inversions(after), 0, "inversioni propedeutiche");
  assert.deepStrictEqual(TRAVEL.deadlineBad(after), [], "scadenze appello");
  for (const b of before) if (protectedBlock(b)) {
    const a = after.find(x => x.id === b.id);
    assert.deepStrictEqual([a.d, a.s, a.e, a.f], [b.d, b.s, b.e, b.f], "protetto modificato " + b.id);
  }
  assert.strictEqual(netSum(after), netSum(before), "minuti netti cambiati");
  for (const d of Object.keys(TRAVEL.constants.EXAM)) {
    const was = before.filter(b => b.d === d && b.st !== "Rinviato").length, now = after.filter(b => b.d === d && b.st !== "Rinviato").length;
    assert.ok(now <= was, "blocchi aggiunti in giorno esame " + d);
  }
  const pp = parserPass(after), p0 = parserPass(before);
  assert.deepStrictEqual([pp.sp, pp.pp], [pp.n, pp.n], "parser dopo spostamento");
  assert.strictEqual(pp.n, p0.n);
  assert.ok(r.moves.every(m => before.find(b => b.id === m.id).st === "Da iniziare"));
}
/* rifiuto sicuro: nessuna mossa, piano identico, motivo e margine della settimana */
function checkRefusal(before, r) {
  assert.strictEqual(r.moves.length, 0);
  assert.deepStrictEqual(key(r.blocks), key(before));
  assert.ok(r.unresolved.length > 0, "rifiuto senza motivo");
  assert.ok((r.margins || []).every(m => Number.isFinite(m.marginMin)), "margine non numerico");
}

/* ---- unit ---- */
test("shiftText sposta ogni HH:MM e conserva il resto", () => {
  assert.strictEqual(TRAVEL.shiftText("09:15–10:00 «A» (45') pausa 10:00–10:10 quota [10,20)", 75), "10:30–11:15 «A» (45') pausa 11:15–11:25 quota [10,20)");
});
test("shiftText fuori dal giorno -> errore", () => {
  assert.throws(() => TRAVEL.shiftText("23:00–23:30", 120));
});
test("viaggio su giorno esame -> rifiutato senza modifiche", () => {
  const r = TRAVEL.simulate(clone(BASE), trip("2027-01-11", "15:50", "2027-01-12", "06:00"));
  assert.strictEqual(r.ok, false); assert.strictEqual(r.moves.length, 0);
  assert.ok(r.unresolved.some(u => /esame/i.test(u.reason)));
});
test("prima dell'avvio (06/12): nessun blocco da iniziare e nessuno spostamento", () => {
  assert.ok(!BASE.some(b => b.d < TRAVEL.constants.W0 && b.st === "Da iniziare"), "blocchi da iniziare prima del " + TRAVEL.constants.W0);
  const r = TRAVEL.simulate(clone(BASE), trip("2026-11-27", "15:50", "2026-11-29", "06:00"));
  assert.strictEqual(r.ok, false); assert.strictEqual(r.moves.length, 0);
  assert.ok(r.unresolved.some(u => /fuori dal piano/.test(u.reason)));
});

/* ---- piano reale ---- */
test("piano reale senza viaggi: nessuna violazione, nessuna inversione, nessuna scadenza superata", () => {
  const b = TRAVEL.setOrder(clone(BASE));
  const v = TRAVEL.validate(b, []);
  assert.strictEqual(v.violations.length, 0, JSON.stringify(v.violations.slice(0, 3)));
  assert.strictEqual(TRAVEL.inversions(b), 0);
  assert.deepStrictEqual(TRAVEL.deadlineBad(b), []);
});
test("nessun viaggio -> zero spostamenti", () => {
  const r = TRAVEL.simulate(clone(BASE), []);
  assert.strictEqual(r.moves.length, 0); assert.strictEqual(r.ok, true);
});
/* dopo l'ultimo trasferimento (03/12): sede stabile, rifiuto con piano invariato */
const AFTER = [
  ["S7  24/12 + 26/12 (festivi)", trip("2026-12-24", "15:50", "2026-12-26", "06:00")],
  ["S11 appello BD 20/01 + 23/01", trip("2027-01-20", "15:50", "2027-01-23", "06:00")],
  ["S12 fine gennaio 28/01 + 31/01", trip("2027-01-28", "15:50", "2027-01-31", "06:00")],
  ["S14 13/02 + 14/02 (vigilia MN)", trip("2027-02-13", "15:50", "2027-02-14", "06:00")],
];
for (const [name, trips] of AFTER) {
  test("dopo l'ultimo viaggio (rifiuto sicuro) " + name, () => {
    const r = TRAVEL.simulate(clone(BASE), trips);
    assert.strictEqual(r.ok, false); checkRefusal(BASE, r);
    assert.ok(r.unresolved.every(u => /ultimo viaggio|esame/.test(u.reason)));
    assert.strictEqual(TRAVEL.validate(r.blocks, []).violations.length, 0);
    assert.strictEqual(TRAVEL.inversions(r.blocks), 0);
  });
}
test("infattibile (rifiuto sicuro) S9 tratte lunghe 07/12 + 08/12", () => {
  const trips = [{ n: 1, dir: "andata", d: "2026-12-07", s: 420, e: 1380 }, { n: 2, dir: "ritorno", d: "2026-12-08", s: 420, e: 1380 }];
  const r = TRAVEL.simulate(clone(BASE), trips);
  assert.strictEqual(r.ok, false); checkRefusal(BASE, r);
});
/* viaggi sul piano reale: esito sicuro (successo con tutti i vincoli oppure rifiuto senza modifiche) */
const REAL = [
  ["ultimo trasferimento gio 03/12 mattina presto (studio dalle 09:00)", [{ n: 1, dir: "andata", d: "2026-12-03", s: hm("05:30"), e: hm("08:30") }]],
  ["ex viaggio ven 18/12 15:50 (annullato, dopo l'ultimo)", trip("2026-12-18", "15:50", "2026-12-18", "15:50").slice(0, 1)],
  ["ven 04/12 + dom 06/12", trip("2026-12-04", "15:50", "2026-12-06", "06:00")],
  ["mar 15/12 pomeriggio", trip("2026-12-15", "15:50", "2026-12-15", "15:50").slice(0, 1)],
  ["ven 11/12 18:10-19:00 (nessuna collisione)", [{ n: 1, dir: "andata", d: "2026-12-11", s: hm("18:10"), e: hm("19:00") }]],
];
for (const [name, trips] of REAL) {
  test("esito sicuro sul piano reale: " + name, () => {
    const r = TRAVEL.simulate(clone(BASE), trips);
    if (r.ok) checkSuccess(BASE, r, trips); else checkRefusal(BASE, r);
    assert.strictEqual(JSON.stringify(TRAVEL.simulate(clone(BASE), trips).moves), JSON.stringify(r.moves), "non deterministico");
  });
}

/* ---- piano sintetico con spazio libero: il motore deve spostare davvero ---- */
/* dal 06/12 (D-075) nessuna data di viaggio rientra nel piano reale: lo scenario usa i confini di prova 02/12-03/12 */
const OLDB = TRAVEL._bounds({ W0: "2026-12-02" }); W0T = "2026-12-02";
const SYN = (() => {
  const mk = (row, id, d, a, b, mat, unit) => {
    const s = hm(a), e = hm(b), n = e - s;
    return { id, row, d, s, e, net: n, mat, st: "Da iniziare", mf: 0,
      f: "SCALETTA: " + a + "–" + b + " «" + unit + "» quota [0," + n + ") (" + n + "') — Apri: dispensa.pdf · pp. 1–5 — Fai: Studia e ripeti senza appunti.\n\nVerifica: consegna l’esito richiesto.\n\nTraccia delle quote D-065: " + id + ".\n\nORIGINI DELLA SCALETTA:\n1. " + n + " min netti — origine " + id + ", unità «" + unit + "», quota [0, " + n + ") di " + n + " min." };
  };
  return [
    mk(6, "S-1", "2026-12-02", "08:00", "10:00", "BD", "BD uno"),
    mk(7, "S-2", "2026-12-02", "14:00", "16:00", "MDP", "MDP uno"),
    mk(8, "S-4", "2026-12-03", "08:00", "10:00", "BD", "BD due"),
    mk(9, "S-3", "2026-12-03", "14:00", "16:00", "MDP", "MDP due"),
  ];
})();
const SYNTRIP = [{ n: 1, dir: "andata", d: "2026-12-03", s: hm("13:30"), e: hm("16:30") }];
test("piano sintetico: viaggio 03/12 13:30-16:30 sposta il blocco in collisione rispettando tutti i vincoli", () => {
  const r = TRAVEL.simulate(clone(SYN), SYNTRIP);
  assert.strictEqual(r.ok, true, "ok=false: " + JSON.stringify(r.unresolved.slice(0, 2)) + " viol:" + r.violations.length);
  assert.ok(r.moves.length >= 1 && r.moves.some(m => m.id === "S-3"), "S-3 non spostato");
  const m3 = r.blocks.find(b => b.id === "S-3");
  assert.ok(m3.d !== "2026-12-03" || m3.s >= SYNTRIP[0].e + 7 || m3.e + 7 <= SYNTRIP[0].s, "S-3 ancora sul viaggio: " + m3.d + " " + hh(m3.s));
  checkSuccess(SYN, r, SYNTRIP);
  assert.strictEqual(JSON.stringify(TRAVEL.simulate(clone(SYN), SYNTRIP).moves), JSON.stringify(r.moves), "non deterministico");
});
test("ripristino: applicare gli inversi riporta al piano originale", () => {
  const r = TRAVEL.simulate(clone(SYN), SYNTRIP);
  const back = TRAVEL.restore(r.blocks, r.moves);
  assert.deepStrictEqual(key(back), key(SYN));
});
test("esporta patch CSV/JSON coerente con le mosse", () => {
  const r = TRAVEL.simulate(clone(SYN), SYNTRIP);
  const p = TRAVEL.toPatch(r.moves, SYNTRIP);
  assert.ok(r.moves.length >= 1);
  assert.strictEqual(p.action, "applyTravelShift"); assert.strictEqual(p.version, "D-065-R28"); assert.strictEqual(p.moves.length, r.moves.length);
  assert.strictEqual(TRAVEL.toCsv(r.moves).trim().split("\n").length, r.moves.length + 1);
});
TRAVEL._bounds(OLDB); W0T = OLDB.W0;

console.log("\n" + pass + " ok, " + fail + " falliti");
process.exit(fail ? 1 : 0);
