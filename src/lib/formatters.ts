// Beträge und Anteile in der Schreibweise der gewählten Sprache: 1.200 $ auf Deutsch, $1,200 auf Englisch.
import i18next from "i18next";

const language = () => i18next.language || "de";
/** Einheitliches Minuszeichen, auch wo Intl einen Bindestrich setzt. */
const signed = (text: string) => text.replace("-", "−");

/** Betrag in ganzen Dollar. */
export const formatCurrency = (amount: number, locale: string = language()): string =>
  signed(new Intl.NumberFormat(locale, { style: "currency", currency: "USD", maximumFractionDigits: 0 }).format(Math.round(amount) || 0));

/** Wie formatCurrency, ab einer Million gekürzt: „12,3 Mio. $“. */
export const formatCompactCurrency = (amount: number, locale: string = language()): string =>
  Math.abs(amount) < 999_500 ? formatCurrency(amount, locale) : signed(new Intl.NumberFormat(locale, { style: "currency", currency: "USD", notation: "compact", maximumFractionDigits: 1, useGrouping: true }).format(amount || 0));

/** 12.34 → „12,3 %“. */
export const formatPercent = (value: number, locale: string = language()): string =>
  signed(new Intl.NumberFormat(locale, { style: "percent", maximumFractionDigits: 1 }).format((value || 0) / 100));

/** 0.12 → „+12 %“, −0.05 → „−5 %“, 0 → „±0 %“. */
export const formatSignedPercent = (share: number): string => {
  const percent = Math.round(share * 100) || 0;
  return `${percent > 0 ? "+" : percent === 0 ? "±" : ""}${formatPercent(percent)}`;
};
