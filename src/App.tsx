import { useCallback, useEffect, useMemo, useReducer, useState } from 'react';
import type { Arrow } from 'react-chessboard';
import { uciToMoveInput } from './core/chess/moves';
import { DEFAULT_DEPTH } from './core/constants';
import { CLASSIFICATION_GLYPHS, CLASSIFICATION_LABELS, isImprecise, type Classification } from './core/eval/classify';
import { buildReport } from './core/eval/report';
import { exportAnnotatedPgn } from './core/export/annotatedPgn';
import type { Color, Game } from './core/types';
import { createSession, currentFen, currentMove, sessionReducer, type Session, type SessionAction } from './state/session';
import { useEngine, useEvalCache, useGameAnalysis, useLiveAnalysis } from './state/useAnalysis';
import { AnalysisControls } from './ui/AnalysisControls';
import { BoardView } from './ui/BoardView';
import { EngineLines } from './ui/EngineLines';
import { EvalGraph } from './ui/EvalGraph';
import { EvalBar } from './ui/EvalBar';
import { ImportPanel } from './ui/ImportPanel';
import { MoveInsight, MoveInsightPlaceholder } from './ui/MoveInsight';
import { MoveList } from './ui/MoveList';
import { NavControls } from './ui/NavControls';
import { Summary } from './ui/Summary';

type State = Session | null;

function reducer(s: State, a: SessionAction): State {
  if (a.type === 'load') return createSession(a.kind, a.game);
  return s ? sessionReducer(s, a) : s;
}

