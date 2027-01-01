/** Die Bildröhre über der Seite. `desk`: im Spiel, mit der Rundentaste im Gehäuse. */
export const Glass = ({ desk = false }: { desk?: boolean }) => <div aria-hidden className={`glass ${desk ? "glass-desk" : ""}`} />;
