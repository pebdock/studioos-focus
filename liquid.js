/* Focus · materiali, stato visivo e controlli segmentati. */
(function(root){
  "use strict";
  const doc=root.document;if(!doc)return;
  const html=doc.documentElement;
  const GLASS=".btn,.chipbtn,.ckb,select,summary,.lg-seg button,#lgStatus,[role=button]:not(.tab),.pill[data-pwa],.sess .btn";
  const SUBJ=["MDP","BD","MN","FIS","OOP","RETI"];

  /* ---------- rifrazione dei bordi (solo motori che la supportano) ---------- */
  function chromium(){const b=root.navigator&&navigator.userAgentData&&navigator.userAgentData.brands;return !!(b&&b.some(x=>/Chromium/.test(x.brand)))}
  function lensMap(){
    /* Same 128×128 RGBA edge map, encoded offline to avoid blocking canvas readback at startup. */
    return "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAIAAAACACAYAAADDPmHLAAABl0lEQVR4Ae3BuQHcBgADMOhEfVt7c7vIAulJIPz5++HDixcvHjx4cOPGjQsXLgRBcOLEiRM//HDgwOE/h/k/Dhw48MMPJ06cOBEEwYULF27cuPHgwYMXL158+BCfKRafKRavKRavKRavKRaPKRaPKRaPKRa3KRa3KRa3KRaXKRaXKRaXKRYxxSKmWMQUi9MUi9MUi9MUi9MUi58pFj9TLA5TLA5TLA5TLKZaHKZYTLWYajHVYqrFVIupFlMtplpMtZhqMdViqsVUi6kWUy2mWky1mGox1WKqxVSLqRZTLaZaTLWYajHVYqrFVIupFlMtplpMtZhqMdViqsVUi6kWUy2mWky1mGox1WKqxVSLqRZTLaZaTLWYajHVYqrFVIupFlMtplpMtZhqMdViqsVUi6kWUy2mWky1mGox1WKqxVSLqRZTLaZaTLU4TLE4TLE4TLH4mWLxM8XiNMXiNMXiNMXiNMUipljEFIuYYnGZYnGZYnGZYnGbYnGbYnGbYvGYYvGYYvGYYvGaYvGaYvGaYvGZYvGZYv8A/YoFfghioXMAAAAASUVORK5CYII=";
  }
  function installRefraction(){
    if(!chromium()||!root.CSS||!CSS.supports("backdrop-filter","url(#x)"))return false;
    const url=lensMap();if(!url)return false;
    const ns="http://www.w3.org/2000/svg",svg=doc.createElementNS(ns,"svg");svg.setAttribute("width","0");svg.setAttribute("height","0");svg.setAttribute("aria-hidden","true");svg.style.position="absolute";
    svg.innerHTML=`<defs><filter id="lgLens" x="0" y="0" width="1" height="1" primitiveUnits="objectBoundingBox" color-interpolation-filters="sRGB">
      <feImage href="${url}" x="0" y="0" width="1" height="1" preserveAspectRatio="none" result="map"/>
      <feDisplacementMap in="SourceGraphic" in2="map" scale=".07" xChannelSelector="R" yChannelSelector="G"/></filter></defs>`;
    doc.body.appendChild(svg);html.classList.add("lg-refract");return true;
  }

  let lastSubject;
  function update(st){
    if(!st)return;
    const subject=SUBJ.includes(st.subject)?st.subject:"none",phase=st.active?(st.phase||"idle"):"idle";
    if(subject!==lastSubject){
      lastSubject=subject;
      html.style.setProperty("--lg-c1",subject==="none"?"var(--acc)":`var(--${subject})`);
      html.dataset.lgSubject=subject;
    }
    if(html.dataset.lgPhase!==phase)html.dataset.lgPhase=phase;
  }

  /* ---------- menu di stato nell'intestazione ---------- */
  function statusMenu(){
    const btn=doc.getElementById("lgStatus"),chips=doc.getElementById("lgStatusPanel");if(!btn||!chips)return;
    const top=btn.closest(".top");
    const close=()=>{top.classList.remove("lg-open");btn.setAttribute("aria-expanded","false")};
    btn.addEventListener("click",e=>{e.stopPropagation();const st=doc.getElementById("syncTxt");if(st&&st.classList.contains("relog")&&root.STUDIOOS_ADAPTER){close();root.STUDIOOS_ADAPTER.signIn();return}const open=!top.classList.contains("lg-open");top.classList.toggle("lg-open",open);btn.setAttribute("aria-expanded",String(open))});
    doc.addEventListener("click",e=>{if(!top.contains(e.target))close()});doc.addEventListener("keydown",e=>{if(e.key==="Escape")close()});
    const label=btn.querySelector(".lg-st-txt");
    const sum=()=>{const pills=[...chips.querySelectorAll(".pill")].filter(p=>!p.hidden);const bad=pills.some(p=>p.classList.contains("bad")),warn=pills.some(p=>p.classList.contains("warn"));
      const sync=(doc.getElementById("syncTxt")||{}).textContent||"",level=bad?"bad":warn?"warn":"ok";
      const text=bad?"Da controllare":warn?(sync||"Copia locale"):(/Salvato/.test(sync)?sync.replace(/^Salvato su Google/,"Salvato"):"Collegato");
      if(btn.dataset.level!==level)btn.dataset.level=level;
      if(label.textContent!==text)label.textContent=text};
    new MutationObserver(sum).observe(chips,{subtree:true,childList:true,characterData:true,attributes:true,attributeFilter:["class","hidden"]});sum();
  }

  /* ---------- impostazioni: studio in vista, sistema raccolto ---------- */
  function organizeSettings(){
    const view=doc.getElementById("v-impostazioni");if(!view||doc.getElementById("lgSys"))return !!doc.getElementById("lgSys");
    const pwa=doc.getElementById("pwaCard"),install=doc.getElementById("installTxt")&&doc.getElementById("installTxt").closest(".card");
    if(root.STUDIOOS_PWA&&!pwa)return false; /* l'adattatore crea la sua card poco dopo */
    const box=doc.createElement("details");box.id="lgSys";box.className="lg-group";
    box.innerHTML='<summary><span><b>Collegamenti e sistema</b><span class="small mute" id="lgSysSum">Account Google, fogli, installazione</span></span></summary><div class="lg-group-body"></div>';
    const body=box.querySelector(".lg-group-body"),health=doc.getElementById("systemHealth")&&doc.getElementById("systemHealth").closest(".card");for(const c of [health,pwa,install])if(c)body.appendChild(c);view.appendChild(box);
    const sum=()=>{const t=(doc.getElementById("syncTxt")||{}).textContent||"",ro=pwa&&/Sola lettura|spenta/i.test(pwa.textContent);doc.getElementById("lgSysSum").textContent=[t,ro?"registrazione spenta":""].filter(Boolean).join(" · ")||"Account Google, fogli, installazione"};
    sum();
    const status=new MutationObserver(sum),sync=doc.getElementById("syncTxt");
    for(const node of [sync,pwa])if(node)status.observe(node,{subtree:true,childList:true,characterData:true});
    return true;
  }
  const SHORT={"Studio accogliente":"Accogliente","Come il sistema":"Sistema","Automatico 22:00–07:00":"Auto","Automatico (vetro adattivo)":"Auto","Vetro (ispirato a Liquid Glass)":"Vetro"};
  function segmented(){
    const view=doc.getElementById("v-impostazioni");if(!view)return;
    for(const sel of view.querySelectorAll("select")){
      if(sel.dataset.lgSeg||sel.options.length<2||sel.options.length>4||sel.closest("#pwaCard,#lgSys"))continue;
      const labels=[...sel.options].map(o=>SHORT[o.textContent.trim()]||o.textContent.replace(/\s*\(.*\)\s*$/,"").trim());if(Math.max(...labels.map(l=>l.length))>(sel.options.length>3?9:sel.options.length>2?12:16))continue;
      sel.dataset.lgSeg="1";const g=doc.createElement("div");g.className="lg-seg";g.setAttribute("role","radiogroup");
      const lab=sel.id&&view.querySelector(`label[for="${sel.id}"]`);if(lab){lab.id=lab.id||sel.id+"Lbl";g.setAttribute("aria-labelledby",lab.id)}
      g.innerHTML=`<i class="lg-seg-ind" aria-hidden="true"></i>`+[...sel.options].map((o,i)=>`<button type="button" role="radio" data-v="${o.value}" title="${o.textContent.trim()}">${labels[i]}</button>`).join("");
      const buttons=[...g.querySelectorAll("button")];
      g.style.setProperty("--n",buttons.length);
      const paint=()=>{let idx=0;buttons.forEach((b,i)=>{const on=b.dataset.v===sel.value;b.setAttribute("aria-checked",String(on));b.tabIndex=on?0:-1;if(on)idx=i});g.style.setProperty("--i",idx)};
      g.addEventListener("click",e=>{const b=e.target.closest("button");if(!b)return;sel.value=b.dataset.v;sel.dispatchEvent(new Event("change",{bubbles:true}))});
      g.addEventListener("keydown",e=>{const i=buttons.findIndex(b=>b.dataset.v===sel.value),d=e.key==="ArrowRight"||e.key==="ArrowDown"?1:e.key==="ArrowLeft"||e.key==="ArrowUp"?-1:0;if(!d)return;e.preventDefault();const n=buttons[(i+d+buttons.length)%buttons.length];n.click();n.focus()});
      sel.addEventListener("change",paint);sel.classList.add("lg-hidden-select");sel.after(g);paint();
    }
  }

  function start(){
    statusMenu();segmented();
    doc.getElementById("island")?.addEventListener("focusin",installRefraction,{once:true});
    if(!organizeSettings()){
      let tries=0;const t=setInterval(()=>{if(organizeSettings()||++tries>40)clearInterval(t)},250);
    }
    html.classList.add("lg");
  }
  const api={update,start,lensMap,GLASS};root.STUDIOOS_LIQUID=api;
  if(doc.readyState==="loading")doc.addEventListener("DOMContentLoaded",start);else start();
})(typeof window!=="undefined"?window:globalThis);
