import React, { useEffect, useRef, useState } from 'react';
import { StyleSheet } from 'react-native';
import WebView from 'react-native-webview';

import { CONFIG } from '../constants/config';
import { DriverColors } from '../constants/driver-theme';
import type { RouteMapProps } from './RouteMap.types';

const getDistanceInMeters = (
  latitudeA: number,
  longitudeA: number,
  latitudeB: number,
  longitudeB: number,
) => {
  const earthRadius = 6371e3;
  const latitudeDelta = (latitudeB - latitudeA) * (Math.PI / 180);
  const longitudeDelta = (longitudeB - longitudeA) * (Math.PI / 180);
  const haversine =
    Math.sin(latitudeDelta / 2) * Math.sin(latitudeDelta / 2) +
    Math.cos(latitudeA * (Math.PI / 180)) *
      Math.cos(latitudeB * (Math.PI / 180)) *
      Math.sin(longitudeDelta / 2) *
      Math.sin(longitudeDelta / 2);

  return earthRadius * 2 * Math.atan2(Math.sqrt(haversine), Math.sqrt(1 - haversine));
};

// react-native-webview has no native map SDK to link, so this renders inside Expo
// Go — unlike @rnmapbox/maps or react-native-maps, which need a custom dev build.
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
    .stop-marker {
      width: 32px; height: 32px; border-radius: 16px;
      display: flex; align-items: center; justify-content: center;
      font-size: 16px; border: 2px solid #FFFFFF;
      box-shadow: 0 2px 3px rgba(15,23,42,0.3);
    }
    /* Điểm dừng hiện tại luôn nằm trên số thứ tự các điểm sau khi trùng toạ độ. */
    .stop-marker { z-index: 2; }
    .stop-pickup { background: #10B981; }
    .stop-delivery { background: #F97316; }
    .stop-upcoming {
      width: 26px; height: 26px; border-radius: 13px;
      display: flex; align-items: center; justify-content: center;
      color: #FFFFFF; font-size: 12px; font-weight: 800;
      border: 2px solid #FFFFFF; opacity: 0.92;
      box-shadow: 0 2px 3px rgba(15,23,42,0.3);
    }
    .stop-changed { border-color: #F59E0B; box-shadow: 0 0 0 3px rgba(245,158,11,0.45); }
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
      zoom: 15,
      dragRotate: false,
      pitchWithRotate: false,
      attributionControl: false,
    });
    map.touchZoomRotate.disableRotation();

    var driverMarker = null;
    var stopMarker = null;
    var stopMarkerKey = null;
    var upcomingMarkers = [];
    var upcomingKey = null;
    var styleReady = false;

    // Các điểm dừng còn lại, đánh số theo thứ tự tuyến; viền vàng cho stop mới/bị dời.
    function applyUpcoming(list) {
      var key = JSON.stringify(list || []);
      if (key === upcomingKey) return;
      upcomingKey = key;
      upcomingMarkers.forEach(function (marker) { marker.remove(); });
      upcomingMarkers = [];
      (list || []).forEach(function (stop) {
        var el = document.createElement('div');
        el.className = 'stop-upcoming ' + (stop.type === 'PICKUP' ? 'stop-pickup' : 'stop-delivery') + (stop.change ? ' stop-changed' : '');
        el.textContent = String(stop.sequence);
        upcomingMarkers.push(new mapboxgl.Marker({ element: el }).setLngLat([stop.lng, stop.lat]).addTo(map));
      });
    }
    var pendingRouteState = null;

    function ensureRouteLayer() {
      if (!map.getSource('route')) {
        map.addSource('route', {
          type: 'geojson',
          data: { type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates: [] } },
        });
        map.addLayer({
          id: 'route-line',
          type: 'line',
          source: 'route',
          layout: { 'line-cap': 'round', 'line-join': 'round' },
          paint: { 'line-color': '#2563EB', 'line-width': 6 },
        });
      }
    }

    // Markers are plain DOM overlays positioned from the map's camera state,
    // which is available the instant the Map is constructed — they don't need
    // the style/tiles to finish loading, so apply them right away instead of
    // waiting for 'load' like the route line (which does need the style).
    function applyMarkers(state) {
      if (state.driver) {
        if (!driverMarker) {
          var el = document.createElement('div');
          el.className = 'driver-marker';
          el.innerHTML = '<div class="dot"></div>';
          driverMarker = new mapboxgl.Marker({ element: el, anchor: 'center' })
            .setLngLat([state.driver.lng, state.driver.lat])
            .addTo(map);
        } else {
          driverMarker.setLngLat([state.driver.lng, state.driver.lat]);
        }
        if (state.driver.recenter) {
          // easeTo center-on-driver alone leaves the stop marker off-screen
          // whenever the two are more than ~1km apart (e.g. right after a
          // driver-simulator "teleport", or a stale route) — fitBounds keeps
          // both endpoints visible instead of only the driver.
          if (state.stop) {
            // Đáy bản đồ bị thẻ thông tin che, đầu bị nút quay lại — chừa đúng phần đó
            // để tài xế + điểm dừng nằm gọn trong vùng còn nhìn thấy.
            var top = 96;
            var side = 56;
            var bottom = Math.max((state.bottomInset || 0) + 40, 80);
            bottom = Math.min(bottom, Math.max(window.innerHeight - top - 120, 80));
            map.fitBounds(
              [
                [state.driver.lng, state.driver.lat],
                [state.stop.lng, state.stop.lat],
              ],
              { padding: { top: top, bottom: bottom, left: side, right: side }, maxZoom: 16, duration: 1500 },
            );
          } else {
            map.easeTo({ center: [state.driver.lng, state.driver.lat], duration: 1500 });
          }
        }
      }

      // Rebuilding the marker on every call (e.g. every GPS tick) would make it
      // flicker, so only touch it when the stop itself actually changed.
      var stopKey = state.stop ? state.stop.lat + ',' + state.stop.lng + ',' + state.isPickup : null;
      if (stopKey !== stopMarkerKey) {
        if (stopMarker) {
          stopMarker.remove();
          stopMarker = null;
        }
        if (state.stop) {
          var stopEl = document.createElement('div');
          stopEl.className = 'stop-marker ' + (state.isPickup ? 'stop-pickup' : 'stop-delivery');
          stopEl.textContent = state.isPickup ? '\\u{1F4E6}' : '\\u{1F3E0}';
          stopMarker = new mapboxgl.Marker({ element: stopEl })
            .setLngLat([state.stop.lng, state.stop.lat])
            .addTo(map);
        }
        stopMarkerKey = stopKey;
      }
      applyUpcoming(state.upcoming);
    }

    function applyRoute(state) {
      ensureRouteLayer();
      map.getSource('route').setData({
        type: 'Feature',
        properties: {},
        geometry: { type: 'LineString', coordinates: state.routeCoords || [] },
      });
      map.setPaintProperty('route-line', 'line-color', state.isPickup ? '#10B981' : '#2563EB');
    }

    function applyState(state) {
      applyMarkers(state);
      if (styleReady) {
        applyRoute(state);
      } else {
        pendingRouteState = state;
      }
    }

    map.on('load', function () {
      styleReady = true;
      if (pendingRouteState) {
        applyRoute(pendingRouteState);
        pendingRouteState = null;
      }
    });

    document.addEventListener('message', function (event) { handleMessage(event.data); });
    window.addEventListener('message', function (event) { handleMessage(event.data); });

    function handleMessage(raw) {
      applyState(JSON.parse(raw));
    }

    // Report ready as soon as the map instance + message listeners exist —
    // markers don't need the style/tiles, so don't make RN wait for 'load'
    // before sending the first driver/stop position.
    window.ReactNativeWebView && window.ReactNativeWebView.postMessage('ready');
  </script>
