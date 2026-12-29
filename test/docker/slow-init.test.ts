import assert from 'node:assert/strict';
import { test } from 'node:test';
import { checks } from '../../src/checks.ts';
import { Lab } from '../../src/lab.ts';

// #region early
test('pg_isready on the socket lets the app in while init runs', async () => {
  await using lab = new Lab({ check: checks['pg_isready, socket'], init: 'slow' });
  const app = await lab.firstQuery();
  assert.equal(app.code, 2);
  assert.match(app.out, /Connection refused/);
});

test('pg_isready over TCP holds the app until init is done', async () => {
  await using lab = new Lab({ check: checks['pg_isready, TCP'], init: 'slow' });
  const app = await lab.firstQuery();
  assert.equal(app.out, '2'); // both seeded plans
});
// #endregion

test('during init the two addresses give opposite answers', async () => {
  await using lab = new Lab({ check: checks['pg_isready, TCP'], init: 'slow' });
  await lab.docker('compose', 'up', '-d', '--quiet-pull', 'db');
  await lab.until(async () => (await lab.exec('pg_isready')).code === 0, 7000);
  const socket = await lab.exec('pg_isready -U postgres -d app');
  const tcp = await lab.exec('pg_isready -h 127.0.0.1 -U postgres -d app');
  assert.equal(socket.out, '/var/run/postgresql:5432 - accepting connections');
  assert.match(tcp.out, /^127\.0\.0\.1:5432 - no response/);
  assert.deepEqual([socket.code, tcp.code], [0, 2]);
});

test("the example in Docker's startup-order docs lets the app in early", async () => {
  // https://docs.docker.com/compose/how-tos/startup-order/, read 2026-12-29
  const options = { init: 'slow', interval: '10s', retries: 5, startPeriod: '30s' } as const;
  await using lab = new Lab({ check: 'pg_isready -U postgres -d app', ...options });
  assert.match((await lab.firstQuery()).out, /Connection refused/);
});

test('a table created early passes SELECT 1 FROM plans LIMIT 1 with no rows in it', async () => {
  const check = 'psql -U postgres -d app -c "SELECT 1 FROM plans LIMIT 1"';
  await using lab = new Lab({ check: checks['pg_isready, TCP'], init: 'slow' });
  const up = lab.docker('compose', 'up', '-d', '--quiet-pull', 'db');
  await up;
  const empty = await lab.until(async () => (await lab.exec(check)).code === 0, 7000);
  assert.ok(empty);
  assert.notEqual((await lab.exec(checks['seeded rows, socket'])).code, 0);
});

test('on a volume that already has data, the socket check is fine: init is skipped', async () => {
  await using lab = new Lab({ check: checks['pg_isready, socket'], init: 'slow' });
  await lab.docker('compose', 'up', '-d', '--quiet-pull', 'db');
  await lab.until(async () => (await lab.exec(checks['seeded rows, TCP'])).code === 0, 30_000);
  await lab.docker('compose', 'stop', 'db');
  assert.equal((await lab.firstQuery()).out, '2');
  assert.match(await lab.logs('db'), /Skipping initialization/);
});
