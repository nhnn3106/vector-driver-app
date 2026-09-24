export type OutboxFailure = 'RETRY' | 'RECONCILE' | 'ACTION';

export function classifyFailure(status?: number): OutboxFailure {
  if (status === 409) return 'RECONCILE';
  if (status === undefined || status === 0 || status === 408 || status === 429 || status >= 500) return 'RETRY';
  return 'ACTION';
}

export function retryDelayMs(attempt: number): number {
  return Math.min(5 * 60_000, 2_000 * 2 ** Math.min(Math.max(attempt - 1, 0), 8));
}

export function mayReplayStatus(status: string): boolean {
  return status === 'IN_PROGRESS' || status === 'COMPLETED' || status === 'FAILED';
}
