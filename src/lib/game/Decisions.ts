// ============================================================================
// Decisions — was der Spieler in diesem Quartal entschieden hat, und der Weg zurück.
//
// Jede Entscheidung merkt sich den Spielstand davor. Deshalb braucht fast keine eine
// Rückfrage. Endgültiges (Anteile verkaufen, Runde beenden) leert die Liste.
// ============================================================================

/** Woran man die Entscheidung erkennt. Gleiche Schlüssel hintereinander zählen als eine. */
export interface DecisionLabel {
  key: string;
  /** Text unter `desk:done.*`. */
  text: string;
  params?: Record<string, string | number>;
}

export interface Past<S> extends DecisionLabel { before: S }

export interface Timeline<S> { state: S; past: Past<S>[] }

export const begin = <S>(state: S): Timeline<S> => ({ state, past: [] });

export function decide<S>(t: Timeline<S>, label: DecisionLabel, change: (s: S) => S): Timeline<S> {
  const state = change(t.state);
  if (state === t.state) return t;
  const last = t.past.at(-1);
  // Fünfmal auf „+“ getippt ist eine Entscheidung, nicht fünf.
  const past = last?.key === label.key
    ? [...t.past.slice(0, -1), { ...label, before: last.before }]
    : [...t.past, { ...label, before: t.state }];
  return { state, past };
}

export function undo<S>(t: Timeline<S>): Timeline<S> {
  const last = t.past.at(-1);
  return last ? { state: last.before, past: t.past.slice(0, -1) } : t;
}

/** Endgültig: Danach führt kein Weg mehr zurück. */
export const commit = <S>(t: Timeline<S>, change: (s: S) => S): Timeline<S> => begin(change(t.state));

/** Kein Zug des Spielers, etwa ein nachgelieferter Artikel: bleibt auch nach dem Rückgängigmachen. */
export const amend = <S>(t: Timeline<S>, change: (s: S) => S): Timeline<S> =>
  ({ state: change(t.state), past: t.past.map(p => ({ ...p, before: change(p.before) })) });
