export function createId(prefix: string): string {
  if (globalThis.crypto?.randomUUID !== undefined) {
    return `${prefix}-${globalThis.crypto.randomUUID()}`;
  }

  return `${prefix}-${Date.now()}-${Math.random().toString(16).slice(2)}`;
}
