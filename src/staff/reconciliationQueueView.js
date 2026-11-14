import { escape, money } from './paymentInvestigationView.js';
const words = value => escape(String(value || 'Unknown').replaceAll('_', ' '));
export function queueMarkup(data) {
  return `<p class="muted">${data.items.length} cases on this page · Captured ${escape(new Date(data.capturedAt).toLocaleString('en-GB', { timeZone: 'Africa/Addis_Ababa' }))} Addis Ababa time. Membership can change; refresh for current work.</p><ol class="queue-list">${data.items.map(item => {
    const age = Math.max(0, Math.floor((Date.parse(data.capturedAt) - Date.parse(item.openedAt)) / 3600000));
    const link = item.linkStatus === 'available' && item.investigationReference ? `<a href="/staff/payments?reference=${encodeURIComponent(item.investigationReference)}">Open investigation →</a>` : `<p class="muted">${item.linkStatus === 'ambiguous' ? 'Multiple payment links; exact reference required.' : 'No linked payment evidence. Keep this case ID for investigation.'}</p>`;
    return `<li class="case-card queue-row"><div><strong>${words(item.kind)}</strong><p>${words(item.status)} · ${words(item.provider)}</p><code>${escape(item.id)}</code></div><div><strong>${item.amountMinor == null ? 'Amount unknown' : escape(money(item.amountMinor, item.currency))}</strong><p>${words(item.direction)} · ${words(item.financialState)}</p></div><div><p>Owner: ${escape(item.assignedTo || 'Unassigned')}</p><p>${age}h old · ${escape(new Date(item.openedAt).toLocaleString('en-GB', { timeZone: 'Africa/Addis_Ababa' }))} Addis Ababa</p>${link}</div></li>`;
  }).join('')}</ol>`;
}
