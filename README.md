# Dallas–Fort Worth Environmental Dashboard (D.E.D)

Originally created for **DFW Open Data Day**, the Dallas–Fort Worth Environmental Dashboard (D.E.D) is a live, zero-backend environmental telemetry and Air Quality Index (AQI) forecasting web application for **Denton, Dallas, Fort Worth, Arlington, Plano / Frisco, and Irving / DFW**.

## Features

- **Live Multi-Station DFW Telemetry**: Real-time US AQI, PM₂.₅, PM₁₀, Ozone (O₃), NO₂, SO₂, CO, UV Index, temperature, humidity, and wind conditions across 6 North Texas stations via the [Open-Meteo Air Quality](https://open-meteo.com/en/docs/air-quality-api) and [Weather](https://open-meteo.com/en/docs) APIs (no API keys required).
- **Interactive DFW Air Quality Map**: Powered by **Leaflet 1.9.4** and **OpenStreetMap** with custom EPA color-coded AQI markers, influence rings, station popups, and an optional toggle to overlay the original **2019 AirNow KML** dataset (`airnow_today.kml`).
- **5-Day Hourly Forecast**: Interactive Chart.js area charts for US AQI, PM₂.₅, O₃, and PM₁₀ alongside 5-day daily peak AQI summaries.
- **12-Month AQI Prediction Model**: Seasonal statistical projection calibrated to live conditions with 95% confidence intervals and interactive scenario stress-testing (*Baseline*, *Hot Summer / High Ozone*, *Regional Smoke Event*, and *Clean Transit Adoption*).
- **EPA Health Guidance & Live NWS Advisories**: Dynamic health recommendations tailored to the active station's AQI category plus live National Weather Service advisories for Dallas, Denton, Tarrant, and Collin counties.
- **Regional Comparison & Export**: Sortable DFW Metroplex station comparison table, quick station search, dark/light theme toggle, and one-click CSV export.

## Project Structure

```text
├── index.html          # Dashboard layout and semantic markup
├── css/
│   └── styles.css      # Responsive dark/light theme UI and EPA AQI tokens
├── js/
│   ├── app.js          # Main state & UI controller
│   ├── data.js         # DFW station catalog, Open-Meteo & NWS fetchers, CSV export
│   ├── forecast.js     # 12-month seasonal AQI prediction model & scenarios
│   ├── map.js          # Leaflet map controller & native 2019 KML parser
│   └── charts.js       # Chart.js 5-day forecast & 12-month prediction charts
└── airnow_today.kml    # Original 2019 AirNow KML snapshot (optional map overlay)
```

## Running Locally

Because the app uses ES modules and fetches `airnow_today.kml`, serve it with any local static web server:

```bash
python3 -m http.server 8080
```

Then open `http://localhost:8080` in your browser.

## Deployment

This project is a static web application with no build step required — it can be deployed directly to **GitHub Pages** from the repository root.

## Original DFW Open Data Day Links

- [TechMill Denton Event](https://www.meetup.com/TechmillDenton/events/259267642/)
- [AirNow Dallas–Fort Worth](https://www.airnow.gov/)
- [DFW Open Data Day](https://www.dfwopendataday.com/)
