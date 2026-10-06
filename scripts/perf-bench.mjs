// Throttled-network benchmark: node scripts/perf-bench.mjs [fast3g|slow3g]
// Builds nothing: run `npm run build` first and keep the backend running at the API base URL (default 127.0.0.1:8787).
// Serves dist with `vite preview`, drives headless Chrome over the DevTools protocol with network + 4x CPU throttling,
// and reports bytes transferred, requests and time to content/chart for a cold and a repeat visit.
import { spawn } from 'node:child_process';

const CHROME = process.env.CHROME_PATH || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const PROFILES = {
  fast3g: { latency: 562, downloadThroughput: (1.6 * 1024 * 1024) / 8, uploadThroughput: (750 * 1024) / 8 },
  slow3g: { latency: 2000, downloadThroughput: (400 * 1024) / 8, uploadThroughput: (400 * 1024) / 8 },
};
const profileName = process.argv[2] || 'fast3g';
const profile = PROFILES[profileName];
if (!profile) { console.error(`Unknown profile ${profileName}`); process.exit(2); }
const API = process.env.VITE_API_BASE_URL || 'http://127.0.0.1:8787';
const PREVIEW_PORT = 4199;
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const preview = spawn('npx', ['vite', 'preview', '--host', '127.0.0.1', '--port', String(PREVIEW_PORT), '--strictPort'], { stdio: 'ignore' });
const chrome = spawn(CHROME, ['--headless=new', '--no-sandbox', '--disable-gpu', '--user-data-dir=/tmp/rovva-perf-chrome', '--remote-debugging-port=9444', '--window-size=412,900', 'about:blank'], { stdio: 'ignore' });
const cleanup = () => { preview.kill(); chrome.kill(); };
process.on('exit', cleanup);

async function waitFor(url) { for (let i = 0; i < 40; i++) { try { await fetch(url); return; } catch { await sleep(300); } } throw new Error(`${url} not reachable`); }
await waitFor(`http://127.0.0.1:${PREVIEW_PORT}/`);
await waitFor('http://127.0.0.1:9444/json');
const eventId = (await (await fetch(`${API}/api/events`)).json()).events?.[0]?.id;
if (!eventId) throw new Error('Backend returned no events; start it first.');

const tab = (await (await fetch('http://127.0.0.1:9444/json')).json()).find((item) => item.type === 'page');
const ws = new WebSocket(tab.webSocketDebuggerUrl);
await new Promise((resolve) => { ws.onopen = resolve; });
let nextId = 0; const waiting = new Map(); const listeners = [];
ws.onmessage = (message) => { const data = JSON.parse(message.data); if (data.id) waiting.get(data.id)?.(data); else listeners.forEach((fn) => fn(data)); };
const send = (method, params = {}) => new Promise((resolve) => { const id = ++nextId; waiting.set(id, resolve); ws.send(JSON.stringify({ id, method, params })); });
const evaluate = async (expression) => (await send('Runtime.evaluate', { expression, returnByValue: true })).result?.result?.value;

await send('Network.enable'); await send('Page.enable'); await send('Runtime.enable');
await send('Emulation.setDeviceMetricsOverride', { width: 412, height: 900, deviceScaleFactor: 2, mobile: true });
await send('Emulation.setCPUThrottlingRate', { rate: 4 });
let transferred = 0; let requests = 0; let inFlight = 0; let lastActivity = Date.now();
const urlById = new Map(); let byUrl = new Map();
listeners.push((event) => {
  if (event.method === 'Network.requestWillBeSent') { urlById.set(event.params.requestId, event.params.request.url); requests += 1; inFlight += 1; lastActivity = Date.now(); }
  if (event.method === 'Network.loadingFinished') { const bytes = event.params.encodedDataLength || 0; transferred += bytes; const key = (urlById.get(event.params.requestId) || '?').replace(/^https?:\/\/[^/]+/, '').split('?')[0].replace(/(\/event\/)[^/]+/, '$1:id').slice(0, 60); const entry = byUrl.get(key) || { kb: 0, n: 0 }; entry.kb += bytes / 1024; entry.n += 1; byUrl.set(key, entry); inFlight -= 1; lastActivity = Date.now(); }
  if (event.method === 'Network.loadingFailed') { inFlight -= 1; lastActivity = Date.now(); }
});

async function visit(label, url, readyExpression) {
  transferred = 0; requests = 0; inFlight = 0; lastActivity = Date.now(); byUrl = new Map();
  await send('Network.emulateNetworkConditions', { offline: false, ...profile });
  const started = Date.now();
  await send('Page.navigate', { url });
  let readyAt = null;
  while (Date.now() - started < 60_000) {
    if (await evaluate(readyExpression)) { readyAt = Date.now() - started; break; }
    await sleep(100);
  }
  // Wait for the network to go quiet (or 8 s, since the app also polls) so the byte count covers the data, logos and lazy chunks the visit pulled in.
  const settleFrom = Date.now();
  while (Date.now() - settleFrom < 8000 && (inFlight > 0 || Date.now() - lastActivity < 2500)) await sleep(200);
  const top = [...byUrl.entries()].sort((a, b) => b[1].kb - a[1].kb).slice(0, 4).map(([url, v]) => `${url} ${v.kb.toFixed(0)}kB×${v.n}`).join('  |  ');
  console.log(`\n${label}\n  heaviest: ${top}`);
  return { label, ready: readyAt === null ? 'timeout' : `${(readyAt / 1000).toFixed(1)} s`, transferredKb: (transferred / 1024).toFixed(0), requests };
}

const base = `http://127.0.0.1:${PREVIEW_PORT}`;
const homeReady = `document.querySelector('#app')?.children.length > 0 && document.querySelector('#app').innerText.length > 200`;
const chartReady = `document.querySelectorAll('[data-probability-chart] canvas').length > 0`;
await send('Page.addScriptToEvaluateOnNewDocument', { source: "try { localStorage.setItem('rovva-show-event-graphs', 'true'); } catch {}" });
// A cold visit starts from wiped site data (HTTP cache, service worker, cache storage); a repeat visit reuses what the cold one saved.
const coldStart = async () => { await send('Storage.clearDataForOrigin', { origin: base, storageTypes: 'all' }); await send('Network.clearBrowserCache'); };
const matchUrl = `${base}/event/${encodeURIComponent(eventId)}`;
const rows = [];
await coldStart();
rows.push(await visit('Home, first visit', `${base}/`, homeReady));
await sleep(2000); // let the service worker finish installing
rows.push(await visit('Home, repeat visit', `${base}/`, homeReady));
await coldStart();
rows.push(await visit('Match page + graph, first visit', matchUrl, chartReady));
await sleep(2000);
rows.push(await visit('Match page + graph, repeat visit', matchUrl, chartReady));

console.log(`\nProfile: ${profileName} (${(profile.downloadThroughput * 8 / 1024 / 1024).toFixed(1)} Mbps down, ${profile.latency} ms latency), 4x CPU slowdown, 412 px viewport\n`);
console.table(rows);
process.exit(0);
