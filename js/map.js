/**
 * Interactive DFW Air Quality Map (Leaflet 1.9.4)
 * Uses OpenStreetMap tiles (no API key required) with CSS dark-mode styling,
 * ResizeObserver for seamless layout resizing, and native DOMParser for the
 * optional 2019 AirNow KML historical overlay.
 */

import { getAqiCategory } from './data.js';

const DFW_CENTER = [32.96, -97.02];
const DFW_ZOOM = 9;

export class DfwMapController {
  constructor(containerId, onSelectStation) {
    this.onSelectStation = onSelectStation;
    this.map = L.map(containerId, {
      center: DFW_CENTER,
      zoom: DFW_ZOOM,
      zoomControl: true,
      scrollWheelZoom: true,
    });

    this.osmTiles = L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap contributors',
      maxZoom: 19,
    }).addTo(this.map);

    this.stationLayer = L.layerGroup().addTo(this.map);
    this.kmlLayer = null;
    this.kmlLoaded = false;

    const el = document.getElementById(containerId);
    if (el && typeof ResizeObserver !== 'undefined') {
      this.resizeObserver = new ResizeObserver(() => {
        this.map.invalidateSize();
      });
      this.resizeObserver.observe(el);
    }
  }

  setTheme() {
    // Dark/light map styling is handled smoothly via CSS filter on .leaflet-tile-pane
    this.map.invalidateSize();
  }

  resetView() {
    this.map.flyTo(DFW_CENTER, DFW_ZOOM, { duration: 0.65 });
  }

  focusStation(station) {
    if (!station) return;
    this.map.flyTo([station.lat, station.lon], 10, { duration: 0.65 });
  }

  renderStations(stations, activeId) {
    this.stationLayer.clearLayers();

    stations.forEach((station) => {
      const cat = getAqiCategory(station.current.aqi);
      const isSelected = station.id === activeId;

      // Soft AQI influence ring
      L.circle([station.lat, station.lon], {
        radius: isSelected ? 9500 : 6500,
        color: cat.color,
        weight: isSelected ? 2 : 1,
        opacity: isSelected ? 0.75 : 0.4,
        fillColor: cat.color,
        fillOpacity: isSelected ? 0.18 : 0.09,
        interactive: false,
      }).addTo(this.stationLayer);

      // Custom HTML AQI badge marker
      const icon = L.divIcon({
        className: `aqi-map-marker ${isSelected ? 'selected' : ''}`,
        html: `
          <div class="aqi-marker-badge" style="background:${cat.color}">${station.current.aqi}</div>
          <div class="aqi-marker-label">${station.name}</div>
        `,
        iconSize: [0, 0],
      });

      const marker = L.marker([station.lat, station.lon], {
        icon,
        zIndexOffset: isSelected ? 500 : 100,
      }).addTo(this.stationLayer);

      marker.bindPopup(`
        <div style="font-family:Inter,sans-serif;min-width:170px;">
          <div style="font-weight:800;font-size:14px;margin-bottom:4px;">${station.name}</div>
          <div style="font-size:12px;color:#64748b;margin-bottom:8px;">${station.county}</div>
          <div style="display:flex;justify-content:space-between;font-size:12px;margin-bottom:3px;">
            <span>US AQI:</span>
            <strong style="color:${cat.color}">${station.current.aqi} (${cat.short})</strong>
          </div>
          <div style="display:flex;justify-content:space-between;font-size:12px;margin-bottom:3px;">
            <span>PM₂.₅:</span><strong>${station.current.pm2_5} µg/m³</strong>
          </div>
          <div style="display:flex;justify-content:space-between;font-size:12px;margin-bottom:3px;">
            <span>Ozone (O₃):</span><strong>${station.current.ozone} µg/m³</strong>
          </div>
          <div style="display:flex;justify-content:space-between;font-size:12px;">
            <span>Weather:</span><strong>${station.weather.temp}°F · ${station.weather.windSpeed} mph ${station.weather.windDir}</strong>
          </div>
        </div>
      `);

      marker.on('click', () => {
        if (this.onSelectStation) this.onSelectStation(station.id, false);
      });
    });
  }

  /**
   * Toggle the original 2019 AirNow KML dataset (filtered to Texas & surrounding region)
   */
  async toggleHistoricalKml(enabled) {
    if (!enabled) {
      if (this.kmlLayer && this.map.hasLayer(this.kmlLayer)) {
        this.map.removeLayer(this.kmlLayer);
      }
      return;
    }

    if (this.kmlLoaded && this.kmlLayer) {
      this.kmlLayer.addTo(this.map);
      return;
    }

    try {
      const res = await fetch('./airnow_today.kml');
      if (!res.ok) throw new Error('KML not found');
      const text = await res.text();
      const xml = new DOMParser().parseFromString(text, 'application/xml');
      const placemarks = Array.from(xml.getElementsByTagName('Placemark'));

      const group = L.layerGroup();
      placemarks.forEach((pm) => {
        const coordsEl = pm.getElementsByTagName('coordinates')[0];
        if (!coordsEl) return;
        const [lonStr, latStr] = coordsEl.textContent.trim().split(',');
        const lon = parseFloat(lonStr);
        const lat = parseFloat(latStr);

        // Keep Texas & neighboring South-Central US markers for clean performance
        if (!Number.isFinite(lat) || !Number.isFinite(lon)) return;
        if (lat < 25 || lat > 37.5 || lon < -107 || lon > -92.5) return;

        const snippet =
          pm.getElementsByTagName('Snippet')[0]?.textContent?.trim() || 'AirNow Station';
        const styleUrl = pm.getElementsByTagName('styleUrl')[0]?.textContent || '';
        let color = '#38bdf8';
        if (styleUrl.includes('Good')) color = '#10b981';
        else if (styleUrl.includes('Moderate')) color = '#f59e0b';
        else if (styleUrl.includes('UnhealthySG')) color = '#f97316';
        else if (styleUrl.includes('Unhealthy')) color = '#ef4444';

        L.circleMarker([lat, lon], {
          radius: 6,
          color: '#fff',
          weight: 1.5,
          fillColor: color,
          fillOpacity: 0.85,
        })
          .bindPopup(
            `<strong>${snippet}</strong><br><span style="font-size:11px;color:#64748b">Historical 2019 AirNow KML Dataset</span>`
          )
          .addTo(group);
      });

      this.kmlLayer = group.addTo(this.map);
      this.kmlLoaded = true;
    } catch (err) {
      console.warn('Could not load historical KML overlay:', err);
    }
  }
}
