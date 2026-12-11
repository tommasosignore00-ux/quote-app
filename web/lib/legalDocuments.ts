import { COMPANY_ADDRESS, COMPANY_LEGAL_NAME, supportEmail } from './company';

/**
 * Texts for the free test phase. /privacy and /terms show the newest row of the
 * legal_documents table; these are its source and the fallback when it cannot be read.
 * Publish a new row only when COMPANY_LEGAL_NAME is filled in lib/company.ts.
 */
export const LEGAL_VERSION = '1.2';

const CONTROLLER = [COMPANY_LEGAL_NAME, COMPANY_ADDRESS].filter(Boolean).join(', ');
const EMAIL = `[${supportEmail}](mailto:${supportEmail})`;

export const DEFAULT_PRIVACY_POLICY_IT = `# Informativa sulla Privacy

_Versione ${LEGAL_VERSION} · Ultimo aggiornamento: 11 dicembre 2026_

Questa pagina spiega quali dati raccoglie Mastrovoce, perché, chi li elabora e come puoi farli cancellare. Mastrovoce è in fase di **test gratuito**.

## 1. Chi è il titolare
${CONTROLLER ? `Il titolare del trattamento è **${CONTROLLER}**.\n\n` : ''}Per qualsiasi richiesta sui dati scrivi a ${EMAIL}.

## 2. Quali dati raccogliamo e perché

- **Email, password (salvata in forma cifrata), dati dell'azienda e preferenze**. Servono per creare il tuo account e intestare i preventivi. Base giuridica: fornirti il servizio che hai richiesto (contratto).
- **Clienti, lavori, preventivi, fatture, listini e modelli che inserisci**. Servono per farti preparare e inviare i preventivi. Base giuridica: fornirti il servizio (contratto).
- **Audio della dettatura e testo trascritto**. Servono per trasformare quello che dici in righe del preventivo. Base giuridica: fornirti il servizio (contratto).
- **Nome, eventuale nota, data, indirizzo IP e browser di chi accetta o rifiuta un preventivo dal link**. Servono per conservare una prova della risposta. Base giuridica: legittimo interesse a documentare la risposta.
- **Indirizzo IP, accessi ed errori tecnici**. Servono per far funzionare il servizio e proteggerlo dagli abusi. Base giuridica: legittimo interesse alla sicurezza.
- **Messaggi che ci scrivi**. Servono per risponderti. Base giuridica: fornirti assistenza (contratto).

Email e password sono necessarie per usare il servizio. Gli altri dati li inserisci tu, quando ti servono. Non vendiamo i dati e non li usiamo per la pubblicità.

## 3. I dati dei tuoi clienti
Per i dati dei clienti che inserisci, il titolare sei tu: noi li trattiamo per tuo conto, solo per farti usare Mastrovoce. Inserisci solo i dati che servono al preventivo e informa i tuoi clienti quando la legge lo richiede. Se hai ricevuto un preventivo tramite Mastrovoce, puoi rivolgerti all'azienda che te lo ha mandato oppure scrivere a noi.

## 4. Dettatura e intelligenza artificiale
Quando detti, l'audio viene inviato a **OpenAI**, che lo trascrive. Il testo, insieme alle informazioni utili a capirlo (per esempio il cliente e il lavoro aperti e le voci del listino), viene poi elaborato da OpenAI per proporti le righe del preventivo. Controlli e confermi sempre tu: nessuna decisione viene presa in automatico.

Mastrovoce non conserva l'audio dopo averlo elaborato. Nell'app, le registrazioni fatte senza connessione restano sul telefono fino all'invio, per 14 giorni al massimo.

Anche i listini e i modelli di preventivo che carichi possono essere elaborati da OpenAI. Dai modelli proviamo a togliere in automatico i dati riconoscibili, ma la rimozione può non essere completa: carica documenti senza dati reali di clienti.

Secondo le sue condizioni, OpenAI non usa questi dati per addestrare i propri modelli e può conservare i testi fino a 30 giorni per controllare gli abusi.

## 5. Chi elabora i dati per noi

- **Supabase**: conserva account, dati e file. Server a Francoforte (Germania).
- **Vercel**: fa funzionare il sito. Anche negli Stati Uniti.
- **OpenAI**: trascrive la voce ed elabora testi, listini e modelli. Anche negli Stati Uniti.
- **Resend**: spedisce le email del servizio. Anche negli Stati Uniti.
- **Google**: fornisce il carattere dei preventivi standard (riceve l'indirizzo IP di chi li apre) e la nostra casella email di assistenza. Anche negli Stati Uniti.
- **Stripe**: gestisce i pagamenti, solo se attivi un abbonamento. Noi non vediamo i dati completi della carta. Anche negli Stati Uniti.
- **Expo**: consegna le notifiche dell'app, solo se le attivi. Anche negli Stati Uniti.

Se imposti tu un collegamento automatico (webhook) verso un altro servizio, i dati vengono inviati anche lì.

## 6. Dati fuori dall'Unione Europea
Alcuni fornitori trattano dati negli Stati Uniti. Il trasferimento si basa sulle garanzie previste dal GDPR e indicate nei loro contratti: le clausole contrattuali tipo approvate dalla Commissione europea oppure una decisione di adeguatezza. Puoi chiederci maggiori informazioni per email.

## 7. Per quanto tempo li teniamo
- **Account, clienti, lavori, preventivi e listini**: finché li cancelli o chiudi l'account.
- **Link del preventivo mandato al cliente**: funziona per 90 giorni dall'invio.
- **IP e browser di chi risponde a un preventivo**: 12 mesi se rifiuta, 10 anni se accetta.
- **Contenuto degli invii ai webhook**: 30 giorni.
- **Registri tecnici**: per i periodi brevi previsti dai fornitori.

## 8. Come cancellare i dati
Dal sito sul computer, in **Profilo → Privacy**, puoi scaricare i tuoi dati ed eliminare l'account. Oppure scrivi a ${EMAIL}: rispondiamo entro un mese.

Se nell'account ci sono fatture, l'eliminazione non è automatica, perché potrebbero dover essere conservate per legge: scrivici e la completiamo insieme.

## 9. I tuoi diritti
Puoi chiederci di vedere i tuoi dati, correggerli, cancellarli, limitarne l'uso, riceverli in un formato riutilizzabile oppure opporti al trattamento. Puoi anche presentare reclamo al [Garante per la protezione dei dati personali](https://www.garanteprivacy.it).

## 10. Cookie
Oggi usiamo solo cookie tecnici, necessari al funzionamento. L'elenco completo è nella [pagina Cookie](/cookie).

## 11. Modifiche
Se cambiamo questa informativa aggiorniamo la data in alto. Per le modifiche importanti ti avvisiamo nel servizio.
`;

