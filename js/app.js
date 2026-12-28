/**
 * Main Application Controller — Dallas–Fort Worth Environmental Dashboard (D.E.D)
 */

import {
  fetchAllStationData,
  fetchDfwAlerts,
  getAqiCategory,
  getPrimaryPollutant,
  exportStationsCsv,
} from './data.js';
import { generate12MonthForecast } from './forecast.js';
import { DfwMapController } from './map.js';
import { ChartsManager } from './charts.js';

const state = {
  stations: [],
  activeStationId: 'denton',
  activeMetric: 'us_aqi',
  scenario: 'baseline',
  sortKey: 'aqi',
  sortDir: 'desc',
  isLive: false,
  updatedAt: null,
};

let mapCtrl = null;
let chartsMgr = null;

// Pollutant display definitions with EPA / WHO reference ceilings
const POLLUTANTS = [
  { key: 'pm2_5', code: 'PM₂.₅', name: 'Fine Particulate', unit: 'µg/m³', limit: 35.4 },
  { key: 'pm10', code: 'PM₁₀', name: 'Coarse Particulate', unit: 'µg/m³', limit: 154 },
  { key: 'ozone', code: 'O₃', name: 'Ground-Level Ozone', unit: 'µg/m³', limit: 140 },
  { key: 'no2', code: 'NO₂', name: 'Nitrogen Dioxide', unit: 'µg/m³', limit: 100 },
  { key: 'so2', code: 'SO₂', name: 'Sulfur Dioxide', unit: 'µg/m³', limit: 75 },
  { key: 'co', code: 'CO', name: 'Carbon Monoxide', unit: 'µg/m³', limit: 4000 },
];

function getActiveStation() {
  return state.stations.find((s) => s.id === state.activeStationId) || state.stations[0];
}

function initTheme() {
  const saved = localStorage.getItem('ded-theme') || 'light';
  document.documentElement.setAttribute('data-theme', saved);
}

function toggleTheme() {
  const cur = document.documentElement.getAttribute('data-theme');
  const next = cur === 'dark' ? 'light' : 'dark';
  document.documentElement.setAttribute('data-theme', next);
  localStorage.setItem('ded-theme', next);
  if (mapCtrl) mapCtrl.setTheme(next);
  renderCharts();
}

function renderStatus() {
  const dot = document.getElementById('statusDot');
  const text = document.getElementById('statusText');
  const timeStr = state.updatedAt
    ? state.updatedAt.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })
    : '';

  if (state.isLive) {
    dot.classList.add('live');
    text.textContent = `Live DFW Telemetry · Updated ${timeStr}`;
  } else {
    dot.classList.remove('live');
    text.textContent = `Offline / Demo Telemetry · ${timeStr}`;
  }
}

function renderAlerts(alerts) {
  const banner = document.getElementById('alertBanner');
  const text = document.getElementById('alertText');

  if (!alerts.length) {
    banner.classList.remove('has-alert');
    text.innerHTML =
      '<strong>All Clear:</strong> No active National Weather Service advisories for Dallas, Denton, Tarrant, or Collin counties.';
    return;
  }

  banner.classList.add('has-alert');
  text.innerHTML = alerts
    .map((a) => `<strong>${a.event}:</strong> ${a.headline}`)
    .join(' &nbsp;|&nbsp; ');
}

function renderStationStrip() {
  const strip = document.getElementById('stationStrip');
  strip.innerHTML = state.stations
    .map((s) => {
      const cat = getAqiCategory(s.current.aqi);
      const isActive = s.id === state.activeStationId;
      return `
        <button class="station-pill ${isActive ? 'active' : ''}" data-station-id="${s.id}" aria-pressed="${isActive}">
          <div class="sp-info">
            <span class="sp-name">${s.name}</span>
            <span class="sp-sub">${s.weather.temp}°F · ${cat.short}</span>
          </div>
          <span class="sp-aqi" style="color:${cat.color};background:${cat.bg}">${s.current.aqi}</span>
        </button>
      `;
    })
    .join('');

  strip.querySelectorAll('.station-pill').forEach((btn) => {
    btn.addEventListener('click', () => selectStation(btn.dataset.stationId, true));
  });
}

