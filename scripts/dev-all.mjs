import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';

const frontendDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const backendDir = path.resolve(frontendDir, '..', 'rovva-bet-backend');
const frontendUrl = 'http://127.0.0.1:5173/';
const backendUrl = 'http://127.0.0.1:8787';

function run(command, args, cwd, label) {
  console.log(`[${label}] ${command} ${args.join(' ')}`);
  const result = spawnSync(command, args, { cwd, stdio: 'inherit' });
  if (result.error) throw result.error;
  if (result.status !== 0) process.exit(result.status || 1);
}

function readLocalSupabaseEnvironment() {
  const cli = path.join(frontendDir, 'node_modules/.bin/supabase');
  console.log('[supabase] starting local services');
  const start = spawnSync(cli, ['start'], { cwd: frontendDir, encoding: 'utf8' });
  if (start.error) throw start.error;
  if (start.status !== 0) {
    if (start.stderr) process.stderr.write(start.stderr);
    process.exit(start.status || 1);
  }
  const result = spawnSync(cli, ['status', '-o', 'env'], { cwd: frontendDir, encoding: 'utf8' });
  if (result.error) throw result.error;
  if (result.status !== 0) throw new Error('Could not read the local Supabase environment.');
  const values = {};
  for (const line of result.stdout.split(/\r?\n/)) {
    const match = line.match(/^([A-Z0-9_]+)=(.*)$/);
    if (!match) continue;
    let value = match[2].trim();
    if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) value = value.slice(1, -1);
    values[match[1]] = value;
  }
  if (!values.API_URL || !values.ANON_KEY) throw new Error('Local Supabase did not return API_URL and ANON_KEY.');
  return { url: values.API_URL, anonKey: values.ANON_KEY };
}

function backendNodeArgs(script) {
  return [...(fs.existsSync(path.join(backendDir, '.env')) ? ['--env-file-if-exists=.env'] : []), script];
}

const localSupabase = readLocalSupabaseEnvironment();
run('docker', ['compose', '-f', path.join(backendDir, 'docker-compose.yml'), 'up', '-d', '--wait', '--wait-timeout', '60'], backendDir, 'database');
run(process.execPath, backendNodeArgs('server/migrate.js'), backendDir, 'migrate');

const sharedEnv = { ...process.env, SUPABASE_URL: localSupabase.url, SUPABASE_ANON_KEY: localSupabase.anonKey, ROVVA_DEV_AUTH: '1' };
let shuttingDown = false;
let frontend = null;
let backend = null;
let backendRestartTimer = null;
let backendStableTimer = null;
let backendRestarts = 0;

function scheduleBackendRestart(reason) {
  if (shuttingDown || backendRestartTimer) return;
  backendRestarts += 1;
  const seconds = Math.min(30, 2 ** Math.min(backendRestarts - 1, 5));
  console.error(`[backend] ${reason}; frontend stays up; retrying in ${seconds}s (attempt ${backendRestarts}).`);
  backendRestartTimer = setTimeout(() => {
    backendRestartTimer = null;
    spawnBackend();
  }, seconds * 1000);
}

function spawnBackend() {
  if (shuttingDown) return;
  console.log(`[backend] starting API at ${backendUrl}`);
  backend = spawn(process.execPath, backendNodeArgs('server/index.js'), {
    cwd: backendDir,
    stdio: 'inherit',
    env: { ...sharedEnv, ROVVA_SERVER_PORT: '8787' },
  });
  backend.on('error', (error) => {
    scheduleBackendRestart(`failed to start: ${error.message}`);
  });
  backend.on('exit', (code, signal) => {
    if (shuttingDown) return;
    scheduleBackendRestart(`exited (${signal ? `signal ${signal}` : `code ${code}`})`);
  });
}

function shutdown(code = 0, reason = 'Stopped by user.') {
  if (shuttingDown) return;
  shuttingDown = true;
  process.exitCode = code;
  clearTimeout(backendRestartTimer);
  clearTimeout(backendStableTimer);
  console.log(`\n${reason}`);
  const running = [frontend, backend].filter((child) => child && child.exitCode === null && child.signalCode === null);
  for (const child of running) child.kill('SIGTERM');
  const forceTimer = setTimeout(() => {
    for (const child of running) if (child.exitCode === null && child.signalCode === null) child.kill('SIGKILL');
  }, 5000);
  Promise.all(running.map((child) => new Promise((resolve) => child.once('exit', resolve))))
    .finally(() => clearTimeout(forceTimer));
}

process.on('SIGINT', () => shutdown(0));
process.on('SIGTERM', () => shutdown(0));

frontend = spawn(process.execPath, [path.join(frontendDir, 'node_modules/vite/bin/vite.js'), '--host', '127.0.0.1', '--port', '5173', '--strictPort'], {
  cwd: frontendDir,
  stdio: 'inherit',
  env: {
    ...sharedEnv,
    VITE_API_BASE_URL: backendUrl,
    VITE_SUPABASE_URL: localSupabase.url,
    VITE_SUPABASE_ANON_KEY: localSupabase.anonKey,
  },
});
frontend.on('error', (error) => shutdown(1, `[frontend] failed to start: ${error.message}`));
frontend.on('exit', (code, signal) => {
  if (!shuttingDown) shutdown(code || 1, `[frontend] exited (${signal ? `signal ${signal}` : `code ${code}`}); stopping the backend.`);
});

spawnBackend();
console.log('[startup] waiting for backend health before reporting the app ready…');
let readyLogged = false;
while (!shuttingDown) {
  try {
    const response = await fetch(`${backendUrl}/health`, { signal: AbortSignal.timeout(1500) });
    if (response.ok) {
      if (backendRestarts && !backendStableTimer) {
        backendStableTimer = setTimeout(() => {
          backendRestarts = 0;
          backendStableTimer = null;
        }, 60_000);
      }
      if (!readyLogged) {
        readyLogged = true;
        console.log('\nRovva is ready:');
        console.log(`  Frontend: ${frontendUrl}`);
        console.log(`  Backend:  ${backendUrl}/health`);
        console.log(`  Supabase: ${localSupabase.url}`);
        console.log('The runner restarts a failed backend and leaves the frontend available. Press Ctrl+C to stop both; PostgreSQL and Supabase stay running.');
      }
    }
  } catch {}
  await delay(500);
}
