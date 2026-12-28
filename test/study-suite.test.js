"use strict";
const A=require("assert"),P=require("../study-suite-policy"),G=require("../study-suite-grade");
const M=60000, date="2030-01-03", at=(d,t)=>Date.parse(d+"T"+t+":00+01:00"),now=at(date,"09:40");
const b={id:"synthetic-1",date,from:"09:00",to:"10:00",mat:"BD",min:20,stato:"Affrontato",fatti:20,arg:"test",cons:"1. 10 min netti — origine intervallo 1, unità.\n2. 10 min netti — origine intervallo 2, unità."};
const n={id:"synthetic-1",subject:"BD",date,from:b.from,to:b.to,min:b.min,activity_ids:[1,2],protected:false,source_key_sha256:"a".repeat(64)};
const q={id:"synthetic-q",family:"synthetic-family",subject:"BD",minutes:2,prompt:"2+2?",answer:{kind:"number",value:4,tolerance:0,explanation:"Somma."},source:{activity_ids:[2]},prereq:[1]};
const run={blockId:b.id,status:"confirmed",outcome:"Affrontato",suitePlanRevision:"R-test",planKey:"key1",date,materia:"BD",plannedMin:20,confirmedAt:at(date,"09:25"),segments:[[at(date,"09:01"),at(date,"09:21")]]};
const map={schema:"STUDIOOS_LOCAL_ACTIVITY_MAP_V1",revision:"R-test",blocks:[n]};
const ctx={meta:{rulesAt:now-1000,examsAt:now-1000,rules:{versione_piano:"R-test"},exams:[["2030-02-01","BD","Appello"]]},index:{[b.id]:b},indexAt:now-1000,map,now,runs:[run],active:false,bank:[q],log:[],at,key:()=> "key1",hashKey:()=> "a".repeat(64),date,minute:580};
A.strictEqual(P.validateBank({questions:[q]}).length,1);A.throws(()=>P.validateBank([q,q]));A.throws(()=>P.validateBank([{...q,prereq:["bad"]}]));A.strictEqual(P.validateMap(map),map);A.throws(()=>P.validateMap({...map,blocks:[n,n]}));
A.strictEqual(G.grade(q,"4").status,"correct");A.strictEqual(G.grade(q,"5").status,"wrong");A.strictEqual(G.grade({...q,answer:{kind:"rational",value:"1/2"}},"2/4").status,"correct");
let can=P.select(ctx); A.strictEqual(can.question.id,q.id); A.strictEqual(can.until,now+2*M);
for(const c of [
 {...ctx,active:true},{...ctx,indexAt:now-240001},{...ctx,map:{...map,revision:"stale"}},
 {...ctx,meta:{...ctx.meta,exams:[]}},{...ctx,meta:{...ctx.meta,exams:[[date,"BD","Appello"]]}},
 {...ctx,map:{...map,blocks:[{...n,protected:true}]}},{...ctx,index:{[b.id]:{...b,from:"09:01"}}},
 {...ctx,runs:[]},{...ctx,runs:[{...run,suitePlanRevision:"old"}]},{...ctx,runs:[{...run,segments:[[at(date,"08:30"),at(date,"09:00")]]}]},{...ctx,map:{...map,blocks:[{...n,source_key_sha256:"b".repeat(64)}]}},{...ctx,runs:[{...run,segments:[[at(date,"09:01"),null]]}]},
 {...ctx,runs:[{...run,confirmedAt:now-4*M}]},{...ctx,runs:[{...run,outcome:"Parziale"}]},
 {...ctx,bank:[{...q,prereq:[99]}]},{...ctx,map:{...map,blocks:[{...n,activity_ids:[1,2,99]}]}},{...ctx,minute:700},{...ctx,log:[{family:q.family,at:now-1000,result:"wrong"}]},
 {...ctx,log:[{block:b.id,date}]},{...ctx,minute:720},{...ctx,minute:385},
 {...ctx,now:at(date,"09:54"),minute:594,indexAt:at(date,"09:54"),meta:{...ctx.meta,rulesAt:at(date,"09:54"),examsAt:at(date,"09:54")}}
])A.strictEqual(P.select(c),null);
console.log("PASS local exercise policy, grading, source completion, actual spare, revision and protected time");

const digest=async s=>require("crypto").createHash("sha256").update(s,"utf8").digest("hex");
(async()=>{
 const raw=JSON.stringify(map),h=await digest(raw),split=60,parts=[];
 for(let i=0;i<raw.length;i+=split)parts.push(raw.slice(i,i+split));
 const rows=[["STUDIOOS_FOCUS_MAP_SYNC_V1","R-test",h,parts.length,2],...parts.map((p,i)=>[i+1,p])];
 A.deepStrictEqual((await P.syncPayload(rows,digest)).map,map);
 const clone=x=>JSON.parse(JSON.stringify(x));
 for(const mutate of [
  r=>{r[0][0]="wrong"},r=>{r[0][1]="wrong"},r=>{r[0][2]="0".repeat(64)},r=>{r[0][3]=999},r=>{r[0][4]=3},
  r=>{r[1][0]=2},r=>{r[1][1]+="x"},r=>{r[1].push("extra")},r=>r.push([99,"extra"]),r=>r.pop()
 ]){const bad=clone(rows);mutate(bad);await A.rejects(P.syncPayload(bad,digest))}
 A.strictEqual(P.syncMatches([b],map,ctx.hashKey),true);
 A.strictEqual(P.select({...ctx,index:{[b.id]:b,extra:{...b,id:"extra"}}}),null);
 for(const bs of [[],[b,b],[b,{...b,id:"extra"}],[{...b,cons:b.cons.replace("10 min netti","9 min netti")}],
 [{...b,from:"09:01"}],[{...b,cons:b.cons.replace("origine intervallo 2","origine intervallo 99")}],
 [{...b,mat:"MDP"}]])A.strictEqual(P.syncMatches(bs,map,ctx.hashKey),false);
 A.strictEqual(P.syncMatches([b],map,()=>"b".repeat(64)),false);
 for(const val of [undefined,null,"false",0])A.throws(()=>P.validateMap({...map,blocks:[{...n,protected:val}]}));
 A.throws(()=>P.validateMap({...map,blocks:[n,{...n,id:"other",activity_ids:[2,3]}]}));
 console.log("PASS private map manifest, digest, exact active row set, minutes, origins and source key");
})().catch(err=>{console.error(err);process.exitCode=1});
