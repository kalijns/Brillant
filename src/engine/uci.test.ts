import { describe, expect, it } from 'vitest';
import { parseBestMove, parseInfo } from './uci';
import { UciEngine, type WorkerLike } from './UciEngine';
import { cp, mate } from '../core/eval/score';

describe('parseInfo', () => {
  it('parse une ligne complète', () => {
    const r = parseInfo(
      'info depth 18 seldepth 24 multipv 2 score cp -35 nodes 123456 nps 800000 hashfull 50 tbhits 0 time 150 pv e7e5 g1f3 b8c6',
    );
    expect(r).toEqual({
      depth: 18, seldepth: 24, multipv: 2, score: { kind: 'cp', value: -35 },
      nodes: 123456, nps: 800000, pv: ['e7e5', 'g1f3', 'b8c6'],
    });
  });
  it('parse un mat', () => {
    expect(parseInfo('info depth 5 score mate -3 pv h7h6')?.score).toEqual({ kind: 'mate', value: -3 });
  });
  it('multipv vaut 1 par défaut', () => {
    expect(parseInfo('info depth 1 score cp 10 pv e2e4')?.multipv).toBe(1);
  });
  it('repère les bornes', () => {
    expect(parseInfo('info depth 9 score cp 40 lowerbound pv e2e4')?.bound).toBe('lower');
  });
  it('ignore les lignes sans PV ou sans score', () => {
    expect(parseInfo('info depth 0 score mate 0')).toBeNull();
    expect(parseInfo('info depth 10 currmove e2e4 currmovenumber 1')).toBeNull();
    expect(parseInfo('info string NNUE evaluation using nn-xxx.nnue')).toBeNull();
    expect(parseInfo('bestmove e2e4')).toBeNull();
  });
});

describe('parseBestMove', () => {
  it('parse le coup', () => expect(parseBestMove('bestmove e2e4 ponder e7e5')).toEqual({ bestMove: 'e2e4' }));
  it('(none) en position terminale', () => expect(parseBestMove('bestmove (none)')).toEqual({ bestMove: null }));
  it('ignore le reste', () => expect(parseBestMove('info depth 1')).toBeNull());
});

/** Faux moteur : répond à uci/isready, et à « go » par un script de lignes prédéfini. */
class FakeWorker implements WorkerLike {
  onmessage: ((e: { data: unknown }) => void) | null = null;
  sent: string[] = [];
  script: string[] = [];
  /** Si vrai, « go » ne répond pas tant qu'on n'envoie pas « stop ». */
  hang = false;
  postMessage(cmd: string) {
    this.sent.push(cmd);
    const reply = (s: string) => queueMicrotask(() => this.onmessage?.({ data: s }));
    if (cmd === 'uci') { reply('id name FakeFish'); reply('uciok'); }
    else if (cmd === 'isready') reply('readyok');
    else if (cmd.startsWith('go') && !this.hang) { this.script.forEach(reply); reply('bestmove ' + (this.script.at(-1)?.split(' pv ')[1]?.split(' ')[0] ?? '(none)')); }
    else if (cmd === 'stop') reply('bestmove e2e4');
  }
  terminate() {}
}

