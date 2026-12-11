'use client';

import Link from 'next/link';
import { supabase } from '@/lib/supabase';
import { supportEmail } from '@/lib/company';
import { useSubscription } from '@/lib/useSubscription';

/** Shown in place of the plans during the free test. */
export default function TestAccess() {
  const { loading, hasAccess } = useSubscription();
  if (loading) return null;

  const signOut = async () => {
    await supabase.auth.signOut();
    window.location.href = '/auth/login';
  };

  return (
    <div className="mx-auto max-w-xl px-4 py-10 text-lg leading-8 text-mv-ink">
      <h1 className="text-3xl font-bold leading-tight">
        {hasAccess ? 'Il tuo account è attivo' : 'Account in attesa di attivazione'}
      </h1>
      <p className="mt-4">
        {hasAccess
          ? 'Stai usando la versione di test gratuita di Mastrovoce.'
          : 'Mastrovoce è in versione di test gratuita e attiviamo gli account uno alla volta.'}
      </p>
      <p className="mt-4">
        {hasAccess
          ? 'Per qualsiasi domanda scrivici a '
          : 'Per chiedere l’attivazione scrivici a '}
        <a
          href={`mailto:${supportEmail}`}
          className="break-words font-semibold text-primary underline"
        >
          {supportEmail}
        </a>
        .
      </p>
      {hasAccess ? (
        <Link
          href="/dashboard"
          className="mt-8 inline-flex min-h-[56px] items-center rounded-xl bg-primary px-6 font-bold text-white"
        >
          Vai ai lavori
        </Link>
      ) : (
        <button
          type="button"
          onClick={signOut}
          className="mt-8 min-h-[56px] rounded-xl border-2 border-mv-ink px-6 font-bold"
        >
          Esci
        </button>
      )}
    </div>
  );
}
