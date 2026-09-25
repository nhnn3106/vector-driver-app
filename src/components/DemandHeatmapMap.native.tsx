import React, { useEffect, useRef, useState } from 'react';
import { StyleSheet } from 'react-native';
import WebView from 'react-native-webview';
import type { WebViewMessageEvent } from 'react-native-webview';

import { CONFIG } from '../constants/config';
import { DriverColors } from '../constants/driver-theme';
import type { DemandCell } from '../types';
import type { DemandHeatmapMapProps } from './DemandHeatmapMap.types';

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
      // Checkerboard: each grid cell is drawn as its real square, coloured by level,
      // below the first label layer so street names stay readable.
      var labelLayer = (map.getStyle().layers || []).find(function (layer) { return layer.type === 'symbol'; });
      var beforeId = labelLayer ? labelLayer.id : undefined;
      map.addLayer({
        id: 'demand-cells',
        type: 'fill',
        source: 'demand',
        paint: {
          'fill-color': ['match', ['get', 'level'], 'HIGH', '#EF4444', 'MEDIUM', '#F59E0B', '#22C55E'],
          'fill-opacity': ['interpolate', ['linear'], ['get', 'score'], 0, 0.3, 1, 0.6],
        },
      }, beforeId);
      map.addLayer({
        id: 'demand-cells-outline',
        type: 'line',
        source: 'demand',
        paint: {
          'line-color': ['match', ['get', 'level'], 'HIGH', '#B91C1C', 'MEDIUM', '#B45309', '#15803D'],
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

  useEffect(() => {
    const raw = JSON.stringify({
      driver: location ? { lat: location.latitude, lng: location.longitude } : null,
      cells,
      cellSizeDeg,
      recenterKey,
    });
    if (!isMapReady.current) {
      pendingMessage.current = raw;
      return;
    }
    webViewRef.current?.postMessage(raw);
  }, [location?.latitude, location?.longitude, cells, cellSizeDeg, recenterKey]);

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
      onSelectCell(message.cell ?? null);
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