describe('UciEngine', () => {
  const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
  const BLACK_TO_MOVE = 'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1';

  it('fait le handshake puis lance la recherche avec MultiPV', async () => {
    const w = new FakeWorker();
    w.script = [
      'info depth 10 multipv 1 score cp 30 pv e2e4 e7e5',
      'info depth 10 multipv 2 score cp 25 pv d2d4 d7d5',
    ];
    const engine = new UciEngine(w);
    const r = await engine.analyze(START, { depth: 10, multiPv: 2 }).promise;
    expect(engine.name).toBe('FakeFish');
    expect(w.sent).toEqual(['uci', 'isready', 'setoption name MultiPV value 2', `position fen ${START}`, 'go depth 10']);
    expect(r?.bestMove).toBe('d2d4'); // le faux moteur renvoie la dernière PV
    expect(r?.lines.map((l) => l.score)).toEqual([cp(30), cp(25)]);
    expect(r?.depth).toBe(10);
  });

  it('règle la table de hachage pendant le handshake', async () => {
    const w = new FakeWorker();
    const e = new UciEngine(w, { hashMb: 64 });
    await e.whenReady();
    expect(w.sent).toEqual(['uci', 'setoption name Hash value 64', 'isready']);
  });

  it('convertit les scores au point de vue des Blancs', async () => {
    const w = new FakeWorker();
    w.script = ['info depth 12 multipv 1 score cp 40 pv e7e5', 'info depth 12 multipv 2 score mate -2 pv f7f6'];
    const r = await new UciEngine(w).analyze(BLACK_TO_MOVE, { depth: 12, multiPv: 2 }).promise;
    expect(r?.lines[0].score).toEqual(cp(-40));
    expect(r?.lines[1].score).toEqual(mate('w', 2));
  });

  it('ignore les scores bornés', async () => {
    const w = new FakeWorker();
    w.script = ['info depth 8 multipv 1 score cp 10 pv e2e4', 'info depth 9 multipv 1 score cp 90 lowerbound pv d2d4'];
    const r = await new UciEngine(w).analyze(START, { depth: 9, multiPv: 1 }).promise;
    expect(r?.lines[0]).toMatchObject({ depth: 8, score: cp(10) });
  });

  it('sérialise les recherches et ne renvoie pas MultiPV inchangé', async () => {
    const w = new FakeWorker();
    w.script = ['info depth 5 multipv 1 score cp 0 pv e2e4'];
    const e = new UciEngine(w);
    const [a, b] = [e.analyze(START, { depth: 5, multiPv: 3 }), e.analyze(START, { depth: 6, multiPv: 3 })];
    await Promise.all([a.promise, b.promise]);
    expect(w.sent.filter((c) => c.startsWith('setoption'))).toHaveLength(1);
    expect(w.sent.filter((c) => c.startsWith('go'))).toEqual(['go depth 5', 'go depth 6']);
  });

  it('annule une recherche en attente sans l’envoyer au moteur', async () => {
    const w = new FakeWorker();
    w.script = ['info depth 5 multipv 1 score cp 0 pv e2e4'];
    const e = new UciEngine(w);
    const a = e.analyze(START, { depth: 5, multiPv: 1 });
    const b = e.analyze(START, { depth: 7, multiPv: 1 });
    b.cancel();
    expect(await b.promise).toBeNull();
    expect(await a.promise).not.toBeNull();
    expect(w.sent).not.toContain('go depth 7');
  });

  it('annule une recherche en cours avec « stop » puis enchaîne', async () => {
    const w = new FakeWorker();
    w.hang = true;
    const e = new UciEngine(w);
    const a = e.analyze(START, { depth: 30, multiPv: 1 });
    await e.whenReady();
    await new Promise((r) => setTimeout(r, 0));
    w.hang = false;
    w.script = ['info depth 4 multipv 1 score cp 5 pv d2d4'];
    const b = e.analyze(START, { depth: 4, multiPv: 1 });
    a.cancel();
    expect(await a.promise).toBeNull();
    expect((await b.promise)?.bestMove).toBe('d2d4');
    expect(w.sent).toContain('stop');
  });

  it('arrête la recherche dès qu’un mat est établi, et garde le résultat', async () => {
    const w = new FakeWorker();
    w.hang = true; // le moteur ne s'arrête que sur « stop »
    const e = new UciEngine(w);
    const h = e.analyze(START, { depth: 18, multiPv: 1 });
    await e.whenReady();
    await new Promise((r) => setTimeout(r, 0));
    const emit = (s: string) => w.onmessage?.({ data: s });
    emit('info depth 5 multipv 1 score mate 2 pv d1h5'); // 5 < 2×2+6 : on continue
    expect(w.sent).not.toContain('stop');
    emit('info depth 10 multipv 1 score mate 2 pv d1h5'); // 10 ≥ 10 : stop
    expect(w.sent.filter((c) => c === 'stop')).toHaveLength(1);
    emit('info depth 11 multipv 1 score mate 2 pv d1h5'); // pas de second « stop »
    expect(w.sent.filter((c) => c === 'stop')).toHaveLength(1);
    const r = await h.promise;
    expect(r?.lines[0].score).toEqual(mate('w', 2));
  });

  it('émet des résultats intermédiaires', async () => {
    const w = new FakeWorker();
    w.script = ['info depth 1 multipv 1 score cp 5 pv e2e4', 'info depth 2 multipv 1 score cp 8 pv e2e4'];
    const updates: number[] = [];
    await new UciEngine(w, { updateIntervalMs: 0 }).analyze(START, { depth: 2, multiPv: 1, onUpdate: (r) => updates.push(r.depth) }).promise;
    expect(updates).toEqual([1, 2]);
  });
});
