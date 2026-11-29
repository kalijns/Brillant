import { describe, expect, it } from 'vitest';
import { buildGame, gameLabel, parseSinglePgn, splitPgn } from './pgn';
import { parseInput } from './input';
import { START_FEN } from '../types';

const SCHOLAR = `[Event "Test"]
[Site "?"]
[White "Alice"]
[Black "Bob"]
[Result "1-0"]

1. e4 e5 2. Bc4 Nc6 3. Qh5 Nf6?? 4. Qxf7# 1-0`;

describe('PGN — cas valides', () => {
  it('parse les en-têtes et les coups', () => {
    const r = parseSinglePgn(SCHOLAR);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.value.headers.White).toBe('Alice');
    expect(r.value.headers.Result).toBe('1-0');
    expect(r.value.startFen).toBe(START_FEN);
    expect(r.value.moves.map((m) => m.san)).toEqual(['e4', 'e5', 'Bc4', 'Nc6', 'Qh5', 'Nf6', 'Qxf7#']);
  });

  it('remplit les métadonnées de chaque coup', () => {
    const r = parseSinglePgn(SCHOLAR);
    if (!r.ok) throw new Error(r.error);
    const [e4, e5] = r.value.moves;
    expect(e4).toMatchObject({ uci: 'e2e4', color: 'w', moveNumber: 1, legalMoveCount: 20, fenBefore: START_FEN });
    expect(e5).toMatchObject({ uci: 'e7e5', color: 'b', moveNumber: 1, fenBefore: e4.fenAfter });
  });

  it('ignore les commentaires, NAG, variantes imbriquées et annotations', () => {
    const pgn = `1. e4 {meilleur selon Fischer} e5 $1 (1... c5 2. Nf3 (2. c3 d5) d6) 2. Nf3!? ; ligne
2... Nc6 (2... d6 {Philidor}) 3. Bb5 +/- a6 *`;
    const r = parseSinglePgn(pgn);
    if (!r.ok) throw new Error(r.error);
    expect(r.value.moves.map((m) => m.san)).toEqual(['e4', 'e5', 'Nf3', 'Nc6', 'Bb5', 'a6']);
  });

  it('accepte les numéros collés et les roques avec des zéros', () => {
    const r = parseSinglePgn('1.e4 e5 2.Nf3 Nc6 3.Bc4 Bc5 4.0-0 Nf6');
    if (!r.ok) throw new Error(r.error);
    expect(r.value.moves[6].san).toBe('O-O');
  });

  it('gère CRLF et BOM', () => {
    const r = parseSinglePgn('﻿[White "A"]\r\n\r\n1. d4 d5 *\r\n');
    expect(r.ok && r.value.moves.length).toBe(2);
  });

  it('démarre depuis l’en-tête FEN', () => {
    const r = parseSinglePgn(`[SetUp "1"]
[FEN "4k3/8/8/8/8/8/4P3/4K3 b - - 0 1"]

1... Kd7 2. e4 *`);
    if (!r.ok) throw new Error(r.error);
    expect(r.value.startFen).toBe('4k3/8/8/8/8/8/4P3/4K3 b - - 0 1');
    expect(r.value.moves[0]).toMatchObject({ color: 'b', san: 'Kd7' });
  });

  it('découpe plusieurs parties', () => {
    const multi = `${SCHOLAR}\n\n[White "Carl"]\n[Black "Dan"]\n\n1. d4 d5 1/2-1/2\n\n[White "Eve"]\n\n1. c4`;
    const r = splitPgn(multi);
    if (!r.ok) throw new Error(r.error);
    expect(r.value).toHaveLength(3);
    expect(r.value[1].headers.White).toBe('Carl');
    expect(r.value[1].result).toBe('1/2-1/2');
    expect(r.value[2].sans.map((s) => s.san)).toEqual(['c4']);
    expect(gameLabel(r.value[1], 1)).toBe('2. Carl – Dan');
  });

  it('accepte une partie vide (seulement des en-têtes)', () => {
    const r = parseSinglePgn('[White "A"]\n[Black "B"]\n\n*');
    expect(r.ok && r.value.moves.length).toBe(0);
  });
});

describe('PGN — cas invalides', () => {
  const expectError = (pgn: string, fragment: RegExp) => {
    const r = parseSinglePgn(pgn);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error).toMatch(fragment);
  };

  it('coup illégal avec numéro et camp', () => expectError('1. e4 e5 2. Ke3 *', /« Ke3 » au coup 2\. \(Blancs/));
  it('coup illégal des Noirs', () => expectError('1. e4 e4 *', /« e4 » au coup 1\.\.\. \(Noirs/));
  it('ligne du coup fautif', () => expectError('[White "A"]\n\n1. e4 e5\n2. Nf3 Nc6\n3. Bxf7 *', /ligne 5/));
  it('mot inconnu', () => expectError('1. e4 bonjour *', /bonjour/));
  it('commentaire non fermé', () => expectError('1. e4 { oups', /non fermé/));
  it('variante non fermée', () => expectError('1. e4 (1. d4 d5 *', /non fermée/));
  it('parenthèse fermante orpheline', () => expectError('1. e4 ) e5 *', /sans « \( »/));
  it('en-tête malformé', () => expectError('[White Alice]\n1. e4', /En-tête PGN malformé/));
  it('en-tête FEN invalide', () => expectError('[FEN "8/8/8 w - - 0 1"]\n1. e4', /En-tête \[FEN\] invalide/));
  it('texte vide', () => {
    const r = splitPgn('   ');
    expect(r.ok).toBe(false);
  });
  it('buildGame sur une partie brute invalide', () => {
    const r = buildGame({ headers: {}, sans: [{ san: 'Qh5', line: 1 }] });
    expect(r.ok).toBe(false);
  });
});

describe('parseInput — auto-détection', () => {
  it('reconnaît une FEN', () => {
    const r = parseInput(START_FEN);
    expect(r.ok && r.value.kind).toBe('fen');
  });
  it('reconnaît un PGN', () => {
    const r = parseInput(SCHOLAR);
    expect(r.ok && r.value.kind).toBe('pgn');
  });
  it('message FEN pour une FEN malformée', () => {
    const r = parseInput('rnbqkbnr/pppppppp/8/8 w KQkq - 0 1');
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error).toMatch(/^FEN invalide/);
  });
  it('entrée vide', () => expect(parseInput('').ok).toBe(false));
});
