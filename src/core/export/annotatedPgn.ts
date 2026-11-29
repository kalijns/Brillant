import { formatSanLine, uciLineToSan } from '../chess/moves';
import { PV_DISPLAY_PLIES } from '../constants';
import { CLASSIFICATION_LABELS, isImprecise, type Classification } from '../eval/classify';
import type { PositionEval } from '../eval/position';
import type { GameReport } from '../eval/report';
import type { Score } from '../eval/score';
import { START_FEN, type Game } from '../types';

/** NAG standard pour les coups imprécis : $6 = ?!, $2 = ?, $4 = ??. */
const NAGS: Partial<Record<Classification, string>> = { inaccuracy: '$6', mistake: '$2', blunder: '$4' };

const ROSTER = ['Event', 'Site', 'Date', 'Round', 'White', 'Black', 'Result'];

/** Commande d'évaluation au format reconnu par Lichess/ChessBase : [%eval 0.34] ou [%eval #-3]. */
export function evalCommand(s: Score): string | null {
  if (s.type === 'mate') return s.moves === 0 ? null : `[%eval #${s.winner === 'w' ? '' : '-'}${s.moves}]`;
  return `[%eval ${(s.value / 100).toFixed(2)}]`;
}

export interface ExportOptions {
  annotator?: string;
}

/**
 * PGN de la ligne principale annoté : évaluation et classification de chaque coup en
 * commentaire, NAG sur les coups imprécis, et ligne du moteur en variante.
 */
export function exportAnnotatedPgn(
  game: Game,
  report: GameReport | null,
  evals: (PositionEval | undefined)[],
  opts: ExportOptions = {},
): string {
  const h: Record<string, string> = { ...game.headers };
  for (const tag of ROSTER) h[tag] ??= tag === 'Result' ? '*' : '?';
  if (game.startFen !== START_FEN) { h.SetUp = '1'; h.FEN = game.startFen; }
  if (opts.annotator) h.Annotator = opts.annotator;
  const tags = [...ROSTER, ...Object.keys(h).filter((k) => !ROSTER.includes(k))]
    .map((k) => `[${k} "${h[k].replace(/\\/g, '\\\\').replace(/"/g, '\\"')}"]`);

  const tokens: string[] = [];
  if (report && (report.accuracy.w !== null || report.accuracy.b !== null)) {
    const f = (x: number | null) => (x === null ? '–' : `${x.toFixed(1)} %`);
    tokens.push(`{ Précision : Blancs ${f(report.accuracy.w)}, Noirs ${f(report.accuracy.b)} }`);
  }

  let needNumber = true;
  game.moves.forEach((m, i) => {
    if (m.color === 'w') tokens.push(`${m.moveNumber}.`);
    else if (needNumber) tokens.push(`${m.moveNumber}...`);
    needNumber = false;

    const a = report?.moves[i];
    tokens.push(m.san + (a && NAGS[a.classification] ? ` ${NAGS[a.classification]}` : ''));

    const parts: string[] = [];
    const after = evals[i + 1];
    const cmd = after ? evalCommand(after.score) : null;
    if (cmd) parts.push(cmd);
    if (a) {
      let text = CLASSIFICATION_LABELS[a.classification];
      if (isImprecise(a.classification)) {
        text += ` (−${a.loss.toFixed(1)} Win%)`;
        const best = a.bestMove ? uciLineToSan(m.fenBefore, [a.bestMove])[0] : undefined;
        if (best) text += `. Meilleur : ${best}`;
      }
      parts.push(text + '.');
    }
    if (parts.length) {
      tokens.push(`{ ${parts.join(' ')} }`);
      needNumber = true;
    }

    if (a && isImprecise(a.classification) && a.bestLine.length) {
      const line = formatSanLine(m.fenBefore, uciLineToSan(m.fenBefore, a.bestLine, PV_DISPLAY_PLIES));
      if (line) {
        tokens.push(`( ${line} )`);
        needNumber = true;
      }
    }
  });
  tokens.push(h.Result);

  return `${tags.join('\n')}\n\n${wrap(tokens, 80)}\n`;
}

/** Retour à la ligne avant 80 caractères (recommandation du standard PGN). */
function wrap(tokens: string[], max: number): string {
  const lines: string[] = [];
  let cur = '';
  for (const word of tokens.join(' ').split(' ')) {
    if (cur && cur.length + 1 + word.length > max) { lines.push(cur); cur = word; }
    else cur = cur ? `${cur} ${word}` : word;
  }
  if (cur) lines.push(cur);
  return lines.join('\n');
}
