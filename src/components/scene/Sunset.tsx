import type { ReactNode } from "react";

const PALM = "M0 0c2-26 1-50-4-74 8 2 13 9 15 17 1-11-4-19-14-21 9-5 19-3 26 4-5-11-16-15-27-10 3-8 10-13 19-14-12-4-21 2-23 12-5-9-14-13-25-9 9 1 15 6 18 13-11-3-21 1-25 11 7-6 15-8 23-6-9 4-14 12-12 22 3-8 8-14 15-17 4 23 4 47 0 72z";

/** Sonnenuntergang über Miami: Kopf für die großen Momente, mit Überschrift im Himmel. */
export const Sunset = ({ children, top = false }: { children: ReactNode; /** Schließt oben mit der Seite ab. */ top?: boolean }) => (
  <div className={`relative -mx-4 overflow-hidden border-b-4 md:-mx-8 ${top ? "-mt-4 md:mt-0" : "border-t-4"}`}>
    <svg aria-hidden viewBox="0 0 390 190" preserveAspectRatio="xMidYMax slice" className="block h-48 w-full md:h-60">
      <defs>
        <linearGradient id="sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#d4007a" /><stop offset=".6" stopColor="#ff3a9d" /><stop offset="1" stopColor="#ffb03d" /></linearGradient>
        <linearGradient id="sun" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#fff04f" /><stop offset="1" stopColor="#ffb02e" /></linearGradient>
      </defs>
      <rect width="390" height="190" fill="url(#sky)" />
      <circle cx="195" cy="150" r="66" fill="url(#sun)" />
      {[104, 116, 128, 139].map((y, i) => <rect key={y} x="120" y={y} width="150" height={2 + i * 1.3} fill="#ff6f8f" />)}
      <rect y="150" width="390" height="40" fill="#1d9fd8" />
      {[156, 164, 173].map((y, i) => <rect key={y} x={150 - i * 14} y={y} width={90 + i * 28} height="3" fill="#ffe23d" />)}
      <g fill="#151136">
        <path d="M0 190v-12c60-10 90-4 120 12zM390 190v-14c-55-10-85-4-116 14z" />
        <path d={PALM} transform="translate(42 184) scale(1.35)" /><path d={PALM} transform="translate(78 186) scale(-.9 .95)" />
        <path d={PALM} transform="translate(350 184) scale(-1.35 1.35)" /><path d={PALM} transform="translate(314 186) scale(.9 .9)" />
      </g>
    </svg>
    <div className="absolute inset-x-0 top-0 px-5 pt-6 text-center text-white [text-shadow:2px_2px_0_#151136]">{children}</div>
  </div>
);
