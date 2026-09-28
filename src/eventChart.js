import { createChart, CrosshairMode, LineSeries, LineType } from 'lightweight-charts';
import { outcomeColors } from './data.js';

const lightOutcomeColors = { home: '#a9760a', draw: '#5b6b86', away: '#d43257' };
const CHART_THEME = {
  dark: { text: '#7f8999', grid: '#292d36', crosshairLine: '#717887', crosshairLabelBg: '#292d36', crosshairMarkerBorder: '#0a0e13' },
  light: { text: '#8991a1', grid: '#e3e6ec', crosshairLine: '#aab0ba', crosshairLabelBg: '#e3e6ec', crosshairMarkerBorder: '#ffffff' },
};

export function mountProbabilityChart(container, history) {
  if (!container || !Array.isArray(history) || history.length < 2) return () => {};

  const isLight = document.documentElement.dataset.theme === 'light';
  const theme = isLight ? CHART_THEME.light : CHART_THEME.dark;
  const SERIES = Object.entries(isLight ? lightOutcomeColors : outcomeColors);

  const chart = createChart(container, {
    autoSize: true,
    height: 310,
    layout: {
      background: { color: 'transparent' },
      textColor: theme.text,
      attributionLogo: true,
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
    handleScroll: { mouseWheel: true, pressedMouseMove: true, horzTouchDrag: true, vertTouchDrag: false },
    handleScale: { axisPressedMouseMove: true, mouseWheel: true, pinch: true },
  });

  const seriesByKey = {};
  const fadedSeriesByKey = {};
  const dataByKey = {};
  const card = container.closest('.event-chart-card');
  const tooltip = document.createElement('div');
  tooltip.className = 'chart-scrub-tooltip';
  tooltip.setAttribute('aria-hidden', 'true');
  container.append(tooltip);

  SERIES.forEach(([key, color]) => {
    const data = history.map((point) => ({ time: point.time, value: Number(point[key]) }));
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
      lastValueVisible: true,
      priceLineVisible: false,
      priceFormat: { type: 'custom', formatter: (value) => `${Math.round(value)}%`, minMove: 0.1 },
    });
    fadedSeries.setData(data);
    series.setData(data);
    dataByKey[key] = data;
    fadedSeriesByKey[key] = fadedSeries;
    seriesByKey[key] = series;
  });

  chart.timeScale().fitContent();
  let scrubIndex = -1;
  let frame = 0;
  const restore = () => {
    if (scrubIndex === -1) return;
    scrubIndex = -1;
    tooltip.classList.remove('visible');
    card?.classList.remove('is-scrubbing');
    SERIES.forEach(([key]) => {
      seriesByKey[key].setData(dataByKey[key]);
      seriesByKey[key].applyOptions({ lastValueVisible: true });
      const latest = dataByKey[key].at(-1)?.value;
      const target = card?.querySelector(`[data-chart-value="${key}"]`);
      if (target && Number.isFinite(latest)) target.textContent = `${Math.round(latest)}%`;
    });
  };
  const renderScrub = (index, point) => {
    scrubIndex = index;
    card?.classList.add('is-scrubbing');
    const selected = history[index];
    const date = new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }).format(new Date(selected.time * 1000));
    const rows = SERIES.map(([key, color]) => {
      const value = Number(selected[key]);
      const target = card?.querySelector(`[data-chart-value="${key}"]`);
      if (target) target.textContent = `${Math.round(value)}%`;
      seriesByKey[key].setData(dataByKey[key].slice(0, index + 1));
      seriesByKey[key].applyOptions({ lastValueVisible: false });
      const label = target?.parentElement?.querySelector('span')?.textContent || key;
      return `<span><i style="--scrub-color:${color}"></i><b>${label}</b><strong>${Math.round(value)}%</strong></span>`;
    }).join('');
    tooltip.innerHTML = `<time>${date}</time>${rows}`;
    const tooltipWidth = 160;
    tooltip.style.left = `${Math.max(8, Math.min(container.clientWidth - tooltipWidth - 8, point.x + (point.x > container.clientWidth * .68 ? -tooltipWidth - 14 : 14)))}px`;
    tooltip.classList.add('visible');
  };
  const renderTouchScrub = (clientX) => {
    const rect = container.getBoundingClientRect();
    const x = Math.max(0, Math.min(rect.width, clientX - rect.left));
    const index = Math.max(0, Math.min(history.length - 1, Math.round(x / Math.max(1, rect.width) * (history.length - 1))));
    renderScrub(index, { x });
  };
  let touchScrubbing = false;
  container.addEventListener('pointerdown', (event) => {
    if (event.pointerType !== 'touch') return;
    touchScrubbing = true;
    container.setPointerCapture?.(event.pointerId);
    event.preventDefault();
    renderTouchScrub(event.clientX);
  }, { passive: false });
  container.addEventListener('pointermove', (event) => {
    if (!touchScrubbing || event.pointerType !== 'touch') return;
    event.preventDefault();
    renderTouchScrub(event.clientX);
  }, { passive: false });
  container.addEventListener('pointerup', (event) => {
    if (event.pointerType === 'touch') touchScrubbing = false;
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

  return () => {
    cancelAnimationFrame(frame);
    tooltip.remove();
    chart.remove();
  };
}

export function mountAccountChart(container, history, { formatter = (value) => `${Math.round(value)}` } = {}) {
  if (!container || !Array.isArray(history) || history.length < 2) return () => {};
  const isLight = document.documentElement.dataset.theme === 'light';
  const theme = isLight ? CHART_THEME.light : CHART_THEME.dark;
  const chart = createChart(container, {
    autoSize: true,
    height: 260,
    layout: { background: { color: 'transparent' }, textColor: theme.text, attributionLogo: true },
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
