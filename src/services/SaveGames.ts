import { supabase } from '@/integrations/supabase/client';
import type { GameState } from '@/lib/game/NewGame';
import type { TablesInsert } from '@/integrations/supabase/types';
import { touchLocalGame } from '@/services/LocalGame';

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
  touchLocalGame();
};

/** Der zuletzt gespeicherte Stand, egal auf welchem Platz; null ohne Spielstand. */
export const latestGame = async (userId: string): Promise<{ state: GameState; savedAt: number } | null> => {
  const { data, error } = await supabase
    .from('save_games')
    .select('game_state, updated_at')
    .eq('user_id', userId)
    .order('updated_at', { ascending: false })
    .limit(1);
  if (error) throw error;
  return data?.length ? { state: data[0].game_state as unknown as GameState, savedAt: Date.parse(data[0].updated_at) } : null;
};
