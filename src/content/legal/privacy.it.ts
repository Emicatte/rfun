import type { LegalDoc } from "./types";

export const PRIVACY_IT: LegalDoc = {
  title: "Informativa sulla privacy",
  effective: "In vigore dal 2 dicembre 2026",
  intro: [
    "Questa informativa spiega quali dati personali tratta Rfun, perché, chi li riceve, per quanto tempo sono conservati e come puoi esercitare i tuoi diritti. Riguarda il portale Rfun su www.rfun.io, i giochi pubblicati sul portale, SCRAPLINE e Rfun Studio. È un'informazione per te: accettare i Termini di servizio è un passaggio separato, e non chiediamo il tuo consenso quando la legge non lo richiede.",
  ],
  sections: [
    {
      title: "1. Chi è il titolare",
      body: [
        "Il titolare del trattamento dei tuoi dati personali è RPagos Sociedad de Responsabilidad Limitada (RPagos S.R.L.), cédula jurídica 3-102-935131, con sede legale in Edificio Latitud Norte, 3° piano (uffici di Quatro Legal), 400 m a nord di Construplaza, Guachipelín, San Rafael, Escazú, San José, Costa Rica.",
        "Per qualsiasi domanda o richiesta sulla privacy, scrivi a stefano@rpagos.com.",
      ],
    },
    {
      title: "2. Il portale e i suoi giochi",
      body: [
        "Puoi usare il portale senza account. Quando lo visiti:",
        {
          list: [
            "il nostro fornitore di hosting tratta i dati tecnici necessari per consegnare le pagine, come l'indirizzo IP, il tipo di browser e le pagine richieste, e li conserva nei suoi log per un periodo limitato;",
            "se scegli una lingua, un cookie «lang» la ricorda per un anno;",
            "i giochi salvano punteggi e progressi nella memoria locale del browser, sul tuo dispositivo; noi non li riceviamo;",
            "i giochi di Game Surge Studios contattano il servizio dello studio (Google Firebase) per verificare se il gioco è disponibile e gli inviano il tempo di gioco con un identificativo casuale creato per il tuo dispositivo. Lo studio riceve e tratta questi dati. Il portale blocca altre richieste di analisi che alcuni giochi tentano di fare.",
          ],
        },
        "Sul portale non usiamo cookie di analisi, pubblicità o tracciamento.",
      ],
    },
    {
      title: "3. SCRAPLINE",
      body: [
        "SCRAPLINE funziona su un sito proprio. Per preparare una partita multigiocatore, i dati di connessione passano dai nostri server (fornitore di hosting e cache). La partita si svolge poi direttamente tra i browser dei giocatori, quindi i giocatori di una partita possono vedere l'indirizzo di rete (indirizzo IP) degli altri.",
      ],
    },
    {
      title: "4. Rfun Studio",
      body: [
        "Rfun Studio richiede un account. Trattiamo:",
        {
          list: [
            "dati dell'account: indirizzo email, nome visualizzato, password (conservata solo come hash Argon2id), lingua;",
            "l'accettazione dei Termini di servizio: versione, data e ora, e indirizzo IP;",
            "i tuoi contenuti: prompt, immagini e video caricati (che possono ritrarre altre persone), output generati, raccolte e progetti;",
            "per «Sostituisci persone»: la tua conferma di avere i diritti e il consenso delle persone ritratte, con versione e orario;",
            "dati di utilizzo: cronologia delle generazioni, modelli e impostazioni usati, il costo addebitato dal fornitore, saldo e movimenti dei crediti;",
            "dati di sicurezza: indirizzo IP e browser di ogni sessione, registri degli eventi di sicurezza (come registrazione, modifiche e reimpostazioni della password ed eliminazione dell'account) e contatori delle richieste usati per fermare gli abusi.",
          ],
        },
        "Rfun Studio usa solo cookie necessari al servizio o impostati su tua richiesta: un cookie di sessione (30 giorni dall'ultima visita, al massimo 90), un token di sicurezza contro le richieste contraffatte (30 giorni), un cookie della lingua e un cookie che ricorda se il pannello laterale è aperto (un anno ciascuno). Non usa cookie di analisi o pubblicità.",
        "Non usiamo le tue foto per riconoscere o identificare nessuno e non creiamo modelli biometrici del volto. I fornitori di IA elaborano le immagini che invii per produrre il risultato che chiedi.",
      ],
    },
    {
      title: "5. Perché usiamo i tuoi dati",
      body: [
        "Quando la legge ci chiede di indicare una base giuridica (per esempio il Regolamento generale sulla protezione dei dati dell'UE), ci basiamo su:",
        {
          list: [
            "l'esecuzione del contratto con te: per fornirti il portale, i giochi e Rfun Studio, eseguire le tue generazioni, conservare la tua libreria e inviarti le email del servizio, come la conferma dell'indirizzo e la reimpostazione della password;",
            "il nostro legittimo interesse: per mantenere Rfun sicuro, prevenire abusi e frodi, applicare i limiti della beta, gestire le segnalazioni e dimostrare l'accettazione dei Termini;",
            "obblighi di legge: per rispondere alle autorità e conservare le registrazioni richieste dalla legge.",
          ],
        },
        "Non vendiamo dati personali, non li usiamo per pubblicità e non usiamo i tuoi contenuti per addestrare modelli di IA. I nostri controlli automatici possono rifiutare un prompt; non prendono decisioni con effetti giuridici che ti riguardano.",
      ],
    },
    {
      title: "6. Chi riceve i tuoi dati",
      body: [
        "Condividiamo dati personali solo con i fornitori che gestiscono Rfun per nostro conto, e solo nella misura necessaria:",
        {
          list: [
            "Vercel (hosting del portale, dei giochi, di SCRAPLINE e di Rfun Studio; log);",
            "Neon (database di Rfun Studio), Upstash (cache e contatori delle richieste), Cloudflare R2 (archiviazione di immagini e video di Rfun Studio);",
            "Google, tramite la Gemini API, e fal.ai insieme alle società di cui fal.ai esegue i modelli: ricevono i prompt, le immagini e i video necessari a ogni generazione che richiedi con i loro modelli;",
            "il nostro fornitore di invio email, per inviare le email del servizio.",
          ],
        },
        "In base ai loro termini, i fornitori di IA possono conservare prompt, input e output per un periodo limitato: fal.ai li conserva per impostazione predefinita fino a 90 giorni; Google li conserva per monitorare gli abusi e, a seconda del livello di servizio, può usarli per migliorare i propri prodotti, nel qual caso revisori autorizzati possono leggerli. Le immagini usate con i modelli di fal.ai vengono caricate nell'archivio di fal.ai per essere elaborate.",
        "Game Surge Studios riceve per i suoi giochi i dati descritti nella sezione 2. Possiamo anche comunicare dati ad autorità o tribunali quando la legge lo richiede.",
      ],
    },
    {
      title: "7. Trasferimenti internazionali",
      body: [
        "Vercel, Google, fal.ai, Cloudflare, Neon e Upstash sono società con sede negli Stati Uniti. La nostra applicazione e il database di Rfun Studio sono configurati nell'Unione europea (Francoforte), ma i tuoi dati possono essere trattati anche negli Stati Uniti e negli altri paesi in cui operano questi fornitori, secondo i loro termini e le loro garanzie.",
      ],
    },
    {
      title: "8. Per quanto tempo conserviamo i dati",
      body: [
        {
          list: [
            "Account Rfun Studio: finché non lo elimini; poi l'account viene reso anonimo.",
            "Prompt: finché non elimini l'account.",
            "Immagini e video: finché non li elimini o non elimini l'account; poi vengono rimossi dal nostro archivio entro 8 giorni.",
            "Sessioni: scadono 30 giorni dopo l'ultima visita e al massimo dopo 90 giorni. L'indirizzo IP e il browser di una sessione vengono cancellati quando elimini l'account e comunque 12 mesi dopo la fine della sessione.",
            "Registri degli eventi di sicurezza e dell'accettazione dei Termini: conservati finché esiste l'account e dopo la sua anonimizzazione, senza indirizzo IP dopo 12 mesi.",
            "Movimenti dei crediti: conservati senza la tua identità dopo l'anonimizzazione dell'account, per finalità contabili.",
            "Contatori delle richieste: scadono automaticamente entro poche ore.",
            "Log dell'hosting e copie conservate dai fornitori di IA: per i periodi stabiliti da quei fornitori, come indicato nella sezione 6.",
            "Dati nel tuo browser (progressi dei giochi, lingua): finché non li cancelli.",
          ],
        },
      ],
    },
    {
      title: "9. I tuoi diritti",
      body: [
        "In base alla legge che ti si applica, hai il diritto di accedere ai tuoi dati, di farli rettificare o cancellare, di opporti al trattamento o di limitarlo, di riceverli in un formato portabile e di revocare il consenso eventualmente dato.",
        "In Rfun Studio puoi vedere e modificare il profilo, scaricare ed eliminare i tuoi contenuti ed eliminare l'account dalle Impostazioni. Per tutto il resto scrivi a stefano@rpagos.com dall'indirizzo email del tuo account, oppure indicaci come verificare che la richiesta sia tua. Rispondiamo alle richieste di accesso, rettifica e cancellazione entro 5 giorni lavorativi quando si applica la legge del Costa Rica e comunque entro un mese.",
        "Puoi presentare un reclamo a un'autorità di protezione dei dati: in Costa Rica, l'Agencia de Protección de Datos de los Habitantes (PRODHAB); nell'Unione europea, l'autorità del paese in cui vivi (in Italia, il Garante per la protezione dei dati personali).",
      ],
    },
    {
      title: "10. Minori",
      body: [
        "Rfun è riservato alle persone di almeno 18 anni. Non raccogliamo consapevolmente dati di minori. Se veniamo a sapere che un account appartiene a un minore, lo chiudiamo e ne cancelliamo i dati.",
      ],
    },
    {
      title: "11. Sicurezza",
      body: [
        "Proteggiamo i dati con connessioni cifrate, password conservate come hash, cookie di sessione sicuri con protezione contro le richieste contraffatte, archiviazione privata di immagini e video serviti tramite link che scadono, limiti alle richieste e chiavi dei fornitori che non arrivano mai al tuo browser. Nessun sistema è del tutto sicuro; se una violazione ti riguarda, te lo comunicheremo come richiesto dalla legge.",
      ],
    },
    {
      title: "12. Modifiche a questa informativa",
      body: [
        "Aggiorniamo questa informativa quando cambiano Rfun o la legge e pubblichiamo qui la nuova versione con la data di entrata in vigore. Se una modifica è importante, avvisiamo anche gli utenti di Rfun Studio per email o in Rfun Studio.",
      ],
    },
  ],
};
