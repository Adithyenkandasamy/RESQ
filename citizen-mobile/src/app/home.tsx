import React, { useState } from 'react';
import { ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import * as Location from 'expo-location';
import { router } from 'expo-router';
import { CitizenApi } from '../api/citizen';
import { useAuth } from '../context/AuthContext';
import { AppButton } from '../components/AppButton';
import { AppInput } from '../components/AppInput';
import { Card } from '../components/Card';
import { StatusBadge } from '../components/StatusBadge';
import { Colors, Radius, Spacing } from '../constants/theme';

const INCIDENT_TYPES = ['CARDIAC', 'ACCIDENT', 'BLEEDING', 'STROKE', 'BURN', 'OTHER'] as const;

export default function HomeScreen() {
  const { user, logout } = useAuth();
  const [incidentType, setIncidentType] = useState<string>('CARDIAC');
  const [description, setDescription] = useState('');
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
        setError('Location permission denied. Enter latitude and longitude manually below.');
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
      setError('Could not read GPS location. Enter coordinates manually.');
    }
  };

  const handleRequestAmbulance = async () => {
    const lat = Number(latText);
    const lng = Number(lngText);
    if (!Number.isFinite(lat) || !Number.isFinite(lng) || lat < -90 || lat > 90 || lng < -180 || lng > 180) {
      setError('Capture GPS location or enter valid latitude/longitude coordinates.');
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
      <View style={styles.topRow}>
        <View>
          <Text style={styles.greeting}>Signed in</Text>
          <Text style={styles.email}>{user?.email}</Text>
        </View>
        <AppButton title="Sign Out" variant="outline" onPress={async () => { await logout(); router.replace('/login'); }} />
      </View>

      <Card>
        <Text style={styles.sectionTitle}>Emergency Type</Text>
        <View style={styles.grid}>
          {INCIDENT_TYPES.map((type) => {
            const active = incidentType === type;
            return (
              <TouchableOpacity
                key={type}
                onPress={() => setIncidentType(type)}
                style={[styles.chip, active && styles.chipActive]}
              >
                <Text style={[styles.chipText, active && styles.chipTextActive]}>{type}</Text>
              </TouchableOpacity>
            );
          })}
        </View>
      </Card>

      <Card>
        <View style={styles.locHeader}>
          <Text style={styles.sectionTitle}>Exact Location</Text>
          <StatusBadge
            label={locStatus === 'ready' ? 'GPS READY' : locStatus === 'locating' ? 'LOCATING' : 'REQUIRED'}
            tone={locStatus === 'ready' ? 'success' : 'warning'}
          />
        </View>
        <AppButton
          title={locStatus === 'ready' ? 'Refresh GPS Location' : 'Capture My GPS Location'}
          onPress={captureGps}
          loading={locStatus === 'locating'}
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

      <Card>
        <Text style={styles.sectionTitle}>Patient Details (Optional)</Text>
        <AppInput label="Patient Name" value={patientName} onChangeText={setPatientName} placeholder="Optional" />
        <AppInput label="Contact Phone" value={phone} onChangeText={setPhone} keyboardType="phone-pad" placeholder="Optional" />
        <AppInput
          label="Symptoms / Notes"
          value={description}
          onChangeText={setDescription}
          multiline
          placeholder="Brief description for the ambulance crew"
        />
      </Card>

      {error ? <Text style={styles.error}>{error}</Text> : null}

      <AppButton
        title="REQUEST AMBULANCE"
        variant="danger"
        onPress={handleRequestAmbulance}
        loading={submitting}
      />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  container: {
    padding: Spacing.lg,
    gap: Spacing.lg,
    paddingBottom: Spacing.xl * 2,
  },
  topRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: Spacing.md,
  },
  greeting: {
    fontSize: 12,
    color: Colors.textMuted,
  },
  email: {
    fontSize: 14,
    fontWeight: '700',
    color: Colors.text,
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
    paddingVertical: 8,
    backgroundColor: Colors.bg,
  },
  chipActive: {
    borderColor: Colors.danger,
    backgroundColor: Colors.dangerSoft,
  },
  chipText: {
    fontSize: 12,
    fontWeight: '700',
    color: Colors.text,
  },
  chipTextActive: {
    color: Colors.danger,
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
  },
});
