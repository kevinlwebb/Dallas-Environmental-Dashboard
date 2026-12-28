/**
 * DFW Station Catalog, EPA AQI Engine, Live Open-Meteo & NWS Data Fetchers
 */

export const DFW_STATIONS = [
  {
    id: 'denton',
    name: 'Denton',
    county: 'Denton County, TX',
    lat: 33.2148,
    lon: -97.1331,
    // Historical monthly average US AQI baseline (Jan..Dec) for North Texas / Denton
    monthlyBaseline: [41, 43, 48, 52, 57, 64, 71, 74, 62, 51, 44, 40],
  },
  {
    id: 'dallas',
    name: 'Dallas',
    county: 'Dallas County, TX',
    lat: 32.7767,
    lon: -96.7970,
    monthlyBaseline: [45, 47, 52, 56, 61, 68, 75, 78, 66, 55, 48, 44],
  },
  {
    id: 'fort-worth',
    name: 'Fort Worth',
    county: 'Tarrant County, TX',
    lat: 32.7555,
    lon: -97.3308,
    monthlyBaseline: [43, 45, 50, 54, 59, 66, 73, 76, 64, 53, 46, 42],
  },
  {
    id: 'arlington',
    name: 'Arlington',
    county: 'Tarrant County, TX',
    lat: 32.7357,
    lon: -97.1081,
    monthlyBaseline: [44, 46, 51, 55, 60, 67, 74, 77, 65, 54, 47, 43],
  },
  {
    id: 'plano',
    name: 'Plano / Frisco',
    county: 'Collin County, TX',
    lat: 33.0198,
    lon: -96.6989,
    monthlyBaseline: [40, 42, 47, 51, 56, 63, 70, 72, 60, 50, 43, 39],
  },
  {
    id: 'irving',
    name: 'Irving / DFW',
    county: 'Dallas County, TX',
    lat: 32.8998,
    lon: -97.0403,
    monthlyBaseline: [46, 48, 53, 57, 62, 69, 76, 79, 67, 56, 49, 45],
  },
];

export const EPA_CATEGORIES = [
  {
    max: 50,
    label: 'Good',
    short: 'Good',
    color: '#10b981',
    bg: 'rgba(16, 185, 129, 0.16)',
    guidance:
      'Air quality is satisfactory and air pollution poses little or no risk. Ideal conditions for outdoor exercise and open-window ventilation.',
  },
  {
    max: 100,
    label: 'Moderate',
    short: 'Moderate',
    color: '#f59e0b',
    bg: 'rgba(245, 158, 11, 0.16)',
    guidance:
      'Air quality is acceptable; however, unusually sensitive individuals (asthma, respiratory conditions) should consider reducing prolonged outdoor exertion.',
  },
  {
    max: 150,
    label: 'Unhealthy for Sensitive Groups',
    short: 'Sensitive',
    color: '#f97316',
    bg: 'rgba(249, 115, 22, 0.18)',
    guidance:
      'Children, older adults, and people with heart or lung disease should reduce prolonged or heavy outdoor exertion. Keep rescue inhalers handy.',
  },
  {
    max: 200,
    label: 'Unhealthy',
    short: 'Unhealthy',
    color: '#ef4444',
    bg: 'rgba(239, 68, 68, 0.18)',
    guidance:
      'Everyone may begin to experience health effects. Limit vigorous outdoor activity, close windows, and run HEPA indoor air filtration if available.',
  },
  {
    max: 300,
    label: 'Very Unhealthy',
    short: 'Very Unhealthy',
    color: '#a855f7',
    bg: 'rgba(168, 85, 247, 0.18)',
    guidance:
      'Health alert: risk of health effects is increased for everyone. Avoid outdoor physical activity and wear a well-fitting N95/KN95 mask if going outside.',
  },
  {
    max: Infinity,
    label: 'Hazardous',
    short: 'Hazardous',
    color: '#b91c1c',
    bg: 'rgba(185, 28, 28, 0.22)',
    guidance:
      'Emergency conditions: everyone should remain indoors with windows sealed and air purifiers running on high.',
  },
];

