// VC-Pitch Service: Kommunikation mit der Edge Function. Die Runden selbst
// liegen im Spielstand (siehe Playthrough.ts) — drei Runden je PARTIE.

import { supabase } from '@/integrations/supabase/client';
import type { VcRound } from '@/types/financing';
import { newId } from '@/lib/game/Playthrough';

export const MAX_VC_ROUNDS = 3;

export interface PitchSetup {
  offeredEquityPct: number;
  proposedValuation: number;
  useOfFunds: string;
  vcPersona?: string;
}

export interface CompanySnapshot {
  companyName: string;
  cash: number;
  reputation: number;
  marketShare: number;
  brandAwareness: number;
  outstandingDebt: number;
  equityGivenAwayPct: number;
  year: number;
  quarter: number;
  activeModels: Array<{ name: string; price: number; cpu: string; releaseYear: number }>;
  quarterlyRevenue: number;
  quarterlyProfit: number;
}

export interface EvaluationResult {
  accepted: boolean;
  negotiated_valuation_multiplier: number;
  feedback: string;
  weaknesses: string[];
}

async function invoke<T>(action: 'questions' | 'evaluate', payload: object): Promise<T> {
  const { data, error } = await supabase.functions.invoke('vc-pitch', {
    body: { action, ...payload },
  });
  if (error) throw error;
  if (data?.error) throw new Error(data.error);
  return data as T;
}

export const VcPitchService = {
  /** Holt die Fragen des Investors und liefert die neu eröffnete Runde. */
  async startRound(params: {
    existing: VcRound[]; setup: PitchSetup; company: CompanySnapshot;
    language: 'de' | 'en';
  }): Promise<{ round: VcRound; questions: string[] }> {
    const roundNumber = params.existing.length + 1;
    if (roundNumber > MAX_VC_ROUNDS) throw new Error('Maximal 3 VC-Runden erlaubt');

    const { questions } = await invoke<{ questions: string[] }>('questions', {
      setup: params.setup,
      company: params.company,
      roundNumber,
      language: params.language,
    });

    const now = new Date().toISOString();
    return {
      questions,
      round: {
        id: newId('vc'),
        round_number: roundNumber,
        offered_equity_pct: params.setup.offeredEquityPct,
        proposed_valuation: params.setup.proposedValuation,
        use_of_funds: params.setup.useOfFunds,
        vc_persona: params.setup.vcPersona ?? '',
        accepted: null,
        negotiated_valuation_multiplier: null,
        cash_received: null,
        feedback: null,
        status: 'in_progress',
        game_year: params.company.year,
        game_quarter: params.company.quarter,
        created_at: now,
        updated_at: now,
      },
    };
  },

  /** Lässt die Antworten bewerten und liefert die abgeschlossene Runde. */
  async submitAnswers(params: {
    round: VcRound;
    qna: Array<{ question: string; answer: string }>;
    setup: PitchSetup; company: CompanySnapshot; language: 'de' | 'en';
  }): Promise<{ round: VcRound; evaluation: EvaluationResult }> {
    const evaluation = await invoke<EvaluationResult>('evaluate', {
      setup: params.setup,
      company: params.company,
      roundNumber: params.round.round_number,
      qna: params.qna,
      language: params.language,
    });

    const cashReceived = evaluation.accepted
      ? Math.round(params.setup.proposedValuation * evaluation.negotiated_valuation_multiplier * (params.setup.offeredEquityPct / 100))
      : 0;

    return {
      evaluation,
      round: {
        ...params.round,
        accepted: evaluation.accepted,
        negotiated_valuation_multiplier: evaluation.negotiated_valuation_multiplier,
        cash_received: cashReceived,
        feedback: evaluation.feedback,
        status: evaluation.accepted ? 'accepted' : 'rejected',
        updated_at: new Date().toISOString(),
      },
    };
  },
};
