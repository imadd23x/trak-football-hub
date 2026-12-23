-- TRAK-1008 (Imad, 23 Dec): a draft stays editable after its start time.
--
-- TRAK-230 (20261021030000) fixed an event's details once it had started, so
-- what families were told doesn't change after kick-off. It also fixed drafts,
-- which families never saw: a draft that clashed with another event and had
-- passed its start could neither be published (the clash) nor moved (this
-- lock), only deleted. Now a draft changes freely; once published, the rule
-- is as before. Publishing a started draft still works, as the rehearsal
-- needs (S7).

CREATE OR REPLACE FUNCTION trak_private.refuse_started_event_change()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $fn$
BEGIN
  IF current_user <> 'authenticated' THEN
    RETURN NULL;
  END IF;
  -- A draft told families nothing (TRAK-1008).
  IF NOT OLD.published THEN
    RETURN NULL;
  END IF;
  IF (OLD.starts_at + (CASE WHEN OLD.start_time IS NULL THEN interval '1 day' ELSE interval '0' END)) > now() THEN
    RETURN NULL;
  END IF;
  IF (to_jsonb(NEW) - 'updated_at' - 'sequence') = (to_jsonb(OLD) - 'updated_at' - 'sequence') THEN
    RETURN NULL;
  END IF;
  RAISE EXCEPTION 'This event has started, so it can''t be changed. Use its register or match log instead.'
    USING ERRCODE = 'P0001';
END;
$fn$;
REVOKE ALL ON FUNCTION trak_private.refuse_started_event_change() FROM PUBLIC, anon, authenticated;
