export function formatLKR(n: number): string {
  return Math.round(n).toLocaleString('en-US');
}
