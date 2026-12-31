-- Tageslimit für KI-Aufrufe je Konto. Die Edge Functions zählen jeden Aufruf mit dem
-- Token des Spielers (take_ai_call), bevor sie die KI bezahlen lassen.
-- Reicht für mindestens eine ganze Partie am Tag; der Tag wechselt um 0 Uhr UTC.

CREATE TABLE public.ai_usage (
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  day DATE NOT NULL,
  kind TEXT NOT NULL,
  calls INTEGER NOT NULL DEFAULT 1,
  PRIMARY KEY (user_id, day, kind)
);

-- Niemand liest oder schreibt die Tabelle direkt: keine Policy, keine Rechte.
ALTER TABLE public.ai_usage ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.ai_usage FROM PUBLIC, anon, authenticated;

-- Zählt einen Aufruf. false: Limit erreicht, nichts gezählt.
CREATE FUNCTION public.take_ai_call(_kind TEXT)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  _user UUID := auth.uid();
  _day DATE := (now() AT TIME ZONE 'utc')::date;
  _max INTEGER := CASE _kind WHEN 'news' THEN 300 WHEN 'advisor' THEN 60 WHEN 'pitch' THEN 40 END;
BEGIN
  IF _user IS NULL OR _max IS NULL THEN
    RETURN false;
  END IF;
  DELETE FROM public.ai_usage WHERE user_id = _user AND day < _day - 7;
  INSERT INTO public.ai_usage AS u (user_id, day, kind) VALUES (_user, _day, _kind)
  ON CONFLICT (user_id, day, kind) DO UPDATE SET calls = u.calls + 1 WHERE u.calls < _max;
  RETURN FOUND;
END;
$$;

REVOKE ALL ON FUNCTION public.take_ai_call(TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.take_ai_call(TEXT) TO authenticated;
