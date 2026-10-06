import { createChart, CrosshairMode, LineSeries, LineType } from 'lightweight-charts';
import { outcomeColors } from './data.js';
import { liveProbabilityVisibleRange } from './domain/liveChartLayout.js';

const lightOutcomeColors = { home: '#a9760a', draw: '#5b6b86', away: '#d43257' };
const CHART_THEME = {
  dark: { text: '#7f8999', grid: '#292d36', crosshairLine: '#717887', crosshairLabelBg: '#292d36', crosshairMarkerBorder: '#0a0e13' },
  light: { text: '#8991a1', grid: '#e3e6ec', crosshairLine: '#aab0ba', crosshairLabelBg: '#e3e6ec', crosshairMarkerBorder: '#ffffff' },
};

export function mountProbabilityChart(container, history, { viewport = null, demoBetFlow = false, betsPerMinute = 20 } = {}) {
  if (!container || !Array.isArray(history) || history.length < 2) return () => {};

  const isLight = document.documentElement.dataset.theme === 'light';
  const theme = isLight ? CHART_THEME.light : CHART_THEME.dark;
  const card = container.closest('.event-chart-card');
  const isLive = Boolean(card?.classList.contains('is-live'));
  const SERIES = Object.entries(isLight ? lightOutcomeColors : outcomeColors).filter(([key]) => history.some(point => Number.isFinite(point[key])));

  const chart = createChart(container, {
    autoSize: true,
    height: 310,
    layout: {
      background: { color: 'transparent' },
      textColor: theme.text,
      attributionLogo: false,
    },
    grid: {
      vertLines: { visible: false },
      horzLines: { color: theme.grid, style: 2 },
    },
    crosshair: {
      mode: CrosshairMode.Normal,
      vertLine: { color: theme.crosshairLine, width: 1, style: 2, labelBackgroundColor: theme.crosshairLabelBg },
      horzLine: { visible: false, labelVisible: false },
    },
    rightPriceScale: {
      borderVisible: false,
      scaleMargins: { top: 0.08, bottom: 0.08 },
      minimumWidth: 48,
    },
    leftPriceScale: { visible: false },
    timeScale: {
      borderVisible: false,
      timeVisible: true,
      secondsVisible: false,
      rightOffset: 2,
      barSpacing: 18,
      minBarSpacing: 4,
    },
    localization: {
      priceFormatter: (value) => `${Math.round(value)}%`,
    },
    // Keep the chart stationary. Historical inspection is handled by the
    // crosshair/scrubber below, not by moving or resizing the time scale.
    handleScroll: { mouseWheel: false, pressedMouseMove: false, horzTouchDrag: false, vertTouchDrag: false },
    handleScale: { axisPressedMouseMove: false, mouseWheel: false, pinch: false },
  });

  const seriesByKey = {};
  const fadedSeriesByKey = {};
  const dataByKey = {};
  const tooltip = document.createElement('div');
  tooltip.className = 'chart-scrub-tooltip';
  tooltip.setAttribute('aria-hidden', 'true');
  container.append(tooltip);
  const endpointLayer = isLive ? document.createElement('div') : null;
  if (endpointLayer) {
    endpointLayer.className = 'chart-endpoint-labels';
    endpointLayer.setAttribute('aria-hidden', 'true');
    container.append(endpointLayer);
  }
  const flowLayer = demoBetFlow && isLive ? document.createElement('div') : null;
  if (flowLayer) {
    flowLayer.className = 'chart-demo-bet-flow';
    flowLayer.setAttribute('aria-hidden', 'true');
    container.append(flowLayer);
  }

  SERIES.forEach(([key, color]) => {
    const data = history.map((point) => Number.isFinite(point[key]) ? { time: point.time, value: point[key] } : { time: point.time });
    const fadedSeries = chart.addSeries(LineSeries, {
      color: `${color}35`,
      lineWidth: 2,
      lineType: LineType.WithSteps,
      crosshairMarkerVisible: false,
      lastValueVisible: false,
      priceLineVisible: false,
    });
    const series = chart.addSeries(LineSeries, {
      color,
      lineWidth: 3,
      lineType: LineType.WithSteps,
      crosshairMarkerVisible: true,
      crosshairMarkerRadius: 5,
      crosshairMarkerBorderWidth: 2,
      crosshairMarkerBorderColor: theme.crosshairMarkerBorder,
      lastValueVisible: !isLive,
      priceLineVisible: false,
      priceFormat: { type: 'custom', formatter: (value) => `${Math.round(value)}%`, minMove: 0.1 },
    });
    fadedSeries.setData(data);
    series.setData(data);
    dataByKey[key] = data;
    fadedSeriesByKey[key] = fadedSeries;
    seriesByKey[key] = series;
  });

  const latestTime = Number(history.at(-1)?.time);
  const oldRange = viewport?.eventId === container.dataset.eventId ? viewport.range : null;
  const oldDuration = oldRange ? Number(oldRange.to) - Number(oldRange.from) : NaN;
  const oldLogicalRange = viewport?.eventId === container.dataset.eventId ? viewport.logicalRange : null;
  const oldLogicalDuration = oldLogicalRange ? Number(oldLogicalRange.to) - Number(oldLogicalRange.from) : NaN;
  chart.timeScale().fitContent();
  if (isLive) {
    const visibleRange = liveProbabilityVisibleRange(history.length, oldLogicalDuration);
    if (visibleRange) {
      try { chart.timeScale().setVisibleLogicalRange(visibleRange); } catch {}
    }
  } else if (Number.isFinite(latestTime) && Number.isFinite(oldDuration) && oldDuration > 0) {
    try { chart.timeScale().setVisibleRange({ from: latestTime - oldDuration, to: latestTime }); } catch {}
  }
  const endpointLabelByKey = new Map();
  let endpointResizeObserver = null;
  let disposed = false;
  if (endpointLayer) {
    SERIES.forEach(([key, color]) => {
      const label = document.createElement('div');
      label.className = 'chart-endpoint-label';
      label.style.setProperty('--endpoint-color', color);
      label.innerHTML = '<span></span><strong></strong>';
      const name = card?.querySelector(`[data-chart-value="${key}"]`)?.parentElement?.querySelector('span')?.textContent || key;
      label.firstElementChild.textContent = name;
      endpointLayer.append(label);
      endpointLabelByKey.set(key, label);
    });
  }
  const positionEndpointLabels = () => {
    if (!endpointLayer || disposed) return;
    const point = history.at(-1);
    const x = chart.timeScale().timeToCoordinate(point.time);
    if (!Number.isFinite(x)) return;
    const height = container.clientHeight;
    const labelHeight = 40;
    const gap = 3;
    const items = SERIES.map(([key]) => {
      const value = point[key];
      const y = Number.isFinite(value) ? seriesByKey[key].priceToCoordinate(value) : null;
      return { key, value, top: Number.isFinite(y) ? y - labelHeight / 2 : null };
    }).filter(item => Number.isFinite(item.top)).sort((a, b) => a.top - b.top);
    items.forEach((item, index) => {
      item.top = Math.max(0, Math.min(height - labelHeight, item.top));
      if (index && item.top < items[index - 1].top + labelHeight + gap) {
        item.top = items[index - 1].top + labelHeight + gap;
      }
    });
    const overflow = items.length ? Math.max(0, items.at(-1).top + labelHeight - height) : 0;
    const labelWidth = container.clientWidth <= 560 ? 56 : 150;
    const left = Math.max(0, Math.min(x + 10, container.clientWidth - labelWidth - 52));
    items.forEach(({ key, value, top }) => {
      const label = endpointLabelByKey.get(key);
      if (!label) return;
      label.style.width = `${labelWidth}px`;
      label.style.left = `${left}px`;
      label.style.top = `${Math.max(0, top - overflow)}px`;
      label.lastElementChild.textContent = `${Math.round(value)}%`;
    });
  };
  if (endpointLayer) {
    requestAnimationFrame(positionEndpointLabels);
    endpointResizeObserver = new ResizeObserver(positionEndpointLabels);
    endpointResizeObserver.observe(container);
  }
  let scrubIndex = -1;
  let frame = 0;
  let flowTimer = 0;
  let flowSequence = 0;
  const flowAnimations = new Set();
  // Reel speed and spacing both follow bet activity: a busy market scrolls faster with labels packed
  // closer; a quiet one drifts slowly with wide gaps. Speed is bounded so labels stay readable, and a
  // minimum gap means extreme volume is sampled rather than drawn as an unreadable smear.
  const MIN_LABEL_GAP = 26;
  const flowSpeedFor = (perMinute) => Math.min(150, 34 + 22 * Math.log2(1 + perMinute / 6)); // px per second
  let flowSpeed = flowSpeedFor(betsPerMinute);
  let lastFlowAt = 0;
  const reduceMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  const demoStakes = [5, 10, 2, 25, 14, 5, 33, 10, 22, 48, 5, 30];
  const nextFlowDelay = () => -Math.log(1 - Math.random()) * (60000 / Math.max(1, betsPerMinute));
  const emitDemoFlow = () => {
    if (!flowLayer || disposed) return;
    const now = performance.now();
    if (scrubIndex === -1 && SERIES.length && !reduceMotion && (now - lastFlowAt) / 1000 * flowSpeed >= MIN_LABEL_GAP) {
      lastFlowAt = now;
      const samples = SERIES.map(([key]) => ({ key, value: Number(dataByKey[key].at(-1)?.value) }));
      const total = samples.reduce((sum, item) => sum + (Number.isFinite(item.value) && item.value > 0 ? item.value : 0), 0);
      const pick = Math.random() * (total || samples.length);
      let cumulative = 0;
      const chosen = samples.find(item => {
        cumulative += total ? (Number.isFinite(item.value) && item.value > 0 ? item.value : 0) : 1;
        return pick < cumulative;
      }) || samples.at(-1);
      const seriesColor = SERIES.find(([key]) => key === chosen.key)?.[1] || outcomeColors[chosen.key];
      const height = container.clientHeight;
      const label = document.createElement('span');
      label.className = 'chart-demo-bet-amount';
      label.style.setProperty('--flow-color', seriesColor);
      label.textContent = `+ ETB ${demoStakes[flowSequence % demoStakes.length]}`;
      flowLayer.append(label);
      // Enter at the bottom, rise at constant speed, fade in at the bottom edge and out at the top.
      const animation = label.animate([
        { transform: `translateY(${height}px)`, opacity: 0 },
        { transform: `translateY(${height * 0.82}px)`, opacity: 1, offset: 0.18 },
        { transform: `translateY(${height * 0.2}px)`, opacity: 1, offset: 0.8 },
        { transform: 'translateY(-4px)', opacity: 0 },
      ], { duration: (height / flowSpeed) * 1000, easing: 'linear', fill: 'both' });
      animation.createdSpeed = flowSpeed;
      flowAnimations.add(animation);
      animation.onfinish = () => { label.remove(); flowAnimations.delete(animation); };
      flowSequence += 1;
    }
    // Arrivals are random (exponential gaps) with a mean set by the activity rate, like real bets.
    flowTimer = window.setTimeout(emitDemoFlow, nextFlowDelay());
  };
  if (flowLayer) flowTimer = window.setTimeout(emitDemoFlow, 500);
  const restore = () => {
    if (scrubIndex === -1) return;
    scrubIndex = -1;
    tooltip.classList.remove('visible');
    card?.classList.remove('is-scrubbing');
    SERIES.forEach(([key]) => {
      seriesByKey[key].setData(dataByKey[key]);
      seriesByKey[key].applyOptions({ lastValueVisible: !isLive });
      const latest = dataByKey[key].at(-1)?.value;
      const target = card?.querySelector(`[data-chart-value="${key}"]`);
      if (target && Number.isFinite(latest)) target.textContent = `${Math.round(latest)}%`;
    });
    if (endpointLayer) {
      endpointLayer.classList.remove('is-hidden');
      requestAnimationFrame(positionEndpointLabels);
    }
  };
  const renderScrub = (index, point) => {
    scrubIndex = index;
    card?.classList.add('is-scrubbing');
    endpointLayer?.classList.add('is-hidden');
    const selected = history[index];
    const date = new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }).format(new Date(selected.time * 1000));
    const rows = SERIES.map(([key, color]) => {
      const value = selected[key];
      const target = card?.querySelector(`[data-chart-value="${key}"]`);
      if (target) target.textContent = Number.isFinite(value) ? `${Math.round(value)}%` : 'Suspended';
      seriesByKey[key].setData(dataByKey[key].slice(0, index + 1));
      seriesByKey[key].applyOptions({ lastValueVisible: false });
      const label = (target?.parentElement?.querySelector('span')?.textContent || key).replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]);
      return `<span><i style="--scrub-color:${color}"></i><b>${label}</b><strong>${Number.isFinite(value) ? `${Math.round(value)}%` : '—'}</strong></span>`;
    }).join('');
    tooltip.innerHTML = `<time>${date}</time>${rows}`;
    const tooltipWidth = 160;
    tooltip.style.left = `${Math.max(8, Math.min(container.clientWidth - tooltipWidth - 8, point.x + (point.x > container.clientWidth * .68 ? -tooltipWidth - 14 : 14)))}px`;
    tooltip.classList.add('visible');
  };
  const renderPointerScrub = (clientX) => {
    const rect = container.getBoundingClientRect();
    const x = Math.max(0, Math.min(rect.width, clientX - rect.left));
    const lastDataX = isLive ? chart.timeScale().timeToCoordinate(history.at(-1).time) : rect.width;
    const index = Math.max(0, Math.min(history.length - 1, Math.round(x / Math.max(1, Number.isFinite(lastDataX) ? lastDataX : rect.width) * (history.length - 1))));
    renderScrub(index, { x });
  };
  let touchScrubbing = false;
  container.addEventListener('pointerdown', (event) => {
    touchScrubbing = true;
    container.setPointerCapture?.(event.pointerId);
    if (event.pointerType === 'touch') event.preventDefault();
    renderPointerScrub(event.clientX);
  }, { passive: false });
  container.addEventListener('pointermove', (event) => {
    if (!touchScrubbing) return;
    if (event.pointerType === 'touch') event.preventDefault();
    renderPointerScrub(event.clientX);
  }, { passive: false });
  container.addEventListener('pointerup', (event) => {
    touchScrubbing = false;
  });
  container.addEventListener('pointercancel', () => { touchScrubbing = false; restore(); });
  chart.subscribeCrosshairMove((parameter) => {
    if (!parameter.point || parameter.time == null || parameter.point.x < 0 || parameter.point.x > container.clientWidth) {
      cancelAnimationFrame(frame);
      restore();
      return;
    }
    const time = Number(parameter.time);
    let index = history.findIndex((point) => Number(point.time) === time);
    if (index < 0 && Number.isFinite(parameter.logical)) index = Math.max(0, Math.min(history.length - 1, Math.round(parameter.logical)));
    if (index < 0 || index === scrubIndex) return;
    cancelAnimationFrame(frame);
    frame = requestAnimationFrame(() => renderScrub(index, parameter.point));
  });

  const dispose = () => {
    disposed = true;
    cancelAnimationFrame(frame);
    endpointLayer?.remove();
    if (flowTimer) window.clearTimeout(flowTimer);
    flowAnimations.forEach(animation => animation.cancel());
    flowLayer?.remove();
    tooltip.remove();
    chart.remove();
    endpointResizeObserver?.disconnect();
  };
  // Lets the demo rate control retune the live reel: labels already on screen are retimed to the new speed.
  dispose.setBetsPerMinute = (perMinute) => {
    if (!flowLayer || disposed || !(perMinute > 0)) return;
    betsPerMinute = perMinute;
    flowSpeed = flowSpeedFor(perMinute);
    flowAnimations.forEach(animation => animation.updatePlaybackRate(flowSpeed / animation.createdSpeed));
    window.clearTimeout(flowTimer);
    flowTimer = window.setTimeout(emitDemoFlow, 150);
  };
  dispose.getViewport = () => ({ eventId: container.dataset.eventId, range: chart.timeScale().getVisibleRange(), logicalRange: chart.timeScale().getVisibleLogicalRange() });
  return dispose;
}

