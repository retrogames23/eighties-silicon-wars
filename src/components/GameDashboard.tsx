import { useEffect, useRef, useState } from "react";
import { BarChart3, Building2, Landmark, Monitor, Users, type LucideIcon } from "lucide-react";
import { useTranslation } from "react-i18next";
import { DevicesPage } from "@/components/areas/DevicesPage";
import { FirmPage } from "@/components/areas/FirmPage";
import { MarketPage } from "@/components/areas/MarketPage";
import { MoneyPage } from "@/components/areas/MoneyPage";
import { TeamPage } from "@/components/areas/TeamPage";
import { SidePanel } from "@/components/desk/SidePanel";
import { TurnBar } from "@/components/frame/TurnBar";
import { GameSheet, type SheetTarget } from "@/components/sheets/GameSheet";
import { ReadinessSheet } from "@/components/sheets/ReadinessSheet";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useBackLayer } from "@/hooks/useBackLayer";
import { useForecast } from "@/hooks/useForecast";
import { GameContext } from "@/hooks/useGame";
import type { useTimeline } from "@/hooks/useTimeline";
import { openDecisions, type Target } from "@/lib/game/Desk";
import { guideStep, withSeen } from "@/lib/game/Guide";
import type { ReadinessIssue } from "@/lib/game/TurnReadiness";

interface GameDashboardProps {
  timeline: ReturnType<typeof useTimeline>;
  /** Das Quartal wird gerade abgerechnet. */
  busy: boolean;
  /** Die Redaktion schreibt noch; so lange wartet die nächste Runde. */
  writing: boolean;
  /** Was die Runde aufhält. */
  issues: ReadinessIssue[];
  onDismissIssues: () => void;
  onProceedAnyway: () => void;
  guided: boolean;
  onHideGuide: () => void;
  onNextTurn: () => void;
  /** Mit Familie: Nachfolger entwickeln. */
  onOpenWorkshop: (family?: string) => void;
  /** Der offene Bereich. Er liegt außen, damit er den Besuch in der Werkstatt übersteht. */
  tab: DashboardTab;
  onTabChange: (tab: DashboardTab) => void;
}

export type DashboardTab = "account" | "development" | "market" | "management" | "financing";

const TABS: { id: DashboardTab; label: string; icon: LucideIcon; page: () => React.ReactNode }[] = [
  { id: "account", label: "overview", icon: Building2, page: FirmPage },
  { id: "development", label: "development", icon: Monitor, page: DevicesPage },
  { id: "market", label: "market", icon: BarChart3, page: MarketPage },
  { id: "management", label: "management", icon: Users, page: TeamPage },
  { id: "financing", label: "financing", icon: Landmark, page: MoneyPage },
];

/**
 * Die Firma: fünf kurze Seiten, auf denen man sieht, und Blätter, auf denen man entscheidet.
 * Navigation und Rundenknopf liegen am Handy unten, sonst links; ab 1280 Pixeln steht rechts die Aussicht.
 */
