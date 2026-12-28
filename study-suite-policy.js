"use strict";
/* Generic, entirely local. No calendar data, private identifiers or question bank shipped. */
const SUITE_POLICY=(()=>{
 const subjects=["BD","MDP","OOP","MN"], M=60000, DAY=86400000;
 const obj=x=>x!==null&&typeof x==="object"&&!Array.isArray(x);
 const id=x=>typeof x==="string"&&x.length<=100&&/^[A-Za-z0-9._-]+$/.test(x);
 const ints=a=>Array.isArray(a)&&a.length<=100&&a.every(x=>Number.isSafeInteger(x)&&x>0)&&new Set(a).size===a.length;
 const text=(x,n)=>typeof x==="string"&&x.length>0&&x.length<=n;
 function validateBank(raw){let arr=Array.isArray(raw)?raw:raw?.questions;
   if(!Array.isArray(arr)||arr.length<1||arr.length>2000)throw Error("bank_shape");
   let seen=new Set();for(const q of arr){if(!obj(q)||!id(q.id)||seen.has(q.id)||!id(q.family)||!subjects.includes(q.subject)||!Number.isInteger(q.minutes)||q.minutes<1||q.minutes>15||!text(q.prompt,5000)||!obj(q.source)||!ints(q.source.activity_ids)||!q.source.activity_ids.length||!ints(q.prereq)||!obj(q.answer)||!["choice","single_choice","number","numeric","rational","set","relation","text","self_assess"].includes(q.answer.kind)||!text(q.answer.explanation,5000))throw Error("bank_item");
   if(q.answer.kind==="self_assess"&&(!Array.isArray(q.answer.criteria)||q.answer.criteria.length!==3||!q.answer.criteria.every(x=>text(x,2000))))throw Error("oral_rubric");
   if(q.hint!==undefined&&q.hint!==""&&!text(q.hint,3000))throw Error("bank_hint");
   if(["choice","single_choice"].includes(q.answer.kind)&&(!Array.isArray(q.answer.options)||q.answer.options.length<2||q.answer.options.length>20||q.answer.options.some(x=>!text(x,3000))||!q.answer.options.includes(q.answer.value)))throw Error("bank_choice");
   if(["number","numeric"].includes(q.answer.kind)&&(!Number.isFinite(Number(q.answer.value))||!Number.isFinite(Number(q.answer.tolerance??0))||Number(q.answer.tolerance??0)<0))throw Error("bank_number");
   if(["set","relation"].includes(q.answer.kind)&&(!Array.isArray(q.answer.value)||q.answer.value.length>100))throw Error("bank_collection");
   seen.add(q.id);
   }return arr;
 }
 function validateMap(raw){if(!obj(raw)||raw.schema!=="STUDIOOS_LOCAL_ACTIVITY_MAP_V1"||!text(raw.revision,160)||!Array.isArray(raw.blocks)||raw.blocks.length>3000)throw Error("map_shape");
   let seen=new Set(), origins=new Set();for(const b of raw.blocks){if(!obj(b)||!id(b.id)||seen.has(b.id)||!subjects.includes(b.subject)||!ints(b.activity_ids)||!b.activity_ids.length||typeof b.protected!=="boolean"||!(/^[a-f0-9]{64}$/.test(b.source_key_sha256||""))||!/^\d{4}-\d{2}-\d{2}$/.test(b.date)||!/^\d{2}:\d{2}$/.test(b.from)||!/^\d{2}:\d{2}$/.test(b.to)||!Number.isInteger(b.min)||b.min<1||b.min>900)throw Error("map_block");for(const i of b.activity_ids){if(origins.has(i))throw Error("activity_duplicate");origins.add(i)}seen.add(b.id)}return raw;
 }
 const originIds=b=>[...String(b?.cons||"").matchAll(/(?:^|\n)\s*\d+\.\s+\d+\s+min netti\s+—\s+origine intervallo\s+(\d+),/g)].map(x=>Number(x[1]));
 const match=(b,m,hashKey)=>!!b&&JSON.stringify(originIds(b))===JSON.stringify(m.activity_ids)&&hashKey(b)===m.source_key_sha256&&b.id===m.id&&b.date===m.date&&b.from===m.from&&b.to===m.to&&b.mat===m.subject&&Number(b.min)===m.min;
 
 // Map is private sheet content, never bundled. Manifest binds exact encoded JSON.
 async function syncPayload(rows, digest) {
   const h=rows?.[0], decimal=x=>/^\d+$/.test(String(x))?Number(x):NaN;
   if(!Array.isArray(rows)||!Array.isArray(h)||h[0]!=="STUDIOOS_FOCUS_MAP_SYNC_V1"||!text(h[1],160)||!(/^[a-f0-9]{64}$/.test(h[2]||""))||h.length!==5)throw Error("sync_header");
   const count=decimal(h[3]), origins=decimal(h[4]);
   if(!Number.isInteger(count)||count<1||count>100||!Number.isInteger(origins)||origins<1||origins>100000||rows.length!==count+1)throw Error("sync_count");
   let parts=[];for(let i=1;i<=count;i++){const r=rows[i];if(!Array.isArray(r)||r.length!==2||decimal(r[0])!==i||!text(r[1],20000))throw Error("sync_chunk");parts.push(r[1])}
   const raw=parts.join("");if((await digest(raw))!==h[2])throw Error("sync_hash");
   const map=validateMap(JSON.parse(raw));if(map.revision!==h[1]||map.blocks.reduce((n,b)=>n+b.activity_ids.length,0)!==origins)throw Error("sync_origins");
   return {map,raw,hash:h[2]};
 }
 function syncMatches(blocks,map,hashKey) {
   const ids=new Set(blocks.map(b=>b.id));if(ids.size!==blocks.length||ids.size!==map.blocks.length)return false;
   const by=new Map(blocks.map(b=>[b.id,b]));return map.blocks.every(m=>{const b=by.get(m.id);if(!match(b,m,hashKey))return false;const minutes=[...String(b.cons||"").matchAll(/(?:^|\n)\s*\d+\.\s+(\d+)\s+min netti\s+—\s+origine intervallo\s+\d+,/g)].map(x=>Number(x[1]));return minutes.length===m.activity_ids.length&&minutes.every(x=>Number.isSafeInteger(x)&&x>0)&&minutes.reduce((s,n)=>s+n,0)===m.min});
 }
 function measured(r,b,revision,key,at){if(!b||r?.suitePlanRevision!==revision||r.planKey!==key(b)||r.date!==b.date||r.materia!==b.mat||r.plannedMin!==b.min||r?.blockId!==b.id||r.status!=="confirmed"||!/^(Affrontato|Verificato autonomamente)$/.test(r.outcome||"")||!Number.isFinite(r.confirmedAt)||!Array.isArray(r.segments)||!r.segments.length)return false;
  const start=at(b.date,b.from),end=at(b.date,b.to);if(r.confirmedAt<start||r.confirmedAt>end)return false;let total=0,last=start;for(const seg of r.segments){if(!Array.isArray(seg)||seg.length!==2||!seg.every(Number.isFinite)||seg[0]<last||seg[1]<seg[0]||seg[1]>r.confirmedAt)return false;last=seg[1];total+=seg[1]-seg[0]}return total>=b.min*M;
 }
 function ready({meta,index,indexAt,map,now,hashKey,activeBlocks}){return !!meta?.rulesAt&&now-meta.rulesAt>=0&&now-meta.rulesAt<=240000&&Number.isFinite(indexAt)&&now-indexAt>=0&&now-indexAt<=240000&&!!meta.rules?.versione_piano&&map?.revision===meta.rules.versione_piano&&syncMatches(Array.isArray(activeBlocks)?activeBlocks:Object.values(index),map,hashKey)}
 function select(ctx){const {meta,index,map,now,runs,active,bank,log,at,date,minute,key}=ctx;if(active||!ready(ctx)||[[690,825],[1080,1245]].some(([s,e])=>minute>=s&&minute<e)||minute<390||minute>=1410)return null;
  let entries=map.blocks.filter(m=>m.date===date&&at(m.date,m.from)<=now&&now<at(m.date,m.to));if(entries.length!==1)return null;let m=entries[0],b=index[m.id];if(m.protected||/simulaz|correzion|treno|prova ufficiale|esame|cronometr/i.test((b.arg||"")+" "+(b.cons||"")))return null;
  let same=runs.filter(r=>measured(r,b,map.revision,key,at)&&r.confirmedAt>=at(m.date,m.from)&&r.confirmedAt<=now-5*M).sort((a,b)=>b.confirmedAt-a.confirmedAt)[0];if(!same)return null;
  let end=Math.min(at(m.date,m.to)-5*M,at(date,"23:30")); for(let meal of [690,1080])if(minute<meal)end=Math.min(end,now+(meal-minute)*M); if(now>=end)return null;
  if(log.some(e=>e.block===b.id&&e.date===date))return null; // one optional exercise per early-finished block
  let done=new Set();for(const n of map.blocks){let row=index[n.id];if(at(row.date,row.from)<=now&&runs.some(r=>measured(r,row,map.revision,key,at)&&r.confirmedAt<=now))for(const i of n.activity_ids)done.add(i)}
  let exam=Array.isArray(meta.exams)&&meta.examsAt&&now-meta.examsAt>=0&&now-meta.examsAt<=240000?meta.exams.filter(e=>e[1]===m.subject&&/^\d{4}-\d{2}-\d{2}$/.test(e[0]||"")).map(e=>e[0]).sort()[0]:null;if(!exam||date>=exam)return null;
  const last=q=>log.filter(e=>e.family===q.family).sort((a,b)=>b.at-a.at)[0];
  const due=q=>{const l=last(q);return !l?0:l.at+DAY*(l.result==="correct"&&!l.hinted?[1,3,7][Math.min(3,l.streak||1)-1]:1)};
  const qs=bank.filter(q=>q.subject===m.subject&&now+q.minutes*M<=end&&q.prereq.every(i=>done.has(i))&&q.source.activity_ids.every(i=>done.has(i))&&due(q)<=now).sort((a,b)=>due(a)-due(b)||((last(a)?.at||0)-(last(b)?.at||0))||a.id.localeCompare(b.id));
  return qs.length?{question:qs[0],block:b.id,date,until:Math.min(end,now+qs[0].minutes*M),streak:last(qs[0])?.streak||0,revision:map.revision,source_key_sha256:m.source_key_sha256}:null;
 }
 return {validateBank,validateMap,syncPayload,syncMatches,measured,ready,select};
})();
if(typeof module!=="undefined")module.exports=SUITE_POLICY;
