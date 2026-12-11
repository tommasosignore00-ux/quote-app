'use client';

import posthog from 'posthog-js';
import { PostHogProvider as PHProvider } from 'posthog-js/react';
import { usePathname } from 'next/navigation';
import { useEffect, useState } from 'react';
import { X } from 'lucide-react';

const POSTHOG_KEY = process.env.NEXT_PUBLIC_POSTHOG_KEY || '';
const POSTHOG_HOST = process.env.NEXT_PUBLIC_POSTHOG_HOST || 'https://eu.posthog.com';

const CONSENT_KEY = 'quoteapp:analytics-consent';
type Consent = 'accepted' | 'rejected';

/** The Garante asks not to repeat the question for at least six months; then it expires. */
const CONSENT_MONTHS = 6;

/** False when no statistics tool is configured: the answer is kept for when there is one. */
export const analyticsConfigured = !!POSTHOG_KEY;

export function readConsent(): Consent | null {
  try {
    const { value, at } = JSON.parse(localStorage.getItem(CONSENT_KEY) || '{}');
    const expires = new Date(at);
    expires.setMonth(expires.getMonth() + CONSENT_MONTHS);
    if (!(expires.getTime() > Date.now())) return null;
    return value === 'accepted' || value === 'rejected' ? value : null;
  } catch {
    return null;
  }
}

function storeConsent(value: Consent | null) {
  try {
    if (value) {
      localStorage.setItem(
        CONSENT_KEY,
        JSON.stringify({ value, at: new Date().toISOString() })
      );
    } else localStorage.removeItem(CONSENT_KEY);
  } catch {
    // Private browsing: the choice lasts for this page only.
  }
}

/** Removes every cookie and stored item left by PostHog (ph_*, __ph_*). */
function clearAnalyticsStorage() {
  const isPostHog = (name: string) => /^(__)?ph_/.test(name);
  try {
    for (const storage of [localStorage, sessionStorage]) {
      Object.keys(storage)
        .filter(isPostHog)
        .forEach((name) => storage.removeItem(name));
    }
  } catch {
    // Storage blocked: nothing was saved either.
  }
  // The cookie may belong to this host or to the main domain shared by its subdomains.
  const labels = window.location.hostname.split('.');
  const domains = labels.slice(0, -1).map((_, i) => labels.slice(i).join('.'));
  document.cookie
    .split(';')
    .map((cookie) => cookie.split('=')[0].trim())
    .filter(isPostHog)
    .forEach((name) => {
      const expired = `${name}=; Max-Age=0; path=/`;
      document.cookie = expired;
      domains.forEach((domain) => (document.cookie = `${expired}; domain=.${domain}`));
    });
}

// Quote links and password reset links carry a credential in the URL.
const isPrivatePath = (path: string | null) =>
  !!path && (path.startsWith('/q/') || path.startsWith('/auth/reset-password'));

let started = false;
let withdrawn = false;

function startAnalytics() {
  if (started || !POSTHOG_KEY) return;
  started = true;
  posthog.init(POSTHOG_KEY, {
    api_host: POSTHOG_HOST,
    capture_pageview: true,
    capture_pageleave: true,
    autocapture: true,
    persistence: 'localStorage+cookie',
    respect_dnt: true,
    disable_session_recording: true,
    before_send: (event) =>
      withdrawn || isPrivatePath(window.location.pathname) ? null : event,
  });
}

/**
 * PostHog keeps running in memory after an opt-out and writes its cookie again, so the page
 * is reloaded: it starts clean, and what was left is deleted before anything else runs.
 */
function stopAnalytics() {
  if (started) {
    withdrawn = true;
    posthog.opt_out_capturing();
    clearAnalyticsStorage();
    window.location.reload();
  }
}

/** Lets the user reopen the banner and change the answer. */
export function reopenAnalyticsConsent() {
  storeConsent(null);
  stopAnalytics();
  window.dispatchEvent(new Event('quoteapp:analytics-consent'));
}

function isActive() {
  return started && !withdrawn && !isPrivatePath(window.location.pathname);
}

