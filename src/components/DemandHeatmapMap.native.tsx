import React, { useEffect, useMemo, useRef, useState } from 'react';
import { StyleSheet } from 'react-native';
import WebView from 'react-native-webview';
import type { WebViewMessageEvent } from 'react-native-webview';

import { CONFIG } from '../constants/config';
import { DriverColors } from '../constants/driver-theme';
import type { DemandCell } from '../types';
import { bandColor, bandIndexOf, bandOutlineColor, DRIVER_ICON_COLOR } from './demandBands';
import type { DemandHeatmapMapProps } from './DemandHeatmapMap.types';

// Icon xe tải (Lucide "truck", ISC) giống marker tài xế trên web doanh nghiệp.
const TRUCK_SVG =
  '<svg xmlns="http://www.w3.org/2000/svg" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="white" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">' +
  '<path d="M14 18V6a2 2 0 0 0-2-2H4a2 2 0 0 0-2 2v11a1 1 0 0 0 1 1h2"/><path d="M15 18H9"/>' +
  '<path d="M19 18h2a1 1 0 0 0 1-1v-3.65a1 1 0 0 0-.22-.624l-3.48-4.35A1 1 0 0 0 17.52 8H14"/>' +
  '<circle cx="17" cy="18" r="2"/><circle cx="7" cy="18" r="2"/></svg>';

// Same approach as RouteMap.native.tsx: Mapbox GL JS inside a WebView, so it
// runs in Expo Go without a custom dev build.
const buildMapHtml = (accessToken: string, initialLat: number, initialLng: number) => `
<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="initial-scale=1,maximum-scale=1,user-scalable=no" />
  <link href="https://api.mapbox.com/mapbox-gl-js/v3.29.0/mapbox-gl.css" rel="stylesheet" />
  <script src="https://api.mapbox.com/mapbox-gl-js/v3.29.0/mapbox-gl.js"></script>
  <style>
    html, body, #map { position: absolute; inset: 0; width: 100%; height: 100%; margin: 0; padding: 0; }
    .driver-marker {
      width: 34px; height: 34px; border-radius: 17px;
      background: rgba(255,255,255,0.85);
      border: 3px solid ${DriverColors.primary};
      display: flex; align-items: center; justify-content: center;
    }
    .driver-marker .dot { width: 12px; height: 12px; border-radius: 6px; background: ${DriverColors.primary}; }
    .other-driver {
      width: 26px; height: 26px; border-radius: 13px; box-sizing: border-box;
      background: ${DRIVER_ICON_COLOR}; border: 2px solid #fff;
      box-shadow: 0 3px 8px rgba(0,0,0,0.25);
      display: flex; align-items: center; justify-content: center;
      pointer-events: none;
    }
  </style>
</head>
<body>
  <div id="map"></div>
  <script>
    mapboxgl.accessToken = ${JSON.stringify(accessToken)};
    var map = new mapboxgl.Map({
      container: 'map',
      style: 'mapbox://styles/mapbox/streets-v12',
      center: [${initialLng}, ${initialLat}],
      zoom: 12.5,
      dragRotate: false,
      pitchWithRotate: false,
      attributionControl: false,
    });
    map.touchZoomRotate.disableRotation();

    var driverMarker = null;
    var styleReady = false;
    var pendingCells = null;
    var lastRecenterKey = null;

    function send(message) {
      window.ReactNativeWebView && window.ReactNativeWebView.postMessage(JSON.stringify(message));
    }

    function ensureLayers() {
      if (map.getSource('demand')) return;
      map.addSource('demand', { type: 'geojson', data: { type: 'FeatureCollection', features: [] } });
      // Checkerboard: each grid cell is drawn as its real square, coloured by its
      // order band, below the first label layer so street names stay readable.
      var labelLayer = (map.getStyle().layers || []).find(function (layer) { return layer.type === 'symbol'; });
      var beforeId = labelLayer ? labelLayer.id : undefined;
      map.addLayer({
        id: 'demand-cells',
        type: 'fill',
        source: 'demand',
        paint: {
          'fill-color': ['get', 'color'],
          'fill-opacity': 0.5,
        },
      }, beforeId);
      map.addLayer({
        id: 'demand-cells-outline',
        type: 'line',
        source: 'demand',
        paint: {
          'line-color': ['get', 'outline'],
          'line-width': ['interpolate', ['linear'], ['zoom'], 10, 0.5, 15, 1.5],
          'line-opacity': 0.8,
        },
      }, beforeId);
      map.on('click', 'demand-cells', function (event) {
        var feature = event.features && event.features[0];
        if (!feature) return;
        send({ type: 'select', cell: feature.properties });
      });
      map.on('click', function (event) {
        var hit = map.queryRenderedFeatures(event.point, { layers: ['demand-cells'] });
        if (!hit.length) send({ type: 'select', cell: null });
      });
    }

    var cellSizeDeg = 0.01;

    function applyCells(cells) {
      if (!styleReady) { pendingCells = cells; return; }
      ensureLayers();
      var half = cellSizeDeg / 2;
      map.getSource('demand').setData({
        type: 'FeatureCollection',
        features: cells.map(function (cell) {
          var west = cell.lng - half, east = cell.lng + half;
          var south = cell.lat - half, north = cell.lat + half;
          return {
            type: 'Feature',
            properties: cell,
            geometry: {
              type: 'Polygon',
              coordinates: [[[west, south], [east, south], [east, north], [west, north], [west, south]]],
            },
          };
        }),
      });
    }

    var otherDriverMarkers = [];
    var truckSvg = ${JSON.stringify(TRUCK_SVG)};

    function applyDrivers(drivers) {
      otherDriverMarkers.forEach(function (marker) { marker.remove(); });
      otherDriverMarkers = drivers.map(function (driver) {
        var el = document.createElement('div');
        el.className = 'other-driver';
        el.innerHTML = truckSvg;
        return new mapboxgl.Marker({ element: el, anchor: 'center' })
          .setLngLat([driver.lng, driver.lat]).addTo(map);
      });
    }

    function applyState(state) {
      if (state.driver) {
        if (!driverMarker) {
          var el = document.createElement('div');
          el.className = 'driver-marker';
          el.innerHTML = '<div class="dot"></div>';
          driverMarker = new mapboxgl.Marker({ element: el, anchor: 'center' })
            .setLngLat([state.driver.lng, state.driver.lat]).addTo(map);
        } else {
          driverMarker.setLngLat([state.driver.lng, state.driver.lat]);
        }
        if (state.recenterKey !== lastRecenterKey) {
          lastRecenterKey = state.recenterKey;
          map.easeTo({ center: [state.driver.lng, state.driver.lat], duration: 800 });
        }
      }
      if (state.cellSizeDeg) cellSizeDeg = state.cellSizeDeg;
      applyCells(state.cells || []);
      applyDrivers(state.drivers || []);
    }

    map.on('load', function () {
      styleReady = true;
      if (pendingCells) { applyCells(pendingCells); pendingCells = null; }
    });

    function handleMessage(event) { applyState(JSON.parse(event.data)); }
    document.addEventListener('message', handleMessage);
    window.addEventListener('message', handleMessage);
    send({ type: 'ready' });
  </script>
</body>
</html>
`;

