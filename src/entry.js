// Staff tools have their own entry so customer polling and simulated feeds never run in the console.
const ready = window.location.pathname === '/staff/reconciliation' ? import('./staff/reconciliationQueue.js') : window.location.pathname === '/staff/payments' ? import('./staff/paymentInvestigation.js') : window.location.pathname === '/staff/support' || window.location.pathname.startsWith('/staff/support/') ? import('./staff/supportInbox.js') : import('./main.js');
ready.catch(() => { document.querySelector('#app').textContent = 'Unable to load Rovva. Refresh to try again.'; });
