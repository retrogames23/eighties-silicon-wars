CREATE FUNCTION pg_temp.calls(_kind TEXT, _n INT) RETURNS INT LANGUAGE sql
  AS $$ SELECT count(*) FILTER (WHERE public.take_ai_call(_kind))::int FROM generate_series(1, _n) $$;

SET ROLE authenticated;
SET test.uid = '00000000-0000-0000-0000-000000000001';
DO $$ BEGIN
  ASSERT pg_temp.calls('advisor', 70) = 60, 'Berater: 60 am Tag';
  ASSERT pg_temp.calls('pitch', 50) = 40, 'Investoren zählen getrennt';
  ASSERT pg_temp.calls('news', 310) = 300, 'Nachrichten: 300 am Tag';
  ASSERT pg_temp.calls('unbekannt', 1) = 0, 'Unbekannter Zweck';
  SET test.uid = '00000000-0000-0000-0000-000000000002';
  ASSERT pg_temp.calls('advisor', 1) = 1, 'Jedes Konto hat sein eigenes Limit';
  SET test.uid = '';
  ASSERT pg_temp.calls('advisor', 1) = 0, 'Ohne Anmeldung nichts';
  BEGIN
    PERFORM * FROM public.ai_usage;
    RAISE 'Spieler kann die Zähler lesen';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;
  BEGIN
    UPDATE public.ai_usage SET calls = 0;
    RAISE 'Spieler kann sein Limit zurücksetzen';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;
  BEGIN
    DELETE FROM public.ai_usage;
    RAISE 'Spieler kann seine Zähler löschen';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;
END $$;
RESET ROLE;

DO $$ BEGIN
  ASSERT NOT has_function_privilege('anon', 'public.take_ai_call(text)', 'EXECUTE'), 'Gäste dürfen nicht zählen';
  -- Neuer Tag: gestern voll, heute wieder frei; Altes verschwindet.
  UPDATE public.ai_usage SET day = day - 1 WHERE kind = 'advisor';
  UPDATE public.ai_usage SET day = day - 8 WHERE kind = 'news';
  SET test.uid = '00000000-0000-0000-0000-000000000001';
  ASSERT public.take_ai_call('advisor'), 'Am nächsten Tag geht es weiter';
  ASSERT NOT EXISTS (SELECT FROM public.ai_usage WHERE kind = 'news'), 'Alte Zähler werden gelöscht';
  DELETE FROM auth.users WHERE id = '00000000-0000-0000-0000-000000000001';
  ASSERT NOT EXISTS (SELECT FROM public.ai_usage WHERE user_id = '00000000-0000-0000-0000-000000000001'), 'Konto weg, Zähler weg';
END $$;
