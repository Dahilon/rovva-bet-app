import './paymentInvestigation.css';
import './reconciliationQueue.css';
import { getSquadReports, reviewSquadReport } from '../api/client.js';
import { getAuthSession, signOut, subscribeToAuthChanges } from '../auth/supabase.js';

const escape = (value) => String(value ?? '').replace(/[&<>"']/g, (character) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[character]);
document.title = 'Squad moderation · Rovva Operations';
const app = document.querySelector('#app');
app.innerHTML = `<div class="operations"><header><a class="brand" href="/staff/squads">Rovva <span>Squad moderation</span></a><button id="staff-signout">Sign out</button></header><main><p class="eyebrow">Community safety · Staff only</p><h1>Squad reports</h1><p class="intro">Review reported messages. These actions affect chat visibility only.</p><nav><a href="/staff/support">Support inbox</a></nav><label>Status <select id="report-status"><option value="open">Open</option><option value="reviewed">Hidden</option><option value="dismissed">Dismissed</option></select></label><button type="button" id="report-refresh">Refresh</button><p id="report-feedback" role="status">Checking staff access…</p><section id="report-list" class="queue-list" aria-busy="true"></section></main></div>`;
const feedback = document.querySelector('#report-feedback');
const list = document.querySelector('#report-list');
let owner = null;
async function load() {
  feedback.textContent = 'Loading reports…'; list.setAttribute('aria-busy', 'true'); list.replaceChildren();
  try {
    const { reports } = await getSquadReports(document.querySelector('#report-status').value);
    list.innerHTML = reports.map((report) => `<article class="case-card"><p><strong>${escape(report.reason)}</strong> · ${escape(report.squadId)}</p><p>${escape(report.postBody || report.post?.body || 'Message unavailable')}</p><small>Reporter ${escape(report.reporterId)} · Author ${escape(report.postAuthorId || report.post?.userId || '')}</small>${report.status === 'open' ? `<div><button type="button" data-review="${escape(report.id)}" data-decision="hide">Hide message</button> <button type="button" data-review="${escape(report.id)}" data-decision="dismiss">Dismiss report</button></div>` : `<p>Reviewed by ${escape(report.reviewedBy || 'staff')}</p>`}</article>`).join('');
    feedback.textContent = reports.length ? `${reports.length} reports loaded.` : 'No reports in this view.';
  } catch (error) {
    feedback.textContent = error.status === 401 ? 'Sign in to Rovva to review reports.' : error.status === 403 ? 'Your account does not have staff access.' : error.message || 'Reports unavailable.';
  } finally { list.setAttribute('aria-busy', 'false'); }
}
app.addEventListener('click', async (event) => {
  if (event.target.id === 'report-refresh') return load();
  if (event.target.id === 'staff-signout') { await signOut(); window.location.href = '/'; return; }
  const action = event.target.closest('[data-review]');
  if (!action) return;
  action.disabled = true;
  try { await reviewSquadReport(action.dataset.review, action.dataset.decision); await load(); }
  catch (error) { feedback.textContent = error.message || 'Review failed.'; action.disabled = false; }
});
document.querySelector('#report-status').addEventListener('change', load);
getAuthSession().then((session) => { owner = session?.user?.id || null; subscribeToAuthChanges((next) => { if ((next?.user?.id || null) !== owner) { owner = next?.user?.id || null; list.replaceChildren(); load(); } }); return load(); }).catch((error) => { feedback.textContent = error.message; });
