import { useRef, useState } from 'react';
import { parseInput } from '../core/parsing/input';
import { buildGame, gameLabel, type RawGame } from '../core/parsing/pgn';
import type { Game } from '../core/types';
import { SAMPLE_PGN } from './samplePgn';

interface Props {
  onLoad: (kind: 'pgn' | 'fen', game: Game) => void;
  onCancel?: () => void;
}

/** Zone de collage + import de fichier ; auto-détection PGN/FEN ; choix de la partie si plusieurs. */
export function ImportPanel({ onLoad, onCancel }: Props) {
  const [text, setText] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [games, setGames] = useState<RawGame[] | null>(null);
  const [selected, setSelected] = useState(0);
  const [dragging, setDragging] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  const submit = (input: string) => {
    setGames(null);
    const parsed = parseInput(input);
    if (!parsed.ok) return setError(parsed.error);
    setError(null);
    if (parsed.value.kind === 'fen') {
      return onLoad('fen', { headers: {}, startFen: parsed.value.fen, moves: [] });
    }
    if (parsed.value.games.length === 1) return loadRaw(parsed.value.games[0]);
    setSelected(0);
    setGames(parsed.value.games);
  };

  const loadRaw = (raw: RawGame) => {
    const g = buildGame(raw);
    if (!g.ok) return setError(`PGN invalide : ${g.error}`);
    setError(null);
    onLoad('pgn', g.value);
  };

  const onFile = async (file: File | undefined) => {
    if (!file) return;
    const content = await file.text();
    setText(content);
    submit(content);
    if (fileRef.current) fileRef.current.value = '';
  };

  const empty = text.trim() === '';

  return (
    <div className="import-screen">
      <div className="import-intro">
        <h2>Analysez une partie d'échecs</h2>
        <p>
          Stockfish évalue chaque coup, repère les erreurs et montre ce qu'il fallait jouer.
          Tout se passe dans votre navigateur : rien n'est envoyé sur un serveur.
        </p>
      </div>

      <div
        className={`panel import-panel ${dragging ? 'dragging' : ''}`}
        onDragOver={(e) => { e.preventDefault(); setDragging(true); }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragging(false);
          void onFile(e.dataTransfer.files[0]);
        }}
      >
        <label htmlFor="import-text">Partie (PGN) ou position (FEN)</label>
        <textarea
          id="import-text"
          autoFocus
          value={text}
          onChange={(e) => { setText(e.target.value); setError(null); }}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && (e.ctrlKey || e.metaKey) && !empty) submit(text);
          }}
          placeholder={'Collez ici un PGN ou une FEN, ou déposez un fichier .pgn\n\n[White "…"]\n1. e4 e5 2. Nf3 …'}
          spellCheck={false}
          rows={10}
          aria-invalid={error !== null}
        />
        {error && <div className="error" role="alert">{error}</div>}

        <div className="row">
          <button className="primary" onClick={() => submit(text)} disabled={empty} title="Ctrl + Entrée">
            Analyser
          </button>
          <button onClick={() => fileRef.current?.click()}>Ouvrir un fichier…</button>
          <input
            ref={fileRef}
            type="file"
            accept=".pgn,.fen,.txt,text/plain"
            hidden
            onChange={(e) => void onFile(e.target.files?.[0])}
          />
          <span className="spacer" />
          {onCancel && <button className="quiet" onClick={onCancel}>Revenir à l'analyse</button>}
          <button className="quiet" onClick={() => { setText(SAMPLE_PGN); submit(SAMPLE_PGN); }}>
            Essayer avec un exemple
          </button>
        </div>

        {games && (
          <div className="game-picker">
            <p>{games.length} parties trouvées. Choisissez celle à analyser :</p>
            <select
              size={Math.min(games.length, 8)}
              value={selected}
              onChange={(e) => setSelected(Number(e.target.value))}
              onDoubleClick={() => loadRaw(games[selected])}
            >
              {games.map((g, i) => (
                <option key={i} value={i}>{gameLabel(g, i)}</option>
              ))}
            </select>
            <button className="primary" onClick={() => loadRaw(games[selected])}>Ouvrir cette partie</button>
          </div>
        )}
      </div>

      <p className="import-hint">
        Pendant l'analyse : <kbd>←</kbd> <kbd>→</kbd> pour parcourir les coups, <kbd>↑</kbd> <kbd>↓</kbd> début et fin,
        <kbd>F</kbd> pour retourner l'échiquier. Jouez un coup sur l'échiquier pour explorer une variante.
      </p>
    </div>
  );
}
