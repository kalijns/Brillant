import { describe, expect, it } from 'vitest';
import { gameAccuracy, moveAccuracy } from './accuracy';
import { buildReport } from './report';
import { cp, mate } from './score';
import type { PositionEval } from './position';
import { parseSinglePgn } from '../parsing/pgn';

describe('moveAccuracy', () => {
  it('≈ 100 % sans perte', () => expect(moveAccuracy(0)).toBeCloseTo(99.9999, 3));
  it('suit la formule de Lichess', () => {
    // 103.1668 * exp(-0.04354 * 10) - 3.1669
    expect(moveAccuracy(10)).toBeCloseTo(103.1668 * Math.exp(-0.4354) - 3.1669, 10);
    expect(moveAccuracy(10)).toBeCloseTo(63.6, 1);
    expect(moveAccuracy(30)).toBeCloseTo(24.8, 1);
  });
  it('est bornée entre 0 et 100', () => {
    expect(moveAccuracy(100)).toBe(0);
    expect(moveAccuracy(-5)).toBeLessThanOrEqual(100);
  });
  it('décroît avec la perte', () => expect(moveAccuracy(5)).toBeGreaterThan(moveAccuracy(6)));
});

describe('gameAccuracy', () => {
  it('partie parfaite : ~100 % pour les deux', () => {
    const acc = gameAccuracy(Array(30).fill(50), 'w');
    expect(acc.w).toBeCloseTo(100, 2);
    expect(acc.b).toBeCloseTo(100, 2);
  });

  it('attribue les coups au bon camp', () => {
    // Les Blancs perdent 30 points au 1er coup, les Noirs jouent parfaitement.
    const acc = gameAccuracy([50, 20, 20, 20, 20, 20], 'w');
    expect(acc.b!).toBeGreaterThan(99);
    expect(acc.w!).toBeLessThan(80);
  });

  it('gère une partie qui commence par un coup noir', () => {
    const acc = gameAccuracy([50, 80, 80], 'b'); // les Noirs perdent 30 points
    expect(acc.b!).toBeLessThan(50);
    expect(acc.w!).toBeGreaterThan(99);
  });

  it('une gaffe pèse plus que la moyenne arithmétique (moyenne harmonique)', () => {
    const wins = [50, 50, 50, 50, 50, 50, 50, 50, 50, 10, 10];
    const acc = gameAccuracy(wins, 'w');
    // 5 coups blancs : 4 parfaits, puis une perte de 40 points.
    const arithmetic = (4 * moveAccuracy(0) + moveAccuracy(40)) / 5;
    expect(acc.w!).toBeLessThan(arithmetic);
  });

  it('null pour un camp sans coup et pour une partie vide', () => {
    expect(gameAccuracy([50, 50], 'w')).toEqual({ w: expect.any(Number), b: null });
    expect(gameAccuracy([50], 'w')).toEqual({ w: null, b: null });
  });
});

describe('buildReport', () => {
  const g = parseSinglePgn('1. e4 e5 2. Qh5 Nc6 3. Bc4 Nf6 4. Qxf7# 1-0');
  if (!g.ok) throw new Error(g.error);
  const game = g.value;
  const fens = [game.startFen, ...game.moves.map((m) => m.fenAfter)];
  const at = (i: number, score: PositionEval['score'], best: string): PositionEval => ({
    fen: fens[i], depth: 18, score, bestMove: best, lines: [{ multipv: 1, depth: 18, score, pv: [best] }],
  });
  const evals: PositionEval[] = [
    at(0, cp(30), 'e2e4'), at(1, cp(25), 'e7e5'), at(2, cp(30), 'g1f3'), at(3, cp(-20), 'b8c6'),
    at(4, cp(-10), 'f1c4'), at(5, cp(-30), 'g7g6'), at(6, mate('w', 1), 'h5f7'),
    { fen: fens[7], depth: 0, score: mate('w', 0), bestMove: null, lines: [], terminal: 'checkmate' },
  ];

  it('classe chaque coup et compte par camp', () => {
    const r = buildReport(game, evals);
    expect(r.complete).toBe(true);
    expect(r.moves.map((m) => m?.classification)).toEqual(['best', 'best', 'good', 'best', 'best', 'blunder', 'best']);
    expect(r.counts.b.blunder).toBe(1);
    expect(r.counts.w.best).toBe(3);
    expect(r.accuracy.w!).toBeGreaterThan(r.accuracy.b!);
  });

  it('accepte une analyse partielle', () => {
    const r = buildReport(game, [evals[0], evals[1], evals[2]]);
    expect(r.complete).toBe(false);
    expect(r.evaluatedPrefix).toBe(3);
    expect(r.moves.filter(Boolean)).toHaveLength(2);
  });
});
