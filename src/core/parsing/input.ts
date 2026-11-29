import { err, ok, type Result } from '../types';
import { looksLikeFen, validateFen } from './fen';
import { splitPgn, type RawGame } from './pgn';

export type ParsedInput = { kind: 'fen'; fen: string } | { kind: 'pgn'; games: RawGame[] };

/** Détecte automatiquement FEN ou PGN et valide l'entrée. */
export function parseInput(text: string): Result<ParsedInput> {
  if (text.trim() === '') return err('Collez un PGN ou une FEN, ou importez un fichier.');
  if (looksLikeFen(text)) {
    const fen = validateFen(text);
    return fen.ok ? ok({ kind: 'fen', fen: fen.value }) : err(`FEN invalide : ${fen.error}`);
  }
  const games = splitPgn(text);
  return games.ok ? ok({ kind: 'pgn', games: games.value }) : err(`PGN invalide : ${games.error}`);
}
