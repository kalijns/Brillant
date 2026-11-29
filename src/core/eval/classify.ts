import { CLASSIFICATION_THRESHOLDS } from '../constants';
import type { MoveRecord } from '../types';
import type { PositionEval } from './position';
import { winPercent } from './winPercent';

export type Classification = 'best' | 'good' | 'inaccuracy' | 'mistake' | 'blunder' | 'forced';

export const CLASSIFICATIONS: readonly Classification[] = ['best', 'good', 'inaccuracy', 'mistake', 'blunder', 'forced'];

export const CLASSIFICATION_LABELS: Record<Classification, string> = {
  best: 'Meilleur coup',
  good: 'Bon coup',
  inaccuracy: 'Imprécision',
  mistake: 'Erreur',
  blunder: 'Gaffe',
  forced: 'Coup forcé',
};

/** Symboles affichés après le coup ; « ?! », « ? », « ?? » sont aussi les NAG exportés. */
export const CLASSIFICATION_GLYPHS: Record<Classification, string> = {
  best: '★',
  good: '✓',
  inaccuracy: '?!',
  mistake: '?',
  blunder: '??',
  forced: '□',
};

/** Coups pour lesquels on montre le meilleur coup du moteur et sa ligne. */
export const isImprecise = (c: Classification) => c === 'inaccuracy' || c === 'mistake' || c === 'blunder';

export interface MoveAnalysis {
  classification: Classification;
  /** Win% du joueur qui a joué, avant (avec le meilleur coup) et après son coup. */
  winBefore: number;
  winAfter: number;
  /** Points de Win% perdus (≥ 0). */
  loss: number;
  /** Meilleur coup du moteur dans la position avant le coup (UCI). */
  bestMove: string | null;
  /** Ligne principale du moteur depuis la position avant le coup (UCI). */
  bestLine: string[];
}

/** Catégorie correspondant à une perte de Win%, hors cas « meilleur » et « forcé ». */
export function classifyLoss(loss: number): Classification {
  const t = CLASSIFICATION_THRESHOLDS;
  if (loss >= t.blunder) return 'blunder';
  if (loss >= t.mistake) return 'mistake';
  if (loss >= t.inaccuracy) return 'inaccuracy';
  return 'good';
}

/**
 * Classe un coup à partir des évaluations des positions avant et après.
 * Tout est calculé du point de vue du joueur qui vient de jouer.
 */
export function classifyMove(move: MoveRecord, before: PositionEval, after: PositionEval): MoveAnalysis {
  const winBefore = winPercent(before.score, move.color);
  const winAfter = winPercent(after.score, move.color);
  const loss = Math.max(0, winBefore - winAfter);
  const bestMove = before.bestMove ?? before.lines[0]?.pv[0] ?? null;

  let classification: Classification;
  if (move.legalMoveCount === 1) classification = 'forced';
  else if (bestMove === move.uci) classification = 'best';
  else classification = classifyLoss(loss);

  return { classification, winBefore, winAfter, loss, bestMove, bestLine: before.lines[0]?.pv ?? [] };
}
