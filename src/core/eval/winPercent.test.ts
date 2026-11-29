import { describe, expect, it } from 'vitest';
import { cpToWinPercent, winPercent } from './winPercent';
import { cp, formatScore, fromUci, mate } from './score';

describe('cpToWinPercent', () => {
  it('vaut 50 % à égalité', () => expect(cpToWinPercent(0)).toBe(50));

  it('suit la formule de Lichess', () => {
    // 50 + 50 * (2 / (1 + exp(-0.00368208 * 100)) - 1)
    expect(cpToWinPercent(100)).toBeCloseTo(59.1, 1);
    expect(cpToWinPercent(300)).toBeCloseTo(75.1, 1);
    expect(cpToWinPercent(-300)).toBeCloseTo(24.9, 1);
  });

  it('est symétrique', () => {
    for (const c of [17, 150, 420, 999]) expect(cpToWinPercent(c) + cpToWinPercent(-c)).toBeCloseTo(100, 10);
  });

  it('est croissante et bornée', () => {
    expect(cpToWinPercent(200)).toBeGreaterThan(cpToWinPercent(100));
    expect(cpToWinPercent(1e6)).toBeLessThan(100);
    expect(cpToWinPercent(-1e6)).toBeGreaterThan(0);
  });

  it('borne les évaluations à ±1000 cp', () => {
    expect(cpToWinPercent(5000)).toBe(cpToWinPercent(1000));
  });
});

describe('winPercent selon le point de vue', () => {
  it('inverse le score pour les Noirs', () => {
    expect(winPercent(cp(100), 'b')).toBeCloseTo(100 - winPercent(cp(100), 'w'), 10);
  });
  it('mat = 100 % pour le vainqueur, 0 % pour le perdant', () => {
    expect(winPercent(mate('w', 3), 'w')).toBe(100);
    expect(winPercent(mate('w', 3), 'b')).toBe(0);
    expect(winPercent(mate('b', 0), 'b')).toBe(100);
  });
});

describe('fromUci (score relatif au camp au trait → Blancs)', () => {
  it('cp côté Noirs est inversé', () => expect(fromUci('cp', 50, 'b')).toEqual(cp(-50)));
  it('mate positif : le camp au trait gagne', () => expect(fromUci('mate', 2, 'b')).toEqual(mate('b', 2)));
  it('mate négatif : le camp au trait perd', () => expect(fromUci('mate', -4, 'w')).toEqual(mate('b', 4)));
  it('mate 0 : le camp au trait est mat', () => expect(fromUci('mate', 0, 'w')).toEqual(mate('b', 0)));
});

describe('formatScore', () => {
  it('formate cp et mats', () => {
    expect(formatScore(cp(34))).toBe('+0.34');
    expect(formatScore(cp(-120))).toBe('-1.20');
    expect(formatScore(cp(0))).toBe('0.00');
    expect(formatScore(mate('w', 3))).toBe('#3');
    expect(formatScore(mate('b', 2))).toBe('#-2');
    expect(formatScore(mate('b', 0))).toBe('0-1');
  });
});
