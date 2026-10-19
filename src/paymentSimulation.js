import { listSimulatedPayments, createSimulatedPayment, resolveSimulatedPayment, getOrCreateDevelopmentUserId } from './api/client.js';

export const paymentSimulationEnabled = import.meta.env.DEV && import.meta.env.VITE_PAYMENT_SIMULATOR === '1';
let payments = [], busy = false, error = '', owner = null;
const escape = value => String(value).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const money = minor => (minor / 100).toFixed(2);

export function simulationModal(direction) {
  const currentOwner = sessionStorage.getItem('rovva-dev-user');
  if (owner !== currentOwner) { owner = currentOwner; payments = []; error = ''; }
  return `<div class="payment-modal-overlay" data-payment-overlay><section class="payment-modal" role="dialog" aria-modal="true" aria-labelledby="payment-modal-title">
    <header><h2 id="payment-modal-title">${direction === 'deposit' ? 'Deposit' : 'Withdraw'}</h2><button data-payment-close aria-label="Close payments">×</button></header>
    <p>Internal simulation · fake ETB · no bank connection</p>
    <label for="sim-amount">Amount in ETB</label><div class="payment-phone-input"><input id="sim-amount" data-sim-amount type="text" inputmode="decimal" value="100.00" aria-label="Amount in ETB"></div>
    <button class="payment-continue" data-sim-create="${direction}" ${busy ? 'disabled' : ''}>${direction === 'deposit' ? 'Create pending deposit' : 'Reserve withdrawal'}</button>
    <details open><summary>Development test controls</summary><p>Resolve a saved payment below. Timeout leaves funds pending or held.</p>
    <button data-sim-refresh ${busy ? 'disabled' : ''}>Refresh saved payments</button>
    ${error ? `<p role="alert">${escape(error)}</p>` : ''}
    <div aria-live="polite">${payments.map(p => `<section class="payment-provider-notice"><strong>${escape(p.kind)} · ETB ${money(p.amountMinor)} · ${escape(p.state.replaceAll('_', ' '))}</strong><small>${escape(p.id)}</small>
      ${['pending', 'held', 'succeeded'].includes(p.state) ? `<label>Simulate outcome<select data-sim-outcome="${escape(p.id)}">${(p.state === 'succeeded' ? ['reversal'] : ['success', 'failed', 'cancelled', 'pending', 'timeout', 'amount_mismatch', 'currency_mismatch']).map(o => `<option value="${o}">${o.replaceAll('_', ' ')}</option>`).join('')}</select></label><button data-sim-resolve="${escape(p.id)}" ${busy ? 'disabled' : ''}>Apply test outcome</button>` : ''}</section>`).join('') || '<p>No payments loaded. Refresh to recover saved transactions.</p>'}</div></details>
    </section></div>`;
}

export function installPaymentSimulation(app, { render, refreshAccount }) {
  if (!paymentSimulationEnabled) return;
  app.addEventListener('blur', e => {
    if (e.target.matches('[data-sim-amount]') && /^\d+(\.\d{0,2})?$/.test(e.target.value)) e.target.value = Number(e.target.value).toFixed(2);
  }, true);
  app.addEventListener('click', async e => {
    const button = e.target.closest('[data-sim-create], [data-sim-refresh], [data-sim-resolve]');
    if (!button) return;
    e.stopImmediatePropagation();
    if (busy) return;
    const direction = button.dataset.simCreate;
    const raw = app.querySelector('[data-sim-amount]')?.value || '';
    const id = button.dataset.simResolve;
    const outcome = id ? [...app.querySelectorAll('[data-sim-outcome]')].find(s => s.dataset.simOutcome === id)?.value : null;
    busy = true; error = '';
    try {
      if (direction) {
        if (!/^\d+(\.\d{1,2})?$/.test(raw) || Number(raw) < 1 || Number(raw) > 1000000) throw Error('Enter ETB 1–1,000,000, with at most two decimal places.');
        const amountMinor = Math.round(Number(raw) * 100);
        const storageKey = `rovva-sim-request:${getOrCreateDevelopmentUserId()}:${direction}:${amountMinor}`;
        // Retain the same key after an uncertain response, including across refresh.
        let key = sessionStorage.getItem(storageKey);
        if (!key) { key = crypto.randomUUID(); sessionStorage.setItem(storageKey, key); }
        await createSimulatedPayment({ direction, amountMinor, idempotencyKey: key });
        sessionStorage.removeItem(storageKey);
      } else if (id) await resolveSimulatedPayment(id, outcome);
      const requestedOwner = sessionStorage.getItem('rovva-dev-user');
      const response = await listSimulatedPayments();
      if (requestedOwner === sessionStorage.getItem('rovva-dev-user')) { owner = requestedOwner; payments = response.payments; }
      await refreshAccount();
    } catch (e) { error = e.message || 'Simulation request failed.'; }
    finally { busy = false; render(); }
  }, true);
}
