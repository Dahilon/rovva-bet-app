/** Keep one pending sportsbook selection; newer choices replace older ones. */
export function singlePendingSelection(selections) {
  if (!Array.isArray(selections) || selections.length === 0) return [];
  return [selections.at(-1)];
}
