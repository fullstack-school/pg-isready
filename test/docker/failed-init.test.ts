import assert from 'node:assert/strict';
import { test } from 'node:test';
import { setTimeout as sleep } from 'node:timers/promises';
import { checks } from '../../src/checks.ts';
import { Lab } from '../../src/lab.ts';

// #region half
test('a failed init script comes back healthy after a restart', async () => {
  const check = checks['pg_isready, TCP'];
  await using lab = new Lab({ check, init: 'broken', restart: 'on-failure' });
  const app = await lab.firstQuery();
  assert.equal(await lab.health(), 'healthy');
  assert.equal(app.out, '0'); // the table is there, the seed never ran
});
// #endregion

test('SELECT 1 over TCP passes on the half-built database too', async () => {
  const check = checks['SELECT 1, TCP'];
  await using lab = new Lab({ check, init: 'broken', restart: 'on-failure' });
  assert.equal((await lab.firstQuery()).out, '0');
});

test('the check for seeded rows never passes on the half-built database', async () => {
  const check = checks['seeded rows, TCP'];
  await using lab = new Lab({ check, init: 'broken', restart: 'on-failure', retries: 10 });
  const app = await lab.firstQuery();
  assert.equal(app.started, false);
  assert.match(app.out, /unhealthy/);
  assert.match(await lab.logs('db'), /type "currency_code" does not exist/);
});

test('with no restart policy, the failed script stops the stack', async () => {
  await using lab = new Lab({ check: checks['pg_isready, TCP'], init: 'broken' });
  const app = await lab.firstQuery();
  assert.equal(app.started, false);
  await sleep(500);
  assert.equal((await lab.inspect('db')).State.ExitCode, 3);
});
