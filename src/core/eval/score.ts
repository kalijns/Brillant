import type { Color } from '../types';

/**
 * Évaluation d'une position, toujours exprimée du point de vue des Blancs.
 * Un mat est décrit par son vainqueur et le nombre de coups restants (0 = mat sur l'échiquier).
 */
export type Score = { type: 'cp'; value: number } | { type: 'mate'; moves: number; winner: Color };

export const cp = (value: number): Score => ({ type: 'cp', value });
export const mate = (winner: Color, moves: number): Score => ({ type: 'mate', moves, winner });

/**
 * Convertit un score UCI (relatif au camp au trait) en score du point de vue des Blancs.
 * En UCI, « mate 3 » = le camp au trait mate en 3, « mate -2 » = il se fait mater en 2,
 * « mate 0 » = il est mat.
 */
export function fromUci(kind: 'cp' | 'mate', value: number, turn: Color): Score {
  const opp: Color = turn === 'w' ? 'b' : 'w';
  if (kind === 'cp') return cp(turn === 'w' ? value : -value);
  return value > 0 ? mate(turn, value) : mate(opp, Math.abs(value));
}

/** Texte court pour l'affichage : « +0.34 », « -1.20 », « #3 », « #-2 ». */
export function formatScore(s: Score): string {
  if (s.type === 'mate') {
    if (s.moves === 0) return s.winner === 'w' ? '1-0' : '0-1';
    return `#${s.winner === 'w' ? '' : '-'}${s.moves}`;
  }
  const v = s.value / 100;
  return `${v > 0 ? '+' : ''}${v.toFixed(2)}`;
}
