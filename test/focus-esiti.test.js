"use strict";
const A=require("assert"), E=require("../focus-esiti-core"), vm=require("vm"), fs=require("fs");
const id=n=>"10000000-0000-4000-8000-"+String(n).padStart(12,"0");
const b={id:"R20-0001",date:"2020-01-03",from:"09:00",to:"10:00",mat:"BD",cons:"1. 10 min netti — origine intervallo 1, unità «Test uno»\n2. 20 min netti — origine intervallo 2, unità «Test due»",min:30};
const date=new Date(Date.now()-10000).toISOString();
const r=(n,prior="",other={})=>[id(n),date,"R-test","a".repeat(64),b.date,1,b.id,"BD","DONE","","", "",prior].map((x,i)=>Object.prototype.hasOwnProperty.call(other,i)?other[i]:x);
const table=(...rows)=>E.validateTable([E.HEADERS,...rows]);let count=0;const same=(a,b)=>{A.deepStrictEqual(a,b);count++},fail=fn=>{A.throws(fn);count++};
same(E.validOrigins(b).map(x=>x.id),[1,2]);same(E.validOrigins({...b,min:31}),null);same(E.validOrigins({...b,cons:b.cons.replace("intervallo 2","intervallo 1")}),null);
same(JSON.parse(E.keyPayload(b,"key")), [b.id,b.date,b.from,b.to,b.mat,b.min,"key",[1,2]]);
same(E.admission(table(),r(1)),"append");same(E.admission(table(r(1)),r(1)),"confirmed");same(E.admission(table(r(1),r(1)),r(1)),"confirmed");
same(E.admission(table(r(1)),r(1,"",{8:"PARTIAL"})),"conflict");same(E.admission(table(r(1)),r(2)),"conflict");same(E.admission(table(r(1)),r(2,id(1))),"append");
same(E.latest(table(r(1),r(2,id(1))),r(3)).row[0],id(2));same(E.latest(table(r(1),r(2,id(1)),r(3,id(1))),r(4)).status,"conflict");
same(E.admission(table(r(1),r(2)),r(1)),"confirmed_conflict");same(E.latest(table(r(2,id(1))),r(3)).status,"conflict");same(E.admission(table(r(1)),r(2,id(1),{5:2})),"conflict");
same(E.validate(r(1,"",{10:"=not formula; RAW"}))[10],"=not formula; RAW");fail(()=>E.validate(r(1,"",{9:6})));fail(()=>E.validate(r(1,"",{11:-1})));fail(()=>E.validate(r(1,"",{10:"x".repeat(501)})));fail(()=>E.validate(r(1,"",{8:"UNKNOWN"})));fail(()=>E.validate(r(1,"",{1:"bad"})));fail(()=>E.validateTable([["wrong"],r(1)]));
same(E.validateTable([E.HEADERS,r(1).slice(0,9)]).byId.get(id(1)).length,13);

