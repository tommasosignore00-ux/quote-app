'use client';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useTranslation } from 'react-i18next';
import { supabase } from '@/lib/supabase';
import toast from 'react-hot-toast';
import { setLanguage } from '@/lib/language';
import { FREE_TEST } from '@/lib/freeTest';
import { DEFAULT_COUNTRY_CODE, DEFAULT_LANGUAGE } from '@/lib/constants';
import {
  chosenFounderOffer,
  founderSlotsText,
  useFounderSlots,
} from '@/lib/useFounderSlots';

const TUTORIAL_STEPS = [
  {
    key: 'voice',
    icon: '🎤',
    title_key: 'onboarding.voice',
    desc_key: 'onboarding.voiceDesc',
  },
  {
    key: 'listini',
    icon: '📋',
    title_key: 'onboarding.listini',
    desc_key: 'onboarding.listiniDesc',
  },
  {
    key: 'preventivo',
    icon: '📄',
    title_key: 'onboarding.preventivo',
    desc_key: 'onboarding.preventivoDesc',
  },
];

const LEGAL_DOCUMENT_TYPES = ['privacy_policy', 'terms_of_service'] as const;

/** Store pages of the phone app: links appear only once these are filled. */
const APP_STORE_URL = '';
const PLAY_STORE_URL = '';
type LegalDocumentType = (typeof LEGAL_DOCUMENT_TYPES)[number];

