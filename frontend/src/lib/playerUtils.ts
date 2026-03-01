import type { Player } from '@/lib/firebase/types';

/** Names that should never create player records */
const JUNK_NAMES = new Set(['?', 'unknown', 'unsure', 'n/a', 'na', 'none', 'tbd', '-']);

/** Returns true if the raw name is junk/placeholder and should not create a player */
export function isJunkName(raw: string): boolean {
  const trimmed = raw.trim();
  if (!trimmed) return true;
  return JUNK_NAMES.has(trimmed.toLowerCase());
}

/** Title-case each word: "milos" → "Milos", "van dijk" → "Van Dijk" */
export function normalizePlayerName(raw: string): string {
  return raw
    .trim()
    .split(/\s+/)
    .map(w => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase())
    .join(' ');
}

/**
 * Resolve a raw name/number from tagger input to an existing player.
 * 1. Case-insensitive exact name match
 * 2. Jersey number match (if raw is a pure number string)
 * Returns the matched Player or null.
 */
export function resolvePlayer(raw: string, players: Player[]): Player | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;

  // Case-insensitive name match
  const lower = trimmed.toLowerCase();
  const byName = players.find(p => p.name.toLowerCase() === lower);
  if (byName) return byName;

  // Jersey number match (only if input is a pure number)
  if (/^\d+$/.test(trimmed)) {
    const num = parseInt(trimmed, 10);
    const byNumber = players.find(p => p.number === num);
    if (byNumber) return byNumber;
  }

  return null;
}
