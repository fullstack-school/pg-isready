/** The readiness checks under test, each run inside the database container by Docker's healthcheck. */
// #region checks
export const checks = {
  'pg_isready, socket': 'pg_isready -U postgres -d app',
  'pg_isready, TCP': 'pg_isready -h 127.0.0.1 -U postgres -d app',
  'SELECT 1, socket': "psql -U postgres -d app -c 'SELECT 1'",
  'SELECT 1, TCP': "psql -h 127.0.0.1 -U postgres -d app -c 'SELECT 1'",
  'seeded rows, socket': "psql -U postgres -d app -c 'SELECT 1/count(*) FROM plans'",
  'seeded rows, TCP': "psql -h 127.0.0.1 -U postgres -d app -c 'SELECT 1/count(*) FROM plans'",
};
// #endregion
export type CheckName = keyof typeof checks;
export const images = ['19.0', '18.7'];
