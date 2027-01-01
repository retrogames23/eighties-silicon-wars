import type { Target } from "@/lib/game/Desk";
import { AdvisorSheet } from "@/components/sheets/AdvisorSheet";
import { AreaSheet } from "@/components/sheets/AreaSheet";
import { DeviceSheet } from "@/components/sheets/DeviceSheet";
import { AccountSheet, ForecastSheet, HeadquartersSheet, ProjectsSheet, ReportsSheet, ValueSheet } from "@/components/sheets/FirmSheets";
import { RivalSheet, SalesSheet, SegmentSheet } from "@/components/sheets/MarketSheets";
import { CreditSheet, InvestorSheet, LoanSheet } from "@/components/sheets/MoneySheets";
import { OrderSheet } from "@/components/sheets/OrderSheet";
import { PactSheet } from "./PactSheet";
import { PitchSheet } from "@/components/sheets/PitchSheet";
import { CapacitySheet, FamiliesSheet, SupplySheet } from "@/components/sheets/ProductionSheets";

/** Bereiche und die Werkstatt sind eigene Bildschirme, alles andere ist ein Blatt. */
export type SheetTarget = Exclude<Target, { kind: "tab" } | { kind: "workshop" }>;

export const GameSheet = ({ target }: { target: SheetTarget }) => {
  switch (target.kind) {
    case "device": return <DeviceSheet key={target.id} id={target.id} />;
    case "area": return <AreaSheet key={target.area} area={target.area} />;
    case "rival": return <RivalSheet key={target.id} id={target.id} />;
    case "segment": return <SegmentSheet key={target.segment} segment={target.segment} />;
    case "investor": return <InvestorSheet key={target.id} id={target.id} />;
    case "capacity": return <CapacitySheet />;
    case "supply": return <SupplySheet />;
    case "families": return <FamiliesSheet />;
    case "credit": return <CreditSheet />;
    case "loan": return <LoanSheet />;
    case "pitch": return <PitchSheet />;
    case "projects": return <ProjectsSheet />;
    case "sales": return <SalesSheet />;
    case "value": return <ValueSheet />;
    case "account": return <AccountSheet />;
    case "reports": return <ReportsSheet />;
    case "headquarters": return <HeadquartersSheet />;
    case "order": return <OrderSheet />;
    case "pact": return <PactSheet />;
    case "forecast": return <ForecastSheet />;
    case "advisor": return <AdvisorSheet />;
  }
};
