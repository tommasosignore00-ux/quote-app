import { render, screen } from '@testing-library/react';
import DashboardLayout from '@/app/dashboard/layout';
import SubscriptionPage from '@/app/dashboard/subscription/page';

const subscription = { loading: false, hasAccess: false, profile: null as unknown };
const path = '/dashboard/subscription';

jest.mock('@/lib/useSubscription', () => ({ useSubscription: () => subscription }));
jest.mock('next/navigation', () => ({
  useRouter: () => ({ push: jest.fn(), replace: jest.fn() }),
  usePathname: () => path,
}));
jest.mock('@/lib/supabase', () => ({
  supabase: {
    // Never answers: the redirects of the layout are not part of this test.
    auth: { getSession: () => new Promise(() => {}), signOut: jest.fn() },
  },
}));
jest.mock('@/components/LegalConsentPopup', () => () => null);
jest.mock('@/components/QuoteAcceptedPopup', () => () => null);

function open() {
  return render(
    <DashboardLayout>
      <SubscriptionPage />
    </DashboardLayout>
  );
}

describe('free test phase', () => {
  it('tells an account not activated yet to wait, without prices or menu', () => {
    subscription.hasAccess = false;
    const { container } = open();
    expect(screen.getByText('Account in attesa di attivazione')).toBeTruthy();
    expect(container.textContent).not.toContain('€');
    expect(screen.queryByRole('navigation')).toBeNull();
  });

  it('shows an active account no prices and no payment link in the menu', () => {
    subscription.hasAccess = true;
    const { container } = open();
    expect(screen.getByText('Il tuo account è attivo')).toBeTruthy();
    expect(container.textContent).not.toContain('€');
    expect(container.querySelector('a[href="/dashboard/subscription"]')).toBeNull();
    expect(screen.getByRole('navigation')).toBeTruthy();
    // Not finished: "Connetti" does nothing, and the invoice file has made-up company data.
    expect(container.querySelector('a[href="/dashboard/integrazioni"]')).toBeNull();
    expect(container.querySelector('a[href="/dashboard/fatture"]')).toBeNull();
  });
});
