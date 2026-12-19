import React, { useEffect, useState } from 'react';
import {
  Platform,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import * as Location from 'expo-location';
import { router, useLocalSearchParams } from 'expo-router';
import { Colors, Radius, Spacing } from '../constants/theme';

const DEFAULT_LAT = 11.0168;
const DEFAULT_LNG = 76.9558;

function buildLeafletHtml(lat: number, lng: number): string {
  return `<!doctype html>
<html>
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no" />
  <link rel="stylesheet" href="https://unpkg.com/leaflet@1.9.4/dist/leaflet.css" />
  <style>
    html, body, #map { height: 100%; width: 100%; margin: 0; padding: 0; }
    .center-pin {
      position: fixed;
      top: 50%;
      left: 50%;
      transform: translate(-50%, -100%);
      z-index: 1000;
      pointer-events: none;
      font-size: 36px;
      line-height: 1;
      filter: drop-shadow(0 3px 6px rgba(0,0,0,0.35));
    }
    .hint {
      position: fixed;
      top: 12px;
      left: 50%;
      transform: translateX(-50%);
      z-index: 1000;
      background: rgba(15, 23, 42, 0.85);
      color: #fff;
      padding: 6px 14px;
      border-radius: 999px;
      font-family: system-ui, -apple-system, sans-serif;
      font-size: 12px;
      font-weight: 600;
      white-space: nowrap;
      pointer-events: none;
    }
  </style>
</head>
<body>
  <div id="map"></div>
  <div class="hint">Drag map to move pin to your exact spot</div>
  <div class="center-pin">📍</div>
  <script src="https://unpkg.com/leaflet@1.9.4/dist/leaflet.js"></script>
  <script>
    var map = L.map('map', { zoomControl: true }).setView([${lat}, ${lng}], 16);
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
      attribution: '&copy; OpenStreetMap'
    }).addTo(map);

    function emitCenter() {
      var c = map.getCenter();
      window.parent.postMessage({ type: 'resq_pin', latitude: c.lat, longitude: c.lng }, '*');
    }
    map.on('moveend', emitCenter);
    map.on('click', function (e) { map.panTo(e.latlng); });
    emitCenter();
  </script>
</body>
</html>`;
}

export default function PickLocationScreen() {
  const params = useLocalSearchParams<{ lat?: string; lng?: string }>();
  const initialLat = params.lat && Number.isFinite(Number(params.lat)) ? Number(params.lat) : DEFAULT_LAT;
  const initialLng = params.lng && Number.isFinite(Number(params.lng)) ? Number(params.lng) : DEFAULT_LNG;

  const [pin, setPin] = useState({ latitude: initialLat, longitude: initialLng });
  const [mapCenter, setMapCenter] = useState({ latitude: initialLat, longitude: initialLng });
  const [locating, setLocating] = useState(false);

  // Listen to live pin position from embedded Leaflet map
  useEffect(() => {
    if (Platform.OS !== 'web') return;
    const onMessage = (event: MessageEvent) => {
      const data = event?.data;
      if (data && data.type === 'resq_pin' && Number.isFinite(data.latitude) && Number.isFinite(data.longitude)) {
        setPin({ latitude: data.latitude, longitude: data.longitude });
      }
    };
    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, []);

  const recenterToGps = async () => {
    setLocating(true);
    try {
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status === 'granted') {
        const pos = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High });
        const next = { latitude: pos.coords.latitude, longitude: pos.coords.longitude };
        setPin(next);
        setMapCenter(next);
      }
    } catch {
      // Keep current pin
    } finally {
      setLocating(false);
    }
  };

  const handleConfirm = () => {
    router.replace({
      pathname: '/home',
      params: {
        lat: pin.latitude.toFixed(6),
        lng: pin.longitude.toFixed(6),
      },
    });
  };

  return (
    <View style={styles.container}>
      {/* Top Bar */}
      <View style={styles.topBar}>
        <TouchableOpacity style={styles.backBtn} onPress={() => router.back()}>
          <Text style={styles.backText}>← Back</Text>
        </TouchableOpacity>
        <Text style={styles.title}>Set Pickup Location</Text>
        <TouchableOpacity style={styles.gpsBtn} onPress={recenterToGps} disabled={locating}>
          <Text style={styles.gpsText}>{locating ? '…' : 'My GPS'}</Text>
        </TouchableOpacity>
      </View>

      {/* Full-Screen Interactive Pin Map */}
      <View style={styles.mapArea}>
        {Platform.OS === 'web' ? (
          <iframe
            key={`${mapCenter.latitude},${mapCenter.longitude}`}
            title="Pick emergency location"
            width="100%"
            height="100%"
            style={{ border: 0, display: 'block' }}
            srcDoc={buildLeafletHtml(mapCenter.latitude, mapCenter.longitude)}
          />
        ) : (
          <View style={styles.nativeFallback}>
            <Text style={styles.nativeTitle}>Tap &ldquo;My GPS&rdquo; above to capture location</Text>
            <Text style={styles.nativeCoords}>
              {pin.latitude.toFixed(5)}, {pin.longitude.toFixed(5)}
            </Text>
          </View>
        )}
      </View>

      {/* Bottom Confirm Sheet (Delivery App Style) */}
      <View style={styles.bottomSheet}>
        <Text style={styles.sheetLabel}>Pinned Coordinates</Text>
        <Text style={styles.sheetCoords}>
          {pin.latitude.toFixed(6)}, {pin.longitude.toFixed(6)}
        </Text>
        <TouchableOpacity style={styles.confirmBtn} onPress={handleConfirm}>
          <Text style={styles.confirmText}>Confirm This Location</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Colors.bg,
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.md,
    backgroundColor: Colors.surface,
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
  },
  backBtn: {
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  backText: {
    fontSize: 14,
    fontWeight: '700',
    color: Colors.primary,
  },
  title: {
    fontSize: 16,
    fontWeight: '800',
    color: Colors.text,
  },
  gpsBtn: {
    backgroundColor: Colors.infoSoft,
    borderRadius: Radius.full,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  gpsText: {
    fontSize: 12,
    fontWeight: '700',
    color: Colors.primaryDark,
  },
  mapArea: {
    flex: 1,
    backgroundColor: '#E2E8F0',
  },
  nativeFallback: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 24,
    gap: 8,
  },
  nativeTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: Colors.text,
    textAlign: 'center',
  },
  nativeCoords: {
    fontSize: 14,
    fontFamily: 'monospace',
    color: Colors.textMuted,
  },
  bottomSheet: {
    backgroundColor: Colors.surface,
    borderTopWidth: 1,
    borderTopColor: Colors.border,
    padding: Spacing.lg,
    gap: 8,
  },
  sheetLabel: {
    fontSize: 12,
    fontWeight: '600',
    color: Colors.textMuted,
  },
  sheetCoords: {
    fontSize: 15,
    fontWeight: '800',
    color: Colors.text,
    fontFamily: Platform.OS === 'ios' ? 'Courier' : 'monospace',
    marginBottom: 4,
  },
  confirmBtn: {
    backgroundColor: Colors.primary,
    borderRadius: Radius.md,
    paddingVertical: 15,
    alignItems: 'center',
  },
  confirmText: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '800',
  },
});
