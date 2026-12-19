import React, { useEffect, useState } from 'react';
import {
  Linking,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import * as Location from 'expo-location';
import { router, useLocalSearchParams } from 'expo-router';
import { CitizenApi } from '../api/citizen';
import { useAuth } from '../context/AuthContext';
import { Colors, Radius, Spacing } from '../constants/theme';

export default function HomeScreen() {
  const { user, logout } = useAuth();
  const params = useLocalSearchParams<{ lat?: string; lng?: string }>();

  const [coords, setCoords] = useState<{ latitude: number; longitude: number } | null>(null);
  const [locationSource, setLocationSource] = useState<'gps' | 'map' | null>(null);
  const [locationAccuracy, setLocationAccuracy] = useState<number | null>(null);
  const [locating, setLocating] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  // Pick up confirmed coordinates returned from /pick-location in-app map
  useEffect(() => {
    if (params.lat && params.lng) {
      const lat = Number(params.lat);
      const lng = Number(params.lng);
      if (Number.isFinite(lat) && Number.isFinite(lng)) {
        setCoords({ latitude: lat, longitude: lng });
        setLocationSource('map');
        setLocationAccuracy(null);
        setLocating(false);
        setError('');
      }
    }
  }, [params.lat, params.lng]);

  // Silently fetch GPS once on initial open if user hasn't pinned on map yet
  useEffect(() => {
    if (params.lat && params.lng) return;
    let active = true;
    (async () => {
      try {
        const { status } = await Location.requestForegroundPermissionsAsync();
        if (status === 'granted') {
          const pos = await Location.getCurrentPositionAsync({
            accuracy: Location.Accuracy.Balanced,
          });
          if (active) {
            setCoords({
              latitude: pos.coords.latitude,
              longitude: pos.coords.longitude,
            });
            setLocationSource('gps');
            setLocationAccuracy(pos.coords.accuracy ?? null);
          }
        }
      } catch {
        // User can tap "Set Location on Map" inside the app
      } finally {
        if (active) setLocating(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [params.lat, params.lng]);

  const handleOpenMapPicker = () => {
    router.push({
      pathname: '/pick-location',
      params: coords
        ? { lat: String(coords.latitude), lng: String(coords.longitude) }
        : undefined,
    });
  };

  const handleSendSos = async () => {
    setError('');
    if (!coords) {
      handleOpenMapPicker();
      return;
    }

    setSubmitting(true);
    try {
      const created = await CitizenApi.createEmergency({
        incident_type: 'EMERGENCY',
        incident_latitude: coords.latitude,
        incident_longitude: coords.longitude,
        patient_info: {},
      });
      // Immediately open the active SOS screen where optional patient details & photo live
      router.push(`/tracking/${created.id}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not send emergency request.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <ScrollView contentContainerStyle={styles.container} keyboardShouldPersistTaps="handled">
      {/* Minimal Header */}
      <View style={styles.topRow}>
        <View style={styles.brandRow}>
          <View style={styles.shield}>
            <Text style={styles.shieldText}>R</Text>
          </View>
          <View>
            <Text style={styles.brandName}>RESQ-CITIZEN</Text>
            <Text style={styles.email} numberOfLines={1}>
              {user?.email || 'Emergency Help'}
            </Text>
          </View>
        </View>
        <TouchableOpacity
          style={styles.signOutBtn}
          onPress={async () => {
            await logout();
            router.replace('/login');
          }}
        >
          <Text style={styles.signOutText}>Sign Out</Text>
        </TouchableOpacity>
      </View>

      {/* Center Hero: One Dominant SOS Button */}
      <View style={styles.hero}>
        <View style={styles.sosOuterRing}>
          <TouchableOpacity
            accessibilityRole="button"
            accessibilityLabel="Request Emergency Help"
            style={styles.sosCircle}
            onPress={handleSendSos}
            disabled={submitting}
            activeOpacity={0.85}
          >
            <Text style={styles.sosLabel}>{submitting ? 'SENDING' : 'SOS'}</Text>
            <Text style={styles.sosSubLabel}>
              {submitting ? 'Alerting nearest ambulance…' : 'Tap to Send Help Now'}
            </Text>
          </TouchableOpacity>
        </View>

        {/* Clean In-App Location Pill (Delivery App Style) */}
        <TouchableOpacity style={styles.locationPill} onPress={handleOpenMapPicker}>
          <Text style={styles.locationPillIcon}>📍</Text>
          <View style={{ flex: 1 }}>
            <Text style={styles.locationPillTitle}>
              {coords
                ? locationSource === 'map' ? 'Map pin selected' : 'Current device GPS location'
                : locating
                ? 'Finding your spot…'
                : 'Set Location on Map'}
            </Text>
            <Text style={styles.locationPillSub}>
              {coords
                ? `${coords.latitude.toFixed(5)}, ${coords.longitude.toFixed(5)}${locationAccuracy != null ? ` · accuracy ±${Math.round(locationAccuracy)} m` : ''} · Tap to review`
                : 'Tap to drop pin inside app'}
            </Text>
          </View>
          <Text style={styles.changeText}>{coords ? 'Change' : 'Pick →'}</Text>
        </TouchableOpacity>

        <Text style={styles.hint}>
          After pressing SOS, you can add optional patient details and photos inside the live case.
        </Text>
      </View>

      {error ? <Text style={styles.error}>{error}</Text> : null}

      {/* Direct Call Pills */}
      <View style={styles.helplineRow}>
        <TouchableOpacity
          style={styles.helplinePill}
          onPress={() => Linking.openURL('tel:108').catch(() => {})}
        >
          <Text style={styles.helplineText}>Call 108 · Ambulance</Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={styles.helplinePill}
          onPress={() => Linking.openURL('tel:112').catch(() => {})}
        >
          <Text style={styles.helplineText}>Call 112 · National SOS</Text>
        </TouchableOpacity>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flexGrow: 1,
    padding: Spacing.lg,
    gap: Spacing.md,
    backgroundColor: Colors.bg,
    justifyContent: 'space-between',
    paddingBottom: Spacing.xl,
  },
  topRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: Spacing.md,
  },
  brandRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    flex: 1,
  },
  shield: {
    width: 34,
    height: 34,
    borderRadius: 10,
    backgroundColor: Colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  shieldText: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '800',
  },
  brandName: {
    fontSize: 15,
    fontWeight: '800',
    color: Colors.text,
  },
  email: {
    fontSize: 12,
    color: Colors.textMuted,
  },
  signOutBtn: {
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: Radius.sm,
    paddingHorizontal: 12,
    paddingVertical: 7,
    backgroundColor: Colors.surface,
  },
  signOutText: {
    fontSize: 12,
    fontWeight: '600',
    color: Colors.text,
  },
  hero: {
    alignItems: 'center',
    gap: 18,
    paddingVertical: 20,
  },
  sosOuterRing: {
    width: 236,
    height: 236,
    borderRadius: 118,
    backgroundColor: Colors.dangerSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sosCircle: {
    width: 200,
    height: 200,
    borderRadius: 100,
    backgroundColor: Colors.danger,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 16,
    elevation: 6,
    shadowColor: Colors.danger,
    shadowOpacity: 0.3,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 8 },
  },
  sosLabel: {
    fontSize: 42,
    fontWeight: '900',
    color: '#FFFFFF',
    letterSpacing: 2,
  },
  sosSubLabel: {
    fontSize: 13,
    fontWeight: '700',
    color: '#FEE2E2',
    textAlign: 'center',
    marginTop: 4,
  },
  locationPill: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: Radius.md,
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  locationPillIcon: {
    fontSize: 20,
  },
  locationPillTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: Colors.text,
  },
  locationPillSub: {
    fontSize: 12,
    color: Colors.textMuted,
    marginTop: 1,
  },
  changeText: {
    fontSize: 13,
    fontWeight: '700',
    color: Colors.primary,
  },
  hint: {
    fontSize: 12,
    color: Colors.textMuted,
    textAlign: 'center',
    maxWidth: 300,
    lineHeight: 18,
  },
  error: {
    fontSize: 13,
    color: Colors.danger,
    textAlign: 'center',
    fontWeight: '600',
    backgroundColor: Colors.dangerSoft,
    borderRadius: Radius.sm,
    padding: 10,
  },
  helplineRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    gap: 10,
  },
  helplinePill: {
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: Radius.full,
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  helplineText: {
    fontSize: 13,
    fontWeight: '700',
    color: Colors.text,
  },
});