export const DEFAULT_TERMS_OF_SERVICE_IT = `# Termini di servizio

_Versione ${LEGAL_VERSION} · Ultimo aggiornamento: 11 dicembre 2026_

## 1. Versione di test gratuita
Mastrovoce è in **fase di test**. Durante il test l'uso è **gratuito**: non vendiamo nulla e non ti chiediamo pagamenti. Il servizio è fornito **così com'è, senza garanzie**: può contenere errori, cambiare o fermarsi.

Gli account li attiviamo noi e possiamo prevedere un limite di utilizzo o una durata della prova.

Quando il test finirà ti avviseremo. Non passerai mai a un piano a pagamento in automatico: servirà una tua scelta e ci saranno nuovi termini.

## 2. Chi offre il servizio
${CONTROLLER ? `Mastrovoce è gestito da **${CONTROLLER}**. ` : ''}Puoi scriverci a ${EMAIL}.

## 3. Cosa fa Mastrovoce
Ti aiuta a preparare preventivi, anche dettandoli a voce, con i prezzi del tuo listino. È pensato per artigiani e imprese in Italia, che lo usano per il proprio lavoro.

## 4. Controlla sempre prima di inviare
La dettatura e l'intelligenza artificiale possono sbagliare parole, quantità o prezzi. Prima di mandare un preventivo controlla righe, importi e IVA: il preventivo è tuo e ne rispondi tu verso il cliente.

## 5. Il tuo account
Usa dati veri, tieni la password al sicuro e avvisaci se pensi che qualcun altro sia entrato nel tuo account.

## 6. Cosa non si può fare
Non usare Mastrovoce per attività illecite o ingannevoli, non caricare dati che non hai diritto di usare e non cercare di aggirarne la sicurezza o di danneggiarlo. In questi casi possiamo sospendere l'account.

## 7. I tuoi dati
Quello che inserisci resta tuo. Durante il test tieni sempre una copia dei documenti importanti: puoi scaricare i tuoi dati dal sito sul computer, in **Profilo → Privacy**. Come trattiamo i dati personali è spiegato nell'[Informativa sulla Privacy](/privacy).

## 8. Responsabilità
Nei limiti consentiti dalla legge, non rispondiamo dei danni causati da errori, interruzioni o perdita di dati durante il test gratuito. Restano esclusi i casi di dolo o colpa grave e gli altri casi in cui la legge non permette di limitare la responsabilità.

## 9. Smettere
Puoi smettere quando vuoi ed eliminare l'account. Anche noi possiamo chiudere il test: ti avviseremo prima, quando possibile, per darti il tempo di scaricare i tuoi dati.

## 10. Il software
Il nome Mastrovoce, il software e la grafica restano di chi li ha creati. Puoi usarli solo attraverso il servizio.

## 11. Modifiche e legge applicabile
Se cambiamo questi termini aggiorniamo la data in alto e, per le modifiche importanti, ti chiediamo di accettarli di nuovo. Vale la legge italiana.
`;
