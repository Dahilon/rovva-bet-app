import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const frontendDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const backendDir = path.resolve(frontendDir, '..', 'rovva-bet-backend');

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
  return [ ...(fs.existsSync(path.join(backendDir, '.env')) ? ['--env-file-if-exists=.env'] : []), script ];
}

const localSupabase = readLocalSupabaseEnvironment();
run('docker', ['compose', '-f', path.join(backendDir, 'docker-compose.yml'), 'up', '-d'], backendDir, 'database');
run(process.execPath, backendNodeArgs('server/migrate.js'), backendDir, 'migrate');

const sharedEnv = { ...process.env, SUPABASE_URL: localSupabase.url, SUPABASE_ANON_KEY: localSupabase.anonKey };
const children = [
  spawn(process.execPath, backendNodeArgs('server/index.js'), { cwd: backendDir, stdio: 'inherit', env: sharedEnv }),
  spawn(process.execPath, [path.join(frontendDir, 'node_modules/vite/bin/vite.js'), '--host', '127.0.0.1'], {
    cwd: frontendDir,
    stdio: 'inherit',
    env: { ...sharedEnv, VITE_SUPABASE_URL: localSupabase.url, VITE_SUPABASE_ANON_KEY: localSupabase.anonKey },
  }),
];

let shuttingDown = false;
function shutdown(code = 0) {
  if (shuttingDown) return;
  shuttingDown = true;
  for (const child of children) child.kill('SIGTERM');
  setTimeout(() => process.exit(code), 250);
}

for (const child of children) child.on('exit', (code) => {
  if (!shuttingDown && code !== 0) shutdown(code || 1);
});
process.on('SIGINT', () => shutdown());
process.on('SIGTERM', () => shutdown());

console.log('\nRovva is running:');
console.log('  Frontend: http://127.0.0.1:5173/');
console.log('  Backend:  http://127.0.0.1:8787/health');
console.log(`  Supabase: ${localSupabase.url}`);
console.log('Press Ctrl+C to stop the frontend and backend. PostgreSQL and Supabase stay running.');
