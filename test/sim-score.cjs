"use strict";
const A=require("node:assert/strict"),fs=require("node:fs"),vm=require("node:vm");
const app=fs.readFileSync(require("node:path").join(__dirname,"../app.js"),"utf8");
const handler=app.slice(app.indexOf("function validSimScore"),app.indexOf("/* ---------- R13h · analisi ---------- */"));
const renderer=app.slice(app.indexOf("function renderSimScores"),app.indexOf("/* ---------- dati e azioni"));
const fields=Object.fromEntries(["smScore","smMax","smName","smMin","smErr","smMat","bSim","smList","anGrade"].map(k=>[k,{value:"",innerHTML:""}]));
fields.smMax.value="30";fields.smMat.value="MDP";
const old={key:"old",type:"sim",materia:"MDP",score:24,max:30,at:1},bad={key:"bad",type:"sim",materia:"MDP",score:"<img>",max:30,at:0};
const syncState={old,bad},Adata={per:{MDP:{sims:5},MN:{sims:4}}};let writes=0,alerts=[],uid=0;
const ctx=vm.createContext({syncState,DISPLAY_SUBJ:["MDP","MN"],$:k=>fields[k],esc:x=>String(x).replaceAll("<","&lt;"),okMat:x=>x,uid:()=>String(++uid),put:async(c,id,s)=>{writes++;syncState[id]=s},toast:t=>alerts.push(t),renderAnalysis:()=>vm.runInContext("renderSimScores(Adata)",ctx),Adata});
vm.runInContext(handler+"\n"+renderer,ctx);
(async()=>{ctx.renderAnalysis();const initial=fields.anGrade.innerHTML,prior=JSON.stringify(syncState);A.match(initial,/24\/30/);A.doesNotMatch(initial,/<img>|≈|fascia/);
for(const [score,max] of [["","30"],["  ","30"],["24",""],["24"," "],["Infinity","30"],["24","Infinity"],["-1","30"],["31","30"],["1","0"],["NaN","30"]]){fields.smScore.value=score;fields.smMax.value=max;await fields.bSim.onclick();A.equal(writes,0);A.equal(fields.anGrade.innerHTML,initial);A.equal(JSON.stringify(syncState),prior);}
fields.smScore.value="0";fields.smMax.value="30";await fields.bSim.onclick();A.equal(writes,1);A.match(fields.anGrade.innerHTML,/24\/30.*0\/30/);
fields.smScore.value="15.5";fields.smMax.value="25";await fields.bSim.onclick();A.equal(writes,2);A.match(fields.anGrade.innerHTML,/0\/30.*15.5\/25/);A.match(fields.anGrade.innerHTML,/non una previsione del voto finale/);A.doesNotMatch(fields.anGrade.innerHTML,/≈|fascia/);A.equal(JSON.stringify(syncState.old),JSON.stringify(old));A.equal(JSON.stringify(syncState.bad),JSON.stringify(bad));A.match(fields.smList.innerHTML,/Punteggio da verificare/);A.doesNotMatch(fields.smList.innerHTML,/<img>/);console.log("PASS simulation score: 10 rejected cases, explicit 0, decimal raw mixed scales, malformed and historical unchanged");})().catch(e=>{console.error(e);process.exit(1)});
