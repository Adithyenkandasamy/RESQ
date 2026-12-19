import React, { useState, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  ScrollView,
  StyleSheet,
  TouchableOpacity,
  RefreshControl,
  Platform,
  Alert,
  useColorScheme,
} from 'react-native';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAuth } from '../../context/AuthContext';
import { useEmergency } from '../../context/EmergencyContext';
import { LocationService, LocationCoordinates } from '../../services/location';
import {
  Ambulance as AmbulanceIcon,
  Radio,
  MapPin,
  RefreshCw,
  ArrowRight,
  Clock,
  Shield,
  Building2,
  PlusCircle,
} from 'lucide-react-native';

export default function HomeScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const isDark = useColorScheme() === 'dark';

  // Single cohesive adaptive theme — follows device Light/Dark mode strictly
  const theme = isDark
    ? {
        bg: '#090D16',
        surface: '#0F172A',
        card: '#131C2E',
        border: '#22304A',
        text: '#F8FAFC',
        muted: '#94A3B8',
        accent: '#22C55E',
        accentSoft: 'rgba(34, 197, 94, 0.14)',
        warn: '#F59E0B',
        warnSoft: 'rgba(245, 158, 11, 0.14)',
        danger: '#EF4444',
        subtleBtn: '#1E293B',
      }
    : {
        bg: '#F8FAFC',
        surface: '#FFFFFF',
        card: '#FFFFFF',
        border: '#E2E8F0',
        text: '#0F172A',
        muted: '#64748B',
        accent: '#16A34A',
        accentSoft: '#DCFCE7',
        warn: '#D97706',
        warnSoft: '#FEF3C7',
        danger: '#DC2626',
        subtleBtn: '#F1F5F9',
      };

  const { user, ambulance, updateAvailability, refreshProfile } = useAuth();
  const { activeEmergency, confirmedHospital, refreshActiveEmergency } = useEmergency();

  const [refreshing, setRefreshing] = useState(false);
  const [currentGps, setCurrentGps] = useState<LocationCoordinates | null>(null);
  const [gpsLoading, setGpsLoading] = useState(false);
  const [lastSyncTime, setLastSyncTime] = useState<string>('Not synced');

  const safeTop = Math.max(insets.top, Platform.OS === 'android' ? 24 : 0);

  const refreshGps = useCallback(async () => {
    setGpsLoading(true);
    try {
      const loc = await LocationService.getCurrentLocation();
      if (loc) {
        setCurrentGps(loc);
        await LocationService.syncWithBackend(loc);
        setLastSyncTime(
          new Date().toLocaleTimeString([], {
            hour: '2-digit',
            minute: '2-digit',
            second: '2-digit',
          })
        );
      }
    } catch {
      // Non-fatal
    } finally {
      setGpsLoading(false);
    }
  }, []);

  useEffect(() => {
    void Promise.resolve().then(() => refreshGps());
    LocationService.startLiveTracking((coords) => {
      setCurrentGps(coords);
      setLastSyncTime(
        new Date().toLocaleTimeString([], {
          hour: '2-digit',
          minute: '2-digit',
          second: '2-digit',
        })
      );
    });
    return () => {
      LocationService.stopLiveTracking();
    };
  }, [refreshGps]);

  const onRefresh = async () => {
    setRefreshing(true);
    await Promise.all([refreshProfile(), refreshActiveEmergency(), refreshGps()]);
    setRefreshing(false);
  };

  // Busy is strictly system-derived when an active emergency exists
  const isBusy = Boolean(activeEmergency) || ambulance?.operational_status === 'BUSY';
  const isAvailable = !isBusy && ambulance?.operational_status === 'AVAILABLE';

  const setDutyStatus = async (target: 'AVAILABLE' | 'OUT_OF_SERVICE') => {
    if (!ambulance) return;
    if (activeEmergency) {
      Alert.alert(
        'Active Case in Progress',
        'Your status is automatically Busy while handling an emergency. Complete handover to return to Available.'
      );
      return;
    }
    if (ambulance.operational_status === target) return;
    await updateAvailability(target);
  };

  const freshness = LocationService.getFreshness(currentGps?.timestamp);

  return (
    <View style={[styles.container, { backgroundColor: theme.bg }]}>
      {/* Top Header */}
      <View
        style={[
          styles.header,
          {
            paddingTop: safeTop + 12,
            backgroundColor: theme.surface,
            borderBottomColor: theme.border,
          },
        ]}
      >
        <View style={styles.headerLeft}>
          <View style={styles.brandRow}>
            <AmbulanceIcon size={20} color={theme.accent} />
            <Text style={[styles.brandText, { color: theme.text }]}>RESQ-AMBULANCE</Text>
          </View>
          <Text style={[styles.subText, { color: theme.muted }]} numberOfLines={1}>
            {ambulance?.registration_identifier || 'Loading Unit...'} · {user?.email || 'Crew'}
          </Text>
        </View>
        <View
          style={[
            styles.statusPill,
            {
              backgroundColor: isBusy
                ? theme.warnSoft
                : isAvailable
                ? theme.accentSoft
                : theme.subtleBtn,
              borderColor: isBusy ? theme.warn : isAvailable ? theme.accent : theme.border,
            },
          ]}
        >
          <Radio
            size={12}
            color={isBusy ? theme.warn : isAvailable ? theme.accent : theme.muted}
          />
          <Text
            style={[
              styles.statusPillText,
              {
                color: isBusy ? theme.warn : isAvailable ? theme.accent : theme.text,
              },
            ]}
          >
            {isBusy ? 'BUSY (AUTO)' : isAvailable ? 'AVAILABLE' : 'OFF DUTY'}
          </Text>
        </View>
      </View>

      <ScrollView
        contentContainerStyle={styles.scrollContent}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
        showsVerticalScrollIndicator={false}
      >
        {/* Duty Status Control Card (Manual: Available / Out of Service only) */}
        <View style={[styles.card, { backgroundColor: theme.card, borderColor: theme.border }]}>
          <Text style={[styles.sectionLabel, { color: theme.muted }]}>Duty Status</Text>
          {isBusy ? (
            <View
              style={[
                styles.busyBanner,
                { backgroundColor: theme.warnSoft, borderColor: theme.warn },
              ]}
            >
              <Text style={[styles.busyTitle, { color: theme.warn }]}>
                BUSY — Active Case (Automatic)
              </Text>
              <Text style={[styles.busySub, { color: theme.text }]}>
                Status returns to Available automatically after handover is completed.
              </Text>
            </View>
          ) : (
            <View style={styles.toggleRow}>
              <TouchableOpacity
                style={[
                  styles.toggleBtn,
                  {
                    backgroundColor: isAvailable ? theme.accent : theme.subtleBtn,
                    borderColor: isAvailable ? theme.accent : theme.border,
                  },
                ]}
                onPress={() => setDutyStatus('AVAILABLE')}
              >
                <Text
                  style={[
                    styles.toggleBtnText,
                    { color: isAvailable ? '#FFFFFF' : theme.text },
                  ]}
                >
                  Available
                </Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[
                  styles.toggleBtn,
                  {
                    backgroundColor: !isAvailable ? theme.text : theme.subtleBtn,
                    borderColor: !isAvailable ? theme.text : theme.border,
                  },
                ]}
                onPress={() => setDutyStatus('OUT_OF_SERVICE')}
              >
                <Text
                  style={[
                    styles.toggleBtnText,
                    { color: !isAvailable ? theme.bg : theme.text },
                  ]}
                >
                  Out of Service
                </Text>
              </TouchableOpacity>
            </View>
          )}
        </View>

        {/* GPS & Connection Telemetry Card */}
        <View style={[styles.card, { backgroundColor: theme.card, borderColor: theme.border }]}>
          <View style={styles.rowBetween}>
            <View style={styles.rowGap}>
              <View
                style={[
                  styles.dot,
                  {
                    backgroundColor:
                      freshness === 'LIVE' ? theme.accent : theme.warn,
                  },
                ]}
              />
              <Text style={[styles.cardTitle, { color: theme.text }]}>
                GPS: {freshness}
              </Text>
            </View>
            <TouchableOpacity
              style={[styles.syncBtn, { backgroundColor: theme.subtleBtn, borderColor: theme.border }]}
              onPress={refreshGps}
              disabled={gpsLoading}
            >
              <RefreshCw size={13} color={theme.text} />
              <Text style={[styles.syncBtnText, { color: theme.text }]}>
                {gpsLoading ? 'Syncing…' : 'Sync GPS'}
              </Text>
            </TouchableOpacity>
          </View>
          <View style={styles.coordsRow}>
            <MapPin size={14} color={theme.muted} />
            <Text style={[styles.coordsText, { color: theme.text }]}>
              {currentGps
                ? `${currentGps.latitude.toFixed(5)}, ${currentGps.longitude.toFixed(5)}`
                : ambulance?.latitude != null && ambulance?.longitude != null
                ? `${ambulance.latitude.toFixed(5)}, ${ambulance.longitude.toFixed(5)} (last saved)`
                : 'Acquiring GPS location…'}
            </Text>
          </View>
          <Text style={[styles.metaText, { color: theme.muted }]}>
            Last update: {lastSyncTime}
          </Text>
        </View>

        {/* Active Emergency OR Standby Card */}
        {activeEmergency ? (
          <View
            style={[
              styles.card,
              {
                backgroundColor: theme.card,
                borderColor: theme.accent,
                borderWidth: 2,
              },
            ]}
          >
            <View style={styles.rowBetween}>
              <Text style={[styles.activeTag, { color: theme.accent }]}>
                ACTIVE EMERGENCY
              </Text>
              <Text style={[styles.metaText, { color: theme.muted }]}>
                {activeEmergency.status.replace(/_/g, ' ')}
              </Text>
            </View>
            <Text style={[styles.bigTitle, { color: theme.text }]}>
              {activeEmergency.incident_type}
            </Text>
            {confirmedHospital && (
              <View style={[styles.infoRow, { backgroundColor: theme.accentSoft }]}>
                <Building2 size={15} color={theme.accent} />
                <Text style={[styles.infoRowText, { color: theme.accent }]}>
                  Destination: {confirmedHospital.name}
                </Text>
              </View>
            )}
            <TouchableOpacity
              style={[styles.primaryBtn, { backgroundColor: theme.accent }]}
              onPress={() => router.push('/emergency/active')}
            >
              <Text style={styles.primaryBtnText}>Resume Active Case</Text>
              <ArrowRight size={18} color="#FFFFFF" />
            </TouchableOpacity>
          </View>
        ) : (
          <View style={[styles.card, { backgroundColor: theme.card, borderColor: theme.border }]}>
            <Text style={[styles.sectionLabel, { color: theme.muted }]}>Dispatch Queue</Text>
            <Text style={[styles.bigTitle, { color: theme.text }]}>
              {isAvailable ? 'Ready for Emergency Alerts' : 'You are Out of Service'}
            </Text>
            <Text style={[styles.bodyText, { color: theme.muted }]}>
              {isAvailable
                ? 'Incoming citizen SOS alerts will pop up automatically on this screen with vibration.'
                : 'Switch status to Available above to receive nearby emergency dispatches.'}
            </Text>
            <TouchableOpacity
              style={[styles.primaryBtn, { backgroundColor: theme.danger }]}
              onPress={() => router.push('/emergency/create')}
            >
              <PlusCircle size={18} color="#FFFFFF" />
              <Text style={styles.primaryBtnText}>Report Manual Emergency</Text>
            </TouchableOpacity>
          </View>
        )}

        {/* Quick Shortcuts */}
        <Text style={[styles.sectionLabel, { color: theme.muted, marginTop: 4 }]}>
          Field Operations
        </Text>
        <View style={styles.gridRow}>
          <TouchableOpacity
            style={[styles.shortcutCard, { backgroundColor: theme.card, borderColor: theme.border }]}
            onPress={() => router.push('/(tabs)/history')}
          >
            <Clock size={20} color={theme.accent} />
            <Text style={[styles.shortcutTitle, { color: theme.text }]}>Shift History</Text>
            <Text style={[styles.shortcutSub, { color: theme.muted }]}>Completed cases</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.shortcutCard, { backgroundColor: theme.card, borderColor: theme.border }]}
            onPress={() => router.push('/(tabs)/profile')}
          >
            <Shield size={20} color={theme.accent} />
            <Text style={[styles.shortcutTitle, { color: theme.text }]}>Unit Profile</Text>
            <Text style={[styles.shortcutSub, { color: theme.muted }]}>Vehicle & account</Text>
          </TouchableOpacity>
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingBottom: 12,
    borderBottomWidth: 1,
    gap: 10,
  },
  headerLeft: { flex: 1 },
  brandRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  brandText: { fontSize: 16, fontWeight: '800' },
  subText: { fontSize: 12, marginTop: 2 },
  statusPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 999,
    borderWidth: 1,
  },
  statusPillText: { fontSize: 11, fontWeight: '800' },
  scrollContent: {
    padding: 16,
    gap: 12,
    paddingBottom: 32,
  },
  card: {
    borderRadius: 14,
    borderWidth: 1,
    padding: 16,
    gap: 10,
  },
  sectionLabel: {
    fontSize: 11,
    fontWeight: '800',
    textTransform: 'uppercase',
    letterSpacing: 0.6,
  },
  toggleRow: { flexDirection: 'row', gap: 10 },
  toggleBtn: {
    flex: 1,
    height: 52,
    borderRadius: 10,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  toggleBtnText: { fontSize: 14, fontWeight: '800' },
  busyBanner: {
    borderRadius: 10,
    borderWidth: 1,
    padding: 12,
    gap: 4,
  },
  busyTitle: { fontSize: 14, fontWeight: '800' },
  busySub: { fontSize: 12, lineHeight: 18 },
  rowBetween: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  rowGap: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  dot: { width: 9, height: 9, borderRadius: 5 },
  cardTitle: { fontSize: 14, fontWeight: '700' },
  syncBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  syncBtnText: { fontSize: 12, fontWeight: '700' },
  coordsRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  coordsText: {
    fontSize: 12,
    fontFamily: Platform.OS === 'ios' ? 'Courier' : 'monospace',
    fontWeight: '600',
  },
  metaText: { fontSize: 11, fontWeight: '600' },
  activeTag: { fontSize: 12, fontWeight: '800', letterSpacing: 0.5 },
  bigTitle: { fontSize: 20, fontWeight: '800' },
  bodyText: { fontSize: 13, lineHeight: 19 },
  infoRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderRadius: 8,
    padding: 10,
  },
  infoRowText: { fontSize: 13, fontWeight: '700' },
  primaryBtn: {
    height: 54,
    borderRadius: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    marginTop: 4,
  },
  primaryBtnText: { color: '#FFFFFF', fontSize: 15, fontWeight: '800' },
  gridRow: { flexDirection: 'row', gap: 10 },
  shortcutCard: {
    flex: 1,
    borderRadius: 12,
    borderWidth: 1,
    padding: 14,
    gap: 4,
  },
  shortcutTitle: { fontSize: 14, fontWeight: '700', marginTop: 4 },
  shortcutSub: { fontSize: 12 },
});
