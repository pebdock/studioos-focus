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
   if(q.quick_seconds!==undefined&&(!Number.isInteger(q.quick_seconds)||q.quick_seconds<30||q.quick_seconds>60||q.minutes!==1||!["choice","single_choice","self_assess"].includes(q.answer.kind)||q.prompt.length>240||(["choice","single_choice"].includes(q.answer.kind)&&(q.answer.options.length>4||q.answer.options.some(x=>x.length>90)))||(q.answer.kind==="self_assess"&&(q.quick_seconds<45||q.answer.criteria.some(x=>x.length>110)))||q.answer.explanation.length>250||(q.hint||"").length>150))throw Error("bank_quick");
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
 // Independent private bank manifest, bound to the exact current FOCUS_MAPPA
 // digest. No user bank is in the public app; this only validates authorized JSON.
 function sourceOwner(map){const by=new Map();for(const b of map.blocks)for(const i of b.activity_ids){if(by.has(i))throw Error("bank_origin_duplicate");by.set(i,b.subject)}return by}
 function fitsSource(q,by){return [...q.source.activity_ids,...q.prereq].every(i=>by.get(i)===q.subject)}
 function bankForMap(bank,map){if(!map)return [];const by=sourceOwner(map);return bank.filter(q=>fitsSource(q,by))}
 function canonical(x){if(Array.isArray(x))return x.map(canonical);if(obj(x)){const v=Object.create(null);for(const k of Object.keys(x).sort())v[k]=canonical(x[k]);return v}return x}
 function mergeBank(oldBank,newBank){const old=oldBank.length?validateBank(oldBank):[],add=newBank.length?validateBank(newBank):[],by=new Map(old.map(q=>[q.id,q]));for(const q of add){const existing=by.get(q.id);if(existing&&JSON.stringify(canonical(existing))!==JSON.stringify(canonical(q)))throw Error("bank_duplicate_change");if(!existing)by.set(q.id,q)}const merged=[...by.values()];return merged.length?validateBank(merged):[]}
 async function bankSyncPayload(rows,digest,map,mapHash){const h=rows?.[0],decimal=x=>/^\d+$/.test(String(x))?Number(x):NaN;
  if(!Array.isArray(rows)||!Array.isArray(h)||h.length!==5||h[0]!=="STUDIOOS_FOCUS_BANK_SYNC_V1"||h[1]!==map.revision||!(/^[a-f0-9]{64}$/.test(h[2]||""))||!(/^[a-f0-9]{64}$/.test(mapHash||"")))throw Error("bank_sync_header");
  const count=decimal(h[3]),n=decimal(h[4]);if(!Number.isInteger(count)||count<1||count>100||!Number.isInteger(n)||n<1||n>2000||rows.length!==count+1)throw Error("bank_sync_count");
  let raw="";for(let i=1;i<=count;i++){const r=rows[i];if(!Array.isArray(r)||r.length!==2||decimal(r[0])!==i||!text(r[1],20000))throw Error("bank_sync_chunk");raw+=r[1]}
  if(await digest(raw)!==h[2])throw Error("bank_sync_digest");const payload=JSON.parse(raw);if(!obj(payload)||Object.keys(payload).sort().join(",")!=="map_sha256,questions,revision,schema"||payload.schema!=="STUDIOOS_PRIVATE_BANK_V1"||payload.revision!==map.revision||payload.map_sha256!==mapHash||!Array.isArray(payload.questions))throw Error("bank_sync_map");
  const bank=validateBank(payload.questions),owner=sourceOwner(map);if(bank.length!==n||!bank.every(q=>fitsSource(q,owner)))throw Error("bank_sync_sources");return {bank,hash:h[2],mapHash,revision:map.revision};
 }
 function measured(r,b,revision,key,at){if(!b||r?.suitePlanRevision!==revision||r.planKey!==key(b)||r.date!==b.date||r.materia!==b.mat||r.plannedMin!==b.min||r?.blockId!==b.id||r.status!=="confirmed"||!/^(Affrontato|Verificato autonomamente)$/.test(r.outcome||"")||!Number.isFinite(r.confirmedAt)||!Array.isArray(r.segments)||!r.segments.length)return false;
  const start=at(b.date,b.from),end=at(b.date,b.to);if(r.confirmedAt<start||r.confirmedAt>end)return false;let total=0,last=start;for(const seg of r.segments){if(!Array.isArray(seg)||seg.length!==2||!seg.every(Number.isFinite)||seg[0]<last||seg[1]<seg[0]||seg[1]>r.confirmedAt)return false;last=seg[1];total+=seg[1]-seg[0]}return total>=b.min*M;
 }
 function ready({meta,index,indexAt,map,now,hashKey,activeBlocks}){return !!meta?.rulesAt&&now-meta.rulesAt>=0&&now-meta.rulesAt<=240000&&Number.isFinite(indexAt)&&now-indexAt>=0&&now-indexAt<=240000&&!!meta.rules?.versione_piano&&map?.revision===meta.rules.versione_piano&&syncMatches(Array.isArray(activeBlocks)?activeBlocks:Object.values(index),map,hashKey)}
 function select(ctx){const {meta,index,map,now,runs,active,bank,log,at,date,minute,key}=ctx;if(active||!ready(ctx)||[[690,825],[1080,1245]].some(([s,e])=>minute>=s&&minute<e)||minute<390||minute>=1410)return null;
  let entries=map.blocks.filter(m=>m.date===date&&at(m.date,m.from)<=now&&now<at(m.date,m.to));if(entries.length!==1)return null;let m=entries[0],b=index[m.id];if(m.protected||/simulaz|correzion|treno|prova ufficiale|esame|cronometr/i.test((b.arg||"")+" "+(b.cons||"")))return null;
  let same=runs.filter(r=>measured(r,b,map.revision,key,at)&&r.confirmedAt>=at(m.date,m.from)&&r.confirmedAt<=now-5*M).sort((a,b)=>b.confirmedAt-a.confirmedAt)[0];if(!same)return null;
  let end=Math.min(at(m.date,m.to)-5*M,at(date,"23:30")); for(let meal of [690,1080])if(minute<meal)end=Math.min(end,now+(meal-minute)*M); if(now>=end)return null;
  if(log.some(e=>e.block===b.id&&e.date===date&&!e.break_key))return null; // one optional exercise per early-finished block
  let done=new Set();for(const n of map.blocks){let row=index[n.id];if(at(row.date,row.from)<=now&&runs.some(r=>measured(r,row,map.revision,key,at)&&r.confirmedAt<=now))for(const i of n.activity_ids)done.add(i)}
  let exam=Array.isArray(meta.exams)&&meta.examsAt&&now-meta.examsAt>=0&&now-meta.examsAt<=240000?meta.exams.filter(e=>e[1]===m.subject&&/^\d{4}-\d{2}-\d{2}$/.test(e[0]||"")).map(e=>e[0]).sort()[0]:null;if(!exam||date>=exam)return null;
  const last=q=>log.filter(e=>e.family===q.family).sort((a,b)=>b.at-a.at)[0];
  const due=q=>{const l=last(q);return !l?0:l.at+DAY*(l.result==="correct"&&!l.hinted?[1,3,7][Math.min(3,l.streak||1)-1]:1)};
  const qs=bank.filter(q=>q.quick_seconds===undefined&&q.subject===m.subject&&now+q.minutes*M<=end&&q.prereq.every(i=>done.has(i))&&q.source.activity_ids.every(i=>done.has(i))&&due(q)<=now).sort((a,b)=>due(a)-due(b)||((last(a)?.at||0)-(last(b)?.at||0))||a.id.localeCompare(b.id));
  return qs.length?{question:qs[0],block:b.id,date,until:Math.min(end,now+qs[0].minutes*M),streak:last(qs[0])?.streak||0,revision:map.revision,source_key_sha256:m.source_key_sha256}:null;
 }
 // Planned quick recalls have a separate, absolutely bounded window. The
 // timer remains authoritative: we never pause, resume, extend or mark work done.
 const rest=4*M, qms=1000;
 function cleanRun(r,b,m,ctx){return r&&r.blockId===b.id&&r.date===b.date&&r.materia===b.mat&&r.plannedMin===m.min&&r.suitePlanRevision===ctx.map.revision&&r.planKey===ctx.key(b)&&Array.isArray(r.segments)&&r.segments.length>0&&r.declaredExtraSec===0}
 function segmentProof(r,b,at,until){let last=at(b.date,b.from),end=at(b.date,b.to),out=[];for(const seg of r.segments){if(!Array.isArray(seg)||seg.length!==2||!seg.every(Number.isFinite)||seg[0]<last||seg[1]<seg[0]||seg[1]>until||seg[1]>end)return null;out.push(seg);last=seg[1]}return out}
 function overlap(segs,a,b){return segs.reduce((sum,[x,y])=>sum+Math.max(0,Math.min(y,b)-Math.max(x,a)),0)}
 function safeBlock(b,m){return !!b&&!!m&&!m.protected&&b.stato!=="Rinviato"&&!/treno|viaggio|prova ufficiale/i.test(String(b.arg||""))}
 function safeAdjacent(s){return !!s&&!s.assessment&&!s.travel&&!s.pause;}
 function mealOverlap(at,date,a,b){return [["12:00","12:45"],["19:00","19:45"]].some(([s,e])=>a<at(date,e)&&b>at(date,s))}
 function breakWindow(ctx){const {meta,index,map,now,activeRun,active,at,date,minute,key}=ctx;if(!ready(ctx)||minute<390||minute>=1410||!Number.isFinite(now)||!ctx.breakPlan)return null;
   // Never propose a recall on an exam day or a protected assessment/travel context.
   if(!Array.isArray(meta.exams)||!meta.examsAt||now-meta.examsAt<0||now-meta.examsAt>240000||meta.exams.some(e=>e[0]===date))return null;
   const rows=map.blocks.filter(m=>m.date===date).sort((a,b)=>a.from.localeCompare(b.from));let m,b,a,z,done=new Set(),mode;
   if(active){
    const r=activeRun;if(!r||r.status!=="active"||r.phase!=="break"||!Number.isFinite(r.phaseStart)||!Number.isFinite(r.phaseEnd)||r.phaseStart>now||r.phaseEnd<=now)return null;
    m=rows.find(x=>x.id===r.blockId);b=m&&index[m.id];if(!safeBlock(b,m)||!cleanRun(r,b,m,ctx))return null;
    const p=ctx.breakPlan(b);if(!p||JSON.stringify(p.work)!==JSON.stringify(r.exactWork)||r.hardEnd!==at(b.date,b.to))return null;
    const pause=p.slots.find(s=>s.pause&&s.a===r.phaseStart&&s.b===r.phaseEnd);if(!pause)return null;
    a=pause.a;z=pause.b;mode="inside";
    const segs=segmentProof(r,b,at,a);if(!segs)return null;
    const prior=p.slots.filter(s=>!s.pause&&s.b<=a);if(!prior.length||prior.at(-1).b!==a||overlap(segs,prior.at(-1).a,a)<(a-prior.at(-1).a)*.9||!safeAdjacent(prior.at(-1))||!safeAdjacent(p.slots.find(s=>!s.pause&&s.a===z)))return null;
    // These are elapsed study intervals for choosing a recall, NOT completion
    // reports. Only count a substantial measured overlap within each actual slot.
    for(const s of prior)if(s.activity_id&&overlap(segs,s.a,s.b)>=(s.b-s.a)*.9)done.add(s.activity_id);
   }else{
    const i=rows.findIndex((x,j)=>j+1<rows.length&&at(date,x.to)<=now&&now<at(date,rows[j+1].from));if(i<0)return null;
    m=rows[i];b=index[m.id];const next=rows[i+1];if(!safeBlock(b,m)||!safeBlock(index[next.id],next))return null;
    const p=ctx.breakPlan(b),pnext=ctx.breakPlan(index[next.id]);if(!p||!pnext||!safeAdjacent(p.slots.at(-1))||!safeAdjacent(pnext.slots[0]))return null;
    a=at(date,m.to);z=at(date,next.from);mode="between";
    const r=ctx.runs.filter(r=>r.status==="confirmed"&&/^(Affrontato|Verificato autonomamente)$/.test(r.outcome||"")&&cleanRun(r,b,m,ctx)&&Number.isFinite(r.confirmedAt)&&r.confirmedAt<=now&&r.confirmedAt>=at(date,m.from)).sort((x,y)=>y.confirmedAt-x.confirmedAt)[0];if(!r)return null;
    const segs=segmentProof(r,b,at,Math.min(r.confirmedAt,a));if(!segs||overlap(segs,at(date,m.from),a)<m.min*M-30000)return null;
    // Inter-block recalls require a confirmed prior session; no fabricated outcomes.
    for(const i of m.activity_ids)done.add(i);
   }
   if(!Number.isFinite(a)||!Number.isFinite(z)||a>now||z-now<=rest||z-a<5*M||mealOverlap(at,date,a,z))return null;
   const firstExam=meta.exams.filter(e=>e[1]===m.subject&&/^\d{4}-\d{2}-\d{2}$/.test(e[0]||"")).map(e=>e[0]).sort()[0];if(!firstExam||date>=firstExam)return null;
   const elapsedOwn=[...done];
   // Approved prior measured results can support an additional source. Do not
   // derive a completion event from active interval timers or a pause by itself.
   for(const n of map.blocks){const row=index[n.id];if(n.subject===m.subject&&at(row.date,row.from)<=now&&ctx.runs.some(r=>measured(r,row,map.revision,key,at)&&r.confirmedAt<=now))for(const i of n.activity_ids)done.add(i)}
   const break_key=[date,m.id,a,z,mode].join("|");return {block:b.id,date,subject:m.subject,start:a,end:z,cutoff:z-rest,break_key,done,elapsedOwn,mode,revision:map.revision,source_key_sha256:m.source_key_sha256};
 }
 function selectBreak(ctx){const w=breakWindow(ctx);if(!w||w.cutoff-ctx.now<30000||ctx.dismissed?.has(w.break_key)||ctx.log.some(e=>e.break_key===w.break_key))return null;
  const last=q=>ctx.log.filter(e=>e.family===q.family).sort((a,b)=>b.at-a.at)[0],due=q=>{const l=last(q);return !l?0:l.at+DAY*(l.result==="correct"&&!l.hinted?[1,3,7][Math.min(3,l.streak||1)-1]:1)};
  const qs=ctx.bank.filter(q=>q.quick_seconds&&q.subject===w.subject&&ctx.now+q.quick_seconds*qms<=w.cutoff&&q.prereq.every(i=>w.done.has(i))&&q.source.activity_ids.every(i=>w.done.has(i))&&due(q)<=ctx.now).sort((a,b)=>due(a)-due(b)||(last(a)?.at||0)-(last(b)?.at||0)||a.id.localeCompare(b.id));
  if(!qs.length){if(!w.elapsedOwn.length)return null;const q={id:"quick-free-recall",family:w.subject+".QK.free",subject:w.subject,quick_seconds:30,source:{activity_ids:[w.elapsedOwn.at(-1)]},prereq:[],prompt:"Senza appunti, richiama un’idea o un passaggio appena affrontato. Se resta un dubbio, annota mentalmente il punto da riprendere."};return {...w,question:q,until:Math.min(w.cutoff,ctx.now+30000),streak:0,quick:true,fallback:true}}
  const q=qs[0];return {...w,question:q,until:Math.min(w.cutoff,ctx.now+q.quick_seconds*qms),streak:last(q)?.streak||0,quick:true};
 }
 function breakStill(ctx,v,scored=false){const w=breakWindow(ctx);if(!v.quick||!w||w.break_key!==v.break_key||w.revision!==v.revision||w.source_key_sha256!==v.source_key_sha256||ctx.now>=v.until||v.until>w.cutoff||ctx.dismissed?.has(w.break_key)&&!scored||(!v.fallback&&!ctx.bank.some(q=>q.id===v.question.id&&JSON.stringify(q)===JSON.stringify(v.question)))||(v.fallback&&(v.question.id!=="quick-free-recall"||v.question.quick_seconds!==30||!v.question.source.activity_ids.every(i=>w.elapsedOwn.includes(i))))||!v.question.prereq.every(i=>w.done.has(i))||!v.question.source.activity_ids.every(i=>w.done.has(i)))return false;
  return scored||!ctx.log.some(e=>e.break_key===w.break_key);
 }
 return {validateBank,validateMap,syncPayload,syncMatches,measured,ready,select,breakWindow,selectBreak,breakStill,bankForMap,mergeBank,bankSyncPayload};
})();
if(typeof module!=="undefined")module.exports=SUITE_POLICY;
