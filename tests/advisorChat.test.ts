import { describe, it, expect } from "bun:test";
import { isDailyLimit, readReply } from "@/services/AdvisorChatService";

const stream = (text: string, size: number) => new ReadableStream<Uint8Array>({
  start(c) {
    const bytes = new TextEncoder().encode(text);
    for (let i = 0; i < bytes.length; i += size) c.enqueue(bytes.slice(i, i + size));
    c.close();
  },
});
const line = (content: string) => `data: ${JSON.stringify({ choices: [{ delta: { content } }] })}\n\n`;

describe("Berater-Antwort", () => {
  for (const size of [1, 7, 5000]) {
    it(`setzt die Antwort aus Stücken zu ${size} Bytes richtig zusammen`, async () => {
      const seen: string[] = [];
      const text = `: OPENROUTER PROCESSING\n\n${line("Grüß ")}${line("dich, Chef")}data: [DONE]\n\n`;
      expect(await readReply(stream(text, size), t => seen.push(t))).toBe("Grüß dich, Chef");
      expect(seen).toEqual(["Grüß ", "Grüß dich, Chef"]);
    });
  }
  it("liest auch eine letzte Zeile ohne Umbruch und lässt Unlesbares aus", async () => {
    expect(await readReply(stream(`data: {kaputt\n${line("Ja").trim()}`, 9), () => {})).toBe("Ja");
  });
});

describe("Tageslimit", () => {
  const error = (status: number, body: unknown) => ({ context: new Response(JSON.stringify(body), { status }) });
  it("unterscheidet das Limit von einer überlasteten KI", async () => {
    expect(await isDailyLimit(error(429, { error: "daily_limit" }))).toBe(true);
    expect(await isDailyLimit(error(429, { error: "rate_limited" }))).toBe(false);
    expect(await isDailyLimit(error(401, { error: "daily_limit" }))).toBe(false);
    expect(await isDailyLimit(new Error("offline"))).toBe(false);
  });
});
