-- TRAK-1007 (Play It Right, new look 15/15, index TRAK-1011; DB21): the way to send one of the six old Play It Right
-- parts goes. The app stopped calling it on 28 December (TRAK-1003): a coach sends a topic, send_play_it_right_topic().
-- No row changes. Homework already sent keeps its row and its task, still counts towards the two a week, and is still
-- read through my_play_it_right_homework(), so the table keeps allowing the six parts.
--   way back (run on a throwaway database, 28 Dec): create_play_it_right_homework() again from 20261218233000, with its
--   comment, REVOKE and GRANT, and the table's comment from 20261223193000.

DROP FUNCTION public.create_play_it_right_homework(text, uuid, text, date, text[]);

COMMENT ON TABLE public.play_it_right_homework IS
  'TRAK-892, TRAK-997: Play It Right homework, one topic''s rounds for a squad (squad_player_id null) or one player, due by due_on; rows from before 28 December 2026 can hold one of the six old parts and its five moments. The coach who sent it reads it; the player reads theirs through my_play_it_right_homework(); written only by send_play_it_right_topic().';
