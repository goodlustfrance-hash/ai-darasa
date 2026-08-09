// Rate-limiter en mémoire (par instance serverless)
// Protège les endpoints sensibles contre le spam et le brute-force par IP.

const store = new Map<string, { count: number; resetAt: number }>();

/**
 * Retourne true si la requête est autorisée, false si la limite est atteinte.
 * @param key     clé unique (ex. "register:1.2.3.4")
 * @param limit   nombre max de requêtes autorisées dans la fenêtre
 * @param windowMs durée de la fenêtre en ms
 */
export function rateLimit(key: string, limit: number, windowMs: number): boolean {
  const now = Date.now();
  const entry = store.get(key);

  if (!entry || entry.resetAt < now) {
    store.set(key, { count: 1, resetAt: now + windowMs });
    return true;
  }
  if (entry.count >= limit) return false;
  entry.count++;
  return true;
}

/** IP la plus fiable disponible dans la requête Next.js. */
export function getIp(req: { headers: { get(name: string): string | null } }): string {
  return (
    req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ??
    req.headers.get("x-real-ip") ??
    "unknown"
  );
}
