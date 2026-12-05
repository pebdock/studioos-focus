# STUDIOOS Focus

## Anteprima della nuova interfaccia

Dalla cartella del progetto, esegui `python -m http.server 4182 --bind 127.0.0.1` e apri `http://127.0.0.1:4182/`.
Il dock accetta tap, trascinamento orizzontale, frecce, Home ed End.
In **Impostazioni → Aspetto → Movimento**, il profilo **Sperimentale** aggiunge transizioni native dei titoli sui browser compatibili e un indicatore di scorrimento. **Riduci le animazioni** limita il movimento anche in questo profilo.

Versione autonoma (PWA) di un timer di studio personale. Il sito contiene solo codice statico: nessun dato, nessun identificativo di file e nessun segreto. I dati restano nei fogli Google dell'utente, raggiungibili solo dopo il suo accesso e solo per i file che autorizza (ambito drive.file).

La sezione **Ripasso** (`ripasso/`) è separata dal timer: quiz, schede, domande aperte corrette nel browser ed esercizi numerici generati, pesati sulla frequenza delle domande agli esami. Legge in sola lettura il piano già scaricato da Focus sul dispositivo e salva i propri progressi solo in `sfocus_rp_state`; nessuna richiesta di rete. Test: `node test/ripasso.test.js`.

[Glisse](https://glisse.kelvinzhang.com/) è lo stile predefinito delle sezioni di Focus, della configurazione Google e di Ripasso. Tema, intensità del vetro e modalità Standard si applicano a tutte le pagine. Il bundle fa parte della PWA e funziona offline. Per rigenerarlo, esegui `npm ci --prefix .github/glisse` e `npm --prefix .github/glisse run build`.

Versione funzionale 2.8.3 (si parte domenica 06/12 alle 06:30 e il 05/12 resta libero; studio 06:30–23:30 con almeno 7 h 30 di sonno, senza tetti giornalieri o settimanali; file dell’intervallo apribili da Focus su Windows: PDF in Zotero alla pagina indicata, esercizi nella copia di lavoro con VS Code; settimane del 07/12, 21/12, 28/12 e 25/01 oltre i 5.120′, approvate; «↳ continua» solo sullo stesso compito; ultimo viaggio giovedì 03/12; motore viaggi alle regole D-065, test `node test/travel.test.js` e `node test/ui-smoke.test.js`; data RETI del Ripasso allineata al piano, 11/02/2027 provvisoria; limite serale dalla fine del blocco; Ripasso intercalato, pause e pasti senza schermo; timer: pasti 12–13 e 19–20, +10′ protetto, richiamo libero a fine ciclo). Build 202611301000. Test del motore: `node test/engine.test.js`. Le note in-app 2.7.0 descrivono le regole di concentrazione: lista «Prima di partire», «Ho preso il telefono», pause senza schermo, «Prepara domani» e revisione della domenica (`concentrazione.js`, test: `node test/concentrazione.test.js`).

### Glisse · passata ottica
Superfici e controlli visibili, inclusi quelli generati dinamicamente, usano il componente Glass già incluso nel bundle. Una scena SVG locale marcata come backdrop fornisce i pixel al motore ottico di Glisse su Safari/Firefox e Chromium. La scena non contiene dati di studio; non riproduce arbitrariamente il DOM sottostante. Il budget visibile limita il costo del rendering; le altre superfici mantengono il materiale CSS. Standard, OLED e le preferenze di accessibilità rimangono disponibili. Input nativi conservano la loro semantica.
