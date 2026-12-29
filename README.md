# pg-isready

[![ci](https://github.com/fullstack-school/pg-isready/actions/workflows/ci.yml/badge.svg)](https://github.com/fullstack-school/pg-isready/actions/workflows/ci.yml) [![Node 24.7+](https://img.shields.io/badge/node-24.7%2B-2f6f4f)](https://nodejs.org) [![Article](https://img.shields.io/badge/article-fullstack.school-2f6f4f)](https://fullstack.school/pg-isready/) [![Open in Codespaces](https://img.shields.io/badge/open_in-Codespaces-24292f?logo=github&logoColor=white)](https://codespaces.new/fullstack-school/pg-isready)

Six readiness checks for the official Postgres image, each timed against a slow init script and followed by the app's first query.

<!-- run compare -->
```console
$ npm run --silent report
| Init script sleeps 8 s | Healthy at | Real server up at | Healthy early | First query worked |
|---|---|---|---|---|
| pg_isready, socket | 1.2 s | 9.2 s | 10 of 10 | 0 of 10 |
| pg_isready, TCP | 9.6 s | 9.2 s | 0 of 10 | 10 of 10 |
| SELECT 1, socket | 1.1 s | 9.2 s | 10 of 10 | 0 of 10 |
| SELECT 1, TCP | 9.6 s | 9.2 s | 0 of 10 | 10 of 10 |
| seeded rows, socket | 9.6 s | 9.2 s | 0 of 10 | 10 of 10 |
| seeded rows, TCP | 9.6 s | 9.2 s | 0 of 10 | 10 of 10 |
| No init scripts | Healthy at | Real server up at | Healthy early | First query worked |
|---|---|---|---|---|
| pg_isready, socket | 1.2 s | 1.0 s | 0 of 20 | 20 of 20 |
| pg_isready, TCP | 1.1 s | 0.9 s | 0 of 20 | 20 of 20 |
```

## What it shows

Measured on 29 December 2026 on GitHub's `ubuntu-24.04` runners in [run 52539893153](https://github.com/fullstack-school/pg-isready/actions/runs/52539893153), on Postgres 19.0 and 18.7. The article is [pg_isready says yes while your init scripts are still running](https://fullstack.school/pg-isready/).

- On a first start the image runs your init scripts on a temporary server that listens on the Unix socket only. `pg_isready` with no `-h` passes there, about 8 seconds early with an 8-second script.
- Over TCP every check waited. After a failed init script and a restart, though, `pg_isready -h 127.0.0.1` passes on a half-built database.
- A GitHub Actions service container does the same: with a slow init script, the bare `pg_isready` from GitHub's docs let the job start too early.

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
db:
  image: postgres:19.0
  environment:
    POSTGRES_PASSWORD: secret
    POSTGRES_DB: app
  volumes:
    - ./db/init:/docker-entrypoint-initdb.d:ro
  healthcheck:
    test: >-
      psql -h 127.0.0.1 -U postgres -d app
      -c 'SELECT 1/count(*) FROM plans'
    interval: 2s
    timeout: 3s
    retries: 30
    start_period: 60s
    start_interval: 1s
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

- `slow-init.test.ts`: during init `pg_isready` says yes on the socket and gets no response over TCP. The socket check lets the app in during init, and so does the example in Docker's startup-order docs. The TCP check waits. A `LIMIT 1` query passes on an empty table.
- `failed-init.test.ts`: after a failed init script and a restart, `pg_isready` and `SELECT 1` pass over TCP on a database with no seed. The query for seeded rows never does.
- `inputs.test.ts`: `pg_isready` exits 0 with a wrong user, database or password, and with no free connection. `psql -h 127.0.0.1` in the container accepts a wrong password.
- `fixed.test.ts`: the `compose.yaml` to copy hands the app a seeded database.

## Limits

GitHub's Linux runners only, and a small database: on a loaded machine every phase takes longer. The slow script is a `pg_sleep`, so the times show the order of events, not what your own seed costs. A healthcheck covers startup; your app still needs to reconnect when Postgres restarts later.

MIT licence. Questions and corrections: [open an issue](https://github.com/fullstack-school/pg-isready/issues).
