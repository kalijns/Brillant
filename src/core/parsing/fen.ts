import { Chess } from 'chess.js';
import { err, ok, type Result } from '../types';

const PIECES = 'pnbrqkPNBRQK';

/**
 * Valide une FEN et renvoie sa forme normalisée (6 champs).
 * Les 4 premiers champs sont obligatoires ; les compteurs manquants valent « 0 1 ».
 * Les messages d'erreur visent un humain : ils disent quel champ pose problème et pourquoi.
 */
export function validateFen(input: string): Result<string> {
  const fen = input.trim().replace(/\s+/g, ' ');
  if (fen === '') return err('La FEN est vide.');

  const fields = fen.split(' ');
  if (fields.length < 4 || fields.length > 6) {
    return err(
      `Une FEN doit comporter 6 champs séparés par des espaces (au moins 4), ${fields.length} trouvé(s).`,
    );
  }
  const [placement, side, castling, ep, half = '0', full = '1'] = fields;

  // 1. Placement des pièces
  const rows = placement.split('/');
  if (rows.length !== 8) {
    return err(`Le placement doit décrire 8 rangées séparées par « / », ${rows.length} trouvée(s).`);
  }
  const counts: Record<string, number> = {};
  for (let r = 0; r < 8; r++) {
    const rank = 8 - r;
    let squares = 0;
    let prevDigit = false;
    for (const ch of rows[r]) {
      if (/[1-8]/.test(ch)) {
        if (prevDigit) return err(`Rangée ${rank} : deux chiffres consécutifs (« ${rows[r]} »).`);
        squares += Number(ch);
        prevDigit = true;
      } else if (PIECES.includes(ch)) {
        squares += 1;
        prevDigit = false;
        counts[ch] = (counts[ch] ?? 0) + 1;
        if ((ch === 'p' || ch === 'P') && (rank === 1 || rank === 8)) {
          return err(`Rangée ${rank} : un pion ne peut pas se trouver sur la première ou la dernière rangée.`);
        }
      } else {
        return err(`Rangée ${rank} : caractère invalide « ${ch} ».`);
      }
    }
    if (squares !== 8) {
      return err(`Rangée ${rank} : ${squares} case(s) décrite(s) au lieu de 8 (« ${rows[r]} »).`);
    }
  }
  if (counts.K !== 1) return err(`Il faut exactement un roi blanc (${counts.K ?? 0} trouvé(s)).`);
  if (counts.k !== 1) return err(`Il faut exactement un roi noir (${counts.k ?? 0} trouvé(s)).`);
  if ((counts.P ?? 0) > 8 || (counts.p ?? 0) > 8) return err('Un camp ne peut pas avoir plus de 8 pions.');

  // 2. Trait
  if (side !== 'w' && side !== 'b') return err(`Le trait doit être « w » ou « b », pas « ${side} ».`);

  // 3. Roques
  if (!/^(-|K?Q?k?q?)$/.test(castling) || castling === '') {
    return err(`Droits de roque invalides : « ${castling} » (attendu : « - » ou une combinaison de KQkq).`);
  }

  // 4. Prise en passant
  if (ep !== '-') {
    if (!/^[a-h][36]$/.test(ep)) return err(`Case de prise en passant invalide : « ${ep} ».`);
    if ((side === 'w' && ep[1] !== '6') || (side === 'b' && ep[1] !== '3')) {
      return err(`Case de prise en passant « ${ep} » incohérente avec le trait.`);
    }
  }

  // 5-6. Compteurs
  if (!/^\d+$/.test(half)) return err(`Compteur de demi-coups invalide : « ${half} ».`);
  if (!/^\d+$/.test(full) || Number(full) < 1) return err(`Numéro de coup invalide : « ${full} ».`);

  const normalized = [placement, side, castling, ep, half, full].join(' ');

  // Le camp qui n'a pas le trait ne peut pas être en échec.
  const flipped = [placement, side === 'w' ? 'b' : 'w', '-', '-', '0', '1'].join(' ');
  try {
    if (new Chess(flipped).inCheck()) {
      return err('Position impossible : le camp qui n’a pas le trait est en échec.');
    }
    // Dernier filet : chess.js vérifie la cohérence des roques avec la position, etc.
    new Chess(normalized);
  } catch (e) {
    return err(`FEN refusée : ${(e as Error).message}`);
  }

  return ok(normalized);
}

/**
 * Heuristique d'auto-détection : une seule ligne dont le premier mot ressemble à un placement
 * de pièces. Volontairement large, pour qu'une FEN malformée reçoive un message d'erreur FEN
 * plutôt qu'une erreur PGN incompréhensible.
 */
export function looksLikeFen(input: string): boolean {
  const t = input.trim();
  if (t.includes('\n')) return false;
  const first = t.split(/\s+/)[0];
  return first.includes('/') && /^[pnbrqkPNBRQK0-9/]+$/.test(first);
}
