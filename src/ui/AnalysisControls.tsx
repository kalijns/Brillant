import { MAX_DEPTH, MIN_DEPTH } from '../core/constants';
import type { GameAnalysisState } from '../state/useAnalysis';

interface Props {
  state: GameAnalysisState;
  depth: number;
  canAnalyzeGame: boolean;
  onDepthChange: (d: number) => void;
  onStart: () => void;
  onCancel: () => void;
}

/** Bandeau d'analyse : état, profondeur, et le seul bouton utile à cet instant. */
export function AnalysisControls({ state, depth, canAnalyzeGame, onDepthChange, onStart, onCancel }: Props) {
  const running = state.status === 'running';
  const pct = state.total ? Math.round((100 * state.done) / state.total) : 0;
  // Une partie déjà analysée à cette profondeur n'a rien à relancer.
  const upToDate = state.status === 'done' && state.depth === depth;

  const status = !canAnalyzeGame
    ? 'Position analysée en direct'
    : running
      ? `Analyse ${state.done}/${state.total} · ${state.engines} moteur${state.engines > 1 ? 's' : ''}`
      : state.status === 'done'
        ? `Partie analysée · profondeur ${state.depth}`
        : state.status === 'cancelled'
          ? `Analyse interrompue (${state.done}/${state.total})`
          : 'Partie non analysée';

  return (
    <div className="analysis-strip">
      {running && (
        <div className="progress-line" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100}>
          <div style={{ width: `${pct}%` }} />
        </div>
      )}
      <span className="status" aria-live="polite">{status}</span>
      <label
        className="depth"
        title={`Profondeur de recherche du moteur (${MIN_DEPTH} à ${MAX_DEPTH}). Plus profond : plus fiable, plus lent.`}
      >
        Profondeur
        <input
          type="number"
          min={MIN_DEPTH}
          max={MAX_DEPTH}
          value={depth}
          disabled={running}
          onChange={(e) => {
            const d = Number(e.target.value);
            if (d >= MIN_DEPTH && d <= MAX_DEPTH) onDepthChange(d);
          }}
        />
      </label>
      {canAnalyzeGame && running && <button onClick={onCancel}>Arrêter</button>}
      {canAnalyzeGame && !running && !upToDate && (
        <button className="primary" onClick={onStart}>
          {state.status === 'done' ? `Réanalyser à ${depth}` : state.status === 'cancelled' ? 'Reprendre' : 'Analyser la partie'}
        </button>
      )}
    </div>
  );
}
