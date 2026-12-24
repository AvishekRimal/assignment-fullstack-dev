/**
 * Escapes PostgreSQL LIKE/ILIKE wildcard characters (%, _, \) so user search
 * input is matched literally instead of triggering wildcard patterns.
 */
export function escapeLikePattern(value: string): string {
  return value.replace(/[\\%_]/g, (ch) => `\\${ch}`);
}
