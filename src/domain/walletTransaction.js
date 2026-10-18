const transactionStates = {
  created: ['created', 'Started'],
  pending: ['pending', 'Pending'],
  submitted: ['submitted', 'Processing'],
  held: ['held', 'Funds held'],
  succeeded: ['succeeded', 'Succeeded'],
  success: ['succeeded', 'Succeeded'],
  completed: ['recorded', 'Recorded'],
  failed: ['failed', 'Failed'],
  cancelled: ['cancelled', 'Cancelled'],
  expired: ['expired', 'Expired'],
  reversed: ['reversed', 'Reversed'],
  refunded: ['refunded', 'Refunded'],
  reconciliation_required: ['reconciliation-required', 'Needs review'],
};

export function walletTransactionStatus(transaction) {
  const rawState = String(transaction?.transactionState || transaction?.state || transaction?.status || 'recorded').toLowerCase();
  return Object.hasOwn(transactionStates, rawState) ? transactionStates[rawState] : ['recorded', 'Recorded'];
}
