/* STUDIOOS Focus · note della versione (2.8.7: dal 12/12 al 31/12 basta un riposo notturno di 7 ore e il controllo viaggi lo accetta; 2.8.6: venerdì 18/12 e 08/01 si studia fino alle 23:00 e il controllo viaggi lo accetta; 2.8.5: venerdì 11/12 si studia fino alle 23:00 e il controllo viaggi lo accetta; 2.8.4: RETI passa alla sessione estiva, senza appello in Focus; 2.8.3: si parte domenica 06/12 alle 06:30, studio 06:30–23:30 senza tetti; 2.8.2: si parte venerdì 04/12 alle 06:26; 2.8.1: la mappa dei file non richiude il passo aperto; 2.8.0: file dell’intervallo da Focus con Zotero e VS Code; 2.7.9: si parte il 03/12, settimane del 21/12, 28/12 e 25/01 approvate; 2.7.8: recupero del 02/12, settimana del 07/12 a 5.261′; 2.7.7: «continua» solo sullo stesso compito; 2.7.6: ultimo viaggio 03/12; 2.7.5: regole viaggi; 2.7.4: data RETI; 2.7.3: orari serali; 2.7.2: Ripasso; 2.7.1: timer; 2.7.0: concentrazione; 2.6.0: Ripasso rapido; 2.5.0: viaggi dinamici, solo Google Sheets).
   Mostrate una sola volta dopo l'aggiornamento (mai durante una sessione attiva) e sempre
   disponibili in Opzioni › Informazioni. Nessun dato letto o scritto oltre a una chiave locale. */
