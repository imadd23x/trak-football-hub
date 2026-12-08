import { describe, expect, it, vi } from 'vitest';
import {
  GUARDIAN_INVITE_WINDOW_MS,
  handleRosterInviteRequest,
  invitedElsewhereWithin,
  keyValues,
  sameSecret,
  type RosterInviteDependencies,
  type RosterInviteTarget,
} from '../../supabase/functions/send-roster-invites/handler';

// TRAK-11 phase 3: the operator (service key) invites a roster child's
// guardians; a guardian (their JWT) has the child invited after consenting.
// Who may be emailed is decided by roster_invite_targets() in SQL; these tests
// pin how the handler authenticates, delivers, records and reports.

const rosterChildId = '98a00000-0000-0000-0000-000000000070';
const guardianId = '98a00000-0000-0000-0000-000000000020';
// TRAK-9 (30 Sep TRAK-24 run): the operator authenticates with a new-style
// secret key on the apikey header, never a legacy JWT (Supabase's migration
// guide; the legacy keys stop working at the end of 2026).
const SECRET_KEY = 'sb_secret_operator-test-key';
const OTHER_SECRET_KEY = 'sb_secret_second-named-key';
const PUBLISHABLE_KEY = 'sb_publishable_browser-test-key';

const guardianTarget: RosterInviteTarget = { kind: 'guardian', email: 'g@family.trakfootball.com', first_name: 'Ana', academy: 'Invite FC' };
const childTarget: RosterInviteTarget = { kind: 'child', email: 'ana@family.trakfootball.com', first_name: 'Ana', academy: 'Invite FC' };

function dependencies(targets: RosterInviteTarget[] = [guardianTarget]) {
  return {
    siteUrl: 'https://trakfootball.test/',
    secretKeys: [SECRET_KEY, OTHER_SECRET_KEY],
    getCaller: vi.fn<RosterInviteDependencies['getCaller']>().mockResolvedValue({
      data: { id: guardianId, email: 'g@family.trakfootball.com', email_confirmed_at: '2026-09-26T00:00:00Z' }, error: null,
    }),
    getTargets: vi.fn<RosterInviteDependencies['getTargets']>().mockResolvedValue({ data: targets, error: null }),
    markSent: vi.fn<RosterInviteDependencies['markSent']>().mockResolvedValue({ error: null }),
    sendInvite: vi.fn<RosterInviteDependencies['sendInvite']>().mockResolvedValue({ error: null }),
    sendMagicLink: vi.fn<RosterInviteDependencies['sendMagicLink']>().mockResolvedValue({ error: null }),
    recentGuardianInvite: vi.fn<RosterInviteDependencies['recentGuardianInvite']>().mockResolvedValue({ data: false, error: null }),
  };
}

// A browser call (supabase.functions.invoke): the session on Authorization,
// the publishable key on apikey.
function request(body: unknown = { roster_child_id: rosterChildId }, token: string | null = 'guardian-session',
  apikey: string | null = PUBLISHABLE_KEY) {
  const headers: Record<string, string> = {};
  if (token) headers.Authorization = `Bearer ${token}`;
  if (apikey) headers.apikey = apikey;
  return new Request('https://edge.example.test/send-roster-invites', { method: 'POST', headers, body: JSON.stringify(body) });
}
// The operator's loader call: the secret key on apikey only.
const operator = (body?: unknown) => request(body, null, SECRET_KEY);

