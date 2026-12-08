import { inviteLanguage, validLanguageField, type InviteLanguage } from '../_shared/invite-language.ts';

export const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Access-Control-Allow-Headers':
    'authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version',
};

interface DeliveryError { message: string; code?: string; status?: number }
interface Result<T> { data: T; error: DeliveryError | null }
export interface DeliveryInvite {
  id: string;
  invite_token: string;
  parent_email: string;
  status: string;
  expires_at: string;
  player_user_id?: string;
}
export interface DeliveryCaller { id: string; email?: string; email_confirmed_at?: string }
export interface InviteDeliveryDependencies {
  siteUrl: string;
  getCaller(jwt: string): Promise<Result<DeliveryCaller | null>>;
  getRole(jwt: string, userId: string): Promise<Result<string | null>>;
  listInvites(jwt: string): Promise<Result<DeliveryInvite[] | null>>;
  resendInvite(jwt: string, inviteId: string): Promise<Result<DeliveryInvite[] | null>>;
  /** The player's full name, for "Nikos has invited you" (Kostas, 21 Oct). Optional: the email says "Your child" without it. */
  getFirstName?(jwt: string, userId: string): Promise<string | null>;
  sendInvite(email: string, redirectTo: string, playerFirstName: string, language: InviteLanguage): Promise<{ error: DeliveryError | null }>;
  sendMagicLink(email: string, redirectTo: string): Promise<{ error: DeliveryError | null }>;
  /**
   * TRAK-475: save on an existing account who invited them, before the sign-in
   * code goes, because the Magic link template prints only user_metadata.
   * Display only: nothing authorizes on user_metadata.
   */
  labelAccount?(email: string, metadata: InvitedByChild): Promise<void>;
  now?: () => number;
}

export interface InvitedByChild {
  invited_as: 'parent'; invited_by: 'player'; player_first_name: string | null;
  child_first_name: null; academy_name: null; invite_language: InviteLanguage;
}
/**
 * What the sign-in code email needs to say "<child> has invited you to Trak as
 * their parent or guardian": the inviting child, and none of an earlier
 * academy invitation's details, which would name a different child.
 */
export const invitedByChild = (playerFirstName: string, language: InviteLanguage = 'en'): InvitedByChild => ({
  invited_as: 'parent', invited_by: 'player', player_first_name: playerFirstName || null,
  child_first_name: null, academy_name: null, invite_language: language,
});

export const json = (body: Record<string, unknown>, status = 200) => new Response(JSON.stringify(body), {
  status,
  headers: { ...corsHeaders, 'Content-Type': 'application/json' },
});

const active = (invite: DeliveryInvite, now: number) =>
  invite.status === 'pending' && Date.parse(invite.expires_at) > now;

const normalizeEmail = (value: string) => value.trim().toLowerCase();

/** Real request flow, with external clients injected so auth/RPC/email failures
 * can be tested without a Deno runtime or sending any email. */
