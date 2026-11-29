export type Color = 'w' | 'b';

/** Résultat d'une opération qui peut échouer avec un message lisible. */
export type Result<T> = { ok: true; value: T } | { ok: false; error: string };

export const ok = <T>(value: T): Result<T> => ({ ok: true, value });
export const err = <T = never>(error: string): Result<T> => ({ ok: false, error });

/** Un coup joué, avec les positions avant/après pour pouvoir naviguer sans rejouer. */
export interface MoveRecord {
  san: string;
  /** Notation UCI (e2e4, e7e8q) — format utilisé par le moteur. */
  uci: string;
  from: string;
  to: string;
  color: Color;
  /** Numéro du coup au sens PGN (1. e4 e5 → 1 pour les deux). */
  moveNumber: number;
  fenBefore: string;
  fenAfter: string;
  /** Nombre de coups légaux dans la position avant le coup (1 ⇒ coup forcé). */
  legalMoveCount: number;
}

export interface Game {
  headers: Record<string, string>;
  startFen: string;
  moves: MoveRecord[];
}

export const START_FEN = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
