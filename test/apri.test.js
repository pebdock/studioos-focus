/* File dell'intervallo (2.8.0): PROGRESS.files riconosce in «Apri» i nomi della mappa FILE_APRI e gli indirizzi web.
 * node test/apri.test.js — con le fixture private (test/fixtures/real/programma.json, file_apri.json e apri_atteso.json,
 * generate da zotero/mappa_apri.py) controlla anche che su tutto il piano reale Focus trovi gli stessi file del generatore. */
"use strict";
const assert = require("assert"), fs = require("fs"), path = require("path");
const P = require(path.join(__dirname, "..", "progress.js"));
const L = [{n: "lezioniNew.pdf", tipo: "zotero-pdf", id: "AAAA1111"}, {n: "esami2017.pdf", tipo: "zotero-pdf", id: "BBBB2222"},
  {n: "bridge.py", tipo: "copia", id: "3 RETI/bridge.py"}, {n: "codice-2026/bridge.py", tipo: "copia", id: "3 RETI/codice/bridge.py"},
  {n: "Numpy.ipynb", tipo: "copia", id: "5 MN/Numpy.ipynb"}, {n: "modalità desame.pdf", tipo: "zotero-pdf", id: "CCCC3333"}];
const pick = (o, l) => P.files(o, l).filter(p => p.e || p.url).map(p => p.url ? ["url", p.url, null] : [p.e.tipo, p.t, p.page]);
// pagina = primo numero dopo il nome, anche senza «pp.»; le parole davanti al nome restano fuori dal link
assert.deepStrictEqual(pick("controllo dopo su lezioniNew.pdf · pp.19–27 e 49–52 + esami2017.pdf · 121–123", L),
  [["zotero-pdf", "lezioniNew.pdf", 19], ["zotero-pdf", "esami2017.pdf", 121]]);
assert.deepStrictEqual(pick("Focus Ripasso, Mini Fase 1 · modalità desame.pdf pp. 2–6", L), [["zotero-pdf", "modalità desame.pdf", 2]]);
assert.deepStrictEqual(pick("lezioniNew.pdf + bridge.py", L), [["zotero-pdf", "lezioniNew.pdf", null], ["copia", "bridge.py", null]]);
// vince il nome più lungo; un nome dentro un altro nome non conta; «celle» non è una pagina
assert.deepStrictEqual(pick("codice-2026/bridge.py + bridge.py", L), [["copia", "codice-2026/bridge.py", null], ["copia", "bridge.py", null]]);
assert.deepStrictEqual(pick("Esercizi_Numpy.ipynb + Numpy.ipynb · celle 1–14", L), [["copia", "Numpy.ipynb", null]]);
// indirizzi web: punto finale escluso; un PDF dentro un indirizzo non è un file della mappa
assert.deepStrictEqual(pick("https://example.org/a/lezioniNew.pdf. Poi lezioniNew.pdf · p. 3", L),
  [["url", "https://example.org/a/lezioniNew.pdf", null], ["zotero-pdf", "lezioniNew.pdf", 3]]);
