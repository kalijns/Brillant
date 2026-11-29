import type { ReactNode } from 'react';
import { formatSanLine, uciLineToSan } from '../core/chess/moves';
import { PV_DISPLAY_PLIES } from '../core/constants';
import { CLASSIFICATION_GLYPHS, CLASSIFICATION_LABELS, isImprecise, type MoveAnalysis } from '../core/eval/classify';
import { moveAccuracy } from '../core/eval/accuracy';
import type { MoveRecord } from '../core/types';

interface Props {
  move: MoveRecord;
  analysis: MoveAnalysis;
  onPlayBest: (uciLine: string[]) => void;
}

/** Commentaire du coup courant : classification, perte, et meilleur coup s'il était imprécis. */
export function MoveInsight({ move, analysis, onPlayBest }: Props) {
  const c = analysis.classification;
  const showBest = isImprecise(c) && analysis.bestMove;
  const bestSan = showBest ? uciLineToSan(move.fenBefore, [analysis.bestMove!])[0] : null;
  const pv = showBest ? formatSanLine(move.fenBefore, uciLineToSan(move.fenBefore, analysis.bestLine, PV_DISPLAY_PLIES)) : '';
  const prefix = `${move.moveNumber}${move.color === 'w' ? '.' : '...'}`;

  return (
    <div className={`move-insight cls-${c}`}>
      <div className="insight-title">
        <span className="glyph-badge">{CLASSIFICATION_GLYPHS[c]}</span>
        <strong>{prefix} {move.san}</strong>
        <span className="insight-label">{CLASSIFICATION_LABELS[c]}</span>
        <span className="muted insight-stats" title="Chances de gain du joueur avant et après son coup, puis précision du coup">
          {c !== 'forced' && <>gain {analysis.winBefore.toFixed(0)} % → {analysis.winAfter.toFixed(0)} % · </>}
          précision {moveAccuracy(analysis.loss).toFixed(0)} %
        </span>
      </div>
      {showBest && (
        <div className="insight-best">
          <span className="muted">Il fallait jouer</span> <strong className="best-san">{bestSan}</strong>
          <button
            className="plain insight-pv"
            onClick={() => onPlayBest(analysis.bestLine.slice(0, PV_DISPLAY_PLIES))}
            title="Explorer cette ligne en variante"
          >
            {pv}
          </button>
        </div>
      )}
    </div>
  );
}

/** Même emplacement quand il n'y a pas de coup à commenter : la mise en page ne bouge pas. */
export function MoveInsightPlaceholder({ children }: { children: ReactNode }) {
  return <div className="move-insight empty">{children}</div>;
}
