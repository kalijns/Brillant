import { describe, expect, it } from 'vitest';
import { classifyLoss, classifyMove } from './classify';
import type { PositionEval } from './position';
import { cp, mate, type Score } from './score';
import { cpToWinPercent } from './winPercent';
import type { MoveRecord } from '../types';

const ev = (score: Score, bestMove = 'e2e4'): PositionEval => ({
  fen: 'x', depth: 18, score, bestMove, lines: [{ multipv: 1, depth: 18, score, pv: [bestMove, 'e7e5'] }],
});

const move = (over: Partial<MoveRecord> = {}): MoveRecord => ({
  san: 'd4', uci: 'd2d4', from: 'd2', to: 'd4', color: 'w', moveNumber: 1,
  fenBefore: 'x', fenAfter: 'y', legalMoveCount: 20, ...over,
});

/** Score en cp qui donne exactement ce Win% aux Blancs (inverse de la sigmoïde). */
const cpFor = (win: number) => Math.log((2 / (win / 50 - 1 + 1)) - 1) / -0.00368208;

describe('classifyLoss — seuils', () => {
  it.each([
    [0, 'good'], [4.99, 'good'], [5, 'inaccuracy'], [9.99, 'inaccuracy'],
    [10, 'mistake'], [14.99, 'mistake'], [15, 'blunder'], [80, 'blunder'],
  ] as const)('perte %d → %s', (loss, expected) => expect(classifyLoss(loss)).toBe(expected));
});

describe('classifyMove', () => {
  it('coup du moteur = meilleur coup, même avec une petite perte apparente', () => {
    const a = classifyMove(move({ uci: 'e2e4' }), ev(cp(50)), ev(cp(20)));
    expect(a.classification).toBe('best');
  });

  it('un seul coup légal = coup forcé', () => {
    const a = classifyMove(move({ legalMoveCount: 1 }), ev(cp(0)), ev(cp(-900)));
    expect(a.classification).toBe('forced');
  });

  it('calcule la perte de Win% du point de vue des Blancs', () => {
    const a = classifyMove(move(), ev(cp(cpFor(60))), ev(cp(cpFor(52))));
    expect(a.winBefore).toBeCloseTo(60, 6);
    expect(a.loss).toBeCloseTo(8, 6);
    expect(a.classification).toBe('inaccuracy');
  });

  it('raisonne du point de vue des Noirs quand les Noirs jouent', () => {
    // Avant : Blancs +0.00 (50 %). Après le coup noir : Blancs à 70 % → les Noirs ont perdu 20 points.
    const a = classifyMove(move({ color: 'b', uci: 'a7a6' }), ev(cp(0)), ev(cp(cpFor(70))));
    expect(a.winBefore).toBeCloseTo(50, 6);
    expect(a.winAfter).toBeCloseTo(30, 6);
    expect(a.classification).toBe('blunder');
  });

  it('un coup qui améliore l’évaluation n’a pas de perte négative', () => {
    const a = classifyMove(move(), ev(cp(0)), ev(cp(100)));
    expect(a.loss).toBe(0);
    expect(a.classification).toBe('good');
  });

  it('rater un mat est une gaffe si l’avantage s’effondre', () => {
    const a = classifyMove(move(), ev(mate('w', 2)), ev(cp(0)));
    expect(a.loss).toBe(50);
    expect(a.classification).toBe('blunder');
  });

  it('passer d’un mat à un gros avantage n’est qu’une petite perte (100 → ~97,5)', () => {
    const a = classifyMove(move(), ev(mate('w', 3)), ev(cp(1500)));
    expect(a.loss).toBeCloseTo(100 - cpToWinPercent(1000), 6);
    expect(a.classification).toBe('good');
  });

  it('expose le meilleur coup et sa ligne', () => {
    // +0.30 (52,8 %) → -1.20 (39,1 %) : 13,7 points perdus.
    const a = classifyMove(move(), ev(cp(30), 'g1f3'), ev(cp(-120)));
    expect(a.bestMove).toBe('g1f3');
    expect(a.bestLine).toEqual(['g1f3', 'e7e5']);
    expect(a.classification).toBe('mistake');
  });
});
