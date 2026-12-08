// Supabase Auth delivers new-account invites and existing-account magic links.
// Reads and renewal use the caller's JWT; the service role only sends email.
import { serve } from 'https://deno.land/std@0.168.0/http/server.ts';
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.45.0';
import { corsHeaders, handleInviteRequest, json } from './handler.ts';

const defaultKey = (raw: string | undefined): string | undefined => {
  try { return (JSON.parse(raw ?? '') as Record<string, string>).default || undefined; } catch { return undefined; }
};

serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  try {
    const url = Deno.env.get('SUPABASE_URL');
    // TRAK-96: the new API keys, not the legacy service_role/anon JWTs (which
    // stop working at the end of 2026). Each variable is a JSON object keyed by
    // name; the clients use the key named "default", as send-roster-invites does.
    const serviceRole = defaultKey(Deno.env.get('SUPABASE_SECRET_KEYS'));
    const anonKey = defaultKey(Deno.env.get('SUPABASE_PUBLISHABLE_KEYS'));
    const siteUrl = Deno.env.get('SITE_URL') ?? 'https://trakfootball.com';
    if (!url || !serviceRole || !anonKey) {
      console.error('send-parent-invite: email credentials are not configured');
      return json({ sent: false, error: 'Email is not configured yet' }, 500);
    }

    const clientOptions = { auth: { persistSession: false, autoRefreshToken: false } };
    const callerClient = (jwt: string) => createClient(url, anonKey, {
      ...clientOptions, global: { headers: { Authorization: `Bearer ${jwt}` } },
    });
    const admin = createClient(url, serviceRole, clientOptions);
    const publicAuth = createClient(url, anonKey, clientOptions);

    const response = await handleInviteRequest(req, {
      siteUrl,
      async getCaller(jwt) {
        const { data, error } = await callerClient(jwt).auth.getUser(jwt);
        return { data: data.user, error };
      },
      async getRole(jwt, userId) {
        const { data, error } = await callerClient(jwt).from('profiles').select('role').eq('user_id', userId).maybeSingle();
        return { data: data?.role ?? null, error };
      },
      async listInvites(jwt) {
        return await callerClient(jwt).rpc('get_player_invites_for_current_user');
      },
      async resendInvite(jwt, inviteId) {
        return await callerClient(jwt).rpc('resend_parent_invite', { p_invite_id: inviteId });
      },
      async getFirstName(jwt, userId) {
        const { data } = await callerClient(jwt).from('profiles').select('full_name').eq('user_id', userId).maybeSingle();
        return data?.full_name ?? null;
      },
      // invited_by: 'player' picks invite-parent.html's "<name> has invited you" version.
      async sendInvite(email, redirectTo, playerFirstName, language) {
        return await admin.auth.admin.inviteUserByEmail(email, {
          redirectTo, data: { invited_as: 'parent', invited_by: 'player', player_first_name: playerFirstName, invite_language: language },
        });
      },
      async labelAccount(email, metadata) {
        // ponytail: one page of 1,000 accounts, as send-roster-invites; page through when prod passes that.
        const { data: page } = await admin.auth.admin.listUsers({ perPage: 1000 });
        const account = page?.users.find(user => user.email?.toLowerCase() === email.toLowerCase());
        if (account) await admin.auth.admin.updateUserById(account.id, { user_metadata: metadata });
        else console.warn('send-parent-invite: existing account not found for the sign-in email');
      },
      async sendMagicLink(email, redirectTo) {
        return await publicAuth.auth.signInWithOtp({ email, options: { emailRedirectTo: redirectTo, shouldCreateUser: false } });
      },
    });
    // Keep operational outcomes visible without storing parent emails or provider
    // messages that may contain them. The authenticated caller gets error detail.
    const outcome = await response.clone().json();
    console.info('send-parent-invite: outcome', { status: response.status, sent: outcome.sent, reason: outcome.reason, via: outcome.via });
    return response;
  } catch {
    console.error('send-parent-invite: delivery initialization failed');
    return json({ sent: false, error: 'Email delivery is unavailable. Please try again later.' }, 500);
  }
});
