// TRAK-11 phase 3: roster invitations through Supabase Auth, as in
// send-parent-invite (a new-account invite, or a magic link for an existing
// account). The service-role client reads the roster only through
// roster_invite_targets(), after the handler has identified the caller.
import { serve } from 'https://deno.land/std@0.168.0/http/server.ts';
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.45.0';
import {
  corsHeaders, forAcademySignIn, GUARDIAN_INVITE_WINDOW_MS, handleRosterInviteRequest, invitedElsewhereWithin, json, keyValues,
} from './handler.ts';
import { inviteLanguage } from '../_shared/invite-language.ts';

serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  try {
    const url = Deno.env.get('SUPABASE_URL');
    // TRAK-9: the new API keys, not the legacy service_role/anon JWTs (which
    // stop working at the end of 2026). Each variable is a JSON object keyed
    // by name; the clients use the key named "default", and any secret key
    // the project holds identifies the operator.
    const secretRaw = Deno.env.get('SUPABASE_SECRET_KEYS');
    const publishableRaw = Deno.env.get('SUPABASE_PUBLISHABLE_KEYS');
    const secretKey = secretRaw ? (JSON.parse(secretRaw) as Record<string, string>).default : undefined;
    const publishableKey = publishableRaw ? (JSON.parse(publishableRaw) as Record<string, string>).default : undefined;
    const siteUrl = Deno.env.get('SITE_URL') ?? 'https://trakfootball.com';
    if (!url || !secretKey || !publishableKey) {
      console.error('send-roster-invites: email credentials are not configured');
      return json({ sent: 0, error: 'Email is not configured yet' }, 500);
    }

    const clientOptions = { auth: { persistSession: false, autoRefreshToken: false } };
    const admin = createClient(url, secretKey, clientOptions);
    const publicAuth = createClient(url, publishableKey, clientOptions);

    const response = await handleRosterInviteRequest(req, {
      siteUrl,
      secretKeys: keyValues(secretRaw),
      async getCaller(jwt) {
        const { data, error } = await admin.auth.getUser(jwt);
        return { data: data.user, error };
      },
      async getTargets(rosterChildId, guardianId, onlyUninvited) {
        return await admin.rpc('roster_invite_targets', {
          p_roster_child_id: rosterChildId, p_guardian_user_id: guardianId, p_only_uninvited: onlyUninvited });
      },
      async markSent(rosterChildId, target) {
        return await admin.rpc('mark_roster_invite_sent', { p_roster_child_id: rosterChildId, p_kind: target.kind, p_email: target.email });
      },
      async sendInvite(email, redirectTo, data) {
        return await admin.auth.admin.inviteUserByEmail(email, { redirectTo, data });
      },
      async recentGuardianInvite(rosterChildId, email) {
        // The service key reads the roster directly; no address leaves this function.
        const { data, error } = await admin.from('roster_guardians')
          .select('roster_child_id, invited_at').eq('email', email).is('parent_user_id', null).not('invited_at', 'is', null);
        if (error) return { data: false, error };
        return { data: invitedElsewhereWithin(data ?? [], rosterChildId, Date.now(), GUARDIAN_INVITE_WINDOW_MS), error: null };
      },
      async academyLanguage(rosterChildId) {
        const { data } = await admin.from('roster_children')
          .select('organizations(language)').eq('id', rosterChildId).maybeSingle();
        const org = (data as { organizations?: { language?: unknown } | null } | null)?.organizations;
        return inviteLanguage(org?.language);
      },
      async sendMagicLink(email, redirectTo, data) {
        // TRAK-118: the Magic Link template can only print the account's
        // user_metadata, so put this child's details there first (Auth merges
        // the keys). Display only: nothing authorizes on user_metadata. A
        // failed write still sends the email, with the template's plain wording.
        // ponytail: one page of 1,000 accounts; page through when prod passes that.
        const { data: page } = await admin.auth.admin.listUsers({ perPage: 1000 });
        const account = page?.users.find(user => user.email?.toLowerCase() === email.toLowerCase());
        if (account) await admin.auth.admin.updateUserById(account.id, { user_metadata: forAcademySignIn(data) });
        else console.warn('send-roster-invites: existing account not found for the sign-in email');
        return await publicAuth.auth.signInWithOtp({ email, options: { emailRedirectTo: redirectTo, shouldCreateUser: false } });
      },
    });
    // Counts only: no addresses or provider messages, which may contain them.
    const outcome = await response.clone().json();
    console.info('send-roster-invites: outcome', { status: response.status, sent: outcome.sent, failed: outcome.failed, reason: outcome.reason });
    return response;
  } catch {
    console.error('send-roster-invites: delivery initialization failed');
    return json({ sent: 0, error: 'Email delivery is unavailable. Please try again later.' }, 500);
  }
});