export default function DemandHeatmapMap({
  location,
  cells,
  bands,
  drivers,
  cellSizeDeg,
  recenterKey,
  onSelectCell,
}: DemandHeatmapMapProps) {
  const webViewRef = useRef<WebView>(null);
  const isMapReady = useRef(false);
  const pendingMessage = useRef<string | null>(null);
  const [initialCenter] = useState({
    lat: location?.latitude ?? 10.8231,
    lng: location?.longitude ?? 106.6297,
  });

  const coloredCells = useMemo(
    () =>
      cells.map((cell) => {
        const index = bandIndexOf(cell.orders, bands);
        return {
          ...cell,
          color: bandColor(index, bands.length),
          outline: bandOutlineColor(index, bands.length),
        };
      }),
    [cells, bands],
  );

  useEffect(() => {
    const raw = JSON.stringify({
      driver: location ? { lat: location.latitude, lng: location.longitude } : null,
      cells: coloredCells,
      drivers,
      cellSizeDeg,
      recenterKey,
    });
    if (!isMapReady.current) {
      pendingMessage.current = raw;
      return;
    }
    webViewRef.current?.postMessage(raw);
  }, [location?.latitude, location?.longitude, coloredCells, drivers, cellSizeDeg, recenterKey]);

  const handleMessage = (event: WebViewMessageEvent) => {
    let message: { type?: string; cell?: DemandCell | null };
    try {
      message = JSON.parse(event.nativeEvent.data);
    } catch {
      return;
    }
    if (message.type === 'ready') {
      isMapReady.current = true;
      if (pendingMessage.current) {
        webViewRef.current?.postMessage(pendingMessage.current);
        pendingMessage.current = null;
      }
    } else if (message.type === 'select') {
      const cell = message.cell;
      onSelectCell(
        cell ? { lat: cell.lat, lng: cell.lng, orders: cell.orders, drivers: cell.drivers } : null,
      );
    }
  };

  return (
    <WebView
      ref={webViewRef}
      style={styles.map}
      originWhitelist={['*']}
      // Mapbox GL JS needs a real origin for its tile-decoding Web Worker.
      source={{
        html: buildMapHtml(CONFIG.MAPBOX_ACCESS_TOKEN, initialCenter.lat, initialCenter.lng),
        baseUrl: 'https://localhost',
      }}
      javaScriptEnabled
      domStorageEnabled
      onMessage={handleMessage}
    />
  );
}

const styles = StyleSheet.create({
  map: {
    ...StyleSheet.absoluteFill,
  },
});
