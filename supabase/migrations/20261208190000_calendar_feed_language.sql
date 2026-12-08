-- TRAK-412 (Languages 7/8, parent TRAK-201): a phone calendar shows Trak's events in the language its owner picked in
-- Trak. calendar-feed asks this after calendar_feed_for_token answered, with the same token, so the words follow the
-- owner's later picks on the next refresh. NULL for a token that is malformed or never existed, and for an owner who
-- never picked: the feed is then English, as the emails are.
--
-- Reads the link's owner's own language and nothing else. Service role only, as calendar_feed_for_token: a phone
-- calendar cannot sign in, and the token is the credential. STABLE, so the fetch stays recorded only once (by
-- calendar_feed_for_token).

CREATE FUNCTION public.calendar_feed_language(p_token text)
RETURNS text
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO ''
AS $function$
  SELECT p.language
  FROM public.calendar_links l
  JOIN public.profiles p ON p.user_id = l.user_id
  WHERE p_token ~ '^[A-Za-z0-9_-]{43}$'
    AND l.token_hash = encode(sha256(convert_to(p_token, 'UTF8')), 'hex');
$function$;

REVOKE ALL ON FUNCTION public.calendar_feed_language(text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.calendar_feed_language(text) TO service_role;

COMMENT ON FUNCTION public.calendar_feed_language(text) IS
  'TRAK-412: the language the calendar link''s owner picked in Trak (profiles.language), or NULL. Service role only.';
