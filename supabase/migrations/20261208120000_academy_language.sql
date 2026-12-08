-- TRAK-412 (Languages 7/8): the language of an academy's invitation emails.
--
-- When the academy loads its roster, the operator's call to send-roster-invites
-- emails each guardian. Nobody has picked a language on a screen yet, so the
-- academy's language decides: Greek for the Athens academies, English for the
-- rest. Invitations a child or guardian sends from the app follow their own
-- screen instead. Display only: nothing authorizes on it.
ALTER TABLE public.organizations
  ADD COLUMN language text NOT NULL DEFAULT 'en'
    CONSTRAINT organizations_language_supported CHECK (language IN ('en', 'el'));
COMMENT ON COLUMN public.organizations.language IS
  'TRAK-412. The language of the academy''s own invitation emails (en or el).';

UPDATE public.organizations SET language = 'el' WHERE time_zone = 'Europe/Athens';
