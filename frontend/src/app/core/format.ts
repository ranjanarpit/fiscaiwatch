const inr = new Intl.NumberFormat('en-IN', { maximumFractionDigits: 2, minimumFractionDigits: 2 });
const inr0 = new Intl.NumberFormat('en-IN', { maximumFractionDigits: 0 });

/** Indian-style money: crore / lakh above the thresholds, plain rupees below. */
export function money(n: number | null | undefined): string {
  if (n === null || n === undefined || Number.isNaN(n)) return '-';
  const a = Math.abs(n);
  if (a >= 1e7) return `₹${inr.format(n / 1e7)} cr`;
  if (a >= 1e5) return `₹${inr.format(n / 1e5)} lakh`;
  return `₹${inr.format(n)}`;
}

export function rupees(n: number | null | undefined): string {
  return n === null || n === undefined ? '-' : `₹${inr0.format(n)}`;
}

export function pct(n: number | null | undefined): string {
  return n === null || n === undefined ? '-' : `${n.toFixed(1)}%`;
}

export function shortDate(d: string | Date | null | undefined): string {
  if (!d) return '-';
  return new Date(d).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
}

export function dateTime(d: string | Date | null | undefined): string {
  if (!d) return '-';
  return new Date(d).toLocaleString('en-IN', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' });
}

export function isoDay(d: Date = new Date()): string {
  return d.toISOString().slice(0, 10);
}

/** Status of a spend-vs-time pair, mirroring the server-side rules (default thresholds). */
export function paceStatus(util: number, time: number): 'over' | 'fast' | 'slow' | 'ok' {
  if (util > 100) return 'over';
  if (time >= 70 && util < 40) return 'slow';
  if (util - time > 25) return 'fast';
  return 'ok';
}
