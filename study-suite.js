"use strict";
(function(){
 const host=document.getElementById("studySuite");if(!host||typeof SUITE_POLICY==="undefined")return;
 // Never use unlinked/global storage, nor other account caches.
 if(!DATA_PREFIX.startsWith("sfocus.data.")||!SHEET_ID||!ARCH_ID){host.textContent="Studio integrativo: collega prima il piano.";return}
 const $s=id=>document.getElementById("suite-"+id), P=SUITE_POLICY, G=SUITE_CORE;
 let bank=[], mapping=null, log=[], selected=null, hinted=false, dismissed=null, auto=false, scored=false;
 try{const b=LS.get("suiteBank",null),m=LS.get("suiteMap",null);if(b)bank=P.validateBank(b);if(m)mapping=P.validateMap(m);let l=LS.get("suiteLog",[]);if(Array.isArray(l))log=l.filter(e=>e&&typeof e.block==="string"&&typeof e.family==="string"&&Number.isFinite(e.at)).slice(-4000);auto=LS.get("suiteAuto",false)===true}catch(e){}
 const status=t=>$s("status").textContent=t;
 const make=(tag,txt)=>{const e=document.createElement(tag);if(txt!==undefined)e.textContent=txt;return e};
 let keyCache=new Map(),hashCache=new Map(),hashBusy=false,cacheIndex=null;
 async function refreshKeys(){if(!mapping||!crypto?.subtle||hashBusy)return;hashBusy=true;try{const current=index, map=mapping, next=new Map();for(const m of map.blocks){const b=current[m.id];if(!b)continue;const key=PROGRESS.planKey(b);next.set(m.id,key)}
   keyCache=next;cacheIndex=current;
   for(const [id,key] of next){const old=hashCache.get(id);if(old?.key===key)continue;const raw=await crypto.subtle.digest("SHA-256",new TextEncoder().encode(key));const sha=Array.from(new Uint8Array(raw),n=>n.toString(16).padStart(2,"0")).join("");if(mapping!==map)return;hashCache.set(id,{key,sha})}
 }catch(e){}finally{hashBusy=false}}
 function keyOfRow(b){return cacheIndex===index?keyCache.get(b.id):PROGRESS.planKey(b)}
 function hashOfRow(b){const entry=hashCache.get(b.id);return entry&&entry.key===keyOfRow(b)?entry.sha:null}
 function activeMapBlocks(by){const start=typeof planStart!=="undefined"?planStart?.key:null;return Object.values(by).filter(b=>["BD","MDP","OOP","MN"].includes(b.mat)&&b.min>0&&b.stato!=="Rinviato"&&(!start||b.date+"T"+b.from>=start))}
 function context(){const now=Date.now(),ci=LS.get("index",null),lease=window.STUDIOOS_PWA&&typeof planReadLease==="function"?planReadLease():null;return {meta:planMeta,index,activeBlocks:activeMapBlocks(index),indexAt:window.STUDIOOS_PWA&&!lease?.()?null:ci?.at,map:mapping,now,runs:Object.values(runs),active:run?.status==="active",bank,log,at,key:keyOfRow,hashKey:hashOfRow,date:todayIso(new Date(now)),minute:romeMin(now)}}
 function eligible(){try{return !mapSyncBusy&&mapping&&bank.length?P.select(context()):null}catch(e){return null}}
 function clear(msg){const body=$s("question"),restore=body.contains(document.activeElement);selected=null;hinted=false;scored=false;body.replaceChildren();if(msg)status(msg);if(restore){const title=host.querySelector("h2");if(title){title.tabIndex=-1;title.focus({preventScroll:true})}}}
 function still(v){const c=context(),m=mapping?.blocks.find(x=>x.id===v.block);if(!m||!P.ready(c)||m.source_key_sha256!==v.source_key_sha256||mapping.revision!==v.revision||c.date!==v.date||c.now>=v.until||c.active)return false;const same=P.select({...c,bank:[{...v.question,minutes:0}],log:scored?c.log.filter(e=>!(e.block===v.block&&e.date===v.date)):c.log});return same?.block===v.block&&same.question.id===v.question.id}
 function show(v,focus=false){if(!v||selected)return;selected=v;hinted=false;scored=false;const q=v.question,body=$s("question");const round=make("p","Sfida lampo · "+q.minutes+" min facoltativi");round.className="small mute";round.id="suite-round";const timer=make("span");timer.id="suite-countdown";timer.setAttribute("aria-live","off");round.append(" · ",timer);const title=make("h3",q.subject+" · Sfida lampo");title.tabIndex=-1;body.replaceChildren(title,round,make("p",q.prompt));paintChallenge(v);if(focus)title.focus({preventScroll:true});let inp;
  if(["choice","single_choice"].includes(q.answer.kind)){inp=make("select");inp.setAttribute("aria-label","Risposta");let placeholder=make("option","Seleziona");placeholder.value="";inp.append(placeholder);for(const x of q.answer.options){let o=make("option",x);o.value=x;inp.append(o)}}else{inp=make("textarea");inp.maxLength=3000;inp.placeholder="Risposta";inp.setAttribute("aria-label","Risposta")}
  const check=make("button",q.answer.kind==="self_assess"?"Mostra criteri dopo la risposta":"Verifica");check.className="btn primary";const stop=make("button","Chiudi");stop.className="btn";const result=make("p");result.setAttribute("aria-live","polite");body.append(inp,check,stop,result);
  let hint=null;if(q.hint){hint=make("button","Suggerimento");hint.className="btn";hint.addEventListener("click",()=>{if(selected!==v||scored||!still(selected)||document.visibilityState!=="visible"){clear("Finestra facoltativa conclusa. Riposo.");return}hinted=true;result.textContent=q.hint;hint.disabled=true});body.append(hint)}
  stop.addEventListener("click",()=>{dismissed=v.block;clear("Riposo libero. Nessun recupero obbligatorio.")});
  check.addEventListener("click",()=>{if(selected!==v||!still(selected)||document.visibilityState!=="visible"){clear("Tempo facoltativo concluso: pausa.");return}if(q.answer.kind==="self_assess"){if(!inp.value.trim()){result.textContent="Rispondi oppure riassumi a parole prima dei criteri.";return}result.textContent="Autovalutazione orale (non voto): "+q.answer.criteria.join(" · ")+" — "+q.answer.explanation;check.disabled=true;inp.disabled=true;if(hint)hint.disabled=true;for(const label of ["Da riprendere","Autovalutato: sufficiente"]){const btn=make("button",label);btn.className="btn";btn.addEventListener("click",()=>{if(selected!==v||!still(selected)||document.visibilityState!=="visible"){clear("Finestra facoltativa conclusa.");return}let event={block:v.block,date:v.date,question:q.id,family:q.family,at:Date.now(),result:label==="Da riprendere"?"self_review":"self_assessed",hinted,streak:0};let next=[...log,event].slice(-4000);const saved=LS.set("suiteLog",next);if(saved)log=next;dismissed=v.block;clear(saved?"Autovalutazione salvata localmente; nessun voto ufficiale.":"Autovalutazione non salvata: memoria locale non disponibile.")},{once:true});body.append(btn)}return}let r=G.grade(q,inp.value);if(!["correct","wrong"].includes(r.status)){result.textContent="Formato non riconosciuto: riprova.";return}const prior=Number.isSafeInteger(v.streak)&&v.streak>=0&&v.streak<4000?v.streak:0;let event={block:v.block,date:v.date,question:q.id,family:q.family,at:Date.now(),result:r.status,hinted,streak:r.status==="correct"&&!hinted?prior+1:0};let next=[...log,event].slice(-4000);if(LS.set("suiteLog",next)){log=next;scored=true;}else{dismissed=v.block;status("Memoria locale non disponibile.");}
    result.textContent=(r.status==="correct"?"Corretto. ":"Da riprendere. ")+(scored?(r.status==="correct"&&!hinted?"Serie di richiami autonomi: "+event.streak+". ":hinted?"Con aiuto: nessun punto di serie. ":"Ritenta al prossimo richiamo. "):"Esito non salvato. ")+q.answer.explanation;check.disabled=true;inp.disabled=true;if(hint)hint.disabled=true;dismissed=v.block;
  });
 }
 async function file(e,kind){const f=e.target.files?.[0];if(!f)return;try{if(f.size>2*1024*1024)throw Error("file");let parsed=JSON.parse(await f.text());if(kind==="bank"){const add=P.validateBank(parsed), by=new Map(bank.map(q=>[q.id,q]));for(const q of add){if(by.has(q.id)&&JSON.stringify(by.get(q.id))!==JSON.stringify(q))throw Error("duplicate");by.set(q.id,q)}const next=P.validateBank([...by.values()]);if(!LS.set("suiteBank",next))throw Error("storage");bank=next}else{const next=P.validateMap(parsed);if(!LS.set("suiteMap",next))throw Error("storage");mapping=next;cacheIndex=null;hashCache=new Map();clear();refreshKeys()}status("Import locale riuscito. "+bank.length+" esercizi; mappa "+(mapping?"presente":"da importare"));}catch(err){status("Import non valido o memoria non disponibile; nessuna modifica autorizzata.")}e.target.value=""}
 $s("bank").addEventListener("change",e=>file(e,"bank"));$s("map").addEventListener("change",e=>file(e,"map"));
 $s("auto").checked=auto;$s("auto").addEventListener("change",()=>{auto=$s("auto").checked;if(!LS.set("suiteAuto",auto)){auto=false;$s("auto").checked=false;}});
 $s("start").addEventListener("click",()=>{const v=eligible();if(v)show(v,true);else status("Nessuna finestra facoltativa verificata; mantieni la pausa.")});
 $s("export").addEventListener("click",()=>{const u=URL.createObjectURL(new Blob([JSON.stringify({schema:"STUDIOOS_LOCAL_DRILL_LOG_V1",events:log},null,2)],{type:"application/json"})),a=make("a");a.href=u;a.download="studioos-esercizi-log.json";a.click();setTimeout(()=>URL.revokeObjectURL(u),1000)});
 // Authenticated, fail-closed private map sync. Never changes the bank, history or sheet.
 let mapSyncBusy=false,lastMapSync=0;
 const digestText=async raw=>Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(raw))),n=>n.toString(16).padStart(2,"0")).join("");
 async function syncMap(){
  const now=Date.now();if(mapSyncBusy||now-lastMapSync<180000||!window.STUDIOOS_PWA||document.hidden||navigator.onLine===false||selected||run?.status==="active"||!crypto?.subtle)return;
  const lease=planReadLease();if(!lease)return;const initial=context(),current=index,oldMap=mapping,oldRules=planMeta.rules,oldRulesAt=planMeta.rulesAt,oldStart=planStart?.key,rev=oldRules?.versione_piano;
  if(!rev||!oldStart||!oldRulesAt||now-oldRulesAt<0||now-oldRulesAt>240000||!initial.indexAt||now-initial.indexAt<0||now-initial.indexAt>240000)return;
  lastMapSync=now;mapSyncBusy=true;
  const sameCfg=()=>{try{const cfg=JSON.parse(localStorage.getItem("sfocus.pwa.cfg2")||"null");return !!cfg&&cfg.sheet===SHEET_ID&&cfg.arch===ARCH_ID}catch(e){return false}};
  const stable=()=>lease()&&sameCfg()&&navigator.onLine!==false&&index===current&&mapping===oldMap&&planMeta.rules===oldRules&&planMeta.rulesAt===oldRulesAt&&planStart?.key===oldStart&&document.visibilityState==="visible"&&!selected&&run?.status!=="active"&&Date.now()-oldRulesAt>=0&&Date.now()-oldRulesAt<=240000&&Date.now()-initial.indexAt>=0&&Date.now()-initial.indexAt<=240000;
  try{
   const first=await sheetGet("FOCUS_MAPPA!A1:E101");if(!stable())return;
   const candidate=await P.syncPayload(first,digestText);if(!stable()||candidate.map.revision!==rev)return;
   if(JSON.stringify(oldMap)===JSON.stringify(candidate.map))return;
   const rulesRows=await sheetGet("SISTEMA!A1:D70");if(!stable())return;
   const head=rulesRows.findIndex(r=>r[0]==="CHIAVE"&&r[1]==="VALORE");if(head<0)return;
   const freshRules={},seenRules=new Set();for(const r of rulesRows.slice(head+1)){if(!["versione_piano","start_iso","start_datetime_local","approved_start_datetime_local"].includes(r[0]))continue;if(seenRules.has(r[0]))return;seenRules.add(r[0]);freshRules[r[0]]=String(r[1]||"")}
   if(freshRules.versione_piano!==rev||readPlanStart(freshRules)?.key!==oldStart)return;
   const rawRows=await sheetGet("PROGRAMMA!A6:L1000");if(!stable())return;
   const active=b=>["BD","MDP","OOP","MN"].includes(b.mat)&&b.min>0&&b.stato!=="Rinviato"&&(!oldStart||b.date+"T"+b.from>=oldStart);
   const live=[];
   for(const v of rawRows){const b={id:v[11],date:v[0],from:v[1],to:v[2],mat:okMat(v[3]),arg:v[4]||"",cons:v[5]||"",min:Number(v[6]),mats:v[7]||"",stato:v[9]||""};
    if(b.stato==="Rinviato"||!v.some(x=>x!==""&&x!=null))continue;
    if(!okDate(b.date)){if(b.id||b.min>0||b.mat)return;continue}
    if(b.date<oldStart.slice(0,10))continue;
    if(!okHM(b.from)||!okHM(b.to))return;
    if(b.date+"T"+b.from<oldStart)continue;
    if(!/^R20-\d{4}$/.test(b.id||"")||!Number.isSafeInteger(b.min)||b.min<1||b.min>900||!active(b))return;
    live.push(b)
   }
   const indexed=Object.values(current).filter(active),hashes=new Map();
   for(const b of indexed){const key=PROGRESS.planKey(b);hashes.set(b.id,{key,sha:await digestText(key)});if(!stable())return}
   const hash=b=>{const x=hashes.get(b.id);return x&&x.key===PROGRESS.planKey(b)?x.sha:null};
   if(!P.syncMatches(indexed,candidate.map,hash)||!P.syncMatches(live,candidate.map,hash))return;
   const rulesAgain=await sheetGet("SISTEMA!A1:D70");if(!stable()||JSON.stringify(rulesAgain)!==JSON.stringify(rulesRows))return;
   const rowsAgain=await sheetGet("PROGRAMMA!A6:L1000");if(!stable()||JSON.stringify(rowsAgain)!==JSON.stringify(rawRows))return;
   const second=await sheetGet("FOCUS_MAPPA!A1:E101");if(!stable()||JSON.stringify(second)!==JSON.stringify(first))return;
   if(JSON.stringify(oldMap)===JSON.stringify(candidate.map))return;
   if(!LS.set("suiteMap",candidate.map))return;mapping=candidate.map;cacheIndex=null;hashCache=hashes;clear();refreshKeys();
   status("Mappa privata aggiornata da Sheets; "+bank.length+" esercizi locali.");
  }catch(e){/* Offline, missing tab, bad manifest: leave current local map untouched. */}
  finally{mapSyncBusy=false}
 }
 function paintChallenge(v){const c=document.getElementById("suite-countdown");if(c)c.textContent=Math.max(0,Math.ceil((v.until-Date.now())/1000))+" s residui";}
 function tick(){try{const cfg=JSON.parse(localStorage.getItem("sfocus.pwa.cfg2")||"null");if(!cfg||cfg.sheet!==SHEET_ID||cfg.arch!==ARCH_ID){clear("Account cambiato: ricarica Focus.");return}}catch(e){clear("Account da verificare.");return}if(mapping&&cacheIndex!==index)refreshKeys();if(selected&&(!still(selected)||document.visibilityState!=="visible"))clear("Finestra facoltativa conclusa. Riposo.");if(document.visibilityState!=="visible")return;syncMap();if(selected)paintChallenge(selected);const v=eligible();const notice=document.getElementById("suite-window");if(notice){notice.hidden=!v||!!selected;const msg=v?"Margine verificato: se vuoi, Sfida lampo "+v.question.subject+" ("+v.question.minutes+" min). Mantieni il riposo prima e dopo.":"";if(notice.textContent!==msg)notice.textContent=msg}$s("start").disabled=!v||!!selected;if(!selected&&auto&&v&&v.block!==dismissed&&host.getClientRects().length)show(v);}
 status(bank.length+" esercizi locali; mappa "+(mapping?"presente":"da importare")+". Nessun avvio durante una pausa protetta.");setInterval(tick,5000);tick();
})();
