import { formatScore, type Score } from '../core/eval/score';
import { winPercent } from '../core/eval/winPercent';

interface Props {
  score: Score | null;
  orientation: 'white' | 'black';
}

/** Barre verticale : la part blanche correspond au Win% des Blancs. */
export function EvalBar({ score, orientation }: Props) {
  const white = score ? winPercent(score, 'w') : 50;
  const label = score ? formatScore(score).replace(/^\+/, '') : '';
  const whiteAhead = white >= 50;
  // Le blanc est toujours du côté des Blancs (en bas si orientation blanche).
  const flipped = orientation === 'black';

  return (
    <div className={`eval-bar ${flipped ? 'flipped' : ''}`} title={score ? `Évaluation : ${formatScore(score)}` : 'Pas d’évaluation'}>
      <div className="eval-bar-white" style={{ height: `${white}%` }} />
      <span className={`eval-bar-label ${whiteAhead ? 'on-white' : 'on-black'}`}>{label}</span>
    </div>
  );
}
