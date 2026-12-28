#!/usr/bin/env python3
"""Fetch a daily DFW environmental telemetry snapshot for GitHub Pages.

Uses only the Python standard library so GitHub Actions can run it with zero
pip installs. Output is written to data/latest-snapshot.json.
"""

from __future__ import annotations

import json
import urllib.error
import urllib.parse
import urllib.request
from datetime import datetime, timezone
from pathlib import Path

STATIONS = [
    {"id": "denton", "name": "Denton", "county": "Denton County, TX", "lat": 33.2148, "lon": -97.1331},
    {"id": "dallas", "name": "Dallas", "county": "Dallas County, TX", "lat": 32.7767, "lon": -96.7970},
    {"id": "fort-worth", "name": "Fort Worth", "county": "Tarrant County, TX", "lat": 32.7555, "lon": -97.3308},
    {"id": "arlington", "name": "Arlington", "county": "Tarrant County, TX", "lat": 32.7357, "lon": -97.1081},
    {"id": "plano", "name": "Plano / Frisco", "county": "Collin County, TX", "lat": 33.0198, "lon": -96.6989},
    {"id": "irving", "name": "Irving / DFW", "county": "Dallas County, TX", "lat": 32.8998, "lon": -97.0403},
]


def fetch_json(url: str, timeout: int = 15) -> dict | None:
    req = urllib.request.Request(
        url,
        headers={"User-Agent": "Dallas-Environmental-Dashboard/1.0 (github.com/kevinlwebb)"},
    )
    try:
        with urllib.request.urlopen(req, timeout=timeout) as resp:
            return json.loads(resp.read().decode("utf-8"))
    except (urllib.error.URLError, TimeoutError, json.JSONDecodeError) as exc:
        print(f"Warning: failed to fetch {url}: {exc}")
        return None


def fetch_station_snapshot(station: dict) -> dict:
    aq_params = urllib.parse.urlencode({
        "latitude": station["lat"],
        "longitude": station["lon"],
        "current": "us_aqi,pm2_5,pm10,ozone,nitrogen_dioxide,sulphur_dioxide,carbon_monoxide,uv_index",
        "timezone": "America/Chicago",
    })
    wx_params = urllib.parse.urlencode({
        "latitude": station["lat"],
        "longitude": station["lon"],
        "current": "temperature_2m,relative_humidity_2m,wind_speed_10m,wind_direction_10m",
        "temperature_unit": "fahrenheit",
        "wind_speed_unit": "mph",
        "timezone": "America/Chicago",
    })

    aq = fetch_json(f"https://air-quality-api.open-meteo.com/v1/air-quality?{aq_params}") or {}
    wx = fetch_json(f"https://api.open-meteo.com/v1/forecast?{wx_params}") or {}

    return {
        "id": station["id"],
        "name": station["name"],
        "county": station["county"],
        "lat": station["lat"],
        "lon": station["lon"],
        "air_quality": aq.get("current", {}),
        "weather": wx.get("current", {}),
    }


def main() -> None:
    root = Path(__file__).resolve().parent.parent
    out_dir = root / "data"
    out_dir.mkdir(parents=True, exist_ok=True)

    stations_data = [fetch_station_snapshot(s) for s in STATIONS]
    nws = fetch_json("https://api.weather.gov/alerts/active?area=TX&status=actual") or {}
    dfw_counties = ("Dallas", "Denton", "Tarrant", "Collin")
    alerts = []
    for feat in nws.get("features", []):
        props = feat.get("properties", {})
        area = props.get("areaDesc", "")
        if any(c in area for c in dfw_counties):
            alerts.append({
                "event": props.get("event"),
                "severity": props.get("severity"),
                "headline": props.get("headline"),
                "areaDesc": area,
                "expires": props.get("expires"),
            })

    payload = {
        "generated_at_utc": datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
        "source": "Open-Meteo Air Quality & Weather + NWS Alerts",
        "stations": stations_data,
        "nws_alerts": alerts[:10],
    }

    out_path = out_dir / "latest-snapshot.json"
    out_path.write_text(json.dumps(payload, indent=2) + "\n", encoding="utf-8")
    print(f"Wrote {out_path} ({len(stations_data)} stations, {len(alerts)} DFW alerts)")


if __name__ == "__main__":
    main()