export async function handleInviteRequest(req: Request, deps: InviteDeliveryDependencies): Promise<Response> {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  if (req.method !== 'POST') return json({ sent: false, error: 'Use POST', reason: 'method_not_allowed' }, 405);

  try {
    const jwt = req.headers.get('Authorization')?.match(/^Bearer\s+(\S+)$/i)?.[1];
    if (!jwt) return json({ sent: false, error: 'Not authenticated' }, 401);
    const { data: caller, error: callerError } = await deps.getCaller(jwt);
    if (callerError || !caller) return json({ sent: false, error: 'Not authenticated' }, 401);
    if (!caller.email?.trim() || !caller.email_confirmed_at) {
      return json({ sent: false, error: 'Verify your email before sending an invitation', reason: 'email_unverified' }, 403);
    }
    const { data: role, error: roleError } = await deps.getRole(jwt, caller.id);
    if (roleError) return json({ sent: false, error: 'Could not verify your player account', detail: roleError.message }, 500);
    if (role !== 'player') return json({ sent: false, error: 'Only players can send parent invitations', reason: 'player_required' }, 403);

    let body: { invite_id?: string; resend?: boolean; parent_email?: string; language?: string };
    try {
      const text = await req.text();
      const value: unknown = text.trim() ? JSON.parse(text) : {};
      if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('Invalid body');
      const input = value as Record<string, unknown>;
      if (Object.keys(input).some(key => key !== 'invite_id' && key !== 'resend' && key !== 'parent_email' && key !== 'language') ||
          !validLanguageField(input.language) ||
          (input.invite_id !== undefined && (typeof input.invite_id !== 'string' ||
            !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(input.invite_id))) ||
          (input.resend !== undefined && typeof input.resend !== 'boolean') ||
          (input.resend === true && !input.invite_id) ||
          (input.parent_email !== undefined && (typeof input.parent_email !== 'string' ||
            input.parent_email.trim() === '' || input.parent_email.length > 320)) ||
          // Kept as two separate request shapes: an explicit resend picks one of the
          // caller's own invites by ID from a list they can already see; a provisioning
          // call narrows by address instead, because it has no ID to pick from and must
          // never fall back to "any of this caller's active invites" — see below.
          (input.parent_email !== undefined && (input.invite_id !== undefined || input.resend !== undefined)))
        throw new Error('Invalid body');
      body = input as typeof body;
    } catch {
      return json({ sent: false, error: 'Use an invitation ID and a boolean resend flag, or a parent_email; not both', reason: 'invalid_request' }, 400);
    }

    // This is a caller-authenticated RPC, never a service-role table lookup.
    // Ignore all foreign-owner rows even if a future RPC regression returns one.
    const { data: rows, error: lookupError } = await deps.listInvites(jwt);
    if (lookupError) return json({ sent: false, error: 'Could not look up the invitation', detail: lookupError.message }, 500);
    const own = (rows ?? []).filter(invite => invite.player_user_id === caller.id);
    const now = deps.now ?? Date.now;
    // parent_email is NEVER a destination — it only narrows which of the caller's
    // OWN already-created invite rows may be selected. A caller with two pending
    // invites for two different children (the duplicate-email-signup shape F-5
    // found) must not have the wrong one picked implicitly; a supplied address
    // that matches none of their own rows finds nothing, never "the next one".
    const wantEmail = body.parent_email !== undefined ? normalizeEmail(body.parent_email) : null;
    const matchesWant = (row: DeliveryInvite) => wantEmail === null || normalizeEmail(row.parent_email) === wantEmail;
    let invite = body.invite_id
      ? own.find(row => row.id === body.invite_id)
      : own.find(row => active(row, now()) && matchesWant(row));
    if (!invite) {
      const relevant = own.filter(matchesWant);
      if (!body.invite_id && relevant.some(row => row.status === 'pending')) {
        return json({ sent: false, reason: 'invite_expired', detail: 'This invitation expired. Resend it to create a new seven-day link.' }, 409);
      }
      if (!body.invite_id && relevant.some(row => row.status === 'accepted')) return json({ sent: false, reason: 'already_accepted' });
      return json({ sent: false, reason: 'no_invite' }, 404);
    }
    if (invite.status === 'accepted') return json({ sent: false, reason: 'already_accepted' });
    if (invite.status !== 'pending') return json({ sent: false, reason: 'invite_unavailable' }, 409);

    if (body.resend) {
      const { data: renewed, error: resendError } = await deps.resendInvite(jwt, invite.id);
      if (resendError) return json({ sent: false, reason: 'resend_rejected', detail: resendError.message }, resendError.code === '42501' ? 403 : 500);
      const refreshed = renewed?.find(row => row.id === invite?.id);
      if (!refreshed) return json({ sent: false, reason: 'resend_rejected', detail: 'The invitation could not be renewed' }, 500);
      invite = refreshed;
      // Acceptance may have raced the initial lookup. The locked resend RPC
      // returns accepted without reopening the invitation in that case.
      if (invite.status === 'accepted') return json({ sent: false, reason: 'already_accepted' });
    }
    if (!active(invite, now())) return json({ sent: false, reason: 'invite_expired', detail: 'Resend this invitation to renew it before emailing.' }, 409);

    // Tokenless email recovery is intentional: Auth redirects may omit tokens.
    // The database matches the verified recipient email, including other children.
    const redirectTo = `${deps.siteUrl.replace(/\/+$/, '')}/parent-invite`;
    // The email names the child who invited them (body only). A failed read
    // must not stop the invitation: it then says "Your child".
    const fullName = await deps.getFirstName?.(jwt, caller.id).catch(() => null);
    const firstName = fullName?.trim().split(/\s+/)[0] ?? '';
    // TRAK-412: the email goes in the language of the screen the child sent it from.
    const language = inviteLanguage(body.language);
    const { error: inviteError } = await deps.sendInvite(invite.parent_email, redirectTo, firstName, language);
    if (!inviteError) return json({ sent: true, via: 'invite', redirectTo });

    const existingAccount = inviteError.code === 'email_exists' || inviteError.code === 'user_already_exists' ||
      /already.*registered|already.*exists|already been registered/i.test(inviteError.message);
    if (!existingAccount) return json({ sent: false, reason: 'invite_rejected', detail: inviteError.message, redirectTo }, 502);

    // The first provider request may be slow. Do not start a second delivery
    // from that old snapshot after acceptance, expiry or another resend. This
    // fresh caller-scoped check cannot cancel email already dispatched, nor
    // make the database check and external provider request atomic.
    const { data: currentRows, error: currentError } = await deps.listInvites(jwt);
    if (currentError) return json({ sent: false, reason: 'invite_lookup_failed', detail: currentError.message }, 500);
    const current = currentRows?.find(row => row.id === invite.id && row.player_user_id === caller.id);
    if (!current) return json({ sent: false, reason: 'no_invite' }, 404);
    if (current.status === 'accepted') return json({ sent: false, reason: 'already_accepted' });
    if (current.status !== 'pending') return json({ sent: false, reason: 'invite_unavailable' }, 409);
    if (!active(current, now())) return json({ sent: false, reason: 'invite_expired', detail: 'Resend this invitation to renew it before emailing.' }, 409);
    if (current.invite_token !== invite.invite_token || current.parent_email !== invite.parent_email ||
        Date.parse(current.expires_at) !== Date.parse(invite.expires_at)) {
      return json({ sent: false, reason: 'invite_changed', detail: 'The invitation changed while sending. Refresh its status before retrying.' }, 409);
    }

    // A failed write still sends the code, with the template's plain wording.
    await deps.labelAccount?.(current.parent_email, invitedByChild(firstName, language)).catch(() => {});
    const { error: magicError } = await deps.sendMagicLink(current.parent_email, redirectTo);
    if (magicError) return json({ sent: false, reason: 'magic_link_rejected', detail: magicError.message, redirectTo }, 502);
    return json({ sent: true, via: 'magic_link', reason: 'already_registered', redirectTo });
  } catch (error) {
    return json({ sent: false, error: 'Could not send the email', detail: error instanceof Error ? error.message : String(error) }, 500);
  }
}
