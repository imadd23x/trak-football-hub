# Subjects for the Supabase Auth emails

Paste each line, whole, into the subject box of its template (Supabase -> Authentication -> Emails).
TRAK-412: an account whose language is Greek gets the Greek subject; everyone else gets the English one, as before.

- Reset password:
  `{{ if eq (printf "%v" .Data.language) "el" }}Επαναφορά κωδικού πρόσβασης{{ else }}Reset your password{{ end }}`
- Magic link:
  `{{ if and (eq (printf "%v" .Data.language) "el") (ne (printf "%v" .Data.invited_by) "player") (not .Data.child_first_name) }}Σύνδεση στο Trak{{ else }}Sign in to Trak{{ end }}`
- Confirm signup and Invite user: unchanged (`Confirm your Trak account`, and the invitation's own subject). Nobody has
  a language yet when these are sent.
