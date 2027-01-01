import { formatCurrency } from "@/lib/formatters";
import { useState, useEffect } from 'react';
import { Card } from '@/components/ui/card';
import { ConfirmButton } from '@/components/ConfirmButton';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Badge } from '@/components/ui/badge';
import { Save, Upload, Trash2, Calendar } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import type { Database } from '@/integrations/supabase/types';
import type { User } from '@supabase/supabase-js';
import { ComputerModel } from '@/types/ComputerModel';
import { AUTOSAVE_SLOT, storeGame } from '@/services/SaveGames';
import { toast } from 'sonner';
import { useTranslation } from 'react-i18next';
import { useNavigate, useLocation } from 'react-router-dom';

interface Budget {
  marketing: number;
  development: number;
  research: number;
}

interface GameState {
  company: {
    name: string;
    logo: string;
    cash: number;
    employees: number;
    reputation: number;
    marketShare: number;
    monthlyIncome: number;
    monthlyExpenses: number;
    hardwareIncome?: number;
    additionalRevenue?: {
      softwareLicenses: { games: number; office: number };
      supportService: { b2c: number; b2b: number };
    };
  };
  quarter: number;
  year: number;
  models: ComputerModel[];
  budget: Budget;
  competitors: any[];
  customChips: any[];
  totalRevenue: number;
}

interface SaveGameManagerProps {
  gameState: GameState;
  onLoadGame: (gameState: any) => void | Promise<void>;
  isOpen: boolean;
  onClose: () => void;
  user?: User | null;
}

type SaveGame = Database['public']['Tables']['save_games']['Row'];

