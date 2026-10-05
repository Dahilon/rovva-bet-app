export function formatMatchScore(score) {
  if (score == null || score === '') return '';
  return String(score).replace(/\s*([–—-])\s*/g, ' $1 ');
}
