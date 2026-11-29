import { describe, expect, it } from 'vitest';
import { analyzeGame } from './analysis';
import type { SearchHandle, SearchResult, UciEngine } from './UciEngine';
import { cp } from '../core/eval/score';
import { parseSinglePgn } from '../core/parsing/pgn';
import { analysisEngineCount } from '../core/constants';

/** Faux moteur : répond après `delayMs`, et note les positions qu'il a traitées. */
function fakeEngine(delayMs = 1) {
  const seen: string[] = [];
  const engine = {
    analyze(fen: string): SearchHandle {
      seen.push(fen);
      let cancel!: () => void;
      const promise = new Promise<SearchResult | null>((resolve) => {
        const t = setTimeout(() => resolve({
          fen, depth: 10, bestMove: 'e2e4', lines: [{ multipv: 1, depth: 10, score: cp(0), pv: ['e2e4'] }],
        }), delayMs);
        cancel = () => { clearTimeout(t); resolve(null); };
      });
      return { promise, cancel };
    },
  } as unknown as UciEngine;
  return { engine, seen };
}

const g = parseSinglePgn('1. e4 e5 2. Nf3 Nc6 3. Bc4 Bc5 4. c3 Nf6 5. d4 exd4 *');
if (!g.ok) throw new Error(g.error);
const fens = [g.value.startFen, ...g.value.moves.map((m) => m.fenAfter)];

describe('analyzeGame — pool de moteurs', () => {
  it('évalue chaque position une seule fois, en répartissant le travail', async () => {
    const pool = [fakeEngine(), fakeEngine(), fakeEngine()];
    const got = new Map<number, string>();
    const ok = await analyzeGame(pool.map((p) => p.engine), fens, {
      depth: 10, multiPv: 1, onPosition: (i, ev) => got.set(i, ev.fen),
    });
    expect(ok).toBe(true);
    expect([...got.keys()].sort((a, b) => a - b)).toEqual(fens.map((_, i) => i));
    expect([...got].every(([i, fen]) => fen === fens[i])).toBe(true);
    const all = pool.flatMap((p) => p.seen);
    expect(new Set(all).size).toBe(all.length);
    expect(all).toHaveLength(fens.length);
    for (const p of pool) expect(p.seen.length).toBeGreaterThan(0);
  });

  it('ne sollicite pas le moteur pour les positions en cache ou terminales', async () => {
    const p = fakeEngine();
    const mated = parseSinglePgn('1. f3 e5 2. g4 Qh4# 0-1');
    if (!mated.ok) throw new Error(mated.error);
    const known = { fen: fens[0], depth: 20, score: cp(20), bestMove: 'e2e4', lines: [{ multipv: 1, depth: 20, score: cp(20), pv: ['e2e4'] }] };
    await analyzeGame([p.engine], [fens[0], fens[1], mated.value.moves[3].fenAfter], {
      depth: 10, multiPv: 1, known: (f) => (f === fens[0] ? known : undefined), onPosition: () => {},
    });
    expect(p.seen).toEqual([fens[1]]);
  });

  it('s’arrête à l’annulation', async () => {
    const pool = [fakeEngine(20), fakeEngine(20)];
    const ac = new AbortController();
    let count = 0;
    const run = analyzeGame(pool.map((p) => p.engine), fens, {
      depth: 10, multiPv: 1, signal: ac.signal, onPosition: () => count++,
    });
    setTimeout(() => ac.abort(), 30);
    expect(await run).toBe(false);
    expect(count).toBeLessThan(fens.length);
  });
});

describe('analysisEngineCount', () => {
  it('laisse deux cœurs libres, au moins 1, au plus 8', () => {
    expect(analysisEngineCount(20)).toBe(8);
    expect(analysisEngineCount(6)).toBe(4);
    expect(analysisEngineCount(2)).toBe(1);
    expect(analysisEngineCount(undefined)).toBe(1);
  });
});
