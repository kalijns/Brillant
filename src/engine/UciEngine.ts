import { MATE_STOP_DEPTH_MARGIN } from '../core/constants';
import type { EngineLine } from '../core/eval/position';
import { fromUci } from '../core/eval/score';
import type { Color } from '../core/types';
import { parseBestMove, parseInfo } from './uci';

export type { EngineLine };

/** Ce dont le wrapper a besoin d'un Web Worker — permet de le tester avec un faux moteur. */
export interface WorkerLike {
  postMessage(message: string): void;
  onmessage: ((event: { data: unknown }) => void) | null;
  terminate(): void;
}

export interface SearchResult {
  fen: string;
  depth: number;
  /** Lignes triées par rang MultiPV (la première est la meilleure). */
  lines: EngineLine[];
  bestMove: string | null;
}

export interface SearchOptions {
  depth: number;
  multiPv: number;
  /** Résultats intermédiaires, au plus toutes les `updateIntervalMs`. */
  onUpdate?: (partial: SearchResult) => void;
}

export interface SearchHandle {
  /** Résultat final, ou null si la recherche a été annulée. */
  promise: Promise<SearchResult | null>;
  cancel(): void;
}

export interface EngineOptions {
  /** Taille de la table de hachage en Mo (défaut du moteur : 16). */
  hashMb?: number;
  /** Intervalle minimal entre deux résultats intermédiaires. */
  updateIntervalMs?: number;
}

interface Job {
  fen: string;
  turn: Color;
  opts: SearchOptions;
  lines: Map<number, EngineLine>;
  cancelled: boolean;
  started: boolean;
  /** « stop » déjà envoyé (annulation ou mat établi). */
  stopping: boolean;
  lastEmit: number;
  resolve: (r: SearchResult | null) => void;
}

/**
 * Wrapper UCI typé. Les recherches sont sérialisées : une seule à la fois dans le moteur,
 * les suivantes attendent dans une file. Annuler une recherche en cours envoie « stop » et
 * attend le « bestmove » correspondant avant de lancer la suivante, pour ne jamais mélanger
 * les sorties de deux recherches.
 */
export class UciEngine {
  private queue: Job[] = [];
  private current: Job | null = null;
  private waiters: { prefix: string; resolve: (line: string) => void }[] = [];
  private ready: Promise<void>;
  private multiPv = 1;
  private dead = false;
  name = 'Stockfish';

  private updateIntervalMs: number;

  constructor(
    private worker: WorkerLike,
    private options: EngineOptions = {},
  ) {
    this.updateIntervalMs = options.updateIntervalMs ?? 100;
    worker.onmessage = (e) => {
      for (const line of String(e.data).split('\n')) if (line) this.onLine(line);
    };
    this.ready = this.handshake();
  }

  private async handshake() {
    this.send('uci');
    await this.waitFor('uciok');
    if (this.options.hashMb) this.send(`setoption name Hash value ${this.options.hashMb}`);
    this.send('isready');
    await this.waitFor('readyok');
  }

  private send(cmd: string) {
    if (!this.dead) this.worker.postMessage(cmd);
  }

  private waitFor(prefix: string): Promise<string> {
    return new Promise((resolve) => this.waiters.push({ prefix, resolve }));
  }

  /** Attend que le moteur soit initialisé. */
  whenReady(): Promise<void> {
    return this.ready;
  }

  analyze(fen: string, opts: SearchOptions): SearchHandle {
    let resolve!: Job['resolve'];
    const promise = new Promise<SearchResult | null>((r) => (resolve = r));
    const job: Job = {
      fen,
      turn: fen.split(' ')[1] === 'b' ? 'b' : 'w',
      opts,
      lines: new Map(),
      cancelled: false,
      started: false,
      stopping: false,
      lastEmit: 0,
      resolve,
    };
    this.queue.push(job);
    void this.pump();
    return { promise, cancel: () => this.cancel(job) };
  }

  /** Annule toutes les recherches (en cours et en attente). */
  stopAll() {
    for (const j of this.queue) j.resolve(null);
    this.queue = [];
    if (this.current) this.cancel(this.current);
  }

  terminate() {
    this.stopAll();
    this.dead = true;
    this.worker.terminate();
  }

  private cancel(job: Job) {
    if (job.cancelled) return;
    job.cancelled = true;
    const idx = this.queue.indexOf(job);
    if (idx >= 0) {
      this.queue.splice(idx, 1);
      job.resolve(null);
    } else if (job === this.current && job.started && !job.stopping) {
      job.stopping = true;
      this.send('stop');
    }
    // Si le job est courant mais pas encore démarré, pump() le verra annulé.
  }

  private async pump(): Promise<void> {
    if (this.current || this.queue.length === 0) return;
    const job = this.queue.shift()!;
    this.current = job;
    await this.ready;
    if (job.cancelled) {
      job.resolve(null);
      this.current = null;
      return this.pump();
    }
    if (job.opts.multiPv !== this.multiPv) {
      this.multiPv = job.opts.multiPv;
      this.send(`setoption name MultiPV value ${this.multiPv}`);
    }
    job.started = true;
    this.send(`position fen ${job.fen}`);
    this.send(`go depth ${job.opts.depth}`);
  }

  private onLine(line: string) {
    const w = this.waiters.findIndex((x) => line.startsWith(x.prefix));
    if (w >= 0) {
      this.waiters.splice(w, 1)[0].resolve(line);
      return;
    }
    if (line.startsWith('id name ')) this.name = line.slice(8);

    const job = this.current;
    if (!job || !job.started) return;

    const info = parseInfo(line);
    if (info) {
      if (info.bound) return;
      job.lines.set(info.multipv, {
        multipv: info.multipv,
        depth: info.depth,
        score: fromUci(info.score.kind, info.score.value, job.turn),
        pv: info.pv,
      });
      // Mat établi : inutile d'aller plus loin (voir MATE_STOP_DEPTH_MARGIN).
      if (
        info.multipv === 1 && info.score.kind === 'mate' && !job.stopping &&
        info.depth >= 2 * Math.abs(info.score.value) + MATE_STOP_DEPTH_MARGIN
      ) {
        job.stopping = true;
        this.send('stop');
      }
      const now = Date.now();
      if (job.opts.onUpdate && !job.cancelled && now - job.lastEmit >= this.updateIntervalMs) {
        job.lastEmit = now;
        job.opts.onUpdate(this.snapshot(job, null));
      }
      return;
    }

    const best = parseBestMove(line);
    if (best) {
      this.current = null;
      job.resolve(job.cancelled ? null : this.snapshot(job, best.bestMove));
      void this.pump();
    }
  }

  private snapshot(job: Job, bestMove: string | null): SearchResult {
    const lines = [...job.lines.values()].sort((a, b) => a.multipv - b.multipv);
    return {
      fen: job.fen,
      depth: lines[0]?.depth ?? 0,
      lines,
      bestMove: bestMove ?? lines[0]?.pv[0] ?? null,
    };
  }
}

/** Crée un moteur Stockfish (build WASM « lite single-thread ») dans un Web Worker. */
export function createStockfish(options?: EngineOptions): UciEngine {
  const worker = new Worker(`${import.meta.env.BASE_URL}stockfish/stockfish.js`);
  return new UciEngine(worker as unknown as WorkerLike, options);
}
