# Subjects for the Supabase Auth emails

Paste each line, whole, into the subject box of its template (Supabase -> Authentication -> Emails).
TRAK-412: an email asked from a Greek screen gets the Greek subject; everyone else gets the English one, as before.
Supabase refuses a subject over its length limit (Kostas, 8 Dec), so the subject checks only the screen's language
(the link back ends ?lang=el), not the account's: every page asks with ?lang since #989. An invitation's link carries
its token, so it never matches and its subject stays English.

- Reset password:
  `{{ if eq .RedirectTo "https://trakfootball.com/reset-password?lang=el" }}Επαναφορά κωδικού πρόσβασης{{ else }}Reset your password{{ end }}`
- Magic link:
  `{{ if eq .RedirectTo "https://trakfootball.com/parent-invite?lang=el" }}Σύνδεση στο Trak{{ else }}Sign in to Trak{{ end }}`
- Confirm signup and Invite user: unchanged (`Confirm your Trak account`, and the invitation's own subject). Nobody has
  a language yet when these are sent.
