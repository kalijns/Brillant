import { describe, expect, it } from 'vitest';
import { isEvalSufficient, terminalEval, type PositionEval } from './position';
import { cp, mate } from './score';

const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
/** Blancs en échec double (dame et tour) : un seul coup légal, Rxe2. */
const ONE_MOVE = '4k3/8/8/8/8/8/4q3/4K2r w - - 0 1';

function ev(fen: string, depth: number, nLines: number, score = cp(10)): PositionEval {
  const lines = Array.from({ length: nLines }, (_, i) => ({ multipv: i + 1, depth, score, pv: ['e2e4'] }));
  return { fen, depth, score, lines, bestMove: 'e2e4' };
}

describe('isEvalSufficient', () => {
  it('exige la profondeur demandée', () => {
    expect(isEvalSufficient(ev(START, 18, 1), 18, 1)).toBe(true);
    expect(isEvalSufficient(ev(START, 12, 1), 18, 1)).toBe(false);
  });
  it('exige le nombre de lignes demandé', () => {
    expect(isEvalSufficient(ev(START, 18, 1), 18, 3)).toBe(false);
    expect(isEvalSufficient(ev(START, 18, 3), 18, 3)).toBe(true);
    expect(isEvalSufficient(ev(START, 18, 3), 18, 1)).toBe(true);
  });
  it('se contente de moins de lignes s’il y a moins de coups légaux', () => {
    expect(isEvalSufficient(ev(ONE_MOVE, 18, 1), 18, 3)).toBe(true);
  });
  it('accepte un mat établi avant la profondeur demandée', () => {
    expect(isEvalSufficient(ev(START, 8, 3, mate('w', 1)), 18, 3)).toBe(true);
    expect(isEvalSufficient(ev(START, 7, 3, mate('w', 1)), 18, 3)).toBe(false);
  });
  it('accepte une position terminale, refuse une évaluation vide', () => {
    expect(isEvalSufficient(terminalEval('7k/6Q1/6K1/8/8/8/8/8 b - - 0 1')!, 18, 3)).toBe(true);
    expect(isEvalSufficient(ev(START, 18, 0), 18, 1)).toBe(false);
  });
});