// il testo ricomposto è identico; senza mappa resta solo testo
const o = "registro ERRORI + lezioniNew.pdf · p. 1 e https://example.org/x"; assert.strictEqual(P.files(o, L).map(p => p.t).join(""), o);
assert.deepStrictEqual(P.files("nessun file (a memoria)", []), [{t: "nessun file (a memoria)"}]);
assert.deepStrictEqual(P.files("", L), []);
// Account-scoped native opener validation, preserving all three typed current formats.
const vm=require("vm"),src=fs.readFileSync(path.join(__dirname,"..","app.js"),"utf8"),a=src.indexOf('const FKEY=DATA_PREFIX+"files.enabled"'),z=src.indexOf("function bindFiles()",a);
const cfg={sheet:"synthetic-source",arch:"synthetic-archive"},store={"sfocus.pwa.cfg2":JSON.stringify(cfg)};
const ctx=vm.createContext({DATA_PREFIX:"sfocus.data.synthetic-source.synthetic-archive.",SHEET_ID:cfg.sheet,ARCH_ID:cfg.arch,isWin:true,localStorage:{getItem:k=>store[k]||null,setItem:(k,v)=>{store[k]=v},removeItem:k=>delete store[k]},URL,Date,JSON,Map,Set,document:{addEventListener(){}},apriIndexAt:Date.now(),PROGRESS:P,esc:x=>String(x),okMat:x=>["BD","MDP","MN","OOP"].includes(x)?x:""});
vm.runInContext(src.slice(a,z)+"\nthis.F={setFiles,fileHref,safeCopyBase,safeCopySegments,safeDisplayedDrive,verifiedFolderMap,openHTML,FILES};",ctx);
const F=ctx.F,head=["Materia","Nome nel piano","Tipo","Chiave Zotero o percorso nella cartella delle copie"];
F.setFiles([head,["BD","uno","copia","Cartella/uno.py","","","C:/Users/Test/Copy"],["BD","due","copia-pdf","due.pdf"],["BD","PDF","zotero-pdf","AAAA1111"],["BD","bad","copia","../outside"]]);
assert.strictEqual(F.FILES.by.BD.length,3);assert.strictEqual(F.fileHref({e:F.FILES.by.BD[0]}),"vscode://file/C:/Users/Test/Copy/Cartella/uno.py");
assert.strictEqual(F.fileHref({e:F.FILES.by.BD[1]}),"vscode://file/C:/Users/Test/Copy/due.pdf");assert.strictEqual(F.fileHref({e:F.FILES.by.BD[2],page:12}),"zotero://open-pdf/library/items/AAAA1111?page=12");
for(const bad of ["../x","C:/x","/x","foo/../x","foo/%2e%2e/x","NUL.txt","file:ads"])assert.strictEqual(F.fileHref({e:{tipo:"copia",id:bad}}),"");
assert.strictEqual(F.fileHref({e:{tipo:"other",id:"x"}}),"");assert.strictEqual(F.fileHref({e:{tipo:"zotero-pdf",id:"../bad"}}),"");
assert.ok(F.safeDisplayedDrive("https://drive.google.com/drive/folders/SyntheticA"));assert.strictEqual(F.safeDisplayedDrive("https://drive.google.com.evil.example/drive/folders/SyntheticA"),"");
const row=(mat,url)=>["","","",mat,"","","","",url];
const one=F.verifiedFolderMap([row("BD","https://drive.google.com/drive/folders/SyntheticA"),row("MN","https://drive.google.com/drive/folders/SyntheticB")]);assert.strictEqual(one.get("BD"),"SyntheticA");
assert.strictEqual(F.verifiedFolderMap([row("BD","https://drive.google.com/drive/folders/SyntheticA"),row("MN","https://drive.google.com/drive/folders/SyntheticA")]).size,0);
store["sfocus.pwa.cfg2"]=JSON.stringify({sheet:"other",arch:"other"});assert.strictEqual(F.fileHref({e:{tipo:"zotero-pdf",id:"AAAA1111"}}),"");
let real = "fixture privata assente: piano reale non controllato";
const fx = n => path.join(__dirname, "fixtures", "real", n);
if (["programma.json", "file_apri.json", "apri_atteso.json"].every(n => fs.existsSync(fx(n)))) {
  const rows = JSON.parse(fs.readFileSync(fx("programma.json"), "utf8")), map = JSON.parse(fs.readFileSync(fx("file_apri.json"), "utf8")),
    want = JSON.parse(fs.readFileSync(fx("apri_atteso.json"), "utf8")), by = {};
  for (const [mat, n, tipo, id] of map.rows) (by[mat] = by[mat] || []).push({n, tipo, id});
  let steps = 0, withLinks = 0, links = 0; const bad = [];
  for (const r of rows) for (const s of P.steps(r.f)) {
    if (s.pause || !s.open) continue; steps++;
    const got = pick(s.open, by[r.mat] || []), exp = (want[r.id] || {})[s.open] || [];
    if (got.length) withLinks++; links += got.length;
    if (JSON.stringify(got) !== JSON.stringify(exp)) bad.push([r.id, s.open, got, exp]);
  }
  assert.strictEqual(bad.length, 0, bad.length + " differenze con il generatore, per esempio " + JSON.stringify(bad.slice(0, 2)));
  real = `piano reale: ${steps} passi, ${withLinks} con file o indirizzi, ${links} link, 0 differenze`;
}
console.log("apri.test.js ok ·", real);
