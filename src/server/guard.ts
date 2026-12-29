/** Keeps strangers from spending the site owner's API credit. */

export interface CoachRequest {
  facts: string | null;
  turns: { role: 'user' | 'assistant'; content: string }[];
}

export const LIMITS = { body: 12_000, facts: 2_000, turns: 6, turn: 800, perMinute: 12 };

/** Accept only well-formed, reasonably sized requests; anything else is null. */
export function parseCoachRequest(raw: string): CoachRequest | null {
  if (raw.length > LIMITS.body) return null;
  let body: unknown;
  try {
    body = JSON.parse(raw);
  } catch {
    return null;
  }
  if (typeof body !== 'object' || body === null) return null;
  const { facts, turns } = body as Record<string, unknown>;
  if (facts !== null && (typeof facts !== 'string' || facts.length > LIMITS.facts)) return null;
  if (!Array.isArray(turns) || turns.length === 0 || turns.length > LIMITS.turns) return null;
  const clean: CoachRequest['turns'] = [];
  for (const turn of turns as unknown[]) {
    if (typeof turn !== 'object' || turn === null) return null;
    const { role, content } = turn as Record<string, unknown>;
    // "system" is refused on purpose: only the server sets the instructions.
    if ((role !== 'user' && role !== 'assistant') || typeof content !== 'string') return null;
    if (content.length === 0) return null;
    clean.push({ role, content: content.slice(0, LIMITS.turn) });
  }
  if (clean[clean.length - 1]!.role !== 'user') return null;
  return { facts: facts as string | null, turns: clean };
}

/** Browsers always send Origin on a POST; it has to be this site. */
export function isSameSite(headers: Headers): boolean {
  const origin = headers.get('origin');
  const host = headers.get('x-forwarded-host') ?? headers.get('host');
  if (!origin || !host) return false;
  try {
    return new URL(origin).host === host;
  } catch {
    return false;
  }
}

const recent = new Map<string, number[]>();

/** Sliding one-minute window per visitor. Best effort: it resets with the server. */
export function allow(visitor: string, now = Date.now()): boolean {
  const times = (recent.get(visitor) ?? []).filter((t) => now - t < 60_000);
  if (times.length >= LIMITS.perMinute) return false;
  times.push(now);
  recent.set(visitor, times);
  if (recent.size > 5_000)
    for (const [key, ts] of recent) if (now - ts[ts.length - 1]! > 60_000) recent.delete(key);
  return true;
}
