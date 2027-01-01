import type { ReactNode } from "react";
import { AlertTriangle, ChevronRight, type LucideIcon } from "lucide-react";
import { useTranslation } from "react-i18next";

/** Eine Seite besteht aus wenigen kurzen Listen. Einzelheiten stehen auf Blättern. */
export const Section = ({ title, aside, children }: { title?: string; aside?: ReactNode; children: ReactNode }) => (
  <section>
    {title && (
      <div className="mb-2 flex items-baseline justify-between gap-3 px-1">
        <h2 className="font-semibold">{title}</h2>
        {aside && <span className="text-right text-xs text-muted-foreground">{aside}</span>}
      </div>
    )}
    <ul className="divide-y overflow-hidden rounded-lg border bg-card">{children}</ul>
  </section>
);

interface RowProps {
  icon?: LucideIcon;
  title: ReactNode;
  detail?: ReactNode;
  value?: ReactNode;
  /** Zweite Zeile unter dem Wert. */
  note?: ReactNode;
  warning?: boolean;
  faded?: boolean;
  onClick?: () => void;
  /** Knopf am Ende der Zeile. */
  action?: ReactNode;
}

export const Row = ({ icon: Icon, title, detail, value, note, warning = false, faded = false, onClick, action }: RowProps) => {
  const body = (
    <>
      {Icon && <Icon className="h-5 w-5 shrink-0 text-muted-foreground" aria-hidden />}
      <span className="min-w-0 flex-1">
        <span className="block break-words text-[15px] font-medium leading-snug">{title}</span>
        {detail && (
          <span className={`mt-0.5 block text-xs ${warning ? "text-amber" : "text-muted-foreground"}`}>
            {warning && <AlertTriangle className="mr-1 inline h-3.5 w-3.5 align-[-2px]" aria-hidden />}{detail}
          </span>
        )}
      </span>
      {value !== undefined && (
        <span className="shrink-0 text-right text-sm leading-snug">
          <span className="block font-semibold">{value}</span>
          {note && <span className="block text-xs text-muted-foreground">{note}</span>}
        </span>
      )}
    </>
  );
  const shape = `flex min-h-[56px] min-w-0 flex-1 items-center gap-3 px-3 py-2 text-left ${faded ? "text-muted-foreground" : ""}`;
  return (
    <li className="flex items-stretch">
      {onClick ? (
        <button type="button" onClick={onClick} className={`${shape} hover:bg-muted/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring`}>
          {body}
          {!action && <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden />}
        </button>
      ) : <div className={shape}>{body}</div>}
      {action && <div className="flex shrink-0 items-center pr-2">{action}</div>}
    </li>
  );
};

/** Bezeichnung und Wert untereinander; `null` lässt eine Zeile weg. */
export const Facts = ({ rows, total }: { rows: ([label: string, value: ReactNode] | null | false)[]; total?: [string, ReactNode] }) => (
  <dl className="space-y-1.5">
    {rows.map(row => row && (
      <div key={row[0]} className="flex justify-between gap-4">
        <dt className="text-muted-foreground">{row[0]}</dt><dd className="text-right">{row[1]}</dd>
      </div>
    ))}
    {total && (
      <div className="flex justify-between gap-4 border-t pt-1.5 font-semibold"><dt>{total[0]}</dt><dd className="text-right">{total[1]}</dd></div>
    )}
  </dl>
);

/** Zwei bis vier Zahlen nebeneinander. */
export const Figures = ({ items }: { items: [label: string, value: ReactNode][] }) => (
  <dl className="flex flex-wrap gap-x-6 gap-y-2 px-1">
    {items.map(([label, value]) => (
      <div key={label}><dt className="text-xs text-muted-foreground">{label}</dt><dd className="font-semibold">{value}</dd></div>
    ))}
  </dl>
);

export const Part = ({ title, children }: { title: string; children: ReactNode }) => (
  <section className="space-y-2 border-t pt-4"><h3 className="font-semibold">{title}</h3>{children}</section>
);

/** Die Regel hinter einer Zahl, für alle, die nachfragen. */
export const Why = ({ title, children }: { title?: string; children: ReactNode }) => {
  const { t } = useTranslation("desk");
  return (
    <details className="group">
      <summary className="inline-flex min-h-[44px] cursor-pointer list-none items-center gap-1 text-muted-foreground underline decoration-dotted underline-offset-4 [&::-webkit-details-marker]:hidden">
        {title ?? t("why")}<ChevronRight className="h-4 w-4 transition-transform group-open:rotate-90" aria-hidden />
      </summary>
      <div className="space-y-2 pb-1 text-muted-foreground">{children}</div>
    </details>
  );
};