export const GameDashboard = ({
  timeline, busy, writing, issues, onDismissIssues, onProceedAnyway, guided, onHideGuide, onNextTurn, onOpenWorkshop, tab, onTabChange,
}: GameDashboardProps) => {
  const { t } = useTranslation(["ui", "desk"]);
  const { gameState: game, last, decide, undo, commit, amend } = timeline;
  const { forecast, items } = useForecast(game);
  const [sheet, setSheet] = useState<SheetTarget | null>(null);
  const asking = issues.length > 0;
  const close = () => { setSheet(null); if (asking) onDismissIssues(); };
  useBackLayer(sheet !== null || asking, close);

  // Auch ein Tipp auf den offenen Bereich führt nach oben.
  const openTab = (next: DashboardTab) => {
    setSheet(null);
    onTabChange(next);
    window.scrollTo(0, 0);
  };
  const open = (target: Target) => {
    amend(g => withSeen(g, target));
    if (target.kind === "tab") openTab(target.tab);
    else if (target.kind === "workshop") onOpenWorkshop(target.family);
    else setSheet(target);
  };

  /** 1 bis 5 öffnen die Bereiche, Strg+Z nimmt zurück. */
  const onKey = (e: KeyboardEvent) => {
    const typing = e.target instanceof HTMLElement && (e.target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName));
    // Über allem, was nicht dieses Blatt ist, gehören die Tasten jemand anderem.
    if (busy || typing || (!sheet && !asking && document.querySelector('[role="dialog"], [role="alertdialog"]'))) return;
    if ((e.ctrlKey || e.metaKey) && !e.shiftKey && e.key.toLowerCase() === "z" && last) {
      e.preventDefault();
      undo();
    } else if (!e.ctrlKey && !e.metaKey && !e.altKey && !sheet && !asking && TABS[Number(e.key) - 1]) openTab(TABS[Number(e.key) - 1].id);
  };
  const keys = useRef(onKey);
  useEffect(() => { keys.current = onKey; });
  useEffect(() => {
    const listen = (e: KeyboardEvent) => keys.current(e);
    window.addEventListener("keydown", listen);
    return () => window.removeEventListener("keydown", listen);
  }, []);

  const waiting = openDecisions(items);

  return (
    <GameContext value={{ game, forecast, items, last, guide: guided ? guideStep(game) : null, hideGuide: onHideGuide, decide, undo, commit, amend, open, close }}>
      <Tabs
        value={tab} onValueChange={value => openTab(value as DashboardTab)}
        className="md:grid md:grid-cols-[13rem_minmax(0,1fr)] xl:grid-cols-[13rem_minmax(0,1fr)_23rem]"
      >
        <aside className="case fixed inset-x-0 bottom-0 z-30 flex flex-col pb-[env(safe-area-inset-bottom)] md:sticky md:inset-auto md:top-[var(--bar-top)] md:h-[calc(100vh-var(--bar-top))] md:self-start">
          <TabsList
            aria-label={t("ui:dashboard.areas")}
            className="nav-tube bg-[hsl(30_58%_8%)] text-[hsl(33_67%_58%)] grid h-14 grid-cols-5 gap-0 rounded-none border-t px-1.5 pb-1.5 pt-0 md:h-auto md:bg-transparent md:text-foreground md:flex md:flex-1 md:flex-col md:items-stretch md:justify-start md:gap-1 md:overflow-y-auto md:border-t-0 md:p-3 md:[@media(max-height:30rem)]:gap-0 md:[@media(max-height:30rem)]:py-0"
          >
            {TABS.map(({ id, label, icon: Icon }, i) => (
              <TabsTrigger
                key={id} value={id} onClick={() => tab === id && window.scrollTo(0, 0)}
                className="min-h-[48px] flex-col gap-0.5 rounded-sm px-0 py-1 text-xs data-[state=active]:bg-accent data-[state=active]:text-[hsl(var(--strong))] data-[state=active]:shadow-none md:min-h-[44px] md:[@media(max-height:30rem)]:min-h-0 md:[@media(max-height:30rem)]:flex-1 md:flex-row md:justify-start md:gap-3 md:rounded-md md:px-3 md:text-sm md:data-[state=active]:bg-secondary"
              >
                <span className="relative">
                  <Icon className="h-5 w-5" aria-hidden />
                  {id === "account" && waiting > 0 && (
                    <span className="absolute -right-3 -top-1.5 flex h-[1.125rem] min-w-[1.125rem] items-center justify-center rounded-full bg-[#ffd24a] px-1 text-[13px] font-semibold leading-none text-black" aria-hidden>{waiting}</span>
                  )}
                </span>
                <span>{t(`ui:dashboard.tabs.${label}`)}{id === "account" && waiting > 0 && <span className="sr-only">, {t("desk:open", { count: waiting })}</span>}</span>
                <kbd className="ml-auto hidden font-sans text-[13px] text-muted-foreground lg:inline" aria-hidden>{i + 1}</kbd>
              </TabsTrigger>
            ))}
          </TabsList>
          <TurnBar forecast={forecast} busy={busy || writing} onNextTurn={onNextTurn} onDetails={() => open({ kind: "forecast" })} />
        </aside>

        {/* Während der Abrechnung steht der Stand fest; eine Entscheidung ginge verloren. */}
        <div inert={busy} className="mx-auto w-full max-w-3xl p-4 pb-[calc(var(--bar-bottom)+1rem)] md:p-9">
          {TABS.map(({ id, page: Page }) => <TabsContent key={id} value={id} className="mt-0 space-y-5"><Page /></TabsContent>)}
        </div>

        <aside inert={busy} className="hidden border-l p-6 pt-9 xl:sticky xl:top-[var(--bar-top)] xl:block xl:pr-10 xl:h-[calc(100vh-var(--bar-top))] xl:self-start xl:overflow-y-auto">
          <SidePanel withDesk={tab !== "account"} />
        </aside>
      </Tabs>
      {asking ? <ReadinessSheet issues={issues} onProceed={onProceedAnyway} /> : sheet && <GameSheet target={sheet} />}
    </GameContext>
  );
};
