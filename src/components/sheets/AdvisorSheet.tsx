// Gespräch mit Norm und den drei Fachleuten (Edge-Funktion advisor-chat). Man öffnet es bewusst;
// Hinweise zur Lage stehen auf dem Schreibtisch.

import { useEffect, useRef, useState } from "react";
import { Loader2, Send } from "lucide-react";
import { useTranslation } from "react-i18next";
import { useLocation, useNavigate } from "react-router-dom";
import advisorImg from "@/assets/advisor-dilbert.webp";
import { Sheet } from "@/components/desk/Sheet";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { toast } from "@/hooks/use-toast";
import { useAuthUser } from "@/hooks/useAuthUser";
import { useGame } from "@/hooks/useGame";
import { askAdvisor, isDailyLimit, type ChatMessage } from "@/services/AdvisorChatService";
import { StaffService } from "@/services/StaffService";

const ADVISORS = ["consultant_80s", "market_researcher", "head_of_development", "shareholder"] as const;
type Advisor = (typeof ADVISORS)[number];

/** Die Gespräche überstehen das Schließen des Blatts, gehören aber zu einer Partie. */
const memory: { game?: string; advisor: Advisor; talks: Partial<Record<Advisor, ChatMessage[]>> } = { advisor: "consultant_80s", talks: {} };

export const AdvisorSheet = () => {
  const { t, i18n } = useTranslation(["story", "ui"]);
  const { game } = useGame();
  const user = useAuthUser();
  const navigate = useNavigate(), location = useLocation();
  if (memory.game !== game.seedSalt) Object.assign(memory, { game: game.seedSalt, talks: {} });
  const [advisor, setAdvisor] = useState<Advisor>(memory.advisor);
  const [talks, setTalks] = useState(memory.talks);
  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState<Advisor | null>(null);
  const end = useRef<HTMLDivElement>(null);
  const talk = talks[advisor] ?? [];

  useEffect(() => { end.current?.scrollIntoView({ block: "nearest" }); }, [talk.length, talk.at(-1)?.content]);

  const keep = (who: Advisor, messages: ChatMessage[]) => {
    memory.talks = { ...memory.talks, [who]: messages };
    setTalks(memory.talks);
  };
  const choose = (who: Advisor) => { memory.advisor = who; setAdvisor(who); };

  const send = async () => {
    const text = draft.trim();
    if (!text || sending) return;
    const who = advisor, next: ChatMessage[] = [...talk, { role: "user", content: text }];
    const { year, quarter, company, budget } = game, staff = StaffService.aggregate(game.staff);
    keep(who, next);
    setDraft("");
    setSending(who);
    try {
      await askAdvisor({
        advisor: who, messages: next, language: i18n.language.startsWith("en") ? "en" : "de",
        gameContext: {
          year, quarter, budget,
          company: { name: company.name, cash: company.cash, reputation: company.reputation, marketShare: company.marketShare },
          team: { headcount: staff.headcount, averageMorale: staff.averageMorale, byRole: staff.byRole },
          lastQuarterRevenue: game.revenueHistory?.at(-1) ?? 0,
          activeModels: game.models.filter(m => m.status !== "discontinued").map(m => ({ name: m.name, price: m.price, status: m.status })),
        },
        onText: content => keep(who, [...next, { role: "assistant", content }]),
      });
    } catch (e) {
      console.warn("[advisor]", e);
      toast({
        title: t("ui:advisor.unreachableTitle"), variant: "destructive",
        description: t((await isDailyLimit(e)) ? "ui:advisor.dailyLimit" : "ui:advisor.unreachable"),
      });
      keep(who, talk);
      setDraft(text);
    } finally {
      setSending(null);
    }
  };

  return (
    <Sheet
      title={t("story:advisor.title")} keep={draft.length > 0}
      footer={user && (
        <form className="flex gap-2" onSubmit={e => { e.preventDefault(); void send(); }}>
          <Input
            value={draft} onChange={e => setDraft(e.target.value)} maxLength={500} autoComplete="off" enterKeyHint="send" className="h-12 flex-1 text-base md:h-11"
            placeholder={t("story:advisor.placeholder")} aria-label={t("story:advisor.placeholder")}
          />
          <Button type="submit" size="icon" className="h-12 w-12 shrink-0 md:h-11 md:w-11" disabled={!!sending || !draft.trim()} aria-label={t("story:advisor.send")}>
            {sending ? <Loader2 className="!size-5 animate-spin" /> : <Send className="!size-5" />}
          </Button>
        </form>
      )}
    >
      {!user ? (
        <>
          <div className="flex gap-3">
            <img src={advisorImg} alt="" width={56} height={56} className="h-14 w-14 shrink-0 rounded-full bg-muted object-cover object-top" />
            <p>{t("story:advisor.guest")}</p>
          </div>
          <Button className="h-12 w-full md:h-11" onClick={() => void navigate("/auth", { state: { from: location.pathname + location.search + location.hash } })}>{t("ui:auth.signIn")}</Button>
        </>
      ) : (
        <>
          <div role="group" aria-label={t("story:advisor.who")} className="grid grid-cols-2 gap-2">
            {ADVISORS.map(a => (
              <Button key={a} variant={a === advisor ? "secondary" : "outline"} aria-pressed={a === advisor} className={`h-11 px-2 md:h-11 ${a === advisor ? "ring-1 ring-primary" : ""}`} onClick={() => choose(a)}>
                {t(`story:advisor.tabs.${a}`)}
              </Button>
            ))}
          </div>
          <div className="space-y-3" aria-live="polite">
            <p className="rounded-lg bg-muted p-3">{t(`story:advisor.intros.${advisor}`)}</p>
            {talk.map((m, i) => (
              <p key={i} className={`whitespace-pre-wrap break-words rounded-lg p-3 ${m.role === "user" ? "ml-8 bg-primary/15" : "bg-muted"}`}>{m.content}</p>
            ))}
            {sending === advisor && talk.at(-1)?.role === "user" && <p className="flex items-center gap-2 text-muted-foreground"><Loader2 className="h-4 w-4 animate-spin" aria-hidden />{t("story:advisor.thinking")}</p>}
            <div ref={end} />
          </div>
        </>
      )}
    </Sheet>
  );
};
