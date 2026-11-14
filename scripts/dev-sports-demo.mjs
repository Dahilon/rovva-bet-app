import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { setTimeout as delay } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';

const frontendDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const backendDir = path.resolve(frontendDir, '..', 'rovva-bet-backend');
const backendPort = process.env.ROVVA_SPORTS_DEMO_API_PORT || '8790';
const frontendPort = process.env.ROVVA_SPORTS_DEMO_FRONTEND_PORT || '5175';
const backendUrl = `http://127.0.0.1:${backendPort}`;
const storeFile = path.join(os.tmpdir(), `rovva-sports-demo-${randomUUID()}.json`);
let backend;
let frontend;
let shuttingDown = false;

function stop(code = 0, reason = 'Stopped by user.') {
  if (shuttingDown) return;
  shuttingDown = true;
  process.exitCode = code;
  console.log(`\n${reason}`);
  for (const child of [frontend, backend]) if (child && child.exitCode === null && child.signalCode === null) child.kill('SIGTERM');
}
process.on('SIGINT', () => stop());
process.on('SIGTERM', () => stop());

const backendArgs = [...(fs.existsSync(path.join(backendDir, '.env')) ? ['--env-file-if-exists=.env'] : []), 'server/index.js'];
backend = spawn(process.execPath, backendArgs, {
  cwd: backendDir,
  stdio: 'inherit',
  env: { ...process.env, NODE_ENV: 'development', ROVVA_DB_MODE: 'json', ROVVA_DEV_AUTH: '1', ROVVA_DEV_STORE: storeFile, ROVVA_SERVER_PORT: backendPort, ROVVA_ODDS_MODE: 'mock', ROVVA_SIMULATION: '', ROVVA_PAYMENT_SIMULATOR: '' },
});
backend.on('error', (error) => stop(1, `[backend] failed to start: ${error.message}`));
backend.on('exit', (code) => { if (!shuttingDown) stop(code || 1, '[backend] exited; stopping the frontend.'); });

frontend = spawn(process.execPath, [path.join(frontendDir, 'node_modules/vite/bin/vite.js'), '--host', '127.0.0.1', '--port', frontendPort, '--strictPort'], {
  cwd: frontendDir,
  stdio: 'inherit',
  env: { ...process.env, VITE_API_BASE_URL: backendUrl, VITE_SUPABASE_URL: '', VITE_SUPABASE_ANON_KEY: '' },
});
frontend.on('error', (error) => stop(1, `[frontend] failed to start: ${error.message}`));
frontend.on('exit', (code) => { if (!shuttingDown) stop(code || 1, '[frontend] exited; stopping the demo backend.'); });

console.log('[startup] starting isolated, synthetic-sports demo (JSON fake-money store; no PostgreSQL or provider calls)');
while (!shuttingDown) {
  try {
    const response = await fetch(`${backendUrl}/health`, { signal: AbortSignal.timeout(1000) });
    if (response.ok) {
      console.log('\nRovva synthetic sports demo is ready:');
      console.log(`  Frontend: http://127.0.0.1:${frontendPort}/sports`);
      console.log(`  Backend:  ${backendUrl}/health`);
      console.log('All sports-demo wallet and bet activity stays in a fresh temporary JSON store. Press Ctrl+C to stop both.');
      break;
    }
  } catch {}
  await delay(300);
}
