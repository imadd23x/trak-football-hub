-- TRAK-818 (IDP 8/27, spec docs/superpowers/specs/2026-12-14-idp-v7-design.md): the player's self-reflection.
-- Before each report day the player looks back: a word for each open objective, what went best, what was hard (and
-- why), and what they want to work on next, or for U12 and under, where they want to play. A player joining a squad
-- answers the same three questions once, with no objectives and no report day. What a player writes reaches the
-- player and their coach only (parents and teammates never), is in the player's export, and goes with the account.
--
-- A self-reflection is keyed by the report day, not by season_evaluations: that row is only written when the coach
-- sends the reports, and the player answers in the week before.

CREATE TABLE public.player_reflections (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  squad_player_id uuid NOT NULL REFERENCES public.squad_players(id) ON DELETE CASCADE,
  -- The report day it looks back to; NULL: the questions on joining the squad.
  report_day date,
  -- [{objective_id, word}], word one of not_yet, some_progress, on_track, met; [] on joining.
  objectives jsonb NOT NULL DEFAULT '[]' CHECK (jsonb_typeof(objectives) = 'array'),
  best text[] NOT NULL CHECK (cardinality(best) BETWEEN 1 AND 3),
  hard text[] NOT NULL CHECK (cardinality(hard) BETWEEN 1 AND 3),
  hard_why text CHECK (hard_why = btrim(hard_why) AND char_length(hard_why) BETWEEN 1 AND 280),
  -- What to work on next (13 and over), or where to play next (U12 and under): one of the two.
  next_title text CHECK (next_title = btrim(next_title) AND char_length(next_title) BETWEEN 1 AND 120),
  next_band text CHECK (next_band IN ('technical', 'tactical', 'physical', 'attitude')),
  next_position text CHECK (next_position IN ('Goalkeeper', 'Defender', 'Midfielder', 'Attacker')),
  sent_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT player_reflections_next_with_band CHECK ((next_title IS NULL) = (next_band IS NULL)),
  CONSTRAINT player_reflections_one_next CHECK ((next_title IS NULL) <> (next_position IS NULL)),
  CONSTRAINT player_reflections_once UNIQUE NULLS NOT DISTINCT (squad_player_id, report_day)
);
COMMENT ON TABLE public.player_reflections IS
  'TRAK-818: a player''s self-reflection before a report day, or their answers on joining a squad (report_day NULL). The player and their coach read it; written only by send_reflection().';

REVOKE ALL ON TABLE public.player_reflections FROM PUBLIC, anon, authenticated;
GRANT SELECT ON TABLE public.player_reflections TO authenticated;
ALTER TABLE public.player_reflections ENABLE ROW LEVEL SECURITY;
CREATE POLICY "The player and their coach read a self-reflection" ON public.player_reflections
  FOR SELECT TO authenticated
  USING (trak_private.family_reads_report(squad_player_id, false)
    OR (public.is_coach() AND public.squad_player_is_mine(squad_player_id)));

-- The player's own choice of objective. Still two open at a time (player_objectives_two_open).
ALTER TABLE public.player_objectives
  DROP CONSTRAINT player_objectives_source_check,
  ADD CONSTRAINT player_objectives_source_check CHECK (source IN ('library', 'own', 'player'));

