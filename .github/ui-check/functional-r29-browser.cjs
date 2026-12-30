"use strict";
/* Synthetic UI integration: no real account, no network to Google; adapter has separate typed mock tests. */
const {chromium,webkit}=require("playwright"),A=require("node:assert/strict"),http=require("node:http"),fs=require("node:fs"),path=require("node:path"),crypto=require("node:crypto");
const ROOT=process.cwd(),OUT=path.join(ROOT,"artifacts-ui","functional-r29");fs.mkdirSync(OUT,{recursive:true});
const prefix="sfocus.data.synthetic-sheet.synthetic-arch.",date="2030-01-03",at=(d,t)=>Date.parse(d+"T"+t+":00+01:00"),now=at(date,"09:40");
const b={id:"R20-9901",date,from:"09:00",to:"10:00",mat:"BD",cons:"1. 10 min netti — origine intervallo 1, unità «Esempio uno»\n2. 10 min netti — origine intervallo 2, unità «Esempio due»",min:20,arg:"Esempio",stato:"Affrontato",fatti:20};
const key=crypto.createHash("sha256").update("synthetic-key").digest("hex");
const map={schema:"STUDIOOS_LOCAL_ACTIVITY_MAP_V1",revision:"R-test",blocks:[{id:b.id,subject:b.mat,date,from:b.from,to:b.to,min:b.min,activity_ids:[1,2],protected:false,source_key_sha256:key}]};
const bank={questions:[{id:"synthetic-question",family:"synthetic-question",subject:"BD",minutes:2,prompt:"Quanto fa 2+2?",answer:{kind:"number",value:4,tolerance:0,explanation:"Somma."},source:{activity_ids:[2]},prereq:[1]}]};
const html=`<!doctype html><meta charset="utf-8"><title>Synthetic Focus</title>
<article id="focusEsiti"><p id="esiti-title"></p><button id="esiti-refresh">Verifica</button><p id="esiti-status"></p><div id="esiti-units"></div></article>
<article id="studySuite"><input type="file" id="suite-bank"><input type="file" id="suite-map"><input type="checkbox" id="suite-auto"><button id="suite-start" disabled>Proponi esercizio</button><button id="suite-export">Esporta</button><p id="suite-status"></p><div id="suite-question"></div></article>
<script src="/progress.js"></script><script src="/focus-esiti-core.js"></script><script src="/study-suite-grade.js"></script><script src="/study-suite-policy.js"></script>
<script>
const SHEET_ID="synthetic-sheet",ARCH_ID="synthetic-arch",DATA_PREFIX=${JSON.stringify(prefix)};
const index={${JSON.stringify(b.id)}:${JSON.stringify(b)}},cur={id:${JSON.stringify(b.id)}},run=null,at=(d,t)=>Date.parse(d+"T"+t+":00+01:00"),todayIso=()=>"${date}",romeMin=()=>580;
const planMeta={rulesAt:Date.now(),examsAt:Date.now(),rules:{versione_piano:"R-test"},exams:[["2030-02-01","BD","Sintetico"]]};
const PROGRESS={...window.STUDIOOS_PROGRESS,planKey:()=>"synthetic-key"},apriIndexAt=Date.now(),toast=()=>{},isWin=true,okMat=s=>["BD","MDP","MN","OOP"].includes(s)?s:"",esc=s=>String(s).replace(/[&<>"]/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c])),runs={demo:{blockId:cur.id,status:"confirmed",outcome:"Affrontato",suitePlanRevision:"R-test",planKey:"synthetic-key",date:"${date}",materia:"BD",plannedMin:20,confirmedAt:at("${date}","09:25"),segments:[[at("${date}","09:01"),at("${date}","09:21")]]}};
const LS={get:(k,d)=>{try{return JSON.parse(localStorage.getItem(DATA_PREFIX+k))??d}catch{return d}},set:(k,v)=>{localStorage.setItem(DATA_PREFIX+k,JSON.stringify(v));return true},remove:k=>{localStorage.removeItem(DATA_PREFIX+k)}};
localStorage.setItem("sfocus.pwa.cfg2",JSON.stringify({sheet:SHEET_ID,arch:ARCH_ID,readOnly:false}));LS.set("index",{at:Date.now(),idx:index});
const mcp={},ledger=[];window.syntheticLedger=ledger;
async function call(server,tool,input){if(input.spreadsheetId!==SHEET_ID)throw Error("scope");const E=window.STUDIOOS_ESITI,t=E.validateTable([E.HEADERS,...ledger]);
if(tool==="read_focus_esiti_block")return {events:input.probes.map(r=>{const x=E.latest(t,r);return {activity_id:r[5],status:x.status,row:x.row}})};
if(tool==="append_focus_esito"){const r=E.validate(input.row),x=E.admission(t,r);if(x==="append")ledger.push(r);return {event_id:r[0],status:x==="append"||x==="confirmed"?"CONFIRMED":"HOLD_CONFLICT"}}
if(tool==="lookup_focus_esito")return {event_id:input.row[0],status:E.admission(t,input.row)==="confirmed"?"CONFIRMED":"ABSENT_NO_WRITE"};throw Error("unexpected")}
</script><script src="/apri-fixture.js"></script><script src="/focus-esiti.js"></script><script src="/study-suite.js"></script>`;