describe('send-roster-invites', () => {
  it('lets the operator invite the guardians, to parent onboarding, and records each delivery', async () => {
    const deps = dependencies();
    const res = await handleRosterInviteRequest(operator(), deps);
    expect(res.status).toBe(200);
    expect(deps.getCaller).not.toHaveBeenCalled();
    expect(deps.getTargets).toHaveBeenCalledWith(rosterChildId, null, false);
    expect(deps.sendInvite).toHaveBeenCalledWith('g@family.trakfootball.com', 'https://trakfootball.test/onboarding/parent',
      { invited_as: 'parent', child_first_name: 'Ana', academy_name: 'Invite FC', invite_language: 'en' });
    expect(deps.markSent).toHaveBeenCalledWith(rosterChildId, guardianTarget);
    expect(await res.json()).toEqual({ sent: 1, failed: 0, results: [{ kind: 'guardian', sent: true, via: 'invite' }] });
  });

  it('asks SQL for the child as this guardian, and sends the child to player onboarding', async () => {
    const deps = dependencies([childTarget]);
    const res = await handleRosterInviteRequest(request(), deps);
    expect(res.status).toBe(200);
    expect(deps.getTargets).toHaveBeenCalledWith(rosterChildId, guardianId, false);
    expect(deps.sendInvite).toHaveBeenCalledWith('ana@family.trakfootball.com', 'https://trakfootball.test/onboarding/player',
      { invited_as: 'player', child_first_name: 'Ana', academy_name: 'Invite FC', invite_language: 'en' });
  });

  it.each(['not_guardian', 'consent_required'])('refuses a guardian SQL refuses (%s) and sends nothing', async (reason) => {
    const deps = dependencies();
    deps.getTargets.mockResolvedValue({ data: null, error: { code: '42501', message: reason } });
    const res = await handleRosterInviteRequest(request(), deps);
    expect(res.status).toBe(403);
    expect(await res.json()).toMatchObject({ sent: 0, reason });
    expect(deps.sendInvite).not.toHaveBeenCalled();
    expect(deps.markSent).not.toHaveBeenCalled();
  });

  it('refuses a missing session, an unverified email and a bad body before asking SQL', async () => {
    const deps = dependencies();
    expect((await handleRosterInviteRequest(request(undefined, null), deps)).status).toBe(401);
    deps.getCaller.mockResolvedValueOnce({ data: null, error: { message: 'bad jwt' } });
    expect((await handleRosterInviteRequest(request(), deps)).status).toBe(401);
    deps.getCaller.mockResolvedValueOnce({ data: { id: guardianId, email: 'g@family.trakfootball.com' }, error: null });
    expect((await handleRosterInviteRequest(request(), deps)).status).toBe(403);
    expect((await handleRosterInviteRequest(request({ roster_child_id: 'not-a-uuid' }), deps)).status).toBe(400);
    expect((await handleRosterInviteRequest(request({ roster_child_id: rosterChildId, email: 'x@y.z' }), deps)).status).toBe(400);
    expect(deps.getTargets).not.toHaveBeenCalled();
  });

  // TRAK-118 (run 5): a guardian adding a second child got a bare sign-in
  // code. The fallback carries this child's details, as the invitation does.
  it('sends an existing account a magic link instead, naming this child and academy', async () => {
    const deps = dependencies();
    deps.sendInvite.mockResolvedValue({ error: { message: 'A user with this email address has already been registered', code: 'email_exists' } });
    const res = await handleRosterInviteRequest(operator(), deps);
    expect(deps.sendMagicLink).toHaveBeenCalledWith('g@family.trakfootball.com', 'https://trakfootball.test/onboarding/parent',
      { invited_as: 'parent', child_first_name: 'Ana', academy_name: 'Invite FC', invite_language: 'en' });
    expect(await res.json()).toMatchObject({ sent: 1, results: [{ kind: 'guardian', sent: true, via: 'magic_link' }] });
  });

  it('reports a failed delivery without the address, records nothing for it, and keeps going', async () => {
    const second: RosterInviteTarget = { ...guardianTarget, email: 'g2@family.trakfootball.com' };
    const deps = dependencies([guardianTarget, second]);
    deps.sendInvite.mockResolvedValueOnce({ error: { message: 'SMTP refused g@family.trakfootball.com', status: 500 } });
    const res = await handleRosterInviteRequest(operator(), deps);
    expect(res.status).toBe(502);
    const body = await res.json();
    expect(body).toEqual({ sent: 1, failed: 1, results: [
      { kind: 'guardian', sent: false, reason: 'delivery_failed' },
      { kind: 'guardian', sent: true, via: 'invite' },
    ] });
    expect(JSON.stringify(body)).not.toMatch(/@/);
    expect(deps.markSent).toHaveBeenCalledTimes(1);
    expect(deps.markSent).toHaveBeenCalledWith(rosterChildId, second);
  });

  it('says so when there is nobody left to invite', async () => {
    const res = await handleRosterInviteRequest(request(), dependencies([]));
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ sent: 0, failed: 0, results: [], reason: 'nothing_to_send' });
  });

  describe('the operator is a secret key on apikey; anyone else is a verified user session (TRAK-9)', () => {
    // What Auth answers when asked for the user behind something that isn't a
    // session: on 30 Sep, a legacy service_role key got exactly this.
    const NOT_A_USER = { data: null, error: { message: 'invalid claim: missing sub claim', status: 403 } };

    it('treats a secret key on apikey, with no Authorization, as the operator', async () => {
      const deps = dependencies();
      const res = await handleRosterInviteRequest(operator(), deps);
      expect(res.status).toBe(200);
      expect(deps.getCaller).not.toHaveBeenCalled();
      expect(deps.getTargets).toHaveBeenCalledWith(rosterChildId, null, false);
    });

    it('accepts any of the named secret keys', async () => {
      const deps = dependencies();
      const res = await handleRosterInviteRequest(request(undefined, null, OTHER_SECRET_KEY), deps);
      expect(res.status).toBe(200);
      expect(deps.getTargets).toHaveBeenCalledWith(rosterChildId, null, false);
    });

    it.each([
      ['a wrong secret key on apikey', request(undefined, null, 'sb_secret_not-this-project')],
      ["the legacy service_role key on Authorization (30 Sep's call)", request(undefined, 'eyJ.legacy-service-role.jwt', null)],
      ['the secret key on Authorization instead of apikey', request(undefined, SECRET_KEY, PUBLISHABLE_KEY)],
      ['no headers at all', request(undefined, null, null)],
    ])('refuses %s with 401 and sends nothing', async (_what, req) => {
      const deps = dependencies();
      deps.getCaller.mockResolvedValue(NOT_A_USER);
      const res = await handleRosterInviteRequest(req, deps);
      expect(res.status).toBe(401);
      expect(deps.getTargets).not.toHaveBeenCalled();
      expect(deps.sendInvite).not.toHaveBeenCalled();
      expect(deps.markSent).not.toHaveBeenCalled();
    });

    it('keeps a guardian session with the publishable key on the guardian path', async () => {
      const deps = dependencies();
      const res = await handleRosterInviteRequest(request(), deps);
      expect(res.status).toBe(200);
      expect(deps.getCaller).toHaveBeenCalledWith('guardian-session');
      expect(deps.getTargets).toHaveBeenCalledWith(rosterChildId, guardianId, false);
    });

    it('reads the secret keys out of the JSON the runtime provides, and nothing else', () => {
      expect(keyValues('{"default":"sb_secret_a","loader":"sb_secret_b"}')).toEqual(['sb_secret_a', 'sb_secret_b']);
      expect(keyValues('{"default":"sb_secret_a","bad":7,"empty":""}')).toEqual(['sb_secret_a']);
      expect(keyValues('not json')).toEqual([]);
      expect(keyValues(undefined)).toEqual([]);
      expect(keyValues('["sb_secret_a"]')).toEqual([]);
    });
  });

  it('compares the service key in full', () => {
    expect(sameSecret('abc', 'abc')).toBe(true);
    expect(sameSecret('abc', 'abd')).toBe(false);
    expect(sameSecret('abc', 'abcd')).toBe(false);
    expect(sameSecret('', 'abc')).toBe(false);
  });
});

