/**
 * In-memory failed-login limiter. Enough for a single API process;
 * use a shared store (for example Redis) if the API is scaled out.
 */
export class FailureLimiter {
  private failures = new Map<string, number[]>();

  constructor(private max: number, private windowMs: number) {}

  private recent(key: string, now: number): number[] {
    const kept = (this.failures.get(key) ?? []).filter((t) => now - t < this.windowMs);
    if (kept.length) this.failures.set(key, kept);
    else this.failures.delete(key);
    return kept;
  }

  isBlocked(key: string, now = Date.now()): boolean {
    return this.recent(key, now).length >= this.max;
  }

  /** Call before checking the password so parallel guesses are counted too. */
  record(key: string, now = Date.now()): void {
    this.failures.set(key, [...this.recent(key, now), now]);
    if (this.failures.size > 10_000) {
      for (const k of [...this.failures.keys()]) this.recent(k, now);
    }
  }

  clear(key: string): void {
    this.failures.delete(key);
  }

  /** Undo one recorded attempt after it turned out to be legitimate. */
  forgive(key: string): void {
    this.failures.get(key)?.pop();
  }
}
