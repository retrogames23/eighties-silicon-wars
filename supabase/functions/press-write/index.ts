// Press Writer Edge Function
// Turns a structured event into an era-appropriate newspaper article in the player's language.

import { corsHeaders } from "npm:@supabase/supabase-js@2/cors";
import { admit, MAX_TOKENS } from '../_shared/aiAccess.ts';

const OPENROUTER_API_KEY = Deno.env.get("OPENROUTER_API_KEY")!;

function eraVoice(year: number): string {
  if (year < 1985) return "Trade magazine of the early 80s: factual, slightly technocratic, with period terms for microcomputers, home computers and kilobytes.";
  if (year < 1995) return "Weekly computer paper of the late 80s and early 90s: semi-technical, optimistic about the PC boom, MS-DOS and the rise of Windows.";
  if (year < 2005) return "Dot-com era magazine, print and online: a little sensational, with period terms such as New Economy, World Wide Web and multimedia.";
  return "Tech blog of the late 2000s: concise, online tone, Web 2.0 vocabulary.";
}

const SYSTEM_PROMPT = `You are a business and technology journalist in a fictional computer-industry world, 1975-2010.
Write a short newspaper article (90-160 words) about the given event.
Requirements:
- Write headline and body entirely in the requested language, idiomatically and with that language's period terms.
- No invented brands that do not fit the era.
- Do not invent numbers or percentages; use the ones you are given.
- Factual headline (max. 90 characters).
- Return only the answer as strict JSON.`;

const RESPONSE_SCHEMA = {
  name: "press_article",
  strict: true,
  schema: {
    type: "object",
    additionalProperties: false,
    properties: {
      headline: { type: "string", minLength: 8, maxLength: 120 },
      body: { type: "string", minLength: 80, maxLength: 1200 },
      tone: { type: "string", enum: ["neutral", "optimistic", "skeptical", "alarmed", "celebratory"] }
    },
    required: ["headline", "body", "tone"]
  }
} as const;

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  const { body: input, denied } = await admit(req, 'news', corsHeaders);
  if (denied) return denied;

  try {
    const body = input;
    const year = Number(body?.year);
    const quarter = Number(body?.quarter);
    const event = body?.event as { category?: string; headline?: string; body?: string; magnitude?: number; affected_segments?: string[]; effect_kind?: string } | undefined;

    if (!Number.isFinite(year) || !Number.isFinite(quarter) || !event?.headline) {
      return new Response(JSON.stringify({ error: "year, quarter, event.headline required" }), {
        status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" }
      });
    }

    // Ältere Fassungen des Spiels senden keine Sprache und erwarten Deutsch.
    const language = String(body?.language ?? "de").startsWith("en") ? "English" : "German";
    const userPrompt = [
      `Language: ${language}`,
      `Era voice: ${eraVoice(year)}`,
      `Quarter: Q${quarter} ${year}.`,
      `Category: ${event.category ?? "world"}`,
      `Kind of effect: ${event.effect_kind ?? "neutral_news"} (magnitude ${event.magnitude ?? 1}/5)`,
      `Affected segments: ${(event.affected_segments ?? []).join(", ") || "none"}`,
      `Original summary: ${event.headline}`,
      event.body ? `Background: ${event.body}` : ""
    ].filter(Boolean).join("\n");

    const aiRes = await fetch("https://openrouter.ai/api/v1/chat/completions", {
      method: "POST",
      headers: {
        "Authorization": `Bearer ${OPENROUTER_API_KEY}`,
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        model: "google/gemini-3.1-flash-lite",
        max_tokens: MAX_TOKENS,
        messages: [
          { role: "system", content: SYSTEM_PROMPT },
          { role: "user", content: userPrompt }
        ],
        response_format: { type: "json_schema", json_schema: RESPONSE_SCHEMA }
      })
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
        status: 502, headers: { ...corsHeaders, "Content-Type": "application/json" }
      });
    }

    const data = await aiRes.json();
    const content: string = data?.choices?.[0]?.message?.content ?? "";
    let article;
    try {
      article = JSON.parse(content);
    } catch (err) {
      console.error("JSON parse failed", err, content.slice(0, 300));
      return new Response(JSON.stringify({ error: "parse_error" }), {
        status: 502, headers: { ...corsHeaders, "Content-Type": "application/json" }
      });
    }

    return new Response(JSON.stringify({ article }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" }
    });
  } catch (err) {
    console.error("press-write crashed", err);
    return new Response(JSON.stringify({ error: "internal_error", message: String(err) }), {
      status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" }
    });
  }
});
