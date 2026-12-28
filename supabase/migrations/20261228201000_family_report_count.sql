-- TRAK-1043 (Imad, 28 Dec): "Keep the family count on day 49." The pilot's one count about families: how many were
-- given their child's report within seven days of report day.
--
-- The server hands a guardian the report when they open it (open_family_report()), and for the pilot academy's report
-- day it notes, once, that this child's family was given it. The note holds the report and the child's squad row and
-- nothing else: no time, no guardian, no device, no second visit. A player's own reading is never noted.
--
--   * Only for the academy in pilot_config, and only on the pilot's report day and the six days after it. With no
--     academy set there, nothing is noted.
--   * Trak reads only the total (pilot_family_reports()), from day 49 when it can no longer change. No role can read
--     the notes.
--   * They are deleted 14 days after that count, by a daily job, and a child's at once when consent is withdrawn.
--     The 14 days are proposed: the lawyer confirms the period.

CREATE TABLE trak_private.family_report_notes (
  evaluation_id uuid NOT NULL,
  squad_player_id uuid NOT NULL,
  PRIMARY KEY (evaluation_id, squad_player_id),
  FOREIGN KEY (evaluation_id, squad_player_id) REFERENCES public.report_for_family (evaluation_id, squad_player_id) ON DELETE CASCADE
);
ALTER TABLE trak_private.family_report_notes ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE trak_private.family_report_notes FROM PUBLIC, anon, authenticated, service_role;
COMMENT ON TABLE trak_private.family_report_notes IS
  'TRAK-1043: this child''s family was given this report. No time, no guardian. Read only as a total, by pilot_family_reports(); deleted 21 days after report day.';

-- The pilot's reports: the pilot academy's, on the report day that closes its weeks (day 42 of six) or up to a week
-- late, for children who count (synthetic ones only in a rehearsal) and whose consent is in place.
CREATE FUNCTION trak_private.pilot_family_report_list()
RETURNS TABLE (evaluation_id uuid, squad_player_id uuid, report_day date, today date)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT r.evaluation_id, r.squad_player_id, e.due_on, (now() AT TIME ZONE trak_private.academy_time_zone(c.org_id))::date
  FROM public.pilot_config c
  JOIN public.report_for_family r ON true
  JOIN public.season_evaluations e ON e.id = r.evaluation_id
  JOIN public.squad_players sp ON sp.id = r.squad_player_id
  WHERE c.id AND c.org_id IS NOT NULL
    AND e.due_on - c.starts_on BETWEEN (c.weeks - 1) * 7 AND c.weeks * 7 + 6
    AND sp.linked_player_id IS NOT NULL
    AND sp.coach_user_id IN (SELECT p.coach_user_id FROM public.pilot_coach_ids() p)
    AND public.pilot_counts_user(sp.linked_player_id)
    AND NOT public.player_consent_required(sp.linked_player_id);
$$;
REVOKE ALL ON FUNCTION trak_private.pilot_family_report_list() FROM PUBLIC, anon, authenticated, service_role;

-- ── A guardian opens a report ───────────────────────────────────────────────
-- The report of `p_child` for that report day, from the parents' copy, to a guardian who may read it; no row otherwise.
CREATE FUNCTION public.open_family_report(p_child uuid, p_evaluation_id uuid)
RETURNS TABLE (evaluation_id uuid, sent_at timestamptz, report jsonb, note text)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
 v_row public.report_for_family%ROWTYPE;
BEGIN
 SELECT r.* INTO v_row
 FROM public.report_for_family r JOIN public.squad_players sp ON sp.id = r.squad_player_id
 WHERE r.evaluation_id = p_evaluation_id AND sp.linked_player_id = p_child
   AND p_child <> (SELECT auth.uid())
   AND trak_private.family_reads_report(sp.id, true);
 IF NOT FOUND THEN RETURN; END IF;

 INSERT INTO trak_private.family_report_notes (evaluation_id, squad_player_id)
 SELECT l.evaluation_id, l.squad_player_id FROM trak_private.pilot_family_report_list() l
 WHERE l.evaluation_id = v_row.evaluation_id AND l.squad_player_id = v_row.squad_player_id
   AND l.today BETWEEN l.report_day AND l.report_day + 6
 ON CONFLICT DO NOTHING;

 RETURN QUERY SELECT v_row.evaluation_id, v_row.sent_at, v_row.report, v_row.note;