function renderHeroCard() {
  const station = getActiveStation();
  if (!station) return;

  const cat = getAqiCategory(station.current.aqi);
  const pct = Math.min(100, Math.round((station.current.aqi / 200) * 100));

  document.getElementById('stationCounty').textContent = station.county;
  document.getElementById('stationName').textContent = station.name;
  document.getElementById('pollutantCityLabel').textContent = station.name;

  const badge = document.getElementById('stationBadge');
  badge.textContent = cat.label;
  badge.style.color = cat.color;
  badge.style.background = cat.bg;

  const ring = document.getElementById('aqiRing');
  ring.style.background = `conic-gradient(${cat.color} ${pct * 3.6}deg, var(--border) 0deg)`;

  const aqiVal = document.getElementById('aqiValue');
  aqiVal.textContent = station.current.aqi;
  aqiVal.style.color = cat.color;

  document.getElementById('primaryDriver').textContent = getPrimaryPollutant({
    pm2_5: station.current.pm2_5,
    ozone: station.current.ozone,
    pm10: station.current.pm10,
    nitrogen_dioxide: station.current.no2,
  });
  document.getElementById('peak24h').textContent = `${station.peak24h} AQI`;
  document.getElementById('stationCoords').textContent = `${station.lat.toFixed(3)}°N, ${Math.abs(station.lon).toFixed(3)}°W`;

  document.getElementById('weatherTemp').textContent = `${station.weather.temp}°F`;
  document.getElementById('weatherHumidity').textContent = `${station.weather.humidity}%`;
  document.getElementById('weatherWind').textContent = `${station.weather.windSpeed} mph ${station.weather.windDir}`;
  document.getElementById('weatherUv').textContent = station.current.uv.toFixed(1);

  const healthBox = document.getElementById('healthBox');
  healthBox.style.borderLeftColor = cat.color;
  document.getElementById('healthDesc').textContent = cat.guidance;
}

function renderPollutantCards() {
  const station = getActiveStation();
  if (!station) return;

  const grid = document.getElementById('pollutantGrid');
  grid.innerHTML = POLLUTANTS.map((p) => {
    const val = station.current[p.key] ?? 0;
    const ratio = val / p.limit;
    const widthPct = Math.min(100, Math.max(4, Math.round(ratio * 100)));

    let statusLabel = 'Low';
    let color = 'var(--aqi-good)';
    let bg = 'rgba(16, 185, 129, 0.14)';
    if (ratio >= 1.0) {
      statusLabel = 'Elevated';
      color = 'var(--aqi-usg)';
      bg = 'rgba(249, 115, 22, 0.18)';
    } else if (ratio >= 0.55) {
      statusLabel = 'Moderate';
      color = 'var(--aqi-moderate)';
      bg = 'rgba(245, 158, 11, 0.16)';
    }

    return `
      <div class="pollutant-card">
        <div class="pol-top">
          <span class="pol-code">${p.code}</span>
          <span class="pol-status" style="color:${color};background:${bg}">${statusLabel}</span>
        </div>
        <div class="pol-name">${p.name}</div>
        <div class="pol-val-row">
          <span class="pol-val mono">${val}</span>
          <span class="pol-unit">${p.unit}</span>
        </div>
        <div class="pol-bar">
          <div class="pol-bar-fill" style="width:${widthPct}%;background:${color}"></div>
        </div>
      </div>
    `;
  }).join('');
}

function renderDailyPeaks(station) {
  const container = document.getElementById('dailyPeaks');
  const times = station.hourly?.time || [];
  const aqiVals = station.hourly?.us_aqi || [];

  const byDay = new Map();
  times.forEach((t, idx) => {
    const dayKey = t.slice(0, 10);
    const v = aqiVals[idx];
    if (!Number.isFinite(v)) return;
    const cur = byDay.get(dayKey) ?? 0;
    if (v > cur) byDay.set(dayKey, v);
  });

  const days = Array.from(byDay.entries()).slice(0, 5);
  container.innerHTML = days
    .map(([dayKey, peak], idx) => {
      const dt = new Date(`${dayKey}T12:00:00`);
      const label = idx === 0 ? 'Today' : dt.toLocaleDateString('en-US', { weekday: 'short' });
      const cat = getAqiCategory(peak);
      return `
        <div class="day-chip">
          <div class="day-chip-label">${label}</div>
          <div class="day-chip-val mono" style="color:${cat.color}">${Math.round(peak)}</div>
        </div>
      `;
    })
    .join('');
}

function renderCharts() {
  const station = getActiveStation();
  if (!station || !chartsMgr) return;

  chartsMgr.renderHourlyForecast(station, state.activeMetric);
  renderDailyPeaks(station);

  const forecast = generate12MonthForecast(station, state.scenario);
  chartsMgr.renderMonthlyPrediction(forecast);
  document.getElementById('predAnnualAvg').textContent = `${forecast.annualAvg} AQI`;
  document.getElementById('predPeakMonth').textContent = forecast.peakLabel;
}

