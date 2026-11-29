/** Paramètres réglables de l'analyse. Tout seuil « métier » vit ici. */

/** Profondeur de recherche par défaut pour l'analyse de partie. */
export const DEFAULT_DEPTH = 18;
export const MIN_DEPTH = 8;
export const MAX_DEPTH = 30;

/**
 * Nombre de lignes demandées au moteur (MultiPV). Le bilan de partie n'utilise que la meilleure
 * ligne : l'analyse de partie se fait en MultiPV 1, environ 4 fois plus rapide que le MultiPV 3
 * à la profondeur 18. La position affichée est analysée en MultiPV 3.
 */
export const GAME_MULTI_PV = 1;
export const LIVE_MULTI_PV = 3;

/**
 * Analyse de partie parallèle : un moteur mono-thread par cœur disponible, en laissant deux
 * cœurs à l'interface et à l'analyse en direct, et au plus ce maximum (mémoire : ~40 Mo/moteur).
 */
export const MAX_ANALYSIS_ENGINES = 8;
/**
 * Arrêt anticipé sur un mat : dès que la meilleure ligne annonce « mat en N » à une profondeur
 * ≥ 2N + cette marge, on arrête la recherche. Le Win% vaut alors 0 ou 100 quoi qu'il arrive,
 * alors que Stockfish peut passer des minutes à pousser les lignes secondaires (MultiPV).
 */
export const MATE_STOP_DEPTH_MARGIN = 6;

/** Table de hachage de chaque moteur, en Mo. */
export const ENGINE_HASH_MB = 32;

export function analysisEngineCount(hardwareConcurrency: number | undefined): number {
  return Math.max(1, Math.min(MAX_ANALYSIS_ENGINES, (hardwareConcurrency || 2) - 2));
}

/** Coefficient de la sigmoïde cp → Win% publiée par Lichess. */
export const WIN_PERCENT_K = 0.00368208;
/** Les évaluations sont bornées avant conversion (comme Lichess) : au-delà, la partie est jouée. */
export const CP_CLAMP = 1000;

/**
 * Seuils de classification, en points de Win% perdus par le joueur qui vient de jouer.
 * Un coup est classé dans la catégorie la plus grave dont le seuil est atteint.
 */
export const CLASSIFICATION_THRESHOLDS = {
  inaccuracy: 5,
  mistake: 10,
  blunder: 15,
} as const;

/** Formule de précision par coup (Lichess) : a·exp(-b·perte) + c, bornée à [0, 100]. */
export const ACCURACY_FORMULA = { a: 103.1668, b: 0.04354, c: -3.1669 } as const;

/** Nombre de demi-coups de la ligne principale affichés pour un coup imprécis. */
export const PV_DISPLAY_PLIES = 6;
