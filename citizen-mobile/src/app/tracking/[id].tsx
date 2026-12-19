import React, { useCallback, useEffect, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import { io } from 'socket.io-client';
import { CitizenApi, type TrackingResponse } from '../../api/citizen';
import { API_BASE_URL, getStoredToken } from '../../api/client';
import { Card } from '../../components/Card';
import { StatusBadge } from '../../components/StatusBadge';
import { TrackingTimeline } from '../../components/TrackingTimeline';
import { ErrorState, LoadingState } from '../../components/StateViews';
import { Colors, Spacing } from '../../constants/theme';

export default function TrackingScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const [data, setData] = useState<TrackingResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [connected, setConnected] = useState(false);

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
          <Text style={styles.type}>{data.incident_type}</Text>
        </View>
        <StatusBadge
          label={connected ? 'LIVE' : 'POLLING'}
          tone={connected ? 'success' : 'warning'}
        />
      </View>

      <Card>
        <Text style={styles.sectionTitle}>Ambulance Status</Text>
        {amb ? (
          <View style={styles.detailBlock}>
            <Text style={styles.unit}>{amb.registration_identifier}</Text>
            <StatusBadge label={amb.operational_status} tone="info" />
            <Text style={styles.muted}>
              Distance:{' '}
              {amb.distance_km != null ? `${amb.distance_km.toFixed(2)} km away` : 'Waiting for GPS'}
            </Text>
            <Text style={styles.coords}>
              {amb.latitude != null && amb.longitude != null
                ? `Live GPS: ${amb.latitude.toFixed(5)}, ${amb.longitude.toFixed(5)}`
                : 'Driver GPS will appear here once moving.'}
            </Text>
          </View>
        ) : (
          <Text style={styles.muted}>
            Alert sent to nearby verified ambulances. Waiting for a driver to accept...
          </Text>
        )}
      </Card>

      <Card>
        <Text style={styles.sectionTitle}>Emergency Timeline</Text>
        <TrackingTimeline status={data.status} hasAmbulance={Boolean(amb)} />
      </Card>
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
});