export function PostHogProvider({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const [askConsent, setAskConsent] = useState(false);

  useEffect(() => {
    if (isPrivatePath(pathname)) {
      setAskConsent(false);
      return;
    }
    const sync = () => {
      const consent = readConsent();
      setAskConsent(consent === null);
      if (consent === 'accepted') startAnalytics();
      else if (!started) clearAnalyticsStorage();
    };
    sync();
    window.addEventListener('quoteapp:analytics-consent', sync);
    return () => window.removeEventListener('quoteapp:analytics-consent', sync);
  }, [pathname]);

  const answer = (value: Consent) => {
    storeConsent(value);
    window.dispatchEvent(new Event('quoteapp:analytics-consent'));
    setAskConsent(false);
    if (value === 'accepted') startAnalytics();
    else stopAnalytics();
  };

  return (
    <PHProvider client={posthog}>
      {children}
      {askConsent && (
        <div
          role="dialog"
          aria-label="Preferenze cookie"
          className="fixed inset-x-4 bottom-4 z-50 mx-auto max-w-xl rounded-xl border border-slate-200 bg-white p-4 shadow-lg"
        >
          <button
            type="button"
            onClick={() => answer('rejected')}
            aria-label="Chiudi e continua senza statistiche"
            className="absolute right-1 top-1 flex h-11 w-11 items-center justify-center text-slate-700"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
          <p className="pr-10 text-base text-mv-ink">
            Usiamo cookie tecnici, necessari al funzionamento. Con il tuo consenso useremo
            anche i cookie statistici di PostHog, per capire come viene usato Mastrovoce
            {analyticsConfigured ? '' : ': per ora sono spenti'}. Se rifiuti o chiudi con
            la X, funziona tutto lo stesso. Puoi cambiare idea quando vuoi dalla pagina{' '}
            <a href="/cookie" className="underline">
              Cookie
            </a>
            .
          </p>
          <div className="mt-3 grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => answer('rejected')}
              className="min-h-[48px] rounded-xl border-2 border-mv-ink px-3 text-base font-bold text-mv-ink"
            >
              Rifiuta
            </button>
            <button
              type="button"
              onClick={() => answer('accepted')}
              className="min-h-[48px] rounded-xl border-2 border-mv-ink px-3 text-base font-bold text-mv-ink"
            >
              Accetta
            </button>
          </div>
        </div>
      )}
    </PHProvider>
  );
}

// ── Custom event tracking helpers ──────────────────

export const analytics = {
  /** Track user registration */
  trackRegister: (method: 'email' | 'social', country?: string) => {
    if (!isActive()) return;
    posthog.capture('user_registered', { method, country });
  },

  /** Track user login */
  trackLogin: () => {
    if (!isActive()) return;
    posthog.capture('user_logged_in');
  },

  /** Track quote creation */
  trackQuoteCreated: (templateType: string) => {
    if (!isActive()) return;
    posthog.capture('quote_created', { template_type: templateType });
  },

  /** Track voice command used */
  trackVoiceCommand: (action: string) => {
    if (!isActive()) return;
    posthog.capture('voice_command_used', { action });
  },

  /** Track subscription started */
  trackSubscription: (plan: string) => {
    if (!isActive()) return;
    posthog.capture('subscription_started', { plan });
  },

  /** Track listino uploaded */
  trackListinoUploaded: (itemCount: number) => {
    if (!isActive()) return;
    posthog.capture('listino_uploaded', { item_count: itemCount });
  },

  /** Track quote sent via email */
  trackQuoteEmailed: () => {
    if (!isActive()) return;
    posthog.capture('quote_emailed');
  },

  /** Track feature usage */
  trackFeature: (feature: string, metadata?: Record<string, unknown>) => {
    if (!isActive()) return;
    posthog.capture('feature_used', { feature, ...metadata });
  },

  /** Identify user (call after login) */
  identify: (userId: string, properties?: Record<string, unknown>) => {
    if (!isActive()) return;
    posthog.identify(userId, properties);
  },

  /** Reset identity (call on logout) */
  reset: () => {
    if (!isActive()) return;
    posthog.reset();
  },
};
