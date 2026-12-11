/**
 * @jest-environment node
 */
import { POST } from '@/app/api/auth/register/route';

const signUp = jest.fn();

jest.mock('@supabase/supabase-js', () => ({
  createClient: () => ({ auth: { signUp: (...args: unknown[]) => signUp(...args) } }),
}));

jest.mock('@/lib/rate-limit', () => ({
  rateLimitAuth: jest.fn().mockResolvedValue({ success: true, headers: {} }),
}));

const insert = jest.fn();

jest.mock('@/lib/supabase-server', () => ({
  supabaseAdmin: {
    from: (table: string) => {
      const filters: string[] = [];
      const query = {
        update: () => query,
        select: () => query,
        order: () => query,
        limit: () => query,
        eq: (_column: string, value: string) => {
          filters.push(value);
          return query;
        },
        maybeSingle: async () => ({ data: { id: `${filters[0]}-id`, version: '1.1' } }),
        insert: async (row: unknown) => {
          insert(table, row);
          return { error: null };
        },
      };
      return query;
    },
  },
}));

function request(body: unknown) {
  return new Request('http://localhost/api/auth/register', {
    method: 'POST',
    body: JSON.stringify(body),
    headers: { 'Content-Type': 'application/json' },
  });
}

const valid = {
  email: 'test@example.com',
  password: 'password123',
  legalConsent: { privacy: true, terms: true },
};

describe('POST /api/auth/register', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('returns 400 if email or password is missing', async () => {
    const response = await POST(request({ email: '' }));
    expect(response.status).toBe(400);
  });

  it.each([
    ['nothing', undefined],
    ['only privacy', { privacy: true, terms: false }],
    ['only terms', { privacy: false, terms: true }],
  ])('refuses the registration with %s accepted', async (_name, legalConsent) => {
    const response = await POST(request({ ...valid, legalConsent }));
    expect(response.status).toBe(400);
    expect((await response.json()).error).toContain('Privacy e Termini');
    expect(signUp).not.toHaveBeenCalled();
  });

  it('records the current version of both documents', async () => {
    signUp.mockResolvedValue({
      data: { user: { id: 'test-uuid', identities: [{ id: 'identity' }] } },
      error: null,
    });
    await POST(request(valid));
    expect(insert.mock.calls).toEqual(
      ['privacy_policy', 'terms_of_service'].map((type) => [
        'legal_acceptances',
        { user_id: 'test-uuid', document_id: `${type}-id`, document_version: '1.1' },
      ])
    );
  });

  it('asks for email verification and does not pre-confirm the address', async () => {
    signUp.mockResolvedValue({
      data: { user: { id: 'test-uuid', identities: [{ id: 'identity' }] } },
      error: null,
    });
    const response = await POST(request(valid));
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ ok: true, verificationRequired: true });
    expect(signUp.mock.calls[0][0]).not.toHaveProperty('email_confirm');
  });

  it('gives the same answer for an address already registered', async () => {
    signUp.mockResolvedValue({
      data: { user: { id: 'x', identities: [] } },
      error: null,
    });
    const response = await POST(request(valid));
    expect(await response.json()).toEqual({ ok: true, verificationRequired: true });
  });

  it('does not expose provider errors', async () => {
    signUp.mockResolvedValue({
      data: { user: null },
      error: { status: 500, message: 'db detail' },
    });
    const response = await POST(request(valid));
    expect(JSON.stringify(await response.json())).not.toContain('db detail');
  });
});