export default function OnboardingPage() {
  const { t } = useTranslation();
  const router = useRouter();
  const founderSlots = useFounderSlots();
  const [mainStep, setMainStep] = useState(1); // 1: Welcome, 2: Tutorial, 3: Legal Consent, 4: Company Info, 5: Plan, 6: Done
  const [tutorialStep, setTutorialStep] = useState(0);
  const [loading, setLoading] = useState(false);
  const [user, setUser] = useState<any>(null);
  const [profile, setProfile] = useState<any>(null);
  const [selectedPlan, setSelectedPlan] = useState<string>('price_monthly');
  const [formData, setFormData] = useState({
    company_name: '',
    vat_number: '',
    // App disponibile solo in Italia
    country_code: DEFAULT_COUNTRY_CODE,
    language: DEFAULT_LANGUAGE,
  });
  // Consent already recorded at sign-up for the current documents: the step is skipped.
  const [consentOnFile, setConsentOnFile] = useState(false);
  const [legalConsent, setLegalConsent] = useState<{
    privacy_policy: boolean;
    terms_of_service: boolean;
  }>({
    privacy_policy: false,
    terms_of_service: false,
  });

  useEffect(() => {
    const checkAuth = async () => {
      const { data } = await supabase.auth.getSession();
      if (!data.session) {
        window.location.href = '/auth/login';
        return;
      }
      setUser(data.session.user);

      // Load profile
      const { data: profileData } = await supabase
        .from('profiles')
        .select('*')
        .eq('id', data.session.user.id)
        .single();

      setConsentOnFile(await hasCurrentConsent(data.session.user.id));

      if (profileData) {
        setProfile(profileData);
        // Only redirect if onboarding is truly completed
        if (profileData.onboarding_completed === true) {
          console.log('Onboarding already completed, redirecting to dashboard');
          window.location.href = '/dashboard';
        }
      }
    };

    checkAuth();
  }, []);

  const handleInputChange = (
    e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>
  ) => {
    setFormData({
      ...formData,
      [e.target.name]: e.target.value,
    });
  };

  const handleContinueCompanyInfo = () => {
    if (!formData.company_name.trim()) {
      toast.error("Inserisci il nome dell'azienda");
      return;
    }
    if (FREE_TEST) {
      handleSkipToTrial();
      return;
    }
    setMainStep(5);
  };

  const handleCheckout = async (
    plan: 'price_monthly' | 'price_yearly',
    founder = false
  ) => {
    if (!user) return;

    setSelectedPlan(founder ? `${plan}_founder` : plan);
    setLoading(true);
    try {
      const res = await fetch('/api/stripe/create-checkout-session', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          userId: user.id,
          email: user.email,
          companyName: formData.company_name,
          priceId: plan,
          offer: founder ? 'founder' : 'trial',
        }),
      });

      const data = await res.json();

      if (!res.ok) {
        toast.error(data.error || 'Non è stato possibile aprire il pagamento');
        return;
      }

      if (data.url) window.location.href = data.url;
    } catch (err: any) {
      console.error('Checkout error:', err);
      toast.error('Si è verificato un errore');
    } finally {
      setLoading(false);
    }
  };

  const handleSkipToTrial = async () => {
    if (!(await handleSaveLegalConsent())) return;
    await finishOnboarding();
  };

  /** Latest privacy policy and terms for the user's country. */
  const loadLatestLegalDocs = async () => {
    const legalDocs = await Promise.all(
      LEGAL_DOCUMENT_TYPES.map(async (type) => {
        const { data } = await supabase
          .from('legal_documents')
          .select('id, version')
          .eq('type', type)
          .eq('country_code', formData.country_code)
          .order('effective_date', { ascending: false })
          .limit(1)
          .single();
        return data ? { type, id: data.id, version: data.version } : null;
      })
    );
    return legalDocs.filter(Boolean) as Array<{
      type: LegalDocumentType;
      id: string;
      version: string;
    }>;
  };

  /** True only when sign-up recorded acceptance of every current document. */
  const hasCurrentConsent = async (userId: string): Promise<boolean> => {
    try {
      const docs = await loadLatestLegalDocs();
      if (docs.length < LEGAL_DOCUMENT_TYPES.length) return false;
      const { data, error } = await supabase
        .from('legal_acceptances')
        .select('document_id')
        .eq('user_id', userId)
        .in(
          'document_id',
          docs.map((doc) => doc.id)
        );
      if (error || !data) return false;
      const accepted = new Set(data.map((row) => row.document_id));
      return docs.every((doc) => accepted.has(doc.id));
    } catch {
      return false;
    }
  };

  /** False when the consent was not recorded: the user must not move on. */
  const handleSaveLegalConsent = async (): Promise<boolean> => {
    if (consentOnFile) return true;
    try {
      const legalDocs = await Promise.all(
        LEGAL_DOCUMENT_TYPES.map(async (type) => {
          const { data } = await supabase
            .from('legal_documents')
            .select('id, version')
            .eq('type', type)
            .eq('country_code', formData.country_code)
            .order('effective_date', { ascending: false })
            .limit(1)
            .single();
          return data ? { type, id: data.id, version: data.version } : null;
        })
      );

      const validDocs = legalDocs.filter(Boolean) as Array<{
        type: LegalDocumentType;
        id: string;
        version: string;
      }>;

      if (validDocs.length === 0) {
        console.warn('No legal documents found, skipping consent save');
        return true;
      }

      const {
        data: { user: currentUser },
      } = await supabase.auth.getUser();
      if (!currentUser) return false;

      const acceptances = validDocs.map((doc) => ({
        user_id: currentUser.id,
        document_id: doc.id,
        document_version: doc.version,
      }));

      const { error } = await supabase.from('legal_acceptances').insert(acceptances);
      if (error) throw error;
      return true;
    } catch (err) {
      console.error('Error saving legal consent:', err);
      toast.error('Non è stato possibile salvare i consensi. Riprova.');
      return false;
    }
  };

  const finishOnboarding = async () => {
    setLoading(true);
    try {
      const { error } = await supabase
        .from('profiles')
        .update({
          company_name: formData.company_name,
          vat_number: formData.vat_number,
          country_code: formData.country_code,
          language: formData.language,
          onboarding_completed: true,
        })
        .eq('id', user.id);

      if (error) throw error;

      await setLanguage(formData.language);
      // No automatic redirect: step 6 explains where to find the phone app.
      setMainStep(6);
    } catch (err: any) {
      console.error('Finish onboarding error:', err);
      toast.error('Non è stato possibile completare la configurazione');
    } finally {
      setLoading(false);
    }
  };

  // Step 1: Welcome
  if (mainStep === 1) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-slate-900 to-slate-800 flex items-center justify-center p-6">
        <div className="max-w-lg w-full bg-white/10 backdrop-blur rounded-2xl p-8 text-white text-center">
          <div className="text-6xl mb-6" />
          <h1 className="text-4xl font-bold mb-4">Benvenuto in Mastrovoce</h1>
          <p className="text-slate-200 mb-8 text-lg">
            Create professional quotes and manage your clients with ease.
          </p>
          <ul className="text-left space-y-3 mb-8 text-slate-300">
            <li className="flex items-center">
              <span className="text-green-400 mr-3 text-xl">✓</span> Preventivi dettati a
              voce
            </li>
            <li className="flex items-center">
              <span className="text-green-400 mr-3 text-xl">✓</span> Pensato per il
              mercato italiano (IVA, fatturazione elettronica)
            </li>
            <li className="flex items-center">
              <span className="text-green-400 mr-3 text-xl">✓</span> Modelli di preventivo
              chiari
            </li>
            <li className="flex items-center">
              <span className="text-green-400 mr-3 text-xl">✓</span> Clienti e preventivi
              al sicuro
            </li>
          </ul>
          <button
            onClick={() => setMainStep(2)}
            className="w-full bg-primary hover:bg-primary-dark text-white font-semibold py-3 px-4 rounded-lg transition"
          >
            Inizia
          </button>
        </div>
      </div>
    );
  }

  // Step 2: Tutorial
  if (mainStep === 2) {
    const current = TUTORIAL_STEPS[tutorialStep];
    return (
      <div className="min-h-screen bg-gradient-to-br from-slate-900 to-slate-800 flex flex-col items-center justify-center p-6">
        <div className="max-w-lg w-full bg-white/10 backdrop-blur rounded-2xl p-8 text-white">
          <div className="flex justify-center gap-2 mb-6">
            {TUTORIAL_STEPS.map((s, i) => (
              <button
                key={s.key}
                onClick={() => setTutorialStep(i)}
                className={`w-10 h-10 rounded-full flex items-center justify-center text-xl transition ${
                  i === tutorialStep ? 'bg-primary' : 'bg-white/20'
                }`}
              >
                {s.icon}
              </button>
            ))}
          </div>
          <h2 className="text-2xl font-bold mb-2">{t(current.title_key)}</h2>
          <p className="text-slate-200 mb-8">{t(current.desc_key)}</p>
          <div className="bg-white/10 rounded-xl h-40 flex items-center justify-center text-6xl mb-8">
            {current.icon}
          </div>
          <div className="flex gap-4">
            {tutorialStep > 0 && (
              <button
                onClick={() => setTutorialStep(tutorialStep - 1)}
                className="flex-1 py-3 px-4 rounded-lg bg-white/20 hover:bg-white/30"
              >
                Indietro
              </button>
            )}
            {tutorialStep < TUTORIAL_STEPS.length - 1 ? (
              <button
                onClick={() => setTutorialStep(tutorialStep + 1)}
                className="flex-1 bg-primary hover:bg-primary-dark text-white font-semibold py-3 rounded-lg transition"
              >
                Avanti
              </button>
            ) : (
              <button
                onClick={() => setMainStep(consentOnFile ? 4 : 3)}
                className="flex-1 bg-primary hover:bg-primary-dark text-white font-semibold py-3 rounded-lg transition"
              >
                Continua
              </button>
            )}
          </div>
        </div>
      </div>
    );
  }

  // Step 3: Legal Consent
  if (mainStep === 3) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-slate-900 to-slate-800 flex items-center justify-center p-6">
        <div className="max-w-lg w-full bg-white/10 backdrop-blur rounded-2xl p-8 text-white">
          <h2 className="text-2xl font-bold mb-2">Accordi Legali</h2>
          <p className="text-slate-300 mb-6">
            Prima di continuare, devi accettare i nostri termini
          </p>

          <div className="space-y-4">
            <label className="flex items-start gap-3">
              <input
                type="checkbox"
                checked={legalConsent.privacy_policy}
                onChange={(e) =>
                  setLegalConsent({ ...legalConsent, privacy_policy: e.target.checked })
                }
                className="mt-1 w-5 h-5 text-blue-600 bg-white/10 border-white/20 rounded focus:ring-orange-400"
              />
              <span className="text-sm">
                Ho letto e accetto la{' '}
                <a
                  href="/privacy"
                  target="_blank"
                  className="text-orange-300 hover:text-orange-300 underline"
                >
                  Informativa sulla Privacy
                </a>
              </span>
            </label>

            <label className="flex items-start gap-3">
              <input
                type="checkbox"
                checked={legalConsent.terms_of_service}
                onChange={(e) =>
                  setLegalConsent({ ...legalConsent, terms_of_service: e.target.checked })
                }
                className="mt-1 w-5 h-5 text-blue-600 bg-white/10 border-white/20 rounded focus:ring-orange-400"
              />
              <span className="text-sm">
                Ho letto e accetto i{' '}
                <a
                  href="/terms"
                  target="_blank"
                  className="text-orange-300 hover:text-orange-300 underline"
                >
                  Termini di Servizio
                </a>
              </span>
            </label>
          </div>

          <div className="flex gap-4 mt-8">
            <button
              onClick={() => setMainStep(2)}
              className="flex-1 py-3 rounded-lg bg-white/20 hover:bg-white/30 transition"
            >
              Indietro
            </button>
            <button
              onClick={async () => {
                if (!legalConsent.privacy_policy || !legalConsent.terms_of_service) {
                  toast.error('Devi accettare entrambi i documenti legali');
                  return;
                }
                if (!(await handleSaveLegalConsent())) return;
                setMainStep(4);
              }}
              className="flex-1 bg-primary hover:bg-primary-dark text-white font-semibold py-3 rounded-lg transition"
            >
              Continua
            </button>
          </div>
        </div>
      </div>
    );
  }

  // Step 4: Company Info
  if (mainStep === 4) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-slate-900 to-slate-800 flex items-center justify-center p-6">
        <div className="max-w-lg w-full bg-white/10 backdrop-blur rounded-2xl p-8 text-white">
          <h2 className="text-2xl font-bold mb-2">Dati dell&apos;azienda</h2>
          <p className="text-slate-300 mb-6">Servono per intestare i tuoi preventivi.</p>

          <form className="space-y-4">
            <div>
              <label className="block text-sm font-medium mb-1">Nome azienda *</label>
              <input
                type="text"
                name="company_name"
                value={formData.company_name}
                onChange={handleInputChange}
                className="w-full px-4 py-2 bg-white/10 border border-white/20 rounded-lg text-white placeholder-slate-400 focus:outline-none focus:border-orange-400"
                placeholder="Es. Idraulica Rossi"
              />
            </div>

            <div>
              <label className="block text-sm font-medium mb-1">
                Partita IVA (facoltativa)
              </label>
              <input
                type="text"
                name="vat_number"
                value={formData.vat_number}
                onChange={handleInputChange}
                className="w-full px-4 py-2 bg-white/10 border border-white/20 rounded-lg text-white placeholder-slate-400 focus:outline-none focus:border-orange-400"
                placeholder="IT12345678901"
              />
            </div>

            <div>
              <label className="block text-sm font-medium mb-1">Paese</label>
              <div className="w-full px-4 py-2 bg-white/5 border border-white/20 rounded-lg text-slate-300">
                🇮🇹 Italia
              </div>
              <p className="mt-1 text-xs text-slate-400">
                Al momento il servizio è disponibile solo in Italia.
              </p>
            </div>
          </form>

          <div className="flex gap-4 mt-8">
            <button
              onClick={() => setMainStep(consentOnFile ? 2 : 3)}
              className="flex-1 py-3 rounded-lg bg-white/20 hover:bg-white/30 transition"
            >
              Indietro
            </button>
            <button
              onClick={handleContinueCompanyInfo}
              disabled={loading}
              className="flex-1 bg-primary hover:bg-primary-dark text-white font-semibold py-3 rounded-lg transition"
            >
              Avanti
            </button>
          </div>
        </div>
      </div>
    );
  }

  // Step 5: Choose Plan
  if (mainStep === 5) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-slate-900 to-slate-800 flex items-center justify-center p-6">
        <div className="max-w-2xl w-full">
          <h2 className="text-3xl font-bold text-white mb-4 text-center">
            Scegli il piano
          </h2>
          <p className="text-slate-300 text-center mb-8">Puoi disdire quando vuoi.</p>

          <div className="grid md:grid-cols-2 gap-6 mb-8">
            {/* Monthly */}
            <div className="bg-white/10 border border-white/20 rounded-lg p-6 hover:border-orange-400 transition">
              <h3 className="text-xl font-bold text-white mb-2">Mensile</h3>
              <p className="text-4xl font-bold text-orange-300 mb-2">€29,99</p>
              <p className="text-slate-300 text-sm mb-6">
                /mese, disdici quando vuoi. 14 giorni di prova
              </p>
              <button
                onClick={() => handleCheckout('price_monthly')}
                disabled={loading}
                className="w-full bg-primary hover:bg-primary-dark disabled:bg-gray-600 text-white font-semibold py-2 rounded-lg transition"
              >
                {loading && selectedPlan === 'price_monthly'
                  ? 'Apertura pagamento…'
                  : 'Scegli mensile'}
              </button>
            </div>

            {/* Yearly */}
            <div className="bg-gradient-to-br from-blue-600 to-blue-700 border border-orange-400 rounded-lg p-6 relative">
              <div className="absolute top-0 right-0 bg-green-500 text-white px-3 py-1 rounded-bl text-xs font-bold">
                Risparmi 2 mesi
              </div>
              <h3 className="text-xl font-bold text-white mb-2">Annuale</h3>
              <p className="text-4xl font-bold text-white mb-2">€299,99</p>
              <p className="text-blue-100 text-sm mb-6">
                /anno (€25/mese). 14 giorni di prova
              </p>
              <button
                onClick={() => handleCheckout('price_yearly')}
                disabled={loading}
                className="w-full bg-white hover:bg-slate-100 text-blue-600 font-semibold py-2 rounded-lg transition"
              >
                {loading && selectedPlan === 'price_yearly'
                  ? 'Apertura pagamento…'
                  : 'Scegli annuale'}
              </button>
            </div>
          </div>

          <div className="bg-white/10 border border-white/20 rounded-lg p-4 mb-8">
            <p className="text-sm text-slate-300">
              <strong className="text-white">Cosa comprende:</strong> preventivi, clienti,
              listini e dettatura in italiano.
            </p>
          </div>

          {founderSlots !== null && founderSlots > 0 && (
            <div
              className={`rounded-lg border p-4 mb-8 ${chosenFounderOffer() ? 'border-orange-400 bg-orange-500/10' : 'border-white/20 bg-white/10'}`}
            >
              <p className="text-base text-slate-200">
                <strong className="text-white">Oppure il prezzo fondatori</strong>, per i
                primi 50 clienti: €19,99 al mese o €199,99 all&apos;anno, finché resti
                abbonato. Si paga subito, senza prova, con rimborso del primo pagamento
                entro 30 giorni. {founderSlotsText(founderSlots)}
              </p>
              <div className="mt-4 grid gap-3 sm:grid-cols-2">
                <button
                  onClick={() => handleCheckout('price_monthly', true)}
                  disabled={loading}
                  className="min-h-[48px] rounded-lg bg-primary px-4 font-semibold text-white transition hover:bg-primary-dark disabled:bg-gray-600"
                >
                  {loading && selectedPlan === 'price_monthly_founder'
                    ? 'Apertura pagamento…'
                    : 'Fondatori mensile €19,99'}
                </button>
                <button
                  onClick={() => handleCheckout('price_yearly', true)}
                  disabled={loading}
                  className="min-h-[48px] rounded-lg bg-white px-4 font-semibold text-slate-900 transition hover:bg-slate-100 disabled:bg-gray-600"
                >
                  {loading && selectedPlan === 'price_yearly_founder'
                    ? 'Apertura pagamento…'
                    : 'Fondatori annuale €199,99'}
                </button>
              </div>
            </div>
          )}

          <div className="flex gap-4">
            <button
              onClick={() => setMainStep(4)}
              className="flex-1 py-3 rounded-lg bg-white/20 hover:bg-white/30 text-white transition"
            >
              Indietro
            </button>
            <button
              onClick={handleSkipToTrial}
              className="flex-1 bg-slate-600 hover:bg-slate-700 text-white font-semibold py-3 rounded-lg transition"
            >
              Decido più tardi
            </button>
          </div>
          <p className="mt-4 text-base text-slate-300">
            Se decidi più tardi, l&apos;account resta attivo ma la dettatura rimane spenta
            finché non avvii la prova o un abbonamento. Puoi farlo in qualsiasi momento
            dalla pagina Abbonamento del sito.
          </p>
        </div>
      </div>
    );
  }

  // Step 6: Done
  if (mainStep === 6) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-slate-900 to-slate-800 flex items-center justify-center p-6">
        <div className="max-w-lg w-full bg-white/10 backdrop-blur rounded-2xl p-8 text-white text-center">
          <div className="text-6xl mb-6">✅</div>
          <h1 className="text-3xl font-bold mb-4">Tutto pronto</h1>
          <p className="text-slate-200 mb-8">
            {FREE_TEST
              ? 'I tuoi dati sono salvati. Mastrovoce è in versione di test gratuita: attiviamo noi il tuo account, poi puoi preparare i preventivi.'
              : 'Il tuo account è pronto. Puoi iniziare a preparare i tuoi preventivi.'}
          </p>
          <p className="text-slate-200 mb-8">
            In cantiere userai l&apos;app Mastrovoce sul telefono, con lo stesso account.
            {APP_STORE_URL || PLAY_STORE_URL
              ? ' Scaricala da qui:'
              : ' Sarà disponibile su App Store e Google Play: ti avviseremo appena è pubblicata.'}
          </p>
          {APP_STORE_URL || PLAY_STORE_URL ? (
            <div className="mb-8 flex flex-col gap-3">
              {APP_STORE_URL ? (
                <a
                  href={APP_STORE_URL}
                  className="min-h-[48px] rounded-lg bg-white/20 px-4 py-3 font-semibold hover:bg-white/30"
                >
                  Scarica da App Store
                </a>
              ) : null}
              {PLAY_STORE_URL ? (
                <a
                  href={PLAY_STORE_URL}
                  className="min-h-[48px] rounded-lg bg-white/20 px-4 py-3 font-semibold hover:bg-white/30"
                >
                  Scarica da Google Play
                </a>
              ) : null}
            </div>
          ) : null}
          <button
            onClick={() => router.push('/dashboard')}
            className="w-full bg-primary hover:bg-primary-dark text-white font-semibold py-3 px-4 rounded-lg transition"
          >
            Vai ai tuoi lavori
          </button>
        </div>
      </div>
    );
  }

  return null;
}
