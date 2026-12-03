/** An environment variable, or the local development default. */
export function env(name: string, fallback: string): string {
  const value = process.env[name];
  return value === undefined || value === '' ? fallback : value;
}

export function envInt(name: string, fallback: number): number {
  const value = Number.parseInt(env(name, String(fallback)), 10);
  return Number.isNaN(value) ? fallback : value;
}
