import { CP_CLAMP, WIN_PERCENT_K } from '../constants';
import type { Color } from '../types';
import type { Score } from './score';

/** Win% (0–100) correspondant à un avantage en centipions, pour le camp qui a cet avantage. */
export function cpToWinPercent(centipawns: number): number {
  const c = Math.max(-CP_CLAMP, Math.min(CP_CLAMP, centipawns));
  return 50 + 50 * (2 / (1 + Math.exp(-WIN_PERCENT_K * c)) - 1);
}

/** Win% du point de vue de `pov`. Un mat vaut 100 % pour le vainqueur, 0 % pour le perdant. */
export function winPercent(score: Score, pov: Color): number {
  if (score.type === 'mate') return score.winner === pov ? 100 : 0;
  return cpToWinPercent(pov === 'w' ? score.value : -score.value);
}
