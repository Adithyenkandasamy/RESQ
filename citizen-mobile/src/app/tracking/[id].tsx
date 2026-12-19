import React, { useCallback, useEffect, useState } from 'react';
import {
  Image,
  Modal,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import { io } from 'socket.io-client';
import { CitizenApi, type TrackingResponse } from '../../api/citizen';
import { API_BASE_URL, getStoredToken } from '../../api/client';
import { AppButton } from '../../components/AppButton';
import { AppInput } from '../../components/AppInput';
import { Card } from '../../components/Card';
import { StatusBadge } from '../../components/StatusBadge';
import { TrackingTimeline } from '../../components/TrackingTimeline';
import { ErrorState, LoadingState } from '../../components/StateViews';
import { Colors, Radius, Spacing } from '../../constants/theme';

export default function TrackingScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const [data, setData] = useState<TrackingResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [connected, setConnected] = useState(false);

  // Slide-up Patient Details & Photo Drawer INSIDE the active SOS screen
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [isPatient, setIsPatient] = useState(true);
  const [patientName, setPatientName] = useState('');
  const [phone, setPhone] = useState('');
  const [notes, setNotes] = useState('');
  const [imageDataUrl, setImageDataUrl] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [saveMessage, setSaveMessage] = useState<string | null>(null);

  const loadTracking = useCallback(async () => {
    if (!id) return;
    try {
      const res = await CitizenApi.getTracking(id);
      setData(res);
      setError('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load tracking status.');
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    loadTracking();
    const interval = setInterval(loadTracking, 8000);
    return () => clearInterval(interval);
  }, [loadTracking]);

  useEffect(() => {
    if (!id) return;
    let active = true;
    let socket: ReturnType<typeof io> | null = null;

    (async () => {
      const token = await getStoredToken();
      if (!token || !active) return;

      socket = io(API_BASE_URL, {
        auth: { token },
        transports: ['websocket', 'polling'],
      });

      socket.on('connect', () => {
        setConnected(true);
        socket?.emit('join_emergency', { emergency_id: id });
      });
      socket.on('disconnect', () => setConnected(false));
      socket.on('ambulance.assignment.created', () => loadTracking());
      socket.on('ambulance.location_updated', () => loadTracking());
      socket.on('emergency.status.updated', () => loadTracking());
    })();

    return () => {
      active = false;
      socket?.disconnect();
    };
  }, [id, loadTracking]);

  const handlePickWebImage = (event: any) => {
    const file = event?.target?.files?.[0];
    if (!file) return;
    if (file.size > 3 * 1024 * 1024) {
      setSaveMessage('Image must be under 3 MB.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setImageDataUrl(reader.result);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleSaveDetails = async () => {
    if (!id) return;
    setSaving(true);
    setSaveMessage(null);
    try {
      const payload: Record<string, unknown> = {
        requester_is_patient: isPatient,
        ...(patientName.trim() ? { name: patientName.trim() } : {}),
        ...(phone.trim() ? { phone: phone.trim() } : {}),
        ...(notes.trim() ? { condition_description: notes.trim() } : {}),
      };
      await CitizenApi.updatePatientInfo(id, payload);

      if (imageDataUrl) {
        await CitizenApi.uploadImage(id, imageDataUrl);
        setImageDataUrl(null);
      }

      setSaveMessage('Shared with ambulance driver and hospital.');
      setDrawerOpen(false);
    } catch (err) {
      setSaveMessage(
        err instanceof Error ? err.message : 'Could not save details. Please try again.'
      );
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return <LoadingState message="Connecting to live ambulance tracking..." />;
  }

  if (error || !data) {
    return <ErrorState message={error || 'Case not found.'} onRetry={loadTracking} />;
  }

  const amb = data.assigned_ambulance;

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <View style={styles.headerRow}>
        <View>
          <Text style={styles.caseId}>Case {data.emergency_id.slice(0, 8).toUpperCase()}</Text>
          <Text style={styles.type}>Request status · {data.status.replace(/_/g, ' ').toLowerCase().replace(/\b\w/g, (c) => c.toUpperCase())}</Text>
        </View>
        <StatusBadge
          label={connected ? 'CONNECTED' : 'RECONNECTING'}
          tone={connected ? 'success' : 'warning'}
        />
      </View>

      {/* Primary Inside-SOS Action: Share Patient Details / Photo */}
      <TouchableOpacity
        style={styles.drawerButton}
        onPress={() => {
          setSaveMessage(null);
          setDrawerOpen(true);
        }}
      >
        <Text style={styles.drawerButtonTitle}>
          + Add Patient Details & Photo (Optional)
        </Text>
        <Text style={styles.drawerButtonSub}>
          Send notes or a scene photo directly to the ambulance & hospital
        </Text>
      </TouchableOpacity>

      {saveMessage && (
        <Text style={styles.saveNotice}>{saveMessage}</Text>
      )}

      <Card>
        <Text style={styles.sectionTitle}>Ambulance Status</Text>
        {amb ? (
          <View style={styles.detailBlock}>
            <Text style={styles.unit}>{amb.registration_identifier}</Text>
            <StatusBadge label={amb.operational_status.replace(/_/g, ' ')} tone="info" />
            <Text style={styles.muted}>
              Distance:{' '}
              {amb.distance_km != null ? `${amb.distance_km.toFixed(2)} km away` : 'Waiting for GPS'}
            </Text>
            <Text style={styles.coords}>
              {amb.latitude != null && amb.longitude != null
                ? `Last reported GPS: ${amb.latitude.toFixed(5)}, ${amb.longitude.toFixed(5)}`
                : 'Ambulance GPS has not been reported yet.'}
            </Text>
          </View>
        ) : (
          <Text style={styles.muted}>
            Request submitted. Waiting for a verified ambulance crew to accept.
          </Text>
        )}
      </Card>

      <Card>
        <Text style={styles.sectionTitle}>Emergency Timeline</Text>
        <TrackingTimeline status={data.status} hasAmbulance={Boolean(amb)} />
      </Card>

      {/* Slide-Up Patient Details & Photo Drawer */}
      <Modal
        visible={drawerOpen}
        transparent
        animationType="slide"
        onRequestClose={() => setDrawerOpen(false)}
      >
        <View style={styles.drawerBackdrop}>
          <View style={styles.drawerSheet}>
            <View style={styles.drawerHeader}>
              <Text style={styles.drawerTitle}>Patient Details & Photo</Text>
              <TouchableOpacity onPress={() => setDrawerOpen(false)}>
                <Text style={styles.drawerClose}>Close</Text>
              </TouchableOpacity>
            </View>

            <ScrollView contentContainerStyle={styles.drawerBody} keyboardShouldPersistTaps="handled">
              <View style={styles.roleRow}>
                <TouchableOpacity
                  style={[styles.roleToggle, isPatient && styles.roleToggleActive]}
                  onPress={() => setIsPatient(true)}
                >
                  <Text style={[styles.roleToggleText, isPatient && styles.roleToggleTextActive]}>
                    I am the patient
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

              <AppInput
                label="Patient Name (optional)"
                value={patientName}
                onChangeText={setPatientName}
                placeholder="Optional"
              />
              <AppInput
                label="Phone Number (optional)"
                value={phone}
                onChangeText={setPhone}
                keyboardType="phone-pad"
                placeholder="Optional"
              />
              <AppInput
                label="Condition / Notes (optional)"
                value={notes}
                onChangeText={setNotes}
                multiline
                placeholder="Brief details to help ambulance & hospital prepare"
              />

              <View style={styles.photoBox}>
                <Text style={styles.photoLabel}>Upload Scene / Patient Photo (optional)</Text>
                {Platform.OS === 'web' && (
                  <input
                    type="file"
                    accept="image/*"
                    onChange={handlePickWebImage}
                    style={{ fontSize: 13 }}
                  />
                )}
                {imageDataUrl && (
                  <View style={styles.previewRow}>
                    <Image source={{ uri: imageDataUrl }} style={styles.previewImg} />
                    <TouchableOpacity onPress={() => setImageDataUrl(null)}>
                      <Text style={styles.removePhoto}>Remove</Text>
                    </TouchableOpacity>
                  </View>
                )}
              </View>

              <AppButton
                title="Send to Ambulance & Hospital"
                onPress={handleSaveDetails}
                loading={saving}
              />
            </ScrollView>
          </View>
        </View>
      </Modal>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    padding: Spacing.lg,
    gap: Spacing.lg,
  },
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  caseId: {
    fontSize: 20,
    fontWeight: '800',
    color: Colors.text,
  },
  type: {
    fontSize: 13,
    color: Colors.textMuted,
    marginTop: 2,
  },
  drawerButton: {
    backgroundColor: Colors.infoSoft,
    borderWidth: 1,
    borderColor: Colors.primary,
    borderRadius: Radius.md,
    padding: Spacing.md,
    gap: 2,
  },
  drawerButtonTitle: {
    fontSize: 14,
    fontWeight: '800',
    color: Colors.primaryDark,
  },
  drawerButtonSub: {
    fontSize: 12,
    color: Colors.textMuted,
  },
  saveNotice: {
    fontSize: 13,
    fontWeight: '600',
    color: Colors.success,
    backgroundColor: Colors.successSoft,
    padding: 10,
    borderRadius: Radius.sm,
    textAlign: 'center',
  },
  sectionTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: Colors.text,
  },
  detailBlock: {
    gap: 8,
  },
  unit: {
    fontSize: 18,
    fontWeight: '800',
    color: Colors.primary,
  },
  muted: {
    fontSize: 14,
    color: Colors.textMuted,
    lineHeight: 20,
  },
  coords: {
    fontSize: 13,
    fontWeight: '600',
    color: Colors.text,
  },
  drawerBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.5)',
    justifyContent: 'flex-end',
  },
  drawerSheet: {
    backgroundColor: Colors.surface,
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    maxHeight: '85%',
  },
  drawerHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
  },
  drawerTitle: {
    fontSize: 16,
    fontWeight: '800',
    color: Colors.text,
  },
  drawerClose: {
    fontSize: 14,
    fontWeight: '700',
    color: Colors.primary,
  },
  drawerBody: {
    padding: Spacing.lg,
    gap: Spacing.md,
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
  photoBox: {
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: Radius.md,
    padding: 12,
    gap: 8,
    backgroundColor: Colors.bg,
  },
  photoLabel: {
    fontSize: 13,
    fontWeight: '700',
    color: Colors.text,
  },
  previewRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  previewImg: {
    width: 72,
    height: 72,
    borderRadius: Radius.sm,
    backgroundColor: '#E2E8F0',
  },
  removePhoto: {
    fontSize: 13,
    fontWeight: '700',
    color: Colors.danger,
  },
});
