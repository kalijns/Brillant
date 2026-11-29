import { useLayoutEffect, useMemo, useRef, useState } from 'react';
import { CP_CLAMP } from '../core/constants';
import { CLASSIFICATION_GLYPHS, CLASSIFICATION_LABELS, type MoveAnalysis } from '../core/eval/classify';
import { formatScore, type Score } from '../core/eval/score';
import { winPercent } from '../core/eval/winPercent';
import type { MoveRecord } from '../core/types';

export type GraphMode = 'win' | 'cp';

interface Props {
  moves: MoveRecord[];
  /** Score de chaque position (0 = départ), undefined si pas encore évaluée. */
  scores: (Score | undefined)[];
  analyses: (MoveAnalysis | undefined)[];
  /** Position de la ligne principale affichée (null si on est dans une variante). */
  current: number | null;
  onSelect: (positionIndex: number) => void;
}

const HEIGHT = 110;
const PAD = { top: 8, bottom: 8, left: 0, right: 0 };
const MARKED = new Set(['blunder', 'mistake']);

/** Valeur tracée, dans [0, 100] (100 = Blancs gagnent). */
function plotValue(s: Score, mode: GraphMode): number {
  if (mode === 'win') return winPercent(s, 'w');
  if (s.type === 'mate') return s.winner === 'w' ? 100 : 0;
  const c = Math.max(-CP_CLAMP, Math.min(CP_CLAMP, s.value));
  return 50 + (50 * c) / CP_CLAMP;
}

/**
 * Courbe d'évaluation de la partie (point de vue des Blancs) : aire blanche au-dessus de
 * l'axe des Noirs, comme sur Lichess. Clic = aller à la position ; gaffes et erreurs marquées.
 */
export function EvalGraph({ moves, scores, analyses, current, onSelect }: Props) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(600);
  const [hover, setHover] = useState<number | null>(null);
  const [mode, setMode] = useState<GraphMode>('win');

  // Mesure avant le premier affichage : la courbe ne force jamais la largeur de la page.
  useLayoutEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    setWidth(Math.max(200, el.clientWidth));
    const ro = new ResizeObserver(([e]) => setWidth(Math.max(200, e.contentRect.width)));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const n = moves.length;
  const innerH = HEIGHT - PAD.top - PAD.bottom;
  const x = (i: number) => PAD.left + (n === 0 ? 0 : (i / n) * (width - PAD.left - PAD.right));
  const y = (v: number) => PAD.top + (1 - v / 100) * innerH;

  // Points évalués consécutifs depuis le début : la courbe se dessine au fil de l'analyse.
  const points = useMemo(() => {
    const pts: { i: number; v: number }[] = [];
    for (let i = 0; i < scores.length; i++) {
      const s = scores[i];
      if (!s) break;
      pts.push({ i, v: plotValue(s, mode) });
    }
    return pts;
  }, [scores, mode]);

  const line = points.map((p, k) => `${k ? 'L' : 'M'}${x(p.i).toFixed(1)},${y(p.v).toFixed(1)}`).join('');
  const area = points.length > 1 ? `${line}L${x(points.at(-1)!.i)},${y(0)}L${x(0)},${y(0)}Z` : '';

  const indexAt = (clientX: number) => {
    const rect = wrapRef.current!.getBoundingClientRect();
    const i = Math.round(((clientX - rect.left - PAD.left) / (width - PAD.left - PAD.right)) * n);
    return Math.max(0, Math.min(n, i));
  };

  const markers = analyses.flatMap((a, k) => (a && MARKED.has(a.classification) && scores[k + 1] ? [{ k, a }] : []));

  const hoverScore = hover !== null ? scores[hover] : undefined;
  const hoverMove = hover !== null && hover > 0 ? moves[hover - 1] : null;
  const hoverAnalysis = hover !== null && hover > 0 ? analyses[hover - 1] : undefined;
  const tooltipLeft = hover !== null ? Math.min(Math.max(x(hover), 80), width - 80) : 0;

  return (
    <div className="eval-graph">
      <div className="graph-header">
        <span>Avantage au fil de la partie <span className="graph-legend">clair : Blancs · sombre : Noirs</span></span>
        <div className="segmented" role="group" aria-label="Échelle">
          <button className={mode === 'win' ? 'on' : ''} onClick={() => setMode('win')}>Win%</button>
          <button className={mode === 'cp' ? 'on' : ''} onClick={() => setMode('cp')}>±10 pions</button>
        </div>
      </div>
      <div
        ref={wrapRef}
        className="graph-area"
        onMouseMove={(e) => setHover(indexAt(e.clientX))}
        onMouseLeave={() => setHover(null)}
        onClick={(e) => onSelect(indexAt(e.clientX))}
      >
        <svg width={width} height={HEIGHT} role="img" aria-label="Courbe d'évaluation de la partie">
          <rect x={0} y={0} width={width} height={HEIGHT} className="graph-bg" />
          {area && <path d={area} className="graph-area-fill" />}
          <line x1={0} x2={width} y1={y(50)} y2={y(50)} className="graph-mid" />
          {line && <path d={line} className="graph-line" />}
          {current !== null && <line x1={x(current)} x2={x(current)} y1={0} y2={HEIGHT} className="graph-current" />}
          {hover !== null && <line x1={x(hover)} x2={x(hover)} y1={0} y2={HEIGHT} className="graph-crosshair" />}
          {markers.map(({ k, a }) => (
            <circle
              key={k}
              cx={x(k + 1)}
              cy={y(plotValue(scores[k + 1]!, mode))}
              r={5}
              className={`graph-marker cls-${a.classification}`}
            />
          ))}
          {hover !== null && hoverScore && (
            <circle cx={x(hover)} cy={y(plotValue(hoverScore, mode))} r={4} className="graph-hover-dot" />
          )}
        </svg>
        {hover !== null && (
          <div className="graph-tooltip" style={{ left: tooltipLeft }}>
            <div>
              {hoverMove ? `${hoverMove.moveNumber}${hoverMove.color === 'w' ? '.' : '...'} ${hoverMove.san}` : 'Position initiale'}
              {hoverAnalysis && (
                <span className={`tooltip-cls cls-${hoverAnalysis.classification}`}>
                  <span className="glyph-badge">{CLASSIFICATION_GLYPHS[hoverAnalysis.classification]}</span>
                  {CLASSIFICATION_LABELS[hoverAnalysis.classification]}
                </span>
              )}
            </div>
            <div className="muted">
              {hoverScore ? `${formatScore(hoverScore)} · Blancs ${winPercent(hoverScore, 'w').toFixed(0)} %` : 'non évaluée'}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
