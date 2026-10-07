// The "bet reel": amounts rise up the left of an odds chart, one label per real (simulated) bet, coloured by outcome.
// Speed follows how many bets arrived in the last minute (a busy market scrolls faster); a minimum gap keeps labels
// readable, so a burst is queued and released one at a time rather than drawn as an unreadable smear.
const MIN_LABEL_GAP = 26;
const speedFor = (perMinute) => Math.min(150, 34 + 22 * Math.log2(1 + perMinute / 6)); // px per second

export function createBetReel(container, { colorFor, paused = () => false } = {}) {
  if (!container || typeof container.append !== 'function') return null;
  const layer = document.createElement('div');
  layer.className = 'chart-demo-bet-flow';
  layer.setAttribute('aria-hidden', 'true');
  container.append(layer);
  const reduceMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  const queue = [];
  const arrivals = [];
  const animations = new Set();
  let timer = 0;
  let lastAt = 0;
  let disposed = false;

  const release = () => {
    timer = 0;
    if (disposed || !queue.length) return;
    const now = performance.now();
    while (arrivals.length && now - arrivals[0] > 60000) arrivals.shift();
    const speed = speedFor(arrivals.length);
    const wait = MIN_LABEL_GAP / speed * 1000 - (now - lastAt);
    if (paused() || wait > 0) { timer = window.setTimeout(release, Math.max(60, wait)); return; }
    const bet = queue.shift();
    const color = colorFor(bet.outcome);
    const height = container.clientHeight;
    if (color && height > 0) {
      lastAt = now;
      const label = document.createElement('span');
      label.className = 'chart-demo-bet-amount';
      label.style.setProperty('--flow-color', color);
      label.textContent = `+ ETB ${Math.round(bet.stake)}`;
      layer.append(label);
      // Enter at the bottom, rise at constant speed, fade in at the bottom edge and out at the top.
      const animation = label.animate([
        { transform: `translateY(${height}px)`, opacity: 0 },
        { transform: `translateY(${height * 0.82}px)`, opacity: 1, offset: 0.18 },
        { transform: `translateY(${height * 0.2}px)`, opacity: 1, offset: 0.8 },
        { transform: 'translateY(-4px)', opacity: 0 },
      ], { duration: (height / speed) * 1000, easing: 'linear', fill: 'both' });
      animations.add(animation);
      animation.onfinish = () => { label.remove(); animations.delete(animation); };
    }
    // Spread what is waiting over roughly the next poll interval so arrivals look continuous.
    if (queue.length) timer = window.setTimeout(release, Math.max(MIN_LABEL_GAP / speed * 1000, Math.min(1500, 3000 / (queue.length + 1))));
  };

  return {
    push(bets) {
      if (disposed || reduceMotion || !Array.isArray(bets) || !bets.length) return;
      const now = performance.now();
      for (const bet of bets) { queue.push(bet); arrivals.push(now); }
      if (queue.length > 24) queue.splice(0, queue.length - 24);
      if (!timer) timer = window.setTimeout(release, 0);
    },
    dispose() {
      disposed = true;
      if (timer) window.clearTimeout(timer);
      animations.forEach((animation) => animation.cancel());
      layer.remove();
    },
  };
}
