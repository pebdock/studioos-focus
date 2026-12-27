/* Test del motore del timer (sezione ENGINE di app.js): pasti 12–12:45 e 19–19:45, pause, ripresa, +10′. node test/engine.test.js */
"use strict";
const fs = require("fs"), path = require("path"), vm = require("vm"), assert = require("assert");
const src = fs.readFileSync(path.join(__dirname, "..", "app.js"), "utf8");
const a = src.indexOf("/*ENGINE*/"), b = src.indexOf("/*END ENGINE*/");
assert.ok(a > 0 && b > a, "sezione ENGINE non trovata");
const ctx = vm.createContext({ Intl, Date, JSON, Math });
vm.runInContext("const MIN=60000;" + src.slice(a, b) + ";this.E={planCycle,startCycle,advance,actPause,actResume,actExtend,workSec,romeMin};", ctx);
const E = ctx.E, MIN = 60000, at = (hm) => Date.parse("2026-11-30T" + hm + ":00+01:00");
const run = (t, extra) => Object.assign({ status: "active", phase: "await", segments: [], startedAt: t, plannedMin: 180, cfg: { work: 50, brk: 10, auto: true, resume: true, smart: true }, interruptions: [], cycle: 0 }, extra || {});
// 1. il ciclo delle 11:30 si chiude alle 12:00 (pranzo), non alle 13:00
let p = E.planCycle(run(at("11:30")), at("11:30"));
assert.strictEqual(p.W, 30, "ciclo prima del pranzo: " + JSON.stringify(p)); assert.strictEqual(p.B, 0); assert.ok(/pasto/.test(p.why));
// 2. alle 12:00 il timer aspetta per il pasto
let x = E.startCycle(run(at("11:30")), at("11:30")); x = E.advance(x, at("12:01"));
assert.strictEqual(x.phase, "await"); assert.strictEqual(x.awaitWhy, "meal");
// 3. alle 13:00 non c'è più pasto: il ciclo delle 12:30 non viene troncato alle 13:00
p = E.planCycle(run(at("13:05")), at("13:05")); assert.ok(p.W >= 25 && !/pasto/.test(p.why), "dopo pranzo: " + JSON.stringify(p));
// 4. cena 19–20
p = E.planCycle(run(at("18:40")), at("18:40")); assert.strictEqual(p.W, 20); assert.ok(/pasto/.test(p.why));
// 5. pausa e ripresa conservano il tempo residuo del ciclo
x = E.startCycle(run(at("09:00")), at("09:00")); E.actPause(x, at("09:10")); assert.strictEqual(x.phase, "paused");
E.actResume(x, at("09:20")); assert.strictEqual(x.phase, "work"); assert.strictEqual(x.phaseEnd - at("09:20"), 40 * MIN, "residuo dopo la ripresa");
assert.strictEqual(Math.round(E.workSec(x, at("09:30")) / 60), 20);
// 6. +10′ una sola volta per ciclo
const e0 = x.phaseEnd; E.actExtend(x, at("09:24")); assert.strictEqual(x.phaseEnd,e0); x.hardEnd=e0+9*MIN; E.actExtend(x, at("09:24")); assert.strictEqual(x.phaseEnd,e0); x.hardEnd=e0+10*MIN; E.actExtend(x, at("09:25")); E.actExtend(x, at("09:26")); assert.strictEqual(x.phaseEnd - e0, 10 * MIN);
// 7. fine ciclo → pausa → nuovo ciclo automatico
x = E.startCycle(run(at("09:00")), at("09:00")); const y = E.advance(x, at("09:51"));
assert.ok(y.phase === "break" || y.phase === "work", "dopo il ciclo: " + y.phase); assert.strictEqual(x.phase, "work", "advance non deve modificare la sessione originale");
// Strict planned end even manual mode; no resume after end.
let capped=run(at("09:00")); capped.hardEnd=at("09:04"); capped=E.startCycle(capped,at("09:00"));
assert.strictEqual(capped.phaseEnd,at("09:04")); capped.cfg.auto=false;
let ended=E.advance(capped,at("09:10"));assert.strictEqual(ended.phase,"await");assert.strictEqual(ended.awaitWhy,"end");
E.actResume(ended,at("09:11"));assert.strictEqual(ended.phase,"await");
let meal=E.startCycle(run(at("12:20")),at("12:20"));assert.strictEqual(meal.phase,"await");assert.strictEqual(meal.awaitWhy,"meal");
console.log("ok   motore timer (pasti 12–12:45 e 19–19:45, pausa/ripresa, +10′ una volta, advance puro)");
