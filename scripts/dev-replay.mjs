import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
const frontend = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const backend = path.resolve(frontend, '..', 'rovva-bet-backend');
// Local replay needs neither PostgreSQL nor Supabase. Never overwrite .env files.
const children = [
  spawn(process.execPath, ['--env-file-if-exists=.env', 'server/runReplay.js'], { cwd: backend, stdio: 'inherit', env: { ...process.env, ROVVA_AUTH_MODE: 'optional', ROVVA_SERVER_PORT: '8787' } }),
  spawn(process.execPath, ['node_modules/vite/bin/vite.js', '--host', '127.0.0.1', '--port', '5173', '--strictPort'], { cwd: frontend, stdio: 'inherit', env: { ...process.env, VITE_API_BASE_URL: 'http://127.0.0.1:8787', VITE_SUPABASE_URL: '', VITE_SUPABASE_ANON_KEY: '' } }),
];
let stopping = false;
function stop(code = 0) {
  if (stopping) return;
  stopping = true;
  process.exitCode = code;
  for (const child of children) if (!child.killed) child.kill('SIGTERM');
}
for (const child of children) {
  child.on('error', error => { console.error(error.message); stop(1); });
  child.on('exit', code => stop(code || 0));
}
process.on('SIGINT', () => stop());
process.on('SIGTERM', () => stop());
