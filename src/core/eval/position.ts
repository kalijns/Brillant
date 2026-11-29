import { Chess } from 'chess.js';
import { MATE_STOP_DEPTH_MARGIN } from '../constants';
import { cp, mate, type Score } from './score';

export interface EngineLine {
  multipv: number;
  depth: number;
  /** Score du point de vue des Blancs. */
  score: Score;
  /** Coups UCI de la ligne principale. */
  pv: string[];
}

/** Évaluation stockée d'une position. */
export interface PositionEval {
  fen: string;
  depth: number;
  /** Score de la position (meilleure ligne), point de vue des Blancs. */
  score: Score;
  lines: EngineLine[];
  bestMove: string | null;
  /** Position terminale : évaluée sans moteur. */
  terminal?: 'checkmate' | 'draw';
}

/**
 * Une évaluation déjà connue suffit-elle pour une recherche (profondeur, MultiPV) ?
 * Il faut la profondeur demandée (ou un mat établi, cf. MATE_STOP_DEPTH_MARGIN) et autant de
 * lignes que demandé, dans la limite du nombre de coups légaux.
 */
export function isEvalSufficient(ev: PositionEval, depth: number, multiPv: number): boolean {
  if (ev.terminal) return true;
  if (ev.lines.length === 0) return false;
  const deepEnough =
    ev.depth >= depth ||
    (ev.score.type === 'mate' && ev.depth >= 2 * ev.score.moves + MATE_STOP_DEPTH_MARGIN);
  if (!deepEnough) return false;
  if (ev.lines.length >= multiPv) return true;
  return ev.lines.length >= new Chess(ev.fen).moves().length;
}

/** Évaluation directe d'une position terminale (mat, pat, matériel insuffisant, 50 coups). */
export function terminalEval(fen: string): PositionEval | null {
  const chess = new Chess(fen);
  if (chess.isCheckmate()) {
    const winner = chess.turn() === 'w' ? 'b' : 'w';
    return { fen, depth: 0, score: mate(winner, 0), lines: [], bestMove: null, terminal: 'checkmate' };
  }
  if (chess.isStalemate() || chess.isInsufficientMaterial() || chess.isDrawByFiftyMoves()) {
    return { fen, depth: 0, score: cp(0), lines: [], bestMove: null, terminal: 'draw' };
  }
  return null;
}
