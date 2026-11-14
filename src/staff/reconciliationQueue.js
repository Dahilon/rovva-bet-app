import './paymentInvestigation.css';
import './reconciliationQueue.css';
import { getReconciliationQueue, setDevelopmentUserId } from '../api/client.js';
import { getAuthSession, signOut, subscribeToAuthChanges } from '../auth/supabase.js';
import { queueMarkup } from './reconciliationQueueView.js';

document.title = 'Reconciliation queue · Rovva Operations';
document.querySelector('#app').innerHTML = `<div class="operations"><header><a class="brand" href="/staff/reconciliation">Rovva <span>Operations</span></a><button id="staff-signout">Sign out</button></header><main><p class="eyebrow">Test records · Staff only</p><h1>Reconciliation queue</h1><p class="intro">Find cases needing investigation. Closing a case does not settle a payment.</p><nav><a href="/staff/payments">Find payment by reference</a></nav><form id="queue-filters" class="queue-filters"><label>Status<select name="status"><option value="open">Open</option><option value="resolved">Resolved</option><option value="dismissed">Dismissed</option></select></label><label>Ownership<select name="assignee"><option value="">All</option><option value="me">Mine</option><option value="unassigned">Unassigned</option></select></label><label>Reason<select name="kind"><option value="">All reasons</option>${['reversal','refund','amount_mismatch','currency_mismatch','unknown_reference','shortfall','manual_review'].map(k => `<option value="${k}">${k.replaceAll('_',' ')}</option>`).join('')}</select></label><label>Provider<select name="provider"><option value="">All providers</option><option value="chapa">Chapa</option></select></label><label>Direction<select name="direction"><option value="">All</option><option value="deposit">Deposit</option><option value="withdrawal">Withdrawal</option></select></label><label>Minimum age<select name="minAgeHours"><option value="0">Any age</option><option value="24">24 hours</option><option value="72">72 hours</option><option value="168">7 days</option></select></label><button type="submit">Apply / refresh</button><button type="button" id="queue-reset">Clear filters</button></form><p id="queue-feedback" role="status" aria-live="polite">Checking staff session…</p><section id="queue-results" aria-label="Reconciliation cases" aria-busy="false"></section><div class="queue-navigation"><button id="queue-back" hidden>Previous page</button><button id="queue-next" hidden>Next page</button></div><p class="muted">Local evidence only. No independent bank reconciliation or provider settlement is established by this queue.</p></main></div>`;
const form = document.querySelector('#queue-filters');
const output = document.querySelector('#queue-results');
const feedback = document.querySelector('#queue-feedback');
const next = document.querySelector('#queue-next'); const back = document.querySelector('#queue-back');
let generation = 0; let controller; let pages = [null]; let page = 0; let nextCursor = null;
const initial = new URLSearchParams(location.search);
for (const field of form.querySelectorAll('select')) if (initial.has(field.name) && [...field.options].some(o => o.value === initial.get(field.name))) field.value = initial.get(field.name);
function clear() { generation++; controller?.abort(); output.replaceChildren(); output.setAttribute('aria-busy', 'false'); next.hidden = true; back.hidden = true; nextCursor = null; }
function params() { const p = new URLSearchParams(); for (const [key, value] of new FormData(form)) if (value) p.set(key, value); return p; }
async function load(reset = false) {
  clear(); const attempt = generation;
  if (reset) { pages = [null]; page = 0; }
  const query = params(); history.replaceState(null, '', `${location.pathname}?${query}`);
  if (pages[page]) query.set('cursor', pages[page]);
  controller = new AbortController(); output.setAttribute('aria-busy', 'true'); feedback.textContent = 'Loading cases…';
  try {
    const data = await getReconciliationQueue(query, controller.signal);
    if (attempt !== generation) return;
    output.innerHTML = queueMarkup(data); nextCursor = data.nextCursor;
    next.hidden = !data.hasMore; back.hidden = page === 0;
    feedback.textContent = data.items.length ? 'Cases loaded. Oldest first.' : 'No cases match these filters. This does not prove funds reconciled.';
  } catch (error) {
    if (attempt !== generation) return;
    feedback.textContent = error.status === 401 ? 'Sign in to Rovva, then return to this page.' : error.status === 403 ? 'Your account does not have staff access.' : error.status === 503 ? 'PostgreSQL evidence storage is unavailable.' : `${error.message} Apply / refresh to retry.`;
    back.hidden = page === 0;
  } finally { if (attempt === generation) output.setAttribute('aria-busy', 'false'); }
}
form.addEventListener('submit', event => { event.preventDefault(); load(true); });
document.querySelector('#queue-reset').addEventListener('click', () => { form.reset(); load(true); });
next.addEventListener('click', () => { if (!nextCursor) return; pages[++page] = nextCursor; load(); });
back.addEventListener('click', () => { if (page > 0) { page--; load(); } });
document.querySelector('#staff-signout').addEventListener('click', async () => {
  clear(); pages = [null]; page = 0; setDevelopmentUserId(null);
  try { await signOut(); feedback.textContent = 'Signed out.'; } catch { feedback.textContent = 'Sign-out failed. Queue content cleared.'; }
});
async function start() {
  let owner = (await getAuthSession())?.user?.id || null;
  await subscribeToAuthChanges(session => { const id = session?.user?.id || null; if (id !== owner) { clear(); pages = [null]; page = 0; feedback.textContent = 'Account changed. Apply / refresh to load authorized cases.'; } owner = id; });
  await load(true);
}
start().catch(() => { clear(); feedback.textContent = 'Unable to check your session. Sign in again.'; });
window.addEventListener('pagehide', clear);
