const FINAL_STATUSES = new Set(['won', 'lost', 'void', 'cancelled', 'cashed_out', 'corrected']);
const FINAL_EVENTS = new Set(['final', 'finished', 'settled', 'void']);

// Event progress and the recorded bet decision are separate sources of truth.
// A final score alone never changes a ticket into a winner or pays it out.
export function ticketView(bet, event) {
  const status = bet?.status || 'unknown';
  if (FINAL_STATUSES.has(status)) {
    const labels = {
      won: 'Won', lost: 'Lost', void: 'Voided', cancelled: 'Cancelled',
      cashed_out: 'Cashed out', corrected: 'Corrected',
    };
    return { bucket: 'settled', phase: status, label: labels[status], final: true };
  }
  if (status === 'under_review') return { bucket: 'open', phase: 'under_review', label: 'Under review', final: false };
  if (status === 'pending') return { bucket: 'attention', phase: 'pending', label: 'Checking placement', final: false };
  if (status === 'accepted' || status === 'open' || status === 'live') {
    if (FINAL_EVENTS.has(event?.status)) return { bucket: 'open', phase: 'awaiting_result', label: 'Awaiting result', final: false };
    if (event?.status === 'live' || status === 'live') return { bucket: 'open', phase: 'live', label: 'Live', final: false };
    return { bucket: 'open', phase: 'open', label: 'Open', final: false };
  }
  return { bucket: 'attention', phase: 'unknown', label: 'Status unavailable', final: false };
}