</body>
</html>
`;

export default function RouteMap({
  location,
  currentStop,
  routeCoords,
  isPickup,
  upcomingStops,
  bottomInset = 0,
}: RouteMapProps) {
  const webViewRef = useRef<WebView>(null);
  const isMapReady = useRef(false);
  const pendingMessage = useRef<string | null>(null);
  const lastCameraUpdate = useRef<{ lat: number; lng: number; time: number } | null>(null);
  const lastBottomInset = useRef(bottomInset);
  const [initialCenter] = useState({
    lat: location?.latitude ?? 10.8231,
    lng: location?.longitude ?? 106.6297,
  });

  const postState = (message: object) => {
    const raw = JSON.stringify(message);
    if (!isMapReady.current) {
      pendingMessage.current = raw;
      return;
    }
    webViewRef.current?.postMessage(raw);
  };

  useEffect(() => {
    let shouldRecenter = false;

    if (location) {
      const now = Date.now();
      const last = lastCameraUpdate.current;
      shouldRecenter =
        !last ||
        now - last.time > 2000 ||
        getDistanceInMeters(location.latitude, location.longitude, last.lat, last.lng) > 20 ||
        // Thẻ thông tin vừa đo xong / đổi chiều cao → fit lại camera theo vùng nhìn thấy mới.
        Math.abs(bottomInset - lastBottomInset.current) > 8;

      if (shouldRecenter) {
        lastBottomInset.current = bottomInset;
        lastCameraUpdate.current = { lat: location.latitude, lng: location.longitude, time: now };
      }
    }

    postState({
      driver: location
        ? { lat: location.latitude, lng: location.longitude, recenter: shouldRecenter }
        : null,
      stop: currentStop.lat !== null && currentStop.lng !== null
        ? { lat: currentStop.lat, lng: currentStop.lng }
        : null,
      isPickup,
      routeCoords: routeCoords.map((coord) => [coord.longitude, coord.latitude]),
      upcoming: upcomingStops ?? [],
      bottomInset,
    });
  }, [
    location?.latitude,
    location?.longitude,
    currentStop.lat,
    currentStop.lng,
    isPickup,
    routeCoords,
    JSON.stringify(upcomingStops ?? []),
    bottomInset,
  ]);

  const handleMessage = () => {
    isMapReady.current = true;
    if (pendingMessage.current) {
      webViewRef.current?.postMessage(pendingMessage.current);
      pendingMessage.current = null;
    }
  };

  return (
    <WebView
      ref={webViewRef}
      style={styles.map}
      originWhitelist={['*']}
      // Mapbox GL JS loads its tile-decoding work in a Web Worker, which needs a
      // real origin to spin up. Without baseUrl the WebView treats inline HTML
      // as opaque/no-origin, so the worker silently fails and tiles never draw
      // (map stays blank while the canvas/attribution still render).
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
