# Subjects for the Supabase Auth emails

Paste each line, whole, into the subject box of its template (Supabase -> Authentication -> Emails).
TRAK-412: an email asked from a Greek screen gets the Greek subject; everyone else gets the English one, as before.
Supabase refuses a subject over its length limit (Kostas, 8 Dec), so the subject checks only the screen's language
(the link back ends ?lang=el), not the account's: every page asks with ?lang since #989. An invitation's link carries
its token, so it never matches: an invitation follows its own note instead (below).

- Reset password:
  `{{ if eq .RedirectTo "https://trakfootball.com/reset-password?lang=el" }}Επαναφορά κωδικού πρόσβασης{{ else }}Reset your password{{ end }}`
- Magic link:
  `{{ if or (eq .RedirectTo "https://trakfootball.com/parent-invite?lang=el") (eq (printf "%v" .Data.invite_language) "el") }}Σύνδεση στο Trak{{ else }}Sign in to Trak{{ end }}`
- Invite user:
  `{{ if eq (printf "%v" .Data.invite_language) "el" }}Πρόσκληση στο Trak{{ else }}You're invited to Trak{{ end }}`
- Confirm signup: unchanged (`Confirm your Trak account`). Nobody has a language yet when it is sent.

Invitations (8 Dec): the function that sends one notes invite_language on the login, el or en: the language of the
screen it was sent from, or for the academy's own invitations the academy's language. So the Invite user subject, and
the Magic link subject of an invitation to an existing account, follow that note.
