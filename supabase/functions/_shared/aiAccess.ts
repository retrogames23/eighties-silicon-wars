// Einlass für alle KI-Funktionen: angemeldet, Anfrage klein genug, Tageslimit nicht erreicht.
// Die Limits stehen in der Datenbank (take_ai_call). Lässt sich nicht zählen, wird die KI
// nicht aufgerufen; das Spiel läuft auch ohne sie.

import { createClient } from 'npm:@supabase/supabase-js@2';

export type AiKind = 'news' | 'advisor' | 'pitch';

/** Größte Anfrage in Zeichen; das Spiel selbst bleibt weit darunter. */
const MAX_REQUEST = 32_000;
/** Obergrenze je KI-Antwort, damit eine Anfrage keine Romane bestellen kann. */
export const MAX_TOKENS = 3000;

/** Liefert den Inhalt der Anfrage oder die fertige Ablehnung. */
export async function admit(
  req: Request, kind: AiKind, corsHeaders: Record<string, string>,
  // deno-lint-ignore no-explicit-any
): Promise<{ body: any; denied?: undefined } | { body?: undefined; denied: Response }> {
  const deny = (status: number, error: string) => ({
    denied: new Response(JSON.stringify({ error }), {
      status, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    }),
  });

  const authHeader = req.headers.get('Authorization');
  if (!authHeader?.startsWith('Bearer ')) return deny(401, 'unauthorized');
  const sb = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_ANON_KEY')!, {
    global: { headers: { Authorization: authHeader } },
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data: { user }, error } = await sb.auth.getUser(authHeader.replace('Bearer ', ''));
  if (error || !user) return deny(401, 'unauthorized');

  if (Number(req.headers.get('Content-Length') ?? 0) > MAX_REQUEST * 4) return deny(413, 'request_too_large');
  const raw = await req.text();
  if (raw.length > MAX_REQUEST) return deny(413, 'request_too_large');
  let body: unknown;
  try {
    body = JSON.parse(raw);
  } catch {
    return deny(400, 'invalid_json');
  }

  const { data: allowed, error: countError } = await sb.rpc('take_ai_call', { _kind: kind });
  if (countError) {
    console.error('take_ai_call failed', countError.message);
    return deny(503, 'limit_unavailable');
  }
  if (allowed !== true) return deny(429, 'daily_limit');
  return { body };
}
