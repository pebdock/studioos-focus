"use strict";
/* Generic private per-unit feedback contract. No IDs, tokens, schedule or responses embedded. */
(function(root){
 const HEADERS=["event_id","recorded_at","plan_version","source_key","study_date","activity_id","block_id","subject","status","difficulty","problem","actual_minutes","supersedes_event_id"];
 const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i, DATE=/^\d{4}-\d{2}-\d{2}$/, ISO=/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/;
 const subjects=["BD","MDP","OOP","MN"], statuses=["DONE","PARTIAL","NOT_DONE"], cap=25000;
 const plain=x=>x!==null&&typeof x==="object"&&!Array.isArray(x);
 const text=(x,max)=>typeof x==="string"&&x.length<=max&&!/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/.test(x);
 const validDate=d=>typeof d==="string"&&DATE.test(d)&&Number.isFinite(Date.parse(d+"T12:00Z"))&&new Date(d+"T12:00Z").toISOString().slice(0,10)===d;
 const int=(x,min,max)=>Number.isInteger(x)&&x>=min&&x<=max;
 function validate(r){if(!Array.isArray(r)||r.length!==HEADERS.length)throw Error("event_shape");
  const [id,when,version,key,date,origin,block,subject,status,difficulty,problem,minutes,prior]=r;
  if(!UUID.test(id||"")||!ISO.test(when||"")||!Number.isFinite(Date.parse(when))||new Date(when).toISOString()!==when||Date.parse(when)>Date.now()+60000||!text(version,160)||!version||
   !/^[a-f0-9]{64}$/.test(key||"")||!validDate(date)||!int(origin,1,1000000000)||!/^(?:R20-\d{4}|R37-\d{8}-(?:BD|OOP|MN|MDP))$/.test(block||"")||!subjects.includes(subject)||!statuses.includes(status)||
   !(difficulty===""||int(difficulty,1,5))||!text(problem,500)||!(minutes===""||int(minutes,0,900))||!(prior===""||(UUID.test(prior)&&prior!==id)))throw Error("event_fields");
  return r.slice();
 }
 function origins(b){const source=String(b?.cons||"");return [...source.matchAll(/(?:^|\n)\s*\d+\.\s+(\d+)\s+min netti\s+—\s+origine intervallo\s+(\d+),\s+unità «([^»\n]+)»/g)].map(x=>({minutes:+x[1],id:+x[2],title:x[3]}))}
 function validOrigins(b){const a=origins(b);return a.length>0&&a.length<=100&&a.every(x=>int(x.id,1,1000000000)&&int(x.minutes,1,900)&&text(x.title,4000))&&new Set(a.map(x=>x.id)).size===a.length&&a.reduce((n,x)=>n+x.minutes,0)===Number(b.min)?a:null}
 function keyPayload(b,planKey){const a=validOrigins(b);if(!a||!text(planKey,100000))throw Error("origin_shape");return JSON.stringify([b.id,b.date,b.from,b.to,b.mat,Number(b.min),planKey,a.map(x=>x.id)])}
 async function sha256(s){const c=globalThis.crypto;if(!c?.subtle)throw Error("crypto_required");const d=await c.subtle.digest("SHA-256",new TextEncoder().encode(s));return Array.from(new Uint8Array(d),x=>x.toString(16).padStart(2,"0")).join("")}
 function validateTable(values){if(!Array.isArray(values)||values.length<1||values.length>cap+1||!Array.isArray(values[0])||JSON.stringify(values[0])!==JSON.stringify(HEADERS))throw Error("ledger_header_or_cap");
   const byId=new Map(), byUnit=new Map(), duplicateIds=new Set(), conflictIds=new Set();
   for(const raw of values.slice(1)){if(!Array.isArray(raw)||!raw.length||raw.every(x=>x===""))continue;let r=raw.slice();while(r.length<HEADERS.length)r.push("");r=validate(r);const id=r[0];if(byId.has(id)){if(JSON.stringify(byId.get(id))!==JSON.stringify(r))conflictIds.add(id);else duplicateIds.add(id);continue}byId.set(id,r);const k=unitKey(r);if(!byUnit.has(k))byUnit.set(k,[]);byUnit.get(k).push(r)}
   return {byId,byUnit,duplicateIds,conflictIds};
 }
 const unitKey=r=>JSON.stringify([r[2],r[3],r[4],r[5],r[6],r[7]]);
 function latest(table,row){const events=table.byUnit.get(unitKey(row))||[];if(!events.length)return {status:"empty",row:null};if(events.some(r=>table.conflictIds.has(r[0])))return {status:"conflict",row:null};
  const known=new Map(events.map(r=>[r[0],r])),children=new Map();
  for(const r of events){const p=r[12];if(p){if(!known.has(p)||Date.parse(known.get(p)[1])>Date.parse(r[1]))return {status:"conflict",row:null};children.set(p,(children.get(p)||0)+1)}}
  const roots=events.filter(r=>!r[12]),leaves=events.filter(r=>!children.has(r[0]));if(roots.length!==1||leaves.length!==1||[...children.values()].some(n=>n!==1))return {status:"conflict",row:null};
  let seen=new Set(),r=leaves[0];while(r){if(seen.has(r[0]))return {status:"conflict",row:null};seen.add(r[0]);r=r[12]?known.get(r[12]):null}return seen.size===events.length?{status:"ok",row:leaves[0]}:{status:"conflict",row:null};
 }
 function admission(table,row){const r=validate(row),existing=table.byId.get(r[0]);if(table.conflictIds.has(r[0]))return "conflict";if(existing){if(JSON.stringify(existing)!==JSON.stringify(r))return "conflict";return latest(table,r).status==="conflict"?"confirmed_conflict":"confirmed"}
  const l=latest(table,r);if(l.status==="conflict")return "conflict";if(l.status==="empty")return r[12]===""?"append":"conflict";return r[12]===l.row[0]?"append":"conflict";
 }
 const api={HEADERS,cap,validate,validOrigins,keyPayload,sha256,validateTable,latest,admission,unitKey};root.STUDIOOS_ESITI=api;if(typeof module!=="undefined")module.exports=api;
})(typeof globalThis!=="undefined"?globalThis:this);
