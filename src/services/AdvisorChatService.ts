// Gespräch mit den Beratern: Der Server schickt die Antwort stückweise (SSE).
// Ein Weg für das große Beraterfenster und für Norm im Spiel.

import { supabase } from '@/integrations/supabase/client';

export interface ChatMessage { role: 'user' | 'assistant'; content: string }

/** Der Server liest nur die letzten Nachrichten. */
const HISTORY = 12;

/** Tageslimit des Servers erreicht (nicht die Überlastung der KI: die meldet auch 429). */
export async function isDailyLimit(error: unknown): Promise<boolean> {
  const response = (error as { context?: unknown })?.context;
  if (!(response instanceof Response) || response.status !== 429 || response.bodyUsed) return false;
  const body = await response.json().catch(() => null) as { error?: string } | null;
  return body?.error === 'daily_limit';
}

/** Liest den Antwortstrom; onText bekommt jeweils den ganzen bisherigen Text. */
export async function readReply(body: ReadableStream<Uint8Array>, onText: (text: string) => void): Promise<string> {
  const reader = body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  let reply = '';
  for (;;) {
    const { done, value } = await reader.read();
    buffer += done ? decoder.decode() + '\n' : decoder.decode(value, { stream: true });
    const lines = buffer.split('\n');
    buffer = lines.pop() ?? '';
    for (const line of lines) {
      if (!line.startsWith('data:')) continue;
      const payload = line.slice(5).trim();
      if (payload === '[DONE]') return reply;
      try {
        const chunk = JSON.parse(payload) as { choices?: Array<{ delta?: { content?: string } }> };
        const delta = chunk.choices?.[0]?.delta?.content;
        if (delta) onText(reply += delta);
      } catch { /* unlesbare Zeile auslassen */ }
    }
    if (done) return reply;
  }
}

export async function askAdvisor(params: {
  advisor: string; messages: ChatMessage[]; gameContext: Record<string, unknown>; language: 'de' | 'en';
  onText: (text: string) => void;
}): Promise<void> {
  const { onText, messages, ...rest } = params;
  const { data, error } = await supabase.functions.invoke<Response>('advisor-chat', {
    body: { ...rest, messages: messages.slice(-HISTORY) },
  });
  if (error) throw error;
  if (!data?.body) throw new Error('empty reply');
  if (!await readReply(data.body, onText)) throw new Error('empty reply');
}