function renderComparisonTable() {
  const tbody = document.getElementById('comparisonBody');
  const sorted = [...state.stations].sort((a, b) => {
    const getVal = (s) => {
      switch (state.sortKey) {
        case 'name': return s.name;
        case 'aqi': return s.current.aqi;
        case 'pm2_5': return s.current.pm2_5;
        case 'ozone': return s.current.ozone;
        case 'pm10': return s.current.pm10;
        case 'no2': return s.current.no2;
        case 'temp': return s.weather.temp;
        case 'wind': return s.weather.windSpeed;
        case 'peak24h': return s.peak24h;
        default: return s.current.aqi;
      }
    };
    const va = getVal(a);
    const vb = getVal(b);
    if (typeof va === 'string') {
      return state.sortDir === 'asc' ? va.localeCompare(vb) : vb.localeCompare(va);
    }
    return state.sortDir === 'asc' ? va - vb : vb - va;
  });

  tbody.innerHTML = sorted
    .map((s) => {
      const cat = getAqiCategory(s.current.aqi);
      const isActive = s.id === state.activeStationId;
      return `
        <tr data-station-id="${s.id}" class="${isActive ? 'active-row' : ''}">
          <td><strong>${s.name}</strong><br><span style="font-size:11px;color:var(--text-muted)">${s.county}</span></td>
          <td class="num"><strong style="color:${cat.color}">${s.current.aqi}</strong></td>
          <td><span class="table-badge" style="color:${cat.color};background:${cat.bg}">${cat.short}</span></td>
          <td class="num">${s.current.pm2_5}</td>
          <td class="num">${s.current.ozone}</td>
          <td class="num">${s.current.pm10}</td>
          <td class="num">${s.current.no2}</td>
          <td class="num">${s.weather.temp}°F</td>
          <td class="num">${s.weather.windSpeed} mph ${s.weather.windDir}</td>
          <td class="num">${s.peak24h}</td>
        </tr>
      `;
    })
    .join('');

  tbody.querySelectorAll('tr').forEach((row) => {
    row.addEventListener('click', () => selectStation(row.dataset.stationId, true));
  });
}

function selectStation(stationId, panMap = false) {
  state.activeStationId = stationId;
  renderStationStrip();
  renderHeroCard();
  renderPollutantCards();
  renderCharts();
  renderComparisonTable();

  if (mapCtrl) {
    mapCtrl.renderStations(state.stations, state.activeStationId);
    if (panMap) mapCtrl.focusStation(getActiveStation());
  }
}

async function loadData() {
  const statusText = document.getElementById('statusText');
  statusText.textContent = 'Refreshing live DFW telemetry…';

  const [telemetry, alerts] = await Promise.all([fetchAllStationData(), fetchDfwAlerts()]);
  state.stations = telemetry.stations;
  state.isLive = telemetry.isLive;
  state.updatedAt = telemetry.updatedAt;

  renderStatus();
  renderAlerts(alerts);
  selectStation(state.activeStationId, false);
}

function bindEvents() {
  document.getElementById('themeToggle').addEventListener('click', toggleTheme);
  document.getElementById('refreshBtn').addEventListener('click', loadData);
  document.getElementById('exportCsvBtn').addEventListener('click', () => exportStationsCsv(state.stations));
  document.getElementById('resetMapBtn').addEventListener('click', () => mapCtrl?.resetView());

  document.getElementById('kmlToggle').addEventListener('change', (e) => {
    mapCtrl?.toggleHistoricalKml(e.target.checked);
  });

  // Forecast metric tabs
  document.querySelectorAll('#forecastMetricTabs .tab-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('#forecastMetricTabs .tab-btn').forEach((b) => {
        b.classList.remove('active');
        b.setAttribute('aria-selected', 'false');
      });
      btn.classList.add('active');
      btn.setAttribute('aria-selected', 'true');
      state.activeMetric = btn.dataset.metric;
      renderCharts();
    });
  });

  // 12-month prediction scenario selector
  document.getElementById('scenarioSelect').addEventListener('change', (e) => {
    state.scenario = e.target.value;
    renderCharts();
  });

  // Quick station search
  document.getElementById('stationSearch').addEventListener('input', (e) => {
    const q = e.target.value.trim().toLowerCase();
    if (!q) return;
    const match = state.stations.find(
      (s) => s.name.toLowerCase().includes(q) || s.county.toLowerCase().includes(q)
    );
    if (match && match.id !== state.activeStationId) {
      selectStation(match.id, true);
    }
  });

  // Sortable table headers
  document.querySelectorAll('#comparisonTable th[data-sort]').forEach((th) => {
    th.addEventListener('click', () => {
      const key = th.dataset.sort;
      if (state.sortKey === key) {
        state.sortDir = state.sortDir === 'asc' ? 'desc' : 'asc';
      } else {
        state.sortKey = key;
        state.sortDir = key === 'name' ? 'asc' : 'desc';
      }
      renderComparisonTable();
    });
  });
}

document.addEventListener('DOMContentLoaded', async () => {
  initTheme();
  mapCtrl = new DfwMapController('dfwMap', (id, pan) => selectStation(id, pan));
  mapCtrl.setTheme(document.documentElement.getAttribute('data-theme'));
  chartsMgr = new ChartsManager();

  bindEvents();
  await loadData();
});
