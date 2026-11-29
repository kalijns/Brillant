import { useEffect, useMemo, useState } from 'react';
import { Chess, type Square } from 'chess.js';
import { Chessboard, type Arrow } from 'react-chessboard';
import type { MoveInput } from '../core/chess/moves';

interface Props {
  fen: string;
  orientation: 'white' | 'black';
  lastMove?: { from: string; to: string } | null;
  arrows?: Arrow[];
  onMove: (move: MoveInput) => boolean;
}

const HIGHLIGHT = 'rgba(155, 199, 0, 0.41)';
const SELECTED = 'rgba(20, 85, 30, 0.5)';

/** Échiquier : glisser-déposer ou clic-clic pour jouer ; promotion automatique en dame. */
export function BoardView({ fen, orientation, lastMove, arrows = [], onMove }: Props) {
  const chess = useMemo(() => new Chess(fen), [fen]);
  const [selected, setSelected] = useState<string | null>(null);
  useEffect(() => setSelected(null), [fen]);

  const targets = useMemo(
    () => (selected ? chess.moves({ square: selected as Square, verbose: true }).map((m) => m.to) : []),
    [chess, selected],
  );

  const squareStyles = useMemo(() => {
    const styles: Record<string, React.CSSProperties> = {};
    if (lastMove) {
      styles[lastMove.from] = { background: HIGHLIGHT };
      styles[lastMove.to] = { background: HIGHLIGHT };
    }
    if (selected) styles[selected] = { background: SELECTED };
    for (const t of targets) {
      styles[t] = chess.get(t as Square)
        ? { background: 'radial-gradient(transparent 0%, transparent 79%, rgba(20,85,0,0.4) 80%)' }
        : { background: 'radial-gradient(rgba(20,85,30,0.5) 19%, transparent 20%)' };
    }
    return styles;
  }, [lastMove, selected, targets, chess]);

  const tryMove = (from: string, to: string) => {
    const piece = chess.get(from as Square);
    const promotes = piece?.type === 'p' && (to[1] === '8' || to[1] === '1');
    return onMove({ from, to, promotion: promotes ? 'q' : undefined });
  };

  const isOwnPiece = (square: string) => chess.get(square as Square)?.color === chess.turn();

  return (
    <div className="board">
      <Chessboard
        options={{
          id: 'analysis-board',
          position: fen,
          boardOrientation: orientation,
          squareStyles,
          arrows,
          allowDrawingArrows: true,
          clearArrowsOnPositionChange: true,
          animationDurationInMs: 150,
          canDragPiece: ({ square }) => square !== null && isOwnPiece(square),
          onPieceDrop: ({ sourceSquare, targetSquare }) => {
            setSelected(null);
            return targetSquare ? tryMove(sourceSquare, targetSquare) : false;
          },
          onSquareClick: ({ square }) => {
            if (selected && targets.includes(square as Square)) {
              tryMove(selected, square);
              setSelected(null);
            } else {
              setSelected(isOwnPiece(square) && square !== selected ? square : null);
            }
          },
        }}
      />
    </div>
  );
}
