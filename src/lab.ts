import { execFile } from 'node:child_process';
import { chmodSync, copyFileSync, cpSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { promisify } from 'node:util';

const run = promisify(execFile);
const root = path.resolve(import.meta.dirname, '..');

export type Options = {
  check: string;
  pg?: string;
  /** Which script to add between the schema and the seed, or 'none' for no init scripts at all. */
  init?: 'plain' | 'slow' | 'broken' | 'none';
  restart?: 'no' | 'on-failure';
  interval?: string;
  retries?: number;
  startPeriod?: string;
  /** The app's first query. */
  query?: string;
};

export type Result = { code: number; out: string };

/** A new, empty database container with one healthcheck, and an app that queries it once. */
export class Lab {
  dir = mkdtempSync(path.join(tmpdir(), 'isready-'));
  env: NodeJS.ProcessEnv;

  constructor(options: Options) {
    chmodSync(this.dir, 0o755); // mkdtemp makes it private, and the container reads it as postgres
    const init = options.init ?? 'plain';
    if (init !== 'none') cpSync(path.join(root, 'db/init'), this.dir, { recursive: true });
    if (init === 'slow' || init === 'broken') {
      copyFileSync(path.join(root, `cases/15-${init}.sql`), path.join(this.dir, `15-${init}.sql`));
    }
    this.env = {
      ...process.env,
      COMPOSE_PROJECT_NAME: path.basename(this.dir).toLowerCase(),
      COMPOSE_FILE: path.join(root, 'cases/compose.yaml'),
      PG: options.pg ?? '19.0',
      INIT: this.dir,
      CHECK: options.check,
      RESTART: options.restart ?? 'no',
      INTERVAL: options.interval ?? '1s',
      RETRIES: String(options.retries ?? 60),
      QUERY: options.query ?? 'SELECT count(*) FROM plans',
      START_PERIOD: options.startPeriod ?? '0s',
    };
  }

  async docker(...args: string[]): Promise<Result> {
    try {
      const { stdout, stderr } = await run('docker', args, { env: this.env });
      return { code: 0, out: (stdout + stderr).trim() };
    } catch (error) {
      const e = error as { code?: number; stdout?: string; stderr?: string };
      return { code: Number(e.code ?? 1), out: `${e.stdout ?? ''}${e.stderr ?? ''}`.trim() };
    }
  }

  /** Runs a command in the database container. */
  exec(command: string, env: Record<string, string> = {}) {
    const flags = Object.entries(env).flatMap(([key, value]) => ['-e', `${key}=${value}`]);
    return this.docker('compose', 'exec', '-T', ...flags, 'db', 'sh', '-c', command);
  }

  async inspect(service: string) {
    const id = (await this.docker('compose', 'ps', '-aq', service)).out;
    return JSON.parse((await this.docker('inspect', id)).out)[0];
  }

  async health(): Promise<string> {
    return (await this.inspect('db')).State.Health.Status;
  }

  async logs(service: string) {
    return (await this.docker('compose', 'logs', '--no-log-prefix', service)).out;
  }

  async until(done: () => Promise<boolean>, timeout: number) {
    const end = Date.now() + timeout;
    while (Date.now() < end) {
      if (await done()) return true;
      await sleep(100);
    }
    return false;
  }

  /** Starts both services. Compose holds the app back until the check passes. Then: what did the app get? */
  async firstQuery() {
    const up = await this.docker('compose', 'up', '-d', '--quiet-pull');
    if (up.code !== 0) return { started: false, code: up.code, out: up.out };
    const id = (await this.docker('compose', 'ps', '-aq', 'app')).out;
    const code = Number((await this.docker('wait', id)).out);
    return { started: true, code, out: await this.logs('app') };
  }

  async close() {
    await this.docker('compose', 'down', '-v', '-t', '1');
    rmSync(this.dir, { recursive: true, force: true });
  }

  async [Symbol.asyncDispose]() {
    await this.close();
  }
}
