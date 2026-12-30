// VC-Pitch Edge Function — zwei Phasen:
//   action=questions  → LLM erzeugt 3 kritische Nachfragen zum Pitch
//   action=evaluate   → LLM gibt je Antwort 0–2 Punkte; der Preis folgt daraus fest
//
// LLM-Aufrufe gehen über das Lovable AI Gateway. Strukturierte Outputs via
// response_format: json_schema, damit der Client zuverlässig parsen kann.

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

interface PitchSetup {
  offeredEquityPct: number;
  proposedValuation: number;
  useOfFunds: string;
  vcPersona?: string;
}

interface CompanySnapshot {
  companyName: string;
  cash: number;
  reputation: number;
  marketShare: number;
  brandAwareness: number;
  outstandingDebt: number;
  equityGivenAwayPct: number;
  year: number;
  quarter: number;
  activeModels: Array<{ name: string; price: number; cpu: string; releaseYear: number }>;
  quarterlyRevenue: number;
  quarterlyProfit: number;
}

interface QnA {
  question: string;
  answer: string;
}

interface Body {
  action: 'questions' | 'evaluate';
  setup: PitchSetup;
  company: CompanySnapshot;
  roundNumber: number; // 1..3
  qna?: QnA[]; // nur bei evaluate
  language?: 'de' | 'en';
}

function vcPersona(lang: 'de' | 'en', custom?: string) {
  if (custom && custom.length > 30 && custom.length < 2000) return custom;
  return lang === 'en'
    ? `You are Charles Whitfield III, a hardened 1980s venture capitalist from Sand Hill Road. You back computer companies but only when the numbers make sense. You are skeptical, blunt, ask sharp questions, and you know the era's tech (CPUs, RAM, market segments). You judge pitches against the company's actual KPIs.`
    : `Du bist Charles Whitfield III, ein abgebrühter VC der 80er aus dem Sand Hill Road Umfeld. Du investierst in Computerfirmen, aber nur wenn die Zahlen stimmen. Du bist skeptisch, direkt, stellst harte Fragen und kennst die Tech der Ära (CPUs, RAM, Marktsegmente). Du bewertest Pitches anhand der echten KPIs.`;
}