export function mountAccountChart(container, history, { formatter = (value) => `${Math.round(value)}` } = {}) {
  if (!container || !Array.isArray(history) || history.length < 2) return () => {};
  const isLight = document.documentElement.dataset.theme === 'light';
  const theme = isLight ? CHART_THEME.light : CHART_THEME.dark;
  const chart = createChart(container, {
    autoSize: true,
    height: 260,
    layout: { background: { color: 'transparent' }, textColor: theme.text, attributionLogo: false },
    grid: { vertLines: { visible: false }, horzLines: { color: theme.grid, style: 2 } },
    crosshair: { mode: CrosshairMode.Normal, vertLine: { color: theme.crosshairLine, width: 1, style: 2, labelBackgroundColor: theme.crosshairLabelBg }, horzLine: { visible: false, labelVisible: false } },
    rightPriceScale: { borderVisible: false, scaleMargins: { top: .12, bottom: .12 }, minimumWidth: 64 },
    leftPriceScale: { visible: false },
    timeScale: { borderVisible: false, timeVisible: true, secondsVisible: false, rightOffset: 1, barSpacing: 18, minBarSpacing: 4 },
    localization: { priceFormatter: formatter },
    handleScroll: { mouseWheel: true, pressedMouseMove: true, horzTouchDrag: true, vertTouchDrag: false },
    handleScale: { axisPressedMouseMove: true, mouseWheel: true, pinch: true },
  });
  const data = history.map((point) => ({ time: point.time, value: Number(point.value) }));
  const series = chart.addSeries(LineSeries, {
    color: '#6683ff', lineWidth: 3, lineType: LineType.WithSteps, crosshairMarkerVisible: true,
    crosshairMarkerRadius: 5, crosshairMarkerBorderWidth: 2, crosshairMarkerBorderColor: theme.crosshairMarkerBorder,
    lastValueVisible: true, priceLineVisible: false, priceFormat: { type: 'custom', formatter, minMove: .01 },
  });
  series.setData(data);
  chart.timeScale().fitContent();
  const tooltip = document.createElement('div');
  tooltip.className = 'chart-scrub-tooltip';
  tooltip.setAttribute('aria-hidden', 'true');
  container.append(tooltip);
  let previous = -1;
  const restore = () => { previous = -1; tooltip.classList.remove('visible'); series.setData(data); series.applyOptions({ lastValueVisible: true }); };
  const scrub = (index, point) => {
    if (index === previous) return;
    previous = index;
    const selected = history[index];
    const date = new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric' }).format(new Date(Number(selected.time) * 1000));
    series.setData(data.slice(0, index + 1));
    series.applyOptions({ lastValueVisible: false });
    tooltip.innerHTML = `<time>${date}</time><span><i style="--scrub-color:#6683ff"></i><b>${container.dataset.profileLabel || 'Account value'}</b><strong>${formatter(Number(selected.value))}</strong></span>`;
    const width = 160;
    tooltip.style.left = `${Math.max(8, Math.min(container.clientWidth - width - 8, point.x + (point.x > container.clientWidth * .68 ? -width - 14 : 14)))}px`;
    tooltip.classList.add('visible');
  };
  chart.subscribeCrosshairMove((parameter) => {
    if (!parameter.point || parameter.time == null || parameter.point.x < 0 || parameter.point.x > container.clientWidth) { restore(); return; }
    const index = Math.max(0, Math.min(history.length - 1, data.findIndex((point) => Number(point.time) === Number(parameter.time))));
    scrub(index, parameter.point);
  });
  return () => { tooltip.remove(); chart.remove(); };
}