export const SaveGameManager = ({ gameState, onLoadGame, isOpen, onClose, user }: SaveGameManagerProps) => {
  const { t, i18n } = useTranslation(['toast', 'common', 'ui']);
  const tSgm = (key: string, opts: Record<string, unknown> = {}) => t(`ui:saveGameManager.${key}`, opts);
  const [saves, setSaves] = useState<SaveGame[]>([]);
  const [loading, setLoading] = useState(false);
  const [saveName, setSaveName] = useState('');
  const [selectedSlot, setSelectedSlot] = useState<number | null>(null);

  const navigate = useNavigate();
  const location = useLocation();

  // Check if Supabase is properly configured
  const supabaseReady = !!supabase;

  const loadSaves = async () => {
    if (!supabaseReady) {
      toast.error(t('toast:saveGame.supabaseNotConfigured'));
      return;
    }

    if (!user) {
      toast.error(t('toast:saveGame.loginRequired'));
      return;
    }

    setLoading(true);
    try {
      const { data, error } = await supabase
        .from('save_games')
        .select('*')
        .eq('user_id', user.id)
        .order('slot_number', { ascending: true });

      if (error) throw error;
      setSaves(data || []);
    } catch (error) {
      console.error('Fehler beim Laden der Spielstände:', error);
      toast.error(t('toast:saveGame.loadListError'));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (isOpen && supabaseReady) {
      void loadSaves();
    }
    // Nur beim Öffnen laden, nicht bei jedem Zeichnen.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, supabaseReady]);

  const saveGame = async (slotNumber: number, name: string) => {
    if (!supabaseReady) {
      toast.error(t('toast:saveGame.supabaseNotConfigured'));
      return;
    }

    if (!user) {
      toast.error(t('toast:saveGame.loginRequiredSave'));
      return;
    }

    setLoading(true);
    try {
      await storeGame(user.id, slotNumber, name || tSgm('defaultName', { slot: slotNumber }), gameState);
      toast.success(t('toast:saveGame.saved'));
      void loadSaves();
      setSaveName('');
      setSelectedSlot(null);
    } catch (error) {
      console.error('Fehler beim Speichern:', error);
      toast.error(t('toast:saveGame.saveError'));
    } finally {
      setLoading(false);
    }
  };

  const loadGame = async (save: SaveGame) => {
    try {
      await onLoadGame(save.game_state as unknown as GameState);
      toast.success(t('toast:saveGame.loaded'));
      onClose();
    } catch (error) {
      console.error('Fehler beim Laden:', error);
      toast.error(t('toast:saveGame.loadError'));
    }
  };

  const deleteSave = async (save: SaveGame) => {
    if (!supabaseReady) {
      toast.error(t('toast:saveGame.supabaseNotConfigured'));
      return;
    }

    setLoading(true);
    try {
      const { error } = await supabase
        .from('save_games')
        .delete()
        .eq('id', save.id);

      if (error) throw error;
      
      toast.success(t('toast:saveGame.deleted'));
      void loadSaves();
    } catch (error) {
      console.error('Fehler beim Löschen:', error);
      toast.error(t('toast:saveGame.deleteError'));
    } finally {
      setLoading(false);
    }
  };

  const formatDate = (dateString: string) => {
    const locale = (i18n.language || 'de').toLowerCase().startsWith('en') ? 'en-US' : 'de-DE';
    return new Date(dateString).toLocaleDateString(locale, {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    });
  };

  const getEmptySlots = () => {
    const usedSlots = saves.map(save => save.slot_number);
    const emptySlots: number[] = [];
    for (let i = 1; i <= 5; i++) {
      if (!usedSlots.includes(i)) {
        emptySlots.push(i);
      }
    }
    return emptySlots;
  };

  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle className="font-mono text-xl text-primary">
            {tSgm('title')}
          </DialogTitle>
        </DialogHeader>

        <div className="min-w-0 space-y-4">
          {/* Supabase Status Check */}
          {!supabaseReady ? (
            <Card className="p-4 border border-destructive/50 bg-destructive/10">
              <div className="text-center text-sm font-mono">
                <p className="text-destructive mb-2">{tSgm('notConfigured')}</p>
                <p className="text-muted-foreground text-xs">
                  {tSgm('notConfiguredDesc')}
                </p>
              </div>
            </Card>
          ) : !user ? (
            <Card className="p-4 border border-amber-500/50 bg-amber-500/10">
              <div className="text-center text-sm font-mono">
                <p className="text-amber-600 mb-2">{tSgm('loginRequired')}</p>
                <p className="text-muted-foreground text-xs mb-4">
                  {tSgm('loginRequiredDesc')}
                </p>
                <Button 
                  onClick={() => {
                    onClose();
                    void navigate('/auth', { state: { from: location.pathname + location.search + location.hash } });
                  }}
                  size="sm"
                  className="mb-2"
                >
                  {tSgm('signInNow')}
                </Button>
                <p className="text-xs text-muted-foreground">
                  {tSgm('noAccountHint')}
                </p>
              </div>
            </Card>
          ) : null}

          {/* Vorhandene Spielstände */}
          {user && (
            <div className="space-y-2">
              <h3 className="font-mono text-sm text-muted-foreground">
                {tSgm('savedGames')}
              </h3>
              <p className="text-xs text-muted-foreground">{tSgm('autoHint')}</p>
            
            {saves.length === 0 ? (
              <Card className="p-4 text-center text-muted-foreground font-mono text-sm">
                {tSgm('noSaves')}
              </Card>
            ) : (
              saves.map((save) => (
                <Card key={save.id} className="p-4 bg-card/50 border border-primary/20">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="min-w-0 flex-1 basis-60">
                      <div className="flex items-center gap-2 mb-1">
                        <Badge variant="outline" className="font-mono text-xs">
                          {save.slot_number === AUTOSAVE_SLOT ? tSgm('auto') : `${tSgm('slot')} ${save.slot_number}`}
                        </Badge>
                        <span className="font-mono text-sm text-primary">
                          {save.save_name}
                        </span>
                      </div>
                      
                      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground font-mono">
                        <span>{tSgm('company')}: {(save.game_state as unknown as GameState).company?.name}</span>
                        <span>{tSgm('round')}: Q{(save.game_state as unknown as GameState).quarter}/{(save.game_state as unknown as GameState).year}</span>
                        <span>{tSgm('money')}: {formatCurrency((save.game_state as unknown as GameState).company?.cash ?? 0)}</span>
                        <span className="flex items-center gap-1">
                          <Calendar className="w-3 h-3" />
                          {formatDate(save.updated_at)}
                        </span>
                      </div>
                    </div>
                    
                    <div className="flex gap-2">
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => loadGame(save)}
                        disabled={loading}
                        className="font-mono"
                      >
                        <Upload className="w-3 h-3 mr-1" />
                        {tSgm('load')}
                      </Button>
                      <ConfirmButton
                        size="sm"
                        variant="outline"
                        disabled={loading}
                        className="font-mono text-destructive hover:text-destructive"
                        aria-label={tSgm('deleteLabel', { name: save.save_name })}
                        destructive
                        question={tSgm('deleteQuestion', { name: save.save_name })}
                        consequence={tSgm('deleteConsequence')}
                        action={tSgm('deleteAction')}
                        onConfirm={() => deleteSave(save)}
                      >
                        <Trash2 className="w-4 h-4" />
                      </ConfirmButton>
                    </div>
                  </div>
                </Card>
              ))
            )}
          </div>
          )}

          {/* Neuen Spielstand speichern */}
          {user && getEmptySlots().length > 0 && (
            <div className="space-y-2">
              <h3 className="font-mono text-sm text-muted-foreground">
                {tSgm('saveNew')}
              </h3>
              
              <Card className="p-4 bg-card/50 border border-primary/20">
                <div className="space-y-3">
                  <Input
                    placeholder={tSgm('namePlaceholder')}
                    value={saveName}
                    onChange={(e) => setSaveName(e.target.value)}
                    className="font-mono"
                  />
                  
                  <div className="flex gap-2 flex-wrap">
                    {getEmptySlots().map((slot) => (
                      <Button
                        key={slot}
                        size="sm"
                        variant={selectedSlot === slot ? "default" : "outline"}
                        onClick={() => setSelectedSlot(slot)}
                        className="font-mono"
                      >
                        {tSgm('slot')} {slot}
                      </Button>
                    ))}
                  </div>
                  
                  <Button
                    onClick={() => selectedSlot && saveGame(selectedSlot, saveName)}
                    disabled={!selectedSlot || loading}
                    className="w-full font-mono"
                  >
                    <Save className="w-4 h-4 mr-2" />
                    {tSgm('saveButton')}
                  </Button>
                </div>
              </Card>
            </div>
          )}

          {saves.length > 0 && getEmptySlots().length === 0 && (
            <Card className="p-4 text-center text-muted-foreground font-mono text-sm bg-card/30">
              {tSgm('allSlotsFull')}
            </Card>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
};