// TRAK-91 (Imad, 1 Oct): "never re-send" is opt-in on the server. The loader's
// --reinvite sends only_uninvited: true so a guardian who already has an
// invitation isn't emailed again; only the operator may ask for it.
describe('only_uninvited (TRAK-91)', () => {
  it('passes the operator\'s only_uninvited to SQL', async () => {
    const deps = dependencies();
    const res = await handleRosterInviteRequest(operator({ roster_child_id: rosterChildId, only_uninvited: true }), deps);
    expect(res.status).toBe(200);
    expect(deps.getTargets).toHaveBeenCalledWith(rosterChildId, null, true);
  });

  it('CONTROL without it the operator call is unchanged: every unsigned guardian', async () => {
    const deps = dependencies();
    await handleRosterInviteRequest(operator({ roster_child_id: rosterChildId }), deps);
    await handleRosterInviteRequest(operator({ roster_child_id: rosterChildId, only_uninvited: false }), deps);
    expect(deps.getTargets.mock.calls).toEqual([[rosterChildId, null, false], [rosterChildId, null, false]]);
  });

  it('refuses it from a guardian session, before asking SQL', async () => {
    const deps = dependencies();
    const res = await handleRosterInviteRequest(request({ roster_child_id: rosterChildId, only_uninvited: true }), deps);
    expect(res.status).toBe(400);
    expect(deps.getTargets).not.toHaveBeenCalled();
    expect(deps.sendInvite).not.toHaveBeenCalled();
  });

  it.each([
    ['a non-boolean value', { roster_child_id: rosterChildId, only_uninvited: 'yes' }],
    ['an unknown key', { roster_child_id: rosterChildId, only_uninvited: true, resend: true }],
    ['no roster child', { only_uninvited: true }],
  ])('refuses %s from the operator', async (_what, body) => {
    const deps = dependencies();
    expect((await handleRosterInviteRequest(operator(body), deps)).status).toBe(400);
    expect(deps.getTargets).not.toHaveBeenCalled();
  });
});

