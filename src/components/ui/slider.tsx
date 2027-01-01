import * as React from "react";
import * as SliderPrimitive from "@radix-ui/react-slider";

import { cn } from "@/lib/utils";

interface SliderProps extends React.ComponentPropsWithoutRef<typeof SliderPrimitive.Root> {
  /** Der Wert, wie ihn Vorleseprogramme ansagen sollen, etwa „20.000 $“. */
  valueText?: string;
}

/**
 * Mit dem Finger lässt sich der Regler nur am Griff verstellen. Wer auf der Leiste ansetzt, will die Seite
 * schieben. `preventDefault` hält hier nur Radix an, das Scrollen regelt `touch-action`.
 */
const gripOnly = (event: React.PointerEvent) => {
  if (event.pointerType === "touch" && !(event.target as Element).closest('[role="slider"]')) event.preventDefault();
};

const Slider = React.forwardRef<React.ElementRef<typeof SliderPrimitive.Root>, SliderProps>(
  ({ className, valueText, "aria-label": label, "aria-labelledby": labelledBy, ...props }, ref) => (
    <SliderPrimitive.Root
      ref={ref}
      className={cn("relative flex min-h-[44px] w-full select-none items-center", className)}
      // Radix setzt hier selbst „none“, deshalb als style statt als Klasse.
      style={{ touchAction: "pan-y" }}
      onPointerDown={gripOnly}
      onPointerMove={gripOnly}
      onPointerUp={gripOnly}
      {...props}
    >
      <SliderPrimitive.Track className="relative h-2 w-full grow overflow-hidden rounded-full bg-secondary">
        <SliderPrimitive.Range className="absolute h-full bg-primary" />
      </SliderPrimitive.Track>
      <SliderPrimitive.Thumb
        aria-label={label}
        aria-labelledby={labelledBy}
        aria-valuetext={valueText}
        className="relative block h-7 w-7 touch-none rounded-full border-2 border-primary bg-background ring-offset-background transition-colors before:absolute before:-inset-2 before:content-[''] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:pointer-events-none disabled:opacity-50"
      />
    </SliderPrimitive.Root>
  ),
);
Slider.displayName = SliderPrimitive.Root.displayName;

export { Slider };
