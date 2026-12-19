import React, { useState } from 'react';
import {
  Linking,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import * as Location from 'expo-location';
import { router } from 'expo-router';
import { CitizenApi } from '../api/citizen';
import { useAuth } from '../context/AuthContext';
import { AppButton } from '../components/AppButton';
import { AppInput } from '../components/AppInput';
import { Card } from '../components/Card';
import { LocationMapPicker } from '../components/LocationMapPicker';
import { StatusBadge } from '../components/StatusBadge';
import { Colors, Radius, Spacing } from '../constants/theme';

const INCIDENT_TYPES = [
  { id: 'ACCIDENT', label: 'Accident' },
  { id: 'CARDIAC', label: 'Chest / Breathing' },
  { id: 'BLEEDING', label: 'Bleeding' },
  { id: 'STROKE', label: 'Unconscious' },
  { id: 'BURN', label: 'Burn / Injury' },
  { id: 'OTHER', label: 'Other' },
] as const;

export default function HomeScreen() {
  const { user, logout } = useAuth();
  const [showFlow, setShowFlow] = useState(false);
  const [incidentType, setIncidentType] = useState<string>('ACCIDENT');
  const [isPatient, setIsPatient] = useState<boolean>(true);
  const [description, setDescription] = useState('');
  const [requesterName, setRequesterName] = useState('');
  const [patientName, setPatientName] = useState('');
  const [phone, setPhone] = useState('');
  const [latText, setLatText] = useState('');
  const [lngText, setLngText] = useState('');
  const [locStatus, setLocStatus] = useState<'idle' | 'locating' | 'ready' | 'error'>('idle');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const captureGps = async () => {
    setLocStatus('locating');
    setError('');
    try {
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== 'granted') {
        setLocStatus('error');
        setError('Location permission denied. Pick a pin using Google Maps or enter coordinates.');
        return;
      }
      const pos = await Location.getCurrentPositionAsync({
        accuracy: Location.Accuracy.High,
      });
      setLatText(pos.coords.latitude.toFixed(6));
      setLngText(pos.coords.longitude.toFixed(6));
      setLocStatus('ready');
    } catch {
      setLocStatus('error');
      setError('Could not read GPS. Pick a pin via Google Maps or type coordinates.');
    }
  };

  const handleStartSos = async () => {
    setShowFlow(true);
    if (locStatus === 'idle') {
      await captureGps();
    }
  };

  const handleRequestAmbulance = async () => {
    const lat = Number(latText);
    const lng = Number(lngText);
    if (
      !Number.isFinite(lat) ||
      !Number.isFinite(lng) ||
      lat < -90 ||
      lat > 90 ||
      lng < -180 ||
      lng > 180
    ) {
      setError('Please confirm a valid location using GPS, Google Maps, or coordinates.');
      return;
    }

    setError('');
    setSubmitting(true);
    try {
      const created = await CitizenApi.createEmergency({
        incident_type: incidentType,
        incident_description: description.trim() || undefined,
        incident_latitude: lat,
        incident_longitude: lng,
        patient_info: {
          requester_is_patient: isPatient,
          ...(requesterName.trim() ? { requester_name: requesterName.trim() } : {}),
          ...(patientName.trim() ? { name: patientName.trim() } : {}),
          ...(phone.trim() ? { phone: phone.trim() } : {}),
        },
      });
      router.push(`/tracking/${created.id}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not send emergency request.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <ScrollView contentContainerStyle={styles.container} keyboardShouldPersistTaps="handled">
      {/* Calm Minimal Top Bar */}
      <View style={styles.topRow}>
        <View style={styles.brandRow}>
          <View style={styles.shield}>
            <Text style={styles.shieldText}>R</Text>
          </View>
          <View>
            <Text style={styles.brandName}>RESQ</Text>
            <Text style={styles.email} numberOfLines={1}>
              {user?.email || 'Citizen Safety Portal'}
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

      {/* Hero: Single Dominant Emergency SOS Button */}
      {!showFlow ? (
        <View style={styles.hero}>
          <Text style={styles.heroTitle}>Need emergency help?</Text>
          <Text style={styles.heroSubtitle}>
            Tap below to alert the nearest verified ambulance crew immediately.
          </Text>

          <View style={styles.sosOuterRing}>
            <TouchableOpacity
              accessibilityRole="button"
              accessibilityLabel="Request Emergency Help"
              style={styles.sosCircle}
              onPress={handleStartSos}
              activeOpacity={0.85}
            >
              <Text style={styles.sosLabel}>SOS</Text>
              <Text style={styles.sosSubLabel}>Request Emergency Help</Text>
            </TouchableOpacity>
          </View>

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
        </View>
      ) : (
        <>
          <View style={styles.flowHeader}>
            <Text style={styles.flowTitle}>Confirm Emergency Details</Text>
            <TouchableOpacity onPress={() => setShowFlow(false)}>
              <Text style={styles.cancelLink}>Cancel</Text>
            </TouchableOpacity>
          </View>

          {/* Step 1: Location Confirmation */}
          <Card>
            <View style={styles.locHeader}>
              <Text style={styles.sectionTitle}>1. Incident Location</Text>
              <StatusBadge
                label={
                  locStatus === 'ready'
                    ? 'GPS READY'
                    : locStatus === 'locating'
                    ? 'LOCATING'
                    : 'CONFIRM'
                }
                tone={locStatus === 'ready' ? 'success' : 'warning'}
              />
            </View>
            <AppButton
              title={locStatus === 'ready' ? 'Refresh My GPS Location' : 'Use My Current GPS'}
              onPress={captureGps}
              loading={locStatus === 'locating'}
            />
            <LocationMapPicker
              latitude={latText ? Number(latText) : null}
              longitude={lngText ? Number(lngText) : null}
              onSelect={(coords) => {
                setLatText(coords.latitude.toFixed(6));
                setLngText(coords.longitude.toFixed(6));
                setLocStatus('ready');
                setError('');
              }}
            />
            <View style={styles.coordRow}>
              <View style={styles.flex}>
                <AppInput
                  label="Latitude"
                  value={latText}
                  onChangeText={setLatText}
                  keyboardType="numeric"
                  placeholder="12.9716"
                />
              </View>
              <View style={styles.flex}>
                <AppInput
                  label="Longitude"
                  value={lngText}
                  onChangeText={setLngText}
                  keyboardType="numeric"
                  placeholder="77.5946"
                />
              </View>
            </View>
          </Card>

          {/* Step 2: Optional Type & Requester vs Patient */}
          <Card>
            <Text style={styles.sectionTitle}>2. Emergency Type</Text>
            <View style={styles.grid}>
              {INCIDENT_TYPES.map((type) => {
                const active = incidentType === type.id;
                return (
                  <TouchableOpacity
                    key={type.id}
                    onPress={() => setIncidentType(type.id)}
                    style={[styles.chip, active && styles.chipActive]}
                  >
                    <Text style={[styles.chipText, active && styles.chipTextActive]}>
                      {type.label}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>

            <Text style={[styles.sectionTitle, { marginTop: Spacing.sm }]}>
              3. Are you the patient?
            </Text>
            <View style={styles.roleRow}>
              <TouchableOpacity
                style={[styles.roleToggle, isPatient && styles.roleToggleActive]}
                onPress={() => setIsPatient(true)}
              >
                <Text style={[styles.roleToggleText, isPatient && styles.roleToggleTextActive]}>
                  Yes, I am the patient
                </Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.roleToggle, !isPatient && styles.roleToggleActive]}
                onPress={() => setIsPatient(false)}
              >
                <Text style={[styles.roleToggleText, !isPatient && styles.roleToggleTextActive]}>
                  Calling for someone else
                </Text>
              </TouchableOpacity>
            </View>

            {!isPatient && (
              <AppInput
                label="Your Name (Requester, optional)"
                value={requesterName}
                onChangeText={setRequesterName}
                placeholder="Optional"
              />
            )}
            <AppInput
              label="Patient Name (optional)"
              value={patientName}
              onChangeText={setPatientName}
              placeholder="Optional"
            />
            <AppInput
              label="Contact Phone (optional)"
              value={phone}
              onChangeText={setPhone}
              keyboardType="phone-pad"
              placeholder="Optional"
            />
            <AppInput
              label="Short Note / Symptoms (optional)"
              value={description}
              onChangeText={setDescription}
              multiline
              placeholder="What happened? Optional — do not delay help."
            />
          </Card>

          {error ? <Text style={styles.error}>{error}</Text> : null}

          <AppButton
            title="SEND EMERGENCY REQUEST"
            variant="danger"
            onPress={handleRequestAmbulance}
            loading={submitting}
          />
        </>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  container: {
    flexGrow: 1,
    padding: Spacing.lg,
    gap: Spacing.lg,
    backgroundColor: Colors.bg,
    paddingBottom: Spacing.xl * 2,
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
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingVertical: 32,
    gap: 18,
  },
  heroTitle: {
    fontSize: 26,
    fontWeight: '800',
    color: Colors.text,
    textAlign: 'center',
  },
  heroSubtitle: {
    fontSize: 15,
    color: Colors.textMuted,
    textAlign: 'center',
    maxWidth: 300,
    lineHeight: 22,
  },
  sosOuterRing: {
    width: 232,
    height: 232,
    borderRadius: 116,
    backgroundColor: Colors.dangerSoft,
    alignItems: 'center',
    justifyContent: 'center',
    marginVertical: 14,
  },
  sosCircle: {
    width: 196,
    height: 196,
    borderRadius: 98,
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
    fontSize: 38,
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
  helplineRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    gap: 10,
    marginTop: 8,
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
  flowHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  flowTitle: {
    fontSize: 18,
    fontWeight: '800',
    color: Colors.text,
  },
  cancelLink: {
    fontSize: 14,
    fontWeight: '600',
    color: Colors.primary,
  },
  sectionTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: Colors.text,
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.sm,
  },
  chip: {
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: Radius.full,
    paddingHorizontal: 14,
    paddingVertical: 9,
    backgroundColor: Colors.bg,
  },
  chipActive: {
    borderColor: Colors.primary,
    backgroundColor: Colors.infoSoft,
  },
  chipText: {
    fontSize: 13,
    fontWeight: '600',
    color: Colors.text,
  },
  chipTextActive: {
    color: Colors.primaryDark,
    fontWeight: '700',
  },
  roleRow: {
    flexDirection: 'row',
    gap: Spacing.sm,
  },
  roleToggle: {
    flex: 1,
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: Radius.sm,
    paddingVertical: 10,
    paddingHorizontal: 8,
    alignItems: 'center',
    backgroundColor: Colors.bg,
  },
  roleToggleActive: {
    borderColor: Colors.success,
    backgroundColor: Colors.successSoft,
  },
  roleToggleText: {
    fontSize: 12,
    fontWeight: '600',
    color: Colors.textMuted,
    textAlign: 'center',
  },
  roleToggleTextActive: {
    color: Colors.success,
    fontWeight: '700',
  },
  locHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  coordRow: {
    flexDirection: 'row',
    gap: Spacing.sm,
  },
  error: {
    fontSize: 13,
    color: Colors.danger,
    textAlign: 'center',
    fontWeight: '600',
  },
});
