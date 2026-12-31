import { supabase } from '@/integrations/supabase/client';
import type { TablesInsert } from '@/integrations/supabase/types';

/** Platz 0 gehört dem automatischen Speichern, 1 bis 5 wählt der Spieler selbst. */
export const AUTOSAVE_SLOT = 0;

/** Legt einen Spielstand auf den Platz und ersetzt, was dort lag. */
export const storeGame = async (userId: string, slot: number, name: string, state: unknown): Promise<void> => {
  const { error } = await supabase.from('save_games').upsert({
    user_id: userId,
    slot_number: slot,
    save_name: name,
    game_state: state as TablesInsert<"save_games">["game_state"],
    updated_at: new Date().toISOString(),
  }, { onConflict: 'user_id,slot_number' });
  if (error) throw error;
};
