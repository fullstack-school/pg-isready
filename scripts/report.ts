import { load, summary } from '../src/results.ts';

const s = (ms: number) => `${(ms / 1000).toFixed(1)} s`;
for (const init of ['slow', 'none']) {
  const title = init === 'slow' ? 'Init script sleeps 8 s' : 'No init scripts';
  console.log(`| ${title} | Healthy at | Real server up at | Healthy early | First query worked |`);
  console.log('|---|---|---|---|---|');
  for (const r of summary(load('results/2026-12-29').filter((row) => row.init === init))) {
    const cells = [r.check, s(r.healthyMs), s(r.realServerMs)];
    console.log(`| ${cells.join(' | ')} | ${r.early} of ${r.runs} | ${r.worked} of ${r.runs} |`);
  }
}
