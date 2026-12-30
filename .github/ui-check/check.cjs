/* CI-only rendering of public assets. No account, secrets, or Google requests. */
const fs=require('node:fs'),path=require('node:path'),os=require('node:os'),http=require('node:http');
const cp=require('node:child_process'),crypto=require('node:crypto'),assert=require('node:assert/strict');
const {chromium,webkit}=require('playwright');
const root=process.cwd(),out=process.env.UI_AUDIT_OUTPUT||path.join(root,'artifacts-ui');fs.mkdirSync(out,{recursive:true});
const report={checks:0,cases:[],functional:[],materials:[],touch:[],information:[],errors:[]};
const check=(value,label)=>{report.checks++;assert.ok(value,label)};
const git=(...args)=>cp.execFileSync('git',args,{cwd:root,maxBuffer:8*1024*1024});
const base=git('rev-parse',process.env.UI_BASE||'origin/main').toString().trim();
assert.match(base,/^[a-f0-9]{40}$/);
const functionalContract=require("./functional-r29.cjs").contract(base);
const privateMapPatch=!!functionalContract?.files?.["study-suite-policy.js"]&&!!functionalContract?.files?.["study-suite.js"]&&base==="e6a96767376776350d8c754b7a77c560f4b1dbf8";
const challengePatch=!!functionalContract?.files?.["app.js"]&&!!functionalContract?.files?.["study-suite.js"]&&base==="a2c6efe7f44d60982de85645c1fe8bcf1f6075c2";
const guardPatch=!!functionalContract?.files?.["guard-export-ui.js"]&&!!functionalContract?.files?.["adapter.js"]&&base==="1991255e19621e0f7344e9f4b4d7c66fa814e61a";
const timerPatch=!!functionalContract?.files?.["app.js"]&&base==="4e46755b47300522ebd62696981431fbe269c9ca";
const atelierPatch=!!functionalContract?.files?.["sfide-esiti-core.js"]&&!!functionalContract?.files?.["adapter.js"]&&base==="fae9440b081078e3cc3e188c7e9398b6e313383c";
const scorePatch=!!functionalContract?.files?.["app.js"]&&base==="ab7dbef3849a49189ec1f7704bf600f7c726cb17";
const functionalApproved=(name,original,candidate)=>!!functionalContract&&functionalContract.files[name]?.old===gitBlobHash(original)&&functionalContract.files[name]?.new===gitBlobHash(candidate);
report.reviewedFunctionalRelease=!!functionalContract;
const baseline=fs.mkdtempSync(path.join(os.tmpdir(),'focus-ui-public-'));
const lensMapBlock=/^  function lensMap\(\)\{[\s\S]*?(?=^  function installRefraction\(\)\{)/m;
const approvedLensMapSha256='8dafb444eb45d0f0d2e038e618dafc0ff5532807b8b503de7d644440c367e808';
function lensMapOnly(before,after){
 const original=lensMapBlock.exec(before),candidate=lensMapBlock.exec(after);
 return !!original&&!!candidate&&crypto.createHash('sha256').update(candidate[0]).digest('hex')===approvedLensMapSha256&&before.replace(lensMapBlock,'APPROVED_PURE_LENS_MAP\n')===after.replace(lensMapBlock,'APPROVED_PURE_LENS_MAP\n');
}
function lensMapOutput(source){
 const block=lensMapBlock.exec(source);assert.ok(block,'lensMap pure function exists');
 const calls=[],canvas={width:0,height:0},context={
  createImageData(width,height){calls.push(['createImageData',width,height]);return {width,height,data:new Uint8ClampedArray(width*height*4)};},
  putImageData(image,x,y){calls.push(['putImageData',x,y]);canvas.pixels=Buffer.from(image.data);}
 };
 canvas.getContext=(...args)=>{calls.push(['getContext',...args]);return context;};
 canvas.toDataURL=(...args)=>{calls.push(['toDataURL',...args]);return 'data:image/png;base64,synthetic-canvas';};
 const result=require('node:vm').runInNewContext(block[0]+'\nlensMap();',{doc:{createElement(name){calls.push(['createElement',name]);return canvas;}}},{timeout:1000});
 if(!canvas.pixels&&typeof result==='string'&&result.startsWith('data:image/png;base64,')){
  const decoded=require('pngjs').PNG.sync.read(Buffer.from(result.slice('data:image/png;base64,'.length),'base64'));
  return {width:decoded.width,height:decoded.height,pixels:decoded.data,calls,result,precomputedPNG:true};
 }
 return {width:canvas.width,height:canvas.height,pixels:canvas.pixels,calls,result};
}
const build=JSON.parse(fs.readFileSync('BUILD.json','utf8'));
const beforeBuild=JSON.parse(git('show',base+':BUILD.json').toString());
report.newManifestAssets=Object.keys(build.files).filter(name=>!Object.hasOwn(beforeBuild.files,name));
const names=[...new Set([...Object.keys(beforeBuild.files),'BUILD.json','appelli.json'])];
for(const name of names){
 const target=path.join(baseline,name);fs.mkdirSync(path.dirname(target),{recursive:true});
 fs.writeFileSync(target,git('show',base+':'+name));
}
for(const [name,digest] of Object.entries(build.files)){
 check(crypto.createHash('sha256').update(fs.readFileSync(name)).digest('hex')===digest,'manifest hash: '+name);
}
const reviewedDisplayOnly = new Set([
 'ui-glass-effects.js:102d58df81de3aa58fef4ce894916cc540e97a3c:4ca6eefa90444d8c0da35c6c9f484d21da05bd79',
 'app.js:6dfd0e0f410c26f234c13abb9647b4cf7ecae657:3194d53254182d6d9282be4f2182b295248ce456',
 'learning-ui.js:0fc061a0d4eaf9fdee6c248178b3aac677453dcc:be355196165c041b5911066d07fee4bc59ac077e',
 'prerequisites.js:f5be6d859eaa796dabceb180d416bc50b6d819b2:94886f2227c1bc6fdbc59956bac01150d300314e',
 'app.js:05f365b568356337e199577536b964443801e231:32ede8d6739396e979ff2846936ca0c2b40242ce',
 'ui-glass-effects.js:4ca6eefa90444d8c0da35c6c9f484d21da05bd79:abfeec2a6ff2414963bf42e9f25aec45971c8325',
 'app.js:32ede8d6739396e979ff2846936ca0c2b40242ce:ec684aad2f4b10d64a9cefad0b3387aed4b14309',
 'liquid.js:c2e9087bbc8812ed9829116fcb43a1b775131e0b:5de695fb9eae64068901be614635c1b4ce64babd',
 'navigation.js:7064f4bc7b2e42f654991d104d43a17e00f43fa3:c67e4a9c9dfd8888a4283b9532ea65ef8f158f7a',
 'ui-glass-effects.js:abfeec2a6ff2414963bf42e9f25aec45971c8325:cbb03105e5d87995e856fe0d70883a074fad4905',
 'concentrazione.js:71ae2efe7c0443d42947d0195ce44d0dbe07d791:ce6ff603a788a0fc385536cf3ea6cee48e59e7b8',
 'adapter.js:4bbda6736519719c9e2de94b75fc9a70a5f48180:c792ec4540fa10dee00053e1094fe50d37a07930',
 'learning.js:5b4451adc4c9b80e77b383fac1cab22b129c5696:c619aadce89bd844a0c0ed3126083e863f04c0a4',
]);
function gitBlobHash(buf){return crypto.createHash('sha1').update('blob '+buf.length+'\0').update(buf).digest('hex')}
const badgePins={"app.js":{"old":"7ef71fda4bdee5fcdede61c0f7fa79fb6bb12b7c","new":"1b0f4ef0b99a1c4c9c8567288f3a7f7fd36a62d8"},"adapter.js":{"old":"1cb2f1cd1ee0cc8459bd770b527b63043b00ea71","new":"218e1cbd237770709cdf1ab051abe414aa7a5268"},"release.js":{"old":"777774d1b364ef4d628f269270e31a34f772b979","new":"6b97b0e4725e5b33bd86d452d47c39c7f7e66d77"}};
const badgePatch=base==='b44a5317e97aa4ce3e0c686e96b89f1b1e761d86'&&Object.entries(badgePins).every(([name,h])=>gitBlobHash(fs.readFileSync(path.join(baseline,name)))===h.old&&gitBlobHash(fs.readFileSync(name))===h.new);
const badgeApproved=(name,original,candidate)=>badgePatch&&badgePins[name]?.old===gitBlobHash(original)&&badgePins[name]?.new===gitBlobHash(candidate);
for(const name of Object.keys(beforeBuild.files).filter(name=>name.endsWith('.js')&&name!=='sw.js')){
 const candidate=fs.readFileSync(name),original=fs.readFileSync(path.join(baseline,name));
 const exactVisual=reviewedDisplayOnly.has(name+':'+gitBlobHash(original)+':'+gitBlobHash(candidate));
 const ripassoVersion=/^const VERSION = "studioos-ripasso-[0-9]{12}";$/m;
 const ripassoCacheOnly=name==='ripasso/sw.js'&&ripassoVersion.test(original)&&ripassoVersion.test(candidate)&&original.toString().replace(ripassoVersion,'CACHE_VERSION')===candidate.toString().replace(ripassoVersion,'CACHE_VERSION');
 check(candidate.equals(original)||(name==='liquid.js'&&lensMapOnly(original.toString(),candidate.toString()))||exactVisual||ripassoCacheOnly||functionalApproved(name,original,candidate)||badgeApproved(name,original,candidate),'protected runtime: '+name+' (unchanged or exact reviewed display-only patch)');
}
const sw=fs.readFileSync('sw.js','utf8'),oldSw=fs.readFileSync(path.join(baseline,'sw.js'),'utf8');
const cacheVersion=/^const VERSION = "studioos-focus-([0-9]{12})";$/m;
check(cacheVersion.test(sw)&&cacheVersion.test(oldSw),'worker cache identifiers are explicit build versions');
const corePattern=/^const CORE = (\[[\s\S]*?\]);$/m;
const originalCore=JSON.parse(corePattern.exec(oldSw)[1]),candidateCore=JSON.parse(corePattern.exec(sw)[1]);
const approvedCosmeticAssets=new Set(['./tokens.css','./ui-glass-effects.js',...(functionalContract?functionalContract.new_cache_assets:[])]);
const additions=candidateCore.filter(name=>!originalCore.includes(name));
if(atelierPatch)check(JSON.stringify(additions)===JSON.stringify(["./sfide-esiti-core.js"]),"Atelier cache adds exactly the reviewed integrative ledger module");
const cacheAssetsSafe=new Set(candidateCore).size===candidateCore.length&&additions.every(name=>approvedCosmeticAssets.has(name))&&JSON.stringify(candidateCore.filter(name=>originalCore.includes(name)))===JSON.stringify(originalCore);
const workerHandlers=source=>source.replace(cacheVersion,'const VERSION = "CACHE_VERSION";').replace(corePattern,'const CORE = APPROVED_ASSETS;');
check(cacheAssetsSafe&&workerHandlers(sw)===workerHandlers(oldSw),'worker handlers and existing cache assets unchanged; only version and approved aesthetic assets may differ');
const release=fs.readFileSync('release.js','utf8'),oldRelease=fs.readFileSync(path.join(baseline,'release.js'),'utf8');
check(release===oldRelease||functionalApproved('release.js',Buffer.from(oldRelease),Buffer.from(release))||badgeApproved('release.js',Buffer.from(oldRelease),Buffer.from(release)),'release source unchanged or exact reviewed functional version');
const releaseVersion=/const VERSION="([^"]+)"/.exec(release)?.[1];
check(!!releaseVersion&&build.version.includes(releaseVersion),'BUILD version matches release version');
const shellChanged=Object.keys(beforeBuild.files).filter(name=>/\.(html|css)$/.test(name)).some(name=>!fs.readFileSync(name).equals(fs.readFileSync(path.join(baseline,name))));
check(cacheVersion.exec(sw)[1]===build.build&&(!shellChanged||build.build!==beforeBuild.build),'changed shell requires a new matching cache build');
const mime={'.html':'text/html','.css':'text/css','.js':'text/javascript','.json':'application/json','.webmanifest':'application/manifest+json','.png':'image/png'};
const server=http.createServer((req,res)=>{
 const u=new URL(req.url,'http://127.0.0.1'),isBefore=u.pathname.startsWith('/before/');
 const rel=decodeURIComponent(u.pathname.replace(/^\/(before|after)\//,''))||'index.html';
 const folder=isBefore?baseline:root,target=path.resolve(folder,rel);
 if(!target.startsWith(folder+path.sep)||!fs.existsSync(target)||!fs.statSync(target).isFile()){res.writeHead(404);res.end();return}
 res.writeHead(200,{'Content-Type':mime[path.extname(target)]||'application/octet-stream','Cache-Control':'no-store'});fs.createReadStream(target).pipe(res);
});
// Selects are intentionally disclosed only in an expanded checklist row.
// Measure that visible state; a closed select correctly has no target box.
const step=(state,title,file,task)=>`<li class="open"><button class="ckb s0" aria-label="${state}">○</button><div class="st-body"><div class="st-head"><span class="tm">09:00–09:35</span></div><span class="st-title">${title}</span><span class="st-open"><b>Apri</b>${file}</span><span class="st-do"><b>Cosa fare</b>${task}</span><label class="step-type">Tipo <select aria-label="Tipo del passaggio di prova"><option>Automatico [Stima] · teoria</option><option>Pratica</option></select></label></div></li>`;
const fixture={steps:step('Da iniziare','Fondamenti e prerequisiti','Materiale_dimostrativo_con_un_nome_molto_lungo.pdf · pp. 12–21','Leggi le definizioni, poi risolvi i due esercizi indicati e annota il passaggio da chiarire.')+step('In corso','Esercizi e correzione','Esercizi_dimostrativi.pdf · esercizi 2–4','Svolgi un esercizio senza appunti, confronta il risultato e annota la correzione.'),
 mats:'<div class="matl"><div class="matl-main"><b>Materiale dimostrativo · file con nome lungo</b><div class="small mute">Cartella_di_esempio/Materiale_dimostrativo.pdf</div></div><label class="matl-pos">Sono a<input aria-label="Pagina di prova" value="12"></label></div>'};
async function seed(page,theme){
 await page.evaluate(({fixture,theme})=>{
  const d=document,r=d.documentElement;r.classList.remove('dark','light');r.classList.add(theme);r.dataset.theme=theme;
  d.getElementById('tdHead').textContent='3 blocchi · 4 h 30 min';
  d.getElementById('tdKpi').innerHTML='<div><b>270′</b><span>previsti</span></div><div><b>0′</b><span>confermati</span></div><div><b>270′</b><span>rimanenti</span></div>';
  d.getElementById('tdNext').textContent='09:00–10:30 · Materiali ed esercizi dimostrativi per il collaudo';
  d.getElementById('fTitle').textContent='Sessione dimostrativa · nessun dato personale';
  d.getElementById('scalettaCard').hidden=false;d.getElementById('steps').innerHTML=fixture.steps;
  d.getElementById('detail').hidden=false;d.getElementById('dCrit').textContent='Distingui i concetti e risolvi due esercizi senza consultare la soluzione.';
  d.getElementById('dMatList').innerHTML=fixture.mats;
 },{fixture,theme});
}
async function timerFailure(page,error){const state=await page.evaluate(()=>{const api=window.STUDIOOS_STUDY,current=api?.current(),snap=api?.snapshot();return {now:new Date().toISOString(),rome:new Intl.DateTimeFormat('it-IT',{timeZone:'Europe/Rome',dateStyle:'short',timeStyle:'medium'}).format(new Date()),blocks:snap?.blocks?.map(b=>({id:b.id,date:b.date,from:b.from,to:b.to})),run:current?.run?{phase:current.run.phase,awaitWhy:current.run.awaitWhy,blockId:current.run.blockId}:null,phaseText:document.getElementById('phase')?.textContent,timer:document.getElementById('timer')?.textContent,studyDisabled:document.getElementById('bStudy')?.disabled,hash:location.hash}}).catch(e=>({diagnosticError:String(e)}));return {state,stack:String(error.stack||error).slice(0,2500)}}
async function timerSmoke(browser,origin){
 const summaries=[];
 for(const variant of ['before','after']){
  const context=await browser.newContext({viewport:{width:1440,height:900},colorScheme:'light',serviceWorkers:'block'});
  await context.route('**/*',route=>new URL(route.request().url()).origin===origin?route.continue():route.abort());
  await context.addInitScript(()=>{
   // Set the advancing clock before seeding; init script ordering across APIs is unspecified.
    const NativeDate=globalThis.Date, key='focus-browser-clock-offset';
    let offset=Number(sessionStorage.getItem(key));
    if(sessionStorage.getItem(key)===null||!Number.isFinite(offset)){
     offset=NativeDate.parse('2030-01-03T09:00:00Z')-NativeDate.now();sessionStorage.setItem(key,String(offset));
    }
    function FixtureDate(...args){if(!new.target)return new NativeDate(NativeDate.now()+offset).toString();return Reflect.construct(NativeDate,args.length?args:[NativeDate.now()+offset],new.target)}
    Object.setPrototypeOf(FixtureDate,NativeDate);FixtureDate.prototype=NativeDate.prototype;FixtureDate.now=()=>NativeDate.now()+offset;globalThis.Date=FixtureDate;
   if(localStorage.getItem('focus-ui-test-seeded'))return;
   const day=new Intl.DateTimeFormat('en-CA',{timeZone:'Europe/Rome',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
   const block={id:'R20-9001',row:2,mat:'MDP',date:day,from:'00:00',to:'23:59',min:90,arg:'Sessione sintetica per test',stato:'Da iniziare',fatti:0,mats:'demo.pdf · pp. 1–4',cons:'SCALETTA: 09:00–09:35 Teoria — Apri: demo.pdf — Fai: Leggi le definizioni; pausa 09:35–09:40; 09:40–10:30 Esercizi — Apri: demo.pdf — Fai: Risolvi due esercizi\nVerifica finale: spiega il risultato senza consultare la soluzione.'};
   localStorage.setItem('sfocus.unlinked.index',JSON.stringify({at:Date.now(),idx:{[block.id]:block}}));
   localStorage.setItem('sfocus.device',JSON.stringify('ui-test-device'));
   localStorage.setItem('sfocus.settings',JSON.stringify({theme:'light',look:'std',rm:true,smart:false,auto:false,work:50,brk:10,wake:false,haptic:false,sound:'none',amb:'none'}));
   localStorage.setItem('focus-ui-test-seeded','1');
  });
  const page=await context.newPage(),errors=[];page.on('pageerror',e=>errors.push(String(e)));
  const item={variant,viewport:'1440x900',theme:'light'};
  try{
   await page.goto(origin+'/'+variant+'/?norel#focus',{waitUntil:'load'});
   check(await page.evaluate(()=>{const fmt=new Intl.DateTimeFormat('en-CA',{timeZone:'Europe/Rome',year:'numeric',month:'2-digit',day:'2-digit'});const d=fmt.format(new Date());return d==='2030-01-03'&&JSON.parse(localStorage.getItem('sfocus.unlinked.index')||'{}').idx?.['R20-9001']?.date===d;}),'Advancing fixture clock and cached block day match');
   await page.waitForFunction(()=>window.STUDIOOS_STUDY?.snapshot().blocks.some(b=>b.id==='R20-9001')&&!document.getElementById('bStudy').disabled);
   await page.locator('#bStudy').click();
   if (await page.locator('#mConc.on').isVisible()) {
    for (const box of await page.locator('#mConc [data-conc-check]').all()) await box.check();
    await page.locator('#concGo').click();
   }
   await page.waitForFunction(()=>window.STUDIOOS_STUDY.current().run?.phase==='work');
   const first=await page.evaluate(()=>({run:window.STUDIOOS_STUDY.current().run,timer:document.getElementById('timer').textContent}));
   check(first.run.blockId==='R20-9001'&&first.run.plannedMin===90,'functional '+variant+': starts cached plan block');
   check(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'functional '+variant+': running timer fits viewport');
   if(variant==='after')check(await page.locator('#fTitle').evaluate(title=>{
    const rect=title.getBoundingClientRect();
    const at=document.elementFromPoint(rect.left+Math.min(10,rect.width/2),rect.top+Math.min(10,rect.height/2));
    return rect.top>=0&&rect.bottom<=innerHeight&&!!at&&(at===title||title.contains(at));
   }),'functional after: active timer heading remains visible and unobscured');
   await page.waitForFunction(old=>document.getElementById('timer').textContent!==old,first.timer,{timeout:4000});
   check(true,'functional '+variant+': timer advances');
   if(variant==='after'){
    const guide=page.locator('button[popovertarget="ui-glass-guide"]').first();
    await guide.click();await page.locator('#ui-glass-guide .ui-glass-help-body p').first().click();
    for(const key of ['o','2','c','Space'])await page.keyboard.press(key);
    check(await page.evaluate(()=>document.querySelector('#ui-glass-guide:popover-open')&&!document.body.classList.contains('oled')&&location.hash==='#focus'&&!document.getElementById('mDone').classList.contains('on')&&window.STUDIOOS_STUDY.current().run.phase==='work'),'functional after: prose focus isolates timer and navigation shortcuts');
    await page.keyboard.press('Escape');
    await page.waitForFunction(()=>!document.querySelector('#ui-glass-guide:popover-open')&&document.activeElement?.getAttribute('popovertarget')==='ui-glass-guide');
    check(true,'functional after: Escape restores guide opener after prose click');
   }
   await page.locator('#bPause').click();await page.waitForFunction(()=>window.STUDIOOS_STUDY.current().run?.phase==='paused');
   check(await page.evaluate(()=>!!window.STUDIOOS_STUDY.current().run.segments[0][1]),'functional '+variant+': pause closes elapsed segment');
   await page.locator('#bPause').click();await page.waitForFunction(()=>window.STUDIOOS_STUDY.current().run?.phase==='work');
   await page.locator('#notes').fill('Punto sintetico: pagina 4, esercizio 2.');await page.locator('#notes').press('Tab');
   await page.waitForFunction(()=>window.STUDIOOS_STUDY.current().run?.notes==='Punto sintetico: pagina 4, esercizio 2.');
   await page.locator('#steps [data-ck="0"]').click();
   await page.waitForFunction(()=>window.STUDIOOS_STUDY.snapshot().state['chk_R20-9001']?.items[0]===1);
   await page.reload({waitUntil:'load'});
   await page.waitForFunction(()=>window.STUDIOOS_STUDY.current().run?.phase==='work');
   const restored=await page.evaluate(()=>({run:window.STUDIOOS_STUDY.current().run,note:document.getElementById('notes').value,step:window.STUDIOOS_STUDY.snapshot().state['chk_R20-9001']?.items[0]}));
   check(restored.run.runId===first.run.runId&&restored.note==='Punto sintetico: pagina 4, esercizio 2.'&&restored.step===1,'functional '+variant+': same run, notes and checklist survive reload');
   await page.locator('#bInt').click();check(await page.locator('#mInt').evaluate(e=>e.classList.contains('on')),'functional '+variant+': interruption opens');
   await page.locator('#miNo').click();check(await page.locator('#mInt').evaluate(e=>!e.classList.contains('on')),'functional '+variant+': interruption cancels');
   check(await page.evaluate(()=>window.STUDIOOS_STUDY.current().run.phase==='work'),'functional '+variant+': cancelled interruption preserves running phase');
   await page.locator('#bInt').click();await page.locator('#miR').selectOption({label:'Altro'});await page.locator('#miOk').click();
   await page.waitForFunction(()=>window.STUDIOOS_STUDY.current().run?.phase==='paused'&&window.STUDIOOS_STUDY.current().run.interruptions.length===1);
   await page.locator('#bPause').click();await page.waitForFunction(()=>window.STUDIOOS_STUDY.current().run?.phase==='work');
   await page.locator('#bDone').click();await page.locator('#mdKeep').click();
   check(await page.evaluate(()=>window.STUDIOOS_STUDY.current().run?.status==='active'&&window.STUDIOOS_STUDY.current().run.phase==='paused'),'functional '+variant+': completion cancel keeps existing paused run');
   await page.locator('#bPause').click();await page.waitForFunction(()=>window.STUDIOOS_STUDY.current().run?.phase==='work');
   await page.locator('#bDone').click();await page.locator('#mdOut').selectOption({label:'Affrontato'});await page.locator('#mdEv').fill('Due esercizi sintetici completati.');await page.locator('#mdOk').click();
   await page.waitForFunction(()=>!window.STUDIOOS_STUDY.current().run&&window.STUDIOOS_STUDY.snapshot().runs.some(r=>r.status==='confirmed'));
   check(await page.evaluate(()=>JSON.parse(localStorage.getItem('sfocus.unlinked.active'))===null),'functional '+variant+': confirmed run clears active storage');
   await page.locator('#bStart').click();await page.waitForFunction(()=>window.STUDIOOS_STUDY.current().run?.phase==='work');
   await page.locator('#bDone').click();await page.locator('#mdDrop').click();
   await page.waitForFunction(()=>!window.STUDIOOS_STUDY.current().run&&window.STUDIOOS_STUDY.snapshot().runs.some(r=>r.status==='discarded'));
   await page.locator('#t-registro').click();await page.locator('#v-registro-registro').click();await page.locator('#bExport').click();
   const exported=JSON.parse(await page.locator('#expTxt').inputValue());
   check(exported.runs.length===2&&exported.runs.some(r=>r.status==='confirmed')&&exported.runs.some(r=>r.status==='discarded'),'functional '+variant+': export retains both terminal outcomes');
   const summary=await page.evaluate(()=>{
    const state=window.STUDIOOS_STUDY.snapshot();
    const pick=r=>({blockId:r.blockId,materia:r.materia,plannedMin:r.plannedMin,status:r.status,phase:r.phase,outcome:r.outcome||null,evidence:r.evidence||null,notes:r.notes,interruptions:r.interruptions.map(x=>x.reason),segments:r.segments.length});
    return {confirmed:pick(state.runs.find(r=>r.status==='confirmed')),discarded:pick(state.runs.find(r=>r.status==='discarded')),checklist:state.state['chk_R20-9001'].items[0],active:JSON.parse(localStorage.getItem('sfocus.unlinked.active')),hash:location.hash};
   });
   if(variant==='after'){
    await page.locator('#t-impostazioni').click();
    await page.locator('button[popovertarget="ui-glass-guide"]').first().click();
    await page.locator('#sWork').click();
    await page.waitForFunction(()=>!document.querySelector('#ui-glass-guide:popover-open')&&document.activeElement===document.getElementById('sWork'));
    check(true,'functional after: outside input dismisses guide and keeps its own focus');
    const closed=page.locator('details:not([open]):has(button[popovertarget="ui-glass-install"]) > summary');
    while(await closed.count())await closed.first().click();
    await page.locator('button[popovertarget="ui-glass-install"]').first().click();
    // Exercise queued native toggle ordering directly: the open installation
    // surface intentionally covers the header's guide pointer target.
    await page.evaluate(()=>document.getElementById('ui-glass-guide').showPopover());
    await page.waitForFunction(()=>!!document.querySelector('#ui-glass-guide:popover-open')&&!document.querySelector('#ui-glass-install:popover-open')&&!!document.activeElement.closest('#ui-glass-guide'));
    check(true,'functional after: opening guide from installation keeps focus in newest popover');
    await page.locator('#ui-glass-guide .ui-glass-close').click();
    await page.waitForFunction(()=>!document.querySelector('#ui-glass-guide:popover-open'));
    check(true,'functional after: explicit guide close works');
    await page.locator('#t-focus').click();
   }
   check(errors.length===0,'functional '+variant+': no page exceptions: '+errors.join('; '));
   item.ok=true;item.summary=summary;summaries.push(summary);
  }catch(error){item.ok=false;item.error=String(error);report.errors.push({functional:variant,error:String(error),diagnostic:await timerFailure(page,error)});await page.screenshot({path:path.join(out,'failure-functional-'+variant+'.png'),fullPage:true}).catch(()=>{});}
  finally{report.functional.push(item);await context.close();}
 }
 if(summaries.length===2)check(JSON.stringify(summaries[0])===JSON.stringify(summaries[1]),'functional: before/after timer, notes, checklist, interruption, confirmation, discard and routing parity');
}
async function glassMaterial(page,engine,width,theme){
 const slider=page.locator('#sGlass'),original=await slider.inputValue(),look=await page.locator('#sLook').inputValue();
 const item={engine,width,theme,samples:[]};
 const snapshot=()=>page.evaluate(()=>{
  const canvas=document.createElement('canvas');canvas.width=canvas.height=1;const ctx=canvas.getContext('2d',{willReadFrequently:true});
  const color=value=>{ctx.clearRect(0,0,1,1);ctx.fillStyle=value;ctx.fillRect(0,0,1,1);return [...ctx.getImageData(0,0,1,1).data].map((v,i)=>i===3?v/255:v)};
  const luminance=rgb=>{const v=rgb.map(c=>c/255).map(c=>c<=.04045?c/12.92:((c+.055)/1.055)**2.4);return v[0]*.2126+v[1]*.7152+v[2]*.0722};
  const contrast=(foreground,background)=>{const [a,b]=[luminance(foreground),luminance(background)].sort((a,b)=>a-b);return (b+.05)/(a+.05)};
  const inspect=(el,text=el,bases=[[0,0,0],[255,255,255]])=>{
   const style=getComputedStyle(el),fill=color(style.backgroundColor),fg=color(getComputedStyle(text).color).slice(0,3);
   const gradient=style.backgroundImage.startsWith('linear-gradient(')?[...style.backgroundImage.matchAll(/(?:rgba?|color)\([^()]+\)/g)].map(([value])=>color(value)):[];
   const composite=(top,bottom)=>top.slice(0,3).map((value,i)=>value*top[3]+bottom[i]*(1-top[3]));
   const stops=gradient.length?gradient:[[0,0,0,0]];
   const worstContrast=Math.min(...stops.flatMap(stop=>bases.map(base=>contrast(fg,composite(stop,composite(fill,base))))));
   const alpha=(fill[3]+stops.reduce((sum,stop)=>sum+stop[3]*(1-fill[3]),0)/stops.length);
   return {alpha,blur:style.backdropFilter||style.webkitBackdropFilter,opacity:style.opacity,worstContrast};
  };
  const dock=document.getElementById('tabbar'),guide=document.getElementById('ui-glass-guide');
  const canvasColors=[color(getComputedStyle(document.documentElement).getPropertyValue('--surface-canvas')).slice(0,3)];
  const card=(id,text)=>inspect(document.getElementById(id),document.getElementById(text),canvasColors);
  return {dock:inspect(dock,dock.querySelector('.tab[aria-selected=false]')),button:inspect(document.querySelector('.top .ui-glass-guide-open')),panel:inspect(guide,guide.querySelector('.small.mute')),focus:card('focusCard','fTitle'),today:card('todayCard','tdHead'),metric:inspect(document.querySelector('.tdkpi > div'),document.querySelector('.tdkpi span'),canvasColors)};
 });
 const visibleFocusSnapshot=async()=>{
  await page.locator('#t-focus').click();await page.locator('#focusCard').scrollIntoViewIfNeeded();
  await page.waitForFunction(()=>!document.getElementById('focusCard').classList.contains('ui-glass-offscreen'));
  const sample=await snapshot();
  const offscreen=await page.locator('#todayCard').evaluate(el=>el.classList.contains('ui-glass-offscreen'));
  if(offscreen)check(sample.today.blur==='none','glass: an offscreen Today card does not apply blur');
  await page.locator('#todayCard').scrollIntoViewIfNeeded();
  await page.waitForFunction(()=>!document.getElementById('todayCard').classList.contains('ui-glass-offscreen'));
  sample.today=(await snapshot()).today;
  await page.locator('#t-impostazioni').click();
  return sample;
 };
 await page.locator('#t-impostazioni').click();
 await page.locator('#sLook + .lg-seg button[data-v="glass"]').click();
 for(const value of ['0','50','100']){
  await slider.fill(value);const sample=await visibleFocusSnapshot();item.samples.push({value,...sample});
  check(sample.dock.blur.includes('blur('),'glass: floating controls blur the backdrop');
  check(sample.dock.opacity==='1'&&sample.dock.worstContrast>=4.5,'glass: text remains opaque and readable over black or white content');
  check(sample.button.alpha===1&&sample.button.blur==='none'&&sample.button.worstContrast>=4.5,'glass: the nested guide pill uses an opaque base and no second blur: '+JSON.stringify(sample.button));
  check([sample.focus,sample.today].every(card=>card.alpha<1&&card.alpha>0&&card.blur.includes('blur(')&&card.opacity==='1'&&card.worstContrast>=4.5),'glass: outer cards use readable gradient glass: '+JSON.stringify([sample.focus,sample.today]));
  check(sample.metric.alpha<1&&sample.metric.blur==='none'&&sample.metric.worstContrast>=4.5,'glass: inner metrics remain readable without another blur layer: '+JSON.stringify(sample.metric));
 }
 const alphas=item.samples.map(x=>x.dock.alpha);
 check(alphas[0]<alphas[1]&&alphas[1]<alphas[2]&&alphas[2]-alphas[0]>=.04,'glass: slider produces a meaningful increasing tint range');
 await slider.fill('0');await page.locator('[popovertarget="ui-glass-guide"]').first().click();const clear=await snapshot();
 check(clear.panel.alpha>=.83&&clear.panel.alpha<1&&clear.panel.worstContrast>=4.5,'glass: text-heavy panels retain denser readable material');
 await page.locator('#ui-glass-guide .ui-glass-close').click();
 await page.locator('#sLook + .lg-seg button[data-v="std"]').click();const standard=await snapshot();
 check(standard.dock.alpha===1&&standard.dock.blur==='none'&&standard.focus.alpha===1&&standard.focus.blur==='none','glass: Standard mode is genuinely opaque');
 await page.locator('#sLook + .lg-seg button[data-v="glass"]').click();
 if(engine==='chromium'){
  const cdp=await page.context().newCDPSession(page);
  try{for(const [name,value]of [['prefers-reduced-transparency','reduce'],['prefers-contrast','more']]){
   await cdp.send('Emulation.setEmulatedMedia',{features:[{name:'prefers-color-scheme',value:theme},{name,value}]});const reduced=await snapshot();
   check(reduced.dock.alpha===1&&reduced.panel.alpha===1&&reduced.button.alpha===1&&reduced.focus.alpha===1&&reduced.dock.blur==='none'&&reduced.panel.blur==='none'&&reduced.button.blur==='none'&&reduced.focus.blur==='none','glass: '+name+' removes transparency and blur from all materials');
  }}finally{await cdp.send('Emulation.setEmulatedMedia',{features:[]});await cdp.detach();await page.emulateMedia({colorScheme:theme});}
 }
 await slider.fill(original);await page.locator('#sLook + .lg-seg button[data-v="'+look+'"]').click();
 await page.reload({waitUntil:'load'});
 check(await slider.inputValue()===original&&await page.locator('#sLook').inputValue()===look,'glass: existing saved slider and style settings survive reload');
 await page.locator('#t-focus').click();
 report.materials.push(item);
}
// Additional regression coverage. Measurements never scroll a timer control into view.
const extraCheck=(value,label)=>{report.additionalChecks=(report.additionalChecks||0)+1;check(value,label)};
const originalLens=lensMapOutput(fs.readFileSync(path.join(baseline,'liquid.js'),'utf8')),candidateLens=lensMapOutput(fs.readFileSync('liquid.js','utf8'));
report.lensMap={width:candidateLens.width,height:candidateLens.height,bytes:candidateLens.pixels.length,pixelSha256:crypto.createHash('sha256').update(candidateLens.pixels).digest('hex'),calls:candidateLens.calls,precomputedPNG:!!candidateLens.precomputedPNG};
extraCheck(originalLens.width===candidateLens.width&&originalLens.height===candidateLens.height&&originalLens.pixels.equals(candidateLens.pixels)&&((JSON.stringify(originalLens.calls)===JSON.stringify(candidateLens.calls)&&originalLens.result===candidateLens.result)||(candidateLens.precomputedPNG&&candidateLens.calls.length===0)),'approved pure lensMap optimization preserves every decoded RGBA byte and dimensions; precomputed PNG creates no canvas at startup');
async function targetAtCenter(page,id){
 return page.locator('#'+id).evaluate(el=>{
  const box=el.getBoundingClientRect(),style=getComputedStyle(el),hit=document.elementFromPoint(box.left+box.width/2,box.top+box.height/2);
  return {id:el.id,text:el.textContent.trim(),disabled:el.disabled,hidden:el.hidden,box:{x:box.x,y:box.y,width:box.width,height:box.height},inViewport:box.width>0&&box.height>0&&box.left>=0&&box.top>=0&&box.right<=innerWidth&&box.bottom<=innerHeight,centerHit:!!hit&&(hit===el||el.contains(hit)),hit:hit?{id:hit.id,tag:hit.tagName,button:hit.closest('button')?.id}:null,visible:style.display!=='none'&&style.visibility==='visible'&&Number(style.opacity)>0};
 });
}
async function touchTimer(browser,origin,engine,theme){
 const item={engine,theme,viewport:'375x812',targets:[],ok:false};
 const context=await browser.newContext({viewport:{width:375,height:812},colorScheme:theme,hasTouch:true,isMobile:true,serviceWorkers:'block'});
 const page=await context.newPage(),errors=[];page.on('pageerror',e=>errors.push(String(e)));
 await context.route('**/*',route=>new URL(route.request().url()).origin===origin?route.continue():route.abort());
 await context.addInitScript(({theme})=>{
  // Set the advancing clock before seeding; init script ordering across APIs is unspecified.
    const NativeDate=globalThis.Date, key='focus-browser-clock-offset';
    let offset=Number(sessionStorage.getItem(key));
    if(sessionStorage.getItem(key)===null||!Number.isFinite(offset)){
     offset=NativeDate.parse('2030-01-03T09:00:00Z')-NativeDate.now();sessionStorage.setItem(key,String(offset));
    }
    function FixtureDate(...args){if(!new.target)return new NativeDate(NativeDate.now()+offset).toString();return Reflect.construct(NativeDate,args.length?args:[NativeDate.now()+offset],new.target)}
    Object.setPrototypeOf(FixtureDate,NativeDate);FixtureDate.prototype=NativeDate.prototype;FixtureDate.now=()=>NativeDate.now()+offset;globalThis.Date=FixtureDate;
   if(localStorage.getItem('focus-touch-test-seeded'))return;
  const date=new Intl.DateTimeFormat('en-CA',{timeZone:'Europe/Rome',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
  const block={id:'R20-9001',row:2,mat:'MDP',date,from:'00:00',to:'23:59',min:90,arg:'Sessione sintetica per test touch',stato:'Da iniziare',fatti:0,mats:'demo.pdf · pp. 1–4',cons:'SCALETTA: 09:00–09:35 Teoria — Apri: demo.pdf — Fai: Leggi le definizioni; pausa 09:35–09:40; 09:40–10:30 Esercizi — Apri: demo.pdf — Fai: Risolvi due esercizi\nVerifica finale: spiega il risultato senza consultare la soluzione.'};
  localStorage.setItem('sfocus.unlinked.index',JSON.stringify({at:Date.now(),idx:{[block.id]:block}}));
  localStorage.setItem('sfocus.device',JSON.stringify('touch-test-device'));
  localStorage.setItem('sfocus.settings',JSON.stringify({theme,look:'glass',rm:false,smart:false,auto:false,work:50,brk:10,wake:false,haptic:false,sound:'none',amb:'none'}));
  localStorage.setItem('focus-touch-test-seeded','1');
 },{theme});
 const hit=async(id,label)=>{
  const result=await targetAtCenter(page,id);item.targets.push({label,...result});
  extraCheck(result.visible&&!result.hidden&&!result.disabled&&result.inViewport&&result.centerHit,`${engine}/${theme} touch: ${label} visible, enabled, inside viewport and unobscured: ${JSON.stringify(result)}`);
  return result;
 };
 const phase=async expected=>{await page.waitForFunction(expected=>{
  const button=document.getElementById('bPause');
  return window.STUDIOOS_STUDY.current().run?.phase===expected&&!button.hidden&&!button.disabled&&button.textContent===(expected==='paused'?'Riprendi':'Pausa');
 },expected);await page.evaluate(()=>new Promise(resolve=>{let y=scrollY,changed=performance.now();function sample(){const now=performance.now();if(y!==scrollY){y=scrollY;changed=now}if(now-changed>=200)resolve();else requestAnimationFrame(sample)}requestAnimationFrame(sample)}));};
 try{
  await page.goto(origin+'/after/?norel#focus',{waitUntil:'load'});
   check(await page.evaluate(()=>{const fmt=new Intl.DateTimeFormat('en-CA',{timeZone:'Europe/Rome',year:'numeric',month:'2-digit',day:'2-digit'});const d=fmt.format(new Date());return d==='2030-01-03'&&JSON.parse(localStorage.getItem('sfocus.unlinked.index')||'{}').idx?.['R20-9001']?.date===d;}),'Advancing fixture clock and cached block day match');
  await page.waitForFunction(()=>window.STUDIOOS_STUDY?.snapshot().blocks.some(b=>b.id==='R20-9001')&&!document.getElementById('bStudy').disabled);
  await hit('bStudy','Inizia a studiare');await page.locator('#bStudy').tap();
  if (await page.locator('#mConc.on').isVisible()) {
   for (const box of await page.locator('#mConc [data-conc-check]').all()) await box.check();
   await page.locator('#concGo').click();
  }
  await phase('work');
  const first=await page.evaluate(()=>window.STUDIOOS_STUDY.current().run.runId);
  await hit('bPause','Pausa');await hit('bDone','Concludi durante lo studio');
  await page.locator('#bPause').tap();await phase('paused');
  extraCheck(await page.locator('#bPause').textContent()==='Riprendi',engine+'/'+theme+': paused control is Riprendi');
  await hit('bPause','Riprendi');await hit('bDone','Concludi durante la pausa');
  await page.locator('#bPause').tap();await phase('work');
  await page.reload({waitUntil:'load'});await phase('work');
  extraCheck(await page.evaluate(id=>window.STUDIOOS_STUDY.current().run.runId===id,first),engine+'/'+theme+': reload restores the same active run');
  await hit('bPause','Pausa dopo ricaricamento');await hit('bDone','Concludi dopo ricaricamento');
  await page.locator('#t-piano').tap();await page.waitForFunction(()=>document.getElementById('island').classList.contains('on'));
  await page.waitForFunction(()=>Number(getComputedStyle(document.getElementById('island')).opacity)===1);
  const island=await page.locator('#island').boundingBox();item.island=island;
  extraCheck(island.height>0&&island.height<=56,engine+'/'+theme+': island height stays at most 56 CSS px');
  await hit('isPause','Pausa dall’isola');await page.locator('#isPause').tap();await phase('paused');
  extraCheck(await page.locator('#isPause').getAttribute('aria-label')==='Riprendi',engine+'/'+theme+': island indicates paused state');
  await hit('isPause','Riprendi dall’isola');await page.locator('#isPause').tap();await phase('work');
  // Trigger a real application toast through its original optional fatigue action.
  await page.locator('#isGo').tap();await page.waitForFunction(()=>document.getElementById('v-focus').classList.contains('on'));await phase('work');
  const more=page.locator('#focusCard > details.more-ctl');if(await more.getAttribute('open')===null)await more.locator('summary').tap();
  await page.locator('#bTired').tap();await page.waitForFunction(()=>document.querySelector('#toasts .toast'));
  await page.locator('#t-piano').tap();await page.waitForFunction(()=>document.getElementById('island').classList.contains('on'));
  const overlap=await page.evaluate(()=>{
   const island=document.getElementById('island').getBoundingClientRect();
   return [...document.querySelectorAll('#toasts .toast')].map(el=>{const t=el.getBoundingClientRect();return {text:el.textContent,toast:t.toJSON(),island:island.toJSON(),overlap:t.left<island.right&&t.right>island.left&&t.top<island.bottom&&t.bottom>island.top}});
  });item.toasts=overlap;
  extraCheck(overlap.length>0&&overlap.every(t=>!t.overlap),engine+'/'+theme+': real application toast does not overlap the island');
  await page.locator('#isGo').tap();await page.waitForFunction(()=>document.getElementById('v-focus').classList.contains('on'));await phase('work');
  await hit('bPause','Pausa dopo ritorno dall’isola');await hit('bDone','Concludi dopo ritorno dall’isola');await page.locator('#bDone').tap();
  await page.locator('#mdDrop').tap();await page.waitForFunction(()=>!window.STUDIOOS_STUDY.current().run);
  await hit('bStart','Avvia');await page.locator('#bStart').tap();await phase('work');
  extraCheck(await page.evaluate(id=>window.STUDIOOS_STUDY.current().run.runId!==id,first),engine+'/'+theme+': Avvia starts a new run through the original handler');
  await hit('bDone','Concludi nuova sessione');await page.locator('#bDone').tap();
  await page.locator('#mdOut').selectOption({label:'Affrontato'});await page.locator('#mdEv').fill('Due esercizi sintetici completati dal test touch.');await page.locator('#mdOk').tap();
  await page.waitForFunction(()=>!window.STUDIOOS_STUDY.current().run&&window.STUDIOOS_STUDY.snapshot().runs.some(r=>r.status==='confirmed'));
  extraCheck(await page.evaluate(()=>window.STUDIOOS_STUDY.snapshot().runs.some(r=>r.status==='discarded')&&window.STUDIOOS_STUDY.snapshot().runs.some(r=>r.status==='confirmed')),engine+'/'+theme+': touch actions preserve discarded and confirmed terminal outcomes');
  extraCheck(errors.length===0,engine+'/'+theme+': no page exceptions: '+errors.join('; '));item.ok=true;
 }catch(error){item.error=String(error);report.errors.push({touch:engine,theme,error:String(error),diagnostic:await timerFailure(page,error)});await page.screenshot({path:path.join(out,`failure-touch-${engine}-${theme}.png`),fullPage:true}).catch(()=>{});}
 finally{report.touch.push(item);await context.close();}
}
async function informationParity(browser,origin){
 const context=await browser.newContext({viewport:{width:375,height:812},serviceWorkers:'block'}),page=await context.newPage();
 await context.route('**/*',route=>new URL(route.request().url()).origin===origin?route.continue():route.abort());
 const collect=()=>page.evaluate(approvedFunctional=>{
  const normalize=s=>s.replace(/\s+/g,' ').trim(),walker=document.createTreeWalker(document.body,NodeFilter.SHOW_TEXT),texts=[];
  while(walker.nextNode()){
   const node=walker.currentNode,parent=node.parentElement;
   if(!parent||parent.closest('script,style,svg,#toasts,#todayLbl,#tdDate,#dailyGreeting,#systemHealth,#lgStatusPop'))continue;
   if(approvedFunctional&&parent.closest('#travelPanel,#tdExams,#exams,#anFeas'))continue; // Exact functional replacement checked separately below.
   if(parent.closest('p,summary,label,pre,h1,h2,h3,h4,.st-title,.st-open,.st-do,.small')){const text=normalize(node.textContent);if(text.length>1)texts.push(text);}
  }
  return [...new Set(texts)].sort();
 },!!functionalContract);
 try{
  await page.goto(origin+'/before/?norel#focus',{waitUntil:'load'});await page.waitForFunction(()=>window.STUDIOOS_SECTIONS);await seed(page,'light');const before=await collect();
  await page.goto(origin+'/after/?norel#focus',{waitUntil:'load'});await page.waitForFunction(()=>window.STUDIOOS_SECTIONS);await seed(page,'light');
  const normalized=await page.evaluate(()=>{
   const walker=document.createTreeWalker(document.body,NodeFilter.SHOW_TEXT),text=[];
   while(walker.nextNode())if(!walker.currentNode.parentElement?.closest('script,style'))text.push(walker.currentNode.textContent);
   return text.join(' ').replace(/\s+/g,' ').trim();
  });
  const oldSix='MDP 0.0% · BD 0.0% · MN 0.0% · FIS 0.0% · OOP 0.0% · RETI 0.0%';
  const intendedFive='MDP 0.0% · BD 0.0% · MN 0.0% · OOP 0.0% · RETI 0.0%';
  const intendedFour='MDP 0.0% · BD 0.0% · MN 0.0% · OOP 0.0%',retiSummer='4 esami in preparazione: MDP, BD, MN e OOP; RETI passa alla sessione estiva 2027.';
  const classDateClarifications = [
   ['Data indicata nel piano, da confermare in AlmaEsami.','Data comunicata a lezione; orario e iscrizione da verificare su AlmaEsami.'],
   ['Per OOP è indicato il','Per OOP il'],
   ['; data e orario da confermare in AlmaEsami.','è stato comunicato a lezione; orario e iscrizione da verificare su AlmaEsami.']
  ];
  const functionalTextReplacements=[
   ["· quiz, schede e domande aperte per fine blocco e ripasso serale · pause e pasti senza schermo","· dopo lo studio, mai durante pause o pasti"],
   ["OOP · 12 febbraio 2027","Appelli: piano sincronizzato"],
   ["Data comunicata a lezione; orario e iscrizione da verificare su AlmaEsami.","Turno e iscrizione: verifica AlmaEsami."],
   ["Le valutazioni sono facoltative. Il tempo conta solo dopo la conferma della sessione; il punto si sincronizza con il timer.","Valutazioni facoltative; tempo confermato a fine sessione."],
   ["Tocca un passo per il testo completo. L'esito del blocco si conferma con «Concludi».","Tocca per i dettagli; «Concludi» conferma il blocco."],
   ["(il timer continua)","(timer attivo)"],
   ["Copertura del piano attivo basata sui completamenti dichiarati. Il timer, da solo, non completa le attività.","Copertura da esiti dichiarati, non dal tempo."],
   ["Un'ipotesi personale: non cambia i voti di AlmaEsami.","Simulazione; nessun voto modificato."],
   ["Il tutor risponde con proposte da approvare qui sopra. Inviare una richiesta non cambia il piano.","La richiesta non modifica il piano."],
   ["720′ / giorno","835′ / giorno"],["4800′ / settimana","5765′ / settimana"],
   ["720/giorno e 4800/settimana","835/giorno e 5765/settimana"],
   ["4800 min","5765 min"],["4.800 min/settimana","5.765 min/settimana"],["date predefinite da verificare","date non verificate: sincronizza SCADENZE"],["Regole non ancora lette: limiti predefiniti.","Regole non ancora lette: valori indicativi, nessuna ripianificazione autorizzata."],
   ["Focus 2.8.13","Focus 2.9.0"],["aperti solo nei pasti 12–13 e 19–20.","aperti solo nei pasti pianificati 12–12:45 e 19–19:45."]
  ];
  const acceptedText=text=>{
   if(normalized.includes(text)||classDateClarifications.some(([oldText,newText])=>text.includes(oldText)&&normalized.includes(text.replace(oldText,newText))))return true;
   if(scorePatch&&/^Scenario con programma completato: \d+ prove a tempo previste; la stima si basa solo sui punteggi che registri, non sulle ore\.$/.test(text)&&normalized.includes(text.replace(/^Scenario con programma completato: (\d+) prove a tempo previste;.*$/,"$1 prove a tempo previste · risultati di pratica, non una previsione del voto finale.")))return true;
   if(scorePatch&&[["Focus 2.9.4","Focus 2.9.5"],["Stima del voto","Punteggi delle simulazioni"],["Dati insufficienti per stimare il voto","Nessun punteggio valido registrato"]].some(([a,b])=>text.includes(a)&&normalized.includes(text.replace(a,b))))return true;
   if(atelierPatch&&[["Focus 2.9.6","Focus 2.9.7"],["Sfide lampo: una domanda del banco verificato, solo dopo un margine reale di riposo. Nessuna classifica o voto.","Sfide lampo facoltative: 30–60 secondi nelle pause verificate, con almeno 4 minuti di riposo; mai durante pasti, viaggi o prove continue. Nessuna classifica o voto."],["Importa esercizi e mappa privata","Banco e mappa privati (sincronizzati da Sheets; importazione manuale facoltativa)"],["Proponi automaticamente solo con margine verificato","Proponi automaticamente solo con pausa o margine verificati"],["Nessun avvio durante una pausa protetta.","Richiami brevi solo nelle pause verificate, con almeno 4 minuti di riposo; mai durante prove o pasti."]].some(([a,b])=>text.includes(a)&&normalized.includes(text.replace(a,b))))return true;
   if(timerPatch&&text.includes("Focus 2.9.5")&&normalized.includes(text.replace("Focus 2.9.5","Focus 2.9.6")))return true;
   if(guardPatch&&text.includes('Focus 2.9.3')&&normalized.includes(text.replace('Focus 2.9.3','Focus 2.9.4')))return true;
   if(challengePatch&&[["Focus 2.9.2","Focus 2.9.3"],["Esercizi locali, solo nel tempo libero verificato.","Sfide lampo: una domanda del banco verificato, solo dopo un margine reale di riposo. Nessuna classifica o voto."],["Proponi esercizio","Sfida lampo"],["Attiva notifiche","Notifiche non disponibili"],["Attiva notifiche","Notifiche bloccate dal sistema"]].some(([a,b])=>text.includes(a)&&normalized.includes(text.replace(a,b))))return true;
   if(privateMapPatch&&text.includes('Focus 2.9.1')&&normalized.includes(text.replace('Focus 2.9.1','Focus 2.9.2')))return true;
   if(badgePatch&&text.includes('Focus 2.9.0')&&normalized.includes(text.replace('Focus 2.9.0','Focus 2.9.1')))return true;
   if(!functionalContract)return false;
   let t=text;for(const [oldText,newText]of functionalTextReplacements)t=t.replace(oldText,newText);
   return t!==text&&normalized.includes(t);
  };
  const missing=before.filter(text=>!acceptedText(text)&&!((text===oldSix||text===intendedFive)&&normalized.includes(intendedFour)&&!normalized.includes(intendedFive))&&!(text.startsWith('5 esami in preparazione')&&normalized.includes(retiSummer)));
  if(functionalContract||badgePatch){
   if(badgePatch||privateMapPatch||challengePatch||guardPatch||scorePatch||timerPatch||atelierPatch){const badges=await page.evaluate(()=>({text:document.getElementById("tdExams")?.textContent||"",links:document.querySelectorAll("#tdExams a").length,news:document.getElementById("tdNews")?.textContent||""}));extraCheck(badges.text.includes("Collega e sincronizza il piano")&&badges.links===0&&!badges.news.trim(),"Unlinked exam badges and personal news fail closed");}
   extraCheck(normalized.includes("Appelli: piano sincronizzato")&&normalized.includes("Turno e iscrizione: verifica AlmaEsami.")&&classDateClarifications.slice(1).every(([,text])=>normalized.includes(text)),"Current plan exam warning and OOP turn/enrollment verification retained");
   // Analysis is derived lazily when the Week panel opens; verify rendered data, not an empty hidden placeholder.
   await page.locator("#t-settimana").click();
   await page.waitForFunction(()=>document.getElementById("anFeas")?.textContent.includes("capacità teorica"));
   const flags=await page.evaluate(()=>({travel:document.getElementById("travelPanel")?.textContent||"",writes:document.querySelectorAll('#travelPanel [data-ta="apply"],#travelPanel [data-ta="restore"]').length,cachedExamCount:typeof EXAMS==="undefined"?-1:EXAMS.length,feas:document.getElementById("anFeas")?.textContent||""}));
   extraCheck(flags.travel.includes("Viaggi: revisione necessaria")&&flags.travel.includes("Nessuna scrittura o ripristino automatico")&&flags.writes===0,"Old travel engine fail-closed with explicit warning, no write controls");
   extraCheck(flags.cachedExamCount===0&&normalized.includes("date non verificate: sincronizza SCADENZE"),"No stale assumed exam dates when synthetic account has no fresh official data");
   extraCheck(["[Stima]","capacità teorica entro 835/giorno e 5765/settimana","La capacità va verificata con i vincoli personali prima di una ridistribuzione","Copertura = quota del piano svolta o recuperabile; non misura la preparazione","Scenario","Margine"].every(t=>flags.feas.includes(t)),"Capacity estimates retain explicit limits, scenario and preparation warning");
  } else extraCheck(classDateClarifications.every(([,text])=>normalized.includes(text)),'OOP date communicated in class; time and booking still unverified');
  extraCheck(normalized.includes(intendedFour)&&!normalized.includes(intendedFive)&&!normalized.includes(oldSix),'four subjects shown in plan percentages; FIS retired and RETI moved to the summer session');
  report.information.push({baselineFragments:before.length,missing,source:'All informative static/seeded DOM text nodes, including closed disclosures; excludes clock/date, connection status and live toast regions.'});
  extraCheck(before.length>50&&missing.length===0,'all baseline informative text fragments remain in candidate DOM: '+JSON.stringify(missing));
 }catch(error){report.errors.push({information:String(error)});}
 finally{await context.close();}
}
async function scoreSmoke(browser,origin,engine){
 const context=await browser.newContext({viewport:{width:390,height:844},serviceWorkers:"block"});await context.route("**/*",route=>new URL(route.request().url()).origin===origin?route.continue():route.abort());const page=await context.newPage();
 try{await page.goto(origin+"/after/?norel#registro",{waitUntil:"load"});await page.waitForFunction(()=>window.STUDIOOS_STUDY&&document.getElementById("bSim").onclick&&window.STUDIOOS_SECTIONS?.views?.["v-registro"]);
 await page.locator("#t-registro").click();
 const register=page.locator("#v-registro-registro");await register.click();
 await page.waitForFunction(()=>document.getElementById("t-registro").getAttribute("aria-selected")==="true"&&document.getElementById("v-registro-registro").getAttribute("aria-selected")==="true"&&window.STUDIOOS_SECTIONS.current("v-registro")==="registro");
 const button=page.locator("#bSim"),score=page.locator("#smScore"),maximum=page.locator("#smMax");await button.waitFor({state:"visible"});
 const state=()=>page.evaluate(()=>{const s=window.STUDIOOS_STUDY.snapshot();return JSON.stringify({sims:Object.values(s.state).filter(x=>x.type==="sim"),pending:s.pending,analysis:document.getElementById("anGrade").innerHTML})});
 await score.fill("24");await maximum.fill("30");await button.click();await page.waitForFunction(()=>document.getElementById("smList").textContent.includes("24/30"));
 const before=await state();await button.click();check(await state()===before,engine+": blank score creates no record, outbox, or analysis change");
 await score.fill("24");await maximum.fill("");await button.click();check(await state()===before,engine+": cleared maximum creates no record, outbox, or analysis change");
 await score.fill("0");await maximum.fill("30");await button.click();await page.waitForFunction(()=>document.getElementById("smList").textContent.includes("0/30"));await page.locator("#t-settimana").click();
 await page.waitForFunction(()=>window.STUDIOOS_SECTIONS?.views?.["v-settimana"]);await page.locator("#v-settimana-piano").click();
 await page.waitForFunction(()=>document.getElementById("t-settimana").getAttribute("aria-selected")==="true"&&document.getElementById("v-settimana-piano").getAttribute("aria-selected")==="true");
 const details=page.locator("details").filter({has:page.locator("#anGrade")});
 if(!(await details.evaluate(e=>e.open)))await details.locator("summary").click();
 await page.locator("#anGrade").waitFor({state:"visible"});
 const data=await page.evaluate(()=>({records:Object.values(window.STUDIOOS_STUDY.snapshot().state).filter(x=>x.type==="sim"),analysis:document.getElementById("anGrade").textContent}));
 check(data.records.length===2&&data.records[0].score===24&&data.records[1].score===0,engine+": explicit zero accepted, historical score untouched");
 check(data.analysis.includes("24/30")&&data.analysis.includes("0/30")&&data.analysis.includes("non una previsione del voto finale")&&!data.analysis.includes("12.0/30"),engine+": analysis is raw practice scores, not normalized prediction");
 }finally{await context.close()}
}
async function run(){
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));const origin='http://127.0.0.1:'+server.address().port;
 for(const [engine,launcher] of Object.entries({chromium,webkit})){
  const executablePath=process.env[engine==='chromium'?'UI_CHROMIUM_EXECUTABLE':'UI_WEBKIT_EXECUTABLE'];
  const browser=await launcher.launch({headless:true,...(executablePath?{executablePath}:{})});
  try{
  if(engine==='chromium')await timerSmoke(browser,origin);
  if(scorePatch||timerPatch||atelierPatch)await scoreSmoke(browser,origin,engine);
  for(const width of [320,375,390,430,768,1280,1440])for(const theme of ['light','dark']){
   const coarse=width<768,height=width===390?844:900,context=await browser.newContext({viewport:{width,height},colorScheme:theme,hasTouch:coarse,isMobile:coarse,serviceWorkers:'block'});
   await context.route('**/*',route=>new URL(route.request().url()).origin===origin?route.continue():route.abort());
   const page=await context.newPage(),errors=[];page.on('pageerror',e=>errors.push(String(e)));
   const item={engine,width,height,theme,variants:[]};
   try{for(const variant of ['before','after']){
    await page.goto(origin+'/'+variant+'/?norel#focus',{waitUntil:'load'});
    await page.waitForFunction(()=>window.STUDIOOS_SECTIONS?.views?.['v-registro']);
    await seed(page,theme);
    const layout=await page.evaluate(()=>({width:innerWidth,scroll:document.documentElement.scrollWidth,targets:[...document.querySelectorAll('#steps .ckb,#steps select')].map(e=>({height:e.getBoundingClientRect().height,text:e.textContent})),text:document.getElementById('steps').textContent}));
    check(layout.scroll<=layout.width+1,`${engine}/${width}/${theme}/${variant}: no page overflow`);
    check(layout.text.includes('Materiale_dimostrativo_con_un_nome_molto_lungo.pdf'),'full filename in DOM');
    if(variant==='after'&&coarse)check(layout.targets.every(t=>t.height>=43.99),`${engine}/${width}: touch target 44px`); // 0,01 px di tolleranza: il select misura 43,9999 px per arrotondamento sub-pixel
    for(const id of ['piano','registro','settimana','impostazioni','focus']){
     await page.locator('#t-'+id).click();
     check(await page.locator('#t-'+id).getAttribute('aria-selected')==='true','navigation: '+id);
     check(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'view overflow: '+id);
    }
    await seed(page,theme);
    if(engine==='chromium'&&[390,1440].includes(width)){
     // The original navigation lens uses requestAnimationFrame springs,
     // which screenshot({animations:'disabled'}) does not pause or settle.
     await page.waitForFunction(()=>!document.getElementById('tabbar').classList.contains('nav-moving'));
     await page.screenshot({path:path.join(out,`${variant}-${width}-${theme}-focus.png`),animations:'disabled'});
     for(const id of ['todayCard','scalettaCard'])await page.locator('#'+id).screenshot({path:path.join(out,`${variant}-${width}-${id}.jpg`),type:'jpeg',quality:75,animations:'disabled'});
    }
    await page.evaluate(()=>window.STUDIOOS_RELEASE.open());
    check(await page.locator('#relDialog').isVisible(),'release dialog visible');
    const modal=await page.locator('#relDialog').evaluate(e=>({width:e.clientWidth,scroll:e.scrollWidth,notes:Array.from(e.querySelectorAll('.rel-list li'),x=>x.textContent.replace(/\s+/g,' ').trim())}));
    check(modal.scroll<=modal.width+1,'release dialog horizontal reflow');
    item.releaseNotes??=modal.notes;
    if(functionalContract&&variant==="after"){
     check(modal.notes.length===item.releaseNotes.length+1&&JSON.stringify(modal.notes.slice(1))===JSON.stringify(item.releaseNotes),"All original release notes retained as exact suffix");
     if(atelierPatch)check(modal.notes[0].startsWith("Atelier e richiami (2.9.7)")&&modal.notes[0].includes("almeno quattro minuti di riposo")&&modal.notes[0].includes("non sono voti")&&modal.notes[0].includes("foglio privato collegato")&&modal.notes[0].includes("Nessun recupero obbligatorio."),"Exact Atelier release note, rest and private ungraded results");
     else if(timerPatch)check(modal.notes[0].startsWith("Timer e orari (2.9.6)")&&modal.notes[0].includes("rispetta i pasti in ogni modalità"),"Exact timer release note");
     else if(scorePatch)check(modal.notes[0].startsWith("Simulazioni (2.9.5)")&&modal.notes[0].includes("lo zero esplicito"),"Exact simulation score release note");
     else if(guardPatch)check(modal.notes[0].startsWith("Esporta Guard (2.9.4)")&&modal.notes[0].includes("file privato di orari verificato")&&modal.notes[0].includes("nessun accesso ai processi dal sito"),"Exact private Guard export release note");
     else if(challengePatch)check(modal.notes[0].startsWith("Sfida lampo e notifiche (2.9.3)")&&modal.notes[0].includes("margine di riposo verificato")&&modal.notes[0].includes("se Focus rimane attivo"),"Exact optional challenge and notification release note");
     else if(privateMapPatch)check(modal.notes[0].startsWith("Mappa privata (2.9.2)")&&modal.notes[0].includes("foglio collegato")&&modal.notes[0].includes("Nessun dato pubblicato")&&modal.notes[0].includes("import manuale ancora disponibile"),"Exact private map release note");
     else check(modal.notes[0].startsWith("Esiti ed esercizi integrativi (2.9.0)")&&modal.notes[0].includes("storico nel foglio privato collegato")&&modal.notes[0].includes("margine verificato"),"Exact new functional release note");
    }else if(badgePatch&&variant==='after'){
     check(modal.notes.length===item.releaseNotes.length+1&&JSON.stringify(modal.notes.slice(1))===JSON.stringify(item.releaseNotes),'Every original release note retained as exact suffix');
     check(modal.notes[0].startsWith('Date e iscrizioni (2.9.1)')&&modal.notes[0].includes('appelli del piano appena sincronizzato')&&modal.notes[0].includes('AlmaEsami'),'Exact exam badge release note');
    }else check(JSON.stringify(modal.notes)===JSON.stringify(item.releaseNotes),'original release notes retained');
    if(engine==='chromium'&&[390,1440].includes(width))await page.locator('#relDialog').screenshot({path:path.join(out,`${variant}-${width}-${theme}-notes.jpg`),type:'jpeg',quality:75,animations:'disabled'});
    await page.locator('#relDialog').getByRole('button',{name:'Inizia',exact:true}).click();
    await page.locator('#t-focus').focus();await page.keyboard.press('ArrowRight');
    check(await page.locator('#t-giorno').getAttribute('aria-selected')==='true','keyboard navigation');
    check(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'view overflow: giorno');
    await page.locator('#t-focus').click();
    const zoom=await page.evaluate(()=>{document.documentElement.style.fontSize='200%';return {width:innerWidth,scroll:document.documentElement.scrollWidth}});
    if(variant==='after')check(zoom.scroll<=Math.max(zoom.width,item.variants[0].zoomScroll)+1,'200% text enlargement: no added horizontal overflow');
    await page.evaluate(()=>document.documentElement.style.removeProperty('font-size'));
    item.variants.push({variant,scrollWidth:layout.scroll,zoomScroll:zoom.scroll,touchHeights:layout.targets.map(t=>t.height)});
   }
   if([390,1440].includes(width))await glassMaterial(page,engine,width,theme);
   await page.emulateMedia({reducedMotion:'reduce'});await page.locator('#t-focus').click();
   const motion=await page.evaluate(()=>({
    breath:getComputedStyle(document.getElementById('breath')).animationName,
    reflection:getComputedStyle(document.querySelector('.focus-reflection')).display
   }));
   check(motion.breath==='none'&&motion.reflection==='none','reduced motion');check(errors.length===0,'no page exceptions: '+errors.join('; '));
   item.ok=true;
   }catch(error){item.ok=false;item.error=String(error);report.errors.push({engine,width,theme,error:String(error)});await page.screenshot({path:path.join(out,`failure-${engine}-${width}-${theme}.png`),fullPage:true}).catch(()=>{});}
   finally{report.cases.push(item);await context.close();}
  }
  report.legacyChecks=report.checks-(report.additionalChecks||0);
  for(const theme of ['light','dark'])await touchTimer(browser,origin,engine,theme);
  if(engine==='chromium')await informationParity(browser,origin);
  }finally{await browser.close();}
 }
}
run().catch(error=>report.errors.push({fatal:String(error)})).finally(()=>{
 server.close();report.ok=report.errors.length===0;report.existingAssertions=report.legacyChecks===undefined?undefined:report.legacyChecks-report.newManifestAssets.length;fs.writeFileSync(path.join(out,'report.json'),JSON.stringify(report,null,2));
 if(process.env.GITHUB_STEP_SUMMARY)fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY,`## Focus UI preflight\n\n${report.checks} checks (${report.existingAssertions??'not run'} inherited assertions, ${report.newManifestAssets.length} new asset hashes, ${report.additionalChecks||0} new targeted assertions); ${report.cases.length} viewport/theme/browser cases; ${report.functional.length} functional baseline/candidate variants; ${report.touch.length} touch timer cases; ${report.errors.length} failures. Synthetic data only; all external browser requests blocked.\n`);
 console.log(JSON.stringify({ok:report.ok,checks:report.checks,legacyChecks:report.legacyChecks,existingAssertions:report.existingAssertions,newManifestAssets:report.newManifestAssets,additionalChecks:report.additionalChecks,cases:report.cases.length,functional:report.functional.length,touch:report.touch.length,information:report.information,errors:report.errors}));if(!report.ok)process.exitCode=1;
});
