import { isEvalSufficient, terminalEval, type PositionEval } from '../core/eval/position';
import type { SearchResult, UciEngine } from './UciEngine';

export { isEvalSufficient, terminalEval, type PositionEval };

export function toPositionEval(r: SearchResult): PositionEval | null {
  if (r.lines.length === 0) return terminalEval(r.fen);
  return { fen: r.fen, depth: r.depth, score: r.lines[0].score, lines: r.lines, bestMove: r.bestMove };
}

export interface GameAnalysisOptions {
  depth: number;
  multiPv: number;
  /** Évaluations déjà connues (cache) : réutilisées si assez profondes. */
  known?: (fen: string) => PositionEval | undefined;
  /** Appelé pour chaque position évaluée — pas forcément dans l'ordre. */
  onPosition: (index: number, ev: PositionEval) => void;
  signal?: AbortSignal;
}

/**
 * Analyse chaque position de la partie en répartissant le travail sur un ou plusieurs moteurs :
 * chaque moteur prend la prochaine position libre, dans l'ordre de la partie. Les résultats
 * arrivent donc à peu près dans l'ordre, mais pas strictement (`onPosition` reçoit l'indice).
 * Le calcul se fait dans les Workers ; ici on ne fait qu'enchaîner les requêtes.
 *
 * @returns true si toutes les positions ont été évaluées, false si annulé.
 */
export async function analyzeGame(engines: UciEngine[], fens: string[], opts: GameAnalysisOptions): Promise<boolean> {
  // Positions résolues sans moteur (terminales ou déjà en cache) : traitées tout de suite.
  const pending: number[] = [];
  fens.forEach((fen, i) => {
    const term = terminalEval(fen);
    const cached = opts.known?.(fen);
    if (term) opts.onPosition(i, term);
    else if (cached && isEvalSufficient(cached, opts.depth, opts.multiPv)) opts.onPosition(i, cached);
    else pending.push(i);
  });

  let next = 0;
  const worker = async (engine: UciEngine): Promise<boolean> => {
    while (next < pending.length) {
      if (opts.signal?.aborted) return false;
      const i = pending[next++];
      const handle = engine.analyze(fens[i], { depth: opts.depth, multiPv: opts.multiPv });
      const onAbort = () => handle.cancel();
      opts.signal?.addEventListener('abort', onAbort);
      const result = await handle.promise;
      opts.signal?.removeEventListener('abort', onAbort);
      if (!result) return false;
      const ev = toPositionEval(result);
      if (ev) opts.onPosition(i, ev);
    }
    return true;
  };

  const results = await Promise.all(engines.map(worker));
  return results.every(Boolean) && !opts.signal?.aborted;
}
