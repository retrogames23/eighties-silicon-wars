import { createContext } from "react";

/** „miami“ färbt auch Fenster ein, die aus einer Szene heraus aufgehen: Sie hängen im Dokument außerhalb davon. */
export const SceneContext = createContext<"" | "miami">("");
