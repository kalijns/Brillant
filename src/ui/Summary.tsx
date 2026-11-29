import { CLASSIFICATIONS, CLASSIFICATION_GLYPHS, CLASSIFICATION_LABELS, type Classification } from '../core/eval/classify';
import type { GameReport } from '../core/eval/report';
import type { Color } from '../core/types';

interface Props {
  report: GameReport;
  white: string;
  black: string;
  /** Aller au prochain coup de cette catégorie joué par ce camp. */
  onJump: (color: Color, classification: Classification) => void;
}

const SHORT_LABELS: Record<Classification, string> = {
  best: 'Meilleur',
  good: 'Bon',
  inaccuracy: 'Imprécis',
  mistake: 'Erreur',
  blunder: 'Gaffe',
  forced: 'Forcé',
};

/** Bilan : une ligne par joueur, nombre de coups par catégorie (cliquable) et précision. */
export function Summary({ report, white, black, onJump }: Props) {
  const fmt = (x: number | null) => (x === null ? '–' : x.toFixed(1));
  const players: { color: Color; name: string }[] = [
    { color: 'w', name: white },
    { color: 'b', name: black },
  ];
  return (
    <table className="summary">
      <thead>
        <tr>
          <td />
          {CLASSIFICATIONS.map((c) => (
            <th key={c} scope="col" className={`cls-${c}`} title={CLASSIFICATION_LABELS[c]}>
              <span className="glyph-badge">{CLASSIFICATION_GLYPHS[c]}</span>
              <span className="short-label">{SHORT_LABELS[c]}</span>
            </th>
          ))}
          <th scope="col" className="accuracy-head">
            Précision{!report.complete && <span title="Analyse en cours : valeur provisoire"> …</span>}
          </th>
        </tr>
      </thead>
      <tbody>
        {players.map(({ color, name }) => (
          <tr key={color}>
            <th scope="row" title={name}>
              <span className={`side-dot ${color}`} role="img" aria-label={color === 'w' ? 'Blancs' : 'Noirs'} />
              <span className="player-name">{name}</span>
            </th>
            {CLASSIFICATIONS.map((c) => {
              const n = report.counts[color][c];
              return (
                <td key={c} className={`cls-${c}`}>
                  {n > 0 ? (
                    <button
                      className="plain count"
                      onClick={() => onJump(color, c)}
                      title={`${CLASSIFICATION_LABELS[c]} : ${n} — cliquer pour aller au suivant`}
                    >
                      {n}
                    </button>
                  ) : (
                    <span className="count zero">0</span>
                  )}
                </td>
              );
            })}
            <td className="accuracy">{fmt(report.accuracy[color])}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
