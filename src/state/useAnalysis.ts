import { useCallback, useEffect, useRef, useState } from 'react';
import { analysisEngineCount, ENGINE_HASH_MB, GAME_MULTI_PV, LIVE_MULTI_PV } from '../core/constants';
import { analyzeGame, isEvalSufficient, terminalEval, toPositionEval, type PositionEval } from '../engine/analysis';
import { createStockfish, type UciEngine } from '../engine/UciEngine';

export type EvalCache = Record<string, PositionEval>;

/** Un moteur Stockfish par appel (Worker dédié), créé au montage et détruit au démontage. */
export function useEngine(): UciEngine | null {
  const [engine, setEngine] = useState<UciEngine | null>(null);
  useEffect(() => {
    const e = createStockfish({ hashMb: ENGINE_HASH_MB });
    setEngine(e);
    return () => e.terminate();
  }, []);
  return engine;
}

/**
 * Cache des évaluations indexé par FEN, partagé par l'analyse de partie et l'analyse en direct.
 * Une évaluation n'est remplacée que par une évaluation au moins aussi profonde.
 */
export function useEvalCache() {
  const [cache, setCache] = useState<EvalCache>({});
  const ref = useRef(cache);
  ref.current = cache;
  const put = useCallback((ev: PositionEval) => {
    setCache((c) => {
      const prev = c[ev.fen];
      if (prev && prev.depth > ev.depth) return c;
      const next = { ...c, [ev.fen]: ev };
      ref.current = next;
      return next;
    });
  }, []);
  return { cache, cacheRef: ref, put };
}

/**
 * Analyse en direct (MultiPV 3) de la position affichée, résultats intermédiaires en continu.
 * Les positions de la partie, déjà évaluées en MultiPV 1, sont réanalysées pour avoir les lignes
 * secondaires. Ces résultats sont gardés à part : ils ne remplacent dans le cache partagé
 * qu'une évaluation moins profonde, pour que le bilan ne change pas quand on navigue.
 */
export function useLiveAnalysis(
  engine: UciEngine | null,
  fen: string,
  depth: number,
  cacheRef: React.RefObject<EvalCache>,
  put: (ev: PositionEval) => void,
  enabled: boolean,
): { live: PositionEval | null; searching: boolean } {
  const [live, setLive] = useState<PositionEval | null>(null);
  const [searching, setSearching] = useState(false);
  const multiLineRef = useRef(new Map<string, PositionEval>());

  useEffect(() => {
    if (!fen) { setLive(null); setSearching(false); return; }
    const term = terminalEval(fen);
    if (term) { setLive(term); setSearching(false); return; }
    const cached = cacheRef.current?.[fen];
    const multi = multiLineRef.current.get(fen);
    const best = [multi, cached].find((ev) => ev && isEvalSufficient(ev, depth, LIVE_MULTI_PV));
    setLive(best ?? multi ?? cached ?? null);
    if (!engine || !enabled || best) { setSearching(false); return; }

    setSearching(true);
    const h = engine.analyze(fen, {
      depth,
      multiPv: LIVE_MULTI_PV,
      onUpdate: (r) => {
        const ev = toPositionEval(r);
        if (ev) setLive(ev);
      },
    });
    let active = true;
    void h.promise.then((r) => {
      if (!active || !r) return;
      const ev = toPositionEval(r);
      if (ev) {
        setLive(ev);
        multiLineRef.current.set(fen, ev);
        const prev = cacheRef.current?.[fen];
        if (!prev || prev.depth < ev.depth) put(ev);
      }
      setSearching(false);
    });
    return () => { active = false; h.cancel(); };
  }, [engine, fen, depth, enabled, cacheRef, put]);

  return { live, searching };
}

export interface GameAnalysisState {
  status: 'idle' | 'running' | 'done' | 'cancelled';
  done: number;
  total: number;
  depth: number;
  /** Nombre de moteurs utilisés en parallèle. */
  engines: number;
}

const IDLE: GameAnalysisState = { status: 'idle', done: 0, total: 0, depth: 0, engines: 0 };

/**
 * Analyse complète de la partie, répartie sur un pool de moteurs mono-thread (un par cœur
 * disponible), avec progression et annulation. Le pool est créé au premier lancement.
 */
export function useGameAnalysis(cacheRef: React.RefObject<EvalCache>, put: (ev: PositionEval) => void) {
  const [state, setState] = useState<GameAnalysisState>(IDLE);
  const abortRef = useRef<AbortController | null>(null);
  const runRef = useRef(0);
  const poolRef = useRef<UciEngine[]>([]);

  const cancel = useCallback(() => {
    abortRef.current?.abort();
    abortRef.current = null;
  }, []);

  const start = useCallback(
    (fens: string[], depth: number) => {
      cancel();
      if (poolRef.current.length === 0) {
        const n = analysisEngineCount(navigator.hardwareConcurrency);
        poolRef.current = Array.from({ length: n }, () => createStockfish({ hashMb: ENGINE_HASH_MB }));
      }
      const engines = poolRef.current;
      const run = ++runRef.current;
      const ac = new AbortController();
      abortRef.current = ac;
      let done = 0;
      setState({ status: 'running', done: 0, total: fens.length, depth, engines: engines.length });
      void analyzeGame(engines, fens, {
        depth,
        multiPv: GAME_MULTI_PV,
        signal: ac.signal,
        known: (fen) => cacheRef.current?.[fen],
        onPosition: (_i, ev) => {
          put(ev);
          done++;
          if (runRef.current === run) setState((s) => ({ ...s, done }));
        },
      }).then((completed) => {
        // Une analyse remplacée par une nouvelle ne touche plus à l'état.
        if (runRef.current !== run) return;
        abortRef.current = null;
        setState((s) => ({ ...s, status: completed ? 'done' : 'cancelled' }));
      });
    },
    [cacheRef, put, cancel],
  );

  useEffect(
    () => () => {
      cancel();
      poolRef.current.forEach((e) => e.terminate());
      poolRef.current = [];
    },
    [cancel],
  );

  const reset = useCallback(() => {
    cancel();
    runRef.current++;
    setState(IDLE);
  }, [cancel]);

  return { state, start, cancel, reset };
}