-- One to three answers, each a trimmed line of 1 to 40 characters, each once; NULL when the list is not that.
CREATE FUNCTION trak_private.reflection_list(p jsonb) RETURNS text[]
LANGUAGE sql IMMUTABLE SET search_path = '' AS $$
  SELECT CASE WHEN jsonb_typeof(p) = 'array' AND jsonb_array_length(p) BETWEEN 1 AND 3
    AND NOT EXISTS (SELECT 1 FROM jsonb_array_elements(p) e
      WHERE jsonb_typeof(e) <> 'string' OR e #>> '{}' <> btrim(e #>> '{}') OR char_length(e #>> '{}') NOT BETWEEN 1 AND 40)
    AND (SELECT count(DISTINCT lower(e #>> '{}')) FROM jsonb_array_elements(p) e) = jsonb_array_length(p)
   THEN ARRAY(SELECT e #>> '{}' FROM jsonb_array_elements(p) e) END
$$;
REVOKE ALL ON FUNCTION trak_private.reflection_list(jsonb) FROM PUBLIC, anon, authenticated;

-- The player sends their self-reflection for a report day (p_report_day), or their answers on joining (NULL).
-- p_answers: {objectives: [{objective_id, word}], best: [..], hard: [..], why?, next?: {title, band}, where?}.
-- Once per report day, and once on joining. Sending closes the Remind task.
CREATE FUNCTION public.send_reflection(p_squad_player_id uuid, p_report_day date, p_answers jsonb)
RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
 v_sp public.squad_players%ROWTYPE;
 v_a jsonb := coalesce(p_answers, '{}'::jsonb);
 v_best text[] := trak_private.reflection_list(v_a -> 'best');
 v_hard text[] := trak_private.reflection_list(v_a -> 'hard');
 v_id uuid;
BEGIN
 SELECT * INTO v_sp FROM public.squad_players sp WHERE sp.id = p_squad_player_id;
 IF (SELECT auth.uid()) IS NULL OR v_sp.id IS NULL OR v_sp.linked_player_id IS DISTINCT FROM (SELECT auth.uid()) OR v_sp.status <> 'active' THEN
  RAISE EXCEPTION 'Only the player sends their own self-reflection' USING ERRCODE = '42501';
 END IF;
 IF NOT EXISTS (SELECT 1 FROM public.academy_features f WHERE f.organization_id = v_sp.organization_id AND f.feature = 'idp') THEN
  RAISE EXCEPTION 'Self-reflections are switched off for your academy' USING ERRCODE = '42501';
 END IF;
 IF public.player_consent_required(v_sp.linked_player_id) THEN
  RAISE EXCEPTION 'Waiting for consent: nothing is recorded about this player yet' USING ERRCODE = '42501';
 END IF;
 IF p_report_day IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.season_plans pl
     WHERE pl.coach_user_id = v_sp.coach_user_id AND pl.squad = btrim(v_sp.age_group) AND pl.shared_at IS NOT NULL
       AND p_report_day BETWEEN pl.starts_on AND pl.ends_on) THEN
  RAISE EXCEPTION 'That is not a report day of your squad''s season' USING ERRCODE = '22023';
 END IF;
 -- A word for each open objective the player has been given, each once; none on joining.
 IF jsonb_typeof(v_a -> 'objectives') IS DISTINCT FROM 'array'
   OR EXISTS (SELECT 1 FROM jsonb_array_elements(v_a -> 'objectives') e
     WHERE jsonb_typeof(e) <> 'object' OR coalesce(e ->> 'word', '') NOT IN ('not_yet', 'some_progress', 'on_track', 'met'))
   OR (SELECT array_agg(e ->> 'objective_id' ORDER BY e ->> 'objective_id') FROM jsonb_array_elements(v_a -> 'objectives') e)
     IS DISTINCT FROM (SELECT array_agg(po.id::text ORDER BY po.id::text) FROM public.player_objectives po
       WHERE p_report_day IS NOT NULL AND po.squad_player_id = v_sp.id AND po.status = 'open' AND po.shared_at IS NOT NULL) THEN
  RAISE EXCEPTION 'Say a word for each of your objectives' USING ERRCODE = '22023';
 END IF;
 IF v_best IS NULL OR v_hard IS NULL THEN
  RAISE EXCEPTION 'Pick one to three things for each question, each once' USING ERRCODE = '22023';
 END IF;
 IF (v_a ? 'why' AND jsonb_typeof(v_a -> 'why') NOT IN ('string', 'null'))
   OR (jsonb_typeof(v_a -> 'next') IS NOT DISTINCT FROM 'object') = (jsonb_typeof(v_a -> 'where') IS NOT DISTINCT FROM 'string') THEN
  RAISE EXCEPTION 'Say what to work on next, or where to play next' USING ERRCODE = '22023';
 END IF;

 INSERT INTO public.player_reflections (squad_player_id, report_day, objectives, best, hard, hard_why, next_title, next_band, next_position)
 VALUES (v_sp.id, p_report_day, v_a -> 'objectives', v_best, v_hard, nullif(v_a ->> 'why', ''),
   v_a -> 'next' ->> 'title', v_a -> 'next' ->> 'band', v_a ->> 'where')
 RETURNING id INTO v_id;
 UPDATE public.trak_tasks SET status = 'closed'
  WHERE source_type = 'reflection' AND squad_player_id = v_sp.id AND source_fingerprint = p_report_day::text AND status = 'open';
 RETURN v_id;
END $$;
REVOKE ALL ON FUNCTION public.send_reflection(uuid, date, jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.send_reflection(uuid, date, jsonb) TO authenticated;

-- Remind: the coach asks the squad's players who haven't sent their self-reflection for a report day. One task each,
-- in the app (no email), which sending closes. Returns how many were asked now.
CREATE UNIQUE INDEX trak_tasks_reflection_idx ON public.trak_tasks (squad_player_id, source_fingerprint) WHERE source_type = 'reflection';
CREATE FUNCTION public.remind_reflections(p_squad text, p_report_day date)
RETURNS integer
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
 v_org uuid := public.my_coach_organization_id();
 v_squad text := btrim(coalesce(p_squad, ''));
 v_count integer;
BEGIN
 IF (SELECT auth.uid()) IS NULL OR NOT public.is_coach() OR v_org IS NULL THEN
  RAISE EXCEPTION 'Only a coach reminds their squad' USING ERRCODE = '42501';
 END IF;
 IF NOT public.feature_on('idp') THEN
  RAISE EXCEPTION 'Self-reflections are switched off for your academy' USING ERRCODE = '42501';
 END IF;
 IF p_report_day IS NULL OR NOT EXISTS (SELECT 1 FROM public.season_plans pl
     WHERE pl.coach_user_id = (SELECT auth.uid()) AND pl.squad = v_squad AND pl.shared_at IS NOT NULL
       AND p_report_day BETWEEN pl.starts_on AND pl.ends_on) THEN
  RAISE EXCEPTION 'That is not a report day of your squad''s season' USING ERRCODE = '22023';
 END IF;
 INSERT INTO public.trak_tasks (organization_id, coach_user_id, squad, squad_player_id, source_type, source_fingerprint, answer_kind, title)
 SELECT v_org, (SELECT auth.uid()), v_squad, sp.id, 'reflection', p_report_day::text, 'done', 'Your self-reflection'
  FROM public.squad_players sp
  WHERE sp.coach_user_id = (SELECT auth.uid()) AND btrim(sp.age_group) = v_squad AND sp.organization_id = v_org
    AND sp.status = 'active' AND sp.linked_player_id IS NOT NULL
    AND NOT trak_private.squad_player_consent_required(sp.id)
    AND NOT EXISTS (SELECT 1 FROM public.player_reflections r WHERE r.squad_player_id = sp.id AND r.report_day = p_report_day)
 ON CONFLICT (squad_player_id, source_fingerprint) WHERE source_type = 'reflection' DO NOTHING;
 GET DIAGNOSTICS v_count = ROW_COUNT;
 RETURN v_count;
END $$;
REVOKE ALL ON FUNCTION public.remind_reflections(text, date) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.remind_reflections(text, date) TO authenticated;

-- The export: as TRAK-528 left it, plus the self-reflections.
CREATE OR REPLACE FUNCTION public.export_my_account()
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $fn$
DECLARE
  v_uid   uuid := auth.uid();
  v_role  text;
  v_obs   boolean := public.export_scope_includes_observations();
  v_out   jsonb;
  v_sq    uuid[];
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Not authenticated';
  END IF;

  SELECT role::text INTO v_role FROM public.profiles WHERE user_id = v_uid;

  -- Header. A subject reading this needs to know what it covers and what it
  -- does not, in the document itself — not in a support email they never got.
  v_out := jsonb_build_object(
    'exported_at',   now(),
    'account',       jsonb_build_object('user_id', v_uid, 'role', v_role),
    'scope', jsonb_build_object(
      'includes_observations_about_you', v_obs,
      'note', CASE WHEN v_obs
        THEN 'Includes assessments and awards recorded about you by a coach, as well as data you provided.'
        ELSE 'Includes only data you provided. Assessments recorded about you by a coach are available on request.'
      END,
      'never_included', 'Private coaching notes, and any record belonging to another person.'
    )
  );

  -- ── Everyone: the account itself ───────────────────────────
  v_out := v_out || jsonb_build_object(
    'profile', (
      SELECT to_jsonb(p) - 'user_id'
      FROM public.profiles p WHERE p.user_id = v_uid
    ),
    'telemetry_events', COALESCE((
      SELECT jsonb_agg(to_jsonb(t) - 'user_id' ORDER BY t.created_at)
      FROM public.telemetry_events t WHERE t.user_id = v_uid
    ), '[]'::jsonb)
  );

  -- ── Player ─────────────────────────────────────────────────
  IF v_role = 'player' THEN
    -- Roster rows that are THIS player's link. Used to reach assessments; a
    -- coach's other children are never in this set.
    SELECT COALESCE(array_agg(sp.id), '{}') INTO v_sq
    FROM public.squad_players sp WHERE sp.linked_player_id = v_uid;

    v_out := v_out || jsonb_build_object(
      'player_details', (
        SELECT to_jsonb(d) - 'user_id' FROM public.player_details d WHERE d.user_id = v_uid
      ),
      -- Provided by the subject: they logged these.
      'matches', COALESCE((
        SELECT jsonb_agg(to_jsonb(m) - 'user_id' ORDER BY m.match_date)
        FROM public.matches m WHERE m.user_id = v_uid
      ), '[]'::jsonb),
      -- TRAK-185: matches the coach marked "Didn't play", kept with their original record.
      'match_non_appearances', COALESCE((
        SELECT jsonb_agg(jsonb_build_object('match_date', k.match_date, 'opponent', k.opponent,
                 'marked_at', k.marked_at, 'recorded', k.recorded - 'user_id') ORDER BY k.match_date)
        FROM public.match_non_appearances k WHERE k.user_id = v_uid
      ), '[]'::jsonb),
      'parent_links', COALESCE((
        SELECT jsonb_agg(jsonb_build_object('parent_user_id', l.parent_user_id, 'created_at', l.created_at))
        FROM public.player_parent_links l WHERE l.player_user_id = v_uid
      ), '[]'::jsonb),
      'parental_consents', COALESCE((
        SELECT jsonb_agg(to_jsonb(c) ORDER BY c.granted_at)
        FROM public.parental_consents c WHERE c.player_user_id = v_uid
      ), '[]'::jsonb),
      -- TRAK-177: the young person's own choices (granted, withdrawn, notice version, when).
      'own_consents', COALESCE((
        SELECT jsonb_agg(to_jsonb(o) - 'player_user_id' ORDER BY o.seq)
        FROM public.player_own_consents o WHERE o.player_user_id = v_uid
      ), '[]'::jsonb),
      -- TRAK-818: what they wrote in their self-reflections and on joining a squad.
      'self_reflections', COALESCE((
        SELECT jsonb_agg(to_jsonb(r) - 'squad_player_id' ORDER BY r.sent_at)
        FROM public.player_reflections r WHERE r.squad_player_id = ANY(v_sq)
      ), '[]'::jsonb)
    );

    -- Observations ABOUT the player. Gated on the scope switch above.
    -- coach_assessment_notes is absent by design and stays absent whatever
    -- the switch says: K9 made it coach-private and portability does not
    -- reopen it.
    IF v_obs THEN
      v_out := v_out || jsonb_build_object(
        'coach_assessments', COALESCE((
          SELECT jsonb_agg(to_jsonb(a) - 'coach_user_id' ORDER BY a.created_at)
          FROM public.coach_assessments a WHERE a.squad_player_id = ANY(v_sq)
        ), '[]'::jsonb),
        'recognition_awards', COALESCE((
          SELECT jsonb_agg(to_jsonb(r) - 'coach_user_id' ORDER BY r.created_at)
          FROM public.recognition_awards r WHERE r.squad_player_id = ANY(v_sq)
        ), '[]'::jsonb),
        -- TRAK-528: the reports he was sent, his own copy with the note, oldest first.
        'reports', COALESCE((
          SELECT jsonb_agg(to_jsonb(rp) - 'squad_player_id' ORDER BY rp.report ->> 'report_day')
          FROM public.report_for_player rp WHERE rp.squad_player_id = ANY(v_sq)
        ), '[]'::jsonb)
      );
    END IF;
  END IF;

  -- ── Coach ──────────────────────────────────────────────────
  -- A coach's own work product. The children's own records (their match logs,
  -- their parent links) are theirs, not the coach's, and are not here.
  IF v_role = 'coach' THEN
    v_out := v_out || jsonb_build_object(
      'coach_details', (
        SELECT to_jsonb(d) - 'user_id' FROM public.coach_details d WHERE d.user_id = v_uid
      ),
      'squad_players', COALESCE((
        SELECT jsonb_agg(to_jsonb(sp) - 'coach_user_id' ORDER BY sp.created_at)
        FROM public.squad_players sp WHERE sp.coach_user_id = v_uid
          AND public.squad_player_is_mine(sp.id)
      ), '[]'::jsonb),
      'coach_assessments', COALESCE((
        SELECT jsonb_agg(to_jsonb(a) - 'coach_user_id' ORDER BY a.created_at)
        FROM public.coach_assessments a WHERE a.coach_user_id = v_uid
          AND public.squad_player_is_mine(a.squad_player_id)
      ), '[]'::jsonb),
      'coach_assessment_notes', COALESCE((
        SELECT jsonb_agg(to_jsonb(n) - 'coach_user_id' ORDER BY n.created_at)
        FROM public.coach_assessment_notes n WHERE n.coach_user_id = v_uid
          AND EXISTS (SELECT 1 FROM public.coach_assessments a
            WHERE a.id = n.assessment_id
              AND a.coach_user_id = v_uid
              AND public.squad_player_is_mine(a.squad_player_id))
      ), '[]'::jsonb),
      'coach_sessions', COALESCE((
        SELECT jsonb_agg(to_jsonb(s) - 'coach_user_id' ORDER BY s.created_at)
        FROM public.coach_sessions s WHERE s.coach_user_id = v_uid
      ), '[]'::jsonb),
      'coach_calendar_events', COALESCE((
        SELECT jsonb_agg(to_jsonb(e) - 'coach_user_id' ORDER BY e.starts_at)
        FROM public.coach_calendar_events e WHERE e.coach_user_id = v_uid
      ), '[]'::jsonb),
      'recognition_awards', COALESCE((
        SELECT jsonb_agg(to_jsonb(r) - 'coach_user_id' ORDER BY r.created_at)
        FROM public.recognition_awards r WHERE r.coach_user_id = v_uid
          AND public.squad_player_is_mine(r.squad_player_id)
      ), '[]'::jsonb),
      'staff_compliance', COALESCE((
        SELECT jsonb_agg(to_jsonb(sc) - 'coach_user_id')
        FROM public.staff_compliance sc WHERE sc.coach_user_id = v_uid
      ), '[]'::jsonb)
    );
  END IF;

  -- ── Parent ─────────────────────────────────────────────────
  -- The links and consents the parent themselves granted. Their child's
  -- records belong to the child and are exported from the child's account.
  IF v_role = 'parent' THEN
    v_out := v_out || jsonb_build_object(
      'child_links', COALESCE((
        SELECT jsonb_agg(jsonb_build_object('player_user_id', l.player_user_id, 'created_at', l.created_at))
        FROM public.player_parent_links l WHERE l.parent_user_id = v_uid
      ), '[]'::jsonb),
      'consents_granted', COALESCE((
        SELECT jsonb_agg(to_jsonb(c) ORDER BY c.granted_at)
        FROM public.parental_consents c WHERE c.parent_user_id = v_uid
      ), '[]'::jsonb)
    );
  END IF;

  -- ── Club admin ─────────────────────────────────────────────
  IF v_role = 'club' THEN
    v_out := v_out || jsonb_build_object(
      'organizations', COALESCE((
        SELECT jsonb_agg(to_jsonb(o) - 'admin_user_id')
        FROM public.organizations o WHERE o.admin_user_id = v_uid
      ), '[]'::jsonb),
      'admin_notes', COALESCE((
        SELECT jsonb_agg(to_jsonb(n) - 'admin_user_id' ORDER BY n.created_at)
        FROM public.admin_notes n WHERE n.admin_user_id = v_uid
      ), '[]'::jsonb)
    );
  END IF;

  RETURN v_out;
END;
$fn$;
