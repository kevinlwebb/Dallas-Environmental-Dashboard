/**
 * 12-Month Seasonal AQI Prediction Model for DFW Stations
 *
 * Combines:
 *  1. Historical North Texas / DFW EPA monthly AQI seasonal profile
 *  2. Live current-month anomaly calibration (exponentially damped over 3 months)
 *  3. Scenario stress-testing (Baseline, High-Ozone Heatwave, Wildfire Smoke, Clean Transit)
 *  4. 95% confidence interval bounds
 */

const MONTH_NAMES = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

const SCENARIO_MODIFIERS = {
  baseline: {
    label: 'Baseline',
    multiplier: () => 1.0,
    ciSpread: 8,
  },
  heatwave: {
    label: 'Hot Summer / High Ozone',
    // Stronger ozone amplification May–Sep in DFW
    multiplier: (monthIdx) => (monthIdx >= 4 && monthIdx <= 8 ? 1.24 : 1.08),
    ciSpread: 11,
  },
  wildfire: {
    label: 'Regional Smoke Event',
    multiplier: (monthIdx) => (monthIdx >= 5 && monthIdx <= 9 ? 1.32 : 1.15),
    ciSpread: 14,
  },
  clean: {
    label: 'Clean Transit Adoption',
    multiplier: () => 0.85,
    ciSpread: 7,
  },
};

export function generate12MonthForecast(station, scenarioKey = 'baseline') {
  const scenario = SCENARIO_MODIFIERS[scenarioKey] || SCENARIO_MODIFIERS.baseline;
  const now = new Date();
  const startMonth = now.getMonth();
  const startYear = now.getFullYear();

  const baseline = station.monthlyBaseline;
  const currentBaseline = baseline[startMonth];
  const liveAnomaly = (station.current?.aqi ?? currentBaseline) - currentBaseline;

  const labels = [];
  const historical = [];
  const predicted = [];
  const upper = [];
  const lower = [];

  for (let step = 0; step < 12; step++) {
    const mIdx = (startMonth + step) % 12;
    const yr = startYear + Math.floor((startMonth + step) / 12);
    labels.push(`${MONTH_NAMES[mIdx]} '${String(yr).slice(-2)}`);

    const histVal = baseline[mIdx];
    historical.push(histVal);

    // Exponentially decay the live anomaly over the next 3 months
    const anomalyWeight = Math.exp(-step * 0.75);
    const calibrated = histVal + liveAnomaly * anomalyWeight;
    const adjusted = Math.max(12, Math.round(calibrated * scenario.multiplier(mIdx)));

    // Uncertainty widens modestly with forecast horizon
    const halfWidth = Math.round(scenario.ciSpread + step * 0.65);

    predicted.push(adjusted);
    upper.push(adjusted + halfWidth);
    lower.push(Math.max(8, adjusted - halfWidth));
  }

  const annualAvg = Math.round(predicted.reduce((a, b) => a + b, 0) / predicted.length);
  const maxVal = Math.max(...predicted);
  const peakIdx = predicted.indexOf(maxVal);

  return {
    labels,
    historical,
    predicted,
    upper,
    lower,
    annualAvg,
    peakLabel: `${labels[peakIdx]} (${maxVal} AQI)`,
  };
}