export default function App() {
  const [session, dispatch] = useReducer(reducer, null);
  const [importing, setImporting] = useState(true);
  const [orientation, setOrientation] = useState<'white' | 'black'>('white');
  const [depth, setDepth] = useState(DEFAULT_DEPTH);

  // Un moteur pour la position affichée ; l'analyse de partie a son propre pool de moteurs.
  const liveEngine = useEngine();
  const { cache, cacheRef, put } = useEvalCache();
  const analysis = useGameAnalysis(cacheRef, put);

  const fen = session ? currentFen(session) : '';
  const { live, searching } = useLiveAnalysis(liveEngine, fen, depth, cacheRef, put, !!session && !importing);

  // Évaluation affichée : la plus profonde entre le direct et le cache.
  const cached = cache[fen];
  const shown = cached && (!live || live.fen !== fen || cached.depth >= live.depth) ? cached : live?.fen === fen ? live : null;
  // Lignes du moteur : celles du direct dès qu'il en donne plus que le cache (analyse de partie
  // en MultiPV 1), même avant d'atteindre la même profondeur.
  const panelEval = live?.fen === fen && live.lines.length > (shown?.lines.length ?? 0) ? live : shown;

  const mainlineFens = useMemo(
    () => (session ? [session.game.startFen, ...session.game.moves.map((m) => m.fenAfter)] : []),
    [session?.game],
  );

  const report = useMemo(
    () => (session && session.kind === 'pgn' ? buildReport(session.game, mainlineFens.map((f) => cache[f])) : null),
    [session?.game, mainlineFens, cache],
  );

  // Coup de la ligne principale menant à la position affichée, et son analyse.
  const mainMoveIndex = session && session.cursor.line === 'main' ? session.cursor.index - 1 : -1;
  const mainMove = mainMoveIndex >= 0 ? session!.game.moves[mainMoveIndex] : null;
  const mainMoveAnalysis = mainMove ? report?.moves[mainMoveIndex] : undefined;

  const flip = useCallback(() => setOrientation((o) => (o === 'white' ? 'black' : 'white')), []);
  useKeyboard(!importing && session !== null, dispatch, flip);

  const load = (kind: 'pgn' | 'fen', game: Game) => {
    dispatch({ type: 'load', kind, game });
    setOrientation(kind === 'fen' && game.startFen.split(' ')[1] === 'b' ? 'black' : 'white');
    setImporting(false);
    analysis.reset();
  };

  // Lancement automatique de l'analyse quand une partie est chargée.
  const autoStartKey = session?.kind === 'pgn' && !importing ? session.game : null;
  useEffect(() => {
    if (autoStartKey && autoStartKey.moves.length > 0) analysis.start(mainlineFens, depth);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoStartKey]);

  // Flèches : sur un coup imprécis, le coup qu'il fallait jouer (vert) ; sinon le meilleur coup
  // du moteur dans la position affichée (bleu).
  const arrows: Arrow[] = [];
  const arrow = (uci: string, color: string): Arrow => ({ startSquare: uci.slice(0, 2), endSquare: uci.slice(2, 4), color });
  if (mainMoveAnalysis && isImprecise(mainMoveAnalysis.classification) && mainMoveAnalysis.bestMove) {
    arrows.push(arrow(mainMoveAnalysis.bestMove, 'rgba(40, 160, 60, 0.85)'));
  } else if (shown?.lines[0]?.pv[0]) {
    arrows.push(arrow(shown.lines[0].pv[0], 'rgba(0, 120, 220, 0.75)'));
  }

  const decorate = (i: number) => {
    const a = report?.moves[i];
    if (!a) return undefined;
    const c = a.classification;
    return { className: `cls-${c}`, glyph: CLASSIFICATION_GLYPHS[c], title: `${CLASSIFICATION_LABELS[c]} (−${a.loss.toFixed(1)} points de chances de gain)` };
  };

  // Bilan : aller au prochain coup de cette catégorie joué par ce camp (en boucle).
  const jumpTo = (color: Color, classification: Classification) => {
    if (!session || !report) return;
    const hits = report.moves.flatMap((m, i) =>
      m?.classification === classification && session.game.moves[i].color === color ? [i + 1] : []);
    if (hits.length === 0) return;
    const from = session.cursor.line === 'main' ? session.cursor.index : -1;
    dispatch({ type: 'goto', cursor: { line: 'main', index: hits.find((i) => i > from) ?? hits[0] } });
  };

  const inVariation = session?.cursor.line === 'var';
  const canBack = !!session && (inVariation || session.cursor.index > 0);
  const canForward = !!session && (inVariation
    ? session.cursor.index < (session.variation?.moves.length ?? 0)
    : session.cursor.index < session.game.moves.length);
  const hasGraph = !!report && !!session && session.game.moves.length > 0;

  return (
    <div className="app">
      <header className="topbar">
        <h1><span className="logo" aria-hidden="true">♞</span>Brillant</h1>
        {session && !importing && (
          <>
            <GameTitle session={session} />
            {session.kind === 'pgn' && (
              <button
                onClick={() => {
                  const pgn = exportAnnotatedPgn(session.game, report, mainlineFens.map((f) => cache[f]), {
                    annotator: `Brillant (${liveEngine?.name ?? 'Stockfish'}, profondeur ${analysis.state.depth || depth})`,
                  });
                  download(fileNameFor(session.game.headers), pgn);
                }}
                title="Télécharger la partie avec évaluations, classifications et NAG"
              >
                Exporter le PGN
              </button>
            )}
            <button onClick={() => setImporting(true)}>Nouvelle analyse</button>
          </>
        )}
      </header>

      {(importing || !session) && (
        <ImportPanel onLoad={load} onCancel={session ? () => setImporting(false) : undefined} />
      )}

      {session && !importing && (
        <main className={`analysis ${hasGraph ? '' : 'no-graph'}`}>
          <section className="board-column">
            <div className="board-row">
              <EvalBar score={shown?.score ?? null} orientation={orientation} />
              <BoardView
                fen={fen}
                orientation={orientation}
                lastMove={currentMove(session)}
                arrows={arrows}
                onMove={(move) => {
                  if (sessionReducer(session, { type: 'play', move }) === session) return false;
                  dispatch({ type: 'play', move });
                  return true;
                }}
              />
            </div>
            <NavControls
              canBack={canBack}
              canForward={canForward}
              onFirst={() => dispatch({ type: 'first' })}
              onPrev={() => dispatch({ type: 'prev' })}
              onNext={() => dispatch({ type: 'next' })}
              onLast={() => dispatch({ type: 'last' })}
              onFlip={flip}
            />
            {hasGraph && (
              <div className="panel graph-panel">
                <EvalGraph
                  moves={session.game.moves}
                  scores={mainlineFens.map((f) => cache[f]?.score)}
                  analyses={report.moves}
                  current={session.cursor.line === 'main' ? session.cursor.index : null}
                  onSelect={(index) => dispatch({ type: 'goto', cursor: { line: 'main', index } })}
                />
              </div>
            )}
          </section>
          <section className="side-column">
            {report && (
              <div className="panel summary-panel">
                <Summary
                  report={report}
                  white={session.game.headers.White ?? 'Blancs'}
                  black={session.game.headers.Black ?? 'Noirs'}
                  onJump={jumpTo}
                />
              </div>
            )}
            {session.kind === 'pgn' && (
              <div className="insight-slot">
                {mainMove && mainMoveAnalysis ? (
                  <MoveInsight
                    move={mainMove}
                    analysis={mainMoveAnalysis}
                    onPlayBest={(line) => {
                      dispatch({ type: 'goto', cursor: { line: 'main', index: mainMoveIndex } });
                      dispatch({ type: 'playLine', moves: line.map(uciToMoveInput) });
                    }}
                  />
                ) : (
                  <MoveInsightPlaceholder>
                    {inVariation
                      ? 'Variante hors partie : le moteur évalue la position, sans la comparer à la partie.'
                      : mainMove
                        ? 'Ce coup n’est pas encore analysé.'
                        : 'Position de départ. Parcourez la partie avec ← →, ou cliquez un nombre du bilan pour aller aux coups de cette catégorie.'}
                  </MoveInsightPlaceholder>
                )}
              </div>
            )}
            <div className="panel engine-panel">
              <EngineLines
                fen={fen}
                ev={panelEval}
                searching={searching}
                targetDepth={depth}
                engineName={liveEngine?.name}
                onPlayLine={(pv) => dispatch({ type: 'playLine', moves: pv.map(uciToMoveInput) })}
              />
            </div>
            <div className="panel moves-panel">
              <MoveList
                moves={session.game.moves}
                variation={session.variation}
                cursor={session.cursor}
                onSelect={(cursor) => dispatch({ type: 'goto', cursor })}
                onExitVariation={() => dispatch({ type: 'exitVariation' })}
                decorate={decorate}
              />
            </div>
            <div className="panel strip-panel">
              <AnalysisControls
                state={analysis.state}
                depth={depth}
                canAnalyzeGame={session.game.moves.length > 0}
                onDepthChange={setDepth}
                onStart={() => analysis.start(mainlineFens, depth)}
                onCancel={analysis.cancel}
              />
            </div>
            <FenLine fen={fen} />
          </section>
        </main>
      )}
    </div>
  );
}

