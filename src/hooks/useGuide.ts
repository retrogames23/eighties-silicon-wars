import { useState } from "react";

const KEY = "guide.off";
const read = () => { try { return localStorage.getItem(KEY) === "1"; } catch { return false; } };

/** Ob das erste Jahr geführt wird. Wer es ausblendet, hat auch in der nächsten Partie Ruhe. */
export function useGuide() {
  const [shown, setShown] = useState(() => !read());
  const show = (next: boolean) => {
    setShown(next);
    try { if (next) localStorage.removeItem(KEY); else localStorage.setItem(KEY, "1"); } catch { /* ohne Speicher gilt es bis zum Neuladen */ }
  };
  return { shown, show };
}
