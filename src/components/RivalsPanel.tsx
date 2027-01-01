/**
 * RivalsPanel — die sieben Rivalen mit Kasse, Geräten und ihren letzten
 * Entscheidungen samt Grund. Alles kommt aus `gameState.competitors`.
 */

import { formatCompactCurrency, formatCurrency, formatPercent } from "@/lib/formatters";
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Users } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import type { Competitor } from '@/lib/game/types';
import type { RivalMoveKind } from '@/lib/game/RivalTurn';
import { rivalValue } from '@/lib/game/CompanyValue';
import { levelOf, MEGA_PROJECTS } from '@/lib/game/Projects';
import { describeMove } from '@/lib/game/RivalNews';

const MOVE_TONE: Record<RivalMoveKind, string> = {
  price_cut: 'bg-orange-500/15 text-orange-400 border-orange-500/30',
  price_hike: 'bg-blue-500/15 text-blue-400 border-blue-500/30',
  new_model: 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30',
  clearance_sale: 'bg-yellow-500/15 text-yellow-400 border-yellow-500/30',
  new_line: 'bg-cyan-500/15 text-cyan-400 border-cyan-500/30',
  new_project: 'bg-fuchsia-500/15 text-fuchsia-400 border-fuchsia-500/30',
  supply_deal: 'bg-blue-500/15 text-blue-400 border-blue-500/30',
  marketing_push: 'bg-purple-500/15 text-purple-400 border-purple-500/30',
  layoffs: 'bg-red-500/15 text-red-400 border-red-500/30',
  bankrupt: 'bg-red-500/15 text-red-400 border-red-500/30',
};

export const RivalsPanel = ({ rivals }: { rivals: Competitor[] }) => {
  const { t, i18n } = useTranslation();
  if (rivals.length === 0) return null;

  const millions = formatCompactCurrency;
  const ranked = [...rivals].sort((a, b) =>
    Number(a.status === 'bankrupt') - Number(b.status === 'bankrupt') || b.marketShare - a.marketShare);

  return (
    <Card>
      <CardHeader className="pb-3">
        <CardTitle className="text-base flex items-center gap-2">
          <Users className="w-4 h-4" />
          {t('ui:competitors.title')}
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-3">
        {ranked.map(f => (
          <div key={f.id} className={`border rounded-md p-3 space-y-2 bg-muted/20 ${f.status === 'bankrupt' ? 'opacity-60' : ''}`}>
            <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
              <div className="min-w-0">
                <div className="font-semibold text-sm">{f.name}</div>
                <div className="text-xs text-muted-foreground">{t(`ui:competitors.characters.${f.id}`, { defaultValue: '' })}</div>
                {f.segment && (
                  <div className="text-xs text-muted-foreground">{t(`ui:competitors.segments.${f.segment}`)}</div>
                )}
              </div>
              {f.status !== 'bankrupt' && (
                <div className="grid grid-cols-2 gap-x-3 text-xs sm:block sm:whitespace-nowrap sm:text-right">
                  <div>{t('ui:competitors.market')}: <span className="font-mono">{formatPercent(f.marketShare)}</span></div>
                  <div>{t('ui:competitors.reputation')}: <span className="font-mono">{Math.round(f.reputation)}</span></div>
                  {f.cash !== undefined && (
                    <div>{t('ui:competitors.value')}: <span className="font-mono text-neon-cyan">{millions(rivalValue(f))}</span></div>
                  )}
                  {f.cash !== undefined && (
                    <div>{t('ui:competitors.cash')}: <span className={`font-mono ${f.cash < 0 ? 'text-red-400' : ''}`}>{millions(f.cash)}</span></div>
                  )}
                  {f.books && (
                    <div>{t('ui:competitors.profit')}: <span className={`font-mono ${f.books.profit < 0 ? 'text-red-400' : ''}`}>{millions(f.books.profit)}</span></div>
                  )}
                </div>
              )}
            </div>

            {f.status === 'bankrupt' && (f.moves ?? []).length === 0 && (
              <p className="text-xs italic text-muted-foreground">{t('ui:competitors.gone')}</p>
            )}
            {(f.moves ?? []).map(m => {
              const text = describeMove(m, t, i18n.language);
              return (
                <div key={m.kind} className="space-y-1">
                  <Badge variant="outline" className={`text-xs whitespace-normal ${MOVE_TONE[m.kind]}`}>{text.what}</Badge>
                  <p className="text-xs italic text-muted-foreground">{text.why}</p>
                </div>
              );
            })}

            {(f.capacity?.lines ?? 0) > 0 && f.status !== 'bankrupt' && (
              <p className="text-xs text-muted-foreground">{t('ui:competitors.lines', { lines: f.capacity!.lines })}</p>
            )}
            {f.status !== 'bankrupt' && MEGA_PROJECTS.filter(d => f.projects?.[d.id]).map(d => {
              const project = f.projects![d.id]!;
              const level = levelOf(project), name = t(`lategame:projects.${d.id}.name`);
              return (
                <p key={d.id} className="text-xs text-muted-foreground">
                  {project.status === 'building'
                    ? t('ui:competitors.projectBuilding', { name, level: level + 1 })
                    : t('ui:competitors.project', { name, level })}
                </p>
              );
            })}
            {f.models.map(m => (
              <div key={m.name} className="flex flex-wrap items-center justify-between gap-x-2 text-xs">
                <span className="min-w-0 break-words font-mono">{m.name}</span>
                <span className="flex flex-wrap items-center gap-x-2 gap-y-1 text-muted-foreground">
                  <span>{t('ui:competitors.units', { units: m.unitsSold.toLocaleString(i18n.language) })}</span>
                  {m.soldOut
                    ? <span className="text-yellow-300">{t('ui:competitors.soldOut')}</span>
                    : (m.stock ?? 0) > 0 && <span>{t('ui:competitors.stock', { units: m.stock!.toLocaleString(i18n.language) })}</span>}
                  <span className="font-mono">{formatCurrency(m.price)}</span>
                  <Badge variant="outline" className="text-[10px]">{t('ui:competitors.performance')} {m.performance}</Badge>
                  <span>Q{m.releaseQuarter}/{m.releaseYear}</span>
                </span>
              </div>
            ))}
          </div>
        ))}
      </CardContent>
    </Card>
  );
};
