import { createChart, CrosshairMode, LineSeries } from 'lightweight-charts';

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
  SERIES.forEach(([key, color]) => {
    const series = chart.addSeries(LineSeries, {
      color,
      lineWidth: 3,
      crosshairMarkerVisible: true,
      crosshairMarkerRadius: 5,
      lastValueVisible: true,
      priceLineVisible: false,
      priceFormat: { type: 'custom', formatter: (value) => `${Math.round(value)}%`, minMove: 0.1 },
    });
    series.setData(history.map((point) => ({ time: point.time, value: Number(point[key]) })));
    seriesByKey[key] = series;
  });

  chart.timeScale().fitContent();
  chart.subscribeCrosshairMove((parameter) => {
    SERIES.forEach(([key]) => {
      const value = parameter.seriesData.get(seriesByKey[key])?.value;
      const target = container.closest('.event-chart-card')?.querySelector(`[data-chart-value="${key}"]`);
      if (target && Number.isFinite(value)) target.textContent = `${Math.round(value)}%`;
    });
  });

  return () => chart.remove();
}
