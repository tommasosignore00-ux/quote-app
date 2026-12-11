'use client';

import { CreditCard, FileText, Hammer, List, Plug, Receipt, User } from 'lucide-react';

import { useEffect, useState } from 'react';
import { useRouter, usePathname } from 'next/navigation';
import Link from 'next/link';
import { useTranslation } from 'react-i18next';
import { supabase } from '@/lib/supabase';
import { useSubscription } from '@/lib/useSubscription';
import { prefersPhoneVersion } from '@/lib/mobileWeb';
import { FREE_TEST } from '@/lib/freeTest';

import LegalConsentPopup from '@/components/LegalConsentPopup';
import QuoteAcceptedPopup from '@/components/QuoteAcceptedPopup';

export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  const { t } = useTranslation();
  const router = useRouter();
  const pathname = usePathname();
  const { loading, hasAccess, profile } = useSubscription();
  const [authChecked, setAuthChecked] = useState(false);

  useEffect(() => {
    const checkAuth = async () => {
      const {
        data: { session },
      } = await supabase.auth.getSession();
      if (!session) {
        window.location.href = '/auth/login';
        return;
      }
      // On a phone, or from the home screen icon, the phone version opens instead.
      // "Versione completa" (?versione=computer) keeps the full site for this visit.
      try {
        const params = new URLSearchParams(window.location.search);
        if (params.get('versione') === 'computer') {
          sessionStorage.setItem('mastrovoce:full-site', '1');
        }
        const wantsFull = sessionStorage.getItem('mastrovoce:full-site') === '1';
        if (
          !wantsFull &&
          window.location.pathname === '/dashboard' &&
          prefersPhoneVersion()
        ) {
          window.location.replace('/m');
          return;
        }
      } catch {
        // Storage unavailable: stay on the full site.
      }
      setAuthChecked(true);
    };
    checkAuth();
  }, []);

  useEffect(() => {
    // Wait for both auth and subscription checks to complete
    if (!authChecked || loading) return;

    // Priority 1: Check onboarding completion
    if (!profile?.onboarding_completed) {
      console.log('Onboarding not completed, redirecting...');
      window.location.href = '/onboarding';
      return;
    }

    // Priority 2: Check subscription access (if not skipped)
    // The page it leads to must not redirect to itself.
    if (!hasAccess && pathname !== '/dashboard/subscription') {
      console.log('No subscription access, redirecting...');
      window.location.href = '/dashboard/subscription';
      return;
    }
  }, [authChecked, loading, hasAccess, pathname, profile?.onboarding_completed]);

  const handleLogout = async () => {
    await supabase.auth.signOut();
    // Force a hard navigation to clear all state
    window.location.href = '/auth/login';
  };

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50">
        {t('messages.loading')}
      </div>
    );
  }

  // Waiting for activation: only the message, readable on a phone too.
  if (FREE_TEST && !hasAccess && pathname === '/dashboard/subscription') {
    return <main className="min-h-screen bg-mv-paper">{children}</main>;
  }

  return (
    <div className="min-h-screen flex">
      <LegalConsentPopup />
      <QuoteAcceptedPopup />
      <aside className="w-64 bg-slate-900 text-white flex flex-col">
        <div className="p-4 border-b border-slate-700">
          <Link href="/dashboard" className="font-bold text-lg">
            Mastrovoce
          </Link>
        </div>
        <nav className="flex-1 p-4 space-y-2">
          <Link
            href="/dashboard"
            className={`flex items-center gap-2 min-h-[44px] py-2 px-3 rounded-lg ${pathname === '/dashboard' ? 'bg-primary' : 'hover:bg-slate-700'}`}
          >
            <Hammer size={18} aria-hidden="true" />
            {t('main.jobs')}
          </Link>
          <Link
            href="/dashboard/preventivi"
            className={`flex items-center gap-2 min-h-[44px] py-2 px-3 rounded-lg ${pathname === '/dashboard/preventivi' ? 'bg-primary' : 'hover:bg-slate-700'}`}
          >
            <FileText size={18} aria-hidden="true" />
            Preventivi
          </Link>
          <Link
            href="/dashboard/listini"
            className={`flex items-center gap-2 min-h-[44px] py-2 px-3 rounded-lg ${pathname === '/dashboard/listini' ? 'bg-primary' : 'hover:bg-slate-700'}`}
          >
            <List size={18} aria-hidden="true" />
            {t('main.listini')}
          </Link>
          <Link
            href="/dashboard/fatture"
            className={`flex items-center gap-2 min-h-[44px] py-2 px-3 rounded-lg ${pathname === '/dashboard/fatture' ? 'bg-primary' : 'hover:bg-slate-700'}`}
          >
            <Receipt size={18} aria-hidden="true" />
            Fatture
          </Link>
          <Link
            href="/dashboard/integrazioni"
            className={`flex items-center gap-2 min-h-[44px] py-2 px-3 rounded-lg ${pathname === '/dashboard/integrazioni' ? 'bg-primary' : 'hover:bg-slate-700'}`}
          >
            <Plug size={18} aria-hidden="true" />
            Integrazioni
          </Link>
          <Link
            href="/dashboard/profile"
            className={`flex items-center gap-2 min-h-[44px] py-2 px-3 rounded-lg ${pathname === '/dashboard/profile' ? 'bg-primary' : 'hover:bg-slate-700'}`}
          >
            <User size={18} aria-hidden="true" />
            {t('main.profile')}
          </Link>
          {FREE_TEST ? null : (
            <Link
              href="/dashboard/subscription"
              className={`flex items-center gap-2 min-h-[44px] py-2 px-3 rounded-lg ${pathname === '/dashboard/subscription' ? 'bg-primary' : 'hover:bg-slate-700'}`}
            >
              <CreditCard size={18} aria-hidden="true" />
              {t('subscription.title')}
            </Link>
          )}
        </nav>
        <div className="p-4 border-t border-slate-700">
          <button
            onClick={handleLogout}
            className="text-slate-400 hover:text-white text-sm"
          >
            {t('messages.logout')}
          </button>
        </div>
      </aside>
      <main className="flex-1 overflow-auto bg-slate-50">{children}</main>
    </div>
  );
}
