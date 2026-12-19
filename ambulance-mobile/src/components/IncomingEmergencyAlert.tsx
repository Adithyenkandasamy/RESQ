import React, { useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Linking,
  Modal,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { useRouter } from 'expo-router';
import { EmergenciesApi } from '../api/emergencies';
import { useEmergency } from '../context/EmergencyContext';

export const IncomingEmergencyAlert: React.FC = () => {
  const router = useRouter();
  const { incomingAlert, dismissIncomingAlert, refreshActiveEmergency } = useEmergency();
  const [accepting, setAccepting] = useState(false);

  if (!incomingAlert) return null;

  const hasCoords =
    incomingAlert.incident_latitude != null &&
    incomingAlert.incident_longitude != null;

  const handleOpenMaps = () => {
    if (!hasCoords) return;
    const url = `https://www.google.com/maps/search/?api=1&query=${incomingAlert.incident_latitude},${incomingAlert.incident_longitude}`;
    Linking.openURL(url).catch(() => {});
  };

  const handleAccept = async () => {
    setAccepting(true);
    try {
      await EmergenciesApi.acceptDispatch(incomingAlert.emergency_id);
      dismissIncomingAlert();
      await refreshActiveEmergency();
      router.push('/emergency/active');
    } catch (err: any) {
      dismissIncomingAlert();
      const msg =
        err?.message ||
        'Could not accept dispatch (another ambulance may have accepted it).';
      Alert.alert('Dispatch Update', msg);
      await refreshActiveEmergency();
    } finally {
      setAccepting(false);
    }
  };

  return (
    <Modal visible transparent animationType="fade" onRequestClose={dismissIncomingAlert}>
      <View style={styles.backdrop}>
        <View style={styles.card}>
          <View style={styles.badge}>
            <Text style={styles.badgeText}>INCOMING EMERGENCY SOS</Text>
          </View>

          <Text style={styles.title}>{incomingAlert.incident_type}</Text>
          <Text style={styles.caseId}>
            Case ID: {incomingAlert.emergency_id.slice(0, 8).toUpperCase()}
          </Text>

          {hasCoords ? (
            <TouchableOpacity style={styles.mapBox} onPress={handleOpenMaps}>
              <Text style={styles.mapLabel}>Patient Location — Tap to Open in Google Maps</Text>
              <Text style={styles.coords}>
                {incomingAlert.incident_latitude?.toFixed(5)},{' '}
                {incomingAlert.incident_longitude?.toFixed(5)}
              </Text>
            </TouchableOpacity>
          ) : (
            <View style={styles.mapBox}>
              <Text style={styles.mapLabel}>Location pending from caller</Text>
            </View>
          )}

          <View style={styles.actions}>
            <TouchableOpacity
              style={styles.dismissBtn}
              onPress={dismissIncomingAlert}
              disabled={accepting}
            >
              <Text style={styles.dismissText}>Decline</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={styles.acceptBtn}
              onPress={handleAccept}
              disabled={accepting}
            >
              {accepting ? (
                <ActivityIndicator color="#FFFFFF" size="small" />
              ) : (
                <Text style={styles.acceptText}>Accept Dispatch</Text>
              )}
            </TouchableOpacity>
          </View>
        </View>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.78)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  card: {
    width: '100%',
    maxWidth: 380,
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    borderWidth: 2,
    borderColor: '#DC2626',
    padding: 22,
    alignItems: 'center',
  },
  badge: {
    backgroundColor: '#FEE2E2',
    borderRadius: 999,
    paddingHorizontal: 14,
    paddingVertical: 6,
    marginBottom: 12,
  },
  badgeText: {
    color: '#B91C1C',
    fontSize: 12,
    fontWeight: '800',
    letterSpacing: 0.6,
  },
  title: {
    fontSize: 26,
    fontWeight: '800',
    color: '#0F172A',
    textAlign: 'center',
  },
  caseId: {
    fontSize: 13,
    fontWeight: '600',
    color: '#64748B',
    marginTop: 4,
    marginBottom: 16,
  },
  mapBox: {
    width: '100%',
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 12,
    padding: 12,
    alignItems: 'center',
    marginBottom: 18,
  },
  mapLabel: {
    fontSize: 12,
    fontWeight: '600',
    color: '#2563EB',
    textAlign: 'center',
  },
  coords: {
    fontSize: 14,
    fontWeight: '700',
    color: '#0F172A',
    marginTop: 4,
  },
  actions: {
    width: '100%',
    flexDirection: 'row',
    gap: 12,
  },
  dismissBtn: {
    flex: 1,
    backgroundColor: '#F1F5F9',
    borderRadius: 12,
    paddingVertical: 14,
    alignItems: 'center',
  },
  dismissText: {
    color: '#334155',
    fontSize: 15,
    fontWeight: '700',
  },
  acceptBtn: {
    flex: 1.4,
    backgroundColor: '#DC2626',
    borderRadius: 12,
    paddingVertical: 14,
    alignItems: 'center',
  },
  acceptText: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '800',
  },
});
