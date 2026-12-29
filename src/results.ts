import { globSync, readFileSync } from 'node:fs';

export type Row = {
  check: string;
  image: string;
  init: string;
  healthyMs: number | null;
  /** The image's temporary server: when it was ready. Only on a first start. */
  tempServerMs: number;
  realServerMs: number;
  appExit: number;
  appOutput: string;
};

export function load(dir: string): Row[] {
  return globSync(`${dir}/*.json`)
    .sort()
    .flatMap((file) => JSON.parse(readFileSync(file, 'utf8')) as Row[]);
}

export function median(values: number[]) {
  const sorted = values.toSorted((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  const high = sorted[middle] ?? Number.NaN;
  return sorted.length % 2 ? high : (high + (sorted[middle - 1] ?? Number.NaN)) / 2;
}

/** One line per check: how often the app's first query worked, and when the check first passed. */
export function summary(rows: Row[]) {
  return [...Map.groupBy(rows, (r) => r.check)].map(([check, group]) => {
    const healthy = group.flatMap((r) => (r.healthyMs === null ? [] : [r.healthyMs]));
    return {
      check,
      runs: group.length,
      early: group.filter((r) => r.healthyMs !== null && r.healthyMs < r.realServerMs).length,
      worked: group.filter((r) => r.appExit === 0).length,
      healthyMs: Math.round(median(healthy)),
      tempServerMs: Math.round(median(group.map((r) => r.tempServerMs))),
      realServerMs: Math.round(median(group.map((r) => r.realServerMs))),
    };
  });
}
