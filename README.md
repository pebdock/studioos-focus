# STUDIOOS Focus

Versione autonoma (PWA) di un timer di studio personale. Il sito contiene solo codice statico: nessun dato, nessun identificativo di file e nessun segreto. I dati restano nei fogli Google dell'utente, raggiungibili solo dopo il suo accesso e solo per i file che autorizza (ambito drive.file).

La sezione **Ripasso** (`ripasso/`) è separata dal timer: quiz, schede, domande aperte corrette nel browser ed esercizi numerici generati, pesati sulla frequenza delle domande agli esami. Legge in sola lettura il piano già scaricato da Focus sul dispositivo e salva i propri progressi solo in `sfocus_rp_state`; nessuna richiesta di rete. Test: `node test/ripasso.test.js`.

Versione funzionale 2.7.6 (ultimo viaggio giovedì 03/12; motore viaggi alle regole D-065, test `node test/travel.test.js` e `node test/ui-smoke.test.js`; data RETI del Ripasso allineata al piano, 11/02/2027 provvisoria; limite serale dalla fine del blocco; Ripasso intercalato, pause e pasti senza schermo; timer: pasti 12–13 e 19–20, +10′ protetto, richiamo libero a fine ciclo). Build 202611301000. Test del motore: `node test/engine.test.js`. Le note in-app 2.7.0 descrivono le regole di concentrazione: lista «Prima di partire», «Ho preso il telefono», pause senza schermo, «Prepara domani» e revisione della domenica (`concentrazione.js`, test: `node test/concentrazione.test.js`).
