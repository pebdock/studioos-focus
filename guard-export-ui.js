/* Explicit, read-only Guard schedule export; selected file and no persistent data. */
(function(root){
 "use strict";
 const DATE=/^\d{4}-\d{2}-\d{2}$/;
 function rules(rows,readStart,guard){
  if(!Array.isArray(rows))throw Error("rules");const header=rows.findIndex(r=>r[0]==="CHIAVE"&&r[1]==="VALORE");if(header<0)throw Error("rules_header");
  const values={},keys=new Set(["versione_piano","start_iso","start_datetime_local","approved_start_datetime_local"]);
  for(const row of rows.slice(header+1)){if(!keys.has(row[0]))continue;if(Object.prototype.hasOwnProperty.call(values,row[0])||typeof row[1]!=="string"||!row[1])throw Error("rules_duplicate");values[row[0]]=row[1]}
  if(!values.versione_piano||![values.start_datetime_local,values.approved_start_datetime_local,values.start_iso].some(v=>typeof v==="string"&&v.includes("T")))throw Error("rules_version");const start=readStart(values);if(!start||typeof start.key!=="string")throw Error("rules_start");
  for(const k of ["start_iso","start_datetime_local","approved_start_datetime_local"]){if(!values[k])continue;const each=readStart({[k]:values[k]});if(!each||each.day!==start.day||(!DATE.test(values[k])&&each.key!==start.key))throw Error("rules_conflict");const off=/(Z|[+-]\d\d:\d\d)$/.exec(values[k]);if(off&&(!guard||off[1]==="Z"||!guard.at(each.day,each.time).iso.endsWith(off[1])))throw Error("rules_offset");}
  return {version:values.versione_piano,start:start.key};
 }
 async function prepare({snapshot,revision,current,policy,guard,readStart,planKey,digest,now=()=>Date.now()}){
  const check=()=>{if(!current())throw Error("inactive")};check();const a=await snapshot();check();
  const b=await snapshot();check();if(JSON.stringify(a)!==JSON.stringify(b))throw Error("plan_changed");
  const r=rules(b.rules,readStart,guard);const map=await policy.syncPayload(b.map,digest);check();
  if(map.map.revision!==r.version)throw Error("map_revision");
  const result=await guard.derive({rows:b.rows,mapRaw:map.raw,mapHash:map.hash,startLocal:r.start,planVersion:r.version,modifiedTime:b.modifiedTime,planKey,digest,now:now()});check();
  const file=await guard.envelope(result,{digest,now:now(),ttlMs:86400000});check();if(await revision()!==b.modifiedTime)throw Error("plan_changed");check();
  return {file,result};
 }
 const api={prepare,rules};root.STUDIOOS_GUARD_UI=api;if(typeof module!=="undefined"&&module.exports){module.exports=api;return;}
 const button=document.getElementById("guard-export-start"),link=document.getElementById("guard-export-download"),status=document.getElementById("guard-export-status");
 if(!button||!link||!status)return;
 let busy=false,url=null,ready=null,cleanupTimer=null,epoch=0;
 const clear=()=>{const had=!!ready,restore=had&&document.activeElement===link&&document.visibilityState==="visible";epoch++;if(cleanupTimer)clearTimeout(cleanupTimer);cleanupTimer=null;if(url)URL.revokeObjectURL(url);url=null;ready=null;link.removeAttribute("href");link.removeAttribute("download");link.hidden=true;if(had)status.textContent="File da aggiornare: esporta nuovamente.";if(restore)button.focus({preventScroll:true})};
 const digest=async raw=>Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(raw))),x=>x.toString(16).padStart(2,"0")).join("");
 link.addEventListener("click",e=>{if(!e.isTrusted||!ready||!ready.current()||Date.now()>ready.until){e.preventDefault();clear();status.textContent="Aggiorna Guard per creare un file verificato."}});
 button.addEventListener("click",async(event)=>{if(busy||!event.isTrusted)return;clear();const ticket=epoch;const adapter=window.STUDIOOS_ADAPTER,lease=window.STUDIOOS_PWA&&typeof planReadLease==="function"?planReadLease():null;
  const sameCfg=()=>{try{const c=JSON.parse(localStorage.getItem("sfocus.pwa.cfg2")||"null");return !!c&&c.sheet===SHEET_ID&&c.arch===ARCH_ID}catch(e){return false}};const current=()=>epoch===ticket&&!!lease&&lease()&&sameCfg()&&navigator.onLine!==false&&document.visibilityState==="visible"&&run?.status!=="active"&&button.getClientRects().length>0;
  if(!adapter?.guardSnapshot||!adapter?.guardRevision||!crypto?.subtle||!current()){status.textContent="Collega Focus, termina la sessione attiva e riprova online.";return}
  busy=true;button.disabled=true;status.textContent="Verifico il piano e la mappa privata…";
  try{const x=await prepare({snapshot:()=>adapter.guardSnapshot(SHEET_ID,ARCH_ID,lease),revision:()=>adapter.guardRevision(SHEET_ID,ARCH_ID,lease),current,policy:SUITE_POLICY,guard:root.STUDIOOS_GUARD_EXPORT,readStart:readPlanStart,planKey:PROGRESS.planKey,digest});if(!current())throw Error("inactive");
   url=URL.createObjectURL(new Blob([x.file.raw],{type:"application/json"}));ready={current,until:Date.now()+60000};link.href=url;link.download=x.file.filename;link.hidden=false;status.textContent="File verificato alle "+new Intl.DateTimeFormat("it-IT",{timeZone:"Europe/Rome",hour:"2-digit",minute:"2-digit",second:"2-digit"}).format(new Date(x.result.observedAt))+" · "+x.result.intervalCount+" intervalli. Tocca Scarica entro un minuto.";if(document.activeElement===button||document.activeElement===document.body)link.focus({preventScroll:true});
   // A second explicit tap preserves mobile browser user activation after asynchronous source checks.
   cleanupTimer=setTimeout(clear,60000);
  }catch(e){clear();status.textContent="Piano o mappa non verificabili; nessun file creato. Sincronizza Focus e riprova."}finally{busy=false;button.disabled=false}
 });
 document.addEventListener("visibilitychange",()=>{if(document.visibilityState!=="visible")clear()});
 window.addEventListener("studioos:exam-source-invalidated",clear);window.addEventListener("studioos:sync-now",clear);window.addEventListener("offline",clear);
 window.addEventListener("storage",e=>{if(e.key==="sfocus.pwa.cfg2")clear()});
 window.addEventListener("hashchange",clear);
})(typeof globalThis!=="undefined"?globalThis:this);
