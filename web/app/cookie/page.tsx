import Link from 'next/link';
import type { ReactNode } from 'react';
import CookieChoice from '@/components/CookieChoice';
import LegalLinks from '@/components/LegalLinks';
import { companyLine, supportEmail } from '@/lib/company';

type Item = { name: string; purpose: string; duration: string };

// Keep in step with the code: middleware.ts, lib/language.ts, lib/mobileWeb.ts,
// lib/useFounderSlots.ts, lib/analytics.tsx and app/dashboard/layout.tsx.
const TECHNICAL: Item[] = [
  {
    name: 'sb-…-auth-token',
    purpose:
      'Cookie. Ti tiene collegato al tuo account dopo l’accesso (servizio Supabase).',
    duration: 'Fino a 400 giorni, o finché esci',
  },
  {
    name: 'last-activity',
    purpose:
      'Cookie. Ricorda quando hai usato l’account l’ultima volta, per la sicurezza.',
    duration: '30 giorni dall’ultimo uso',
  },
  {
    name: 'i18nextLng',
    purpose: 'Memoria del browser. Ricorda la lingua del sito.',
    duration: 'Finché cancelli i dati del browser',
  },
  {
    name: 'mastrovoce:m:current-job',
    purpose: 'Memoria del browser. Ricorda a quale lavoro stai aggiungendo le voci.',
    duration: 'Finché chiudi il lavoro o cancelli i dati del browser',
  },
  {
    name: 'mastrovoce:full-site',
    purpose:
      'Memoria del browser. Ricorda che sul telefono hai scelto la versione completa.',
    duration: 'Finché chiudi la scheda',
  },
  {
    name: 'mastrovoce:offer',
    purpose:
      'Memoria del browser. Ricorda che hai scelto l’offerta clienti fondatori mentre ti registri.',
    duration: 'Finché cancelli i dati del browser',
  },
  {
    name: 'quoteapp:analytics-consent',
    purpose: 'Memoria del browser. Ricorda la tua risposta sui cookie statistici.',
    duration: 'Vale 6 mesi, poi te lo chiediamo di nuovo',
  },
];

const STATISTICS: Item[] = [
  {
    name: 'ph_…_posthog',
    purpose:
      'Cookie e memoria del browser. Riconosce il browser con un codice casuale e conta pagine viste e pulsanti usati.',
    duration: 'Cookie: 1 anno. Memoria del browser: finché ritiri il consenso',
  },
  {
    name: 'ph_…_window_id e simili',
    purpose: 'Memoria del browser. Distingue le schede aperte durante la visita.',
    duration: 'Finché chiudi la scheda',
  },
];

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="mt-10">
      <h2 className="text-2xl font-bold">{title}</h2>
      <div className="mt-3 space-y-4">{children}</div>
    </section>
  );
}

function Items({ items }: { items: Item[] }) {
  return (
    <dl className="divide-y divide-mv-line rounded-[20px] border border-mv-line bg-mv-sheet">
      {items.map(({ name, purpose, duration }) => (
        <div key={name} className="p-4">
          <dt className="break-words font-mono text-base font-bold">{name}</dt>
          <dd className="mt-1">{purpose}</dd>
          <dd className="mt-1 text-mv-muted">Durata: {duration}.</dd>
        </div>
      ))}
    </dl>
  );
}

const LINK = 'font-semibold underline underline-offset-4';

export default function CookiePage() {
  return (
    <div className="min-h-screen bg-mv-paper px-4 py-10 text-lg leading-8 text-mv-ink">
      <div className="mx-auto max-w-3xl">
        <Link href="/" className="inline-flex min-h-[48px] items-center font-bold">
          Mastrovoce
        </Link>
        <h1 className="mt-4 text-4xl font-bold leading-tight">Cookie</h1>
        <p className="mt-2 text-base text-mv-muted">
          Ultimo aggiornamento: 11 dicembre 2026
        </p>

        <p className="mt-6">
          I cookie sono piccoli dati che un sito salva nel tuo browser. Questa pagina
          elenca quelli di Mastrovoce, insieme ai dati salvati nella memoria del browser,
          che funzionano in modo simile. Non usiamo cookie pubblicitari.
        </p>

        <Section title="La tua scelta">
          <CookieChoice />
        </Section>

        <Section title="Necessari, sempre attivi">
          <p>
            Servono a far funzionare il sito e il tuo account. Per questi la legge non
            richiede il consenso.
          </p>
          <Items items={TECHNICAL} />
        </Section>

        <Section title="Statistici, solo se accetti">
          <p>
            Li salva PostHog, il servizio che useremmo per capire quali parti di
            Mastrovoce vengono usate e migliorarle. Partono solo dopo che hai premuto
            «Accetta». Non vengono usati nella pagina del preventivo che apre il tuo
            cliente.{' '}
            <a href="https://posthog.com/privacy" className={LINK}>
              Informativa di PostHog
            </a>
          </p>
          <Items items={STATISTICS} />
        </Section>

        <Section title="Altri servizi">
          <p>
            <strong>Stripe.</strong> Quando attivi l’abbonamento passi al sito di Stripe,
            che gestisce il pagamento e usa i propri cookie.{' '}
            <a href="https://stripe.com/it/legal/cookies-policy" className={LINK}>
              Cookie di Stripe
            </a>
          </p>
          <p>
            <strong>Google Fonts.</strong> Quando si apre un preventivo con il modello
            standard, il carattere del testo viene scaricato dai server di Google, che
            ricevono l’indirizzo IP del dispositivo.{' '}
            <a href="https://policies.google.com/privacy?hl=it" className={LINK}>
              Informativa di Google
            </a>
          </p>
        </Section>

        <Section title="Cancellarli dal browser">
          <p>
            Puoi cancellare o bloccare i cookie anche dalle impostazioni del browser. Se
            cancelli quelli necessari, esci dall’account e devi accedere di nuovo.
          </p>
        </Section>

        <Section title="Chi siamo e i tuoi diritti">
          {companyLine ? <p>Titolare del trattamento: {companyLine}.</p> : null}
          <p>
            Per domande o richieste sui tuoi dati scrivi a{' '}
            <a href={`mailto:${supportEmail}`} className={`${LINK} break-words`}>
              {supportEmail}
            </a>
            . Come trattiamo gli altri dati e quali sono i tuoi diritti è spiegato nella{' '}
            <Link href="/privacy" className={LINK}>
              pagina Privacy
            </Link>
            . Puoi anche presentare reclamo al{' '}
            <a href="https://www.garanteprivacy.it" className={LINK}>
              Garante per la protezione dei dati personali
            </a>
            .
          </p>
        </Section>

        <div className="mt-10 border-t border-mv-line pt-4">
          <LegalLinks />
        </div>
      </div>
    </div>
  );
}
