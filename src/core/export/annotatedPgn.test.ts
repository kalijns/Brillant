import { describe, expect, it } from 'vitest';
import { evalCommand, exportAnnotatedPgn } from './annotatedPgn';
import { buildReport } from '../eval/report';
import { cp, mate } from '../eval/score';
import type { PositionEval } from '../eval/position';
import { parseSinglePgn } from '../parsing/pgn';

const g = parseSinglePgn('[White "A"]\n[Black "B"]\n[Result "1-0"]\n\n1. e4 e5 2. Qh5 Nc6 3. Bc4 Nf6 4. Qxf7# 1-0');
if (!g.ok) throw new Error(g.error);
const game = g.value;
const fens = [game.startFen, ...game.moves.map((m) => m.fenAfter)];
const at = (i: number, score: PositionEval['score'], pv: string[]): PositionEval => ({
  fen: fens[i], depth: 18, score, bestMove: pv[0], lines: [{ multipv: 1, depth: 18, score, pv }],
});
const evals: PositionEval[] = [
  at(0, cp(30), ['e2e4']), at(1, cp(25), ['e7e5']), at(2, cp(30), ['g1f3']), at(3, cp(-20), ['b8c6']),
  at(4, cp(-10), ['f1c4']), at(5, cp(-30), ['g7g6', 'h5f3', 'g8f6']), at(6, mate('w', 1), ['h5f7']),
  { fen: fens[7], depth: 0, score: mate('w', 0), bestMove: null, lines: [], terminal: 'checkmate' },
];

describe('evalCommand', () => {
  it('formate cp et mats', () => {
    expect(evalCommand(cp(34))).toBe('[%eval 0.34]');
    expect(evalCommand(cp(-150))).toBe('[%eval -1.50]');
    expect(evalCommand(mate('b', 3))).toBe('[%eval #-3]');
    expect(evalCommand(mate('w', 0))).toBeNull();
  });
});

describe('exportAnnotatedPgn', () => {
  const pgn = exportAnnotatedPgn(game, buildReport(game, evals), evals, { annotator: 'Brillant' });
  // Le texte des coups est replié à 80 colonnes : on cherche dans sa version dépliée.
  const flat = pgn.replace(/\n(?!\[|\n)/g, ' ');

  it('conserve les en-têtes et complète le roster', () => {
    expect(pgn).toMatch(/^\[Event "\?"\]\n\[Site "\?"\]/);
    expect(pgn).toContain('[White "A"]');
    expect(pgn).toContain('[Annotator "Brillant"]');
  });

  it('annote la gaffe avec NAG, commentaire et variante', () => {
    expect(flat).toContain('Nf6 $4 { [%eval #1] Gaffe');
    expect(flat).toContain('Meilleur : g6');
    expect(flat).toContain('( 3... g6 4. Qf3 Nf6 )');
  });

  it('commente les évaluations et la précision', () => {
    expect(flat).toContain('e4 { [%eval 0.25] Meilleur coup. }');
    expect(flat).toMatch(/\{ Précision : Blancs \d+\.\d %, Noirs \d+\.\d % \}/);
  });

  it('renumérote les coups noirs après un commentaire et se termine par le résultat', () => {
    expect(pgn).toContain('1... e5');
    expect(pgn.trim().endsWith('1-0')).toBe(true);
    for (const line of pgn.split('\n')) expect(line.length).toBeLessThanOrEqual(80);
  });

  it('peut être relu par notre propre parseur', () => {
    const back = parseSinglePgn(pgn);
    expect(back.ok && back.value.moves.map((m) => m.san)).toEqual(game.moves.map((m) => m.san));
  });

  it('fonctionne sans analyse et avec une position de départ', () => {
    const f = parseSinglePgn('[FEN "4k3/8/8/8/8/8/4P3/4K3 w - - 0 1"]\n\n1. e4 *');
    if (!f.ok) throw new Error(f.error);
    const out = exportAnnotatedPgn(f.value, null, []);
    expect(out).toContain('[SetUp "1"]');
    expect(out).toContain('1. e4 *');
  });
});
