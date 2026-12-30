// Competitor Turn Edge Function
// Erzählt die Entscheidungen der Rivalen als Zeitungsmeldungen nach.
// Entschieden hat vorher das Spiel nach festen Regeln (src/lib/game/RivalTurn.ts);
// die Antwort enthält nur Text und ändert keine Zahl.

import { corsHeaders } from "npm:@supabase/supabase-js@2/cors";

const OPENROUTER_API_KEY = Deno.env.get("OPENROUTER_API_KEY")!;

const SYSTEM_PROMPT = `You write short trade-press items for a computer-industry tycoon game set in the 1980s and early 1990s.
For each given company decision write exactly ONE item: a headline (max 100 characters) and a body of 1-2 sentences.
The decision, its reason and all prices are FACTS that already happened. Retell them faithfully and in character.
Never add numbers, products, partnerships or decisions that are not given. "You" in a reason means the company run by the player; call it "a newcomer" in the article.`;

const MAX_MOVES = 8;

const RESPONSE_SCHEMA = {
  name: "competitor_stories",
  strict: true,
  schema: {
    type: "object",
    additionalProperties: false,
    properties: {
      stories: {
        type: "array",
        items: {
          type: "object",
          additionalProperties: false,
          properties: {
            firm: { type: "string" },
            headline: { type: "string" },
            body: { type: "string" },
          },
          required: ["firm", "headline", "body"],
        },
      },
    },
    required: ["stories"],
  },
} as const;

const text = (v: unknown, max: number) => String(v ?? "").replace(/\s+/g, " ").slice(0, max);

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  const authHeader = req.headers.get('Authorization');
  if (!authHeader?.startsWith('Bearer ')) {
    return new Response(JSON.stringify({ error: 'unauthorized' }), {
      status: 401, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }
  {
    const { createClient } = await import('npm:@supabase/supabase-js@2');
    const sb = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_ANON_KEY')!);
    const { data: { user }, error } = await sb.auth.getUser(authHeader.replace('Bearer ', ''));
    if (error || !user) {
      return new Response(JSON.stringify({ error: 'unauthorized' }), {
        status: 401, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }
  }

  try {
    const body = await req.json();
    const moves: Record<string, unknown>[] = Array.isArray(body?.moves) ? body.moves.slice(0, MAX_MOVES) : [];
    if (moves.length === 0) {
      return new Response(JSON.stringify({ error: "moves[] required" }), {
        status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const userPrompt = [
      `Language of the articles: ${String(body?.language ?? "de").startsWith("en") ? "English" : "German"}.`,
      ...moves.map(m =>
        `- firm: ${text(m.firm, 20)} | name: ${text(m.name, 40)} | character: ${text(m.character, 120)} | Q${Number(m.quarter)} ${Number(m.year)} | decision: ${text(m.fact, 160)} | reason: ${text(m.reason, 160)}`),
    ].join("\n");

    const aiRes = await fetch("https://openrouter.ai/api/v1/chat/completions", {
      method: "POST",
      headers: {
        "Authorization": `Bearer ${OPENROUTER_API_KEY}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: "google/gemini-3.1-flash-lite",
        messages: [
          { role: "system", content: SYSTEM_PROMPT },
          { role: "user", content: userPrompt },
        ],
        response_format: { type: "json_schema", json_schema: RESPONSE_SCHEMA },
      }),
    });

    if (aiRes.status === 429) {
      return new Response(JSON.stringify({ error: "rate_limited" }), { status: 429, headers: { ...corsHeaders, "Content-Type": "application/json" } });
    }
    if (aiRes.status === 402) {
      return new Response(JSON.stringify({ error: "credits_exhausted" }), { status: 402, headers: { ...corsHeaders, "Content-Type": "application/json" } });
    }
    if (!aiRes.ok) {
      const text = await aiRes.text();
      console.error("AI gateway error", aiRes.status, text);
      return new Response(JSON.stringify({ error: "ai_error", detail: text.slice(0, 400) }), {
        status: 502, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const data = await aiRes.json();
    const content: string = data?.choices?.[0]?.message?.content ?? "";
    let parsed: { stories: unknown[] };
    try {
      parsed = JSON.parse(content);
    } catch (err) {
      console.error("JSON parse failed", err, content.slice(0, 300));
      return new Response(JSON.stringify({ error: "parse_error" }), {
        status: 502, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    return new Response(JSON.stringify(parsed), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (err) {
    console.error("competitor-turn crashed", err);
    return new Response(JSON.stringify({ error: "internal_error", message: String(err) }), {
      status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
