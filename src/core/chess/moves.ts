import { Chess, type Move } from 'chess.js';
import { err, ok, type MoveRecord, type Result } from '../types';

export type MoveInput = string | { from: string; to: string; promotion?: string };

/** Joue `input` sur `chess` (muté) et renvoie l'enregistrement du coup, ou null si illégal. */
export function playOn(chess: Chess, input: MoveInput): MoveRecord | null {
  const legalMoveCount = chess.moves().length;
  const moveNumber = chess.moveNumber();
  let move: Move;
  try {
    move = chess.move(input);
  } catch {
    return null;
  }
  return {
    san: move.san,
    uci: move.lan,
    from: move.from,
    to: move.to,
    color: move.color,
    moveNumber,
    fenBefore: move.before,
    fenAfter: move.after,
    legalMoveCount,
  };
}

/** Joue un coup depuis une FEN (SAN, UCI ou objet from/to). */
export function playFromFen(fen: string, input: MoveInput): Result<MoveRecord> {
  const rec = playOn(new Chess(fen), input);
  return rec ? ok(rec) : err(`Coup illégal : ${typeof input === 'string' ? input : input.from + input.to}`);
}

/** Convertit une suite de coups UCI en SAN ; s'arrête au premier coup invalide. */
export function uciLineToSan(fen: string, uciMoves: readonly string[], max = Infinity): string[] {
  const chess = new Chess(fen);
  const out: string[] = [];
  for (const uci of uciMoves.slice(0, max)) {
    const rec = playOn(chess, uciToMoveInput(uci));
    if (!rec) break;
    out.push(rec.san);
  }
  return out;
}

export function uciToMoveInput(uci: string): { from: string; to: string; promotion?: string } {
  return { from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci.length > 4 ? uci[4] : undefined };
}

/** Formate une ligne SAN avec numéros de coups : « 12. Nf3 Nc6 13. e4 » ou « 12... Nc6 13. e4 ». */
export function formatSanLine(fen: string, sans: readonly string[]): string {
  const parts = fen.split(' ');
  let color = parts[1] === 'b' ? 'b' : 'w';
  let num = Number(parts[5]) || 1;
  const out: string[] = [];
  sans.forEach((san, i) => {
    if (color === 'w') out.push(`${num}. ${san}`);
    else out.push(i === 0 ? `${num}... ${san}` : san);
    if (color === 'b') num++;
    color = color === 'w' ? 'b' : 'w';
  });
  return out.join(' ');
}