function FenLine({ fen }: { fen: string }) {
  const [copied, setCopied] = useState(false);
  useEffect(() => setCopied(false), [fen]);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(fen);
      setCopied(true);
    } catch {
      // Presse-papiers refusé : la FEN reste sélectionnable à la main.
    }
  };
  return (
    <div className="fen-line">
      <code title="FEN de la position affichée">{fen}</code>
      <button className="quiet" onClick={() => void copy()}>{copied ? 'Copiée' : 'Copier la FEN'}</button>
    </div>
  );
}

function download(name: string, content: string) {
  const url = URL.createObjectURL(new Blob([content], { type: 'application/x-chess-pgn' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  URL.revokeObjectURL(url);
}

function fileNameFor(h: Record<string, string>): string {
  const part = (s?: string) => (s && s !== '?' ? s.replace(/[^\p{L}\p{N}]+/gu, '_').replace(/^_|_$/g, '') : '');
  const base = [part(h.White), part(h.Black)].filter(Boolean).join('-vs-') || 'partie';
  return `${base}-analyse.pgn`;
}

function GameTitle({ session }: { session: Session }) {
  if (session.kind === 'fen') return <span className="game-title">Analyse de position</span>;
  const h = session.game.headers;
  const known = (v?: string) => (v && !v.startsWith('?') ? v : null);
  const context = [known(h.Event), known(h.Date)?.slice(0, 4)].filter(Boolean).join(', ');
  return (
    <span className="game-title">
      <span className="players">{h.White ?? 'Blancs'} – {h.Black ?? 'Noirs'}</span>
      {h.Result && h.Result !== '*' && <em>{h.Result}</em>}
      {context && <span className="context">{context}</span>}
    </span>
  );
}

function useKeyboard(enabled: boolean, dispatch: (a: SessionAction) => void, flip: () => void) {
  useEffect(() => {
    if (!enabled) return;
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      if (t.tagName === 'TEXTAREA' || t.tagName === 'INPUT' || t.tagName === 'SELECT') return;
      const map: Record<string, SessionAction['type']> = {
        ArrowLeft: 'prev', ArrowRight: 'next', ArrowUp: 'first', ArrowDown: 'last', Home: 'first', End: 'last',
      };
      if (map[e.key]) {
        e.preventDefault();
        dispatch({ type: map[e.key] } as SessionAction);
      } else if (e.key === 'f' || e.key === 'F') {
        flip();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [enabled, dispatch, flip]);
}
