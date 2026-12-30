"use strict";
const E=require("../sfide-esiti-core"),assert=require("node:assert/strict");
const id="01234567-89ab-4cde-8fed-0123456789ab", id2="01234567-89ab-4cde-8fed-0123456789ac";
const dt=Date.parse("2026-12-30T20:01:00.000Z"),date="2026-12-30",a=dt-60000,z=dt+300000;
const base={at:dt,revision:"R28",bankHash:"a".repeat(64),sourceKey:"b".repeat(64),block:"R20-0001",date,subject:"OOP",question:"OOP-Q1",family:"OOP.F1",mode:"quick",result:"correct",hinted:false,break_key:[date,"R20-0001",a,z,"inside"].join("|")};
const row=E.makeRow(base,()=>id),row2=E.makeRow(base,()=>id2),header=[...E.HEADER],bad=(i,v)=>{const a=[...row];a[i]=v;assert.throws(()=>E.validate(a))};
bad(0,"notuuid");bad(1,"2026-12-30T20:01Z");bad(6,"2026-12-31");bad(12,"false");bad(3,"bad");bad(13,901);bad(14,[date,base.block,a,dt+200000,"inside"].join("|"));bad(15,"other");bad(16,"old");bad(11,"30");assert.throws(()=>E.table([["other"]]));
const free=E.makeRow({...base,mode:"quick_free",question:"quick-free-recall",family:"OOP.QK.free",result:"self_review"},()=>id);assert.equal(free[3],"");assert.throws(()=>E.makeRow({...base,mode:"quick_free",question:"quick-free-recall",family:"OOP.QK.free"},()=>id));
const conflict=[...row];conflict[11]="wrong";let t=E.table([header,row,row,row2,conflict]);assert.equal(t.byId.size,2);assert(t.duplicates.has(id));assert(t.conflicts.has(id));assert(t.repeatedBreaks.has(id));assert(t.repeatedBreaks.has(id2));
function transport({fail=false,accepted=false,readFail=false,write=true,sourceFail=false,leaseFail=false}={}){
 let rows=[header],writes=0,live=true,reads=0;return {rows,get writes(){return writes},options:{stable:()=>live,writeAllowed:()=>write,read:async()=>{if(readFail)throw Error("offline");return rows},verifySource:async()=>{if(sourceFail)throw Error("source");if(leaseFail)live=false},append:async(r)=>{writes++;if(!fail||accepted)rows.push(r);if(fail)throw Error("timeout")}}}
}
const binding={sheet:"S",arch:"A",owner:"O"};
class Store{constructor(){this.map=new Map()}get length(){return this.map.size}key(i){return [...this.map.keys()][i]}getItem(k){return this.map.get(k)??null}setItem(k,v){this.map.set(k,v)}}
(async()=>{
 for(const [opts,status,writes]of [[{},"CONFIRMED",1],[{fail:true,accepted:true},"CONFIRMED",1],[{fail:true},"HOLD_UNCERTAIN_POST",1],[{readFail:true},"HOLD_PREWRITE",0],[{write:false},"LOCAL_ONLY",0],[{sourceFail:true},"HOLD_PREWRITE",0],[{leaseFail:true},"HOLD_PREWRITE",0]]){const x=transport(opts);assert.equal((await E.operate(row,x.options)).status,status);assert.equal(x.writes,writes)}
 const x=transport({fail:true,accepted:true});await E.operate(row,x.options);assert.equal((await E.operate(row,x.options,true)).status,"CONFIRMED");assert.equal(x.writes,1);
 const y=transport();assert.equal((await E.operate(row,y.options,true)).status,"ABSENT_NO_WRITE");assert.equal(y.writes,0);y.rows.push(conflict);assert.equal((await E.operate(row,y.options)).status,"HOLD_CONFLICT");assert.equal(y.writes,0);
 let cur=binding,attempts=[],store=new Store(),xport=transport({fail:true});let o=E.outbox({storage:store,prefix:"sfocus.data.S.A.",binding,current:()=>cur,lock:(_,fn)=>fn(),send:(r,l)=>{attempts.push(l);return E.operate(r,xport.options,l)}});
 assert(o.enqueue(row));assert(o.enqueue(row));assert(!o.enqueue(conflict));await o.flush();assert.equal(o.items()[0].state,"uncertain");await o.flush();assert.deepEqual(attempts,[false,true]);assert.equal(xport.writes,1);xport.rows.push(row);await o.flush();assert.equal(o.items()[0].state,"confirmed");
 cur={...binding,owner:"other"};assert(!o.enqueue(row2));await o.flush();assert.equal(o.items().length,1);cur=binding;assert(o.enqueue(row2));
 let o2=E.outbox({storage:store,prefix:"sfocus.data.S.A.",binding,current:()=>cur,lock:(_,fn)=>fn(),send:async()=>{cur={...binding,owner:"other"};return {status:"CONFIRMED",event_id:id2}}});await o2.flush();assert.equal(o2.items().find(x=>x.row[0]===id2).state,"attempted");
 console.log("PASS schema, duplicate UUID/context, source/lease, timeout readback, lookup-only, account quarantine; no external calls.");
})().catch(e=>{console.error(e);process.exit(1)});
