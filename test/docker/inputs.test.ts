import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { setTimeout as sleep } from 'node:timers/promises';
import { checks } from '../../src/checks.ts';
import { Lab } from '../../src/lab.ts';

const lab = new Lab({ check: checks['seeded rows, TCP'] });
before(async () => assert.equal((await lab.firstQuery()).out, '2'));
after(() => lab.close());

// #region inputs
const own = '"$(hostname)"'; // the container's own address, which asks for the password
test('pg_isready exits 0 with a wrong user, database or password', async () => {
  const ready = (args: string) => lab.exec(`pg_isready -h ${args}`, { PGPASSWORD: 'wrong' });
  assert.equal((await ready(`${own} -U nobody -d app`)).code, 0);
  assert.equal((await ready(`${own} -U postgres -d nosuchdb`)).code, 0);
  assert.equal((await ready(`${own} -U postgres -d app`)).code, 0);
});

test('psql on 127.0.0.1 accepts a wrong password, on its own address it does not', async () => {
  const select = (host: string) =>
    lab.exec(`psql -h ${host} -U postgres -d app -Atc 'SELECT 1'`, { PGPASSWORD: 'wrong' });
  assert.equal((await select('127.0.0.1')).out, '1');
  assert.match((await select(own)).out, /password authentication failed/);
});
// #endregion

test('all six checks pass with the wrong password, socket or 127.0.0.1', async () => {
  for (const [name, check] of Object.entries(checks)) {
    assert.equal((await lab.exec(check, { PGPASSWORD: 'wrong' })).code, 0, name);
  }
});

test('pg_isready exits 0 when no connection is free', async () => {
  await lab.exec(
    `psql -U postgres -d app -c "CREATE ROLE web LOGIN PASSWORD 'web' CONNECTION LIMIT -1"`,
  );
  await lab.exec('psql -U postgres -c "ALTER SYSTEM SET max_connections = 8"');
  await lab.docker('compose', 'restart', 'db');
  await lab.until(async () => (await lab.exec(checks['SELECT 1, TCP'])).code === 0, 20_000);
  const hold = `for i in 1 2 3 4 5 6 7 8; do psql -h 127.0.0.1 -U web -d app -c 'SELECT pg_sleep(10)' & done; wait`;
  const held = lab.exec(hold);
  await sleep(2000);
  const ready = await lab.exec('pg_isready -h 127.0.0.1 -U web -d app');
  const select = await lab.exec("psql -h 127.0.0.1 -U web -d app -c 'SELECT 1'");
  assert.equal(ready.code, 0);
  assert.equal(select.code, 2);
  assert.match(select.out, /remaining connection slots are reserved/);
  await held;
});

test('pg_isready exits 2 with nothing listening and 3 with a bad option', async () => {
  assert.equal((await lab.exec('pg_isready -h 127.0.0.1 -p 5999')).code, 2);
  assert.equal((await lab.exec('pg_isready --no-such-option')).code, 3);
});