(function(root){
  "use strict";
  const doc=root.document;if(!doc)return;
  const VERSION="2.9.2",KEY="sfocus_release_seen";
  const NOTES=[
    ["Mappa privata (2.9.2)","Se presente nel foglio collegato, la mappa degli esercizi si aggiorna automaticamente dopo verifica. Nessun dato pubblicato; import manuale ancora disponibile."],
    ["Date e iscrizioni (2.9.1)","In Oggi compaiono solo gli appelli del piano appena sincronizzato. Le iscrizioni vanno verificate su AlmaEsami."],
    ["Esiti ed esercizi integrativi (2.9.0)","Conferma ogni attività con Fatto, Parziale o Non fatto. I dettagli facoltativi e le correzioni mantengono lo storico nel foglio privato collegato. Gli esercizi importati restano locali e si propongono soltanto dopo studio misurato e con margine verificato. Le regole attuali vengono dal piano sincronizzato; i viaggi precedenti richiedono revisione."],
    ["Avvio del piano (2.8.13)","Giorno si apre sulla prima data operativa. I blocchi precedenti restano nello storico e non vengono proposti come attività da recuperare. La barra oraria include anche gli inizi prima delle 07:00."],
    ["Viaggi (2.8.7)","Dal 12/12 al 31/12 il piano chiede almeno 7 ore di riposo fra una giornata e l’altra invece di 7 h 30 (D-091): il controllo dei viaggi non segnala quelle notti. Dal 01/01 si torna a 7 h 30."],
    ["Viaggi (2.8.6)","Venerdì 18/12 e venerdì 08/01 si studia fino alle 23:00 (teoria per l’orale di MDP): il controllo dei viaggi non segnala i blocchi serali di quei due giorni. Le eccezioni valgono solo per l’11/12, il 18/12 e l’08/01."],
    ["Viaggi (2.8.5)","Venerdì 11/12 si studia fino alle 23:00: il controllo dei viaggi non segnala più i blocchi serali di quel giorno. L’eccezione vale solo per l’11/12."],
    ["Esami (2.8.4)","RETI passa alla sessione estiva 2027: Focus non mostra più l’appello né il conto alla rovescia di RETI (Appelli, materie della sessione, quote del piano, iscrizioni e novità sugli appelli, Ripasso). Le domande di RETI restano nella pratica libera del Ripasso e nella Mini Fase 1; lo storico resta com’è."],
    ["Piano (2.8.3)","Si parte domenica 06/12 alle 06:30: il 05/12 resta libero. Nuove regole: studio fra le 06:30 e le 23:30 (venerdì entro le 19:00) con almeno 7 h 30 di sonno fra una giornata e l’altra, nessun tetto giornaliero o settimanale, al massimo 2 materie al giorno e sere delle vigilie d’esame non allungate. I blocchi del 05/12 passano con i loro ID in finestre libere e altri blocchi si allungano nella finestra accanto. RETI ha 713′ in più di ripasso finale dal 03/02 al 09/02: giri 4 e 5 del ripasso distanziato, quiz di chiuse del Ripasso con correzione, esercizi d’esame rifatti. Prove e giorni d’esame invariati. Spostamento per viaggi: dal 06/12 nessun viaggio da ripianificare (sede stabile)."],
    ["File (2.8.1)","Su Windows i file dell’intervallo si aprono da Focus: attivalo in Impostazioni («Apri i file degli intervalli…»). I PDF si aprono in Zotero alla pagina indicata; notebook, codice e README nella copia di lavoro (cartella Esercizi) con VS Code, così gli originali restano intatti; gli indirizzi web in una nuova scheda. La prima volta il browser chiede conferma. La mappa dei file sta nella scheda FILE_APRI."],
    ["Scaletta (2.7.7)","«↳ continua» compare solo quando un passo ripete lo stesso compito del precedente: un’istruzione nuova resta sempre visibile (prima in 110 passi del piano restava nascosta)."],
    ["Viaggi (2.7.6)","L’ultimo trasferimento è giovedì 03/12 la mattina presto (il viaggio del 18/12 è annullato): da lì in poi il pannello Viaggi rifiuta i viaggi perché la sede è stabile."],
    ["Viaggi (2.7.5)","Il pannello Viaggi usa le regole attuali del piano: 819′ al giorno, intervalli di 7′, pasti 12–13 e 19–20, studio dalle 06:00 con 8 ore di riposo, venerdì entro le 19:00, al massimo 2 materie al giorno e ordine dei contenuti per data. Con il piano pieno un viaggio che non trova posto viene rifiutato senza toccare nulla, con il margine della settimana."],
    ["Ripasso (2.7.4)","La data di RETI usata dal Ripasso è quella del piano: 11/02/2027, ancora provvisoria finché AlmaEsami non pubblica l’appello (prima era il 01/02, un vecchio obiettivo interno)."],
    ["Orari (2.7.3)","Il limite serale segue la fine del blocco pianificato: i blocchi previsti fino alle 23:30 non danno più l’avviso «sonno» e +10′ resta possibile fino alla loro fine."],
    ["Ripasso e regole di studio (2.7.2)","Le sessioni di Ripasso alternano gli argomenti invece di raggrupparli (pratica intercalata). «Pausa breve» diventa «Avvio blocco» e «Pranzo o cena» diventa «Ripasso serale»: pause e pasti restano senza schermo."],
    ["Timer (2.7.1)","Pranzo corretto alle 12–13: il ciclo si chiude all’inizio del pasto (prima usava le 13–14). +10′ rifiutato se tocca pranzo, cena o le 22:30. A fine ciclo 1′ di richiamo libero su carta, poi pausa senza schermo, con avviso se la pausa è finita e non sei ripartito. «Ho preso il telefono» compare subito e mostra il passo da cui ripartire."],
    ["Concentrazione (2.7.0)","Al primo Avvia del giorno compare «Prima di partire»: telefono in un’altra stanza, social bloccati, scrivania e materiale pronto, poi la regola dei due minuti. Durante la sessione «Ho preso il telefono» registra l’interruzione e ti riporta al passo in corso. Nelle pause il timer ricorda: senza schermo. In Oggi, la sera, «Prepara domani» mostra ora, file e pagina del primo passo, e la domenica la revisione della settimana. Focus ora legge PROGRAMMA anche oltre la riga 427."],
    ["Ripasso rapido (2.6.0)","Nuova sezione separata dal timer: tocca «Ripasso rapido» in Oggi o in Studio. Schede, quiz, domande aperte corrette direttamente nel sito ed esercizi numerici sempre nuovi, pesati su quanto ogni argomento esce agli esami. Modalità per pause, pasti e fine blocco; i progressi del ripasso restano su questo dispositivo e non toccano il piano."],
    ["Viaggi e piano (2.5.0)","Solo Google Sheets: niente più Google Calendar né file ICS. Il pannello Viaggi della settimana sposta solo i blocchi Da iniziare rispettando pasti, riposo e giorni d'esame, con anteprima e ripristino."],
    ["Timer (2.4.0)","Il mini-timer in basso non copre più lo schermo e ha il suo tasto ❚❚ / ▶: metti in pausa o riprendi da qualsiasi sezione. Nel blocco vedi un solo comando principale (Avvia oppure Pausa); StandBy, OLED e gli altri sono in «Altre opzioni»."],
    ["Scaletta (2.4.0)","Un passo per riga: stato (○ ◐ ✓ ◑ ↺), orario, durata e tipo (Teoria, Esercizi, Esame, Prerequisito…). «Cosa fare» è su due righe: tocca il passo per il testo completo e per cambiare il tipo. Gli esercizi d'esame reali sono evidenziati."],
    ["Lettura (2.4.0)","Le spiegazioni lunghe sono chiuse dietro «ⓘ Come funziona»; i materiali del blocco non si ripetono più (stesso file, pagine unite)."],
    ["Versioni precedenti","Interfaccia più leggibile e controlli touch da 44 px (2.3.1), prerequisiti come passi veri della scaletta, basi usate ma non spiegate, file e pagine per ogni intervallo, sincronizzazione tra dispositivi con coda offline, nessun minuto inventato."]];
  const esc=s=>String(s).replace(/[&<>"]/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]));
  const body=()=>`<p class="eyebrow">Versione stabile · sessione invernale 2026/27</p><h2 id="relTitle">STUDIOOS Focus ${VERSION}</h2>
    <ul class="rel-list">${NOTES.map(([t,d])=>`<li><b>${esc(t)}</b><span>${esc(d)}</span></li>`).join("")}</ul>
    <p class="rel-bye">Il timer rispetta la fine del blocco. Le pause e i pasti restano protetti; il ripasso integrativo è facoltativo. Una cosa alla volta: buono studio e in bocca al lupo per gli appelli.</p>
    <p class="rel-sign">— Claude</p>`;
  function open(){let d=doc.getElementById("relDialog");
    if(!d){d=doc.createElement("dialog");d.id="relDialog";d.className="rel-dialog";d.setAttribute("aria-labelledby","relTitle");
      d.innerHTML=`<div class="rel-card">${body()}<div class="rel-actions"><button class="btn primary" type="button" data-rel-close>Inizia</button></div></div>`;
      d.addEventListener("click",e=>{if(e.target===d||e.target.closest("[data-rel-close]"))close()});d.addEventListener("cancel",()=>close());doc.body.appendChild(d)}
    if(typeof d.showModal==="function"&&!d.open)d.showModal();else d.setAttribute("open","")}
  function close(){const d=doc.getElementById("relDialog");try{root.localStorage.setItem(KEY,VERSION)}catch(e){}if(d){if(typeof d.close==="function")d.close();else d.removeAttribute("open")}}
  function busy(){try{const s=root.STUDIOOS_STUDY&&root.STUDIOOS_STUDY.current&&root.STUDIOOS_STUDY.current();return !!(s&&s.run&&s.run.status==="active")}catch(e){return false}}
  function card(){const v=doc.getElementById("v-impostazioni");if(!v||doc.getElementById("relCard"))return;
    const c=doc.createElement("article");c.className="card rel-info";c.id="relCard";
    c.innerHTML=`<div class="row"><div class="sp"><span class="eyebrow">Informazioni</span><h2>Focus ${VERSION}</h2></div><button class="btn ghost" type="button" id="relOpen">Note di versione</button></div><p class="small mute">Versione stabile per la sessione invernale 2026/27.</p>`;
    const sys=doc.getElementById("lgSys");if(sys)sys.before(c);else v.appendChild(c);
    c.querySelector("#relOpen").onclick=open}
  function start(){let n=0;const t=setInterval(()=>{card();if(doc.getElementById("relCard")||++n>40)clearInterval(t)},250);
    let seen=null;try{seen=root.localStorage.getItem(KEY)}catch(e){}
    if(seen!==VERSION&&!/[?&]norel\b/.test(root.location.search))setTimeout(()=>{if(!busy())open()},1400)}
  root.STUDIOOS_RELEASE={VERSION,NOTES,open,close};
  if(doc.readyState==="loading")doc.addEventListener("DOMContentLoaded",start);else start();
})(typeof window!=="undefined"?window:globalThis);
