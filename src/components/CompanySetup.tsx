import { useState } from "react";
import { Building2, Check, ChevronLeft, Cpu, Monitor, Zap } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { formatCurrency } from "@/lib/formatters";
import { DEFAULT_DIFFICULTY, DIFFICULTY_PROFILES, type DifficultyId } from "@/lib/game/Difficulty";

interface CompanySetupProps {
  onSetupComplete: (setup: CompanySetupData) => void;
  onBack: () => void;
  /** Die Partie in diesem Browser, die beim Gründen ersetzt wird. */
  runningCompany?: string;
}

export interface CompanySetupData {
  name: string;
  logo: string;
  difficulty: DifficultyId;
}

const LOGOS = [
  { id: "cpu", icon: Cpu, name: "cpu" },
  { id: "monitor", icon: Monitor, name: "computer" },
  { id: "building", icon: Building2, name: "corporate" },
  { id: "zap", icon: Zap, name: "innovation" },
];
const LEVELS: DifficultyId[] = ["easy", "normal", "hard"];

/** Name, Logo, Schwierigkeit: alles auf einer Bildschirmseite, und nichts davon ist Pflicht. */
export const CompanySetup = ({ onSetupComplete, onBack, runningCompany }: CompanySetupProps) => {
  const { t } = useTranslation(["company", "common"]);
  const [name, setName] = useState("");
  const [logo, setLogo] = useState(LOGOS[0].id);
  const [difficulty, setDifficulty] = useState<DifficultyId>(DEFAULT_DIFFICULTY);

  return (
    <form
      className="mx-auto flex min-h-screen w-full max-w-lg flex-col justify-center gap-5 p-4"
      onSubmit={e => {
        e.preventDefault();
        onSetupComplete({ name: name.trim() || t("company:namePlaceholder"), logo, difficulty });
      }}
    >
      <h1 className="text-2xl font-semibold">{t("company:title")}</h1>
      {runningCompany && <p className="rounded-md border border-amber/40 bg-amber/10 p-3 text-sm text-amber">{t("company:replaces", { name: runningCompany })}</p>}

      <div className="space-y-2">
        <label htmlFor="company-name" className="font-semibold">{t("company:nameLabel")}</label>
        <Input id="company-name" value={name} maxLength={40} autoComplete="organization" enterKeyHint="done" onChange={e => setName(e.target.value)} placeholder={t("company:namePlaceholder")} className="h-12 text-base" />
      </div>

      <fieldset>
        <legend className="mb-2 font-semibold">{t("company:logoLabel")}</legend>
        <div className="grid grid-cols-4 gap-2">
          {LOGOS.map(({ id, icon: Icon, name: label }) => (
            <label key={id} className="flex h-14 cursor-pointer items-center justify-center rounded-lg border bg-card text-muted-foreground hover:bg-muted/50 has-[:checked]:border-primary has-[:checked]:bg-primary/15 has-[:checked]:text-primary has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ring">
              <input type="radio" name="logo" value={id} checked={logo === id} onChange={() => setLogo(id)} className="sr-only" aria-label={t(`company:logo.${label}`)} />
              <Icon className="h-7 w-7" aria-hidden />
            </label>
          ))}
        </div>
      </fieldset>

      <fieldset>
        <legend className="mb-2 font-semibold">{t("company:difficulty.label")}</legend>
        <div className="divide-y overflow-hidden rounded-lg border bg-card">
          {LEVELS.map(id => (
            <label key={id} className="flex min-h-[56px] cursor-pointer items-center gap-3 px-3 py-2 hover:bg-muted/50 has-[:checked]:bg-primary/15 has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-inset has-[:focus-visible]:ring-ring">
              <input type="radio" name="difficulty" value={id} checked={difficulty === id} onChange={() => setDifficulty(id)} className="sr-only" />
              <span className="min-w-0 flex-1">
                <span className="flex flex-wrap items-baseline justify-between gap-x-3">
                  <span className="font-semibold">{t(`company:difficulty.${id}.label`)}</span>
                  <span className="text-sm">{t("company:difficulty.startingCash", { amount: formatCurrency(DIFFICULTY_PROFILES[id].startingCash) })}</span>
                </span>
                <span className="block text-sm text-muted-foreground">{t(`company:difficulty.${id}.tagline`)}</span>
              </span>
              <Check className={`h-5 w-5 shrink-0 text-primary ${difficulty === id ? "" : "invisible"}`} aria-hidden />
            </label>
          ))}
        </div>
      </fieldset>

      <div className="flex gap-2">
        <Button type="button" variant="outline" size="icon" className="h-12 w-12 shrink-0 md:h-12 md:w-12" onClick={onBack} aria-label={t("common:back")}><ChevronLeft className="!size-5" /></Button>
        <Button type="submit" className="h-12 flex-1 text-base font-semibold md:h-12">{t("company:submit")}</Button>
      </div>
    </form>
  );
};