export function getAqiCategory(aqi) {
  const val = Number.isFinite(aqi) ? aqi : 0;
  return EPA_CATEGORIES.find((c) => val <= c.max) || EPA_CATEGORIES[EPA_CATEGORIES.length - 1];
}

export function windDegreesToCompass(deg) {
  if (!Number.isFinite(deg)) return '';
  const dirs = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
  return dirs[Math.round(deg / 45) % 8];
}

export function getPrimaryPollutant(current) {
  // Compare pollutants normalized to EPA/WHO moderate thresholds
  const candidates = [
    { name: 'PM₂.₅ (Fine Dust)', ratio: (current.pm2_5 || 0) / 35.4 },
    { name: 'Ozone (O₃)', ratio: (current.ozone || 0) / 140 },
    { name: 'PM₁₀ (Coarse Dust)', ratio: (current.pm10 || 0) / 154 },
    { name: 'Nitrogen Dioxide (NO₂)', ratio: (current.nitrogen_dioxide || 0) / 100 },
  ];
  candidates.sort((a, b) => b.ratio - a.ratio);
  return candidates[0].name;
}

/**
 * Fetch live Air Quality + Weather telemetry for all 6 DFW stations in 2 batched requests
 */
export async function fetchAllStationData() {
  const lats = DFW_STATIONS.map((s) => s.lat).join(',');
  const lons = DFW_STATIONS.map((s) => s.lon).join(',');

  const aqUrl = `https://air-quality-api.open-meteo.com/v1/air-quality?latitude=${lats}&longitude=${lons}&current=us_aqi,pm10,pm2_5,ozone,nitrogen_dioxide,sulphur_dioxide,carbon_monoxide,uv_index&hourly=us_aqi,pm2_5,pm10,ozone&forecast_days=5&timezone=America/Chicago`;
  const weatherUrl = `https://api.open-meteo.com/v1/forecast?latitude=${lats}&longitude=${lons}&current=temperature_2m,relative_humidity_2m,wind_speed_10m,wind_direction_10m&temperature_unit=fahrenheit&wind_speed_unit=mph&timezone=America/Chicago`;

  try {
    const [aqRes, wRes] = await Promise.all([fetch(aqUrl), fetch(weatherUrl)]);
    if (!aqRes.ok || !wRes.ok) throw new Error('Open-Meteo HTTP error');

    const aqJson = await aqRes.json();
    const wJson = await wRes.json();

    const aqList = Array.isArray(aqJson) ? aqJson : [aqJson];
    const wList = Array.isArray(wJson) ? wJson : [wJson];

    const stations = DFW_STATIONS.map((meta, idx) => {
      const aq = aqList[idx] || {};
      const w = wList[idx] || {};
      const current = aq.current || {};
      const hourly = aq.hourly || { time: [], us_aqi: [], pm2_5: [], pm10: [], ozone: [] };
      const next24 = (hourly.us_aqi || []).slice(0, 24).filter(Number.isFinite);
      const peak24h = next24.length ? Math.max(...next24) : current.us_aqi || 0;

      return {
        ...meta,
        current: {
          aqi: Math.round(current.us_aqi ?? 0),
          pm2_5: +(current.pm2_5 ?? 0).toFixed(1),
          pm10: +(current.pm10 ?? 0).toFixed(1),
          ozone: +(current.ozone ?? 0).toFixed(1),
          no2: +(current.nitrogen_dioxide ?? 0).toFixed(1),
          so2: +(current.sulphur_dioxide ?? 0).toFixed(1),
          co: Math.round(current.carbon_monoxide ?? 0),
          uv: +(current.uv_index ?? 0).toFixed(1),
          time: current.time || new Date().toISOString(),
        },
        weather: {
          temp: Math.round(w.current?.temperature_2m ?? 72),
          humidity: Math.round(w.current?.relative_humidity_2m ?? 45),
          windSpeed: +(w.current?.wind_speed_10m ?? 6).toFixed(1),
          windDir: windDegreesToCompass(w.current?.wind_direction_10m),
        },
        hourly,
        peak24h: Math.round(peak24h),
      };
    });

    return { isLive: true, updatedAt: new Date(), stations };
  } catch (err) {
    console.warn('Live API unavailable, using fallback telemetry:', err);
    return buildFallbackData();
  }
}

