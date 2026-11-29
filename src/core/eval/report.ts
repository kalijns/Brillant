import type { Color, Game } from '../types';
import { gameAccuracy } from './accuracy';
import { CLASSIFICATIONS, classifyMove, type Classification, type MoveAnalysis } from './classify';
import type { PositionEval } from './position';
import { winPercent } from './winPercent';

export interface GameReport {
  /** Analyse de chaque coup de la ligne principale (undefined tant que non évalué). */
  moves: (MoveAnalysis | undefined)[];
  accuracy: Record<Color, number | null>;
  counts: Record<Color, Record<Classification, number>>;
  /** Nombre de positions consécutives évaluées depuis le début. */
  evaluatedPrefix: number;
  complete: boolean;
}

const emptyCounts = () => Object.fromEntries(CLASSIFICATIONS.map((c) => [c, 0])) as Record<Classification, number>;

/**
 * Bilan de la partie à partir des évaluations disponibles (éventuellement partielles :
 * le bilan se remplit au fil de l'analyse).
 */
export function buildReport(game: Game, evals: (PositionEval | undefined)[]): GameReport {
  const moves = game.moves.map((m, i) => {
    const before = evals[i];
    const after = evals[i + 1];
    return before && after ? classifyMove(m, before, after) : undefined;
  });

  const counts = { w: emptyCounts(), b: emptyCounts() };
  moves.forEach((a, i) => {
    if (a) counts[game.moves[i].color][a.classification]++;
  });

  let evaluatedPrefix = 0;
  while (evaluatedPrefix < evals.length && evals[evaluatedPrefix]) evaluatedPrefix++;
  const whiteWin = evals.slice(0, evaluatedPrefix).map((e) => winPercent(e!.score, 'w'));
  const firstMover: Color = game.startFen.split(' ')[1] === 'b' ? 'b' : 'w';

  return {
    moves,
    accuracy: gameAccuracy(whiteWin, firstMover),
    counts,
    evaluatedPrefix,
    complete: evaluatedPrefix === game.moves.length + 1,
  };
}