END $$;
REVOKE ALL ON FUNCTION public.open_family_report(uuid, uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.open_family_report(uuid, uuid) TO authenticated;
COMMENT ON FUNCTION public.open_family_report(uuid, uuid) IS
  'TRAK-1043: hands a guardian their child''s sent report when they open it, and for the pilot''s report day notes once that the family was given it.';

-- ── The total ───────────────────────────────────────────────────────────────
-- Day 49's count, from the seventh day after report day until the notes are deleted. Earlier it has no row, so nobody
-- can watch the families one by one; later it has none either, so a deleted note never reads as an unread report.
CREATE FUNCTION public.pilot_family_reports()
RETURNS TABLE (report_day date, reports_sent bigint, families_given bigint, pct numeric)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT l.report_day, count(*), count(n.evaluation_id), round(100.0 * count(n.evaluation_id) / count(*), 1)
  FROM trak_private.pilot_family_report_list() l
  LEFT JOIN trak_private.family_report_notes n ON n.evaluation_id = l.evaluation_id AND n.squad_player_id = l.squad_player_id
  WHERE l.today BETWEEN l.report_day + 7 AND l.report_day + 20
  GROUP BY l.report_day;
$$;
REVOKE ALL ON FUNCTION public.pilot_family_reports() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.pilot_family_reports() TO service_role;
COMMENT ON FUNCTION public.pilot_family_reports() IS
  'Day 49 (TRAK-1043): SELECT * FROM pilot_family_reports(); The squad''s total of families given their child''s report. Rows only from 7 to 20 days after report day.';

-- ── Deletion ────────────────────────────────────────────────────────────────
-- Consent withdrawn, or no longer enough: the child's notes go in the same transaction. Another guardian's approval
-- still standing keeps them, as it keeps the report readable.
CREATE FUNCTION trak_private.family_report_notes_follow_consent()
RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
 IF NEW.player_user_id IS NOT NULL AND public.player_consent_required(NEW.player_user_id) THEN
  DELETE FROM trak_private.family_report_notes n USING public.squad_players sp
   WHERE sp.id = n.squad_player_id AND sp.linked_player_id = NEW.player_user_id;
 END IF;
 RETURN NULL;
END $$;
REVOKE ALL ON FUNCTION trak_private.family_report_notes_follow_consent() FROM PUBLIC, anon, authenticated, service_role;
CREATE TRIGGER trg_family_report_notes_follow_consent AFTER INSERT OR UPDATE ON public.parental_consents
  FOR EACH ROW EXECUTE FUNCTION trak_private.family_report_notes_follow_consent();
CREATE TRIGGER trg_family_report_notes_follow_consent AFTER INSERT OR UPDATE ON public.player_own_consents
  FOR EACH ROW EXECUTE FUNCTION trak_private.family_report_notes_follow_consent();

CREATE FUNCTION trak_private.delete_old_family_report_notes()
RETURNS void
LANGUAGE sql SECURITY DEFINER SET search_path = '' AS $$
  DELETE FROM trak_private.family_report_notes n USING public.season_evaluations e
   WHERE e.id = n.evaluation_id AND e.due_on + 21 <= current_date;
$$;
REVOKE ALL ON FUNCTION trak_private.delete_old_family_report_notes() FROM PUBLIC, anon, authenticated, service_role;

DO $do$
BEGIN
 -- As 20261011110000: only where the scheduler exists, so a disposable database applies this without it.
 IF EXISTS (SELECT 1 FROM pg_available_extensions WHERE name = 'pg_cron') THEN
  CREATE EXTENSION IF NOT EXISTS pg_cron WITH SCHEMA pg_catalog;
  EXECUTE $sql$SELECT cron.schedule('trak-family-report-notes-cleanup', '27 3 * * *',
   'SELECT trak_private.delete_old_family_report_notes()')$sql$;
 END IF;
END $do$;
