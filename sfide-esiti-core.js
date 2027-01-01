"use strict";
const SFIDE_ESITI=(()=>{
 const HEADER=Object.freeze(["event_id","recorded_at","plan_version","bank_sha256","source_key_sha256","block_id","study_date","subject","question_id","family","mode","result","hinted","elapsed_sec","break_key","source","schema_version"]);
 const TAB="FOCUS_SFIDE_ESITI", cap=20000, maxQueue=4000;
 const ident=/^[A-Za-z0-9._-]{1,100}$/, sha=/^[a-f0-9]{64}$/, uuid=/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/;
 const eq=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
 const dateRome=ms=>{const parts=new Intl.DateTimeFormat("en-CA",{timeZone:"Europe/Rome",year:"numeric",month:"2-digit",day:"2-digit"}).formatToParts(new Date(ms));let p=Object.fromEntries(parts.map(x=>[x.type,x.value]));return p.year+"-"+p.month+"-"+p.day};
 function validate(r){
  if(!Array.isArray(r)||r.length!==HEADER.length||[0,3,4,5,8,9].some(i=>typeof r[i]!=="string")||!uuid.test(r[0]||"")||typeof r[1]!=="string"||!Number.isFinite(Date.parse(r[1]))||new Date(r[1]).toISOString()!==r[1]||typeof r[2]!=="string"||r[2].length<1||r[2].length>160||!sha.test(r[4]||"")||!/^(?:R20-\d{4}|R37-\d{8}-(?:BD|OOP|MN|MDP))$/.test(r[5]||"")||r[6]!==dateRome(Date.parse(r[1]))||!["MDP","BD","OOP","MN"].includes(r[7])||!ident.test(r[8]||"")||!ident.test(r[9]||"")||!["quick","optional","quick_free"].includes(r[10])||!["correct","wrong","self_assessed","self_review"].includes(r[11])||typeof r[12]!=="boolean"||!(r[13]===""||Number.isInteger(r[13])&&r[13]>=0&&r[13]<=900)||r[15]!=="focus_pwa"||r[16]!=="STUDIOOS_SFIDE_ESITI_V1")throw Error("row");
  if(r[10]==="quick_free"){if(r[3]!==""||r[8]!=="quick-free-recall"||r[9]!==r[7]+".QK.free"||r[12]!==false||(r[13]!==""&&r[13]>30)||!["self_assessed","self_review"].includes(r[11]))throw Error("free")}
  else if(!sha.test(r[3]||"")||r[8]==="quick-free-recall")throw Error("bank");
  if(r[10]==="optional"){if(r[14]!=="")throw Error("optional_break")}
  else{if(typeof r[14]!=="string")throw Error("break");const [d,b,a,z,m,...rest]=r[14].split("|");if(rest.length||d!==r[6]||b!==r[5]||!/^\d{13}$/.test(a||"")||!/^\d{13}$/.test(z||"")||Number(a)>=Number(z)||Number(z)-Number(a)<300000||Number(z)-Number(a)>86400000||dateRome(Number(a))!==d||dateRome(Number(z)-1)!==d||Date.parse(r[1])<Number(a)||Date.parse(r[1])>=Number(z)-240000||!["inside","between"].includes(m))throw Error("break")}
  return Object.freeze([...r]);
 }
 function makeRow(x,newId=()=>crypto.randomUUID()){return validate([newId(),new Date(x.at).toISOString(),x.revision,x.mode==="quick_free"?"":x.bankHash,x.sourceKey,x.block,x.date,x.subject,x.question,x.family,x.mode||"optional",x.result,x.hinted,x.elapsedSec??"",x.break_key??"","focus_pwa","STUDIOOS_SFIDE_ESITI_V1"])}
 function table(rows){
  if(!Array.isArray(rows)||rows.length<1||rows.length>cap+1||!eq(rows[0],HEADER))throw Error("header");
  const byId=new Map(),conflicts=new Set(),duplicates=new Set(),byBreak=new Map(),byOptional=new Map();
  for(const raw of rows.slice(1)){const r=validate(raw),old=byId.get(r[0]);if(old){if(eq(old,r))duplicates.add(r[0]);else conflicts.add(r[0]);continue}byId.set(r[0],r);if(r[14]){const k=[r[2],r[4],r[14]].join("|");if(!byBreak.has(k))byBreak.set(k,[]);byBreak.get(k).push(r[0])}else{const k=[r[2],r[4],r[5],r[6]].join("|");if(!byOptional.has(k))byOptional.set(k,[]);byOptional.get(k).push(r[0])}}
  return {byId,conflicts,duplicates,repeatedBreaks:new Set([...byBreak.values()].filter(a=>a.length>1).flat()),repeatedOptional:new Set([...byOptional.values()].filter(a=>a.length>1).flat())}
 }
 function admission(t,r){const old=t.byId.get(r[0]);return t.conflicts.has(r[0])||old&&!eq(old,r)?"conflict":old?"confirmed":"append"}
 // The transport performs fresh private-owner + source checks under a lease, before writes.
 // Once POST is attempted, unknown outcomes are lookup-only forever: no blind retry.
 async function operate(row,{read,verifySource,append,stable,writeAllowed},lookupOnly=false){
  row=validate(row);const rsp=(status)=>({status,event_id:row[0]});const guarded=()=>{if(!stable())throw Error("lease")};
  async function check(){guarded();const t=table(await read());guarded();const s=admission(t,row);return s==="confirmed"?rsp("CONFIRMED"):s==="conflict"?rsp("HOLD_CONFLICT"):null}
  let known;try{known=await check();if(known)return known;if(lookupOnly)return rsp("ABSENT_NO_WRITE");if(!writeAllowed())return rsp("LOCAL_ONLY");await verifySource(row);guarded();known=await check();if(known)return known;if(!writeAllowed())return rsp("LOCAL_ONLY");guarded()}catch(e){return rsp("HOLD_PREWRITE")}
  try{await append(row);guarded()}catch(e){try{return await check()||rsp("HOLD_UNCERTAIN_POST")}catch(_){return rsp("HOLD_UNCERTAIN_POST")}}
  try{return await check()||rsp("HOLD_UNCERTAIN_POST")}catch(e){return rsp("HOLD_UNCERTAIN_POST")}
 }
 function outbox({storage,prefix,binding,current,lock,send}){
  if(!/^sfocus\.data\./.test(prefix)||!binding||typeof binding.sheet!=="string"||typeof binding.arch!=="string"||typeof binding.owner!=="string")throw Error("binding");
  const base=prefix+"sfideEvent.",same=()=>eq(current(),binding),states=["queued","attempted","uncertain","hold","confirmed","conflict"];
  const read=id=>{const raw=storage.getItem(base+id);if(!raw)return null;const item=JSON.parse(raw);if(!eq(item.binding,binding)||!states.includes(item.state)||validate(item.row)[0]!==id)throw Error("queue");return item};
  const items=()=>{const out=[];for(let i=0;i<storage.length;i++){const k=storage.key(i);if(k?.startsWith(base)){const x=read(k.slice(base.length));if(x)out.push(x)}}return out};
  const put=item=>{const key=base+item.row[0],s=JSON.stringify(item);storage.setItem(key,s);return storage.getItem(key)===s};
  function enqueue(row){row=validate(row);if(!same())return false;try{const old=read(row[0]);if(old)return eq(old.row,row);if(items().length>=maxQueue)return false;return put({binding,row,state:"queued"})}catch(e){return false}}
  async function flush(){
   if(!same()||typeof lock!=="function")return;
   return lock(base,async()=>{let list;try{list=items()}catch(e){return}for(const initial of list.filter(x=>["queued","attempted","uncertain","hold"].includes(x.state)).slice(0,20)){
    if(!same())return;let item;try{item=read(initial.row[0]);if(!item||!["queued","attempted","uncertain","hold"].includes(item.state))continue;}catch(e){return}
    const lookup=["attempted","uncertain"].includes(item.state);if(!lookup){try{if(!put({...item,state:"attempted"}))return}catch(e){return}}
    let reply;try{reply=await send(item.row,lookup)}catch(e){reply=null}
    if(!same())return; // Old attempted entry remains quarantined in original account namespace.
    const s=reply?.event_id===item.row[0]?reply.status:"HOLD_UNCERTAIN_POST";
    const next=s==="CONFIRMED"?"confirmed":s==="HOLD_CONFLICT"?"conflict":!lookup&&["LOCAL_ONLY","HOLD_PREWRITE"].includes(s)?"hold":"uncertain";
    try{if(!put({...item,state:next}))return}catch(e){return}
   }})
  }
  return {enqueue,flush,items}
 }
 return Object.freeze({HEADER,TAB,cap,maxQueue,validate,makeRow,table,admission,operate,outbox});
})();
if(typeof module!=="undefined")module.exports=SFIDE_ESITI;
