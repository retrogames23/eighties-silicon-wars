// Bildzeilen und Randschatten der Röhre. Wer sie nicht mag, schaltet sie ab; der Browser merkt es sich.

const KEY = "computer-tycoon.no-scan";
const root = () => document.documentElement.classList;

export const initScreen = () => {
  try {
    if (localStorage.getItem(KEY)) root().add("no-scan");
  } catch { /* Ohne Speicher gilt die Voreinstellung. */ }
};

export const hasScanlines = () => !root().contains("no-scan");

export const toggleScanlines = () => {
  const off = root().toggle("no-scan");
  try {
    if (off) localStorage.setItem(KEY, "1");
    else localStorage.removeItem(KEY);
  } catch { /* Gilt dann nur bis zum Neuladen. */ }
  return !off;
};
