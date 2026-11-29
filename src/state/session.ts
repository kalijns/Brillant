import { playFromFen, type MoveInput } from '../core/chess/moves';
import type { Game, MoveRecord } from '../core/types';

/**
 * Session d'analyse : la partie (ligne principale, jamais modifiée) + au plus une variante
 * explorée à la main, qui part d'une position de la ligne principale.
 *
 * Indices de positions : sur la ligne principale, `index` va de 0 (position initiale) à
 * moves.length ; dans la variante, de 1 à variation.moves.length (0 = position de départ,
 * qui est représentée par la ligne principale).
 */
export interface Variation {
  /** Position de la ligne principale d'où part la variante. */
  basePly: number;
  moves: MoveRecord[];
}

export type Cursor = { line: 'main'; index: number } | { line: 'var'; index: number };

export interface Session {
  kind: 'pgn' | 'fen';
  game: Game;
  variation: Variation | null;
  cursor: Cursor;
}

export type SessionAction =
  | { type: 'load'; kind: Session['kind']; game: Game }
  | { type: 'goto'; cursor: Cursor }
  | { type: 'next' }
  | { type: 'prev' }
  | { type: 'first' }
  | { type: 'last' }
  | { type: 'play'; move: MoveInput }
  /** Joue une suite de coups (ligne du moteur) ; le curseur se place après le premier. */
  | { type: 'playLine'; moves: MoveInput[] }
  | { type: 'exitVariation' };

export function createSession(kind: Session['kind'], game: Game): Session {
  return { kind, game, variation: null, cursor: { line: 'main', index: 0 } };
}

export function currentFen(s: Session): string {
  const { cursor, game, variation } = s;
  if (cursor.line === 'var' && variation) return variation.moves[cursor.index - 1].fenAfter;
  return cursor.index === 0 ? game.startFen : game.moves[cursor.index - 1].fenAfter;
}

/** Coup qui a mené à la position courante (null en position de départ). */
export function currentMove(s: Session): MoveRecord | null {
  const { cursor, game, variation } = s;
  if (cursor.line === 'var' && variation) return variation.moves[cursor.index - 1];
  return cursor.index === 0 ? null : game.moves[cursor.index - 1];
}

export function sessionReducer(s: Session, a: SessionAction): Session {
  const { cursor, game, variation } = s;
  const n = game.moves.length;
  switch (a.type) {
    case 'load':
      return createSession(a.kind, a.game);

    case 'goto':
      return { ...s, cursor: a.cursor };

    case 'next':
      if (cursor.line === 'main') return cursor.index < n ? at(s, 'main', cursor.index + 1) : s;
      return variation && cursor.index < variation.moves.length ? at(s, 'var', cursor.index + 1) : s;

    case 'prev':
      if (cursor.line === 'main') return cursor.index > 0 ? at(s, 'main', cursor.index - 1) : s;
      if (cursor.index > 1) return at(s, 'var', cursor.index - 1);
      return at(s, 'main', variation?.basePly ?? 0);

    case 'first':
      return at(s, 'main', 0);

    case 'last':
      if (cursor.line === 'var' && variation) return at(s, 'var', variation.moves.length);
      return at(s, 'main', n);

    case 'playLine': {
      if (a.moves.length === 0) return s;
      const first = sessionReducer(s, { type: 'play', move: a.moves[0] });
      if (first === s) return s;
      const end = a.moves.slice(1).reduce((acc, m) => sessionReducer(acc, { type: 'play', move: m }), first);
      return { ...end, cursor: first.cursor };
    }

    case 'exitVariation':
      return { ...s, variation: null, cursor: { line: 'main', index: variation?.basePly ?? cursor.index } };

    case 'play': {
      const res = playFromFen(currentFen(s), a.move);
      if (!res.ok) return s;
      const rec = res.value;

      if (cursor.line === 'main') {
        // Le coup de la partie : on avance simplement sur la ligne principale.
        if (game.moves[cursor.index]?.uci === rec.uci) return at(s, 'main', cursor.index + 1);
        // Variante déjà explorée depuis cette position, et même premier coup : on la suit.
        if (variation && variation.basePly === cursor.index && variation.moves[0].uci === rec.uci) {
          return at(s, 'var', 1);
        }
        return { ...s, variation: { basePly: cursor.index, moves: [rec] }, cursor: { line: 'var', index: 1 } };
      }

      const vm = variation!.moves;
      if (vm[cursor.index]?.uci === rec.uci) return at(s, 'var', cursor.index + 1);
      return {
        ...s,
        variation: { basePly: variation!.basePly, moves: [...vm.slice(0, cursor.index), rec] },
        cursor: { line: 'var', index: cursor.index + 1 },
      };
    }
  }
}

function at(s: Session, line: Cursor['line'], index: number): Session {
  return { ...s, cursor: { line, index } };
}
