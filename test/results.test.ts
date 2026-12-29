import assert from 'node:assert/strict';
import { test } from 'node:test';
import { load, median, summary } from '../src/results.ts';

const rows = load('results/2026-12-29');
const slow = summary(rows.filter((r) => r.init === 'slow'));

test('with a slow init script, every check on the socket that asks for less than the seed is early', () => {
  for (const name of ['pg_isready, socket', 'SELECT 1, socket']) {
    const row = slow.find((r) => r.check === name);
    assert.equal(row?.runs, 10);
    assert.equal(row?.early, 10);
    assert.equal(row?.worked, 0);
  }
});

test('every check over TCP waited, and the first query worked', () => {
  const tcp = slow.filter((r) => r.check.endsWith('TCP'));
  assert.equal(tcp.length, 3);
  for (const row of tcp) assert.deepEqual([row.runs, row.early, row.worked], [10, 0, 10]);
});

test('median takes the middle value, or the mean of the middle two', () => {
  assert.equal(median([3, 1, 2]), 2);
  assert.equal(median([4, 1, 2, 3]), 2.5);
});
