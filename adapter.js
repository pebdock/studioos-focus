/* STUDIOOS Focus · adattatore della versione autonoma (PWA) · 1.1.0
 * Sostituisce window.claude.use("mcp" | "db" | "downloads") con le API Google chiamate dal browser.
 *
 * Sicurezza
 *  - Ambito OAuth predefinito: drive.file (non sensibile). L'app vede SOLO i fogli che scegli tu
 *    con il selettore Google (setup.html); sugli altri dispositivi li ritrova da sola.
 *  - Solo Google Sheets e Drive: nessun Calendar, nessun ICS.
 *  - Nessun segreto nel codice. Il Client ID OAuth è pubblico per natura. Gli ID dei fogli
 *    restano solo su questo dispositivo e non passano mai in un URL.
 *  - Scritture limitate per foglio, scheda, intervallo e valori (vedi WRITE_RULES).
 *  - Il token dura circa un'ora, resta su questo dispositivo e viene cancellato con «Disconnetti».
 */
(function () {
  "use strict";
  var VERSION = "pwa-2.5.0 · Definitiva";
  var CLIENT_ID = "588484343295-379le6qi7t5340nv4toi6vav0nqpg13q.apps.googleusercontent.com";
  var P = "sfocus.pwa.";
  var ls = {
    get: function (k, d) { try { var v = localStorage.getItem(P + k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
    set: function (k, v) { try { localStorage.setItem(P + k, JSON.stringify(v)); } catch (e) {} },
    del: function (k) { try { localStorage.removeItem(P + k); } catch (e) {} }
  };
  var S_FILE = "https://www.googleapis.com/auth/drive.file";
  var SH = "https://sheets.googleapis.com/v4/spreadsheets/";
  var DRV = "https://www.googleapis.com/drive/v3/files";
  var TAB = "FOCUS_DB";
  var enc = encodeURIComponent;
  var RE_FILE = /^[\w-]{25,60}$/;
  var STATES = ["Da iniziare", "Affrontato", "Parziale", "Da consolidare", "Verificato autonomamente"];
  var DECISIONS = ["APPROVATA", "RIFIUTATA", "RISPOSTA", "LETTA"];

  /* ---------- configurazione locale (mai in un URL) ---------- */
  var CFG = ls.get("cfg2", null) || { readOnly: true };
  if (CFG.readOnly == null) CFG.readOnly = true;
  ls.del("cfg"); /* eventuale configurazione della 1.0 con link #cfg: non più usata */
  function saveCfg() {
    ["cal","calOn","calChoices","calendarName"].forEach(function(k){delete CFG[k];});ls.set("cfg2", CFG); window.STUDIOOS_CFG = { sheet: CFG.sheet || "", arch: CFG.arch || "" };
  }
  function configured() { return !!(CFG.sheet && CFG.arch); }
  window.STUDIOOS_PWA = true;
  window.STUDIOOS_DATA_PREFIX = window.STUDIOOS_SYNC.prefix(CFG);
  try { window.STUDIOOS_SYNC.migrate(localStorage, window.STUDIOOS_DATA_PREFIX); } catch (e) {}
  saveCfg();

  /* ---------- ritorno da Google (OAuth 2.0 per app web lato client, con redirect) ---------- */
  var h = location.hash || "";
  if (/[#&]cfg=/.test(h)) { history.replaceState(null, "", location.pathname + location.search); h = ""; }
  if (/[#&]access_token=/.test(h) || /[#&]error=/.test(h)) {
    var q = new URLSearchParams(h.slice(1)), st = ls.get("oauthState", null);
    ls.del("oauthState");
    if (q.get("access_token") && st && q.get("state") === st.nonce && Date.now() - (st.at || 0) < 15 * 60000) {
      var granted = (q.get("scope") || "").split(/\s+/);
      ls.set("tok", { t: q.get("access_token"), exp: Date.now() + (Number(q.get("expires_in") || 3600) - 120) * 1000, scope: granted });
      ls.del("authErr");
      if (granted.indexOf(S_FILE) < 0) ls.set("authErr", "Non hai concesso l'accesso ai file scelti: Focus non può leggere il piano.");
    } else if (q.get("error")) {
      ls.set("authErr", q.get("error") === "access_denied" ? "Accesso annullato." : "Accesso non riuscito (" + q.get("error") + ").");
    } else {
      ls.set("authErr", (navigator.standalone ? "" : "L'accesso è tornato in una finestra diversa da quella che l'ha chiesto (su iPhone succede se l'app dalla schermata Home passa a Safari). ") + "Riprova; se si ripete, usa Focus da Safari.");
    }
    history.replaceState(null, "", location.pathname + location.search + ((st && st.hash) || ""));
  }

  function tokObj() { var t = ls.get("tok", null); return t && t.exp > Date.now() ? t : null; }
  function token() { var t = tokObj(); return t ? t.t : null; }
  function hasScope(s) { var t = tokObj(); return !!(t && t.scope && t.scope.indexOf(s) >= 0); }
  /* A view can check its own fresh read without receiving credentials. */
  function readLease(sheet,arch) { var t=token(); if(!t||!hasScope(S_FILE)||sheet!==CFG.sheet||arch!==CFG.arch)return null;return function(){return !!token()&&token()===t&&hasScope(S_FILE)&&CFG.sheet===sheet&&CFG.arch===arch;}; }
  /* Explicit read-only export of the selected plan, using the existing drive.file lease. */
  async function guardSnapshot(sheet,arch,lease) {
    var t=token(),ranges=["SISTEMA!A1:D70","PROGRAMMA!A6:L1000","FOCUS_MAPPA!A1:E101"];
    function current(){var c=ls.get("cfg2",null);return !!t&&token()===t&&hasScope(S_FILE)&&sheet===CFG.sheet&&arch===CFG.arch&&c&&c.sheet===sheet&&c.arch===arch&&typeof lease==="function"&&lease();}
    function check(){if(!current())throw new Error("Sessione Guard cambiata");}
    check();
    var opt={authToken:t,noRetry:true},fileUrl=DRV+"/"+enc(sheet)+"?fields=id,mimeType,modifiedTime,trashed";
    async function meta(){check();var r=await g(fileUrl,opt);check();if(r.id!==sheet||r.mimeType!=="application/vnd.google-apps.spreadsheet"||r.trashed!==false||typeof r.modifiedTime!=="string"||!Number.isFinite(Date.parse(r.modifiedTime)))throw new Error("Revisione non verificabile");return r.modifiedTime;}
    var before=await meta();check();
    var q=new URLSearchParams({valueRenderOption:"FORMATTED_VALUE",majorDimension:"ROWS"});ranges.forEach(function(r){q.append("ranges",r);});
    var body=await g(SH+enc(sheet)+"/values:batchGet?"+q.toString(),opt);check();
    if(body.spreadsheetId!==sheet||!Array.isArray(body.valueRanges)||body.valueRanges.length!==ranges.length)throw new Error("Rilettura Guard incompleta");
    var values=body.valueRanges.map(function(v,i){
      var shape=/^([A-Z_]+)!([A-Z]+)([1-9]\d*):([A-Z]+)([1-9]\d*)$/,r=v&&typeof v.range==="string"?shape.exec(v.range.replace(/^'([^']+)'!/,"$1!")):null,expected=shape.exec(ranges[i]);
      if(!r||!expected||r[1]!==expected[1]||r[2]!==expected[2]||r[3]!==expected[3]||r[4]!==expected[4]||Number(r[5])<Number(r[3])||Number(r[5])>Number(expected[5])||v.majorDimension!=="ROWS"||!Array.isArray(v.values)||v.values.length>Number(r[5])-Number(r[3])+1)throw new Error("Intervallo Guard non verificabile");
      return v.values;
    });
    var after=await meta();check();if(before!==after)throw new Error("Piano cambiato durante la lettura");
    return {modifiedTime:new Date(after).toISOString(),rules:values[0],rows:values[1],map:values[2]};
  }
  async function guardRevision(sheet,arch,lease) {
    var t=token();
    function current(){var c=ls.get("cfg2",null);return !!t&&token()===t&&hasScope(S_FILE)&&sheet===CFG.sheet&&arch===CFG.arch&&c&&c.sheet===sheet&&c.arch===arch&&typeof lease==="function"&&lease();}
    if(!current())throw new Error("Sessione Guard cambiata");
    var r=await g(DRV+"/"+enc(sheet)+"?fields=id,mimeType,modifiedTime,trashed",{authToken:t,noRetry:true});
    if(!current()||r.id!==sheet||r.mimeType!=="application/vnd.google-apps.spreadsheet"||r.trashed!==false||typeof r.modifiedTime!=="string"||!Number.isFinite(Date.parse(r.modifiedTime)))throw new Error("Revisione non verificabile");
    return new Date(r.modifiedTime).toISOString();
  }
  function signIn(opts) {
    opts = opts || {};
    if (!/\.apps\.googleusercontent\.com$/.test(CLIENT_ID)) { setErr("Client ID OAuth non configurato in questa build."); return; }
    var a = new Uint32Array(4); crypto.getRandomValues(a);
    var nonce = Array.prototype.join.call(a, "-");
    var keep = /^#(focus|giorno|piano|registro|settimana|impostazioni)$/.test(location.hash) ? location.hash : "";
    ls.set("oauthState", { nonce: nonce, hash: keep, at: Date.now(), back: opts.back || "" });
    var scopes = [S_FILE].join(" ");
    var redirect = location.origin + location.pathname.replace(/[^/]*$/, "");
    var u = "https://accounts.google.com/o/oauth2/v2/auth?" + new URLSearchParams({
      client_id: CLIENT_ID, redirect_uri: redirect, response_type: "token", scope: scopes,
      state: nonce, include_granted_scopes: "true", prompt: opts.consent ? "consent" : ""
    }).toString().replace(/&prompt=$/, "");
    location.assign(u);
  }
  function signOut() {
    var t = ls.get("tok", null); ls.del("tok");
    window.dispatchEvent(new CustomEvent("studioos:exam-source-invalidated"));
    if (t && t.t) fetch("https://oauth2.googleapis.com/revoke", { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" }, body: "token=" + enc(t.t) }).catch(function () {});
    renderPanel();
  }
  function setErr(m) { ls.set("authErr", m); renderPanel(); }

  /* ---------- chiamate a Google ---------- */
  function sleep(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }
  async function g(url, opt) {
    opt = opt || {};
    for (var attempt = 0; ; attempt++) {
      var t = token();
      if(opt.authToken&&t!==opt.authToken)throw new Error("Sessione Google cambiata");
      if (!t) { renderPanel(); throw new Error("Accesso a Google necessario"); }
      var headers = { "Authorization": "Bearer " + t };
      if (opt.body) headers["Content-Type"] = "application/json";
      var r;
      try { r = await fetch(url, { signal: typeof AbortSignal!=="undefined"&&AbortSignal.timeout?AbortSignal.timeout(20000):undefined, method: opt.method || "GET", headers: headers, body: opt.body, cache: "no-store", referrerPolicy: "no-referrer" }); }
      catch (e) { if (!opt.noRetry && attempt < 1) { await sleep(800); continue; } throw new Error("Rete non raggiungibile"); }
      if (r.status === 401) { ls.del("tok"); setErr("Accesso scaduto: tocca «Collega Google»."); throw new Error("Accesso a Google scaduto"); }
      if (!opt.noRetry && (r.status === 429 || r.status >= 500) && attempt < 2) { await sleep(700 * Math.pow(2, attempt)); continue; }
      if (!r.ok) {
        var m = ""; try { m = (await r.json()).error.message || ""; } catch (e) {}
        if (r.status === 403 || r.status === 404) ls.set("lastApiErr", r.status + " " + m.slice(0, 160));
        throw new Error("Google " + r.status + (m ? ": " + m : ""));
      }
      return r.status === 204 ? {} : r.json();
    }
  }
  function tzOff(ms, tz) {
    var o = {};
    new Intl.DateTimeFormat("en-US", { timeZone: tz, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit" })
      .formatToParts(new Date(ms)).forEach(function (x) { o[x.type] = x.value; });
    return Date.UTC(+o.year, +o.month - 1, +o.day, +o.hour % 24, +o.minute, +o.second) - ms;
  }
  function toRfc(s, tz) {
    if (!s || /([zZ]|[+-]\d\d:\d\d)$/.test(s)) return s;
    var guess = Date.parse(s.length === 10 ? s + "T00:00:00Z" : s + "Z");
    var off = tzOff(guess, tz || "Europe/Rome");
    var t = guess - off; off = tzOff(t, tz || "Europe/Rome");
    return new Date(guess - off).toISOString();
  }

  /* ---------- contratto delle scritture ---------- */
  function int(x) { return typeof x === "number" ? (Number.isInteger(x) ? x : NaN) : (/^\d+$/.test(String(x)) ? Number(x) : NaN); }
  var WRITE_RULES = [
    { file: "sheet", re: /^PROGRAMMA!J(\d+):K\1$/, ok: function (m, v) { var n = +m[1]; return n >= 6 && n <= 1000 && v.length === 1 && v[0].length === 2 && STATES.indexOf(v[0][0]) >= 0 && int(v[0][1]) >= 0 && int(v[0][1]) <= 900; } },
    { file: "arch", re: /^FOCUS_LOG!A(\d+):X\1$/, ok: function (m, v) { return +m[1] >= 3 && +m[1] <= 400 && v.length === 1 && v[0].length <= 24 && /^\d{4}-\d{2}-\d{2}$/.test(v[0][0]); } },
    { file: "arch", re: /^PIANO_PROPOSTE!A(\d+):I\1$/, ok: function (m, v) { return +m[1] >= 3 && +m[1] <= 400 && v.length === 1 && v[0].length === 9 && v[0][3] === "RICHIESTA" && v[0][8] === "IN_ATTESA"; } },
    { file: "arch", re: /^UNIBO_STATO!B1$/, ok: function (m, v) { return v.length === 1 && v[0].length === 1 && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?Z$/.test(String(v[0][0])); } },
    { file: "arch", re: /^PIANO_PROPOSTE!I(\d+):L\1$/, ok: function (m, v) { return +m[1] >= 3 && +m[1] <= 400 && v.length === 1 && v[0].length === 4 && DECISIONS.indexOf(v[0][0]) >= 0; } }
  ];
  function fileKey(id) { return id && id === CFG.sheet ? "sheet" : id && id === CFG.arch ? "arch" : ""; }
  function checkWrite(id, range, values) {
    var k = fileKey(id);
    if (!k) throw new Error("Foglio non autorizzato");
    for (var i = 0; i < WRITE_RULES.length; i++) {
      var r = WRITE_RULES[i]; if (r.file !== k) continue;
      var m = r.re.exec(range); if (m && Array.isArray(values) && r.ok(m, values)) return true;
    }
    throw new Error("Scrittura fuori dal contratto dati di Focus: " + range);
  }

  /* FOCUS_ESITI is an explicit append-only manual feedback ledger. Other writer rules unchanged. */
  var esitiChain=Promise.resolve();
  function esitiAccount(id,session,forWrite){
    var current=ls.get("cfg2",null),t=token();
    if(!id||id!==CFG.sheet||fileKey(id)!=="sheet"||!current||current.sheet!==CFG.sheet||current.arch!==CFG.arch||!t)throw new Error("Foglio o sessione esiti non autorizzato");
    if(!window.STUDIOOS_ESITI)throw new Error("Contratto esiti non disponibile");
    var now={sheet:current.sheet,arch:current.arch,readOnly:current.readOnly!==false,authToken:t};
    if(session&&(session.sheet!==now.sheet||session.arch!==now.arch||session.readOnly!==now.readOnly||session.authToken!==now.authToken))throw new Error("Sessione esiti cambiata");
    if(forWrite&&(now.readOnly||CFG.readOnly))throw new Error("Registrazione esiti in sola lettura");
    return now;
  }
  async function programmaApriLinks(id){
    var session=esitiAccount(id),url=SH+enc(id)+"?ranges="+enc("PROGRAMMA!I6:L1000")+"&includeGridData=true&fields="+enc("sheets(data(startRow,startColumn,rowData(values(hyperlink,formattedValue))) )".replace(/\s/g,""));
    var result=await g(url,{authToken:session.authToken});esitiAccount(id,session);
    var links=[],seen=new Set();for(var sheet of result.sheets||[])for(var grid of sheet.data||[]){
      if(grid.startRow!==5||grid.startColumn!==8||!Array.isArray(grid.rowData)||grid.rowData.length>995)throw new Error("Metadati APRI non verificabili");
      for(var i=0;i<grid.rowData.length;i++){
        var row=(grid.rowData[i]||{}).values||[],cell=row[0]||{},block=row[3]||{},idText=String(block.formattedValue||""),h=String(cell.hyperlink||""),n=grid.startRow+i+1;
        if(!/^(?:R20-\d{4}|R37-\d{8}-(?:BD|OOP|MN|MDP))$/.test(idText)||!/^https:\/\/[^\s"<>]{1,2048}$/i.test(h))continue;
        if(seen.has(n))throw new Error("Riga APRI duplicata");seen.add(n);links.push({row:n,id:idText,label:String(cell.formattedValue||""),url:h});
      }
    }return {links};
  }
  async function esitiTable(id,session){
    esitiAccount(id,session);var E=window.STUDIOOS_ESITI,url=SH+enc(id)+"/values/"+enc("FOCUS_ESITI!A1:M"+(E.cap+2))+"?valueRenderOption=UNFORMATTED_VALUE";
    var a=await g(url,{authToken:session.authToken});esitiAccount(id,session);return E.validateTable(a.values||[]);
  }
  async function esitiLiveSource(id,row,session){
    esitiAccount(id,session);
    var E=window.STUDIOOS_ESITI, P=window.STUDIOOS_PROGRESS;
    if(!P?.planKey)throw new Error("Contratto piano non disponibile");
    var [systems,program]=await Promise.all([
      g(SH+enc(id)+"/values/"+enc("SISTEMA!A1:D70")+"?valueRenderOption=UNFORMATTED_VALUE",{authToken:session.authToken}),
      g(SH+enc(id)+"/values/"+enc("PROGRAMMA!A6:L1000")+"?valueRenderOption=FORMATTED_VALUE",{authToken:session.authToken})
    ]);
    esitiAccount(id,session);var sys=(systems.values||[]),head=sys.findIndex(x=>x[0]==="CHIAVE"&&x[1]==="VALORE");
    if(head<0)throw new Error("Regole piano non verificabili");
    var revisions=sys.slice(head+1).filter(x=>x[0]==="versione_piano");if(revisions.length!==1||String(revisions[0][1]||"")!==row[2])throw new Error("Revisione del piano cambiata");
    var hit=(program.values||[]).filter(v=>v[11]===row[6]);if(hit.length!==1)throw new Error("Blocco non univoco");
    var v=hit[0],b={id:v[11],date:v[0],from:v[1],to:v[2],mat:v[3],arg:v[4]||"",cons:v[5]||"",min:+v[6],stato:v[9]||""};
    var origins=E.validOrigins(b);if(!origins||b.stato==="Rinviato"||b.date!==row[4]||b.mat!==row[7]||!origins.some(x=>x.id===row[5]))throw new Error("Origine non verificabile");
    var scheduled=Date.parse(toRfc(b.date+"T"+b.from+":00","Europe/Rome"));
    if(!Number.isFinite(scheduled)||Date.parse(row[1])<scheduled||scheduled>Date.now())throw new Error("Attività futura non registrabile");
    var allCount=0;for(var item of (program.values||[])){for(var marker of String(item[5]||"").matchAll(/(?:^|\n)\s*\d+\.\s+\d+\s+min netti\s+—\s+origine intervallo\s+(\d+),/g)){if(Number(marker[1])===row[5])allCount++}}
    if(allCount!==1)throw new Error("Origine non univoca nel piano");
    var key=await E.sha256(E.keyPayload(b,P.planKey(b)));esitiAccount(id,session);if(key!==row[3])throw new Error("Contenuto del blocco cambiato");
  }
  async function esitiBlockRead(id,probes){
    var session=esitiAccount(id),E=window.STUDIOOS_ESITI;if(!Array.isArray(probes)||!probes.length||probes.length>100)throw new Error("Richiesta esiti non valida");
    var rows=probes.map(E.validate),first=rows[0];if(rows.some(r=>r[2]!==first[2]||r[3]!==first[3]||r[4]!==first[4]||r[6]!==first[6]||r[7]!==first[7])||new Set(rows.map(r=>r[5])).size!==rows.length)throw new Error("Ambito esiti non valido");
    var t=await esitiTable(id,session);esitiAccount(id,session);return {events:rows.map(r=>{var l=E.latest(t,r);return {activity_id:r[5],status:l.status,row:l.row}})};
  }
  async function esitiOperation(id,row,lookupOnly){
    var session=esitiAccount(id),E=window.STUDIOOS_ESITI;row=E.validate(row);
    var table=await esitiTable(id,session),state=E.admission(table,row);
    if(state==="confirmed"||state==="confirmed_conflict")return {status:state==="confirmed"?"CONFIRMED":"CONFIRMED_CHAIN_CONFLICT",event_id:row[0],duplicate_exact:table.duplicateIds.has(row[0])};
    if(state==="conflict")return {status:"HOLD_CONFLICT",event_id:row[0]};
    if(lookupOnly)return {status:"ABSENT_NO_WRITE",event_id:row[0]};
    if(CFG.readOnly||session.readOnly)return {status:"LOCAL_ONLY",event_id:row[0]};
    await esitiLiveSource(id,row,session); // Fresh authoritative revision+specific activity, never infer from cached text.
    // Read again immediately before append; separate devices can still race, exposed by chain validation.
    table=await esitiTable(id,session);state=E.admission(table,row);
    if(state!=="append")return {status:state==="confirmed"?"CONFIRMED":state==="confirmed_conflict"?"CONFIRMED_CHAIN_CONFLICT":"HOLD_CONFLICT",event_id:row[0]};
    esitiAccount(id,session,true);
    try{
      await g(SH+enc(id)+"/values/"+enc("FOCUS_ESITI!A:M")+":append?valueInputOption=RAW&insertDataOption=INSERT_ROWS",
        {method:"POST",noRetry:true,authToken:session.authToken,body:JSON.stringify({majorDimension:"ROWS",values:[row]})});
    }catch(error){
      try{table=await esitiTable(id,session);state=E.admission(table,row);if(state==="confirmed"||state==="confirmed_conflict")return {status:state==="confirmed"?"CONFIRMED":"CONFIRMED_CHAIN_CONFLICT",event_id:row[0],duplicate_exact:table.duplicateIds.has(row[0])};if(state==="conflict")return {status:"HOLD_CONFLICT",event_id:row[0]}}catch(e){}
      return {status:"HOLD_UNCERTAIN_POST",event_id:row[0]};
    }
    try{table=await esitiTable(id,session);state=E.admission(table,row);if(state==="confirmed"||state==="confirmed_conflict")return {status:state==="confirmed"?"CONFIRMED":"CONFIRMED_CHAIN_CONFLICT",event_id:row[0],duplicate_exact:table.duplicateIds.has(row[0])};if(state==="conflict")return {status:"HOLD_CONFLICT",event_id:row[0]}}catch(e){}
    return {status:"HOLD_UNCERTAIN_POST",event_id:row[0]};
  }
/* Insert inside adapter.js closure alongside esitiOperation; no new OAuth scope. */
var sfideChain=Promise.resolve();
async function sfideOwner(id,session){ 
  esitiAccount(id,session);
  if(!hasScope(S_FILE))throw Error("scope");
  var r=await g(DRV+"/"+enc(id)+"?fields="+enc("id,mimeType,trashed,ownedByMe,shared,permissions(id,type,role,deleted)"),{authToken:session.authToken,noRetry:true});
  esitiAccount(id,session);
  var p=r.permissions;
  if(r.id!==id||r.mimeType!=="application/vnd.google-apps.spreadsheet"||r.trashed!==false||r.ownedByMe!==true||r.shared!==false||!Array.isArray(p)||p.length!==1||p[0].role!=="owner"||p[0].type!=="user"||p[0].deleted===true||typeof p[0].id!=="string"||!p[0].id)throw Error("owner");
  return p[0].id;
}
async function sfideReadBinding(id){
 var session=esitiAccount(id),owner=await sfideOwner(id,session);return {sheet:session.sheet,arch:session.arch,owner}
}
async function sfideRead(id,binding){
 var session=esitiAccount(id),E=SFIDE_ESITI,owner=await sfideOwner(id,session);
 if(binding?.sheet!==session.sheet||binding?.arch!==session.arch||binding?.owner!==owner)throw Error("binding");
 var url=SH+enc(id)+"/values/"+enc(E.TAB+"!A1:Q"+(E.cap+2))+"?valueRenderOption=UNFORMATTED_VALUE";
 var r=await g(url,{authToken:session.authToken,noRetry:true});
 esitiAccount(id,session);if(await sfideOwner(id,session)!==owner)throw Error("owner_changed");
 var t=E.table(r.values||[]);
 // Conflicting UUIDs are not usable. Repeated same-break context is reported,
 // and consumers must exclude it from independent samples, never delete it.
 return {rows:[...t.byId.values()].filter(r=>!t.conflicts.has(r[0])),conflict_ids:[...t.conflicts],duplicate_exact_ids:[...t.duplicates],repeated_break_ids:[...t.repeatedBreaks],repeated_optional_ids:[...t.repeatedOptional]};
}
async function sfideOperation(id,row,binding,lookupOnly){
 var session=esitiAccount(id),E=SFIDE_ESITI,P=SUITE_POLICY;
 row=E.validate(row);
 const stable=()=>{try{esitiAccount(id,session);return hasScope(S_FILE)}catch(e){return false}};
 const assert=()=>{if(!stable())throw Error("session")};
 const opt={authToken:session.authToken,noRetry:true};
 const get=async(range,formatted=false)=>{assert();let r=await g(SH+enc(id)+"/values/"+enc(range)+"?valueRenderOption="+(formatted?"FORMATTED_VALUE":"UNFORMATTED_VALUE"),opt);assert();return r.values||[]};
 const hash=async(raw)=>Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(raw))),n=>n.toString(16).padStart(2,"0")).join("");
 const verifyOwner=async()=>{const owner=await sfideOwner(id,session);if(binding?.sheet!==session.sheet||binding?.arch!==session.arch||binding?.owner!==owner)throw Error("binding")};
 const writeAllowed=()=>stable()&&!CFG.readOnly&&!session.readOnly;
 return E.operate(row,{
  stable,writeAllowed,
  read:async()=>{await verifyOwner();return get(E.TAB+"!A1:Q"+(E.cap+2))},
  verifySource:async(r)=>{
   await verifyOwner();
   const [sys,program,mapRaw,bankRaw]=await Promise.all([get("SISTEMA!A1:D70"),get("PROGRAMMA!A6:L1000",true),get("FOCUS_MAPPA!A1:E101"),r[10]==="quick_free"?Promise.resolve(null):get("FOCUS_BANCA!A1:E101")]);assert();
   const rev=sys.filter(x=>x[0]==="versione_piano");if(rev.length!==1||rev[0][1]!==r[2])throw Error("revision");
   const map=await P.syncPayload(mapRaw,hash);assert();if(map.map.revision!==r[2])throw Error("map_revision");
   const matches=map.map.blocks.filter(b=>b.id===r[5]);if(matches.length!==1)throw Error("block");const m=matches[0];
   if(m.protected||m.date!==r[6]||m.subject!==r[7]||m.source_key_sha256!==r[4])throw Error("source");
   const rows=program.filter(v=>v[11]===r[5]);if(rows.length!==1)throw Error("source_row");const v=rows[0],b={id:v[11],date:v[0],from:v[1],to:v[2],mat:v[3],arg:v[4]||"",cons:v[5]||"",min:+v[6],mats:v[7]||"",stato:v[9]||""};
   if(b.stato==="Rinviato"||!P.syncMatches([b],{...map.map,blocks:[m]},()=>r[4])||await hash(window.STUDIOOS_PROGRESS.planKey(b))!==r[4])throw Error("source_changed");
   const at=(d,h)=>Date.parse(toRfc(d+"T"+h+":00","Europe/Rome")),start=at(m.date,m.from),end=at(m.date,m.to),t=Date.parse(r[1]);if(!Number.isFinite(t)||t>Date.now()+30000||t<start)throw Error("time");
   if(r[10]==="optional"){if(t>=end-300000)throw Error("time_optional")}
   else{const [,,a,z,mode]=r[14].split("|"),x=+a,y=+z;if(mode==="between"){
    const next=map.map.blocks.filter(n=>n.date===m.date&&n.from>=m.to&&n.id!==m.id).sort((a,b)=>a.from.localeCompare(b.from))[0];
    if(x!==end||!next||next.protected||at(next.date,next.from)!==y)throw Error("break_between");
   }else{const steps=window.STUDIOOS_PROGRESS.steps(b.cons,b.min);if(!Array.isArray(steps)||!steps.some(s=>s.pause&&at(m.date,s.a)===x&&at(m.date,s.b)===y)||x<start||y>end)throw Error("break_inside")}}
   if(bankRaw){const payload=await P.bankSyncPayload(bankRaw,hash,map.map,map.hash);assert();const q=payload.bank.find(q=>q.id===r[8]);if(payload.hash!==r[3]||!q||q.family!==r[9]||q.subject!==r[7]||(r[10]==="quick")!==!!q.quick_seconds||r[10]==="quick"&&r[13]!==""&&r[13]>q.quick_seconds||(q.answer.kind==="self_assess"?!["self_assessed","self_review"].includes(r[11]):!["correct","wrong"].includes(r[11])))throw Error("question")}
   // Recheck immutable material manifests; any reflow during await holds the item.
   const [sys2,program2,map2,bank2]=await Promise.all([get("SISTEMA!A1:D70"),get("PROGRAMMA!A6:L1000",true),get("FOCUS_MAPPA!A1:E101"),bankRaw?get("FOCUS_BANCA!A1:E101"):Promise.resolve(null)]);
   if(JSON.stringify([sys,program,mapRaw,bankRaw])!==JSON.stringify([sys2,program2,map2,bank2]))throw Error("changed");
  },
  append:async(r)=>{await verifyOwner();esitiAccount(id,session,true);await g(SH+enc(id)+"/values/"+enc(E.TAB+"!A:Q")+":append?valueInputOption=RAW&insertDataOption=INSERT_ROWS",{...opt,method:"POST",body:JSON.stringify({majorDimension:"ROWS",values:[r]})});assert()}
 },lookupOnly);
}

  var mcp = {
    callTool: async function (server, tool, input) {
      input = input || {};

 if(server==="Google Sheets" && tool==="sfide_binding")return sfideReadBinding(input.spreadsheetId);
 if(server==="Google Sheets" && tool==="sfide_read")return sfideRead(input.spreadsheetId,input.binding);
 if(server==="Google Sheets" && (tool==="append_sfide_esito"||tool==="lookup_sfide_esito")){
 var task=sfideChain.then(()=>sfideOperation(input.spreadsheetId,input.row,input.binding,tool==="lookup_sfide_esito")).catch(()=>({status:"HOLD_PREWRITE",event_id:input.row?.[0]||null}));sfideChain=task.catch(()=>{});return task;
 }

      if (server === "Google Sheets" && tool === "get_programma_apri_links")return programmaApriLinks(input.spreadsheetId);
      if (server === "Google Sheets" && tool === "read_focus_esiti_block")return esitiBlockRead(input.spreadsheetId,input.probes);
      if (server === "Google Sheets" && (tool === "append_focus_esito" || tool === "lookup_focus_esito")) {
        var task=esitiChain.then(()=>esitiOperation(input.spreadsheetId,input.row,tool==="lookup_focus_esito")).catch(()=>({status:"HOLD_PREWRITE",event_id:input.row?.[0]||null}));esitiChain=task.catch(()=>{});return task;
      }
      if (server === "Google Sheets" && tool === "get_values") {
        if (!fileKey(input.spreadsheetId)) throw new Error("Foglio non autorizzato");
        var r = await g(SH + enc(input.spreadsheetId) + "/values/" + enc(input.range) + "?valueRenderOption=FORMATTED_VALUE");
        return { range: r.range, values: r.values || [] };
      }
      if (server === "Google Sheets" && tool === "update_values") {
        if (CFG.readOnly) throw new Error("Sola lettura: registrazione nei fogli spenta");
        checkWrite(input.spreadsheetId, input.range, input.values);
        return g(SH + enc(input.spreadsheetId) + "/values/" + enc(input.range) + "?valueInputOption=RAW",
          { method: "PUT", body: JSON.stringify({ range: input.range, majorDimension: "ROWS", values: input.values }) });
      }
      throw new Error("Funzione non disponibile nella versione autonoma: " + server + " · " + tool);
    }
  };

  /* ---------- archivio: journal di snapshot, compatibile con FOCUS_DB precedente ---------- */
  var SYNC = window.STUDIOOS_SYNC;
  var rows = null, rowsAt = 0, loading = null, tabOK = false, writerReady = false, chain = Promise.resolve();
  var nextRow = 2, seenOps = new Set(), lastCloudRead = 0, lastCloudWrite = 0;
  var CH = 45000;
  var RE_PATH = /^(runs|errors|state)\/[\w.:-]{1,120}$/;
  async function ensureTab() {
    if ((tabOK === true && (CFG.readOnly || writerReady)) || (tabOK === "none" && CFG.readOnly)) return;
    var s = await g(SH + enc(CFG.arch) + "?fields=sheets.properties.title");
    var has = (s.sheets || []).some(function (x) { return x.properties && x.properties.title === TAB; });
    if (!has && CFG.readOnly) { tabOK = "none"; return; }
    if (!has) {
      try {
        await g(SH + enc(CFG.arch) + ":batchUpdate", { method: "POST", body: JSON.stringify({ requests: [{ addSheet: { properties: { title: TAB, hidden: true, gridProperties: { rowCount: 500, columnCount: 6 } } } }] }) });
        await g(SH + enc(CFG.arch) + "/values/" + enc(TAB + "!A1:F1") + "?valueInputOption=RAW", { method: "PUT", body: JSON.stringify({ values: [["percorso", "aggiornato_ms", "json_1", "json_2", "json_3", "dispositivo"]] }) });
      } catch (error) {
        /* A second device can create the tab while this request is in flight. */
        var verify = await g(SH + enc(CFG.arch) + "?fields=sheets.properties.title");
        if (!(verify.sheets || []).some(function (x) { return x.properties.title === TAB; })) throw error;
      }
    }
    if (!CFG.readOnly) {
      var header = await g(SH + enc(CFG.arch) + "/values/" + enc(TAB + "!A1:F1"));
      var first = (header.values || [])[0] || [];
      if (!first.length) await g(SH + enc(CFG.arch) + "/values/" + enc(TAB + "!A1:F1") + "?valueInputOption=RAW", {method:"PUT",body:JSON.stringify({values:[["percorso","aggiornato_ms","json_1","json_2","json_3","dispositivo"]]})});
      else if (first[0] !== "percorso") throw new Error("La prima riga dell'archivio non è riconosciuta: nessun dato è stato sostituito");
      writerReady = true;
    }
    tabOK = true;
  }
  function parseRow(v) {
    try {
      var record = JSON.parse((v[2] || "") + (v[3] || "") + (v[4] || ""));
      return record && record.sfocus === 2 && record.data ? { obj: record.data, op: record.op } : { obj: record, op: "legacy-" + SYNC.fingerprint(v) };
    } catch (e) { return null; }
  }
  function archiveRuns() {
    var result = {};
    Object.keys(rows || {}).forEach(function (path) { if (path.indexOf("runs/") === 0) result[path.slice(5)] = rows[path].obj; });
    return result;
  }
  async function loadAll(maxAge) {
    if (rows && Date.now() - rowsAt < (maxAge == null ? 4000 : maxAge)) return rows;
    if (loading) return loading;
    loading = (async function () {
      await ensureTab();
      if (!rows) rows = {};
      if (tabOK === "none") { rowsAt = Date.now(); return rows; }
      /* Append-only records allow incremental reads without overwriting another device. */
      var start = nextRow;
      var r = await g(SH + enc(CFG.arch) + "/values/" + enc(TAB + "!A" + start + ":F") + "?valueRenderOption=UNFORMATTED_VALUE");
      var values = r.values || [];
      var changed = [];
      values.forEach(function (v, i) {
        var path = v[0], parsed = parseRow(v);
        if (!RE_PATH.test(path || "") || !parsed || !parsed.obj) return;
        seenOps.add(parsed.op);
        if (!rows[path] || SYNC.compare(path, parsed.obj, rows[path].obj) >= 0) {
          rows[path] = { row: start + i, upd: Number(v[1]) || 0, obj: parsed.obj, op: parsed.op };changed.push(path);
        }
      });
      nextRow = start + values.length;
      rowsAt = lastCloudRead = Date.now();
      if(changed.length)window.dispatchEvent(new CustomEvent("studioos:archive-update",{detail:{paths:changed}}));
      return rows;
    })();
    try { return await loading; } finally { loading = null; }
  }
  function devName() { try { return String(JSON.parse(localStorage.getItem("sfocus.device")) || "").slice(0, 40); } catch (e) { return ""; } }
  async function setDoc(path, obj) {
    if (CFG.readOnly) throw new Error("Sola lettura: la sessione resta salvata su questo dispositivo");
    if (!RE_PATH.test(path)) throw new Error("Percorso d'archivio non valido");
    var m = await loadAll(0), current = m[path], op = obj.__opId || SYNC.fingerprint(path + "\n" + JSON.stringify(obj));
    if (path === "state/live" && obj.run) {
      var normalized = SYNC.normalizeLive(obj, archiveRuns());
      if (!normalized.run) return { accepted: false, current: normalized, verified: true };
    }
    if (current && SYNC.compare(path, current.obj, obj) > 0) return { accepted: false, current: SYNC.copy(current.obj), verified: true };
    if (seenOps.has(op)) return { accepted: true, current: current && SYNC.copy(current.obj), verified: true };
    var js = JSON.stringify({ sfocus: 2, op: op, data: obj });
    if (js.length > 3 * CH) throw new Error("Sessione troppo grande per l'archivio: esporta un backup");
    var u = SYNC.stamp(obj) || Date.now();
    var vals = [[path, u, js.slice(0, CH), js.slice(CH, 2 * CH), js.slice(2 * CH), devName()]];
    var r = await g(SH + enc(CFG.arch) + "/values/" + enc(TAB + "!A:F") + ":append?valueInputOption=RAW&insertDataOption=INSERT_ROWS", { method: "POST", body: JSON.stringify({ values: vals }) });
    var match = /!A(\d+)/.exec((r.updates && r.updates.updatedRange) || "");
    if (!match) throw new Error("Google non ha confermato la riga salvata: riprovo dalla coda locale");
    var writtenRow = +match[1];
    var readback = await g(SH + enc(CFG.arch) + "/values/" + enc(TAB + "!A" + writtenRow + ":F" + writtenRow) + "?valueRenderOption=UNFORMATTED_VALUE");
    var value = (readback.values || [])[0] || [], verified = parseRow(value);
    if (value[0] !== path || !verified || verified.op !== op || JSON.stringify(verified.obj) !== JSON.stringify(obj)) throw new Error("Rilettura del salvataggio non riuscita: la sessione resta in coda");
    seenOps.add(op); lastCloudWrite = Date.now(); ls.set("cloudWriteAt", lastCloudWrite);
    if (!current || SYNC.compare(path, obj, current.obj) >= 0) rows[path] = { row: writtenRow, upd: u, obj: SYNC.copy(obj), op: op };
    /* Do not advance nextRow here: a concurrent append before ours must still be read. */
    return { accepted: true, current: SYNC.copy(obj), verified: true };
  }
  function snap(o, cache) { return { exists: !!o, data: function () { return o; }, metadata: { fromCache: !!cache } }; }
  function watch(path, cb, err) {
    var stop = false, last = "", timer = null, busy = false;
    async function tick() {
      if (stop || busy) return;
      busy = true; clearTimeout(timer);
      try {
        var m = await loadAll(0), value = m[path] ? m[path].obj : null;
        if (path === "state/live") value = SYNC.normalizeLive(value, archiveRuns());
        var signature = SYNC.fingerprint(value);
        if (last !== signature) { last = signature; cb(snap(value, false)); }
      } catch (e) { if (err) err(e); }
      finally { busy = false; if (!stop) timer = setTimeout(tick, document.hidden ? 45000 : 8000); }
    }
    function wake() { if (!document.hidden) tick(); }
    document.addEventListener("visibilitychange", wake); window.addEventListener("online", wake); window.addEventListener("pageshow", wake);
    tick();
    return function () { stop = true; clearTimeout(timer); document.removeEventListener("visibilitychange", wake); window.removeEventListener("online", wake); window.removeEventListener("pageshow", wake); };
  }
  var db = {
    collection: function (col) {
      return { get: async function () {
        var m = await loadAll();
        return Object.keys(m).filter(function (path) { return path.indexOf(col + "/") === 0; })
          .map(function (path) { return { id: path.slice(col.length + 1), data: function () { return SYNC.copy(m[path].obj); } }; });
      } };
    },
    doc: function (path) {
      return {
        get: async function () { var m = await loadAll(0), value = m[path] && m[path].obj; if (path === "state/live") value = SYNC.normalizeLive(value, archiveRuns()); return snap(SYNC.copy(value), false); },
        set: function (obj) { var payload = SYNC.copy(obj); var p = chain.then(function () { return setDoc(path, payload); }); chain = p.catch(function () {}); return p; },
        onSnapshot: function (cb, err) { return watch(path, cb, err); }
      };
    }
  };

  /* ---------- download ---------- */
  var downloads = {
    save: async function (o) {
      var name = String(o.filename || "STUDIOOS.txt").replace(/[^\w.\- ]/g, "_");
      var blob = o.data instanceof Blob ? o.data : new Blob([o.data == null ? "" : o.data], { type: /\.json$/i.test(name) ? "application/json" : "text/plain" });
      if (navigator.canShare && /iPhone|iPad|iPod/.test(navigator.userAgent)) {
        try { var f = new File([blob], name, { type: blob.type }); if (navigator.canShare({ files: [f] })) { await navigator.share({ files: [f], title: name }); return { ok: true }; } } catch (e) { if (e && e.name === "AbortError") throw e; }
      }
      var u = URL.createObjectURL(blob), a = document.createElement("a");
      a.href = u; a.download = name; document.body.appendChild(a); a.click(); a.remove();
      setTimeout(function () { URL.revokeObjectURL(u); }, 8000);
      return { ok: true };
    }
  };

  window.claude = {
    use: async function (k) {
      if (k === "downloads") return downloads;
      if (!configured()) return null;
      if (k === "mcp") return mcp;
      if (k === "db") return db;
      return null;
    }
  };

  /* ---------- ricerca automatica dei fogli già autorizzati ---------- */
  async function classify(id) {
    var s = await g(SH + enc(id) + "?fields=properties.title,sheets.properties.title");
    var t = (s.sheets || []).map(function (x) { return x.properties.title; });
    var name = (s.properties && s.properties.title) || "";
    if (t.indexOf("FOCUS_LOG") >= 0 || t.indexOf("PIANO_PROPOSTE") >= 0) return { kind: "arch", name: name };
    if (t.indexOf("PROGRAMMA") >= 0 && t.indexOf("SISTEMA") >= 0) return { kind: "sheet", name: name };
    return { kind: "", name: name };
  }
  async function discover() {
    var r = await g(DRV + "?" + new URLSearchParams({ q: "mimeType='application/vnd.google-apps.spreadsheet' and trashed=false", fields: "files(id,name,modifiedTime)", pageSize: "50", orderBy: "modifiedTime desc" }).toString());
    var found = { sheet: [], arch: [] };
    for (var i = 0; i < (r.files || []).length; i++) {
      var f = r.files[i]; if (!RE_FILE.test(f.id)) continue;
      try { var c = await classify(f.id); if (c.kind) found[c.kind].push({ id: f.id, name: c.name || f.name }); } catch (e) {}
    }
    return found;
  }
  async function autoConfigure() {
    var f = await discover();
    var msg = "";
    if (f.sheet.length === 1) CFG.sheet = f.sheet[0].id;
    if (f.arch.length === 1) CFG.arch = f.arch[0].id;
    if (f.sheet.length > 1 || f.arch.length > 1) { CFG.choices = f; msg = "Ho trovato più fogli compatibili: scegli quali usare."; }
    if (!f.sheet.length || !f.arch.length) msg = "Nessun foglio STUDIOOS autorizzato per questa app: tocca «Scegli i fogli» (solo la prima volta).";
    CFG.names = { sheet: (f.sheet.find(function (x) { return x.id === CFG.sheet; }) || {}).name || "", arch: (f.arch.find(function (x) { return x.id === CFG.arch; }) || {}).name || "" };
    saveCfg();
    return msg;
  }
  async function sharePreferences() {
    if(window.STUDIOOS_PICKER_CONFIG&&window.STUDIOOS_PICKER_CONFIG.valid(CFG)&&token()&&CFG.arch) {
      try {await window.STUDIOOS_PICKER_CONFIG.save(tokObj(),CFG);return true;} catch(e){return false;}
    }
    return false;
  }
  async function diagnose() {
    var out = [];
    var t = tokObj();
    out.push(t ? "Google collegato · accesso valido ancora per circa " + Math.max(0, Math.round((t.exp - Date.now()) / 60000)) + " min" : "Google non collegato");
    if (t) out.push("Autorizzazioni: " + (t.scope || []).map(function (s) { return s === S_FILE ? "solo i file scelti (drive.file)" : s.replace("https://www.googleapis.com/auth/", ""); }).join(", "));
    if (CFG.sheet) {
      try { var a = await g(SH + enc(CFG.sheet) + "/values/" + enc("PROGRAMMA!L6:L1000")); var ids = (a.values || []).filter(function (x) { return /^(?:R20-\d{4}|R37-\d{8}-(?:BD|OOP|MN|MDP))$/.test(x[0] || ""); }).length; out.push("Piano «" + (CFG.names && CFG.names.sheet || "D-035") + "»: " + ids + " blocchi letti ✓"); }
      catch (e) { out.push("Piano: ✗ " + e.message); }
    } else out.push("Piano: non collegato");
    if (CFG.arch) {
      try { var s = await g(SH + enc(CFG.arch) + "?fields=sheets.properties.title"); var tt = (s.sheets || []).map(function (x) { return x.properties.title; }); out.push("Archivio: " + ["FOCUS_LOG", "PIANO_PROPOSTE", TAB].map(function (n) { return n + (tt.indexOf(n) >= 0 ? " ✓" : " —"); }).join(" · ")); }
      catch (e) { out.push("Archivio: ✗ " + e.message); }
    } else out.push("Archivio: non collegato");
    out.push(CFG.readOnly ? "Registrazione nei fogli: spenta (sola lettura)" : "Registrazione nei fogli: attiva (solo campi previsti)");
    out.push(lastCloudWrite?"Ultimo salvataggio verificato: "+new Date(lastCloudWrite).toLocaleTimeString("it-IT"):"Nessuna nuova scrittura verificata in questa apertura");
    var le = ls.get("lastApiErr", ""); if (le) out.push("Ultimo errore Google: " + le);
    out.push("Versione " + VERSION + (navigator.serviceWorker && navigator.serviceWorker.controller ? " · funziona anche offline" : ""));
    return out;
  }

  /* ---------- pannello: collegamento guidato e configurazione avanzata ---------- */
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function el(id) { return document.getElementById(id); }
  function platformHelp() {
    var ua = navigator.userAgent, ios = /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
    var standalone = navigator.standalone || (window.matchMedia && matchMedia("(display-mode: standalone)").matches);
    if (standalone) return "Focus è installato su questo dispositivo.";
    if (ios) return "Per installarlo: in Safari tocca Condividi → «Aggiungi alla schermata Home», poi aprilo dall'icona.";
    if (/Windows/.test(ua)) return "Per installarlo: in Edge menu ⋯ → App → «Installa questo sito come app»; in Chrome usa l'icona di installazione nella barra degli indirizzi.";
    return "Puoi installarlo dal menu del browser («Installa app» o «Aggiungi alla schermata Home»).";
  }
  function renderPanel() {
    var top = el("pwaTop"), card = el("pwaCard");
    if (!top || !card) return;
    var ok = !!token(), err = ls.get("authErr", "");
    var step = !ok ? 1 : !configured() ? 2 : 3;
    if (step === 3 && CFG.readOnly && !err) {
      top.hidden = false;
      top.innerHTML = '<span class="pwa-ro"><span title="Focus mostra il piano ma non salva sessioni e registro nei tuoi fogli. Il salvataggio si attiva in Opzioni › Collegamenti e sistema."><b>Sola lettura</b> · sessioni salvate solo qui</span> <button class="btn" data-pwa="settings">Attiva</button></span>';
    } else if (step < 3 || err) {
      top.hidden = false;
      var txt = step === 1 ? "Passo 1 di 2 · Collega il tuo account Google: Focus vedrà solo i fogli STUDIOOS che autorizzi."
        : "Passo 2 di 2 · Collega i fogli STUDIOOS (piano D-035 e archivio tecnico).";
      top.innerHTML = (err ? '<span><b>' + esc(err) + '</b></span> ' : "") + '<span>' + txt + '</span> ' +
        (step === 1 ? '<button class="btn primary" data-pwa="in">Collega Google</button>' :
          step === 2 ? '<button class="btn primary" data-pwa="find">Cerca i fogli</button><a class="btn" href="setup.html">Scegli i fogli</a>' :
          '<button class="btn" data-pwa="dismiss">Ok</button>');
    } else { top.hidden = true; top.innerHTML = ""; }
    if (card.contains(document.activeElement) && /INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName)) return;
    var wasOpen=!!(card.querySelector("details")&&card.querySelector("details").open);
    var previousDiag=el("pwaDiag"),diagText=previousDiag&&!previousDiag.hidden?previousDiag.textContent:"";
    var ch = CFG.choices, choice = "";
    if (ch && (ch.sheet.length > 1 || ch.arch.length > 1)) {
      choice = '<label for="pwaSelSheet">Piano</label><select id="pwaSelSheet">' + ch.sheet.map(function (x) { return '<option value="' + esc(x.id) + '"' + (x.id === CFG.sheet ? " selected" : "") + ">" + esc(x.name) + "</option>"; }).join("") + "</select>" +
        '<label for="pwaSelArch">Archivio</label><select id="pwaSelArch">' + ch.arch.map(function (x) { return '<option value="' + esc(x.id) + '"' + (x.id === CFG.arch ? " selected" : "") + ">" + esc(x.name) + "</option>"; }).join("") + "</select>" +
        '<div class="row"><button class="btn primary" data-pwa="choose">Usa questi fogli</button></div>';
    }
    card.innerHTML = '<h2>Account Google e collegamenti</h2>' +
      '<p class="small">' + (ok ? "Collegato." : "Non collegato.") + " " + (configured() ? "Fogli: «" + esc(CFG.names && CFG.names.sheet || "piano") + "» e «" + esc(CFG.names && CFG.names.arch || "archivio") + "»." : "Fogli STUDIOOS non ancora collegati.") + "</p>" + choice +
      '<div class="row" style="margin-top:6px">' + (ok ? '<button class="btn" data-pwa="diag">Verifica connessione</button><button class="btn" data-pwa="out">Disconnetti</button>' : '<button class="btn primary" data-pwa="in">Collega Google</button>') +
      (ok ? '<button class="btn" data-pwa="find">Cerca i fogli</button><a class="btn" href="setup.html">Scegli i fogli</a>' : "") + "</div>" +
      '<pre class="cons small" id="pwaDiag" hidden></pre>' +
      '<div class="pwa-save"><span class="pwa-save-label">Le tue sessioni</span><p id="pwaSaveState" role="status" aria-live="polite">Controllo dei salvataggi…</p><button class="btn" data-pwa="sync-now">Sincronizza ora</button><p class="small mute">Puoi passare a un altro dispositivo dopo «Salvato su Google». Il piano si aggiorna automaticamente ogni 30 secondi e alla riapertura. Recupero anche la sessione; senza rete conservo le modifiche qui e le invio quando torni online.</p></div>' +
      (configured() ? '<p class="small"><b>Registrazione nei fogli:</b> ' + (CFG.readOnly ? 'spenta su questo dispositivo. <button class="btn" data-pwa="wr-on">Attiva</button><span id="pwaWr" hidden> Le sessioni si salvano nel tuo archivio Google e l\'attivazione segue lo stesso archivio sugli altri dispositivi. Il registro PROGRAMMA richiede sempre la tua conferma. Usa la PWA come timer operativo. <button class="btn primary" data-pwa="wr-on-ok">Conferma attivazione</button></span>' : 'attiva. <button class="btn" data-pwa="wr-off">Solo salvataggio locale qui</button>') + '</p>' : '') +
      '<p class="small mute">' + esc(platformHelp()) + '</p>' +
      '<details><summary class="small">Configurazione avanzata</summary>' +
      '<p class="small mute">La configurazione del selettore si recupera con lo stesso account Google. Questi campi servono per il primo collegamento: il salvataggio la rende disponibile anche agli altri dispositivi tramite i metadati privati dell\'archivio autorizzato.</p>' +
      '<label for="pwaKey">Chiave API del selettore</label><input id="pwaKey" autocomplete="off" spellcheck="false" value="' + esc(CFG.pickerKey || "") + '">' +
      '<label for="pwaProj">Numero del progetto</label><input id="pwaProj" inputmode="numeric" autocomplete="off" value="' + esc(CFG.project || "") + '">' +
      '<div class="row"><button class="btn" data-pwa="saveadv">Salva</button><button class="btn" data-pwa="reset">Scollega i fogli da questo dispositivo</button></div></details>' +
      '<p class="small mute">' + esc(VERSION) + ' · archivio sessioni nella scheda nascosta ' + TAB + ' del foglio archivio.</p>';
    if(wasOpen&&card.querySelector("details"))card.querySelector("details").open=true;
    if(diagText){el("pwaDiag").hidden=false;el("pwaDiag").textContent=diagText;}
    updateSavePanel();
  }
  var appSaveStatus=null;
  function updateSavePanel(){var target=el("pwaSaveState");if(target){target.textContent=appSaveStatus?appSaveStatus.text:CFG.readOnly?"Salvataggio locale · attiva Google per sincronizzare":"Archivio Google collegato";target.dataset.state=appSaveStatus&&appSaveStatus.pending?"pending":CFG.readOnly?"local":"saved";}}
  function toast(t) { var box = el("toasts"); if (!box) return; var d = document.createElement("div"); d.className = "toast"; d.textContent = t; box.appendChild(d); setTimeout(function () { d.remove(); }, 5000); }
  async function runFind() {
    try { toast("Cerco i fogli autorizzati…"); var m = await autoConfigure(); ls.del("authErr"); if (m) setErr(m); else { toast("Fogli collegati: ricarico"); setTimeout(function () { location.reload(); }, 600); } }
    catch (e) { setErr("Ricerca non riuscita: " + e.message); }
    renderPanel();
  }
  function mount() {
    var main = document.querySelector("main");
    if (main && !el("pwaTop")) { var top = document.createElement("div"); top.id = "pwaTop"; top.className = "pwatop"; top.hidden = true; main.parentNode.insertBefore(top, main); }
    var set = el("v-impostazioni");
    if (set && !el("pwaCard")) { var c = document.createElement("article"); c.className = "card"; c.id = "pwaCard"; set.insertBefore(c, set.firstChild); }
    var css = document.createElement("style");
    css.textContent = ".pwatop{position:sticky;top:0;z-index:50;display:flex;flex-wrap:wrap;gap:8px;align-items:center;justify-content:space-between;margin:calc(env(safe-area-inset-top) + 6px) 12px 6px;padding:10px 12px;border-radius:14px;background:var(--surface);border:1px solid var(--line);box-shadow:0 6px 24px rgba(0,0,0,.18);font-size:.9rem}.pwatop[hidden]{display:none}";
    document.head.appendChild(css);
    renderPanel();
    document.addEventListener("click", async function (e) {
      var b = e.target.closest && e.target.closest("[data-pwa]"); if (!b) return;
      var a = b.getAttribute("data-pwa");
      if (a === "in") { e.preventDefault(); signIn(); }
      else if (a === "out") { signOut(); }
      else if (a === "find") { runFind(); }
      else if (a === "dismiss") { ls.del("authErr"); renderPanel(); }
      else if (a === "settings") { location.hash = "impostazioni"; }
      else if (a === "wr-on") { var w = el("pwaWr"); if (w) w.hidden = false; }
      else if (a === "wr-on-ok") { CFG.readOnly = false;CFG.writesOverride=false;saveCfg();await sharePreferences();toast("Salvataggio e sincronizzazione attivi");window.dispatchEvent(new CustomEvent("studioos:sync-now"));renderPanel(); }
      else if (a === "wr-off") { CFG.readOnly = true;CFG.writesOverride=true;saveCfg();toast("Su questo dispositivo salvo solo in locale");window.dispatchEvent(new CustomEvent("studioos:sync-now"));renderPanel(); }
      else if (a === "sync-now") { window.dispatchEvent(new CustomEvent("studioos:sync-now"));toast("Controllo i salvataggi e gli altri dispositivi…"); }
      else if (a === "diag") { var d = el("pwaDiag"); d.hidden = false; d.textContent = "Verifico…"; try { d.textContent = (await diagnose()).join("\n"); } catch (x) { d.textContent = "Verifica non riuscita: " + x.message; } }
      else if (a === "choose") { CFG.sheet = el("pwaSelSheet").value; CFG.arch = el("pwaSelArch").value; CFG.names = { sheet: el("pwaSelSheet").selectedOptions[0].text, arch: el("pwaSelArch").selectedOptions[0].text }; delete CFG.choices;ls.del("authErr");saveCfg(); location.reload(); }
      else if (a === "saveadv") {
        var k = el("pwaKey").value.trim(), p = el("pwaProj").value.trim(); CFG.pickerKey = /^[\w-]{20,60}$/.test(k) ? k : ""; CFG.project = /^\d{6,15}$/.test(p) ? p : ""; saveCfg();
        if (window.STUDIOOS_PICKER_CONFIG && window.STUDIOOS_PICKER_CONFIG.valid(CFG) && token() && CFG.arch) {
          try { await window.STUDIOOS_PICKER_CONFIG.save(tokObj(), CFG); toast("Configurazione salvata e verificata anche per gli altri dispositivi"); }
          catch (x) { toast("Salvata su questo dispositivo. Condivisione non riuscita: " + x.message); }
        } else toast(CFG.pickerKey && CFG.project ? "Salvato su questo dispositivo: collega Google e l'archivio per condividerla" : "Valori non validi o vuoti");
        renderPanel();
      }
      else if (a === "reset") { delete CFG.sheet; delete CFG.arch; delete CFG.names; delete CFG.choices; CFG.readOnly = true; saveCfg(); location.reload(); }
    });
    window.addEventListener("studioos:sync-status",function(e){appSaveStatus=e.detail;updateSavePanel();});
    setInterval(function(){if(!el("pwaCard")||!el("pwaCard").contains(document.activeElement))updateSavePanel();},60000);
    /* La configurazione del Picker segue l'account, anche se i fogli sono già collegati. */
    if (token() && window.STUDIOOS_PICKER_CONFIG) {
      window.STUDIOOS_PICKER_CONFIG.load(tokObj(), CFG,{refresh:true,preferences:true}).then(function () { saveCfg(); renderPanel();window.dispatchEvent(new CustomEvent("studioos:sync-now")); }).catch(function () {});
    }
    /* dopo l'accesso: collega i fogli */
    if (token() && !configured()) runFind();
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", mount); else mount();

  /* ---------- service worker e aggiornamenti ---------- */
  if ("serviceWorker" in navigator && /^https:|^http:\/\/(localhost|127\.0\.0\.1)/.test(location.href)) {
    var reloading = false;
    var controller = navigator.serviceWorker.controller;
    var existingRegistration = navigator.serviceWorker.getRegistration().then(Boolean, function () { return true; });
    navigator.serviceWorker.addEventListener("controllerchange", async function () {
      var next = navigator.serviceWorker.controller;
      if (!next || next === controller) return;
      var firstClaim = !controller;
      controller = next;
      // The first worker caches the shell this page already loaded.
      if (firstClaim && !await existingRegistration) return;
      if (reloading || controller !== next) return;
      var active = null; try { active = JSON.parse(localStorage.getItem(window.STUDIOOS_DATA_PREFIX+"active")); } catch (e) {}
      if (active && active.run) { toast("Nuova versione installata: verrà usata alla prossima apertura."); return; }
      reloading = true; location.reload();
    });
    window.addEventListener("load", function () {
      navigator.serviceWorker.register("sw.js", { scope: "./" }).then(function (reg) {
        function offer(w) { if (w) w.postMessage("skip"); }
        if (reg.waiting) offer(reg.waiting);
        reg.addEventListener("updatefound", function () { var w = reg.installing; w && w.addEventListener("statechange", function () { if (w.state === "installed" && navigator.serviceWorker.controller) offer(w); }); });
        setInterval(function () { reg.update().catch(function () {}); }, 3600000);
      }).catch(function () {});
    });
  }

  window.STUDIOOS_ADAPTER = { version: VERSION, toRfc: toRfc, signIn: signIn, signOut: signOut, configured: configured, diagnose: diagnose, checkWrite: checkWrite,
    canWrite: function () { return !CFG.readOnly && !!token(); }, refresh: function () { return loadAll(0); },
    storagePrefix: window.STUDIOOS_DATA_PREFIX, readLease: readLease, guardSnapshot: guardSnapshot, guardRevision: guardRevision, cloudStatus: function () { return {ready:tabOK===true,readAt:lastCloudRead,writtenAt:lastCloudWrite||ls.get("cloudWriteAt",0),readOnly:CFG.readOnly}; }, _cfg: function () { return CFG; } };
})();