async function adapterTests(){
 const src=fs.readFileSync(require.resolve("../adapter.js"),"utf8"), begin=src.indexOf("  var esitiChain="),end=src.indexOf("  var mcp =",begin);
 A.ok(begin>0&&end>begin);let rows=[],post=0,mode="ok",liveVersion="R-test",liveKey="a".repeat(64),tok="synthetic",other=false,duplicate=false;
 const fakeE={...E,sha256:async()=>liveKey};
 const cfg={sheet:"private-source",arch:"private-arch",readOnly:false};
 const ctx=vm.createContext({window:{STUDIOOS_ESITI:fakeE,STUDIOOS_PROGRESS:{planKey:()=>"key"}},CFG:cfg,ls:{get:()=>({...cfg,sheet:other?"another":cfg.sheet})},token:()=>tok,fileKey:i=>i==="private-source"?"sheet":"",SH:"https://synthetic.invalid/",enc:encodeURIComponent,toRfc:x=>x+"Z",
 g:async(url,opt={})=>{
   const u=decodeURIComponent(url);A.equal(opt.authToken,tok);
   if(u.includes(":append")){post++;A.equal(opt.method,"POST");A.equal(opt.noRetry,true);A.ok(u.includes("valueInputOption=RAW"));A.ok(u.includes("insertDataOption=INSERT_ROWS"));let value=JSON.parse(opt.body).values[0];if(mode==="before")throw Error("uncertain");rows.push(value);if(mode==="after")throw Error("response lost");if(mode==="switchAfter")tok="different";return {}}
   if(u.includes("FOCUS_ESITI"))return {values:[E.HEADERS,...rows]};
   if(u.includes("SISTEMA"))return {values:[["CHIAVE","VALORE"],["versione_piano",liveVersion]]};
   if(u.includes("includeGridData"))return {sheets:[{data:[{startRow:5,startColumn:8,rowData:[{values:[{hyperlink:"https://drive.google.com/drive/folders/SyntheticOld",formattedValue:"https://drive.google.com/drive/folders/SyntheticCurrent"},{},{},{formattedValue:b.id}]},{values:[{hyperlink:"javascript:bad",formattedValue:"test"},{},{},{formattedValue:"R20-0002"}]}]}]}]};
   if(u.includes("PROGRAMMA")){if(mode==="switchBefore")tok="changed";const v=[b.date,b.from,b.to,b.mat,"",b.cons,b.min,"","","Da iniziare",0,b.id];return {values:duplicate?[v,[...v.slice(0,11),"R20-0002"]]:[v]}}
   throw Error("unexpected")
 },JSON,Map,Set,Promise,Date,console,Error});
 vm.runInContext(src.slice(begin,end)+"\nthis.ops={esitiOperation,esitiBlockRead,programmaApriLinks};",ctx);
 const op=(row,lookup=false)=>ctx.ops.esitiOperation("private-source",row,lookup);
 same((await op(r(1))).status,"CONFIRMED");same(post,1);same((await op(r(1))).status,"CONFIRMED");same(post,1);
 same((await op(r(2,id(1)),true)).status,"ABSENT_NO_WRITE");same(post,1);
 cfg.readOnly=true;same((await op(r(2,id(1)))).status,"LOCAL_ONLY");same(post,1);cfg.readOnly=false;
 liveVersion="R-other";await A.rejects(op(r(2,id(1))));count++;same(post,1);liveVersion="R-test";
 liveKey="b".repeat(64);await A.rejects(op(r(2,id(1))));count++;same(post,1);liveKey="a".repeat(64);
 duplicate=true;await A.rejects(op(r(2,id(1))));count++;same(post,1);duplicate=false;
 other=true;await A.rejects(op(r(2,id(1))));count++;same(post,1);other=false;
 mode="switchBefore";await A.rejects(op(r(2,id(1))));count++;same(post,1);tok="synthetic";
 mode="after";same((await op(r(2,id(1)))).status,"CONFIRMED");same(post,2);
 mode="before";same((await op(r(3,id(2)))).status,"HOLD_UNCERTAIN_POST");same(post,3);same((await op(r(3,id(2)),true)).status,"ABSENT_NO_WRITE");same(post,3);
 mode="switchAfter";same((await op(r(3,id(2)))).status,"HOLD_UNCERTAIN_POST");same(post,4);tok="synthetic";mode="ok";same((await op(r(3,id(2)),true)).status,"CONFIRMED");same(post,4);
 same((await ctx.ops.esitiBlockRead("private-source",[r(4)])).events[0].row[0],id(3));
 await A.rejects(ctx.ops.esitiOperation("other",r(4),false));count++;same(post,4);const links=await ctx.ops.programmaApriLinks("private-source");same(links.links.length,1);same(links.links[0].row,6);same(links.links[0].id,b.id);same(links.links[0].label,"https://drive.google.com/drive/folders/SyntheticCurrent");
 A.ok(src.includes("!opt.noRetry && attempt < 1"));A.ok(src.includes("!opt.noRetry && (r.status === 429"));
 console.log("PASS manual unit ledger",count,"typed/chain/RAW/no-retry/lookup tests, synthetic mock only");
}
adapterTests().catch(e=>{console.error(e);process.exit(1)});
