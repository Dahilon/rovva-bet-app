import { createChart, CrosshairMode, LineSeries, LineType } from 'lightweight-charts';

const SERIES = [
  ['home', '#f3bd31'],
  ['draw', '#8f9aad'],
  ['away', '#ef4765'],
];

export function mountProbabilityChart(container, history) {
  if (!container || !Array.isArray(history) || history.length < 2) return () => {};

  const chart = createChart(container, {
    autoSize: true,
    height: 310,
    layout: {
      background: { color: 'transparent' },
      textColor: '#7f8999',
      attributionLogo: true,
    },
    grid: {
      vertLines: { visible: false },
      horzLines: { color: '#292d36', style: 2 },
    },
    crosshair: {
      mode: CrosshairMode.Normal,
      vertLine: { color: '#717887', width: 1, style: 2, labelBackgroundColor: '#292d36' },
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
      crosshairMarkerBorderColor: '#0a0e13',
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
