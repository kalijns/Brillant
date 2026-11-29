import { describe, expect, it } from 'vitest';
import { parseSinglePgn } from '../core/parsing/pgn';
import { createSession, currentFen, currentMove, sessionReducer, type Session, type SessionAction } from './session';

function session(pgn = '1. e4 e5 2. Nf3 Nc6 *'): Session {
  const g = parseSinglePgn(pgn);
  if (!g.ok) throw new Error(g.error);
  return createSession('pgn', g.value);
}
const run = (s: Session, ...actions: SessionAction[]) => actions.reduce(sessionReducer, s);

describe('session — navigation', () => {
  it('avance, recule et reste dans les bornes', () => {
    let s = session();
    s = run(s, { type: 'prev' });
    expect(s.cursor).toEqual({ line: 'main', index: 0 });
    s = run(s, { type: 'next' }, { type: 'next' });
    expect(currentMove(s)?.san).toBe('e5');
    s = run(s, { type: 'last' }, { type: 'next' });
    expect(s.cursor.index).toBe(4);
    s = run(s, { type: 'first' });
    expect(currentFen(s)).toBe(s.game.startFen);
  });
});

describe('session — variantes', () => {
  it('jouer le coup de la partie avance sur la ligne principale', () => {
    const s = run(session(), { type: 'play', move: 'e4' });
    expect(s.cursor).toEqual({ line: 'main', index: 1 });
    expect(s.variation).toBeNull();
  });

  it('un autre coup crée une variante sans toucher la partie', () => {
    const base = session();
    const s = run(base, { type: 'next' }, { type: 'play', move: 'c5' }, { type: 'play', move: 'Nf3' });
    expect(s.game).toBe(base.game);
    expect(s.variation?.basePly).toBe(1);
    expect(s.variation?.moves.map((m) => m.san)).toEqual(['c5', 'Nf3']);
    expect(s.cursor).toEqual({ line: 'var', index: 2 });
  });

  it('reculer depuis le premier coup de variante revient sur la ligne principale', () => {
    const s = run(session(), { type: 'next' }, { type: 'play', move: 'c5' }, { type: 'prev' });
    expect(s.cursor).toEqual({ line: 'main', index: 1 });
    expect(s.variation).not.toBeNull();
  });

  it('rejouer au milieu de la variante la tronque', () => {
    const s = run(
      session(),
      { type: 'play', move: 'd4' },
      { type: 'play', move: 'd5' },
      { type: 'play', move: 'c4' },
      { type: 'prev' },
      { type: 'play', move: 'Bf4' },
    );
    expect(s.variation?.moves.map((m) => m.san)).toEqual(['d4', 'd5', 'Bf4']);
  });

  it('playLine joue une ligne moteur en variante, curseur après le premier coup', () => {
    const s = run(session(), { type: 'next' }, { type: 'playLine', moves: ['c7c5', 'g1f3', 'd7d6'] });
    expect(s.variation?.moves.map((m) => m.san)).toEqual(['c5', 'Nf3', 'd6']);
    expect(s.cursor).toEqual({ line: 'var', index: 1 });
  });

  it('playLine qui suit la partie ne crée pas de variante', () => {
    const s = run(session(), { type: 'playLine', moves: ['e2e4', 'e7e5'] });
    expect(s.variation).toBeNull();
    expect(s.cursor).toEqual({ line: 'main', index: 1 });
  });

  it('un coup illégal ne change rien', () => {
    const s0 = session();
    expect(run(s0, { type: 'play', move: 'Ke2' })).toBe(s0);
  });

  it('quitter la variante revient à sa position de départ', () => {
    const s = run(session(), { type: 'next' }, { type: 'next' }, { type: 'play', move: 'Bc4' }, { type: 'exitVariation' });
    expect(s.variation).toBeNull();
    expect(s.cursor).toEqual({ line: 'main', index: 2 });
  });
});
