/** Times every check on fresh containers. `measure.ts slow <round>` or `measure.ts stock <image>`. */
import { mkdirSync, writeFileSync } from 'node:fs';
import { type CheckName, checks, images } from '../src/checks.ts';
import { Lab, type Options } from '../src/lab.ts';
import type { Row } from '../src/results.ts';

const [mode = 'slow', arg = '1'] = process.argv.slice(2);

async function measure(name: CheckName, options: Omit<Options, 'check'>): Promise<Row> {
  await using lab = new Lab({ ...options, check: checks[name] });
  const app = await lab.firstQuery();
  const state = (await lab.inspect('db')).State;
  const pass = state.Health.Log.find((entry: { ExitCode: number }) => entry.ExitCode === 0);
  const since = (time: string) => Date.parse(time) - Date.parse(state.StartedAt);
  // The entrypoint starts Postgres twice on an empty volume: the second "ready" line is the real server.
  await lab.until(async () => (await ready(lab)).length > 1, 20_000);
  const [temp = '', real = ''] = await ready(lab);
  return {
    check: name,
    image: options.pg ?? '19.0',
    init: options.init ?? 'plain',
    healthyMs: pass ? since(pass.End) : null,
    tempServerMs: since(temp),
    realServerMs: since(real),
    appExit: app.code,
    appOutput: app.out.split('\n').join(' ').replaceAll('\t', ' '),
  };
}

/** Docker's own timestamps on Postgres's "ready to accept connections" lines. */
async function ready(lab: Lab) {
  const logs = (await lab.docker('compose', 'logs', '--no-log-prefix', '-t', 'db')).out.split('\n');
  return logs.filter((l) => l.includes('ready to accept connections')).map((l) => l.split(' ')[0]);
}

const rows: Row[] = [];
const add = async (name: CheckName, options: Omit<Options, 'check'>) => {
  const row = await measure(name, options);
  rows.push(row);
  console.log(JSON.stringify(row));
};
if (mode === 'slow') {
  for (const pg of images) {
    for (const name of Object.keys(checks) as CheckName[]) await add(name, { pg, init: 'slow' });
  }
} else {
  // With no init scripts there is no plans table, so the app only asks for an answer.
  const stock = { pg: arg, init: 'none', query: 'SELECT 1' } as const;
  for (let i = 0; i < 10; i++) await add('pg_isready, socket', stock);
  for (let i = 0; i < 10; i++) await add('pg_isready, TCP', stock);
}
mkdirSync('results/raw', { recursive: true });
writeFileSync(`results/raw/${mode}-${arg}.json`, `${JSON.stringify(rows, null, 2)}\n`);
