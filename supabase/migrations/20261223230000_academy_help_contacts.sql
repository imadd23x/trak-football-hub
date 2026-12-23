-- TRAK-1001 (Play It Right, new content 6/12, index TRAK-995; DB19): Ask for help says who to call. Each academy gets a
-- safeguarding contact and a local helpline, a name and a phone each. A player reads their own academy's through one
-- function, with the local emergency numbers; nobody reads the table or writes it from the app.
-- The real names and numbers are never in this repository, which is public: they are entered by hand, from a secret, by
-- .github/workflows/help-contacts.yml, until the academy admin area edits them.
--   way back (run once on a throwaway database, 23 Dec):
--   DROP FUNCTION public.my_help_contacts();
--   DROP FUNCTION trak_private.set_academy_help_contacts(jsonb);
--   DROP TABLE public.academy_help_contacts;

CREATE TABLE public.academy_help_contacts (
  organization_id uuid PRIMARY KEY REFERENCES public.organizations(id) ON DELETE CASCADE,
  contact_name text CHECK (char_length(contact_name) BETWEEN 1 AND 80),
  contact_phone text CHECK (contact_phone ~ '^\+?[0-9][0-9 ]{1,18}[0-9]$'),
  helpline_name text CHECK (char_length(helpline_name) BETWEEN 1 AND 80),
  helpline_phone text CHECK (helpline_phone ~ '^\+?[0-9][0-9 ]{1,18}[0-9]$'),
  updated_at timestamptz NOT NULL DEFAULT now(),
  -- Never a name nobody can call, or a number that says nothing.
  CONSTRAINT academy_help_contacts_contact_whole CHECK ((contact_name IS NULL) = (contact_phone IS NULL)),
  CONSTRAINT academy_help_contacts_helpline_whole CHECK ((helpline_name IS NULL) = (helpline_phone IS NULL))
);
COMMENT ON TABLE public.academy_help_contacts IS
  'TRAK-1001: who an academy''s players can call: its safeguarding contact and a local helpline. Read only through my_help_contacts(); written only by the operator.';
ALTER TABLE public.academy_help_contacts ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.academy_help_contacts FROM PUBLIC, anon, authenticated;

-- [{"academy": id, "contact_name", "contact_phone", "helpline_name", "helpline_phone"}, …]: each academy named is
-- replaced whole, the others stay.
CREATE FUNCTION trak_private.set_academy_help_contacts(p_contacts jsonb)
RETURNS integer
LANGUAGE sql SET search_path = '' AS $$
 WITH entered AS (
  INSERT INTO public.academy_help_contacts AS c (organization_id, contact_name, contact_phone, helpline_name, helpline_phone)
  SELECT r.academy, nullif(btrim(r.contact_name), ''), nullif(btrim(r.contact_phone), ''),
    nullif(btrim(r.helpline_name), ''), nullif(btrim(r.helpline_phone), '')
  FROM jsonb_to_recordset(p_contacts) r(academy uuid, contact_name text, contact_phone text, helpline_name text, helpline_phone text)
  ON CONFLICT (organization_id) DO UPDATE SET contact_name = EXCLUDED.contact_name, contact_phone = EXCLUDED.contact_phone,
    helpline_name = EXCLUDED.helpline_name, helpline_phone = EXCLUDED.helpline_phone, updated_at = now()
  RETURNING 1)
 SELECT count(*)::integer FROM entered
$$;
COMMENT ON FUNCTION trak_private.set_academy_help_contacts(jsonb) IS
  'TRAK-1001: the operator enters academies'' help contacts; returns how many. No app role may call it.';
REVOKE ALL ON FUNCTION trak_private.set_academy_help_contacts(jsonb) FROM PUBLIC, anon, authenticated, service_role;

-- One row for a player on a roster, whatever is on file. A coach who left doesn't take the academy's contact with them,
-- and consent plays no part: it may be the very thing they need help with.
-- The emergency numbers are each country's own: 112 across the EU; in the UAE 999 is the police and 998 the ambulance.
CREATE FUNCTION public.my_help_contacts()
RETURNS TABLE (contact_name text, contact_phone text, helpline_name text, helpline_phone text, emergency_phone text, ambulance_phone text)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
 SELECT c.contact_name, c.contact_phone, c.helpline_name, c.helpline_phone,
  CASE o.time_zone WHEN 'Asia/Dubai' THEN '999' WHEN 'Europe/Athens' THEN '112' WHEN 'Europe/Madrid' THEN '112' WHEN 'Europe/Lisbon' THEN '112' END,
  CASE o.time_zone WHEN 'Asia/Dubai' THEN '998' WHEN 'Europe/Athens' THEN '112' WHEN 'Europe/Madrid' THEN '112' WHEN 'Europe/Lisbon' THEN '112' END
 FROM public.squad_players sp
 JOIN public.organizations o ON o.id = sp.organization_id
 LEFT JOIN public.academy_help_contacts c ON c.organization_id = o.id
 WHERE sp.linked_player_id = (SELECT auth.uid())
 ORDER BY (sp.status = 'coach_departed'), sp.created_at DESC
 LIMIT 1
$$;
COMMENT ON FUNCTION public.my_help_contacts() IS
  'TRAK-1001: the calling player''s own academy''s safeguarding contact and helpline (null when none is on file), with the local emergency and ambulance numbers. No row for anyone else.';
REVOKE ALL ON FUNCTION public.my_help_contacts() FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.my_help_contacts() TO authenticated;
