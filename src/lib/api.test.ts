import { createAccounts, resetPassword } from './api';

const h = vi.hoisted(() => ({ getSession: vi.fn() }));
vi.mock('./supabase', () => ({ supabase: { auth: { getSession: h.getSession }, rpc: vi.fn() } }));

const reply = (ok: boolean, body: unknown) => Promise.resolve({ ok, json: () => Promise.resolve(body) } as Response);
beforeEach(() => { h.getSession.mockResolvedValue({ data: { session: { access_token: 'tok123' } } }); });
afterEach(() => vi.unstubAllGlobals());

describe('account service calls', () => {
  it('sends the signed-in token, never a secret key', async () => {
    const fetchMock = vi.fn().mockReturnValue(reply(true, { results: [{ name: 'Amina', username: 'amina.noor42', password: 'pw', ok: true }] }));
    vi.stubGlobal('fetch', fetchMock);
    const out = await createAccounts('learner', 's1', [{ name: 'Amina', grade: 6 }]);
    expect(out[0].username).toBe('amina.noor42');
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe('https://qtbzxvmgassoooueaius.supabase.co/functions/v1/swift-task');
    expect(init.headers.Authorization).toBe('Bearer tok123');
    expect(JSON.parse(init.body)).toEqual({ action: 'create', role: 'learner', school_id: 's1', people: [{ name: 'Amina', grade: 6 }] });
    expect(JSON.stringify(init)).not.toMatch(/service_role/);
  });
  it('returns the new password after a reset', async () => {
    vi.stubGlobal('fetch', vi.fn().mockReturnValue(reply(true, { password: 'newpass123' })));
    expect(await resetPassword('u1')).toBe('newpass123');
  });
  it('throws the server message when the service refuses', async () => {
    vi.stubGlobal('fetch', vi.fn().mockReturnValue(reply(false, { error: 'You cannot reset this account.' })));
    await expect(resetPassword('u1')).rejects.toThrow('You cannot reset this account.');
  });
  it('explains a missing function when the reply is not JSON', async () => {
    vi.stubGlobal('fetch', vi.fn().mockReturnValue(Promise.resolve({ ok: false, json: () => Promise.reject(new Error('not json')) } as unknown as Response)));
    await expect(createAccounts('tutor', null, [{ name: 'X' }])).rejects.toThrow(/function deployed/);
  });
});