// TRAK-97 (1 Oct TRAK-24 run): Supabase keeps one pending token per user, so a
// second /invite for the same guardian (one per sibling) killed the first
// email's link: 403 "One-time token not found", 6 attempts. One working
// invitation per guardian: if another of their roster rows was invited within
// the link's lifetime, this child's row is marked invited and no email goes.
describe('one working invitation per guardian with several children (TRAK-97)', () => {
  const SIBLING = '98a00000-0000-0000-0000-000000000071';
  const NOW = Date.parse('2026-10-01T12:32:27Z');

  describe('invitedElsewhereWithin', () => {
    it.each([
      ['a sibling row invited 3 s ago', [{ roster_child_id: SIBLING, invited_at: '2026-10-01T12:32:24Z' }], true],
      ['a sibling row invited 2 h ago (its link has expired)', [{ roster_child_id: SIBLING, invited_at: '2026-10-01T10:32:27Z' }], false],
      ['only this child\'s own row', [{ roster_child_id: rosterChildId, invited_at: '2026-10-01T12:32:24Z' }], false],
      ['a sibling row never invited', [{ roster_child_id: SIBLING, invited_at: null }], false],
      ['a sibling row with an unreadable time', [{ roster_child_id: SIBLING, invited_at: 'not a date' }], false],
    ])('%s', (_what, rows, expected) => {
      expect(invitedElsewhereWithin(rows, rosterChildId, NOW, GUARDIAN_INVITE_WINDOW_MS)).toBe(expected);
    });

    it('uses a one-hour window, Supabase\'s default link lifetime', () => {
      expect(GUARDIAN_INVITE_WINDOW_MS).toBe(60 * 60 * 1000);
    });
  });

  it('marks the row invited and sends no second email when the guardian has a fresh invitation', async () => {
    const deps = dependencies();
    deps.recentGuardianInvite.mockResolvedValue({ data: true, error: null });
    const res = await handleRosterInviteRequest(operator(), deps);
    expect(res.status).toBe(200);
    expect(deps.recentGuardianInvite).toHaveBeenCalledWith(rosterChildId, 'g@family.trakfootball.com');
    expect(deps.sendInvite).not.toHaveBeenCalled();
    expect(deps.sendMagicLink).not.toHaveBeenCalled();
    expect(deps.markSent).toHaveBeenCalledWith(rosterChildId, guardianTarget);
    expect(await res.json()).toEqual({ sent: 0, failed: 0, results: [{ kind: 'guardian', sent: false, reason: 'guardian_invite_pending' }] });
  });

  it('sends nothing and says it failed when it cannot tell whether an invitation is pending', async () => {
    const deps = dependencies();
    deps.recentGuardianInvite.mockResolvedValue({ data: false, error: { message: 'synthetic outage' } });
    const res = await handleRosterInviteRequest(operator(), deps);
    expect(res.status).toBe(502);
    expect(deps.sendInvite).not.toHaveBeenCalled();
    expect(deps.markSent).not.toHaveBeenCalled();
    expect(await res.json()).toEqual({ sent: 0, failed: 1, results: [{ kind: 'guardian', sent: false, reason: 'delivery_failed' }] });
  });

  it('never holds back a child\'s invitation (the guardian path)', async () => {
    const deps = dependencies([childTarget]);
    deps.recentGuardianInvite.mockResolvedValue({ data: true, error: null });
    const res = await handleRosterInviteRequest(request(), deps);
    expect(res.status).toBe(200);
    expect(deps.recentGuardianInvite).not.toHaveBeenCalled();
    expect(deps.sendInvite).toHaveBeenCalledTimes(1);
  });

  // The 1 Oct sequence against a fake roster: the loader calls once per
  // sibling, seconds apart, and markSent stamps each row as Postgres would.
  it('replays 1 Oct: two siblings, one guardian, one email; a deliberate resend hours later still goes', async () => {
    let now = NOW;
    const rows: { roster_child_id: string; email: string; invited_at: string | null }[] = [
      { roster_child_id: rosterChildId, email: 'g@family.trakfootball.com', invited_at: null },
      { roster_child_id: SIBLING, email: 'g@family.trakfootball.com', invited_at: null },
    ];
    const deps = dependencies();
    deps.recentGuardianInvite.mockImplementation(async (childId, email) => ({
      data: invitedElsewhereWithin(rows.filter(r => r.email === email), childId, now, GUARDIAN_INVITE_WINDOW_MS), error: null }));
    deps.markSent.mockImplementation(async (childId, target) => {
      rows.filter(r => r.roster_child_id === childId && r.email === target.email).forEach(r => { r.invited_at = new Date(now).toISOString(); });
      return { error: null };
    });
    const send = (childId: string) => handleRosterInviteRequest(operator({ roster_child_id: childId }), deps);

    expect((await (await send(rosterChildId)).json()).sent).toBe(1);
    now += 3_000;
    expect(await (await send(SIBLING)).json()).toMatchObject({ sent: 0, failed: 0, results: [{ reason: 'guardian_invite_pending' }] });
    expect(deps.sendInvite).toHaveBeenCalledTimes(1);
    expect(rows.every(r => r.invited_at !== null)).toBe(true);

    // Two hours later the links have expired; the operator resends both on purpose.
    now += 2 * 60 * 60 * 1000;
    expect((await (await send(rosterChildId)).json()).sent).toBe(1);
    now += 3_000;
    expect((await (await send(SIBLING)).json()).results).toEqual([{ kind: 'guardian', sent: false, reason: 'guardian_invite_pending' }]);
    expect(deps.sendInvite).toHaveBeenCalledTimes(2);
  });
});

