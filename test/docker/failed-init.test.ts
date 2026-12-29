import assert from 'node:assert/strict';
import { test } from 'node:test';
import { setTimeout as sleep } from 'node:timers/promises';
import { checks } from '../../src/checks.ts';
import { Lab } from '../../src/lab.ts';

/** Starts the database alone with a broken init script, until Docker has restarted it. */
async function afterRestart(check: string) {
  const lab = new Lab({ check, init: 'broken', restart: 'on-failure', retries: 10 });
  await lab.docker('compose', 'up', '-d', '--quiet-pull', 'db');
  await lab.until(async () => (await lab.logs('db')).includes('Skipping initialization'), 20_000);
  return lab;
}

// #region half
test('a failed init script comes back healthy after a restart', async () => {
  await using lab = await afterRestart(checks['pg_isready, TCP']);
  assert.ok(await lab.until(async () => (await lab.health()) === 'healthy', 10_000));
  const app = await lab.firstQuery();
  assert.equal(app.out, '0'); // the table is there, the seed never ran
});
// #endregion

test('SELECT 1 over TCP passes on the half-built database too', async () => {
  await using lab = await afterRestart(checks['SELECT 1, TCP']);
  assert.ok(await lab.until(async () => (await lab.health()) === 'healthy', 10_000));
  assert.equal((await lab.exec(checks['pg_isready, socket'])).code, 0);
  assert.equal((await lab.firstQuery()).out, '0');
});

test('the check for seeded rows never passes on the half-built database', async () => {
  await using lab = await afterRestart(checks['seeded rows, TCP']);
  assert.ok(await lab.until(async () => (await lab.health()) === 'unhealthy', 25_000));
  assert.equal((await lab.exec(checks['pg_isready, TCP'])).code, 0); // the server itself is up
  assert.equal((await lab.firstQuery()).started, false);
  assert.match(await lab.logs('db'), /type "currency_code" does not exist/);
});

test('with no restart policy, the failed script stops the stack', async () => {
  await using lab = new Lab({ check: checks['pg_isready, TCP'], init: 'broken' });
  const app = await lab.firstQuery();
  assert.equal(app.started, false);
  await sleep(500);
  assert.equal((await lab.inspect('db')).State.ExitCode, 3);
});
