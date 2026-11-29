import { Chess } from 'chess.js';
import { playOn } from '../chess/moves';
import { err, ok, START_FEN, type Game, type MoveRecord, type Result } from '../types';
import { validateFen } from './fen';

/**
 * Parsing PGN en deux temps :
 *  1. `splitPgn` tokenise le texte, découpe les parties et ne garde que la ligne principale
 *     (variantes, commentaires, NAG et annotations sont écartés) ;
 *  2. `buildGame` rejoue les coups avec chess.js pour valider la légalité et calculer les FEN.
 * La séparation permet de lister les parties d'un fichier sans toutes les rejouer.
 */

export interface RawGame {
  headers: Record<string, string>;
  /** Coups SAN de la ligne principale, avec leur position dans le texte pour les messages. */
  sans: { san: string; line: number }[];
  result?: string;
}

const RESULTS = new Set(['1-0', '0-1', '1/2-1/2', '½-½', '*']);
/** Symboles d'évaluation isolés qu'on rencontre dans les PGN commentés. */
const ANNOTATION_GLYPHS = new Set(['+-', '-+', '+/-', '-/+', '+=', '=+', '=', '±', '∓', '⩲', '⩱', '∞', '□', 'N', 'TN']);

type Token =
  | { kind: 'tag'; name: string; value: string; line: number }
  | { kind: 'open' | 'close'; line: number }
  | { kind: 'result'; value: string; line: number }
  | { kind: 'san'; value: string; line: number };

function tokenize(text: string): Result<Token[]> {
  const tokens: Token[] = [];
  let i = 0;
  let line = 1;
  const n = text.length;
  const atLineStart = () => i === 0 || text[i - 1] === '\n';

  while (i < n) {
    const c = text[i];
    if (c === '\n') { line++; i++; continue; }
    if (/\s/.test(c)) { i++; continue; }

    // Ligne d'échappement (%) : ignorée.
    if (c === '%' && atLineStart()) {
      while (i < n && text[i] !== '\n') i++;
      continue;
    }
    if (c === '[') {
      const m = /^\[\s*([A-Za-z0-9_]+)\s*"((?:[^"\\]|\\.)*)"\s*\]/.exec(text.slice(i, i + 2000));
      if (!m) return err(`En-tête PGN malformé ligne ${line}.`);
      tokens.push({ kind: 'tag', name: m[1], value: m[2].replace(/\\(.)/g, '$1'), line });
      i += m[0].length;
      continue;
    }
    if (c === '{') {
      const end = text.indexOf('}', i);
      if (end < 0) return err(`Commentaire « { » non fermé ligne ${line}.`);
      for (let k = i; k < end; k++) if (text[k] === '\n') line++;
      i = end + 1;
      continue;
    }
    if (c === ';') {
      while (i < n && text[i] !== '\n') i++;
      continue;
    }
    if (c === '(') { tokens.push({ kind: 'open', line }); i++; continue; }
    if (c === ')') { tokens.push({ kind: 'close', line }); i++; continue; }
    if (c === '$') {
      i++;
      while (i < n && /\d/.test(text[i])) i++;
      continue;
    }

    // Symbole : numéro de coup, coup SAN, résultat ou annotation.
    let j = i;
    while (j < n && !/[\s(){}\[\];$]/.test(text[j])) j++;
    let word = text.slice(i, j);
    i = j;

    if (RESULTS.has(word)) { tokens.push({ kind: 'result', value: word, line }); continue; }
    // « 12. », « 12... », et aussi « 12.e4 » collé.
    word = word.replace(/^\d+\.+/, '');
    // Annotations accolées (!, ?, !?, +/-, etc. après le coup)
    word = word.replace(/[!?]+$/, '');
    word = word.replace(/e\.p\.$/, '');
    if (word === '' || /^\.+$/.test(word) || ANNOTATION_GLYPHS.has(word)) continue;
    // Roques écrits avec des zéros.
    word = word.replace(/^0-0-0/, 'O-O-O').replace(/^0-0/, 'O-O');
    // Coup nul « -- » / « Z0 » (non jouable) : signalé plus loin par chess.js.
    tokens.push({ kind: 'san', value: word, line });
  }
  return ok(tokens);
}

