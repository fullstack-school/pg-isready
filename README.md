# pg-isready

[![ci](https://github.com/fullstack-school/pg-isready/actions/workflows/ci.yml/badge.svg)](https://github.com/fullstack-school/pg-isready/actions/workflows/ci.yml) [![Node 24.7+](https://img.shields.io/badge/node-24.7%2B-2f6f4f)](https://nodejs.org) [![Article](https://img.shields.io/badge/article-fullstack.school-2f6f4f)](https://fullstack.school/pg-isready/) [![Open in Codespaces](https://img.shields.io/badge/open_in-Codespaces-24292f?logo=github&logoColor=white)](https://codespaces.new/fullstack-school/pg-isready)

Six readiness checks for the official Postgres image, each timed against a slow init script and followed by the app's first query.

<!-- run compare -->
```console
$ npm run --silent report
REPORT
```

## What it shows

FINDINGS

## Run it

`npm test` checks the recorded results and needs no Docker:

<!-- run -->
```console
$ npm install
…
$ npm test
…
ℹ fail 0
…
```

With Docker running, `npm run test:docker` starts real containers and runs every claim.

## Use it in your project

Copy the healthcheck, and change the query to ask for the last thing your init scripts make:

<!-- include: compose.yaml#fixed -->
```yaml
```

If no init script matters to your app, `pg_isready -h 127.0.0.1` is enough. Keep the `-h`.

## How it works

| File | What it does |
|---|---|
| `compose.yaml` | The setup to copy |
| `src/checks.ts` | The six checks |
| `cases/` | A Compose file that takes any check, a slow init script and a broken one |
| `src/lab.ts` | Starts a new database with one check, and an app that queries it once |
| `scripts/measure.ts` | When each check first passed, and what the app got |
| `.github/workflows/docker.yml` | The tests, the timings, and the same checks on GitHub Actions service containers |
| `results/2026-12-29/` | The recorded run |

## What the tests prove

- `slow-init.test.ts`: the socket check lets the app in during init, and so does the example in Docker's startup-order docs. The TCP check waits. A `LIMIT 1` query passes on an empty table.
- `failed-init.test.ts`: after a failed init script and a restart, `pg_isready` and `SELECT 1` pass over TCP on a database with no seed. The query for seeded rows never does.
- `inputs.test.ts`: `pg_isready` exits 0 with a wrong user, database or password, and with no free connection. `psql -h 127.0.0.1` in the container accepts a wrong password.
- `fixed.test.ts`: the `compose.yaml` to copy hands the app a seeded database.

## Limits

GitHub's Linux runners only, and a small database: on a loaded machine every phase takes longer. The slow script is a `pg_sleep`, so the times show the order of events, not what your own seed costs. A healthcheck covers startup; your app still needs to reconnect when Postgres restarts later.

MIT licence. Questions and corrections: [open an issue](https://github.com/fullstack-school/pg-isready/issues).
