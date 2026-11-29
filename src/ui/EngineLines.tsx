import { useMemo } from 'react';
import { formatSanLine, uciLineToSan } from '../core/chess/moves';
import { LIVE_MULTI_PV } from '../core/constants';
import type { PositionEval } from '../core/eval/position';
import { formatScore } from '../core/eval/score';

interface Props {
  fen: string;
  ev: PositionEval | null;
  searching: boolean;
  targetDepth: number;
  engineName?: string;
  onPlayLine: (uciMoves: string[]) => void;
}

/** Lignes MultiPV du moteur pour la position affichée. */
export function EngineLines({ fen, ev, searching, targetDepth, engineName, onPlayLine }: Props) {
  const lines = useMemo(
    () =>
      ev?.fen === fen
        ? ev.lines.map((l) => ({ ...l, text: formatSanLine(fen, uciLineToSan(fen, l.pv, 12)) }))
        : [],
    [ev, fen],
  );
  // Emplacements réservés : le panneau garde sa hauteur pendant que le moteur calcule.
  const placeholders = ev?.terminal ? 0 : Math.max(0, LIVE_MULTI_PV - lines.length);

  return (
    <div className="engine-lines">
      <div className="engine-header">
        <span className="engine-name">{engineName ?? 'Stockfish'}</span>
        <span className="engine-depth">
          {ev?.terminal
            ? ev.terminal === 'checkmate' ? 'Échec et mat' : 'Partie nulle'
            : ev ? `profondeur ${ev.depth}/${targetDepth}` : searching ? 'calcul…' : 'chargement du moteur…'}
          {searching && <span className="spinner" aria-label="calcul en cours" />}
        </span>
      </div>
      {lines.map((l) => (
        <button key={l.multipv} className="plain engine-line" onClick={() => onPlayLine(l.pv)} title="Jouer cette ligne comme variante">
          <span className={`score-chip ${scoreSide(l.score)}`}>{formatScore(l.score)}</span>
          <span className="pv">{l.text}</span>
        </button>
      ))}
      {Array.from({ length: placeholders }, (_, i) => (
        <div key={`p${i}`} className="engine-line placeholder" aria-hidden="true">
          <span className="score-chip" />
        </div>
      ))}
    </div>
  );
}

function scoreSide(s: PositionEval['score']): string {
  if (s.type === 'mate') return s.winner === 'w' ? 'white' : 'black';
  return s.value >= 0 ? 'white' : 'black';
}
