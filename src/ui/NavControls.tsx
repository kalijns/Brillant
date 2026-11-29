interface Props {
  canBack: boolean;
  canForward: boolean;
  onFirst: () => void;
  onPrev: () => void;
  onNext: () => void;
  onLast: () => void;
  onFlip: () => void;
}

const ICONS = {
  first: 'M6 5v14M19 5l-9 7 9 7z',
  prev: 'M16 5l-9 7 9 7z',
  next: 'M8 5l9 7-9 7z',
  last: 'M18 5v14M5 5l9 7-9 7z',
  flip: 'M8 4v15m0 0l-3.5-3.5M8 19l3.5-3.5M16 20V5m0 0l-3.5 3.5M16 5l3.5 3.5',
};

function Icon({ d, filled = true }: { d: string; filled?: boolean }) {
  return (
    <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" fill={filled ? 'currentColor' : 'none'}
      stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d={d} />
    </svg>
  );
}

/** Navigation dans la partie ; les raccourcis clavier sont rappelés dans les infobulles. */
export function NavControls({ canBack, canForward, onFirst, onPrev, onNext, onLast, onFlip }: Props) {
  return (
    <div className="nav-controls" role="group" aria-label="Navigation dans la partie">
      <button onClick={onFirst} disabled={!canBack} title="Début (↑)" aria-label="Début"><Icon d={ICONS.first} /></button>
      <button onClick={onPrev} disabled={!canBack} title="Coup précédent (←)" aria-label="Coup précédent"><Icon d={ICONS.prev} /></button>
      <button onClick={onNext} disabled={!canForward} title="Coup suivant (→)" aria-label="Coup suivant"><Icon d={ICONS.next} /></button>
      <button onClick={onLast} disabled={!canForward} title="Fin (↓)" aria-label="Fin"><Icon d={ICONS.last} /></button>
      <button className="flip" onClick={onFlip} title="Retourner l'échiquier (F)" aria-label="Retourner l'échiquier"><Icon d={ICONS.flip} filled={false} /></button>
    </div>
  );
}
