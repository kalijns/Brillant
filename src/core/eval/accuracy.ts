import { ACCURACY_FORMULA } from '../constants';
import type { Color } from '../types';

/** Précision d'un coup (0–100) en fonction des points de Win% perdus. */
export function moveAccuracy(winLoss: number): number {
  const { a, b, c } = ACCURACY_FORMULA;
  const raw = a * Math.exp(-b * Math.max(0, winLoss)) + c;
  return Math.max(0, Math.min(100, raw));
}

function stdDev(xs: number[]): number {
  const mean = xs.reduce((s, x) => s + x, 0) / xs.length;
  return Math.sqrt(xs.reduce((s, x) => s + (x - mean) ** 2, 0) / xs.length);
}

/**
 * Précision de chaque joueur sur la partie, selon la méthode de Lichess :
 *  - chaque coup reçoit une précision via `moveAccuracy` ;
 *  - il est pondéré par la volatilité de la partie autour de lui (écart-type du Win% sur une
 *    fenêtre glissante, borné à [0.5, 12]) : une erreur dans une position tendue compte plus ;
 *  - la précision finale est la moyenne de la moyenne pondérée et de la moyenne harmonique
 *    (qui sanctionne fortement les très mauvais coups).
 *
 * @param whiteWinPercents Win% des Blancs pour chaque position, de la position initiale à la finale.
 * @param firstMover Camp qui joue le premier coup.
 * @returns Précision par camp, ou null si le camp n'a joué aucun coup.
 */
export function gameAccuracy(whiteWinPercents: number[], firstMover: Color): Record<Color, number | null> {
  const n = whiteWinPercents.length;
  const result: Record<Color, number | null> = { w: null, b: null };
  if (n < 2) return result;

  const windowSize = Math.max(2, Math.min(8, Math.floor(n / 10)));
  // Les premiers coups réutilisent la première fenêtre, pour avoir un poids par coup.
  const windows: number[][] = [];
  const first = whiteWinPercents.slice(0, windowSize);
  for (let i = 0; i < Math.min(windowSize, n) - 2; i++) windows.push(first);
  for (let i = 0; i + windowSize <= n; i++) windows.push(whiteWinPercents.slice(i, i + windowSize));
  const weights = windows.map((w) => Math.max(0.5, Math.min(12, stdDev(w))));

  const per: Record<Color, { acc: number; weight: number }[]> = { w: [], b: [] };
  for (let i = 0; i < n - 1; i++) {
    const color: Color = (i % 2 === 0) === (firstMover === 'w') ? 'w' : 'b';
    const before = color === 'w' ? whiteWinPercents[i] : 100 - whiteWinPercents[i];
    const after = color === 'w' ? whiteWinPercents[i + 1] : 100 - whiteWinPercents[i + 1];
    per[color].push({ acc: moveAccuracy(before - after), weight: weights[i] ?? weights[weights.length - 1] });
  }

  for (const color of ['w', 'b'] as const) {
    const xs = per[color];
    if (xs.length === 0) continue;
    const totalWeight = xs.reduce((s, x) => s + x.weight, 0);
    const weighted = xs.reduce((s, x) => s + x.acc * x.weight, 0) / totalWeight;
    // Plancher à 1 pour que la moyenne harmonique reste définie (un coup à 0 % l'annulerait).
    const harmonic = xs.length / xs.reduce((s, x) => s + 1 / Math.max(1, x.acc), 0);
    result[color] = (weighted + harmonic) / 2;
  }
  return result;
}