// Additive browser coverage of automatic map fetch; no actual Google account or user data.
const syncRaw=JSON.stringify(map),syncDigest=crypto.createHash("sha256").update(syncRaw,"utf8").digest("hex");
function syncHtml(mode){
 const old={...map,blocks:[{...map.blocks[0],protected:true}]},ledger=[{block:b.id,family:"synthetic-old",at:now,date,result:"correct",streak:1}];
 const manifest=[["STUDIOOS_FOCUS_MAP_SYNC_V1","R-test",mode==="bad"?"0".repeat(64):syncDigest,1,2],[1,syncRaw]];
 const raw=[[b.date,b.from,b.to,b.mat,b.arg,b.cons,b.min,"","",b.stato,b.fatti,b.id]];
 const setup=`<script>
 window.STUDIOOS_PWA=true;const planStart={key:"${date}T09:00"};
 const mockMode=${JSON.stringify(mode)},mockManifest=${JSON.stringify(manifest)},mockRows=${JSON.stringify(raw)};
 window.mapReads=0;window.allReads=[];
 function planReadLease(){return ()=>true}
 function readPlanStart(r){return {key:r.approved_start_datetime_local}}
 function okDate(s){return /^\\d{4}-\\d{2}-\\d{2}$/.test(s||"")?s:""}
 function okHM(s){return /^\\d{2}:\\d{2}$/.test(s||"")?s:""}
 async function sheetGet(range){window.allReads.push(range);if(range.startsWith("FOCUS_MAPPA")){window.mapReads++;return mockMode==="missing"?[]:mockManifest}
 if(range==="FOCUS_BANCA!A1:E1")return []; // Missing private bank is a safe legacy map fallback.
 if(range.startsWith("SISTEMA"))return [["CHIAVE","VALORE"],["versione_piano","R-test"],["approved_start_datetime_local","${date}T09:00"]];
 if(range.startsWith("PROGRAMMA"))return mockRows;throw Error("unexpected range")}
 LS.set("suiteMap",${JSON.stringify(old)});LS.set("suiteBank",${JSON.stringify(bank.questions)});LS.set("suiteLog",${JSON.stringify(ledger)});
 </script>`;
 return html.replace('<script src="/focus-esiti.js"></script>',setup);
}
const appSource=fs.readFileSync(path.join(ROOT,"app.js"),"utf8"),apriStart=appSource.indexOf('const FKEY=DATA_PREFIX+"files.enabled"'),apriEnd=appSource.indexOf("function bindFiles()",apriStart);A.ok(apriStart>=0&&apriEnd>apriStart);const apriFixture=appSource.slice(apriStart,apriEnd)+"\nwindow.syntheticApri={setFiles,FILES,openHTML,fileHref,safeDisplayedDrive,verifiedFolderMap};";
const files=new Set(["progress.js","focus-esiti-core.js","focus-esiti.js","study-suite-grade.js","study-suite-policy.js","study-suite.js"]);
const server=http.createServer((req,res)=>{const u=new URL(req.url,"http://127.0.0.1");if(u.pathname==="/fixture"){res.writeHead(200,{"content-type":"text/html; charset=utf-8"});res.end(u.searchParams.has("sync")?syncHtml(u.searchParams.get("sync")):html);return}const name=u.pathname.slice(1);if(name==="apri-fixture.js"){res.writeHead(200,{"content-type":"application/javascript; charset=utf-8"});res.end(apriFixture);return}if(!files.has(name)){res.writeHead(404);res.end();return}res.writeHead(200,{"content-type":"application/javascript; charset=utf-8","cache-control":"no-store"});fs.createReadStream(path.join(ROOT,name)).pipe(res)});
(async()=>{await new Promise(r=>server.listen(0,"127.0.0.1",r));const origin="http://127.0.0.1:"+server.address().port,report=[];
try{for(const [name,engine] of Object.entries({chromium,webkit})){const browser=await engine.launch({headless:true});try{const context=await browser.newContext({viewport:{width:390,height:844},serviceWorkers:"block"});await context.route("**/*",route=>new URL(route.request().url()).origin===origin?route.continue():route.abort());const page=await context.newPage(),errors=[];page.on("pageerror",e=>errors.push(String(e)));await page.clock.setFixedTime(new Date(now));await page.goto(origin+"/fixture",{waitUntil:"load"});
const opener=await page.evaluate(()=>{const F=window.syntheticApri;F.setFiles([["Materia","Nome nel piano","Tipo","Chiave Zotero o percorso nella cartella delle copie"],["BD","demo.py","copia","Esercizi/demo.py","","","C:/Users/Test/Copy"],["BD","demo.pdf","zotero-pdf","AAAA1111"],["BD","bad.txt","copia","../bad.txt"]]);F.FILES.on=true;const temp=document.createElement("div");temp.innerHTML=F.openHTML("demo.py + demo.pdf p. 12 + bad.txt + https://example.org/help + http://example.org/plain","BD");return Array.from(temp.querySelectorAll("a"),a=>({href:a.getAttribute("href"),rel:a.getAttribute("rel")}))});
A.ok(opener.some(x=>x.href==="vscode://file/C:/Users/Test/Copy/Esercizi/demo.py"));A.ok(opener.some(x=>x.href==="zotero://open-pdf/library/items/AAAA1111?page=12"));A.ok(opener.some(x=>x.href==="https://example.org/help"&&x.rel==="noopener noreferrer"));A.ok(!opener.some(x=>x.href.includes("bad.txt")||x.href.startsWith("http:")));
await page.waitForSelector("#esiti-units article");A.equal(await page.locator("#esiti-units article").count(),2);A.equal(await page.locator("#suite-auto").isChecked(),false);A.equal(await page.locator("#suite-start").isDisabled(),true);
const item=page.locator("#esiti-units article").first();await item.locator("summary").click();await item.locator("select").selectOption("3");await item.locator("input[type=text]").fill("Sintetico");await item.locator("input[type=number]").fill("8");
await item.getByRole("button",{name:"Fatto",exact:true}).click();
await page.waitForFunction(prefix=>Object.keys(localStorage).some(k=>k.startsWith(prefix+"esitiEvent.")),prefix);
const lock=await page.evaluate(()=>!!navigator.locks?.request);
if(lock){await page.waitForFunction(()=>window.syntheticLedger.length===1);let row=await page.evaluate(()=>window.syntheticLedger[0]);A.equal(row[5],1);A.equal(row[8],"DONE");A.equal(row[9],3);A.equal(row[10],"Sintetico");A.equal(row[11],8);A.equal(row[12],"");
await page.locator("#esiti-units article").first().getByRole("button",{name:"Correggi: Parziale",exact:true}).click();await page.waitForFunction(()=>window.syntheticLedger.length===2);let next=await page.evaluate(()=>window.syntheticLedger[1]);A.equal(next[12],row[0]);A.equal(next[8],"PARTIAL")}
else {A.equal(await page.evaluate(()=>window.syntheticLedger.length),0);A.ok((await page.locator("#esiti-status").textContent()).toLowerCase().includes("coda"));}
await page.locator("#suite-bank").setInputFiles({name:"synthetic-bank.json",mimeType:"application/json",buffer:Buffer.from(JSON.stringify(bank))});
await page.locator("#suite-map").setInputFiles({name:"synthetic-map.json",mimeType:"application/json",buffer:Buffer.from(JSON.stringify(map))});
await page.waitForFunction(()=>!document.getElementById("suite-start").disabled,{},{timeout:20000});
await page.locator("#suite-start").click();A.ok(await page.locator("#suite-question").textContent().then(s=>s.includes("Quanto fa")));await page.locator("#suite-question textarea").fill("4");await page.locator("#suite-question").getByRole("button",{name:"Verifica",exact:true}).click();
await page.waitForFunction(prefix=>JSON.parse(localStorage.getItem(prefix+"suiteLog")||"[]").length===1,prefix);
A.equal(await page.evaluate(prefix=>JSON.parse(localStorage.getItem(prefix+"suiteLog"))[0].result,prefix),"correct");
A.deepEqual(errors,[]);await page.screenshot({path:path.join(OUT,name+".png"),fullPage:true});report.push({engine:name,manualFeedback:true,syntheticAppend:lock,localDrill:true,documentLinkTargets:true,externalNetwork:false});for(const mode of ["valid","bad","missing"]){await page.goto(origin+"/fixture?sync="+mode,{waitUntil:"load"});
 await page.waitForFunction(()=>window.mapReads>=1);
 if(mode==="valid"){await page.waitForFunction(prefix=>JSON.parse(localStorage.getItem(prefix+"suiteMap")||"null")?.blocks[0]?.protected===false,prefix,{timeout:15000});
 A.deepEqual(await page.evaluate(()=>window.allReads),["FOCUS_MAPPA!A1:E101","FOCUS_BANCA!A1:E1","SISTEMA!A1:D70","PROGRAMMA!A6:L1000","SISTEMA!A1:D70","PROGRAMMA!A6:L1000","FOCUS_MAPPA!A1:E101"]);A.ok((await page.locator("#suite-status").textContent()).includes("Mappa privata aggiornata da Sheets"));}
 else{await page.waitForTimeout(100);A.equal(await page.evaluate(prefix=>JSON.parse(localStorage.getItem(prefix+"suiteMap")).blocks[0].protected,prefix),true);}
 A.deepEqual(await page.evaluate(prefix=>JSON.parse(localStorage.getItem(prefix+"suiteBank")),prefix),bank.questions);A.equal(await page.evaluate(prefix=>JSON.parse(localStorage.getItem(prefix+"suiteLog")).length,prefix),1);
 if(mode==="missing"){await page.locator("#suite-map").setInputFiles({name:"synthetic-fallback.json",mimeType:"application/json",buffer:Buffer.from(syncRaw)});await page.waitForFunction(prefix=>JSON.parse(localStorage.getItem(prefix+"suiteMap")).blocks[0].protected===false,prefix);A.ok((await page.locator("#suite-status").textContent()).includes("Import locale riuscito"));A.equal(await page.evaluate(prefix=>localStorage.getItem(prefix+"suiteMapHash"),prefix),null);}
 A.deepEqual(errors,[])}
 report[report.length-1].privateMapAutoSync=true;report[report.length-1].privateMapFallback=true;await context.close()}finally{await browser.close()}}}
finally{server.close();fs.writeFileSync(path.join(OUT,"report.json"),JSON.stringify(report,null,2))}console.log(JSON.stringify({ok:true,report}));const cp=require("node:child_process");for(const test of ["test/focus-notifications.cjs","test/sfida-browser.cjs","test/guard-export.cjs","test/guard-export-ui.cjs","test/guard-export-browser.cjs"])cp.execFileSync(process.execPath,[test],{cwd:ROOT,stdio:"inherit"});})().catch(e=>{console.error(e);process.exit(1)});
