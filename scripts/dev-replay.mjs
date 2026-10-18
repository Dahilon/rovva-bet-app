import { spawn } from 'node:child_process';
import path from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';

const frontendDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const backendDir = path.resolve(frontendDir, '..', 'rovva-bet-backend');
const backendPort = process.env.ROVVA_REPLAY_API_PORT || '8787';
const frontendPort = process.env.ROVVA_REPLAY_FRONTEND_PORT || '5173';
const backendUrl = `http://127.0.0.1:${backendPort}`;
const frontendUrl = `http://127.0.0.1:${frontendPort}/`;
let backend;
let frontend;
let shuttingDown = false;
let restarts = 0;
let restartTimer;

function scheduleBackendRestart(reason) {
  if (shuttingDown || restartTimer) return;
  restarts += 1;
  const seconds = Math.min(30, 2 ** Math.min(restarts - 1, 5));
  console.error(`[backend] ${reason}; frontend stays up; retrying in ${seconds}s (attempt ${restarts}).`);
  restartTimer = setTimeout(() => {
    restartTimer = null;
    startBackend();
  }, seconds * 1000);
}

function startBackend() {
  if (shuttingDown) return;
  console.log('[backend] starting recorded replay service');
  backend = spawn(process.execPath, ['--env-file-if-exists=.env', 'server/runReplay.js'], {
    cwd: backendDir,
    stdio: 'inherit',
    env: { ...process.env, ROVVA_AUTH_MODE: 'optional', ROVVA_SERVER_PORT: backendPort },
  });
  backend.on('error', (error) => scheduleBackendRestart(`failed to start: ${error.message}`));
  backend.on('exit', (code, signal) => {
    if (shuttingDown) return;
    scheduleBackendRestart(`exited (${signal ? `signal ${signal}` : `code ${code}`})`);
  });
}

function shutdown(code = 0, reason = 'Stopped by user.') {
  if (shuttingDown) return;
  shuttingDown = true;
  process.exitCode = code;
  clearTimeout(restartTimer);
  console.log(`\n${reason}`);
  const running = [frontend, backend].filter((child) => child && child.exitCode === null && child.signalCode === null);
  for (const child of running) child.kill('SIGTERM');
  const forceTimer = setTimeout(() => {
    for (const child of running) if (child.exitCode === null && child.signalCode === null) child.kill('SIGKILL');
  }, 5000);
  Promise.all(running.map((child) => new Promise((resolve) => child.once('exit', resolve))))
    .finally(() => clearTimeout(forceTimer));
}

process.on('SIGINT', () => shutdown());
process.on('SIGTERM', () => shutdown());

frontend = spawn(process.execPath, ['node_modules/vite/bin/vite.js', '--host', '127.0.0.1', '--port', frontendPort, '--strictPort'], {
  cwd: frontendDir,
  stdio: 'inherit',
  env: { ...process.env, VITE_API_BASE_URL: backendUrl, VITE_SUPABASE_URL: '', VITE_SUPABASE_ANON_KEY: '' },
});
frontend.on('error', (error) => shutdown(1, `[frontend] failed to start: ${error.message}`));
frontend.on('exit', (code, signal) => {
  if (!shuttingDown) shutdown(code || 1, `[frontend] exited (${signal ? `signal ${signal}` : `code ${code}`}); stopping replay backend.`);
});

startBackend();
console.log('[startup] waiting for replay API health…');
let readyLogged = false;
while (!shuttingDown) {
  try {
    const response = await fetch(`${backendUrl}/health`, { signal: AbortSignal.timeout(1500) });
    if (response.ok && !readyLogged) {
      readyLogged = true;
      console.log('\nRovva recorded replay is ready:');
      console.log(`  Frontend: ${frontendUrl}`);
      console.log(`  Backend:  ${backendUrl}/health`);
      console.log('The runner restarts a failed backend and keeps the frontend available. Press Ctrl+C to stop both.');
    }
  } catch {}
  await delay(500);
}
