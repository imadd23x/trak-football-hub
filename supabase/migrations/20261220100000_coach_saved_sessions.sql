-- TRAK-932 (DB17, for TRAK-930): saved sessions. A coach builds a session without a training and keeps it to use
-- for any training later, like a saved workout. A plan only exists on its training (training_plans and
-- training_plan_drafts are keyed by the training's id), so a saved session gets a table of its own.
-- `practices` is the same array save_training_plan takes (1 to 12 parts): using a session passes it there unchanged.
-- A saved session belongs to its coach, like a draft: no academy column. Only its coach reads, changes or deletes it;
-- adding or changing one also needs the academy's Training switch. Nothing else changes.

CREATE TABLE public.coach_saved_sessions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  coach_user_id uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  name text NOT NULL CHECK (char_length(btrim(name)) BETWEEN 1 AND 80),
  practices jsonb NOT NULL CHECK (jsonb_typeof(practices) = 'array'
    AND jsonb_array_length(practices) BETWEEN 1 AND 12
    AND pg_column_size(practices) <= 65536),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX coach_saved_sessions_coach ON public.coach_saved_sessions (coach_user_id, updated_at DESC);
CREATE TRIGGER coach_saved_sessions_updated_at BEFORE UPDATE ON public.coach_saved_sessions
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

ALTER TABLE public.coach_saved_sessions ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.coach_saved_sessions FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.coach_saved_sessions TO authenticated;

CREATE POLICY "Coaches read their own saved sessions" ON public.coach_saved_sessions
  FOR SELECT TO authenticated
  USING (coach_user_id = (SELECT auth.uid()) AND (SELECT public.is_coach()));
CREATE POLICY "Coaches save their own sessions" ON public.coach_saved_sessions
  FOR INSERT TO authenticated
  WITH CHECK (coach_user_id = (SELECT auth.uid()) AND (SELECT public.is_coach()));
CREATE POLICY "Coaches change their own saved sessions" ON public.coach_saved_sessions
  FOR UPDATE TO authenticated
  USING (coach_user_id = (SELECT auth.uid()) AND (SELECT public.is_coach()))
  WITH CHECK (coach_user_id = (SELECT auth.uid()) AND (SELECT public.is_coach()));
-- A saved session can always be deleted by its coach, switch on or off.
CREATE POLICY "Coaches delete their own saved sessions" ON public.coach_saved_sessions
  FOR DELETE TO authenticated
  USING (coach_user_id = (SELECT auth.uid()) AND (SELECT public.is_coach()));

CREATE POLICY "Training switch gates saved session inserts" ON public.coach_saved_sessions
  AS RESTRICTIVE FOR INSERT TO anon, authenticated
  WITH CHECK ((SELECT public.feature_on('training')));
CREATE POLICY "Training switch gates saved session updates" ON public.coach_saved_sessions
  AS RESTRICTIVE FOR UPDATE TO anon, authenticated
  USING ((SELECT public.feature_on('training')))
  WITH CHECK ((SELECT public.feature_on('training')));
