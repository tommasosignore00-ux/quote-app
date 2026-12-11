'use client';

import { useEffect, useState } from 'react';
import {
  analyticsConfigured,
  readConsent,
  reopenAnalyticsConsent,
} from '@/lib/analytics';

/** Shows the current answer about statistics and lets the visitor change it. */
export default function CookieChoice() {
  const [choice, setChoice] = useState<ReturnType<typeof readConsent>>(null);

  useEffect(() => {
    const sync = () => setChoice(readConsent());
    sync();
    window.addEventListener('quoteapp:analytics-consent', sync);
    return () => window.removeEventListener('quoteapp:analytics-consent', sync);
  }, []);

  return (
    <>
      <p>
        Cookie statistici:{' '}
        <strong>
          {choice === 'accepted'
            ? 'li hai accettati'
            : choice === 'rejected'
              ? 'li hai rifiutati'
              : 'non hai ancora scelto, quindi sono spenti'}
        </strong>
        .
      </p>
      {analyticsConfigured ? null : (
        <p>
          Per ora sono spenti per tutti. Quando li accenderemo, partiranno solo per chi li
          ha accettati.
        </p>
      )}
      {choice ? (
        <button
          type="button"
          onClick={reopenAnalyticsConsent}
          className="min-h-[56px] rounded-xl border-2 border-mv-ink px-5 text-lg font-bold"
        >
          Cambia scelta
        </button>
      ) : null}
    </>
  );
}
