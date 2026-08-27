import React, { useEffect, useRef } from 'react';
import { StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import MapView, { Marker, Polyline } from 'react-native-maps';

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

export default function RouteMap({
  location,
  currentStop,
  routeCoords,
  isPickup,
}: RouteMapProps) {
  const mapRef = useRef<MapView>(null);
  const lastCameraUpdate = useRef<{ lat: number; lng: number; heading: number; time: number } | null>(null);

  useEffect(() => {
    if (!location || !mapRef.current) return;

    const now = Date.now();
    const last = lastCameraUpdate.current;
    const heading = location.heading ?? 0;
    const hasMovedEnough =
      !last ||
      now - last.time > 2000 ||
      Math.abs(heading - last.heading) > 15 ||
      getDistanceInMeters(location.latitude, location.longitude, last.lat, last.lng) > 20;

    if (!hasMovedEnough) return;

    mapRef.current.animateCamera(
      {
        center: { latitude: location.latitude, longitude: location.longitude },
        pitch: 65,
        heading,
        zoom: 18,
      },
      { duration: 1500 },
    );

    lastCameraUpdate.current = {
      lat: location.latitude,
      lng: location.longitude,
      heading,
      time: now,
    };
  }, [location?.heading, location?.latitude, location?.longitude]);

  const hasDestinationCoordinates = currentStop.lat !== null && currentStop.lng !== null;

  return (
    <MapView
      ref={mapRef}
      style={styles.map}
      initialRegion={{
        latitude: location?.latitude ?? 10.8231,
        longitude: location?.longitude ?? 106.6297,
        latitudeDelta: 0.01,
        longitudeDelta: 0.01,
      }}
      showsUserLocation={false}
      showsCompass={false}
      showsScale={false}>
      {location && (
        <Marker
          coordinate={{ latitude: location.latitude, longitude: location.longitude }}
          anchor={{ x: 0.5, y: 0.5 }}
          rotation={location.heading ?? 0}
          flat>
          <View style={styles.driverMarker}>
            <Ionicons name="navigate-circle" size={42} color={DriverColors.primary} />
          </View>
        </Marker>
      )}

      {hasDestinationCoordinates && (
        <Marker coordinate={{ latitude: currentStop.lat!, longitude: currentStop.lng! }}>
          <View style={[styles.destinationMarker, isPickup ? styles.pickupMarker : styles.deliveryMarker]}>
            <Ionicons name={isPickup ? 'cube' : 'home'} size={16} color="#FFFFFF" />
          </View>
        </Marker>
      )}

      {routeCoords.length > 0 && (
        <Polyline
          coordinates={routeCoords}
          strokeColor={isPickup ? '#10B981' : '#2563EB'}
          strokeWidth={6}
        />
      )}
    </MapView>
  );
}

const styles = StyleSheet.create({
  map: {
    ...StyleSheet.absoluteFillObject,
  },
  driverMarker: {
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(255,255,255,0.7)',
    borderRadius: 30,
    padding: 2,
  },
  destinationMarker: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: '#FFFFFF',
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.3,
    shadowRadius: 3,
    elevation: 4,
  },
  pickupMarker: {
    backgroundColor: '#10B981',
  },
  deliveryMarker: {
    backgroundColor: '#F97316',
  },
});
