import { useState } from "react";
import { Tv } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Knob } from "@/components/frame/Knob";
import { hasScanlines, toggleScanlines } from "@/lib/screen";

export const ScanlineButton = ({ label }: { label: string }) => {
  const { t } = useTranslation("ui");
  const [on, setOn] = useState(hasScanlines);
  const name = t(on ? "screen.linesOff" : "screen.linesOn");
  return (
    <Knob label={label} title={name} aria-label={name} aria-pressed={on} onClick={() => setOn(toggleScanlines())}>
      <Tv className={`h-4 w-4 ${on ? "" : "opacity-50"}`} />
    </Knob>
  );
};
