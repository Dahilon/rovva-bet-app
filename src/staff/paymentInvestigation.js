import './paymentInvestigation.css';
import { getPaymentInvestigation, setDevelopmentUserId, submitReconciliationCaseAction } from '../api/client.js';
import { getAuthSession, signOut, subscribeToAuthChanges } from '../auth/supabase.js';
import { investigationMarkup } from './paymentInvestigationView.js';

document.title = 'Payment investigations · Rovva Operations';
const app = document.querySelector('#app');
app.innerHTML = `<div class="operations"><header><a class="brand" href="/">Rovva <span>Operations</span></a><button type="button" id="staff-signout">Sign out</button></header><main><p class="eyebrow">Payment evidence</p><h1>Follow the money.</h1><p class="intro">Find a deposit or withdrawal by its exact reference. Review its recorded history and unresolved issues.</p><form id="payment-search"><label for="payment-reference">Payment reference</label><div><input id="payment-reference" name="reference" maxlength="180" required autocomplete="off" spellcheck="false" placeholder="Rovva or provider reference"><button type="submit">Find payment</button></div><p class="muted">Staff access required. Sign in through <a href="/">Rovva</a> using your assigned staff account.</p></form><p id="payment-feedback" role="status" aria-live="polite">Ready to look up a payment.</p><div id="payment-evidence" aria-busy="false"></div></main></div>`;
const output = app.querySelector('#payment-evidence');
const queueLink = document.createElement('a'); queueLink.href = '/staff/reconciliation'; queueLink.textContent = '← Reconciliation queue'; app.querySelector('main').prepend(queueLink);
const feedback = app.querySelector('#payment-feedback');
const button = app.querySelector('[type=submit]');
const retryButton = document.createElement('button'); retryButton.type = 'button'; retryButton.textContent = 'Retry pending case action'; retryButton.hidden = true; feedback.after(retryButton);
let generation = 0; let controller; let data = null; let filter = 'all';
let pendingAction = null; let actionBusy = false;
function clear() { generation++; controller?.abort(); pendingAction = null; actionBusy = false; retryButton.hidden = true; data = null; output.replaceChildren(); output.setAttribute('aria-busy', 'false'); button.disabled = false; }
app.querySelector('form').addEventListener('submit', async event => {
  event.preventDefault(); clear(); const attempt = generation;
  const reference = app.querySelector('input').value.trim();
  if (!reference) return;
  controller = new AbortController(); button.disabled = true;
  output.setAttribute('aria-busy', 'true'); feedback.textContent = 'Loading payment evidence…';
  try {
    const payload = await getPaymentInvestigation(reference, AbortSignal.any([controller.signal, AbortSignal.timeout(15000)]));
    if (attempt !== generation) return;
    data = payload;
    filter = 'all'; output.innerHTML = investigationMarkup(data, filter);
    feedback.textContent = 'Payment found. This view shows the recorded evidence at the time of lookup.';
  } catch (error) {
    if (attempt !== generation) return;
    data = null;
    feedback.textContent = error.status === 401 ? 'Sign in to Rovva, then return to this page.' : error.status === 403 ? 'Your account does not have payment investigation access.' : error.status === 503 ? 'Payment evidence storage is unavailable. PostgreSQL is required.' : error.message;
  } finally { if (attempt === generation) { button.disabled = false; output.setAttribute('aria-busy', 'false'); } }
});
output.addEventListener('click', event => {
  const target = event.target.closest('[data-evidence-filter]');
  if (!target || !data || actionBusy) return;
  filter = target.dataset.evidenceFilter; output.innerHTML = investigationMarkup(data, filter);
  output.querySelector(`[data-evidence-filter="${filter}"]`)?.focus();
});
async function sendCaseAction() {
  if (!pendingAction || actionBusy) return;
  const action = pendingAction; const attempt = generation;
  actionBusy = true; retryButton.hidden = true;
  output.querySelectorAll('button').forEach(node => { node.disabled = true; });
  controller = new AbortController();
  feedback.textContent = 'Saving case action…';
  try {
    await submitReconciliationCaseAction(action.caseId, action.type, action.body, action.key, AbortSignal.any([controller.signal, AbortSignal.timeout(15000)]));
    if (attempt !== generation) return;
    const refreshed = await getPaymentInvestigation(action.reference, AbortSignal.any([controller.signal, AbortSignal.timeout(15000)]));
    if (attempt !== generation) return;
    data = refreshed; pendingAction = null;
    output.innerHTML = investigationMarkup(data, filter);
    feedback.textContent = 'Case action saved. Payment balances and holds were not changed.';
  } catch (error) {
    if (attempt !== generation) return;
    const definitive = [400, 401, 403, 404, 409, 422].includes(error.status);
    if (definitive) pendingAction = null;
    retryButton.hidden = definitive;
    feedback.textContent = definitive ? `${error.message} Refresh the payment before retrying a changed case.` : 'The action outcome is uncertain. Retry the saved action to check it safely; its original details and key will be reused.';
  } finally {
    if (attempt === generation) { actionBusy = false; output.querySelectorAll('button').forEach(node => { node.disabled = false; }); }
  }
}
output.addEventListener('submit', event => {
  const form = event.target.closest('[data-case-action]');
  if (!form || !data) return;
  event.preventDefault();
  if (pendingAction || actionBusy) { feedback.textContent = 'Resolve the pending case action with the retry button or reload the payment evidence first.'; return; }
  const values = new FormData(form); const type = form.dataset.caseAction;
  const body = type === 'notes' ? { body: values.get('body'), correctsActionId: values.get('correctsActionId') || null } : type === 'resolve' ? { resolution: values.get('resolution'), note: values.get('note'), evidenceReferences: values.getAll('evidenceReferences'), expectedVersion: Number(form.dataset.caseVersion) } : { assigneeId: values.get('assigneeId') || null, expectedVersion: Number(form.dataset.caseVersion) };
  pendingAction = { caseId: form.dataset.caseId, type, body, key: crypto.randomUUID(), reference: data.payment.reference };
  sendCaseAction();
});
retryButton.addEventListener('click', sendCaseAction);
app.querySelector('#staff-signout').addEventListener('click', async () => {
  clear(); setDevelopmentUserId(null);
  try { await signOut(); feedback.textContent = 'Signed out.'; } catch { feedback.textContent = 'Sign-out failed. Payment evidence has been cleared.'; }
});
async function watchIdentity() {
  let owner = (await getAuthSession())?.user?.id || null;
  await subscribeToAuthChanges(session => {
    const next = session?.user?.id || null;
    if (next !== owner) { clear(); feedback.textContent = 'Account changed. Look up the payment again.'; }
    owner = next;
  });
}
watchIdentity().then(() => {
  const reference = new URLSearchParams(location.search).get('reference');
  if (reference && reference.length <= 180) { app.querySelector('#payment-reference').value = reference; app.querySelector('#payment-search').requestSubmit(); }
}).catch(() => { clear(); feedback.textContent = 'Unable to check your session. Sign in again before looking up a payment.'; });
window.addEventListener('pagehide', clear);
