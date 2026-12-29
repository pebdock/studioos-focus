"use strict";
const A=require("assert/strict"),fs=require("fs"),vm=require("vm"),crypto=require("crypto"),path=require("path");
const U=require("../guard-export-ui.js"),G=require("../guard-export.js"),P=require("../study-suite-policy.js"),PROGRESS=require("../progress.js");
const H=async s=>crypto.createHash("sha256").update(s).digest("hex"),now=Date.parse("2030-01-03T08:40:00.000Z"),date="2030-01-03",rev="2030-01-03T08:35:00.000Z";
const row=[date,"09:00","09:10","BD","Unità","SCALETTA: 09:00–09:10 «Unità» quota [0,10) (10') — Apri: Fonte — Fai: esercizio.\n\nORIGINI DELLA SCALETTA:\n1. 10 min netti — origine intervallo 1, unità «Unità».",10,"","","Da iniziare",0,"R20-0001"];
const readStart=rules=>{for(const r of [rules.approved_start_datetime_local,rules.start_datetime_local,rules.start_iso]){const m=/^(\d{4}-\d\d-\d\d)(?:T([01]\d|2[0-3]):([0-5]\d)(?::[0-5]\d)?(?:Z|[+-]\d\d:\d\d)?)?$/.exec(r||"");if(m){const day=m[1],time=m[2]?m[2]+":"+m[3]:"00:00";return {day,time,key:day+"T"+time}}}return null};
let checks=0;const ck=()=>checks++;
async function synth(){const b={id:row[11],date:row[0],from:row[1],to:row[2],mat:row[3],arg:row[4],cons:row[5],min:row[6]};const raw=JSON.stringify({schema:"STUDIOOS_LOCAL_ACTIVITY_MAP_V1",revision:"R-test",blocks:[{id:b.id,date,from:b.from,to:b.to,subject:"BD",min:10,protected:false,activity_ids:[1],source_key_sha256:await H(PROGRESS.planKey(b))}]})+"\n";const rules=[["CHIAVE","VALORE"],["versione_piano","R-test"],["start_iso",date],["start_datetime_local",date+"T09:00:00+01:00"],["approved_start_datetime_local",date+"T09:00:00+01:00"]];return {modifiedTime:rev,rules,rows:[structuredClone(row)],map:[["STUDIOOS_FOCUS_MAP_SYNC_V1","R-test",await H(raw),1,1],[1,raw]]}}
async function make(mod){const good=await synth();let i=0,current=true;const deps={snapshot:async()=>{i++;return structuredClone(good)},revision:async()=>rev,current:()=>current,policy:P,guard:G,readStart,planKey:PROGRESS.planKey,digest:H,now:()=>now};if(mod)mod(deps,good,()=>i,v=>current=v);return {deps,calls:()=>i}}
(async()=>{let {deps,calls}=await make();let x=await U.prepare(deps);A.equal(calls(),2);A.equal(x.result.intervalCount,1);A.equal(JSON.parse(x.file.raw).schema,"STUDIOOS_GUARD_EXPORT_V1");A.equal(JSON.parse(x.file.raw).expiresAt,"2030-01-04T08:40:00.000Z");ck();
 for(const mod of [
  (d,g,n,c)=>c(false),
  (d,g,n,c)=>{d.snapshot=async()=>{c(false);return g}},
  (d,g,n,c)=>{let i=0;d.snapshot=async()=>{if(++i===2)return {...g,modifiedTime:"2030-01-03T08:36:00.000Z"};return g}},
  (d,g)=>{g.map=[]},
  (d,g)=>{g.map[0][2]="0".repeat(64)},
  (d,g)=>{g.map[1][1]+=" "},
  (d,g)=>{g.rules.push(["versione_piano","R-test"])},
  (d,g)=>{g.rules[3][1]=date+"T09:15:00+01:00"},
  (d,g)=>{g.rules[3][1]=date+"T09:00:00+02:00"},
  (d,g)=>{g.rules[3][1]=date+"T09:00:00Z"},
  (d,g)=>{g.rows=[]},
  (d,g)=>{g.rows[0][6]=11},
  d=>{d.revision=async()=>"2030-01-03T08:36:00.000Z"},
  (d,g,n,c)=>{d.revision=async()=>{c(false);return rev}},
  d=>{d.revision=async()=>{throw Error("network")}},
 ]){const f=await make(mod);await A.rejects(U.prepare(f.deps));ck()}
 // Exact adapter functions extracted from the real production file, using a local mock g transport.
 const a=fs.readFileSync(path.join(__dirname,"../adapter.js"),"utf8");const frag=a.slice(a.indexOf("  async function guardSnapshot("),a.indexOf("  function signIn(opts)"));
 function adapter(opts={}){let log=[],tok="fake-token",cfg={sheet:"SHEET",arch:"ARCH"},mtime=rev,n=0;const lease=()=>opts.lease!==false&&tok==="fake-token";const getMeta=()=>({id:"SHEET",mimeType:"application/vnd.google-apps.spreadsheet",trashed:false,modifiedTime:mtime});
 const transport=async(url,opt)=>{log.push({url,opt});if(opts.switchAt&&log.length===opts.switchAt)cfg={sheet:"OTHER",arch:"ARCH"};if(url.includes("batchGet")){const ranges=["SISTEMA!A1:D70","PROGRAMMA!A6:L442","FOCUS_MAPPA!A1:E101"];if(opts.range)ranges[1]=opts.range;return {spreadsheetId:opts.sheet||"SHEET",valueRanges:ranges.map(r=>({range:r,majorDimension:"ROWS",values:[[1]]}))}}if(opts.change&&++n===2)mtime="2030-01-03T08:36:00.000Z";return {...getMeta(),...(opts.meta||{})}};
 const c={token:()=>tok,hasScope:()=>opts.scope!==false,S_FILE:"scope",CFG:{sheet:"SHEET",arch:"ARCH"},ls:{get:()=>cfg},DRV:"https://drive.example/files",SH:"https://sheets.example/spreadsheets/",enc:encodeURIComponent,g:transport,URLSearchParams,Date,JSON,Number,Array,Error};vm.createContext(c);vm.runInContext(frag+"\nthis.gs=guardSnapshot;this.gr=guardRevision",c);return {log,get:()=>c.gs(opts.request||"SHEET","ARCH",lease),rev:()=>c.gr("SHEET","ARCH",lease)}}
 for(const range of [undefined,"'PROGRAMMA'!A6:L442","PROGRAMMA!A6:L1000"]){const f=adapter({range});const r=await f.get();A.equal(r.modifiedTime,rev);A.equal(f.log.length,3);A.ok(f.log.every(x=>x.opt.authToken==="fake-token"&&x.opt.noRetry===true&&!x.opt.method&&!x.opt.body));A.ok(f.log[1].url.includes("valueRenderOption=FORMATTED_VALUE"));A.equal(await f.rev(),rev);A.equal(f.log.length,4);ck()}
 for(const opt of [{range:"OTHER!A6:L442"},{range:"PROGRAMMA!A7:L442"},{range:"PROGRAMMA!A6:K442"},{range:"PROGRAMMA!A6:L1001"},{range:"PROGRAMMA!A6:L5"},{scope:false},{lease:false},{request:"OTHER"},{switchAt:2},{change:true},{sheet:"OTHER"},{meta:{trashed:true}},{meta:{mimeType:"application/pdf"}}]){const f=adapter(opt);await A.rejects(f.get());if(opt.scope===false||opt.lease===false||opt.request)A.equal(f.log.length,0);ck()}
 console.log("PASS",checks,"Guard caller tests, synthetic/adapter read-only exact");
})().catch(e=>{console.error(e);process.exit(1)});
