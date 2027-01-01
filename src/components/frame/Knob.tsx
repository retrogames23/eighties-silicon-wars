import type { ComponentProps } from "react";

/** Runder Knopf am Gehäuse, auf Wunsch beschriftet. */
export const Knob = ({ label, children, className = "", ...button }: ComponentProps<"button"> & { label?: string }) => (
  <button
    type="button" {...button}
    className={`flex min-h-[44px] min-w-[44px] shrink-0 flex-col items-center justify-center gap-1.5 rounded-md text-xs font-semibold leading-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${className}`}
  >
    <span className="knob flex h-8 w-8 items-center justify-center rounded-full">{children}</span>
    {label && <span aria-hidden>{label}</span>}
  </button>
);
