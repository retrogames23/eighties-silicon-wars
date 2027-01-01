import { useEffect, useId, useRef, useState } from "react";
import { Minus, Plus } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import { stepFrom } from "@/lib/game/steps";
import { formatters } from "@/lib/i18n";

interface Props {
  label: string;
  value: number;
  step: number;
  min?: number;
  max?: number;
  /** Betrag in Dollar; das Zeichen steht, wo die Sprache es setzt. */
  money?: boolean;
  disabled?: boolean;
  onChange: (value: number) => void;
  /** Ein Tipp übernimmt die Empfehlung. */
  advice?: { text: string; active: boolean; onAccept: () => void };
}

const HOLD_AFTER = 450;
const HOLD_EVERY = 90;

/** Zahl mit großen Tasten. Gedrückt halten läuft weiter; eine getippte Zahl gilt nach kurzer Pause. */
export const Stepper = ({ label, value, step, min = 0, max = Infinity, money = false, disabled = false, onChange, advice }: Props) => {
  const { t, i18n } = useTranslation("desk");
  const id = useId();
  const [draft, setDraft] = useState<string | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const held = useRef(false);
  // Gedrückt halten läuft über viele Darstellungen hinweg und braucht den jeweils letzten Stand.
  const latest = useRef({ value, draft, onChange, step, min, max });
  useEffect(() => { latest.current = { value, draft, onChange, step, min, max }; });

  const set = (n: number) => { if (n !== latest.current.value) latest.current.onChange(n); };
  const move = (direction: 1 | -1) => {
    const now = latest.current;
    setDraft(null);
    set(stepFrom(now.value, direction, now.step, now.min, now.max));
  };
  const release = () => { clearTimeout(timer.current); };
  const press = (direction: 1 | -1) => {
    held.current = false;
    release();
    const again = () => {
      const now = latest.current;
      held.current = true;
      // An der Grenze wird die Taste gesperrt und meldet kein Loslassen mehr.
      if (stepFrom(now.value, direction, now.step, now.min, now.max) === now.value) return;
      move(direction);
      timer.current = setTimeout(again, HOLD_EVERY);
    };
    timer.current = setTimeout(again, HOLD_AFTER);
  };

  const parsed = (text: string | null) => text !== null && /^\d+$/.test(text.trim()) ? Math.min(max, Math.max(min, Number(text))) : null;
  const settle = () => {
    const n = parsed(latest.current.draft);
    if (n !== null) set(n);
    setDraft(null);
  };
  useEffect(() => {
    if (draft === null || !/^\d+$/.test(draft)) return;
    const n = Number(draft);
    if (n < min || n > max) return;
    const wait = setTimeout(() => { if (n !== latest.current.value) latest.current.onChange(n); }, 600);
    return () => clearTimeout(wait);
  }, [draft, min, max]);
  useEffect(() => () => {
    clearTimeout(timer.current);
    // Wird das Blatt zugezogen, gilt auch eine eben getippte Zahl.
    const { draft: text, value: now, onChange: save, min: lowest, max: highest } = latest.current;
    const n = text !== null && /^\d+$/.test(text) ? Number(text) : now;
    if (n !== now && n >= lowest && n <= highest) save(n);
  }, []);

  const key = (direction: 1 | -1, Icon: typeof Plus, name: string, blocked: boolean) => (
    <Button
      type="button" variant="secondary" size="icon" className="h-14 w-16 shrink-0 touch-manipulation select-none md:h-12 md:w-14"
      disabled={disabled || blocked} aria-label={`${label}: ${name}`}
      onPointerDown={() => press(direction)} onPointerUp={release} onPointerLeave={release} onPointerCancel={release}
      onContextMenu={e => e.preventDefault()}
      onClick={() => { if (held.current) held.current = false; else move(direction); }}
    >
      <Icon className="!size-6" />
    </Button>
  );

  return (
    <div>
      <div className="mb-1.5 flex min-h-[44px] items-center justify-between gap-2">
        <label htmlFor={id} className="font-medium">{label}</label>
        {advice && (
          <Button
            type="button" variant="outline" className="h-auto min-h-[44px] whitespace-normal px-3 py-1 text-sm" disabled={disabled || advice.active}
            onClick={() => { setDraft(null); advice.onAccept(); }}
          >{advice.text}</Button>
        )}
      </div>
      <div className="flex items-center gap-2">
        {key(-1, Minus, t("less"), value <= min)}
        <div className="relative min-w-0 flex-1">
          <input
            id={id} type="text" inputMode="numeric" autoComplete="off" disabled={disabled}
            value={draft ?? formatters.number(value)}
            onChange={e => setDraft(e.target.value.replace(/\D/g, ""))} onBlur={settle}
            onFocus={e => e.target.select()}
            onKeyDown={e => { if (e.key === "Enter") e.currentTarget.blur(); }}
            className={`h-14 w-full rounded-md border border-input bg-background text-center text-xl font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50 md:h-12 ${money ? "px-7" : "px-2"}`}
          />
          {money && <span className={`pointer-events-none absolute inset-y-0 flex items-center text-muted-foreground ${i18n.language === "en" ? "left-3" : "right-3"}`} aria-hidden>$</span>}
        </div>
        {key(1, Plus, t("more"), value >= max)}
      </div>
    </div>
  );
};