/**
 * Fetch active National Weather Service alerts for DFW counties (TX)
 */
export async function fetchDfwAlerts() {
  try {
    const res = await fetch('https://api.weather.gov/alerts/active?area=TX', {
      headers: { Accept: 'application/geo+json' },
    });
    if (!res.ok) return [];
    const data = await res.json();
    const dfwKeywords = ['dallas', 'denton', 'tarrant', 'collin', 'fort worth', 'arlington'];
    const features = data.features || [];

    return features
      .filter((f) => {
        const area = (f.properties?.areaDesc || '').toLowerCase();
        return dfwKeywords.some((kw) => area.includes(kw));
      })
      .slice(0, 3)
      .map((f) => ({
        event: f.properties.event,
        headline: f.properties.headline || f.properties.event,
        severity: f.properties.severity,
      }));
  } catch {
    return [];
  }
}

/**
 * Graceful offline fallback dataset so the dashboard always renders richly
 */
function buildFallbackData() {
  const now = new Date();
  const hours = Array.from({ length: 120 }, (_, i) => {
    const d = new Date(now.getTime() + i * 3600 * 1000);
    return d.toISOString().slice(0, 16);
  });

  const baseOffsets = [38, 46, 42, 44, 36, 48];
  const stations = DFW_STATIONS.map((meta, idx) => {
    const base = baseOffsets[idx];
    const us_aqi = hours.map((_, h) =>
      Math.max(15, Math.round(base + 12 * Math.sin((h - 6) * (Math.PI / 12)) + (idx % 3) * 3))
    );
    const pm2_5 = us_aqi.map((a) => +(a * 0.24).toFixed(1));
    const pm10 = us_aqi.map((a) => +(a * 0.42).toFixed(1));
    const ozone = us_aqi.map((a) => +(a * 1.35).toFixed(1));

    return {
      ...meta,
      current: {
        aqi: us_aqi[0],
        pm2_5: pm2_5[0],
        pm10: pm10[0],
        ozone: ozone[0],
        no2: +(14 + idx * 1.8).toFixed(1),
        so2: +(1.2 + idx * 0.3).toFixed(1),
        co: 210 + idx * 15,
        uv: 3.2,
        time: hours[0],
      },
      weather: {
        temp: 74 + (idx % 3),
        humidity: 44 + idx * 2,
        windSpeed: 8.5,
        windDir: 'S',
      },
      hourly: { time: hours, us_aqi, pm2_5, pm10, ozone },
      peak24h: Math.max(...us_aqi.slice(0, 24)),
    };
  });

  return { isLive: false, updatedAt: now, stations };
}

/**
 * Export current DFW telemetry table to CSV
 */
export function exportStationsCsv(stations) {
  const headers = [
    'Station',
    'County',
    'Latitude',
    'Longitude',
    'US_AQI',
    'Category',
    'PM2_5_ugm3',
    'Ozone_ugm3',
    'PM10_ugm3',
    'NO2_ugm3',
    'SO2_ugm3',
    'CO_ugm3',
    'Temp_F',
    'Humidity_Pct',
    'Wind_mph',
    '24h_Peak_AQI',
  ];

  const rows = stations.map((s) => [
    `"${s.name}"`,
    `"${s.county}"`,
    s.lat,
    s.lon,
    s.current.aqi,
    `"${getAqiCategory(s.current.aqi).label}"`,
    s.current.pm2_5,
    s.current.ozone,
    s.current.pm10,
    s.current.no2,
    s.current.so2,
    s.current.co,
    s.weather.temp,
    s.weather.humidity,
    s.weather.windSpeed,
    s.peak24h,
  ]);

  const csv = [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `dfw-environmental-dashboard-${new Date().toISOString().slice(0, 10)}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}
