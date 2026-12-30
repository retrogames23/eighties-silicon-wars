// Übernahme alter Spielstände: Vor der Umstellung lagen Team, Kredite,
// VC-Runden, Personas und Welt-Events je BENUTZER in der Datenbank. Beim ersten
// Laden eines solchen Spielstands werden sie einmalig in die Partie kopiert.
// Die Tabellen werden nur gelesen, nie verändert.

import { supabase } from "@/integrations/supabase/client";
import { emptyPlaythrough, type PlaythroughData } from "@/lib/game/Playthrough";

export async function importLegacyPlaythrough(userId: string): Promise<PlaythroughData> {
  const [staff, loans, vcRounds, competitors, events] = await Promise.all([
    supabase.from("staff").select("*").eq("user_id", userId).order("created_at", { ascending: true }),
    supabase.from("loans").select("*").eq("user_id", userId).eq("status", "active").order("created_at", { ascending: true }),
    supabase.from("vc_rounds").select("*").eq("user_id", userId).order("round_number", { ascending: true }),
    supabase.from("ai_competitors").select("*").eq("user_id", userId),
    supabase.from("ai_world_events").select("*").eq("user_id", userId).gt("remaining_quarters", 0),
  ]);
  // Lieber gar nicht laden als Schulden oder Team stillschweigend verlieren.
  const failed = [staff, loans, vcRounds, competitors, events].find(r => r.error);
  if (failed?.error) throw failed.error;

  return {
    ...emptyPlaythrough(),
    staff: (staff.data ?? []) as unknown as PlaythroughData["staff"],
    loans: (loans.data ?? []) as unknown as PlaythroughData["loans"],
    vcRounds: (vcRounds.data ?? []) as unknown as PlaythroughData["vcRounds"],
    aiCompetitors: (competitors.data ?? []) as unknown as PlaythroughData["aiCompetitors"],
    worldEvents: (events.data ?? []) as unknown as PlaythroughData["worldEvents"],
  };
}
