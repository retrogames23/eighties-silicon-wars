/**
 * Gemeinsame Formatierungsfunktionen für die gesamte Anwendung
 */

export const formatCurrency = (amount: number): string =>
  `${amount < 0 ? '−' : ''}$${Math.abs(amount).toLocaleString()}`;