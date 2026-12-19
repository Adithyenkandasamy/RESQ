import React, { useEffect, useState } from 'react';
import {
  Image,
  Linking,
  Modal,
  Platform,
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
import { AppButton } from '../components/AppButton';
import { AppInput } from '../components/AppInput';
import { Colors, Radius, Spacing } from '../constants/theme';

export default function HomeScreen() {
  const { user, logout } = useAuth();
  const params = useLocalSearchParams<{ lat?: string; lng?: string }>();

  const [coords, setCoords] = useState<{ latitude: number; longitude: number } | null>(null);
  const [locating, setLocating] = useState(true);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [isPatient, setIsPatient] = useState(true);
  const [description, setDescription] = useState('');
  const [patientName, setPatientName] = useState('');
  const [phone, setPhone] = useState('');
  const [imageDataUrl, setImageDataUrl] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  // Pick up confirmed coordinates returned from /pick-location in-app map
  useEffect(() => {
    if (params.lat && params.lng) {
      const lat = Number(params.lat);
      const lng = Number(params.lng);
      if (Number.isFinite(lat) && Number.isFinite(lng)) {
        setCoords({ latitude: lat, longitude: lng });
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

  const handlePickWebImage = (event: any) => {
    const file = event?.target?.files?.[0];
    if (!file) return;
    if (file.size > 3 * 1024 * 1024) {
      setError('Image must be under 3 MB.');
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

  const handleSendSos = async () => {
    setError('');
    setSubmitting(true);
    try {
      if (!coords) {
        setSubmitting(false);
        handleOpenMapPicker();
        return;
      }

      const created = await CitizenApi.createEmergency({
        incident_type: 'EMERGENCY',
        incident_description: description.trim() || undefined,
        incident_latitude: coords.latitude,
        incident_longitude: coords.longitude,
        patient_info: {
          requester_is_patient: isPatient,
          ...(patientName.trim() ? { name: patientName.trim() } : {}),
          ...(phone.trim() ? { phone: phone.trim() } : {}),
        },
      });

      if (imageDataUrl) {
        try {
          await CitizenApi.uploadImage(created.id, imageDataUrl);
        } catch {
          // Never block tracking navigation if optional photo upload fails
        }
      }

      setDrawerOpen(false);
      router.push(`/tracking/${created.id}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not send emergency request.');
    } finally {
      setSubmitting(false);
    }
  };

  const hasOptionalData = Boolean(
    patientName.trim() || phone.trim() || description.trim() || imageDataUrl
  );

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
                ? 'Pinned Emergency Location'
                : locating
                ? 'Finding your spot…'
                : 'Set Location on Map'}
            </Text>
            <Text style={styles.locationPillSub}>
              {coords
                ? `${coords.latitude.toFixed(5)}, ${coords.longitude.toFixed(5)} · Tap to change`
                : 'Tap to drop pin inside app'}
            </Text>
          </View>
          <Text style={styles.changeText}>{coords ? 'Change' : 'Pick →'}</Text>
        </TouchableOpacity>

        {/* Optional Patient Details & Photo Drawer Trigger */}
        <TouchableOpacity
          style={styles.drawerTrigger}
          onPress={() => setDrawerOpen(true)}
        >
          <Text style={styles.drawerTriggerText}>
            {hasOptionalData
              ? '✓ Patient details / photo added (Tap to edit)'
              : '+ Add patient details or photo (optional)'}
          </Text>
        </TouchableOpacity>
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

      {/* Slide-Up Optional Patient Details & Photo Drawer */}
      <Modal
        visible={drawerOpen}
        transparent
        animationType="slide"
        onRequestClose={() => setDrawerOpen(false)}
      >
        <View style={styles.drawerBackdrop}>
          <View style={styles.drawerSheet}>
            <View style={styles.drawerHeader}>
              <Text style={styles.drawerTitle}>Patient Details (Optional)</Text>
              <TouchableOpacity onPress={() => setDrawerOpen(false)}>
                <Text style={styles.drawerClose}>Done</Text>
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
                label="Short Note (optional)"
                value={description}
                onChangeText={setDescription}
                multiline
                placeholder="Landmark or quick note for ambulance"
              />

              {/* Optional Scene / Patient Photo Upload */}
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
                title="Save & Close Drawer"
                onPress={() => setDrawerOpen(false)}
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
    paddingVertical: 16,
  },
  sosOuterRing: {
    width: 232,
    height: 232,
    borderRadius: 116,
    backgroundColor: Colors.dangerSoft,
    alignItems: 'center',
    justifyContent: 'center',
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
    fontSize: 40,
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
  drawerTrigger: {
    width: '100%',
    borderWidth: 1,
    borderColor: Colors.border,
    borderStyle: 'dashed',
    borderRadius: Radius.md,
    paddingVertical: 12,
    alignItems: 'center',
    backgroundColor: Colors.surface,
  },
  drawerTriggerText: {
    fontSize: 13,
    fontWeight: '700',
    color: Colors.primary,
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
