import { describe, expect, it } from 'vitest';
import { looksLikeFen, validateFen } from './fen';
import { START_FEN } from '../types';

const expectError = (fen: string, fragment: RegExp) => {
  const r = validateFen(fen);
  expect(r.ok).toBe(false);
  if (!r.ok) expect(r.error).toMatch(fragment);
};

describe('validateFen — cas valides', () => {
  it('accepte la position initiale', () => {
    expect(validateFen(START_FEN)).toEqual({ ok: true, value: START_FEN });
  });

  it('complète les compteurs manquants', () => {
    const r = validateFen('8/8/8/8/8/8/8/K6k w - -');
    expect(r).toEqual({ ok: true, value: '8/8/8/8/8/8/8/K6k w - - 0 1' });
  });

  it('normalise les espaces', () => {
    const r = validateFen(`  ${START_FEN.replace(/ /g, '   ')}  `);
    expect(r).toEqual({ ok: true, value: START_FEN });
  });

  it('accepte une case en passant cohérente', () => {
    expect(validateFen('rnbqkbnr/pppp1ppp/8/4p3/4P3/8/PPPP1PPP/RNBQKBNR w KQkq e6 0 2').ok).toBe(true);
  });
});

describe('validateFen — cas invalides', () => {
  it('chaîne vide', () => expectError('   ', /vide/));
  it('trop peu de champs', () => expectError('8/8/8/8/8/8/8/K6k w', /6 champs/));
  it('mauvais nombre de rangées', () => expectError('8/8/8/8/8/8/K6k w - - 0 1', /8 rangées/));
  it('rangée trop longue', () => expectError('9/8/8/8/8/8/8/K6k w - - 0 1', /Rangée 8.*9|caractère|case/));
  it('rangée incomplète', () => expectError('8/8/8/8/8/8/8/K5k w - - 0 1', /Rangée 1 : 7 case/));
  it('caractère inconnu', () => expectError('8/8/8/8/8/8/8/K6x w - - 0 1', /caractère invalide « x »/));
  it('pas de roi noir', () => expectError('8/8/8/8/8/8/8/K7 w - - 0 1', /roi noir/));
  it('deux rois blancs', () => expectError('8/8/8/8/8/8/8/KK5k w - - 0 1', /roi blanc \(2/));
  it('pion en première rangée', () => expectError('8/8/8/8/8/8/8/KP5k w - - 0 1', /pion/));
  it('trait invalide', () => expectError('8/8/8/8/8/8/8/K6k x - - 0 1', /trait/));
  it('roques invalides', () => expectError('8/8/8/8/8/8/8/K6k w KX - 0 1', /roque/));
  it('en passant incohérent', () => expectError('8/8/8/8/8/8/8/K6k w - e3 0 1', /incohérente/));
  it('compteur invalide', () => expectError('8/8/8/8/8/8/8/K6k w - - x 1', /demi-coups/));
  // Noirs au trait, mais le roi blanc est attaqué par la tour : impossible.
  it('camp sans le trait en échec', () => expectError('k7/8/8/8/8/8/8/K6r b - - 0 1', /échec/));
  it('le camp au trait peut, lui, être en échec', () => {
    expect(validateFen('k7/8/8/8/8/8/8/K6r w - - 0 1').ok).toBe(true);
  });
});

describe('looksLikeFen', () => {
  it('détecte une FEN', () => expect(looksLikeFen(START_FEN)).toBe(true));
  it('détecte une FEN malformée (pour un message FEN)', () => expect(looksLikeFen('8/8/9 w')).toBe(true));
  it('ne confond pas un PGN', () => expect(looksLikeFen('1. e4 e5 2. Nf3')).toBe(false));
  it('ne confond pas un PGN avec en-têtes', () => expect(looksLikeFen('[FEN "8/8/8/8/8/8/8/K6k w - - 0 1"]\n1. Ka2')).toBe(false));
});
