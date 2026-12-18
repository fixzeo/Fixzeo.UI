/**
 * The expert the customer wants asked first for the booking they are about to make ("Book again").
 * Kept in memory only, and forgotten after 30 minutes so an abandoned booking does not leak into the next one.
 */
export interface PreferredPro {
  id: string;
  name: string;
}

const KEEP_MS = 30 * 60 * 1000;
let preferred: (PreferredPro & { at: number }) | null = null;

export function setPreferredPro(pro: PreferredPro | null): void {
  preferred = pro ? { ...pro, at: Date.now() } : null;
}

export function getPreferredPro(): PreferredPro | null {
  if (!preferred || Date.now() - preferred.at > KEEP_MS) {
    preferred = null;
    return null;
  }
  return { id: preferred.id, name: preferred.name };
}
