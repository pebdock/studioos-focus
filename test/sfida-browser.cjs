"use strict";
const A=require("assert"),fs=require("fs"),path=require("path"),crypto=require("crypto"),{chromium,webkit}=require("playwright"),P=require("../progress.js");
const root=path.resolve(__dirname,".."),read=n=>fs.readFileSync(path.join(root,n),"utf8"),at=(d,t)=>Date.parse(d+"T"+t+":00+01:00"),date="2030-01-03",now=at(date,"09:40");
const html=read("index.html"),card=html.match(/<article class="card" id="studySuite">[\s\S]+?<\/article>/)[0],notice=html.match(/<p class="small mute" id="suite-window" role="status" hidden><\/p>/)[0];
const cons="1. 10 min netti — origine intervallo 1, unità.\n2. 10 min netti — origine intervallo 2, unità.";
const b={id:"synthetic-1",date,from:"09:00",to:"10:00",mat:"BD",min:20,stato:"Affrontato",fatti:20,arg:"test",cons};
const q={id:"synthetic-q",family:"synthetic-family",subject:"BD",minutes:2,prompt:"2+2?",answer:{kind:"number",value:4,tolerance:0,explanation:"SOMMA RISULTATO SEGRETO"},hint:"SUGGERIMENTO SEGRETO",source:{activity_ids:[2]},prereq:[1]};
const n={id:b.id,subject:"BD",date,from:b.from,to:b.to,min:b.min,activity_ids:[1,2],protected:false,source_key_sha256:crypto.createHash("sha256").update(P.planKey(b)).digest("hex")};
const map={schema:"STUDIOOS_LOCAL_ACTIVITY_MAP_V1",revision:"R-test",blocks:[n]};
const run={blockId:b.id,status:"confirmed",outcome:"Affrontato",suitePlanRevision:"R-test",planKey:P.planKey(b),date,materia:"BD",plannedMin:20,confirmedAt:at(date,"09:25"),segments:[[at(date,"09:01"),at(date,"09:21")]]};
const rows={suiteBank:[q],suiteMap:map,suiteLog:[],index:{at:now-1000}};
async function fixture(page,mutate={}){
 await page.route("**/*",r=>r.abort());await page.route("http://localhost:18931/**",r=>r.fulfill({contentType:"text/html",body:"<!doctype html><meta name=viewport content='width=device-width, initial-scale=1'><main>"+notice+card+"</main>"}));
 await page.goto("http://localhost:18931/");
 await page.addStyleTag({content:read("tokens.css")+read("ios.css")+read("interaction.css")});
 await page.addScriptTag({path:path.join(root,"progress.js")});
 await page.addScriptTag({path:path.join(root,"study-suite-grade.js")});
 await page.addScriptTag({path:path.join(root,"study-suite-policy.js")});
 await page.evaluate(({b,map,q,run,rows,date,now,mutate})=>{
  Object.assign(window,{DATA_PREFIX:"sfocus.data.fixture",SHEET_ID:"fake",ARCH_ID:"fake",PROGRESS:window.STUDIOOS_PROGRESS,index:{[b.id]:b},runs:{a:run},run:null,planMeta:{rulesAt:now-1000,examsAt:now-1000,rules:{versione_piano:"R-test"},exams:[["2030-02-01","BD","Appello"]]},todayIso:()=>date,romeMin:()=>580,at:(d,t)=>Date.parse(d+"T"+t+":00+01:00"),fixtureNow:now,fixtureStorage:JSON.parse(JSON.stringify(rows))});
  localStorage.setItem("sfocus.pwa.cfg2",JSON.stringify({sheet:"fake",arch:"fake"}));
  Date.now=()=>window.fixtureNow;window.LS={get:(k,d)=>window.fixtureStorage[k]??d,set:(k,v)=>{if(window.failSave)return false;window.fixtureStorage[k]=v;localStorage.setItem(DATA_PREFIX+k,JSON.stringify(v));return true},remove:k=>{delete window.fixtureStorage[k];localStorage.removeItem(DATA_PREFIX+k)}};
  if(mutate.protected)window.fixtureStorage.suiteMap.blocks[0].protected=true;
  if(mutate.failSave)window.failSave=true;
  if(mutate.oral)window.fixtureStorage.suiteBank[0].answer={kind:"self_assess",criteria:["Definizione","Ipotesi","Esempio"],explanation:"CRITERI SEGRETI"};
  if(mutate.noMeasured)window.runs={};
  if(mutate.stale)window.fixtureStorage.index.at=now-300000;
  // Mirror the same synthetic LS values into the account-prefixed raw storage contract.
  for(const [k,v] of Object.entries(window.fixtureStorage))localStorage.setItem(DATA_PREFIX+k,JSON.stringify(v));
  window.setInterval=f=>{window.fixtureTick=f;return 1};
 },{b,map,q,run,rows,date,now,mutate});
 await page.addScriptTag({path:path.join(root,"study-suite.js")});
 await page.waitForTimeout(100); await page.evaluate(()=>window.fixtureTick());
 if(!mutate.protected&&!mutate.noMeasured&&!mutate.stale)await page.waitForFunction(()=>{window.fixtureTick();return !document.getElementById("suite-start").disabled});
}
(async()=>{for(const kind of [chromium,webkit]){const local=process.env.LOCAL_CHROMIUM==="1";if(local&&kind===webkit)continue;const browser=await kind.launch(local?{executablePath:"/usr/bin/chromium",args:["--no-sandbox","--disable-dev-shm-usage"]}:{});
 for(const viewport of [{width:360,height:800},{width:1280,height:900}]){
  const page=await browser.newPage({viewport,isMobile:viewport.width<400,hasTouch:viewport.width<400});const errors=[];page.on("pageerror",x=>errors.push(x.message));
  await fixture(page);const start=page.locator("#suite-start");A.ok(await start.isEnabled(),"eligible");A.ok(await page.locator("#suite-window").isVisible());await start.focus();await page.keyboard.press("Enter");A.ok(await page.locator("#suite-question h3").evaluate(e=>e===document.activeElement));A.ok(await page.getByText("2+2?",{exact:true}).isVisible());A.ok(await page.locator("#suite-countdown").isVisible());A.ok(!(await page.locator("#suite-question").innerText()).includes("RISULTATO SEGRETO"));let verify=page.getByRole("button",{name:"Verifica",exact:true});await verify.click();A.equal(await page.evaluate(()=>fixtureStorage.suiteLog.length),0);await page.getByRole("textbox",{name:"Risposta"}).fill("4");await verify.click();await page.waitForFunction(()=>document.getElementById("suite-question").innerText.includes("Serie di richiami autonomi: 1")&&fixtureStorage.suiteLog.length===1);A.ok((await page.locator("#suite-question").innerText()).includes("Serie di richiami autonomi: 1"));A.equal(await page.evaluate(()=>fixtureStorage.suiteLog[0].result),"correct");A.ok(await page.getByRole("button",{name:"Suggerimento"}).isDisabled());A.equal(await page.evaluate(()=>fixtureStorage.suiteLog.length),1);A.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),"mobile overflow");A.deepEqual(errors,[]);await page.close();
  const expired=await browser.newPage({viewport});await fixture(expired);await expired.locator("#suite-start").click();await expired.evaluate(()=>{fixtureNow+=121000});await expired.getByRole("button",{name:"Suggerimento"}).click();A.ok(!(await expired.locator("#suite-question").innerText()).includes("SUGGERIMENTO SEGRETO"));A.equal(await expired.evaluate(()=>fixtureStorage.suiteLog.length),0);await expired.close();
  for(const [mutate,label] of [[{protected:true},"protected"],[{noMeasured:true},"no measured"],[{stale:true},"stale"]]){
    const p=await browser.newPage({viewport});await fixture(p,mutate);A.ok(await p.locator("#suite-start").isDisabled(),label);A.ok(!(await p.locator("#suite-window").isVisible()),label);await p.close();
  }
  const fail=await browser.newPage({viewport});await fixture(fail,{failSave:true});await fail.locator("#suite-start").click();await fail.getByRole("textbox",{name:"Risposta"}).fill("4");await fail.getByRole("button",{name:"Verifica",exact:true}).click();await fail.waitForFunction(()=>document.getElementById("suite-question").innerText.includes("Esito non salvato.")&&fixtureStorage.suiteLog.length===0);A.ok(!(await fail.locator("#suite-question").innerText()).includes("Serie di richiami autonomi"));A.equal(await fail.evaluate(()=>fixtureStorage.suiteLog.length),0);await fail.close();
  const hinted=await browser.newPage({viewport});await fixture(hinted);await hinted.locator("#suite-start").click();await hinted.getByRole("button",{name:"Suggerimento"}).click();await hinted.getByRole("textbox",{name:"Risposta"}).fill("4");await hinted.getByRole("button",{name:"Verifica",exact:true}).click();await hinted.waitForFunction(()=>document.getElementById("suite-question").innerText.includes("Con aiuto: nessun punto di serie")&&fixtureStorage.suiteLog.length===1);A.ok((await hinted.locator("#suite-question").innerText()).includes("Con aiuto: nessun punto di serie"));A.equal(await hinted.evaluate(()=>fixtureStorage.suiteLog[0].streak),0);await hinted.close();
  const oral=await browser.newPage({viewport});await fixture(oral,{oral:true,failSave:true});await oral.locator("#suite-start").click();A.ok(!(await oral.locator("#suite-question").innerText()).includes("CRITERI SEGRETI"));await oral.getByRole("textbox",{name:"Risposta"}).fill("Definizione e ipotesi");await oral.getByRole("button",{name:"Mostra criteri dopo la risposta"}).click();A.ok((await oral.locator("#suite-question").innerText()).includes("CRITERI SEGRETI"));await oral.getByRole("button",{name:"Autovalutato: sufficiente"}).click();await oral.waitForFunction(()=>document.getElementById("suite-status").innerText.includes("non salvata")&&fixtureStorage.suiteLog.length===0);A.ok((await oral.locator("#suite-status").innerText()).includes("non salvata"));A.equal(await oral.evaluate(()=>fixtureStorage.suiteLog.length),0);await oral.close();
  console.log("PASS",kind.name(),viewport.width,"eligible/mobile, no disclosure, invalid answer, genuine save, expired hint, protection/freshness, assisted/failure");
 }
 await browser.close();
}})().catch(e=>{console.error(e);process.exit(1)});
