/**
 * TRAK-412: the language an invitation email is written in, saved on the login
 * as invite_language for the Invite user and Magic link templates to read. A
 * separate key from language (the account's own pick), which it never changes.
 * Anything but Greek is English, so an old app that sends nothing gets English.
 */
export type InviteLanguage = 'en' | 'el';
export const inviteLanguage = (value: unknown): InviteLanguage => value === 'el' ? 'el' : 'en';
/** An optional request field: absent, or a short string (unknown values mean English). */
export const validLanguageField = (value: unknown) =>
  value === undefined || (typeof value === 'string' && value.length <= 10);
