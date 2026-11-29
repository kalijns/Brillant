/** Parsing des lignes UCI émises par le moteur (sous-ensemble utile à l'analyse). */

export interface UciInfo {
  depth: number;
  seldepth?: number;
  multipv: number;
  /** Score relatif au camp au trait, comme en UCI. */
  score: { kind: 'cp' | 'mate'; value: number };
  /** Score partiel (fail-high / fail-low) : à ignorer pour une analyse fiable. */
  bound?: 'lower' | 'upper';
  nodes?: number;
  nps?: number;
  pv: string[];
}

const INT_FIELDS = new Set(['depth', 'seldepth', 'multipv', 'nodes', 'nps']);

/** Parse une ligne « info … » contenant un score et une PV ; renvoie null sinon. */
export function parseInfo(line: string): UciInfo | null {
  if (!line.startsWith('info ')) return null;
  const t = line.trim().split(/\s+/);
  const info: Partial<UciInfo> & { multipv: number } = { multipv: 1 };
  for (let i = 1; i < t.length; i++) {
    const key = t[i];
    if (INT_FIELDS.has(key)) {
      (info as unknown as Record<string, number>)[key] = Number(t[++i]);
    } else if (key === 'score') {
      const kind = t[++i];
      const value = Number(t[++i]);
      if ((kind !== 'cp' && kind !== 'mate') || Number.isNaN(value)) return null;
      info.score = { kind, value };
      if (t[i + 1] === 'lowerbound' || t[i + 1] === 'upperbound') {
        info.bound = t[++i] === 'lowerbound' ? 'lower' : 'upper';
      }
    } else if (key === 'pv') {
      info.pv = t.slice(i + 1);
      break;
    } else if (key === 'string') {
      return null;
    }
  }
  if (info.depth === undefined || !info.score || !info.pv || info.pv.length === 0) return null;
  return info as UciInfo;
}

/** Parse « bestmove e2e4 [ponder e7e5] » ; `(none)` donne null (position terminale). */
export function parseBestMove(line: string): { bestMove: string | null } | null {
  const m = /^bestmove\s+(\S+)/.exec(line.trim());
  if (!m) return null;
  return { bestMove: m[1] === '(none)' ? null : m[1] };
}
