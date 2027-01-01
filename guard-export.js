/* Generic private Guard export parser. Caller must obtain and compare two live snapshots under the same authenticated lease. No private data is bundled. */
(function(root){
 'use strict';
 const SUBJECTS=new Set(['MDP','BD','OOP','MN']), DATE=/^\d{4}-\d{2}-\d{2}$/, HM=/^(?:[01]\d|2[0-3]):[0-5]\d$/, ISO=/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/, SHA=/^[a-f0-9]{64}$/;
 const ROME=new Intl.DateTimeFormat('en-CA',{timeZone:'Europe/Rome',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'});
 const fail=x=>{throw Error(x)}; const validDate=x=>typeof x==='string'&&DATE.test(x)&&Number.isFinite(Date.parse(x+'T12:00Z'))&&new Date(x+'T12:00Z').toISOString().slice(0,10)===x;
 const mins=x=>HM.test(x||'')?Number(x.slice(0,2))*60+Number(x.slice(3)):fail('clock');
 const posInt=(x,max)=>Number.isSafeInteger(x)&&x>0&&x<=max;
 function at(date,clock){if(!validDate(date)||!HM.test(clock||''))fail('clock');const utc=Date.parse(date+'T'+clock+':00Z'), hits=[];
  for(const off of [60,120]){const ms=utc-off*60000;const p=Object.fromEntries(ROME.formatToParts(new Date(ms)).map(x=>[x.type,x.value]));if(`${p.year}-${p.month}-${p.day}`===date&&`${p.hour}:${p.minute}`===clock)hits.push({ms,iso:date+'T'+clock+':00+'+(off===60?'01:00':'02:00')})}
  if(hits.length!==1)fail('ambiguous_local_time');return hits[0];
 }
 function parseOrigins(cons){const sep='\n\nORIGINI DELLA SCALETTA:\n',parts=cons.split(sep);if(parts.length!==2)fail('origin_marker');let lines=parts[1].split('\n');if(lines.at(-1)==='')lines.pop();if(!lines.length||lines.length>100)fail('origins_count');const found=[];
  lines.forEach((v,i)=>{const a=/^(\d+)\. (\d+) min netti — origine intervallo (\d+), unità «([^»\n]+)»\.$/.exec(v);if(!a||Number(a[1])!==i+1||!posInt(Number(a[2]),150)||!posInt(Number(a[3]),1000000000)||a[4].length>4000)fail('origin_line');found.push({minutes:Number(a[2]),id:Number(a[3]),title:a[4]})});return {found,line:parts[0].split('\n')[0]};
 }
 function parseBlock(b,m){if(typeof b.cons!=='string'||b.cons.length>500000||!validDate(b.date)||!HM.test(b.from)||!HM.test(b.to)||mins(b.from)>=mins(b.to)||!SUBJECTS.has(b.mat)||!posInt(b.min,900))fail('block_fields');const {found,line}=parseOrigins(b.cons),heads=[...line.matchAll(/(\d\d:\d\d)[–](\d\d:\d\d) «([^»\n]+)» quota \[0,(\d+)\) \((\d+)'\) — Apri: /g)];
  if(!line.startsWith('SCALETTA: ')||heads.length!==found.length||heads[0].index!==10||heads[0][1]!==b.from||heads.at(-1)[2]!==b.to||found.reduce((v,x)=>v+x.minutes,0)!==b.min||JSON.stringify(found.map(x=>x.id))!==JSON.stringify(m.activity_ids))fail('head_count_or_identity');
  const intervals=[];let previous=null;
  for(let i=0;i<heads.length;i++){const h=heads[i],o=found[i],a=mins(h[1]),z=mins(h[2]);if(z-a!==o.minutes||Number(h[4])!==o.minutes||Number(h[5])!==o.minutes||h[3]!==o.title||z-a>150||(previous&&a<previous.end))fail('head_duration_or_identity');
   if(previous){const between=line.slice(previous.headEnd,h.index), gap=a-previous.end; const suffix=gap===0?'; ':`; pausa ${previous.to}–${h[1]}; `; if(!between.endsWith(suffix)||!between.slice(0,-suffix.length).includes(' — Fai: ')||gap>0&&gap<5||gap===0&&/; pausa \d\d:\d\d–\d\d:\d\d; $/.test(between))fail('pause_boundary')}
   const travel=/^Treno (?:di andata|di ritorno) · /.test(o.title);if(!travel&&/^(?:Treno|Viaggio|Trasferta)\b/i.test(o.title))fail('ambiguous_travel');if(travel&&(heads.length!==1||b.arg!==o.title||o.minutes!==60||!m.protected))fail('travel_identity');
   const aa=at(b.date,h[1]),zz=at(b.date,h[2]);if(zz.ms-aa.ms!==o.minutes*60000)fail('clock_offset');intervals.push({from:aa.iso,to:zz.iso,subject:b.mat,travel});previous={end:z,to:h[2],headEnd:h.index+h[0].length};
  }
  if(!line.slice(previous.headEnd).includes(' — Fai: '))fail('last_task');if(/^Treno\b/i.test(b.arg||'')&&!intervals.every(x=>x.travel))fail('travel_block');return intervals;
 }
 /** derive: accepts actual native PROGRAMMA rows (A:L, from row 6), verified map raw and expected manifest hash, matching active local start and plan version, observed actual selected Drive file modifiedTime, injected PROGRESS.planKey and sha256 functions. `now` timestamp issued after stable reads. All lease/double-read checks belong to caller. */
 async function derive({rows,mapRaw,mapHash,startLocal,planVersion,modifiedTime,planKey,digest,now=Date.now()}){
  if(!Array.isArray(rows)||rows.length>10000||typeof mapRaw!=='string'||mapRaw.length>2000000||!SHA.test(mapHash||'')||typeof planKey!=='function'||typeof digest!=='function'||!Number.isFinite(now)||!ISO.test(modifiedTime||'')||new Date(modifiedTime).toISOString()!==modifiedTime||Date.parse(modifiedTime)>now+60000||typeof planVersion!=='string'||!planVersion||typeof startLocal!=='string'||!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(startLocal)||!validDate(startLocal.slice(0,10))||!HM.test(startLocal.slice(11)))fail('input');
  if(await digest(mapRaw)!==mapHash)fail('map_digest');const map=JSON.parse(mapRaw);if(!map||map.schema!=='STUDIOOS_LOCAL_ACTIVITY_MAP_V1'||map.revision!==planVersion||!Array.isArray(map.blocks)||!map.blocks.length||map.blocks.length>3000)fail('map_shape');
  const bmap=new Map(),orig=new Set();for(const m of map.blocks){if(!m||!/^(?:R20-\d{4}|R37-\d{8}-(?:BD|OOP|MN|MDP))$/.test(m.id||'')||bmap.has(m.id)||!validDate(m.date)||!HM.test(m.from)||!HM.test(m.to)||!SUBJECTS.has(m.subject)||!posInt(m.min,900)||typeof m.protected!=='boolean'||!SHA.test(m.source_key_sha256||'')||!Array.isArray(m.activity_ids)||!m.activity_ids.length||m.activity_ids.length>100)fail('map_block');for(const i of m.activity_ids){if(!posInt(i,1000000000)||orig.has(i))fail('map_origin');orig.add(i)}bmap.set(m.id,m)}
  const seen=new Set(), intervals=[];let total=0;
  for(const v of rows){if(!Array.isArray(v)||v.length>12)fail('row_shape');if(!v.some(x=>x!==''&&x!=null)||v[9]==='Rinviato')continue; if(!validDate(v[0])){if(v[11]||Number(v[6])>0||v[3])fail('row_date');continue}if(v[0]<startLocal.slice(0,10))continue;if(!HM.test(v[1]||'')||!HM.test(v[2]||''))fail('row_clock');if(v[0]+'T'+v[1]<startLocal)continue;
   const b={id:v[11],date:v[0],from:v[1],to:v[2],mat:v[3],arg:v[4],cons:v[5],min:Number(v[6]),mats:v[7],stato:v[9]};const m=bmap.get(b.id);
   if(!m||seen.has(b.id)||m.date!==b.date||m.from!==b.from||m.to!==b.to||m.subject!==b.mat||m.min!==b.min||await digest(planKey(b))!==m.source_key_sha256)fail('live_map_mismatch'); seen.add(b.id);intervals.push(...parseBlock(b,m));total+=b.min;
  }
  if(seen.size!==bmap.size||intervals.length!==orig.size||intervals.length>2000)fail('coverage');intervals.sort((a,b)=>Date.parse(a.from)-Date.parse(b.from));if(intervals.some((x,i)=>i>0&&Date.parse(intervals[i-1].to)>Date.parse(x.from)))fail('overlap');
  if(intervals.reduce((n,x)=>n+(Date.parse(x.to)-Date.parse(x.from))/60000,0)!==total)fail('total');
  const schedule={schema:'STUDIOOS_GUARD_INTERVALS_V1',revision:modifiedTime,intervals},raw=JSON.stringify(schedule)+'\n',sha256=await digest(raw);if(!SHA.test(sha256))fail('export_digest');
  return {raw,sha256,revision:modifiedTime,mapHash,intervalCount:intervals.length,totalMinutes:total,travelCount:intervals.filter(x=>x.travel).length,observedAt:new Date(now).toISOString()};
 }
 /** One-file, read-only local handoff. The exact raw payload and its digest are retained; map digest is provenance only, never proof of current cloud data. A caller must still check its lease immediately before initiating the explicit download. */
 async function envelope(result,{digest,now=Date.now(),ttlMs=86400000}={}){
  if(!result||typeof result.raw!=='string'||result.raw.length>1000000||!result.raw.endsWith('\n')||!SHA.test(result.sha256||'')||!SHA.test(result.mapHash||'')||!ISO.test(result.revision||'')||!ISO.test(result.observedAt||'')||typeof digest!=='function'||!Number.isSafeInteger(now)||!posInt(ttlMs,86400000))fail('envelope_input');
  const observed=Date.parse(result.observedAt),rev=Date.parse(result.revision);if(!Number.isFinite(observed)||!Number.isFinite(rev)||new Date(observed).toISOString()!==result.observedAt||new Date(rev).toISOString()!==result.revision||rev>observed||now<observed||now-observed>240000||now>=observed+ttlMs)fail('envelope_freshness');
  if(await digest(result.raw)!==result.sha256)fail('envelope_digest');const payload=JSON.parse(result.raw);if(!payload||payload.schema!=='STUDIOOS_GUARD_INTERVALS_V1'||payload.revision!==result.revision||!Array.isArray(payload.intervals)||payload.intervals.length!==result.intervalCount)fail('envelope_payload');
  const body={schema:'STUDIOOS_GUARD_EXPORT_V1',raw:result.raw,sha256:result.sha256,revision:result.revision,mapSha256:result.mapHash,observedAt:result.observedAt,expiresAt:new Date(observed+ttlMs).toISOString()};return {filename:'STUDIOOS_GUARD.json',raw:JSON.stringify(body)+'\n'};
 }
 const api={derive,envelope,parseBlock,at};root.STUDIOOS_GUARD_EXPORT=api;if(typeof module!=='undefined'&&module.exports)module.exports=api;
})(typeof globalThis!=='undefined'?globalThis:this);
