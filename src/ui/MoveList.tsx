import { useEffect, useRef } from 'react';
import type { MoveRecord } from '../core/types';
import type { Cursor, Variation } from '../state/session';

export interface MoveDecoration {
  className?: string;
  /** Symbole affiché après le coup (?!, ?, ??, ✓…). */
  glyph?: string;
  title?: string;
}

interface Props {
  moves: MoveRecord[];
  variation: Variation | null;
  cursor: Cursor;
  onSelect: (cursor: Cursor) => void;
  onExitVariation: () => void;
  /** Décoration par indice de coup de la ligne principale (classification). */
  decorate?: (moveIndex: number) => MoveDecoration | undefined;
}

export function MoveList({ moves, variation, cursor, onSelect, onExitVariation, decorate }: Props) {
  const activeRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    activeRef.current?.scrollIntoView({ block: 'nearest' });
  }, [cursor]);

  if (moves.length === 0 && !variation) {
    return <div className="move-list empty">Aucun coup. Jouez sur l'échiquier pour explorer.</div>;
  }

  // Ligne principale regroupée par numéro de coup.
  const rows: { num: number; white?: number; black?: number }[] = [];
  moves.forEach((m, i) => {
    const last = rows[rows.length - 1];
    if (m.color === 'w' || !last || last.num !== m.moveNumber || last.black !== undefined) {
      rows.push({ num: m.moveNumber, [m.color === 'w' ? 'white' : 'black']: i });
    } else {
      last.black = i;
    }
  });

  const isActiveMain = (i: number) => cursor.line === 'main' && cursor.index === i + 1;

  const cell = (i: number | undefined) => {
    if (i === undefined) return <span className="move empty">…</span>;
    const d = decorate?.(i);
    const active = isActiveMain(i);
    return (
      <button
        ref={active ? activeRef : undefined}
        className={`plain move ${d?.className ?? ''} ${active ? 'active' : ''}`}
        title={d?.title}
        aria-current={active ? 'true' : undefined}
        onClick={() => onSelect({ line: 'main', index: i + 1 })}
      >
        {moves[i].san}
        {d?.glyph && <span className="glyph">{d.glyph}</span>}
      </button>
    );
  };

  const variationBlock = variation && (
    <div className="variation">
      <span className="variation-tag">Variante</span>
      {variation.moves.map((m, k) => {
        const active = cursor.line === 'var' && cursor.index === k + 1;
        const prefix = m.color === 'w' ? `${m.moveNumber}. ` : k === 0 ? `${m.moveNumber}... ` : '';
        return (
          <button
            key={k}
            ref={active ? activeRef : undefined}
            className={`plain var-move ${active ? 'active' : ''}`}
            aria-current={active ? 'true' : undefined}
            onClick={() => onSelect({ line: 'var', index: k + 1 })}
          >
            {prefix}{m.san}
          </button>
        );
      })}
      <button className="link" onClick={onExitVariation} title="Supprimer la variante et revenir à la partie">
        Fermer la variante
      </button>
    </div>
  );

  // La variante s'affiche sous la rangée contenant le coup d'où elle part.
  const anchorMove = variation ? variation.basePly - 1 : -2;

  return (
    <div className="move-list">
      {variation && anchorMove === -1 && variationBlock}
      {rows.map((r) => (
        <div key={`${r.num}-${r.white ?? r.black}`}>
          <div className="move-row">
            <span className="num">{r.num}.</span>
            {cell(r.white)}
            {cell(r.black)}
          </div>
          {variation && (anchorMove === r.white || anchorMove === r.black) && variationBlock}
        </div>
      ))}
    </div>
  );
}
