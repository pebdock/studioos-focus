/* «↳ continua» nella scaletta: stesso compito compattato, istruzione nuova sempre visibile. node test/continua.test.js
 * Con la fixture privata (test/fixtures/real/programma.json oppure env STUDIOOS_FIXTURE) controlla anche il piano reale. */
"use strict";
const assert = require("assert"), fs = require("fs"), path = require("path");
const P = require(path.join(__dirname, "..", "progress.js"));
const st = (t, open, todo) => ({ t, open, todo });
assert.ok(P.continues(st("«A» (30′)", "f.pdf", "Fai X (continua)"), st("«A» (20′)", "f.pdf", "Fai X")), "stesso compito, «(continua)» sul primo");
assert.ok(P.continues(st("«A»", "f.pdf", "Fai X"), st("«A»", "f.pdf", "Fai X (continua)")), "stesso compito, «(continua)» sul secondo");
assert.ok(!P.continues(st("«A»", "f.pdf", "Fai X"), st("«A»", "f.pdf", "Fai Y (continua)")), "istruzione nuova nascosta");
assert.ok(!P.continues(st("«A»", "f.pdf", "Fai X"), st("«B»", "f.pdf", "Fai X")), "unità diversa");
assert.ok(!P.continues(st("«A»", "f.pdf", "Fai X"), st("«A»", "g.pdf", "Fai X")), "Apri diverso");
assert.ok(!P.continues(null, st("«A»", "f.pdf", "Fai X (continua)")), "primo passo");
const ct = x => String(x || "").replace(/\s*\(continua\)\s*$/, "").trim();
const fx = process.env.STUDIOOS_FIXTURE || path.join(__dirname, "fixtures", "real", "programma.json");
if (fs.existsSync(fx)) {
  let n = 0, hidden = 0;
  for (const b of JSON.parse(fs.readFileSync(fx, "utf8"))) {
    if (b.st !== "Da iniziare") continue;
    let prev = null;
    for (const s of P.steps(b.f, b.net)) { if (s.pause) continue; if (P.continues(prev, s)) { n++; if (ct(prev.todo) !== ct(s.todo)) hidden++; } prev = s; }
  }
  assert.strictEqual(hidden, 0, "istruzioni nuove nascoste sul piano reale");
  console.log("ok   continua sul piano reale: " + n + " passi compattati, 0 istruzioni nascoste");
}
console.log("ok   continua (stesso compito compattato, istruzione nuova sempre visibile)");