async function callGateway(apiKey: string, system: string, userPrompt: string, schema: object) {
  const upstream = await fetch('https://openrouter.ai/api/v1/chat/completions', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${apiKey}` },
    body: JSON.stringify({
      model: 'google/gemini-3.1-flash-lite',
      messages: [
        { role: 'system', content: system },
        { role: 'user', content: userPrompt },
      ],
      response_format: { type: 'json_schema', json_schema: { name: 'vc_response', schema, strict: true } },
    }),
  });
  if (!upstream.ok) {
    const errText = await upstream.text();
    throw new Error(`AI gateway ${upstream.status}: ${errText}`);
  }
  const data = await upstream.json();
  const content = data?.choices?.[0]?.message?.content ?? '{}';
  return JSON.parse(content);
}

const QUESTIONS_SCHEMA = {
  type: 'object',
  properties: {
    questions: {
      type: 'array',
      items: { type: 'string' },
      minItems: 3,
      maxItems: 3,
    },
  },
  required: ['questions'],
  additionalProperties: false,
};

const EVAL_SCHEMA = {
  type: 'object',
  properties: {
    points: { type: 'array', items: { type: 'integer', enum: [0, 1, 2] }, minItems: 3, maxItems: 3 },
    feedback: { type: 'string' },
    weaknesses: { type: 'array', items: { type: 'string' } },
  },
  required: ['points', 'feedback', 'weaknesses'],
  additionalProperties: false,
};

// Der Spieler kennt nur, was das Spiel zeigt. Fragen nach anderem wären nicht zu beantworten.
const FAIR = {
  en: `The founder plays a game set in the 1980s and only knows: cash, debt, devices with price and processor, sales, revenue, profit, market share, staff, advertising, rivals (IBM, Apple, Commodore, Atari). All amounts are US dollars. Use plain 1980s business language. Never use modern terms such as customer acquisition cost, CAC, LTV, unit economics, burn rate or runway, and never demand figures that are not in the snapshot. A young company without sales is normal; do not hold it against the founder.`,
  de: `Der Gründer spielt ein Spiel in den 1980ern und kennt nur: Kasse, Schulden, Geräte mit Preis und Prozessor, Verkäufe, Umsatz, Gewinn, Marktanteil, Personal, Werbung und Rivalen (IBM, Apple, Commodore, Atari). Alle Beträge sind US-Dollar. Sprich einfaches Geschäftsdeutsch der 1980er. Benutze nie moderne Begriffe wie Customer Acquisition Cost, CAC, LTV, Unit Economics, Burn Rate oder Runway und verlange keine Zahlen, die nicht im Firmen-Snapshot stehen. Eine junge Firma ohne Verkäufe ist normal und kein Vorwurf.`,
};

// Drei Antworten mit je 0–2 Punkten: 0 Punkte = 0,9, 3 = 1,0, 6 = 1,1.
const multiplierOf = (points: unknown): number => {
  const list = Array.isArray(points) ? points : [];
  const sum = [0, 1, 2].reduce((n, i) => n + Math.max(0, Math.min(2, Math.round(Number(list[i] ?? 1)) || 0)), 0);
  return Math.round((0.9 + sum / 30) * 1000) / 1000;
};

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response(null, { headers: corsHeaders });

  const authHeader = req.headers.get('Authorization');
  if (!authHeader?.startsWith('Bearer ')) {
    return new Response(JSON.stringify({ error: 'unauthorized' }), {
      status: 401, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }
  // Auth-Validierung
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
    const apiKey = Deno.env.get('OPENROUTER_API_KEY');
    if (!apiKey) {
      return new Response(JSON.stringify({ error: 'OPENROUTER_API_KEY missing' }), {
        status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const body = (await req.json()) as Body;
    const lang: 'de' | 'en' = body?.language === 'en' ? 'en' : 'de';

    if (!body?.action || (body.action !== 'questions' && body.action !== 'evaluate')) {
      return new Response(JSON.stringify({ error: 'invalid action' }), {
        status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }
    if (!body.setup || !body.company) {
      return new Response(JSON.stringify({ error: 'setup and company required' }), {
        status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }
    // Input-Sanity
    const equity = Number(body.setup.offeredEquityPct);
    const valuation = Number(body.setup.proposedValuation);
    if (!(equity > 0 && equity <= 40) || !(valuation > 0 && valuation < 1e10)) {
      return new Response(JSON.stringify({ error: 'invalid pitch terms' }), {
        status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const system = vcPersona(lang, body.setup?.vcPersona) + `\n\n${FAIR[lang]}` + (lang === 'en'
      ? `\n\nWrite every text in English. Return ONLY valid JSON matching the provided schema. Do not include prose outside the JSON.`
      : `\n\nSchreibe alle Texte auf Deutsch. Gib NUR gültiges JSON nach Schema zurück. Keine Prosa außerhalb des JSON.`);

    const companyJson = JSON.stringify(body.company, null, 2);
    const setupJson = JSON.stringify(body.setup, null, 2);

    if (body.action === 'questions') {
      const userPrompt = (lang === 'en'
        ? `Pitch round #${body.roundNumber} (max 3 rounds total).\n\nCompany snapshot:\n${companyJson}\n\nFounder pitch terms:\n${setupJson}\n\nGenerate exactly 3 critical questions in English that fit your character: one about the use of the money, one about the device against a rival, one about the plan for the next quarters. Each refers to a number, device or claim from above and can be answered in two sentences without calculating. Keep each under 200 chars.`
        : `Pitch-Runde Nr. ${body.roundNumber} (max. 3 insgesamt).\n\nFirmen-Snapshot:\n${companyJson}\n\nGründer-Pitch-Konditionen:\n${setupJson}\n\nStelle exakt 3 kritische Fragen auf Deutsch, passend zu deiner Rolle: eine zur Verwendung des Geldes, eine zum Gerät gegenüber einem Rivalen, eine zum Plan für die nächsten Quartale. Jede bezieht sich auf eine Zahl, ein Gerät oder eine Aussage von oben und lässt sich in zwei Sätzen ohne Rechnen beantworten. Maximal 200 Zeichen pro Frage.`);

      const result = await callGateway(apiKey, system, userPrompt, QUESTIONS_SCHEMA);
      return new Response(JSON.stringify(result), {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    // action === 'evaluate'
    if (!Array.isArray(body.qna) || body.qna.length !== 3) {
      return new Response(JSON.stringify({ error: 'qna must have 3 items' }), {
        status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }
    // Antwortlängen begrenzen (Prompt-Injection-Schutz)
    for (const q of body.qna) {
      if (typeof q.answer !== 'string' || q.answer.length > 1500) {
        return new Response(JSON.stringify({ error: 'answer too long' }), {
          status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }
    }

    const qnaJson = body.qna.map((q, i) => `Q${i + 1}: ${q.question}\nA${i + 1}: ${q.answer}`).join('\n\n');

    const userPrompt = (lang === 'en'
      ? `Evaluate the founder's answers. Pitch round #${body.roundNumber}.

Company snapshot:
${companyJson}

Pitch terms:
${setupJson}

Founder Q&A:
${qnaJson}

Decide:
1. "points": one value per answer, in order. 0 = evasive, empty or contradicts the snapshot. 1 = addresses the question plausibly but stays general. 2 = addresses the question with a concrete number, reason or step that fits the snapshot. Judge only the answer to its question, not the size of the company. Be fair: 2 is reachable, not perfection.
2. "feedback": 2-3 sentences in English, in your character. They must fit the points: praise what earned 2, name what cost points.
3. "weaknesses": up to 3 short phrases for answers below 2 points, otherwise empty.

Return JSON only.`
      : `Bewerte die Gründer-Antworten. Pitch-Runde Nr. ${body.roundNumber}.

Firmen-Snapshot:
${companyJson}

Pitch-Konditionen:
${setupJson}

Gründer-Q&A:
${qnaJson}

Entscheide:
1. "points": ein Wert je Antwort, in der Reihenfolge. 0 = ausweichend, leer oder im Widerspruch zum Snapshot. 1 = geht plausibel auf die Frage ein, bleibt aber allgemein. 2 = beantwortet die Frage mit einer konkreten Zahl, Begründung oder Maßnahme, die zum Snapshot passt. Bewerte nur die Antwort auf ihre Frage, nicht die Größe der Firma. Sei fair: 2 ist erreichbar und verlangt keine Perfektion.
2. "feedback": 2–3 Sätze auf Deutsch, in deiner Rolle. Sie müssen zu den Punkten passen: Lobe, was 2 Punkte brachte, und nenne, was Punkte kostete.
3. "weaknesses": bis zu 3 kurze Stichpunkte zu Antworten unter 2 Punkten, sonst leer.

Antworte nur mit JSON.`);

    const result = await callGateway(apiKey, system, userPrompt, EVAL_SCHEMA);
    const { points, ...texts } = result;
    const mult = multiplierOf(points);
    const evaluation = { ...texts, accepted: mult > 0.9, negotiated_valuation_multiplier: mult };
    return new Response(JSON.stringify(evaluation), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  } catch (e) {
    console.error('vc-pitch exception', e);
    return new Response(JSON.stringify({ error: String(e) }), {
      status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }
});