/** Découpe un texte PGN (une ou plusieurs parties) en parties brutes, ligne principale seule. */
export function splitPgn(text: string): Result<RawGame[]> {
  const t = tokenize(text.replace(/^﻿/, '').replace(/\r\n?/g, '\n'));
  if (!t.ok) return t;

  const games: RawGame[] = [];
  let cur: RawGame | null = null;
  let depth = 0;
  let hasMoves = false;

  const finish = () => {
    if (cur && (hasMoves || Object.keys(cur.headers).length > 0)) games.push(cur);
    cur = null;
    depth = 0;
    hasMoves = false;
  };
  const current = (): RawGame => (cur ??= { headers: {}, sans: [] });

  for (const tok of t.value) {
    switch (tok.kind) {
      case 'tag':
        // Un en-tête après des coups ouvre une nouvelle partie (résultat final absent).
        if (hasMoves) finish();
        current().headers[tok.name] = tok.value;
        break;
      case 'open':
        depth++;
        break;
      case 'close':
        if (depth === 0) return err(`Parenthèse « ) » sans « ( » correspondante ligne ${tok.line}.`);
        depth--;
        break;
      case 'result':
        if (depth > 0) break;
        current().result = tok.value;
        finish();
        break;
      case 'san':
        if (depth > 0) break;
        current().sans.push({ san: tok.value, line: tok.line });
        hasMoves = true;
        break;
    }
  }
  if (depth > 0) return err('Variante « ( » non fermée en fin de texte.');
  finish();

  if (games.length === 0) return err('Aucune partie trouvée dans le PGN.');
  return ok(games);
}

/** Rejoue une partie brute et produit la partie complète, ou une erreur précise. */
export function buildGame(raw: RawGame): Result<Game> {
  let startFen = START_FEN;
  const fenHeader = raw.headers.FEN;
  if (fenHeader !== undefined) {
    const v = validateFen(fenHeader);
    if (!v.ok) return err(`En-tête [FEN] invalide : ${v.error}`);
    startFen = v.value;
  }

  const chess = new Chess(startFen);
  const moves: MoveRecord[] = [];
  for (const { san, line } of raw.sans) {
    const side = chess.turn() === 'w' ? 'Blancs' : 'Noirs';
    const num = chess.moveNumber();
    const rec = playOn(chess, san);
    if (!rec) {
      return err(
        `Coup illégal ou invalide « ${san} » au coup ${num}${side === 'Noirs' ? '...' : '.'} (${side}, ligne ${line}).`,
      );
    }
    moves.push(rec);
  }

  const headers = { ...raw.headers };
  if (raw.result && !headers.Result) headers.Result = raw.result;
  return ok({ headers, startFen, moves });
}

/** Parse un texte contenant exactement une partie (ou la première) — pratique pour les tests. */
export function parseSinglePgn(text: string): Result<Game> {
  const split = splitPgn(text);
  if (!split.ok) return split;
  return buildGame(split.value[0]);
}

/** Libellé court pour la liste de sélection des parties. */
export function gameLabel(raw: RawGame, index: number): string {
  const h = raw.headers;
  const white = h.White && h.White !== '?' ? h.White : 'Blancs';
  const black = h.Black && h.Black !== '?' ? h.Black : 'Noirs';
  const extra = [h.Event && h.Event !== '?' ? h.Event : '', h.Date && !h.Date.startsWith('?') ? h.Date : '']
    .filter(Boolean)
    .join(', ');
  return `${index + 1}. ${white} – ${black}${h.Result ? ` (${h.Result})` : ''}${extra ? ` · ${extra}` : ''}`;
}
