"use strict";
(function(){
 const host=document.getElementById("focusEsiti"),E=window.STUDIOOS_ESITI;if(!host||!E)return;
 const $e=id=>document.getElementById("esiti-"+id),make=(tag,txt)=>{const e=document.createElement(tag);if(txt!==undefined)e.textContent=txt;return e};
 const currentAccount=()=>{try{const c=JSON.parse(localStorage.getItem("sfocus.pwa.cfg2")||"null");return !!c&&c.sheet===SHEET_ID&&c.arch===ARCH_ID&&DATA_PREFIX.startsWith("sfocus.data.")}catch(e){return false}};
 if(!currentAccount()){host.textContent="Collega il tuo piano privato per registrare gli esiti delle attività.";return}
 let snapshot=null,cloud=new Map(),busy=false,loading=false,renderedKey="",lastRead=0,localErr="",queueCache=null;const drafts=new Map();
 function queue(){if(queueCache)return queueCache;const prefix=DATA_PREFIX+"esitiEvent.",a=[];try{for(let i=0;i<localStorage.length;i++){const k=localStorage.key(i);if(!k?.startsWith(prefix))continue;let x=JSON.parse(localStorage.getItem(k));if(x&&["queued","attempted","uncertain","hold","confirmed","conflict"].includes(x.state)&&E.validate(x.row)[0]===k.slice(prefix.length))a.push(x)}}catch(e){localErr="Coda locale da verificare.";return []}queueCache=a.sort((a,b)=>a.row[1].localeCompare(b.row[1])||a.row[0].localeCompare(b.row[0]));return queueCache}
 function update(entry){let key="esitiEvent."+entry.row[0];try{E.validate(entry.row);const old=LS.get(key,null);if(old&&JSON.stringify(old.row)!==JSON.stringify(entry.row))return false;if(!old&&queue().length>=5000)return false;const ok=LS.set(key,entry);if(ok)queueCache=null;return ok}catch(e){return false}}
 function status(msg=""){const a=queue(),pending=a.filter(x=>["queued","attempted","uncertain","hold"].includes(x.state)).length,conflicts=a.filter(x=>x.state==="conflict").length;$e("status").textContent=msg||((pending?pending+" in attesa di verifica/sincronizzazione. ":"")+(conflicts?conflicts+" conflitti da verificare. ":"")+(localErr||"Esiti salvati solo nel piano privato selezionato.") )}
 function blockNow(){const today=todayIso();let b=cur?.id?index[cur.id]:null;if(b&&b.stato!=="Rinviato")return b;const all=Object.values(index).filter(x=>x.date===today&&x.stato!=="Rinviato"&&E.validOrigins(x));all.sort((a,b)=>a.from.localeCompare(b.from));const now=Date.now();return all.find(x=>at(x.date,x.from)<=now&&now<at(x.date,x.to))||all.find(x=>at(x.date,x.to)>now)||all.at(-1)||null}
 function makeRow(ctx,origin,status,difficulty="",problem="",minutes="",prior=""){return E.validate([crypto.randomUUID(),new Date().toISOString(),ctx.version,ctx.key,ctx.b.date,origin,ctx.b.id,ctx.b.mat,status,difficulty,problem,minutes,prior])}
 async function build(){const b=blockNow(),now=Date.now(),I=LS.get("index",null),r=planMeta?.rules;if(!b||b.date>todayIso()||(b.date===todayIso()&&at(b.date,b.from)>now)||!r?.versione_piano||!planMeta.rulesAt||!I?.at||now<planMeta.rulesAt||now<I.at||now-planMeta.rulesAt>86400000||now-I.at>86400000)return null;
  const origins=E.validOrigins(b);if(!origins)return null;const key=await E.sha256(E.keyPayload(b,PROGRESS.planKey(b)));return {b,version:String(r.versione_piano),key,origins,hash:b.id+"|"+key+"|"+r.versione_piano,fresh:now-planMeta.rulesAt<=240000&&now-I.at<=240000};
 }
 function currentLocal(ctx,id){let rows=queue().filter(x=>E.unitKey(x.row)===E.unitKey(makeProbe(ctx,id)));if(!rows.length)return null;rows.sort((a,b)=>a.row[1].localeCompare(b.row[1]));return rows.at(-1)}
 function makeProbe(ctx,id){return makeRow(ctx,id,"NOT_DONE")}
 function cloudEntry(id){return cloud.get(id)||null}
 function priorOf(local,remote){return local&&local.state!=="confirmed"?local.row:remote?.row||local?.row||null}
 async function readCloud(ctx){if(loading||!mcp||navigator.onLine===false||!ctx||!currentAccount())return;loading=true;
  try{const r=await call("Google Sheets","read_focus_esiti_block",{spreadsheetId:SHEET_ID,probes:ctx.origins.map(x=>makeProbe(ctx,x.id))});if(!currentAccount()||snapshot?.hash!==ctx.hash)return;if(!Array.isArray(r?.events)||r.events.length!==ctx.origins.length)throw Error("readback");cloud=new Map(r.events.map(x=>[x.activity_id,x]));lastRead=Date.now();localErr="";renderedKey="";render(ctx)}
  catch(e){localErr="Lettura esiti non verificata; nuovo riscontro in coda, nessuna sovrascrittura.";status()}
  finally{loading=false}
 }
 function render(ctx){if(!ctx){$e("units").replaceChildren();$e("title").textContent="Seleziona un blocco con origini native verificate";return}
  let localCount=queue().length,signature=ctx.hash+"|"+lastRead+"|"+localCount+"|"+queue().map(x=>x.state).join(",");if(signature===renderedKey)return;renderedKey=signature;
  $e("title").textContent=ctx.b.mat+" · "+ctx.b.from+"–"+ctx.b.to+" · "+ctx.b.date;$e("units").replaceChildren();
  for(const origin of ctx.origins){const draftKey=ctx.hash+"|"+origin.id;const draft=drafts.get(draftKey)||{};const row=make("article"),title=make("p",origin.title+" · "+origin.minutes+"′ previsti"),line=make("div"),local=currentLocal(ctx,origin.id),remote=cloudEntry(origin.id),prior=priorOf(local,remote);
   const pending=local&&local.state!=="confirmed",conflict=remote?.status==="conflict"||local?.state==="conflict";
   const state=make("p",conflict?"Conflitto: verifica prima di correggere":prior?("Ultimo esito: "+({DONE:"Fatto",PARTIAL:"Parziale",NOT_DONE:"Non fatto"}[prior[8]]||"—")+(pending?" · in attesa":" · registrato")):"Nessun esito esplicito");
   state.className="mute small";line.className="row";row.append(title,state);
   const detail=make("details"),sum=make("summary","Dettagli facoltativi"),difficulty=make("select"),problem=make("input"),minutes=make("input");
   difficulty.setAttribute("aria-label","Difficoltà facoltativa");let blank=make("option","Difficoltà —");blank.value="";difficulty.append(blank);for(let n=1;n<=5;n++){let o=make("option",String(n));o.value=String(n);difficulty.append(o)}
   problem.type="text";problem.maxLength=500;problem.placeholder="Problema (facoltativo)";problem.setAttribute("aria-label","Problema facoltativo");
   minutes.type="number";minutes.min="0";minutes.max="900";minutes.step="1";minutes.placeholder="Minuti effettivi";minutes.setAttribute("aria-label","Minuti effettivi facoltativi");
   difficulty.value=draft.difficulty||"";problem.value=draft.problem||"";minutes.value=draft.minutes||"";detail.open=draft.open===true;const preserve=()=>drafts.set(draftKey,{difficulty:difficulty.value,problem:problem.value,minutes:minutes.value,open:detail.open});for(const input of [difficulty,problem,minutes])input.addEventListener("input",preserve);detail.addEventListener("toggle",preserve);detail.append(sum,difficulty,problem,minutes);
   for(const [code,label]of [["DONE","Fatto"],["PARTIAL","Parziale"],["NOT_DONE","Non fatto"]]){
    const button=make("button",prior?"Correggi: "+label:label);button.className="btn";button.disabled=!!conflict;button.addEventListener("click",async()=>{
      if(!currentAccount()||busy)return;busy=true;try{
       const fresh=await build();if(!fresh||fresh.hash!==ctx.hash||!fresh.origins.some(x=>x.id===origin.id)){status("Piano cambiato: aggiorna prima di registrare.");return}
       const current=currentLocal(fresh,origin.id),r=cloudEntry(origin.id),previous=priorOf(current,r);
       if(r?.status==="conflict"||current?.state==="conflict"||(previous?.[0]||"")!==(prior?.[0]||"")){status("Esito cambiato nel frattempo: aggiorna.");return}
       let n=minutes.value===""?"":Number(minutes.value),d=difficulty.value===""?"":Number(difficulty.value);
       const event=makeRow(fresh,origin.id,code,d,problem.value,n,previous?.[0]||"");
       if(!update({row:event,state:"queued",at:Date.now()})){status("Memoria locale piena, esito non inviato.");return}
       drafts.delete(draftKey);status("Esito registrato in coda locale.");renderedKey="";render(fresh);flush();
      }catch(e){status("Esito non valido: controlla i campi.")}finally{busy=false}
    });line.append(button)
   }row.append(line,detail);$e("units").append(row)
  }
  status()
 }
 let flushing=false;
 async function flush(){if(flushing||!mcp||navigator.onLine===false||!currentAccount())return;flushing=true;
  const worker=async()=>{queueCache=null;for(const entry of queue().filter(x=>["queued","attempted","uncertain","hold"].includes(x.state)).slice(0,20)){
    if(!currentAccount())return;const current=queue().find(x=>x.row[0]===entry.row[0]);if(!current||current.state==="confirmed"||current.state==="conflict")continue;
    const prior=current.row[12]&&queue().find(x=>x.row[0]===current.row[12]);if(prior&&prior.state!=="confirmed")continue;
    const uncertain=["attempted","uncertain"].includes(current.state);
    // Persist attempted before POST. Any reload/unknown outcome becomes lookup-only.
    if(!uncertain&&!update({...current,state:"attempted"}))break;
    let rsp;try{rsp=await call("Google Sheets",uncertain?"lookup_focus_esito":"append_focus_esito",{spreadsheetId:SHEET_ID,row:current.row})}catch(e){update({...current,state:"uncertain"});break}
    if(rsp?.event_id!==current.row[0]){update({...current,state:"uncertain"});break}
    const s=rsp.status;
    if(s==="CONFIRMED"){update({...current,state:"confirmed"});localErr=""}
    else if(s==="CONFIRMED_CHAIN_CONFLICT"||s==="HOLD_CONFLICT"){update({...current,state:"conflict"});localErr="Esito in conflitto: non sostituito automaticamente.";continue}
    else if(s==="HOLD_UNCERTAIN_POST"||s==="ABSENT_NO_WRITE"){update({...current,state:"uncertain"});localErr="Invio incerto: controllo senza nuovo invio automatico.";continue}
    else if(s==="LOCAL_ONLY"||s==="HOLD_PREWRITE"){update({...current,state:uncertain?"uncertain":"hold"});localErr="Solo locale o fonte non verificata; nessuna scrittura.";break}
    else {update({...current,state:"uncertain"});break}
  }};
  try{if(navigator.locks?.request)await navigator.locks.request(DATA_PREFIX+"esiti-append",{ifAvailable:true},async lock=>{if(lock)await worker()});else localErr="Sincronizzazione in coda: coordinamento schede non disponibile in questo browser."}finally{flushing=false;renderedKey="";render(snapshot);status()}
 }
 $e("refresh").addEventListener("click",()=>{if(snapshot){readCloud(snapshot);flush()}});
 let ticking=false;
 async function tick(){if(ticking||document.visibilityState!=="visible")return;ticking=true;try{
   if(!currentAccount()){host.textContent="Account cambiato: ricarica Focus.";return}
   const ctx=await build();if(ctx?.hash!==snapshot?.hash){snapshot=ctx;cloud=new Map();lastRead=0;renderedKey="";render(ctx);if(ctx)readCloud(ctx)}else if(ctx){snapshot=ctx;render(ctx);if(Date.now()-lastRead>60000)readCloud(ctx)}
 }catch(e){status("Origine o revisione da verificare.")}finally{ticking=false}}
 window.addEventListener("storage",e=>{if(e.key?.startsWith(DATA_PREFIX+"esitiEvent.")){queueCache=null;renderedKey="";if(snapshot)render(snapshot)}});
 window.addEventListener("online",()=>{tick();flush()});window.addEventListener("studioos:sync-now",flush);
 setInterval(tick,5000);setInterval(flush,30000);tick();flush();
})();
