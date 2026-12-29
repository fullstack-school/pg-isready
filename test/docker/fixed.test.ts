import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import path from 'node:path';
import { test } from 'node:test';

test('the compose.yaml to copy hands the app a seeded database', () => {
  const cwd = path.resolve(import.meta.dirname, '../..');
  const docker = (...args: string[]) =>
    execFileSync('docker', ['compose', ...args], { cwd, encoding: 'utf8' });
  try {
    docker('up', '-d', '--quiet-pull');
    const id = docker('ps', '-aq', 'app').trim();
    assert.equal(execFileSync('docker', ['wait', id], { encoding: 'utf8' }).trim(), '0');
    assert.equal(docker('logs', '--no-log-prefix', 'app').trim(), '2');
  } finally {
    docker('down', '-v', '-t', '1');
  }
});
