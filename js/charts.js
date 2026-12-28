/**
 * Chart.js 4.x Visualization Manager
 * - 5-Day Hourly Forecast Chart (US AQI, PM2.5, O3, PM10)
 * - 12-Month AQI Prediction Model Chart (Predicted + Historical Baseline + 95% CI)
 */

const METRIC_META = {
  us_aqi: { label: 'US AQI', unit: 'AQI', color: '#38bdf8' },
  pm2_5: { label: 'PM₂.₅ Fine Dust', unit: 'µg/m³', color: '#a855f7' },
  ozone: { label: 'Ozone (O₃)', unit: 'µg/m³', color: '#f59e0b' },
  pm10: { label: 'PM₁₀ Coarse Dust', unit: 'µg/m³', color: '#10b981' },
};

function getThemeColors() {
  const isLight = document.documentElement.getAttribute('data-theme') === 'light';
  return {
    text: isLight ? '#475569' : '#94a3b8',
    grid: isLight ? 'rgba(15, 23, 42, 0.08)' : 'rgba(148, 163, 184, 0.12)',
    tooltipBg: isLight ? '#0f172a' : '#1e293b',
  };
}

export class ChartsManager {
  constructor() {
    this.hourlyChart = null;
    this.monthlyChart = null;
  }

  renderHourlyForecast(station, metricKey = 'us_aqi') {
    const canvas = document.getElementById('hourlyForecastChart');
    if (!canvas || !station?.hourly) return;

    const meta = METRIC_META[metricKey] || METRIC_META.us_aqi;
    const theme = getThemeColors();

    // Sample every 2 hours across 5 days (60 points) for crisp readability
    const rawTimes = station.hourly.time || [];
    const rawValues = station.hourly[metricKey] || [];
    const labels = [];
    const values = [];

    for (let i = 0; i < rawTimes.length; i += 2) {
      const dt = new Date(rawTimes[i]);
      const dayLabel = dt.toLocaleDateString('en-US', { weekday: 'short' });
      const hourLabel = dt.toLocaleTimeString('en-US', { hour: 'numeric' });
      labels.push(`${dayLabel} ${hourLabel}`);
      values.push(rawValues[i] ?? null);
    }

    const ctx = canvas.getContext('2d');
    const gradient = ctx.createLinearGradient(0, 0, 0, 260);
    gradient.addColorStop(0, `${meta.color}55`);
    gradient.addColorStop(1, `${meta.color}02`);

    if (this.hourlyChart) {
      this.hourlyChart.destroy();
    }

    this.hourlyChart = new Chart(ctx, {
      type: 'line',
      data: {
        labels,
        datasets: [
          {
            label: `${meta.label} (${meta.unit})`,
            data: values,
            borderColor: meta.color,
            backgroundColor: gradient,
            borderWidth: 2.2,
            fill: true,
            tension: 0.35,
            pointRadius: 0,
            pointHoverRadius: 5,
            pointHoverBackgroundColor: meta.color,
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        interaction: { mode: 'index', intersect: false },
        plugins: {
          legend: { display: false },
          tooltip: {
            backgroundColor: theme.tooltipBg,
            titleColor: '#f8fafc',
            bodyColor: '#e2e8f0',
            padding: 10,
            cornerRadius: 8,
            displayColors: false,
            callbacks: {
              label: (ctx) => `${meta.label}: ${ctx.parsed.y} ${meta.unit}`,
            },
          },
        },
        scales: {
          x: {
            ticks: {
              color: theme.text,
              maxTicksLimit: 7,
              font: { size: 11 },
            },
            grid: { display: false },
          },
          y: {
            beginAtZero: true,
            suggestedMax: metricKey === 'us_aqi' ? 100 : undefined,
            ticks: {
              color: theme.text,
              font: { size: 11, family: 'JetBrains Mono' },
            },
            grid: { color: theme.grid },
          },
        },
      },
    });
  }

  renderMonthlyPrediction(forecast) {
    const canvas = document.getElementById('monthlyPredictionChart');
    if (!canvas || !forecast) return;

    const theme = getThemeColors();
    const ctx = canvas.getContext('2d');

    if (this.monthlyChart) {
      this.monthlyChart.destroy();
    }

    this.monthlyChart = new Chart(ctx, {
      type: 'line',
      data: {
        labels: forecast.labels,
        datasets: [
          {
            label: '95% Upper Bound',
            data: forecast.upper,
            borderColor: 'transparent',
            backgroundColor: 'rgba(16, 185, 129, 0.14)',
            fill: '+1',
            tension: 0.38,
            pointRadius: 0,
          },
          {
            label: '95% Lower Bound',
            data: forecast.lower,
            borderColor: 'transparent',
            backgroundColor: 'transparent',
            fill: false,
            tension: 0.38,
            pointRadius: 0,
          },
          {
            label: 'Predicted Monthly AQI',
            data: forecast.predicted,
            borderColor: '#10b981',
            backgroundColor: '#10b981',
            borderWidth: 2.6,
            fill: false,
            tension: 0.38,
            pointRadius: 3,
            pointHoverRadius: 6,
          },
          {
            label: 'Historical DFW Baseline',
            data: forecast.historical,
            borderColor: '#94a3b8',
            borderDash: [5, 5],
            borderWidth: 1.6,
            fill: false,
            tension: 0.38,
            pointRadius: 0,
            pointHoverRadius: 4,
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        interaction: { mode: 'index', intersect: false },
        plugins: {
          legend: {
            display: true,
            position: 'bottom',
            labels: {
              color: theme.text,
              boxWidth: 12,
              font: { size: 11 },
              filter: (item) => !item.text.includes('Bound'),
            },
          },
          tooltip: {
            backgroundColor: theme.tooltipBg,
            titleColor: '#f8fafc',
            bodyColor: '#e2e8f0',
            padding: 10,
            cornerRadius: 8,
            filter: (item) => item.dataset.label !== '95% Lower Bound',
            callbacks: {
              label: (ctx) => {
                if (ctx.dataset.label === '95% Upper Bound') {
                  const idx = ctx.dataIndex;
                  return `95% CI: ${forecast.lower[idx]} – ${forecast.upper[idx]} AQI`;
                }
                return `${ctx.dataset.label}: ${ctx.parsed.y} AQI`;
              },
            },
          },
        },
        scales: {
          x: {
            ticks: { color: theme.text, font: { size: 11 } },
            grid: { display: false },
          },
          y: {
            beginAtZero: true,
            suggestedMax: 110,
            ticks: {
              color: theme.text,
              font: { size: 11, family: 'JetBrains Mono' },
            },
            grid: { color: theme.grid },
          },
        },
      },
    });
  }
}
