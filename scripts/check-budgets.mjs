// Fails when the built app grows past its first-load budgets. Run after `npm run build`.
// Budgets come from docs/LOW_DATA_PERFORMANCE_PLAN.md. Sizes are gzip level 9 (an approximation of
// what brotli/gzip hosting sends). Lazy chunks (chart, auth SDK) are reported but not counted as first load.
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

const dist = path.resolve('dist');
// Budgets are a ratchet just above today's size so regressions fail; lower them as Phases 2-3 land.
// Targets from the plan: JS <= 60 kB, total first screen <= 150 kB including data.
const BUDGETS = { firstLoadJsKb: 88, firstLoadCssKb: 47, firstLoadTotalKb: 133 };

const html = fs.readFileSync(path.join(dist, 'index.html'), 'utf8');
const gz = (file) => zlib.gzipSync(fs.readFileSync(path.join(dist, file.replace(/^\//, ''))), { level: 9 }).length / 1024;
const referenced = [...html.matchAll(/(?:src|href)="(\/assets\/[^"]+)"/g)].map((match) => match[1]);
const first = { js: 0, css: 0 };
for (const file of referenced) {
  if (file.endsWith('.js')) first.js += gz(file);
  if (file.endsWith('.css')) first.css += gz(file);
}
// Statically imported chunks are discovered from the entry's own `import` lines; the entry may also modulepreload them.
const entry = referenced.find((file) => file.endsWith('.js'));
if (entry) {
  const source = fs.readFileSync(path.join(dist, entry.replace(/^\//, '')), 'utf8');
  const head = source.slice(0, 4000);
  for (const [, chunk] of head.matchAll(/from"\.\/([^"]+\.js)"/g)) first.js += gz(`/assets/${chunk}`);
}
const lazy = fs.readdirSync(path.join(dist, 'assets')).filter((file) => file.endsWith('.js') && !referenced.includes(`/assets/${file}`));
const report = [
  ['first-load JS', first.js, BUDGETS.firstLoadJsKb],
  ['first-load CSS', first.css, BUDGETS.firstLoadCssKb],
  ['first-load total', first.js + first.css, BUDGETS.firstLoadTotalKb],
];
let failed = false;
for (const [name, size, budget] of report) {
  const ok = size <= budget;
  failed ||= !ok;
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}: ${size.toFixed(1)} kB (budget ${budget} kB)`);
}
for (const file of lazy) console.log(`     lazy ${file}: ${gz(`/assets/${file}`).toFixed(1)} kB`);
process.exit(failed ? 1 : 0);