// TRAK-94 (Tarek's P3 on #204): load-roster refuses a reserved test address
// and a placeholder before it sends (TRAK-93), but this function emailed
// whatever roster_invite_targets() returned. Any other caller, and the
// guardian-session path that invites the child, skipped the check. Now the
// function refuses them too, with the same rule (scripts/synthetic-domain.mjs).
describe('never emails a test or placeholder address (TRAK-94)', () => {
  const real: RosterInviteTarget = { ...guardianTarget, email: 'real.guardian@family.trakfootball.com' };
  const reserved: RosterInviteTarget = { ...guardianTarget, email: 'parent.sami@rehearsal.trak.test' };
  const placeholder: RosterInviteTarget = { ...childTarget, email: 'YOURNAME+ana@gmail.com' };

  it('skips a .test and a YOURNAME+ target, marks neither, and still sends the real one (CONTROL)', async () => {
    const deps = dependencies([reserved, real, placeholder]);
    const res = await handleRosterInviteRequest(operator(), deps);
    expect(deps.sendInvite).toHaveBeenCalledTimes(1);
    expect(deps.sendInvite.mock.calls[0][0]).toBe('real.guardian@family.trakfootball.com');
    expect(deps.sendMagicLink).not.toHaveBeenCalled();
    expect(deps.markSent).toHaveBeenCalledTimes(1);
    expect(deps.markSent).toHaveBeenCalledWith(rosterChildId, real);
    // Not asked whether a fresh invitation exists: it would never be sent anyway.
    expect(deps.recentGuardianInvite).toHaveBeenCalledTimes(1);
    const body = await res.json();
    expect(body).toEqual({
      sent: 1, failed: 2, results: [
        { kind: 'guardian', sent: false, reason: 'unmailable_address' },
        { kind: 'guardian', sent: true, via: 'invite' },
        { kind: 'child', sent: false, reason: 'unmailable_address' },
      ],
    });
    // A skipped address is a failed invitation: load-roster tells the operator it didn't go.
    expect(res.status).toBe(502);
    expect(JSON.stringify(body)).not.toMatch(/@/);
  });

  it('refuses the child on the guardian-session path too', async () => {
    const deps = dependencies([placeholder]);
    const res = await handleRosterInviteRequest(request(), deps);
    expect(deps.sendInvite).not.toHaveBeenCalled();
    expect(deps.markSent).not.toHaveBeenCalled();
    expect(await res.json()).toMatchObject({ sent: 0, failed: 1 })
  });
});
